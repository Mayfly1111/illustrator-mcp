'use strict';
// Run node workflow.cjs for a fresh offline SVG, or add --desktop for a new native
// Illustrator document. --desktop --save also writes an AI file after the PNG check.
const {newServer}=require('./illustrator.cjs');
const {pathFrom}=require('./geometry.cjs');
function compass({native=false,font}={}){
  const night='#0B1C35',sea='#103954',sky='#13647A',tide='#79CABB',cream='#FFF1C6',brass='#D8A453',sun='#F05A3F';
  const radial=(a,b,c)=>({type:'radial',stops:[{at:0,color:a},{at:62,color:b},{at:100,color:c}]});
  const items=[];
  let layer='01 · Enamel';
  const add=(name,shape)=>items.push({...shape,name,layer});
  const polar=(r,degrees,cx=45,cy=45)=>[cx+r*Math.cos(degrees*Math.PI/180),cy+r*Math.sin(degrees*Math.PI/180)];
  function circle(name,x,y,r,style){add(name,{kind:'ellipse',x:x-r,y:y-r,width:r*2,height:r*2,...style});}
  function ring(r,stroke,strokeWidth,extra={}){circle('Ring '+r,45,45,r,{stroke,strokeWidth,...extra});}
  function line(name,from,to,stroke,strokeWidth,other={}){add(name,{kind:'line',from,to,stroke,strokeWidth,...other});}
  function face(name,pts,fill){add(name,{kind:'path',knots:pts.map(anchor=>({anchor})),closed:true,fill});}
  function sparkle(name,cx,cy,r,fill){add(name,{kind:'star',cx,cy,points:4,radius:r,innerRadius:r*.26,fill});}

  circle('Metal rim',45,45,44.5,{fill:brass});
  circle('Deep sky',45,45,43.65,{gradient:radial(sky,sea,night)});
  ring(42.85,cream,.20);ring(38.8,brass,.22);ring(38.15,brass,.09);
  layer='02 · Scale';
  // In the desktop version only one sector is drawn. The rest are native group copies.
  for(let i=0;i<(native?6:72);i++){
    const major=i%6===0,angle=i*5-90;
    line('Tick '+i,polar(major?39.4:40.65,angle),polar(42,angle),major?cream:brass,major?.46:.16,{cap:'butt'});
  }

  layer='03 · Orbits';
  ring(28.5,tide,.16,{opacity:72});
  ring(27.8,tide,.28,{dashes:[.3,1.6],opacity:78});
  ring(19.6,brass,.14);
  ring(18.9,cream,.24,{dashes:[.22,1.6],opacity:62});
  for(const start of [-75,105]){
    add('Golden arc '+start,{kind:'arc',cx:45,cy:45,radius:25,startAngle:start,sweep:125,stroke:brass,strokeWidth:.32});
    circle('Satellite '+start,...polar(25,start+125),1.5,{fill:sun,stroke:cream,strokeWidth:.25});
    sparkle('Star '+start,...polar(25,start),2.25,cream);
  }
  for(const angle of [0,180]){
    sparkle('Side ornament '+angle,...polar(33.3,angle),2.8,brass);
    for(const delta of [-14,-9,9,14])circle('Pin '+angle+' '+delta,...polar(33.3,angle+delta),.32,{fill:tide});
  }
  for(let j=0;j<8;j++){
    const a=22.5+j*45;
    for(const delta of [-6,0,6])line('Sunburst '+j+' '+delta,polar(9,a+delta),polar(delta?14.3:16.8,a+delta),tide,delta?.18:.32);
    circle('Marker '+j,...polar(21.5,a),.41,{fill:cream});
  }

  layer='04 · Compass rose';
  circle('Rose base',45,45,11.1,{fill:night,stroke:brass,strokeWidth:.32});
  for(const angle of [45,135,225,315,0,90,180,270]){
    const main=angle%90===0;
    const tip=polar(main?23.2:16.4,angle),foot=polar(2.8,angle);
    const shade=main?brass:sky;
    const left=polar(main?6.1:5.6,angle-32),right=polar(main?6.1:5.6,angle+32);
    face('Light '+angle,[foot,left,tip],main?cream:tide);
    face('Shadow '+angle,[foot,tip,right],angle===270?sun:shade);
  }
  add('Bezel',{kind:'polygon',cx:45,cy:45,radius:6.25,sides:8,rotation:-67.5,fill:night,stroke:brass,strokeWidth:.4,join:'miter'});
  circle('Jewel',45,45,4.6,{gradient:radial('#FFB462','#F46145','#B12D32')});
  sparkle('Glint',45,45,3.35,cream);

  layer='05 · Lettering';
  const arc=pathFrom({kind:'arc',cx:45,cy:45,radius:31.3,startAngle:-152,sweep:124});
  add('Arc title',{kind:'pathText',knots:arc.knots,text:'STAR  ·  TRAILS',fontSize:3.65,tracking:225,align:'center',fill:cream,
    ...(native?{}:{font:'Georgia'})});
  add('Title',{kind:'text',text:'星  轨',fontSize:4.75,x:45,y:79.15,align:'center',fill:cream,
    ...(native?(font?{font}:{}):{font:'Microsoft YaHei'})});
  for(const dir of [-1,1]){
    line('Rule '+dir,[45+dir*9.8,77.3],[45+dir*15.5,77.3],brass,.24);
    circle('Finial '+dir,45+dir*16.6,77.3,.42,{fill:brass});
  }
  return {name:'星轨 · Star Trails',width:90,height:90,units:'mm',items};
}
function inspectScale(ticks){
  const sectors=new Map(),angles=new Set();
  const stats={ticks:ticks.total,groups:0,positions:0,major:0,minor:0,maxAngleErrorDeg:0,maxRadiusErrorMm:0,maxWidthErrorMm:0};
  if(ticks.units!=='mm'||ticks.total!==72||ticks.items.length!==72)throw Error('Expected 72 scale paths in millimeters.');
  for(const t of ticks.items){
    if(!t.parentId||!Number.isFinite(t.strokeWidth))throw Error('Missing tick group or stroke width.');
    const {cx,cy}=t.bounds,x=cx-45,y=cy-45,deg=Math.atan2(y,x)*180/Math.PI;
    const slot=Math.round(deg/5),major=slot%6===0;
    angles.add((slot+72)%72);
    sectors.set(t.parentId,(sectors.get(t.parentId)||0)+1);
    stats[major?'major':'minor']++;
    stats.maxAngleErrorDeg=Math.max(stats.maxAngleErrorDeg,Math.abs(deg-5*slot));
    stats.maxRadiusErrorMm=Math.max(stats.maxRadiusErrorMm,Math.abs(Math.hypot(x,y)-(major?40.7:41.325)));
    stats.maxWidthErrorMm=Math.max(stats.maxWidthErrorMm,Math.abs(t.strokeWidth-(major?.46:.16)));
  }
  stats.groups=sectors.size;stats.positions=angles.size;
  if(stats.groups!==12||[...sectors.values()].some(n=>n!==6)||stats.positions!==72||stats.major!==12||stats.minor!==60||
     !(stats.maxAngleErrorDeg<.15&&stats.maxRadiusErrorMm<.1&&stats.maxWidthErrorMm<.001))
    throw Error('Unexpected scale positions or stroke widths. '+JSON.stringify(stats));
  return stats;
}
function render({server=newServer(),desktop=false,save=false}={}){
  const call=(key,args={})=>JSON.parse(server.call('illustrator_'+key,args).content[0].text);
  if(!desktop)return call('svg',compass());
  const status=call('status');
  if(!status.running)throw Error('Open Illustrator before running the desktop example.');
  if(!status.connected&&!call('launch').connected)throw Error('Illustrator is unavailable.');
  const fonts=call('fonts',{query:'YaHei'});
  const scene=compass({native:true,font:fonts.items.find(t=>t.name==='MicrosoftYaHei')?.name});
  const result=call('compose',{...scene,maxSide:840});
  const handle=result.handle;
  const edit=(key,args)=>call(key,{...args,handle});
  const findId=name=>result.ids[scene.items.findIndex(item=>item.name===name)];
  const ticks=Array.from({length:6},(_,i)=>findId('Tick '+i));
  edit('edit_path',{id:ticks[0],action:'split',index:0,t:.5});
  const sector=edit('group',{action:'create',ids:ticks,name:'30 degrees'});
  edit('repeat',{ids:[sector.id],mode:'radial',count:12,center:[45,45]});
  const scale=inspectScale(edit('objects',{layer:'02 · Scale',kind:'path',units:'mm',limit:100}));
  edit('palette',{swatches:[{name:'Star Trails · Cream',hex:'#FFF1C6'}]});
  const output=edit('style',{ids:[findId('Glint')],fillSwatch:'Star Trails · Cream',preview:true,maxSide:1250});
  if(!output.preview||output.needsPreview)throw Error(output.previewError||'Preview missing');
  const report={preview:output.preview,scale,preflight:edit('preflight',{})};
  if(save)report.file=edit('export',{format:'ai'}).file;
  return report;
}
module.exports={compass,render,inspectScale};
if(require.main===module){
  try{console.log(JSON.stringify(render({desktop:process.argv.includes('--desktop'),save:process.argv.includes('--save')}),null,2));}
  catch(e){console.error(e.message);process.exitCode=1;}
}
