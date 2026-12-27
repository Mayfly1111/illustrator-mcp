'use strict';
const {normalize}=require('./validation.cjs');
const obj=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const num=(minimum,maximum)=>({type:'number',minimum,maximum});
const int=(minimum,maximum)=>({...num(minimum,maximum),type:'integer'});
const str=(maxLength=100)=>({type:'string',minLength:1,maxLength});
const pick=(...values)=>({type:'string',enum:values});
const array=(items,minItems,maxItems)=>({type:'array',items,minItems,maxItems});
const color={...str(7),pattern:'^#[0-9a-fA-F]{6}$'};
const xy=num(-16300,16300),size=num(.1,8000),radius=num(.01,8000),angle=num(-3600,3600);
const point=array(xy,2,2),bool={type:'boolean'},percent=num(0,100);
const units=pick('mm','pt'),name=str(),index=int(0,999);
const knot=obj({anchor:point,left:point,right:point,smooth:bool},['anchor']);
const knots=array(knot,2,1200);
const stop=obj({at:percent,color,opacity:percent},['at','color']);
const gradient=obj({type:pick('linear','radial'),stops:array(stop,2,16)},['type','stops']);
const style={
  opacity:percent,fill:color,gradient,fillSwatch:name,stroke:color,strokeSwatch:name,
  strokeWidth:num(.01,1000),brush:str(150),cap:pick('round','butt','square'),
  join:pick('round','miter','bevel'),dashes:array(num(.01,1000),0,6),dashOffset:num(-1000,1000)
};
const typography={
  text:str(3000),font:str(150),fontSize:num(1,1500),align:pick('left','center','right'),
  leading:num(.1,2000),tracking:int(-1000,10000)
};
const art=obj({
  kind:pick('path','rect','ellipse','text','line','polygon','star','arc','spiral','areaText','pathText'),
  name,layer:name,...style,...typography,x:xy,y:xy,width:size,height:size,radius:num(0,8000),
  knots,closed:bool,from:point,to:point,cx:xy,cy:xy,sides:int(3,128),points:int(3,128),
  innerRadius:radius,rotation:angle,startAngle:angle,sweep:num(-360,360),
  turns:num(.1,30),endRadius:radius,clockwise:bool
},['kind']);
const items=array(art,1,500);
const scene={name:str(64),width:size,height:size,units,items};
const limit=int(1,100),pages={query:str(),offset:int(0,100000),limit};
const maxSide=int(128,2048);
const handle={...str(32),pattern:'^[a-f0-9]{32}$',description:'Session handle from illustrator_compose for the active new document.'};
const id={...str(80),pattern:'^[A-Za-z0-9_{}-]+$',description:'Illustrator UUID returned as id by compose, add or objects.'};
const ids=array(id,1,100);
const guide=' Coordinates start at artboard top left, right/down in mm (default) or pt. Angles clockwise from right. Shapes use top-left x,y and width,height. Point text uses x,y baseline, text, fontSize. Path knots have absolute anchor,left,right [x,y]. Use from/to for lines, cx,cy,radius plus sides for polygons, points and innerRadius for stars, sweep for arcs, turns and endRadius for spirals. Fill/stroke #RRGGBB or gradient stops with increasing at 0-100. Supply stroke for dashes. Tracking in 1/1000 em.';
const native=' Native areaText uses a rectangle, pathText uses knots. Named brushes and swatches must exist in this document.';
const rows=[
 ['status','Check installation and live Illustrator connection without starting Illustrator.'],
 ['launch','Connect to desktop Illustrator, launching the application if needed.',{},[],'start'],
 ['document','Read active document, artboard dimensions in pt, layers and object counts.',{handle,limit}],
 ['fonts','Search Illustrator fonts. Use the returned PostScript name in font.',pages],
 ['brushes','List named brushes in the active document. Presets vary by document.',{handle,...pages}],
 ['swatches','Search document swatches by name and inspect RGB, CMYK, spot and gradient colors.',{handle,...pages}],
 ['objects','Find object UUIDs, names, type, parent, selection, bounds and basic appearance. Optional handle verifies artwork. Filter by exact layer, type, id list or name substring. Text contents are opt-in. Bounds are relative to the active artboard.',{
   handle,units,...pages,layer:name,kind:pick('path','text','group','compound','guide','other'),ids,selectedOnly:bool,includeText:bool
 }],
 ['path_info','Read editable path anchors, absolute incoming/outgoing handles, point type and closed state. Indices are zero based; offset and limit page large paths.',{
   handle,units,id,offset:int(0,99999),limit:int(1,1200)
 },['id']],
 ['preflight','Inspect a document for live text and fonts, thin strokes, open filled paths, hidden items, linked and raster artwork. Counts and sampled UUIDs only. Specify minStrokePt in points.',{handle,minStrokePt:num(.01,10),limit}],
 ['compose','Create a NEW editable Illustrator document and return handle, ordered object IDs and PNG preview. Layers follow first occurrence from back to front.'+guide+native,
   {...scene,maxSide,colorMode:pick('RGB','CMYK')},['width','height','items'],'create'],
 ['preview','Preview current artboard as PNG. Use the composition handle before exporting edited artwork.',{handle,maxSide},[],'file'],
 ['export','Export a previewed MCP composition to a new file. PNG uses the active artboard. SVG, AI and PDF use the document. PDF and AI use Save As, changing the associated file. Save AI last.',{handle,format:pick('ai','pdf','png','svg'),maxSide},['handle','format'],'file'],
 ['svg','Create a layered SVG locally without starting Illustrator. Native brush, swatch and areaText need desktop Illustrator.'+guide+' Path text uses knots.',scene,['width','height','items'],'file']
];
const edits=new Set();
function edit(key,description,fields,required,mode='edit'){
  edits.add(key);
  rows.push([key,description+' Requires the active composition handle. Units default to its original units. Set preview:true to refresh PNG for export.',
    {handle,units,preview:bool,maxSide,...fields},['handle',...required],mode]);
}
edit('add','Append objects to named layers, creating missing layers. Returns ordered object IDs.'+guide+native,{items},['items'],'create');
edit('edit_path','Edit one path. set moves an anchor with its handles unless explicitly supplied. split inserts an anchor on segment index at parameter t (default .5), preserving the cubic curve. remove uses a zero-based anchor index. replace accepts full knots. reverse swaps handles.',{
  id,action:pick('set','split','remove','replace','reverse','open','close'),index:int(0,1199),t:num(.0001,.9999),
  anchor:point,left:point,right:point,smooth:bool,knots,closed:bool
},['id','action']);
edit('style','Restyle paths in place. Use one fill source and one stroke source; clearFill or clearStroke removes it. Empty dashes means solid. Gradient positions at 0..100, first 0 and last 100. Opacity alone also applies to text and groups.',{
  ids,...style,clearFill:bool,clearStroke:bool
},['ids']);
edit('edit_text','Edit live text, font, size, alignment, leading and fill. Tracking uses thousandths of an em. Preserve omitted attributes.',{id,...typography,fill:color,opacity:percent},['id']);
edit('outline_text','Create an outlined duplicate of live text, optionally shifted by dx,dy. Original stays editable.',{id,dx:xy,dy:xy,name},['id'],'create');
edit('transform','Scale each item around its own center, optionally mirror it, rotate clockwise, then move by dx,dy. Percent scale; scaleY defaults to scaleX. Use copy:true to keep originals.',{
  ids,dx:xy,dy:xy,scaleX:num(.1,5000),scaleY:num(.1,5000),rotate:angle,mirror:pick('horizontal','vertical','both'),scaleStrokes:bool,copy:bool
},['ids']);
edit('repeat','Duplicate a motif of one or more objects. Grid uses rows,columns and signed origin pitches stepX/stepY. Radial uses center [x,y],count and optional angleStep (default 360/count), rotateCopies (default true). Counts include original. Max 500 new items.',{
  ids,mode:pick('grid','radial'),rows:int(1,501),columns:int(1,501),stepX:xy,stepY:xy,
  center:point,count:int(2,501),angleStep:angle,rotateCopies:bool
},['ids','mode'],'create');
edit('align','Align geometric bounds to the selection, active artboard or a fixed keyId in ids. Set horizontal and/or vertical.',{
  ids,relativeTo:pick('selection','artboard','key'),keyId:id,horizontal:pick('left','center','right'),vertical:pick('top','center','bottom')
},['ids']);
edit('distribute','Distribute items along an axis in geometric order. Equal gaps by default, or equal centers. Omit gap to keep endpoints fixed. A specified gap anchors the first item.',{
  ids:array(id,2,100),axis:pick('x','y'),mode:pick('gaps','centers'),gap:xy
},['ids','axis']);
edit('group','Group sibling items from ids in stacking order, or ungroup one ordinary group by id. Use clip to release masks.',{
  action:pick('create','ungroup'),ids:array(id,2,100),id,name
},['action']);
edit('clip','Create a clipping group with a closed path maskId and sibling content ids. The mask loses fill and stroke. Release by group id to retain a regular group and unpainted path.',{
  action:pick('create','release'),maskId:id,ids,id,name
},['action']);
edit('compound_path','Build an even-odd compound shape from copies of closed sibling paths. Uses the first path appearance. Original objects remain. Offset via dx,dy.',{
  ids:array(id,2,100),dx:xy,dy:xy,name
},['ids'],'create');
edit('arrange','Rename an item, move it into an existing unlocked top-level layer and/or change stacking order inside its parent.',{
  id,layer:name,name,order:pick('front','back','forward','backward')
},['id']);
edit('select','Set the Illustrator selection by object UUID. Use action clear with no ids to deselect.',{
  action:pick('replace','add','clear'),ids
},['action']);
edit('layer','Create a uniquely named top-level layer or update a top-level layer by exact name. Supports rename, visible and locked.',{
  action:pick('create','update'),name,rename:name,visible:bool,locked:bool
},['action','name']);
edit('artboard','Add, update or activate an artboard. Zero-based index for update/activate. x,y are relative to the FIRST artboard. Resizing leaves objects in place. A new board becomes active.',{
  action:pick('add','update','activate'),index,name,x:xy,y:xy,width:size,height:size
},['action']);
edit('guides','Create native guides spanning the current artboard on a named layer (default MCP Guides). x gives vertical positions, y horizontal positions.',{
  layer:name,x:array(xy,1,100),y:array(xy,1,100)
},[],'create');
edit('palette','Add uniquely named process color swatches. Each swatch needs exactly one of hex (#RRGGBB) or cmyk ([C,M,Y,K], 0-100). Refer to them by fillSwatch or strokeSwatch.',{
  swatches:array(obj({name,hex:color,cmyk:array(percent,4,4)},['name']),1,64)
},['swatches'],'create');
const tools=rows.map(([key,description,fields={},required=[],mode='read'])=>({
  name:'illustrator_'+key,description,inputSchema:obj(fields,required),
  annotations:{readOnlyHint:mode==='read',destructiveHint:mode==='edit',openWorldHint:false}
}));
const fail = msg => {throw Error(msg)};
function validate(schema,v,key) {
  if(schema.type==='object'){
    if(!v || typeof v!=='object'||Array.isArray(v)||Object.getPrototypeOf(v)!==Object.prototype) fail('Expected object: '+key);
    for(const x of schema.required) if(!Object.hasOwn(v,x)) fail('Missing '+key+'.'+x);
    for(const k of Object.keys(v)){
      if(!Object.hasOwn(schema.properties,k))fail('Unknown option: '+key+'.'+k);
      validate(schema.properties[k],v[k],key+'.'+k);
    }
  }else if(schema.type==='array'){
    if(!Array.isArray(v)||v.length<schema.minItems||v.length>schema.maxItems)fail('Bad array length: '+key);
    for(let i=0;i<v.length;i++)validate(schema.items,v[i],key+'['+i+']');
  }else if(schema.type==='string'){
    if(typeof v!=='string'||!v.trim()||v.length>schema.maxLength||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff\ufffe\uffff]/u.test(v)||
      (schema.enum&&!schema.enum.includes(v))||(schema.pattern&&!new RegExp(schema.pattern).test(v)))fail('Invalid string: '+key);
    if(!key.endsWith('.text')&&/[\t\r\n]/.test(v))fail('Use a single line: '+key);
  }else if(schema.type==='boolean'){
    if(typeof v!=='boolean')fail('Expected boolean: '+key);
  }else if(!Number.isFinite(v)||v<schema.minimum||v>schema.maximum||(schema.type==='integer'&&!Number.isInteger(v))){
    fail('Invalid number: '+key);
  }
}
function check(name,args={},defaultUnits='mm'){
  const tool=tools.find(t=>t.name===name);
  if(!tool)fail('Unknown Illustrator tool');
  validate(tool.inputSchema,args,name);
  const key=name.slice('illustrator_'.length);
  return {key,args:normalize(key,structuredClone(args),defaultUnits,edits.has(key))};
}
module.exports={tools,check,edits};
