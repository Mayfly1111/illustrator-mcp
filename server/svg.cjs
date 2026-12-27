'use strict';
const {fillBox}=require('./geometry.cjs');
function esc(v){
  return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&apos;');
}
function pathData(item){
  const k=item.knots;
  let d='M '+k[0].anchor.join(' ');
  for(let i=1;i<k.length+(item.closed?1:0);i++){
    const prev=k[i-1],next=k[i%k.length];
    if(prev.right||next.left)d+=' C '+[...(prev.right||prev.anchor),...(next.left||next.anchor),...next.anchor].join(' ');
    else if(i<k.length)d+=' L '+next.anchor.join(' ');
  }
  return d+(item.closed?' Z':'');
}
function draw(t,index,defs){
  let attr=' id="object-'+index+'"';
  if(t.name)attr+=' aria-label="'+esc(t.name)+'"';
  if(t.gradient){
    const tag=t.gradient.type+'Gradient',id='gradient-'+index;
    const stops=t.gradient.stops.map(s=>'<stop offset="'+s.at+'%" stop-color="'+s.color+'" stop-opacity="'+((s.opacity??100)/100)+'"/>');
    const [x,y,w,h]=fillBox(t);
    const matrix=[w,0,0,h,x,y].join(' ');
    const coordinates=t.gradient.type==='radial'?' cx="0.5" cy="0.5" r="0.5"':' x1="0" y1="0" x2="1" y2="0"';
    defs.push('<'+tag+' id="'+id+'" gradientUnits="userSpaceOnUse" gradientTransform="matrix('+matrix+')"'+coordinates+'>'+stops.join('')+'</'+tag+'>');
    attr+=' fill="url(#'+id+')"';
  }else attr+=' fill="'+(t.fill||'none')+'"';
  if(t.stroke){
    attr+=' stroke="'+t.stroke+'" stroke-width="'+t.strokeWidth+'" stroke-linecap="'+(t.cap||'round')+'" stroke-linejoin="'+(t.join||'round')+'"';
    if(t.dashes?.length)attr+=' stroke-dasharray="'+t.dashes.join(' ')+'" stroke-dashoffset="'+(t.dashOffset||0)+'"';
  }
  if(t.opacity!==undefined)attr+=' opacity="'+t.opacity/100+'"';
  const {x,y,width:w,height:h}=t;
  if(t.kind==='path')return '<path'+attr+' d="'+pathData(t)+'"/>';
  if(t.kind==='rect')return '<rect'+attr+' x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+(t.radius||0)+'"/>';
  if(t.kind==='ellipse')return '<ellipse'+attr+' cx="'+(x+w/2)+'" cy="'+(y+h/2)+'" rx="'+w/2+'" ry="'+h/2+'"/>';
  const anchor=({left:'start',center:'middle',right:'end'})[t.align||'left'];
  attr+=' font-family="'+esc(t.font||'sans-serif')+'" font-size="'+t.fontSize+'" text-anchor="'+anchor+'" xml:space="preserve"';
  if(t.tracking!==undefined)attr+=' letter-spacing="'+(t.tracking*t.fontSize/1000)+'"';
  if(t.kind==='pathText'){
    const id='baseline-'+index;
    defs.push('<path id="'+id+'" d="'+pathData(t)+'"/>');
    const offset={start:0,middle:50,end:100}[anchor];
    return '<text'+attr+'><textPath xlink:href="#'+id+'" startOffset="'+offset+'%">'+esc(t.text)+'</textPath></text>';
  }
  const lines=t.text.split(/\r\n?|\n/);
  return '<text'+attr+' x="'+x+'" y="'+y+'">'+
    lines.map((line,i)=>'<tspan x="'+x+'" y="'+(y+i*(t.leading??t.fontSize*1.2))+'">'+esc(line)+'</tspan>').join('')+'</text>';
}
function svg(a){
  const groups=new Map(),defs=[];
  a.items.forEach((item,i)=>{
    if(!groups.has(item.layer))groups.set(item.layer,[]);
    groups.get(item.layer).push(draw(item,i+1,defs));
  });
  const out=['<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="'+a.width+a.units+'" height="'+a.height+a.units+'" viewBox="0 0 '+a.width+' '+a.height+'">',
    '  <title>'+esc(a.name)+'</title>'];
  if(defs.length)out.push('  <defs>',...defs.map(s=>'    '+s),'  </defs>');
  let i=0;
  for(const [name,items] of groups){
    out.push('  <g id="layer-'+(++i)+'" inkscape:groupmode="layer" inkscape:label="'+esc(name)+'" aria-label="'+esc(name)+'">',
      '    <title>'+esc(name)+'</title>',...items.map(x=>'    '+x),'  </g>');
  }
  return out.join('\n')+'\n</svg>\n';
}
module.exports={svg};
