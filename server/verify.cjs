'use strict';
// No Illustrator launch in the default mode. --desktop uses only new artwork.
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const service=require('./illustrator.cjs'),{check}=require('./catalog.cjs');
const {badge}=require('./example.cjs');
const scene=badge();
const msg=(id,name,args)=>({jsonrpc:'2.0',id,method:'tools/call',params:{name:'illustrator_'+name,arguments:args}});
function parse(result){
 if(result.error||result.result?.isError)throw Error(result.error?.message||result.result.content[0].text);
 return JSON.parse(result.result.content[0].text);
}
function rpc(){
 const lines=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}},
   {jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/list'},process.argv.includes('--offline')?{jsonrpc:'2.0',id:3,method:'ping'}:msg(3,'status',{}),
   msg(4,'svg',scene),msg(5,'svg',{...scene,script:'unexpected'}),msg(6,'export',{handle:'f'.repeat(32),format:'pdf'})];
 const check=spawnSync(process.execPath,[path.resolve(__dirname,'illustrator.cjs')],{
   encoding:'utf8',input:lines.map(l=>JSON.stringify(l)).join('\n')+'\n',windowsHide:true,timeout:35000});
 assert.equal(check.status,0,check.error?.message||check.stderr);
 const replies=check.stdout.trim().split('\n').map(l=>JSON.parse(l));
 assert.deepEqual(replies.map(x=>x.id),[1,2,3,4,5,6]);
 assert.equal(replies[0].result.serverInfo.version,service.version);
 const expected='status launch document fonts brushes swatches objects path_info preflight compose preview export svg add edit_path style edit_text outline_text transform repeat align distribute group clip compound_path arrange select layer artboard guides palette'.split(' ');
 assert.deepEqual(replies[1].result.tools.map(t=>t.name).sort(),expected.map(n=>'illustrator_'+n).sort());
 const state=process.argv.includes('--offline')?replies[2].result:parse(replies[2]);if(process.argv.includes('--offline'))assert.deepEqual(state,{});else console.log('Windows + MCP',JSON.stringify(state));
 const preview=parse(replies[3]);
 assert.equal(preview.layers,6);
 assert.equal(preview.objects,scene.items.length);
 assert.equal(path.dirname(path.resolve(preview.file)),path.join(__dirname,'renders'));
 const svg=fs.readFileSync(preview.file,'utf8');
 assert.match(svg,/width="70mm"/);assert.ok(svg.includes('归  帆'));
 assert.match(svg,/ C /);assert.equal((svg.match(/inkscape:groupmode="layer"/g)||[]).length,6);
 fs.unlinkSync(preview.file);
 assert.match(replies[4].result.content[0].text,/Unknown option/);
 assert.match(replies[5].result.content[0].text,/expired/);
 console.log('PASS stdio, initialization, tool list, offline SVG, invalid input, unknown handle');
 return state;
}
function validate(){
 const create=(item,rest={})=>check('illustrator_compose',{width:70,height:70,items:[item],...rest});
 const p={kind:'path',stroke:'#002244',knots:[{anchor:[1,2]},{anchor:[12,5]}]};
 const bad=[
  {...p,stroke:'red'},{...p,opacity:101},{...p,strokeWidth:-2},{...p,knots:[p.knots[0]]},
  {...p,knots:[{anchor:[1,2],right:[0,NaN]},{anchor:[3,4]}]},{...p,fill:'#112233'},
  {...p,closed:true},{...p,knots:[p.knots[0],p.knots[0]]},{...p,name:'bad\nname'},
  {...p,text:'hi'},{...p,stroke:undefined},{...p,layer:'\u0000'},{...p,file:'test.txt'},
  {kind:'ellipse',width:0,height:10,x:1,y:1,fill:'#123456'},{kind:'rect',x:1,y:1,width:4,height:9,radius:3,fill:'#112233'},
  {kind:'text',x:3,y:2,text:'empty'},{kind:'text',x:10,y:4,text:'\ud800',fontSize:3},
  {kind:'text',x:1,y:1,fontSize:500,text:'too big'},JSON.parse('{"__proto__":true}'),null
 ];
 for(const x of bad)assert.throws(()=>create(x));
 for(const x of [{width:6000},{height:0},{items:[]},{units:'inches'},{units:'pt',width:1},{items:Array(501).fill(p)}])assert.throws(()=>create(p,x));
 assert.throws(()=>check('illustrator_svg',{...scene,items:[{...p,brush:'Chalk'}]}),/native/);
 const code=service.jsx(create({...p,name:'折线 “A” 🌊',layer:'__proto__'}));
 assert.ok(!/[^\x00-\x7f]/.test(code));new vm.Script(code);
 console.log('PASS 27 rejected client inputs, Unicode script encoding');
}
function simulate(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ai-mcp-check-'));
 const {mock,bridge}=require('./mock-illustrator.cjs').host(dir);
 try{
  const m=service.newServer(bridge,dir);
  const call=(name,a={})=>JSON.parse(m.call('illustrator_'+name,a).content[0].text);
  assert.equal(call('document').layerCount,1);
  assert.equal(call('fonts',{query:'sans'}).items[0].name,'Sans');
  assert.equal(call('brushes').total,1);
  const result=call('compose',scene);
  assert.equal(result.layerCount,6);assert.equal(result.textCount,2);
  assert.equal(result.verified.paths,37);assert.equal(result.verified.textMatches,2);
  assert.ok(result.verified.anchors>80);assert.ok(result.verified.maxErrorPt<.000001);
  assert.ok(result.handle);assert.ok(result.preview);
  assert.equal(mock.original.pageItems.length,0);
  const title=mock.app.activeDocument.textFrames.find(t=>t.name==='Title');
  assert.equal(title.contents,'归  帆');
  assert.throws(()=>{title.anchor=[0,0];},/Not implemented/);
  assert.ok(Math.abs(title.anchor[0]-(7+35*72/25.4))<.0001);
  assert.ok(Math.abs(title.anchor[1]-(500-60.2*72/25.4))<.0001);
  for(const format of ['png','svg','pdf','ai']){
    const r=call('export',{format,handle:result.handle});assert.ok(fs.existsSync(r.file));
  }
  const example={name:'demo',width:30,height:20,units:'mm',items:[
    {kind:'path',knots:[{anchor:[1,1],right:[2,3]},{anchor:[5,6],left:[3,4]}],stroke:'#000000',brush:'Live brush'}]};
  const demo=call('compose',example);
  assert.throws(()=>call('export',{format:'pdf',handle:result.handle}),/changed/);
  const curve=mock.app.activeDocument.pathItems[0];
  assert.equal(curve.brushed,true);
  assert.ok(Math.abs(curve.pathPoints[0].rightDirection[1]-(500-3*72/25.4))<1e-6);
  const prior=mock.app.activeDocument,open=mock.app.documents.length;
  assert.throws(()=>call('compose',{...example,items:[{...example.items[0],brush:'missing'}]}),/missing/);
  assert.equal(mock.app.activeDocument,prior);assert.equal(mock.app.documents.length,open);
  assert.ok(call('preview',{handle:demo.handle}).preview);
  mock.brokenPreview=true;
  const retry=call('compose',scene);
  assert.match(retry.previewError,/failure/);
  assert.throws(()=>call('export',{format:'ai',handle:retry.handle}),/preview/);
  mock.brokenPreview=false;call('preview',{handle:retry.handle});call('export',{format:'ai',handle:retry.handle});
  assert.equal(mock.original.pageItems.length,0);
  console.log('PASS simulated Illustrator JSX: handles, layers, curve geometry, brush, text, export routing, preview gate, failed draft cleanup and document switch refusal');
 }finally{
  for(const file of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,file));
  fs.rmdirSync(dir);
 }
}
try{
 rpc();
 validate();simulate();
 require('./verify-extended.cjs').run();
 if(process.argv.includes('--desktop')){if(!require('./desktop-test.cjs').run().passed)process.exitCode=1;}
 else console.log('Desktop creation not requested. Use --desktop only for a new Illustrator test document.');
}catch(e){console.error(e.stack);process.exitCode=1;}
