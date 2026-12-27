'use strict';
// Fixed probes for a new Illustrator document. Independent checks keep running
// when a host-specific capability (e.g. a text factory) is unavailable.
const assert=require('node:assert/strict');
function featurePlan({call,report,id,keepFile}){
  const checks=[];
  const check=(label,fn)=>checks.push([label,fn]);
  const dark='#133553',warm='#F15D3D',teal='#007A78',light='#F7EDD2',gold='#F6AD38';
  const gradient={type:'linear',stops:[{at:0,color:warm},{at:48,color:gold},{at:100,color:teal,opacity:80}]};
  const measure=(n,target,tol=.08)=>assert.ok(Number.isFinite(n)&&Math.abs(n-target)<tol,'Expected '+target+', received '+n);
  const layer='Shapes';
  const rect=(x,y,width,height,fill)=>({kind:'rect',layer,x,y,width,height,fill});
  const circle=(x,y,size,fill)=>({...rect(x,y,size,size,fill),kind:'ellipse'});
  const curve={kind:'path',layer,name:'Bezier',stroke:teal,strokeWidth:1,knots:[
    {anchor:[10,57],right:[24,34]},{anchor:[54,57],left:[40,80]}]};
  let handle,paper,pen,r1,r2,r3,outer,inner,mask,content;
  function run(name,args={}){
    if(!handle)throw Error('No new test document available');
    return call(name,{...args,handle});
  }
  const info=uuid=>run('objects',{ids:[uuid],includeText:true}).items[0];
  const append=items=>run('add',{items}).ids;
  check('New drawing and UUID query',()=>{
    const result=call('compose',{name:'Drawing tools '+id,width:120,height:88,units:'mm',maxSide:720,items:[
      {...rect(0,0,120,88,light),layer:'Paper',name:'Paper'},curve,
      rect(9,26,5,5,warm),rect(20,28,7,7,gold),rect(36,24,8,8,teal),
      circle(56,25,12,dark),circle(59,28,6,light),circle(91,24,16,teal),rect(89,31,20,4,warm)
    ]});
    handle=result.handle;
    assert.ok(handle);assert.equal(result.ids.length,9);
    [paper,pen,r1,r2,r3,outer,inner,mask,content]=result.ids;
    assert.equal(info(paper).name,'Paper');
    report.drawing={unit:result.units,objects:result.ids.length};
  });
  check('Read and split a native cubic path',()=>{
    const before=run('path_info',{id:pen});
    assert.equal(before.total,2);measure(before.knots[0].right[0],24);
    run('edit_path',{id:pen,action:'split',index:0,t:.5});
    const after=run('path_info',{id:pen});
    assert.equal(after.total,3);measure(after.knots[1].anchor[0],32);measure(after.knots[1].anchor[1],57);
  });
  check('Append 5 editable geometric paths',()=>{
    const ids=append([
      {kind:'line',from:[8,21],to:[112,21],stroke:dark,strokeWidth:.28,layer},
      {kind:'polygon',cx:14,cy:13,radius:5,sides:6,fill:teal,layer},
      {kind:'star',cx:36,cy:13,radius:6,innerRadius:2.7,points:5,fill:warm,layer},
      {kind:'arc',cx:60,cy:13,radius:5,startAngle:130,sweep:280,stroke:gold,strokeWidth:2,layer},
      {kind:'spiral',cx:83,cy:13,radius:.3,endRadius:6,turns:2.35,stroke:dark,strokeWidth:.7,layer}
    ]);
    const rows=run('objects',{ids});
    assert.equal(rows.total,5);assert.ok(rows.items.every(x=>x.kind==='path'));
    assert.equal(rows.items[2].anchors,10);
  });
  check('Gradient, stroke caps and dashes',()=>{
    run('style',{ids:[pen],stroke:dark,cap:'round',join:'round',dashes:[2,1],strokeWidth:.7});
    measure(info(pen).strokeWidth,.7);
    run('style',{ids:[r1],gradient});
    const fill=info(r1).fill;
    assert.equal(fill.type,'GradientColor');assert.equal(fill.stops,3);
    run('style',{ids:[r3],gradient:{...gradient,type:'radial'}});
    assert.equal(info(r3).fill.kind,'radial');
  });
  check('Process swatches and palette lookup',()=>{
    const key='MCP '+id;
    run('palette',{swatches:[{name:key+' warm',hex:warm},{name:key+' ink',cmyk:[65,32,2,15]}]});
    assert.equal(run('swatches',{query:key}).total,2);
    run('style',{ids:[r2],fillSwatch:key+' warm'});
    assert.ok(info(r2).fill);
  });
  check('Align and distribute by bounds',()=>{
    const ids=[r1,r2,r3];
    run('align',{ids,relativeTo:'key',keyId:r1,vertical:'top'});
    run('distribute',{ids,axis:'x',gap:5});
    const items=run('objects',{ids}).items;
    measure(items[1].bounds.y,26);measure(items[2].bounds.x,31);
  });
  check('Mirrored, rotated and scaled duplicate',()=>{
    const ids=run('transform',{ids:[outer],copy:true,mirror:'horizontal',scaleX:70,rotate:90,dx:15,dy:0}).ids;
    const v=info(ids[0]);measure(v.bounds.cx,77);measure(v.bounds.width,8.4);
    measure(info(outer).bounds.cx,62);
  });
  check('Grid and radial repetition',()=>{
    const dots=append([circle(58,48,2,teal),circle(92,47,2,warm)]);
    const grid=run('repeat',{ids:[dots[0]],mode:'grid',rows:3,columns:4,stepX:5,stepY:5});
    assert.equal(grid.ids.length,11);measure(info(grid.ids[10]).bounds.y,58);
    const ring=run('repeat',{ids:[dots[1]],mode:'radial',center:[93,56],count:12});
    assert.equal(ring.ids.length,11);measure(info(ring.ids[2]).bounds.cx,101);
  });
  check('Select, group and ungroup objects',()=>{
    const ids=[r1,r2,r3];
    const test=report.drawing.group={phase:'select',ids};
    run('select',{action:'replace',ids});
    assert.equal(run('objects',{selectedOnly:true,ids}).total,3);
    run('select',{action:'clear'});
    test.phase='create';
    const group=run('group',{action:'create',ids,name:'Tiles'});
    test.phase='inspect';test.id=group.id;
    assert.equal(info(group.id).children,3);
    test.phase='ungroup';
    const released=run('group',{action:'ungroup',id:group.id}).ids;
    assert.equal(released.length,3);
    test.phase='verify';
    const objects=run('objects',{ids:released}).items;
    assert.ok(objects.length===3&&objects.every(t=>!t.parentId));
    test.phase='done';
  });
  check('Clipping group and mask readback',()=>{
    const clip=run('clip',{action:'create',maskId:mask,ids:[content]});
    const actual=info(clip.id);
    assert.ok(actual.clipped);assert.equal(actual.children,2);
  });
  check('Compound of two closed paths',()=>{
    const compound=run('compound_path',{ids:[outer,inner],dx:0,dy:42,name:'Ring'});
    assert.equal(compound.components,2);
    assert.equal(info(compound.id).children,2);
  });
  check('Layers and stacking order',()=>{
    run('layer',{action:'create',name:'New layer'});
    run('layer',{action:'update',name:'New layer',rename:'Accents'});
    run('arrange',{id:pen,name:'Wave',layer:'Accents',order:'front'});
    const result=info(pen);assert.equal(result.name,'Wave');assert.equal(result.layer,'Accents');
  });
  check('Artboard and guides',()=>{
    const fresh=run('artboard',{action:'add',name:'Proof',x:130,y:0,width:80,height:60});
    try{
      assert.equal(fresh.activeArtboard,1);
      run('artboard',{action:'update',index:1,width:90});
      const guide=run('guides',{x:[4,86],y:[4,56]});
      assert.equal(guide.ids.length,4);
      const items=run('objects',{ids:guide.ids,kind:'guide'}).items;
      assert.equal(items.length,4);
      report.drawing.guideBounds=items.map(t=>t.bounds);
      for(let i=0;i<4;i++){
        const b=items[i].bounds;
        measure(b.x,[4,86,0,0][i]);measure(b.y,[0,0,4,56][i]);
        measure(b.width,i<2?0:90);measure(b.height,i<2?60:0);
      }
      const shape=run('path_info',{id:guide.ids[0]});
      measure(shape.knots[1].anchor[1],60);
    }finally{run('artboard',{action:'activate',index:0});}
  });
  check('Update Chinese text, tracking and outlined copy',()=>{
    const font=report.font&&report.font!=='Document default'?{font:report.font}:{};
    const text=append([{kind:'text',layer:'Labels',text:'星',x:8,y:74,fontSize:6,fill:dark,...font}])[0];
    run('edit_text',{id:text,text:'星轨',tracking:80,leading:7,fontSize:5});
    assert.equal(info(text).text,'星轨');
    const outline=run('outline_text',{id:text,dy:7});
    assert.equal(info(outline.id).kind,'group');assert.equal(info(text).kind,'text');
  });
  check('Area type and type on a curve',()=>{
    const ids=append([
      {kind:'areaText',layer:'Labels',x:24,y:70,width:27,height:12,text:'VECTOR\nSTUDY',fontSize:3.5,leading:4.4,fill:dark},
      {kind:'pathText',layer:'Labels',knots:[{anchor:[76,79],right:[86,65]},{anchor:[112,79],left:[101,65]}],
        text:'ON A CURVE',fontSize:3.6,fill:teal,tracking:120,align:'center'}
    ]);
    assert.equal(run('objects',{ids,kind:'text'}).total,2);
  });
  check('Drawing preflight and edited preview',()=>{
    run('artboard',{action:'activate',index:0});
    const result=run('preflight',{minStrokePt:.25,limit:3});
    assert.ok(result.objects>=9);
    report.drawing.preflight={text:result.liveText.count,guides:result.guides.count,objects:result.objects};
    const preview=run('preview',{maxSide:1000});
    keepFile('drawing',preview.preview);
    assert.equal(result.guides.count,4,'All four guides must persist after the artboard switch.');
  });
  return checks;
}
module.exports={featurePlan};
