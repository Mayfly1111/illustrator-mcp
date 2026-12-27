'use strict';
// Desktop-only check. Only newly created artwork is previewed or saved.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const service=require('./illustrator.cjs');
const {badge}=require('./example.cjs');
const {featurePlan}=require('./desktop-features.cjs');

function run({server=service.newServer(),folder=path.join(__dirname,'renders'),log=console.log}={}){
 const id=randomUUID().slice(0,10);
 fs.mkdirSync(folder,{recursive:true});
 const reportFile=path.join(folder,'Desktop-check-'+id+'.json');
 const report={id,version:service.version,started:new Date().toISOString(),finished:false,steps:[],files:{},failures:[]};
 let seq=1,phase='initialize';
 function flush(){fs.writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n','utf8');}
 function step(label,work,optional=false){
   phase=label;
   try{
     const result=work();
     report.steps.push({step:label,ok:true});log('PASS  '+label);flush();return result;
   }catch(error){
     const message=String(error.message||error).slice(0,900);
     report.steps.push({step:label,ok:false,message});
     report.failures.push({step:label,message});log('FAIL  '+label+' - '+message);
     flush();if(!optional)throw error;
   }
 }
 function call(key,args={}){
   const reply=server.request({jsonrpc:'2.0',method:'tools/call',id:seq++,params:{name:'illustrator_'+key,arguments:args}});
   if(reply.error||reply.result?.isError)throw Error(reply.error?.message||reply.result.content[0].text);
   return JSON.parse(reply.result.content[0].text);
 }
 function keepFile(label,file){
   const p=path.resolve(file);
   assert.equal(path.dirname(p),path.resolve(folder),'Output outside test folder');
   assert.ok(fs.lstatSync(p).isFile(),'Missing file');
   report.files[label]={file:p,bytes:fs.statSync(p).size};
   if(file.toLowerCase().endsWith('.png')){
     const b=fs.readFileSync(p);
     assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
     const width=b.readUInt32BE(16),height=b.readUInt32BE(20);
     Object.assign(report.files[label],{width,height});
     assert.ok(width>64&&height>64&&b.length>500,'Empty or undersized PNG');
   }
 }
 const extras=featurePlan({call,report,id,keepFile});
 report.expectedSteps=13+extras.length;
 log('Live Illustrator check. Leave the new documents active until it finishes.');
 log('Report: '+reportFile);flush();
 try{
   step('Desktop connection',()=>{
     const status=call('status');
     report.status=status;
     assert.ok(status.running,'Start Illustrator and wait for the desktop before retrying.');
     const live=call('launch');
     assert.ok(live.connected&&live.version,'No response from Illustrator.');
     report.live={version:live.version,documents:live.documents};
     // No details or preview from any pre-existing artwork are stored.
     if(live.documents>0)call('document',{limit:1});
   });
   const scene=badge();
   scene.name+=' '+id;
   step('Font lookup',()=>{
     const fonts=call('fonts',{query:'YaHei'});
     const font=fonts.items.find(f=>f.name==='MicrosoftYaHei')||fonts.items[0];
     if(font){scene.items.find(x=>x.name==='Title').font=font.name;report.font=font.name;}
     else report.font='Document default';
   },true);
   const document=step('Create a new native badge',()=>{
     const result=call('compose',{...scene,maxSide:960});
     assert.ok(result.handle,'Missing new-document handle');
     report.geometry=result.verified;
     return result;
   });
   const handle=document.handle;
   step('Read back anchors, handles and live text',()=>{
     const v=document.verified;
     const paths=scene.items.filter(item=>item.kind==='path');
     const count=paths.reduce((n,p)=>n+p.knots.length,0);
     assert.equal(v.paths,paths.length);assert.equal(v.anchors,count);assert.equal(v.values,6*count);
     assert.ok(Number.isFinite(v.maxErrorPt)&&v.maxErrorPt<.05,'Coordinate deviation >= 0.05pt');
     assert.equal(v.textMatches,2);
     const labels=call('objects',{handle,kind:'text'}).items;
     report.textCentersMm=labels.map(t=>t.bounds.cx);
     assert.ok(labels.length===2&&labels.every(t=>Math.abs(t.bounds.cx-35)<.15),'Point text is off center');
   },true);
   step('Inspect layers and artboard',()=>{
     const state=call('document');
     assert.equal(state.artboards[0].name,scene.name,'Different active artwork.');
     report.document={layerCount:state.layerCount,objectCount:state.objectCount,pathCount:state.pathCount,textCount:state.textCount,
       widthMm:state.artboards[0].widthPt*25.4/72,heightMm:state.artboards[0].heightPt*25.4/72};
     assert.equal(state.layerCount,6);assert.equal(state.textCount,2);assert.equal(state.objectCount,scene.items.length);
     assert.equal(state.pathCount,scene.items.length-2);
     assert.ok(Math.abs(report.document.widthMm-70)<.06&&Math.abs(report.document.heightMm-70)<.06);
   });
   const brushes=step('List document brushes',()=>{
     const b=call('brushes',{limit:100});
     report.brushCount=b.total;
     return b.items.map(x=>x.name).filter(x=>typeof x==='string'&&x.trim()&&x.length<=150&&!/[\r\n\t]/.test(x));
   },true);
   step('Check badge PNG preview',()=>{
     if(document.preview)keepFile('initial',document.preview);
     else report.initialPreviewError=document.previewError;
     const preview=call('preview',{handle,maxSide:820});
     keepFile('preview',preview.preview);
     const {width,height}=report.files.preview;
     assert.ok(Math.abs(width-height)<=2,'Expected a square artboard');
   });
   for(const format of ['png','svg','pdf','ai']){
     step('Export '+format.toUpperCase(),()=>{
       const result=call('export',{handle,format,...(format==='png'?{maxSide:1280}:{})});
       keepFile(format,result.file);
       assert.ok(result.bytes>500,'Empty output');
       if(format==='svg'){
         const source=fs.readFileSync(result.file,'utf8');
         assert.ok(/<path[\s>]/i.test(source),'Expected SVG path elements');
         report.svgGlyphs=(source.match(/<glyph\b/g)||[]).length;
         assert.ok(report.svgGlyphs<256,'SVG embedded a full font instead of its used glyphs');
       }
     },true);
   }
   step('Inspect editable artwork after save',()=>{
     const state=call('document');
     assert.equal(state.artboards[0].name,scene.name,'Different active artwork.');
     assert.equal(state.textCount,2);assert.equal(state.layerCount,6);
     assert.equal(state.pathCount,scene.items.length-2);
   },true);
   step('Apply a native Illustrator brush to a new curve',()=>{
     assert.ok(brushes&&brushes.length,'No named brush in the new document profile.');
     const brush=brushes.find(s=>/round|圆形|圆头|圆笔|圆点|基本圆/i.test(s))||brushes.find(s=>!/^(\[?basic\]?|基本)$/i.test(s))||brushes[0];
     report.brush=brush;
     const line={kind:'path',layer:'Strokes',stroke:'#146C6A',strokeWidth:1.2,knots:[
       {anchor:[8,24],right:[22,0]},{anchor:[44,18],left:[28,8],right:[60,28]},{anchor:[80,12],left:[71,36]}]};
     const r=call('compose',{name:'Brush check '+id,width:88,height:70,units:'mm',maxSide:720,items:[
       {kind:'rect',layer:'Paper',x:0,y:0,width:88,height:70,fill:'#FFF7E8'},
       {...line,name:'Plain curve'},
       {...line,name:'Native brush',brush,knots:line.knots.map(k=>Object.fromEntries(Object.entries(k).map(([key,p])=>[key,[p[0],p[1]+32]])))}
     ]});
     assert.equal(r.verified.brushApplications,1);assert.equal(r.verified.paths,2);
     assert.ok(r.verified.maxErrorPt<.05);
     assert.ok(r.preview,r.previewError||'Brush preview failed');keepFile('brush',r.preview);
   },true);
 }catch(e){
   if(!report.failures.length)report.failures.push({step:phase,message:e.message});
 }
 // Drawing tools can still be diagnosed if a particular font or brush fails.
 if(report.live){
   for(const [label,work] of extras)step(label,work,true);
 }
 report.finished=true;report.ended=new Date().toISOString();
 report.passed=report.failures.length===0&&report.steps.length===report.expectedSteps;
 flush();
 log((report.passed?'PASS':'INCOMPLETE')+'  '+report.steps.filter(x=>x.ok).length+' of '+report.expectedSteps+' desktop checks. Report: '+reportFile);
 return report;
}
module.exports={run};
if(require.main===module){
 const report=run();
 if(!report.passed)process.exitCode=1;
}
