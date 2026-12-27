'use strict';
// Convert convenience shapes to regular, editable cubic paths for both renderers.
// Scene coordinates are y-down. Angles start at 3 o'clock and increase clockwise.
const radians=degrees=>degrees*Math.PI/180;
function pathFrom(shape){
  const {kind,from,to,cx,cy,radius,innerRadius,sides,points,startAngle,sweep,rotation,
    turns,endRadius,clockwise, ...appearance}=shape;
  const path={...appearance,kind:'path',closed:false,knots:[]};
  const polar=(r,t)=>[cx+r*Math.cos(t),cy+r*Math.sin(t)];
  if(kind==='line'){
    path.knots=[{anchor:from},{anchor:to}];
  }else if(kind==='polygon'||kind==='star'){
    const star=kind==='star',count=star?points*2:sides;
    path.closed=true;
    for(let i=0;i<count;i++){
      const theta=radians(rotation??-90)+2*Math.PI*i/count;
      path.knots.push({anchor:polar(star&&i%2?innerRadius:radius,theta)});
    }
  }else if(kind==='arc'||kind==='spiral'){
    const spiral=kind==='spiral',theta=radians(startAngle??0);
    const total=spiral?2*Math.PI*turns*(clockwise===false?-1:1):radians(sweep);
    const n=Math.ceil(Math.abs(total)/(spiral?Math.PI/6:Math.PI/4));
    const step=total/n,dr=spiral?(endRadius-radius)/total:0;
    const factor=spiral?step/3:4/3*Math.tan(step/4);
    // Hermite interpolation of an Archimedean spiral, circular cubic arcs otherwise.
    for(let i=0;i<=n;i++){
      const t=theta+i*step,r=radius+dr*i*step,anchor=polar(r,t);
      const dx=factor*(dr*Math.cos(t)-r*Math.sin(t));
      const dy=factor*(dr*Math.sin(t)+r*Math.cos(t));
      const k={anchor,smooth:i!==0&&i!==n};
      if(i) k.left=[anchor[0]-dx,anchor[1]-dy];
      if(i<n) k.right=[anchor[0]+dx,anchor[1]+dy];
      path.knots.push(k);
    }
    if(!spiral&&Math.abs(sweep)===360){
      path.closed=true;
      path.knots[0].left=path.knots.pop().left;
      path.knots[0].smooth=true;
    }
  }else throw Error('Unsupported shape '+kind);
  return path;
}
// Extrema of a cubic occur at its endpoints or where its derivative vanishes.
// SVG user-space gradient coordinates avoid implicit bounding-box handling.
function fillBox(item){
  if(item.kind!=='path')return [item.x,item.y,item.width,item.height];
  const pts=item.knots;
  function extent(axis){
    let low=Infinity,high=-Infinity;
    function add(v){low=Math.min(low,v);high=Math.max(high,v);}
    for(let i=0;i<pts.length;i++){
      const p=pts[i],q=pts[(i+1)%pts.length];
      const a=p.anchor[axis],b=(p.right||p.anchor)[axis],c=(q.left||q.anchor)[axis],d=q.anchor[axis];
      add(a);
      const A=-a+3*b-3*c+d,B=2*(a-2*b+c),C=b-a;
      const disc=B*B-4*A*C;
      if(disc<0)continue;
      const roots=Math.abs(A)<1e-12?[Math.abs(B)<1e-12?0:-C/B]:
        [(-B+Math.sqrt(disc))/(2*A),(-B-Math.sqrt(disc))/(2*A)];
      for(const t of roots)if(t>0&&t<1){
        const u=1-t;
        add(u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d);
      }
    }
    return [low,Math.max(high-low,1e-9)];
  }
  const [x,w]=extent(0),[y,h]=extent(1);
  return [x,y,w,h];
}
module.exports={pathFrom,fillBox};
