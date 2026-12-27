'use strict';
// Exercise the same Star Trails workflow as workflow.cjs, keeping the MCP
// session alive for direct inspection of the final document and the exports.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const service=require('./illustrator.cjs');
const workflow=require('./workflow.cjs');
const defaultFolder=path.join(__dirname,'renders');

function run({server=service.newServer(),folder=defaultFolder,log=console.log}={}){
  const id=randomUUID().slice(0,10),file=path.join(folder,'Star-Trails-check-'+id+'.json');
  const report={id,version:service.version,started:new Date().toISOString(),finished:false,
    steps:[],failures:[],files:{}};
  let seq=0,handle,stage='Connect to Illustrator',scene,base;
  fs.mkdirSync(folder,{recursive:true});
  const flush=()=>fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n','utf8');
  const pass=label=>{report.steps.push({step:label,ok:true});flush();log('PASS  '+label);};
  function failure(e){
    const error={step:stage,ok:false,message:String(e.message||e).slice(0,1200)};
    report.failures.push(error);report.steps.push(error);flush();log('FAIL  '+stage+' - '+error.message);
  }
  function check(label,work){
    stage=label;
    try{work();pass(label);}catch(e){failure(e);}
  }
  function rpc(name,args={}){
    const reply=server.request({jsonrpc:'2.0',method:'tools/call',id:++seq,params:{name,arguments:args}});
    if(reply.error||reply.result?.isError)throw Error(reply.error?.message||reply.result.content[0].text);
    return reply.result;
  }
  function read(key,args={}){
    assert.ok(handle,'New artwork handle unavailable');
    return JSON.parse(rpc('illustrator_'+key,{...args,handle}).content[0].text);
  }
  function keep(key,p,ext){
    const f=path.resolve(p);
    assert.equal(path.dirname(f),path.resolve(folder));
    assert.equal(path.extname(f).toLowerCase(),'.'+ext);
    const st=fs.lstatSync(f);
    assert.ok(st.isFile()&&st.size>16,'Missing '+key);
    const info=report.files[key]={file:f,bytes:st.size};
    if(ext==='png'){
      const bytes=fs.readFileSync(f);
      assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      info.width=bytes.readUInt32BE(16);info.height=bytes.readUInt32BE(20);
      assert.ok(info.width>0&&Math.abs(info.width-info.height)<=2,'Expected a square PNG');
    }
  }
  const observed={call(name,args){
    const key=name.replace(/^illustrator_/,'');
    stage=name;
    const reply=rpc(name,args),value=JSON.parse(reply.content[0].text);
    if(key==='status'||key==='launch')report.connection=value;
    if(key==='compose'){
      scene=args;base=value;handle=value.handle;
      report.geometry=value.verified;
      report.initialObjects=value.ids.length;
      assert.ok(handle&&value.ids.length===scene.items.length);
      if(value.preview)keep('initial',value.preview,'png');
    }
    if(key==='repeat'){report.copiedGroups=value.ids.length;assert.equal(value.ids.length,11);}
    if(key==='style')keep('preview',value.preview,'png');
    if(key==='preflight')report.preflight=value;
    pass(name);return reply;
  }};
  log('Star Trails desktop report: '+file);flush();
  try{
    const artwork=workflow.render({server:observed,desktop:true,save:false});
    report.scale=artwork.scale;
    check('Native geometry and preflight',()=>{
      const v=report.geometry,p=report.preflight;
      assert.ok(v.paths>0&&v.maxErrorPt<.05&&v.values===v.anchors*6);
      assert.equal(v.textMatches,2);assert.equal(p.liveText.count,2);
      assert.equal(p.artboards,1);assert.equal(p.raster.count+p.placed.count+p.filledOpenPaths.count,0);
    });
    check('Point and curved lettering, radial gradients and swatch',()=>{
      const names=['Title','Arc title','Deep sky','Jewel','Glint'];
      const ids=names.map(n=>base.ids[scene.items.findIndex(v=>v.name===n)]);
      const [title,arc,sky,jewel,glint]=read('objects',{ids,includeText:true}).items;
      report.lettering=[title,arc].map(t=>({text:t.text,font:t.font,cx:t.bounds.cx,tracking:t.tracking}));
      report.paints=[sky,jewel,glint].map(t=>({name:t.name,fill:t.fill}));
      assert.equal(title.text,'星  轨');assert.equal(arc.text,'STAR  ·  TRAILS');
      assert.ok(Math.abs(title.bounds.cx-45)<.15,'Chinese title is off center');
      for(const t of [sky,jewel]){assert.equal(t.fill.kind,'radial');assert.equal(t.fill.stops,3);}
      assert.equal(glint.fill.hex,'#FFF1C6');
    });
    // Verify the native preview before saving anything. Every request still
    // uses the composition handle and the server's active artboard guard.
    for(const format of ['png','svg','pdf','ai'])check('Export '+format.toUpperCase(),()=>{
      const out=read('export',{format,...(format==='png'?{maxSide:1900}:{})});
      keep(format,out.file,format);
    });
    check('Saved artwork, layers and 90 mm artboard',()=>{
      const d=read('document'),board=d.artboards[0];
      report.document={layers:d.layers.map(l=>l.name),objects:d.objectCount,paths:d.pathCount,text:d.textCount,
        widthMm:board.widthPt*25.4/72,heightMm:board.heightPt*25.4/72};
      assert.equal(d.artboardCount,1);assert.equal(board.name,scene.name);
      assert.equal(d.layerCount,5);assert.equal(d.textCount,2);
      assert.ok(Math.abs(report.document.widthMm-90)<.05&&Math.abs(report.document.heightMm-90)<.05);
      assert.equal(d.objectCount,report.preflight.objects);
    });
    check('Saved stroke widths of 12 major and 60 minor ticks',()=>{
      report.savedScale=workflow.inspectScale(read('objects',{layer:'02 · Scale',kind:'path',units:'mm',limit:100}));
    });
  }catch(e){failure(e);}
  report.finished=true;report.ended=new Date().toISOString();report.passed=!report.failures.length;
  flush();log((report.passed?'PASS':'INCOMPLETE')+'  '+report.steps.filter(s=>s.ok).length+' checks passed. '+file);
  return report;
}
module.exports={run};
if(require.main===module){if(!run().passed)process.exitCode=1;}
