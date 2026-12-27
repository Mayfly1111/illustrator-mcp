'use strict';
const {pathFrom}=require('./geometry.cjs');
const fail=msg=>{throw Error(msg);};
const defined=(a,key)=>a[key]!==undefined;
const hasAny=(a,keys)=>keys.some(k=>defined(a,k));
const has=(a,keys,msg)=>{if(!hasAny(a,keys))fail(msg||'Specify at least one of '+keys.join(', '));};
const need=(a,keys,label='')=>{for(const k of keys)if(!defined(a,k))fail(label+'missing '+k);};
function allow(a,keys,label=''){
  const allowed=new Set(keys);
  for(const k of Object.keys(a))if(!allowed.has(k))fail(label+'unexpected '+k);
}
const shared=['handle','units','preview','maxSide','action'];
function action(a,required,optional=[]){
  need(a,required,a.action+' ');
  allow(a,[...shared,...required,...optional],a.action+' ');
}
const fillKeys=['fill','fillSwatch','gradient'],strokeKeys=['stroke','strokeSwatch'];
const lineKeys=['strokeWidth','brush','cap','join','dashes','dashOffset'];
const styleKeys=[...fillKeys,...strokeKeys,...lineKeys];
const textKeys=['text','font','fontSize','leading','align','tracking','fill'];
const rect=['x','y','width','height'];
const shapes={
  path:[['knots'],['closed']],ellipse:[rect,[]],rect:[rect,['radius']],
  line:[['from','to'],[]],polygon:[['cx','cy','radius','sides'],['rotation']],
  star:[['cx','cy','radius','innerRadius','points'],['rotation']],
  arc:[['cx','cy','radius','sweep'],['startAngle']],
  spiral:[['cx','cy','radius','endRadius','turns'],['startAngle','clockwise']],
  text:[['text','fontSize','x','y'],[]],
  areaText:[['text','fontSize',...rect],[]],
  pathText:[['text','fontSize','knots'],['closed']]
};
function pointSize(t,scale,label){
  if(t.fontSize*scale>1296)fail(label+'font size exceeds 1296 pt');
  if(t.leading*scale>5000)fail(label+'leading exceeds 5000 pt');
}
function artboard(a,scale){
  for(const v of [a.width,a.height])if(v!==undefined&&(v*scale<2||v*scale>16000))fail('Artboard side must be 2–16000 pt.');
}
function pathCheck(s,label){
  const p=new Set(s.knots.map(k=>k.anchor.join(',')));
  if(p.size<2)fail(label+'use two distinct anchors');
  if(s.closed&&p.size===2&&!s.knots.some(k=>k.left||k.right))fail(label+'use at least three distinct anchors or a curved segment');
  if(hasAny(s,fillKeys)&&s.kind==='path'&&!s.closed)fail(label+'close the outline to fill it');
  for(const k of s.knots)for(const pair of [k.anchor,k.left,k.right]){
    if(pair&&pair.some(n=>!Number.isFinite(n)||Math.abs(n)>16300))fail(label+'path exceeds supported coordinates');
  }
}
function styleCheck(s,scale,label,edit=false){
  if(s.clearFill===false||s.clearStroke===false)fail('Omit false clear flags');
  for(const keys of [[...fillKeys,'clearFill'],[...strokeKeys,'clearStroke']]){
    if(keys.filter(k=>defined(s,k)).length>1)fail(label+'choose only one of '+keys.join(', '));
  }
  if(!edit&&!hasAny(s,[...fillKeys,...strokeKeys]))fail(label+'provide fill or stroke');
  if(((!edit&&!hasAny(s,strokeKeys))||s.clearStroke)&&hasAny(s,lineKeys))fail(label+'stroke options need a stroke');
  if(s.brush&&hasAny(s,['cap','join','dashes','dashOffset']))fail(label+'use native brush or custom stroke settings separately');
  if(s.strokeWidth*scale>1000)fail(label+'stroke width exceeds 1000 pt');
  if(s.dashes){
    if(s.dashes.length%2)fail(label+'use 1 to 3 dash/gap pairs or [] for solid');
    if(s.dashes.some(n=>n*scale>1000))fail(label+'dash exceeds 1000 pt');
  }
  if(defined(s,'dashOffset')&&!s.dashes?.length)fail(label+'dashOffset needs dashes');
  if(s.gradient){
    const stops=s.gradient.stops;
    if(stops[0].at!==0||stops.at(-1).at!==100||stops.some((s,i)=>i&&s.at<=stops[i-1].at))
      fail(label+'gradient stops must increase strictly from 0 to 100');
  }
}
function normalizeItems(a,key,scale){
  let anchors=0;
  a.items=a.items.map((s,i)=>{
    const label='item '+(i+1)+' ('+s.kind+'): ';
    const [required,optional]=shapes[s.kind];
    const isText=['text','areaText','pathText'].includes(s.kind);
    allow(s,['kind','layer','name','opacity',...required,...optional,...(isText?textKeys:styleKeys)],label);
    need(s,required,label);
    if(s.kind==='rect'&&s.radius>Math.min(s.width,s.height)/2)fail(label+'corner radius too large');
    if(s.kind==='star'&&s.innerRadius>=s.radius)fail(label+'innerRadius must be smaller than radius');
    if(s.kind==='arc'&&Math.abs(s.sweep)<.01)fail(label+'nonzero sweep required');
    if(s.kind==='spiral'&&s.endRadius===s.radius)fail(label+'spiral radii must differ');
    if(key==='svg'&&(s.brush||s.fillSwatch||s.strokeSwatch||s.kind==='areaText'))fail(label+'native brush, swatch or area text needs Illustrator');
    if(isText){
      pointSize(s,scale,label);
      if(s.kind==='pathText'&&/[\r\n]/.test(s.text))fail(label+'path text must be one line');
      s.fill??='#181818';
    }else{
      styleCheck(s,scale,label);
      if(hasAny(s,strokeKeys))s.strokeWidth??=1/scale;
    }
    if(['line','polygon','star','arc','spiral'].includes(s.kind)){
      if(s.radius===0&&s.kind!=='spiral')fail(label+'radius must be positive');
      s=pathFrom(s);
    }
    if(s.knots){
      anchors+=s.knots.length;
      if(anchors>12000)fail('Too many path anchors. Split the design.');
      pathCheck(s,label);
    }
    s.layer??='Artwork';
    return s;
  });
}
function normalize(key,a,defaultUnits,edit){
  if(a.ids&&new Set(a.ids).size!==a.ids.length)fail('Use distinct object IDs');
  if(edit||['objects','path_info','compose','svg'].includes(key))a.units??=defaultUnits;
  const scale=a.units==='mm'?72/25.4:1;
  if(edit&&a.maxSide!==undefined&&!a.preview)fail('maxSide needs preview:true');
  if(key==='export'&&a.format!=='png'&&a.maxSide!==undefined)fail('maxSide applies only to PNG.');
  if(key==='compose'||key==='svg'){
    a.name??='Vector design';
    artboard(a,scale);
  }
  if(a.items)normalizeItems(a,key,scale);
  switch(key){
    case 'style':
      has(a,[...styleKeys,'clearFill','clearStroke','opacity']);
      styleCheck(a,scale,'',true);
      break;
    case 'edit_text':
      has(a,[...textKeys,'opacity']);
      pointSize(a,scale,'');
      break;
    case 'edit_path':{
      if(a.action==='set'){
        const attrs=['anchor','left','right','smooth'];
        action(a,['id','index'],attrs);has(a,attrs);
      }else if(a.action==='split'){
        action(a,['id','index'],['t']);a.t??=.5;
      }else if(a.action==='replace'){
        action(a,['id','knots'],['closed']);pathCheck(a,'');
      }else if(a.action==='remove')action(a,['id','index']);
      else action(a,['id']);
      break;
    }
    case 'transform':
      if(!(a.dx||a.dy||a.rotate||a.mirror||a.copy||(a.scaleX??100)!==100||(a.scaleY??100)!==100))fail('Provide a transform or copy:true');
      if(a.scaleStrokes&&!hasAny(a,['scaleX','scaleY']))fail('scaleStrokes needs scaleX or scaleY');
      break;
    case 'repeat':{
      let total;
      if(a.mode==='grid'){
        allow(a,[...shared,'ids','mode','rows','columns','stepX','stepY']);
        need(a,['rows','columns']);
        total=a.rows*a.columns;
        if(total<2||(a.columns>1&&!a.stepX)||(a.rows>1&&!a.stepY))fail('Specify a nonzero pitch for every repeated axis');
        if(Math.abs((a.stepX||0)*(a.columns-1))>16300||Math.abs((a.stepY||0)*(a.rows-1))>16300)fail('Grid span too large');
      }else{
        allow(a,[...shared,'ids','mode','center','count','angleStep','rotateCopies']);
        need(a,['center','count']);total=a.count;
        if(a.angleStep!==undefined&&a.angleStep%360===0)fail('Radial angleStep must not be a whole turn');
      }
      if((total-1)*a.ids.length>500)fail('Too many repeated objects');
      break;
    }
    case 'align':
      has(a,['horizontal','vertical']);
      if(a.relativeTo==='key'?!a.ids.includes(a.keyId):a.keyId!==undefined)fail('Use keyId from ids only for key alignment');
      if(a.relativeTo!=='artboard'&&a.ids.length<2)fail('Select at least two objects for this alignment');
      break;
    case 'distribute':
      if(a.mode==='centers'&&defined(a,'gap'))fail('Use gap only in gaps mode');
      if(a.ids.length<3&&!defined(a,'gap'))fail('Select at least three items or provide a fixed gap');
      break;
    case 'group':
      if(a.action==='create')action(a,['ids'],['name']);else action(a,['id']);
      break;
    case 'clip':
      if(a.action==='create'){
        action(a,['ids','maskId'],['name']);
        if(a.ids.includes(a.maskId))fail('Do not include maskId in content ids');
      }else action(a,['id']);
      break;
    case 'arrange':has(a,['layer','name','order']);break;
    case 'select':action(a,a.action==='clear'?[]:['ids']);break;
    case 'layer':
      if(a.action==='create')action(a,['name'],['visible','locked']);
      else has(a,['rename','visible','locked']);
      break;
    case 'artboard':
      artboard(a,scale);
      if(a.action==='add')action(a,['x','y','width','height'],['name']);
      else if(a.action==='activate')action(a,['index']);
      else{need(a,['index']);has(a,['x','y','width','height','name']);}
      break;
    case 'guides':has(a,['x','y']);break;
    case 'palette':
      if(new Set(a.swatches.map(s=>s.name)).size!==a.swatches.length)fail('Use unique swatch names');
      for(const s of a.swatches)if(!!s.hex===!!s.cmyk)fail('Supply either hex or cmyk for each swatch');
      break;
  }
  return a;
}
module.exports={normalize};
