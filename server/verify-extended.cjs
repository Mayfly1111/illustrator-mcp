'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {check,tools,edits}=require('./catalog.cjs');
const {host}=require('./mock-illustrator.cjs');
const service=require('./illustrator.cjs');
const {svg}=require('./svg.cjs');
const blue='#193659',gold='#FEDC79';
const gradient={type:'linear',stops:[{at:0,color:blue},{at:38,color:'#227889',opacity:80},{at:100,color:gold}]};
const square={kind:'rect',x:1,y:2,width:10,height:10,fill:blue};
const curve={kind:'path',name:'Cubic',stroke:blue,knots:[
  {anchor:[2,5],right:[12,2]},{anchor:[35,15],left:[22,28],right:[42,8]},{anchor:[56,24],left:[51,19]}]};
const line={kind:'line',from:[0,0],to:[2,2],stroke:gold};
const title={kind:'text',x:3,y:18,text:'排版',fontSize:6,tracking:25};
const star={kind:'star',cx:20,cy:30,radius:10,points:5,innerRadius:4,gradient};
const fake='f'.repeat(32);
const norm=(name,args)=>check('illustrator_'+name,args).args;
function validateExtras(){
  const invalid=[
    ['compose',{items:[square],width:5,height:5,units:'px'}],
    ['add',{items:[{...star,innerRadius:11}]}],['add',{items:[{...star,fill:blue}]}],
    ['add',{items:[{...line,to:[0,0]}]}],['add',{items:[{...line,fill:blue}]}],
    ['add',{items:[{...line,strokeWidth:500}]}],['add',{items:[{...line,dashes:[1]}]}],
    ['add',{items:[{...line,dashOffset:2}]}],['add',{items:[{...star,radius:0}]}],
    ['add',{items:[{kind:'arc',cx:1,cy:2,radius:1,sweep:0,stroke:blue}]}],
    ['add',{items:[{kind:'spiral',cx:1,cy:2,radius:1,endRadius:1,turns:3,stroke:blue}]}],
    ['add',{items:[{...title,kind:'areaText'}]}],['add',{items:[{...star,points:2}]}],
    ['add',{items:[{...star,gradient:{...gradient,stops:gradient.stops.slice(0,2)}}]}],
    ['add',{items:[{...star,gradient:{...gradient,stops:[...gradient.stops,gradient.stops[2]]}}]}],
    ['add',{items:[{...star,gradient:{...gradient,stops:gradient.stops.map(s=>({...s,opacity:-1}))}}]}],
    ['add',{items:[{...star,cx:16300}]}],['objects',{ids:['a','a']}],['path_info',{id:'bad input'}],
    ['style',{ids:['a']}],['style',{ids:['a'],clearFill:false}],['style',{ids:['a'],clearStroke:true,strokeWidth:1}],
    ['edit_path',{action:'set',id:'a',index:0}],['edit_path',{action:'split',id:'a',index:0,t:1}],
    ['edit_path',{action:'reverse',id:'a',anchor:[1,1]}],['edit_path',{action:'remove',id:'a',index:-1}],
    ['edit_path',{action:'replace',id:'a',knots:[]}],['edit_text',{id:'a'}],['edit_text',{id:'a',fontSize:600}],
    ['style',{ids:['a'],stroke:gold,clearStroke:true}],['style',{ids:['a'],gradient,fillSwatch:'Ink'}],
    ['transform',{ids:['a']}],['transform',{ids:['a'],scaleStrokes:true,rotate:20}],
    ['transform',{ids:['a'],rotate:15,maxSide:1234}],['transform',{ids:['a'],copy:true,file:'foo'}],
    ['repeat',{ids:['a'],mode:'grid',columns:2,rows:1}],['repeat',{ids:['a'],mode:'grid',columns:1,rows:1}],
    ['repeat',{ids:['a'],mode:'grid',columns:30,rows:20,stepX:1,stepY:1}],
    ['repeat',{ids:['a'],mode:'radial',count:4,center:[1,2],angleStep:360}],
    ['repeat',{ids:['a'],mode:'radial',count:4,center:[1,2],stepX:2}],
    ['repeat',{ids:['a'],mode:'grid',rows:1,columns:4,stepX:8000}],
    ['align',{ids:['a'],vertical:'top'}],['align',{ids:['a','b']}],
    ['align',{ids:['a','b'],relativeTo:'key',keyId:'c',horizontal:'center'}],
    ['distribute',{ids:['a','b'],axis:'x'}],['distribute',{ids:['a','b'],axis:'y',mode:'centers',gap:3}],
    ['group',{action:'create',ids:['a']}],['group',{action:'ungroup',ids:['a','b']}],
    ['arrange',{id:'a'}],['select',{action:'clear',ids:['a']}],['select',{action:'add'}],
    ['layer',{action:'update',name:'A'}],['layer',{action:'create',name:'A',rename:'B'}],
    ['artboard',{action:'update',index:0}],['artboard',{action:'add',width:8,height:8}],
    ['artboard',{action:'add',width:8000,height:8,x:0,y:0}],['artboard',{action:'activate',index:0,name:'test'}],
    ['clip',{action:'create',maskId:'a',ids:['a','b']}],['clip',{action:'release',id:'a',maskId:'a'}],
    ['guides',{}],['guides',{x:[]}],['palette',{swatches:[{name:'No color'}]}],
    ['palette',{swatches:[{name:'A',hex:blue},{name:'A',hex:gold}]}],
    ['palette',{swatches:[{name:'A',hex:blue,cmyk:[0,0,0,0]}]}],['palette',{swatches:[{name:'Ink',cmyk:[1,2,3,111]}]}],
    ['svg',{width:30,height:20,items:[{...square,fillSwatch:'Ink'}]}],
    ['svg',{width:30,height:20,items:[{...title,kind:'areaText',width:4,height:2}]}],
    ['svg',{width:30,height:20,items:[{...line,stroke:'url(#x)'}]}]
  ];
  for(const [name,args] of invalid)assert.throws(()=>norm(name,edits.has(name)?{...args,handle:fake}:args),Error,name+JSON.stringify(args));
  for(const key of edits){
    assert.throws(()=>norm(key,{}),/handle/);
    const row=tools.find(t=>t.name==='illustrator_'+key);
    assert.equal(row.annotations.readOnlyHint,false);
    assert.equal(row.inputSchema.additionalProperties,false);
  }
  console.log('PASS '+invalid.length+' additional rejected inputs and '+edits.size+' required edit handles');
}
function offline(){
  const {fillBox}=require('./geometry.cjs');
  assert.deepEqual(fillBox({kind:'path',knots:[{anchor:[0,0],right:[0,12]},{anchor:[12,0],left:[12,12]}]}),[0,0,12,9]);
  const art=[star,{kind:'polygon',cx:30,cy:20,sides:6,radius:10,fill:gold},
    {kind:'arc',cx:20,cy:20,sweep:-180,radius:6,stroke:blue},
    {kind:'arc',cx:5,cy:7,radius:3,sweep:360,gradient:{...gradient,type:'radial'}},
    {kind:'spiral',cx:60,cy:40,radius:0,endRadius:18,turns:3,clockwise:false,stroke:blue},
    {...line,dashes:[1,.5],dashOffset:.5,join:'miter',cap:'butt'},
    {kind:'pathText',text:'<title> & 星',fontSize:4,knots:curve.knots,align:'center'},
    {...title,text:'ABC\nDEF',leading:7.5,layer:'"</g><script>'}];
  const s=norm('svg',{width:90,height:90,items:art});
  assert.equal(s.items[0].knots.length,10);
  assert.equal(s.items[1].knots.length,6);
  assert.equal(s.items[2].knots.length,5);
  assert.equal(s.items[3].knots.length,8);assert.ok(s.items[3].closed);
  assert.equal(s.items[4].knots.length,37);
  const xml=svg(s);
  assert.ok(xml.includes('gradientUnits="userSpaceOnUse"'));
  for(const token of ['<linearGradient','<radialGradient','<textPath','stop-opacity="0.8"','stroke-dasharray="1 0.5"',
    'stroke-linecap="butt"','letter-spacing="0.15"','&lt;title&gt; &amp; 星','y="25.5"','startOffset="50%"'])assert.ok(xml.includes(token),token);
  assert.ok(!xml.includes('<script>'));
  assert.equal(art[0].kind,'star');
  assert.equal(art[0].layer,undefined);
  console.log('PASS five new path generators, cubic arcs, SVG gradients, dashes, tracking, path text and escaping');
}
function close(actual,target,tol=1e-6){
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-target)<tol,'expected '+target+', got '+actual);
}
function sample(k,v,t){
  const a=k.anchor,b=k.right||a,d=v.anchor,c=v.left||d,r=1-t;
  return [0,1].map(i=>a[i]*r*r*r+3*b[i]*t*r*r+3*c[i]*t*t*r+d[i]*t*t*t);
}
function checkSplit(old,after,f){
  for(let j=0;j<=100;j++){
    const t=j/100,point=sample(old[0],old[1],t);
    const split=t<=f?sample(after[0],after[1],t/f):sample(after[1],after[2],(t-f)/(1-f));
    split.forEach((n,i)=>close(n,point[i]));
  }
}
function exercise(dir){
  const {mock,bridge}=host(dir);
  const server=service.newServer(bridge,dir),called=new Set();
  let request=0,handle;
  function rpc(key,args={}){
    const reply=server.request({jsonrpc:'2.0',id:++request,method:'tools/call',params:{name:'illustrator_'+key,arguments:args}});
    if(reply.error||reply.result?.isError)throw Error(reply.error?.message||reply.result.content[0].text);
    called.add(key);
    return JSON.parse(reply.result.content[0].text);
  }
  const run=(key,args={})=>rpc(key,{handle,...args});
  const get=id=>run('objects',{ids:[id],includeText:true}).items[0];
  const pathInfo=id=>run('path_info',{id});
  const edit=(id,action,patch={})=>run('edit_path',{id,action,...patch});
  const append=items=>run('add',{items}).ids;
  const did=()=>mock.app.activeDocument;
  const lookup=id=>did().getPageItemFromUuid(id);
  const initial={width:240,height:160,units:'pt',items:[square,curve,title,star]};
  assert.ok(rpc('status').connected);assert.ok(rpc('launch').connected);
  assert.ok(rpc('fonts',{query:'yahei'}).total);assert.ok(rpc('brushes').total);
  rpc('svg',{...initial,name:'Local test'});
  mock.rejectAnchorRead=true;
  const result=rpc('compose',initial);
  mock.rejectAnchorRead=false;
  handle=result.handle;
  const [box,cubic,text,shape]=result.ids;
  assert.equal(result.ids.length,4);assert.equal(result.units,'pt');
  assert.equal(run('document').objectCount,4);
  assert.ok(result.preview);
  assert.equal(get(text).text,'排版');
  assert.ok(!('text' in run('objects',{ids:[text]}).items[0]));
  assert.equal(run('objects',{kind:'path',query:'CUB'}).items[0].id,cubic);
  assert.equal(run('objects',{offset:1,limit:1}).nextOffset,2);
  assert.equal(run('objects',{layer:'Artwork'}).total,4);
  assert.equal(get(shape).fill.kind,'linear');
  assert.equal(get(shape).fill.stops,3);
  close(get(box).bounds.width,10);close(run('objects',{ids:[box],units:'mm'}).items[0].bounds.width,10*25.4/72);
  assert.throws(()=>run('transform',{ids:['not-found'],dx:10}),/no longer exists/);
  assert.throws(()=>rpc('transform',{ids:[box],dx:1,handle:fake}),/expired/);
  assert.throws(()=>run('objects',{ids:['missing']}),/no longer exists/);
  assert.equal(pathInfo(cubic).units,'pt');
  assert.equal(run('path_info',{id:cubic,offset:1,limit:1}).nextOffset,2);
  const pathBefore=pathInfo(cubic).knots;
  edit(cubic,'split',{index:0,t:.37});
  const split=pathInfo(cubic).knots;
  assert.equal(split.length,4);checkSplit(pathBefore,split,.37);
  assert.throws(()=>edit(cubic,'split',{index:3}),/closing/);
  assert.throws(()=>edit(cubic,'set',{index:10,anchor:[1,2]}),/bounds/);
  edit(cubic,'set',{index:0,anchor:[4,10]});
  const moved=pathInfo(cubic).knots[0];
  close(moved.right[0],split[0].right[0]+2);close(moved.right[1],split[0].right[1]+5);
  edit(cubic,'remove',{index:1});
  edit(cubic,'replace',{knots:curve.knots});
  assert.deepEqual(pathInfo(cubic).knots,pathBefore);
  edit(cubic,'reverse');assert.deepEqual(pathInfo(cubic).knots[0].right,pathBefore[2].left);
  edit(cubic,'reverse');edit(cubic,'close');assert.ok(pathInfo(cubic).closed);
  edit(cubic,'split',{index:2});assert.equal(pathInfo(cubic).total,4);
  edit(cubic,'open');
  const beforeFail=pathInfo(cubic);
  mock.failPathOnce=true;
  assert.throws(()=>edit(cubic,'remove',{index:1}),/failure/);
  assert.deepEqual(pathInfo(cubic),beforeFail);
  assert.throws(()=>edit(box,'open'),/fill/);
  assert.throws(()=>run('export',{format:'ai'}),/preview/);
  const updated=run('style',{ids:[cubic],stroke:gold,strokeWidth:.15,dashes:[2,1],cap:'butt',join:'bevel',preview:true});
  assert.equal(updated.needsPreview,false);assert.ok(updated.preview);
  assert.deepEqual(Array.from(lookup(cubic).strokeDashes),[2,1]);
  assert.equal(lookup(cubic).strokeCap,4);assert.equal(lookup(cubic).strokeJoin,6);
  assert.ok(run('export',{format:'png'}).bytes>16);
  run('style',{ids:[cubic],dashes:[]});assert.equal(Object.keys(lookup(cubic).strokeDashes).length,0);
  assert.throws(()=>run('style',{ids:[cubic],fill:blue}),/Close/);
  assert.throws(()=>run('style',{ids:[box,text],fill:gold}),/ordinary/);
  assert.equal(get(box).fill.hex,blue);
  run('style',{ids:[box,shape],gradient:{...gradient,type:'radial'},opacity:74});
  assert.equal(get(box).opacity,74);assert.equal(get(shape).fill.kind,'radial');
  assert.equal(lookup(box).fillColor.gradient,lookup(shape).fillColor.gradient);
  run('palette',{swatches:[{name:'Night',hex:blue},{name:'Ink',cmyk:[73,29,0,80]}]});
  assert.equal(run('swatches',{query:'ight'}).items[0].color.hex,blue);
  assert.throws(()=>run('palette',{swatches:[{name:'New',hex:gold},{name:'Night',hex:gold}]}),/exists/);
  assert.equal(run('swatches').total,2);
  run('style',{ids:[box],fillSwatch:'Ink',strokeSwatch:'Night',strokeWidth:.1});
  assert.deepEqual(get(box).fill.cmyk,[73,29,0,80]);assert.equal(get(box).stroke.hex,blue);
  const current=did().pageItems.length;
  assert.throws(()=>append([square,{...square,layer:'Temporary',strokeSwatch:'Missing'}]),/swatch/);
  assert.equal(did().pageItems.length,current);
  assert.equal(did().layers.length,1);
  run('edit_text',{id:text,text:'星轨\n2027',fill:gold,font:'MicrosoftYaHei',tracking:85,leading:6.2,fontSize:5,align:'center'});
  assert.equal(get(text).text,'星轨\r2027');assert.equal(get(text).font,'MicrosoftYaHei');
  close(get(text).tracking,85);close(get(text).fontSize,5);close(get(text).leading,6.2);
  assert.throws(()=>run('edit_text',{id:text,font:'Missing',text:'bad'}),/Missing/);
  assert.equal(get(text).text,'星轨\r2027');
  const outline=run('outline_text',{id:text,dx:20,name:'Outlined'});
  assert.equal(get(outline.id).kind,'group');assert.equal(get(text).kind,'text');
  const [area,onpath]=append([{...title,kind:'areaText',width:80,height:20},{kind:'pathText',text:'沿路径',fontSize:4,knots:curve.knots}]);
  assert.equal(get(area).text,'排版');assert.equal(get(onpath).text,'沿路径');
  const checks=run('preflight');
  assert.equal(checks.liveText.count,3);assert.ok(checks.fonts.includes('MicrosoftYaHei'));assert.equal(checks.thinStrokes.count,2);
  console.log('PASS JSX cubic subdivision at 101 samples, path rollback, typography, outline copy, palette, preflight and preview gates');

  const [a,b,c]=append([0,1,2].map((v,i)=>({...square,x:[2,22,52][i],y:[4,12,30][i],width:[6,12,8][i],layer:'Geometry'})));
  const xs=()=>[a,b,c].map(id=>get(id).bounds.x);
  run('align',{ids:[c,a,b],relativeTo:'key',keyId:b,vertical:'center'});
  for(const id of [a,b,c])close(get(id).bounds.cy,17);
  run('distribute',{ids:[b,c,a],axis:'x'});
  assert.deepEqual(xs(),[2,24,52]);
  run('distribute',{ids:[b,c,a],axis:'x',mode:'centers'});
  close(get(b).bounds.cx,30.5);
  run('distribute',{ids:[c,b,a],axis:'x',gap:3});
  assert.deepEqual(xs(),[2,11,26]);
  run('align',{ids:[c],relativeTo:'artboard',horizontal:'right',vertical:'bottom'});
  close(get(c).bounds.x,232);close(get(c).bounds.y,150);
  const before=xs();
  mock.failMoveId=b;
  assert.throws(()=>run('align',{ids:[a,b,c],horizontal:'right'}),/Move failure/);
  mock.failMoveId=null;assert.deepEqual(xs(),before);
  const copy=run('transform',{ids:[a],dx:5,dy:-3,scaleX:200,scaleY:100,mirror:'horizontal',rotate:90,copy:true});
  const v=get(copy.ids[0]).bounds;
  close(v.width,10);close(v.height,12);close(v.cx,10);close(v.cy,14);close(get(a).bounds.width,6);
  const strokedCopy=run('transform',{ids:[box],scaleX:400,scaleY:100,scaleStrokes:true,rotate:180,copy:true});
  close(get(strokedCopy.ids[0]).strokeWidth,.2);close(get(box).strokeWidth,.1);
  const fixedWidth=run('transform',{ids:[box],scaleX:80,mirror:'horizontal',rotate:-180,copy:true});
  close(get(fixedWidth.ids[0]).strokeWidth,.1);
  const grid=run('repeat',{ids:[b],mode:'grid',columns:3,rows:2,stepX:3,stepY:8});
  assert.equal(grid.ids.length,5);close(get(grid.ids[4]).bounds.x,17);close(get(grid.ids[4]).bounds.y,20);
  const rad=run('repeat',{ids:[a],mode:'radial',center:[5,27],count:4});
  assert.equal(rad.ids.length,3);
  close(get(rad.ids[0]).bounds.cx,15);close(get(rad.ids[0]).bounds.cy,27);
  close(get(rad.ids[1]).bounds.cx,5);close(get(rad.ids[1]).bounds.cy,37);
  const upright=run('repeat',{ids:[a,b],mode:'radial',center:[5,27],count:3,rotateCopies:false});
  close(get(upright.ids[1]).bounds.cx-get(upright.ids[0]).bounds.cx,get(b).bounds.cx-get(a).bounds.cx);
  run('select',{action:'replace',ids:[a,b]});run('select',{action:'add',ids:[c]});
  assert.equal(run('objects',{selectedOnly:true}).total,3);
  run('select',{action:'clear'});assert.equal(run('objects',{selectedOnly:true}).total,0);
  assert.throws(()=>run('group',{action:'create',ids:[a,box]}),/same layer/);
  const nativeLookup=did().getPageItemFromUuid;
  did().getPageItemFromUuid=function(id){return id===a?null:nativeLookup.call(this,id);};
  const group=run('group',{action:'create',ids:[a,b],name:'Pair'});
  did().getPageItemFromUuid=function(id){
    if(id===group.id)throw Error('Stale group index');
    return nativeLookup.call(this,id);
  };
  assert.equal(get(a).parentId,group.id);assert.equal(get(group.id).children,2);
  assert.throws(()=>run('transform',{ids:[group.id,a],dx:10}),/child/);
  run('group',{action:'ungroup',id:group.id});
  did().getPageItemFromUuid=nativeLookup;
  assert.throws(()=>run('group',{action:'ungroup',id:group.id}),/no longer exists/);
  assert.ok(!get(a).parentId);
  const mask=run('clip',{action:'create',maskId:b,ids:[a]});
  mock.badClipProxy=true;
  assert.equal(get(mask.id).clipped,true);assert.equal(get(b).clipping,true);
  assert.throws(()=>run('arrange',{id:b,order:'back'}),/mask/);
  assert.throws(()=>edit(b,'reverse'),/ordinary/);
  run('clip',{action:'release',id:mask.id});
  mock.badClipProxy=false;
  assert.equal(get(b).clipping,false);run('group',{action:'ungroup',id:mask.id});
  const compound=run('compound_path',{ids:[a,b],dx:7});
  assert.equal(get(compound.id).children,2);assert.equal(get(compound.id).kind,'compound');
  assert.equal(get(a).kind,'path');assert.equal(get(b).kind,'path');
  assert.throws(()=>run('compound_path',{ids:[box,cubic]}),/closed/);
  console.log('PASS JSX transforms, distribution, mirrored copies, radial/grid repeats, selection, grouping, clipping and compound shapes');
  run('layer',{action:'create',name:'Details'});
  assert.throws(()=>run('layer',{action:'create',name:'Details'}),/exists/);
  run('arrange',{id:c,layer:'Details',order:'front',name:'Moved'});
  assert.equal(get(c).name,'Moved');assert.equal(get(c).layer,'Details');
  run('layer',{action:'update',name:'Details',rename:'New layer',locked:true});
  did().getPageItemFromUuid=function(id){return id===c?null:nativeLookup.call(this,id);};
  assert.throws(()=>run('transform',{ids:[c],dx:8}),/locked/);
  did().getPageItemFromUuid=nativeLookup;
  assert.throws(()=>append([{...square,layer:'New layer'}]),/unlocked/);
  run('layer',{action:'update',name:'New layer',locked:false,visible:false});
  assert.throws(()=>run('style',{ids:[c],opacity:50}),/hidden/);
  run('layer',{action:'update',name:'New layer',visible:true});
  const board=run('artboard',{action:'add',name:'Other',x:250,y:5,width:180,height:120});
  assert.equal(board.index,1);assert.equal(board.activeArtboard,1);
  run('artboard',{action:'update',index:1,width:200,height:110});
  assert.equal(run('document').artboards[1].widthPt,200);
  const [onBoard]=append([square]);
  close(get(onBoard).bounds.x,1);close(get(onBoard).bounds.y,2);
  const guides=run('guides',{x:[3,197],y:[5,105],preview:true});
  assert.equal(guides.ids.length,4);assert.equal(run('preflight').guides.count,4);
  const previousLookup=did().getPageItemFromUuid;
  did().getPageItemFromUuid=function(id){return guides.ids.includes(id)?null:previousLookup.call(this,id);};
  try{assert.equal(get(guides.ids[0]).kind,'guide');}
  finally{did().getPageItemFromUuid=previousLookup;}
  assert.deepEqual(pathInfo(guides.ids[0]).knots.map(k=>k.anchor),[[3,0],[3,110]]);
  assert.deepEqual(pathInfo(guides.ids[2]).knots.map(k=>k.anchor),[[0,5],[200,5]]);
  assert.throws(()=>run('transform',{ids:[guides.ids[0]],dx:1}),/guide/);
  run('preview');
  did().artboards.setActiveArtboardIndex(0);
  assert.throws(()=>run('export',{format:'ai'}),/Artboard changed/);
  close(get(onBoard).bounds.x,251);close(get(onBoard).bounds.y,7);
  run('artboard',{action:'activate',index:1});
  assert.throws(()=>run('export',{format:'ai'}),/preview/);
  mock.brokenPreview=true;
  const partial=run('transform',{ids:[onBoard],dx:4,preview:true});
  assert.equal(partial.needsPreview,true);assert.match(partial.previewError,/failure/);
  assert.throws(()=>run('export',{format:'ai'}),/preview/);
  mock.brokenPreview=false;
  run('preview');run('export',{format:'ai'});
  const doc=did();
  mock.original.activate();
  assert.throws(()=>run('add',{items:[square]}),/changed/);
  assert.throws(()=>run('style',{ids:[box],fill:blue}),/changed/);
  assert.equal(mock.original.pageItems.length,0);
  assert.equal(mock.original.layers.length,1);
  doc.activate();
  lookup(box).remove();
  assert.throws(()=>run('add',{items:[square]}),/changed/);
  assert.deepEqual([...called].sort(),tools.map(t=>t.name.replace('illustrator_','')).sort());
  console.log('PASS artboard-relative coordinates, layer locks, guide bounds, active document and board guards');
  console.log('PASS '+called.size+'/'+tools.length+' tools exercised through JSON-RPC, '+request+' requests (simulated desktop)');
  const report={font:'MicrosoftYaHei'};
  const plan=require('./desktop-features.cjs').featurePlan({call:rpc,id:'local',report,keepFile(label,p){assert.ok(fs.existsSync(p));}});
  for(const [label,work] of plan){
    try{work();}catch(e){throw Error(label+' '+e.stack);}
  }
  assert.equal(report.drawing.preflight.guides,4);
  console.log('PASS '+plan.length+' desktop probe definitions in simulated Illustrator');
  const workflow=require('./workflow.cjs');
  const local=workflow.render({server});
  assert.equal(local.objects,155);assert.equal(local.layers,5);
  assert.equal(fs.readFileSync(local.file,'utf8'),fs.readFileSync(path.join(__dirname,'..','examples','星轨-绘图示例.svg'),'utf8').replace(/\r\n/g,'\n'));
  const desktop=workflow.render({server,desktop:true,save:true});
  assert.ok(fs.existsSync(desktop.file)&&fs.existsSync(desktop.preview));
  assert.equal(desktop.preflight.objects,167);assert.equal(desktop.preflight.liveText.count,2);
  assert.equal(desktop.scale.major,12);assert.equal(desktop.scale.minor,60);
  assert.ok(desktop.scale.maxWidthErrorMm<.001);
  const sample=rpc('objects',{layer:'02 · Scale',kind:'path',units:'mm',limit:100});
  assert.equal(workflow.inspectScale(sample).positions,72);
  const lower=sample.items.find(t=>Math.abs(t.bounds.cx-45)<.01&&t.bounds.cy>85);
  for(const t of sample.items)if(t.parentId===lower.parentId)t.strokeWidth*=100;
  assert.throws(()=>workflow.inspectScale(sample),/stroke widths/);
  const starTest=require('./star-trails-test.cjs').run({server,folder:dir,log(){}});
  assert.ok(starTest.passed,JSON.stringify(starTest.failures));
  assert.equal(starTest.savedScale.positions,72);
  assert.equal(mock.original.pageItems.length,0);
  console.log('PASS Star Trails desktop workflow in simulation, including rejection of 100x strokes on six ticks');
}
function run(){
  validateExtras();offline();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'illustrator-ext-'));
  try{exercise(dir);}
  finally{
    for(const f of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,f));
    fs.rmdirSync(dir);
  }
}
module.exports={run};
if(require.main===module)run();
