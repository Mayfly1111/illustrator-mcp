'use strict';
// A deliberately small in-memory Illustrator DOM for executing our actual JSX.
// The fake bridge and its file signatures live only in the test directory.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const service=require('./illustrator.cjs');
function host(dir){
  let serial=0;
  const app={userInteractionLevel:5,coordinateSystem:9,documents:[],
    textFonts:[{name:'Sans',family:'Sans',style:'Medium'},{name:'MicrosoftYaHei',family:'Microsoft YaHei',style:'Regular'}],
    getIdentityMatrix:()=>({mValueTX:0,mValueTY:0}),redraw(){}};
  function named(items){
    items.getByName=n=>{const v=items.find(t=>t.name===n);if(!v)throw Error('Unknown preset: '+n);return v;};
    return items;
  }
  named(app.textFonts);
  const constants={
    UserInteractionLevel:{DONTDISPLAYALERTS:0},CoordinateSystem:{DOCUMENTCOORDINATESYSTEM:1},
    PointType:{SMOOTH:1,CORNER:2},StrokeCap:{ROUNDENDCAP:3,BUTTENDCAP:4,PROJECTINGENDCAP:5},
    StrokeJoin:{ROUNDENDJOIN:4,MITERENDJOIN:5,BEVELENDJOIN:6},Justification:{CENTER:2,LEFT:1,RIGHT:3},
    DocumentColorSpace:{RGB:1,CMYK:2},SaveOptions:{DONOTSAVECHANGES:3},ExportType:{PNG24:1,SVG:2},
    SVGFontSubsetting:{GLYPHSUSED:2},SVGDocumentEncoding:{UTF8:2},
    ElementPlacement:{PLACEATBEGINNING:1,PLACEATEND:2,PLACEBEFORE:3,PLACEAFTER:4},
    ZOrderMethod:{BRINGTOFRONT:1,SENDTOBACK:2,BRINGFORWARD:3,SENDBACKWARD:4},
    Transformation:{CENTER:0},GradientType:{LINEAR:1,RADIAL:2}
  };
  const context=vm.createContext({app,...constants,brokenPreview:false,
    RGBColor:class{typename='RGBColor'},CMYKColor:class{typename='CMYKColor'},GradientColor:class{typename='GradientColor'},
    ExportOptionsPNG24:class{},ExportOptionsSVG:class{},IllustratorSaveOptions:class{},PDFSaveOptions:class{},
    File:class{constructor(p){this.fsName=p;}get exists(){return fs.existsSync(this.fsName);}}
  });
  function save(f,data){
    assert.equal(path.resolve(path.dirname(f)),path.resolve(dir));
    fs.writeFileSync(f,data,{flag:'wx'});
  }
  function remove(arr,item){const i=arr.indexOf(item);if(i>=0)arr.splice(i,1);}
  function flat(items){return items.flatMap(t=>[t,...flat(t.pageItems||[])]);}
  function box(pts){
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    return [Math.min(...xs),Math.max(...ys),Math.max(...xs),Math.min(...ys)];
  }
  function container(c){
    c.pageItems=[];
    c.groupItems={add:()=>makeItem('GroupItem',c)};
    c.compoundPathItems={add:()=>makeItem('CompoundPathItem',c)};
    c.pathItems={add:()=>makeItem('PathItem',c),rectangle(y,x,w,h){
      const t=this.add();t.setEntirePath([[x,y],[x+w,y],[x+w,y-h],[x,y-h]]);t.closed=true;return t;
    },roundedRectangle(...args){return this.rectangle(...args);},ellipse(y,x,w,h){
      const t=this.add();t.setEntirePath([[x+w/2,y],[x+w,y-h/2],[x+w/2,y-h],[x,y-h/2]]);t.closed=true;return t;
    }};
    return c;
  }
  function makeItem(type,parent){
    const t={
      uuid:'u'+(++serial),name:'',typename:type,parent,selected:false,hidden:false,locked:false,opacity:100,
      get layer(){return this.parent.typename==='Layer'?this.parent:this.parent.layer;},
      get geometricBounds(){
        if(this.pageItems)return box(this.pageItems.flatMap(v=>{const r=v.geometricBounds;return [[r[0],r[1]],[r[2],r[3]]];}));
        if(this.pathPoints)return box(this.pathPoints.map(k=>k.anchor));
        const start=this.origin[0]-(this.textRange.paragraphAttributes.justification===2?10:this.textRange.paragraphAttributes.justification===3?20:0);
        return [start,this.origin[1]+10,start+20,this.origin[1]];
      },
      move(ref,mode){
        if(ref===this)throw Error('Invalid relative object');
        remove(this.parent.pageItems,this);
        this.parent=mode>2?ref.parent:ref;
        const arr=this.parent.pageItems;
        arr.splice(mode===1?0:mode===2?arr.length:arr.indexOf(ref)+(mode===4?1:0),0,this);
        return this;
      },
      remove(){remove(this.parent.pageItems,this);},
      duplicate(ref,mode){
        const copy=makeItem(this.typename,this.parent);
        for(const k of ['name','closed','opacity','filled','stroked','strokeWidth','fillColor','strokeColor','contents','origin','textRange'])
          if(k in this)copy[k]=structuredClone(this[k]);
        if(this.pathPoints)for(const p of this.pathPoints)copy.pathPoints.push(structuredClone(p));
        if(this.pageItems)for(const v of [...this.pageItems])v.duplicate(copy,2);
        if(ref)copy.move(ref,mode);
        return copy;
      },
      zOrder(mode){
        const arr=this.parent.pageItems,i=arr.indexOf(this);remove(arr,this);
        arr.splice(mode===1?0:mode===2?arr.length:mode===3?Math.max(0,i-1):i+1,0,this);
      },
      mapPoints(f){
        if(this.pageItems){for(const p of this.pageItems)p.mapPoints(f);return;}
        if(this.origin){this.origin=f(this.origin);return;}
        for(const k of this.pathPoints)for(const side of ['anchor','leftDirection','rightDirection'])k[side]=f(k[side]);
      },
      translate(x,y){
        if(context.failMoveId===this.uuid)throw Error('Move failure');
        this.mapPoints(([u,v])=>[u+x,v+y]);
      },
      resize(sx,sy,positions,patterns,gradients,strokePattern,strokePct,about){
        assert.strictEqual(about,constants.Transformation.CENTER);
        const [l,u,r,b]=this.geometricBounds,cx=(l+r)/2,cy=(u+b)/2;
        this.mapPoints(([x,y])=>[cx+sx*(x-cx)/100,cy+sy*(y-cy)/100]);
        for(const item of flat([this]))if(item.stroked)item.strokeWidth*=strokePct/100;
      },
      rotate(deg,positions,patterns,gradients,strokePattern,about){
        assert.strictEqual(about,constants.Transformation.CENTER);
        const [l,u,r,b]=this.geometricBounds,cx=(l+r)/2,cy=(u+b)/2;
        const cos=Math.cos(deg*Math.PI/180),sin=Math.sin(deg*Math.PI/180);
        this.mapPoints(([x,y])=>[cx+cos*(x-cx)-sin*(y-cy),cy+sin*(x-cx)+cos*(y-cy)]);
      }
    };
    if(type==='PathItem'){
      t.pathPoints=[];t.pathPoints.add=function(){const k={};this.push(k);return k;};
      t.setEntirePath=function(points){
        this.pathPoints.length=0;
        if(context.failPathOnce){context.failPathOnce=false;throw Error('Path failure');}
        for(const p of points)this.pathPoints.push({anchor:p.slice(),leftDirection:p.slice(),rightDirection:p.slice(),pointType:2});
      };
    }
    if(type==='GroupItem'){container(t);t.clipped=false;}
    if(type==='CompoundPathItem'){t.pathItems=[];t.pageItems=t.pathItems;}
    if(type==='TextFrame'){
      t.textRange={characterAttributes:{textFont:app.textFonts[0]},paragraphAttributes:{}};
      Object.defineProperty(t,'anchor',{get(){if(context.rejectAnchorRead)throw Error('Not implemented');return this.origin.slice();},
        set(){throw Error('Not implemented');}});
      t.createOutline=function(){
        const g=this.parent.groupItems.add();
        g.pathItems.rectangle(this.origin[1]+10,this.origin[0],20,10);
        this.remove();return g;
      };
    }
    parent.pageItems.unshift(t);
    return t;
  }
  function makeDocument(mode,w,h){
    let artboard=0;
    const d={name:'Document',typename:'Document',saved:false,documentColorSpace:mode,layers:[],artboards:[],
      gradients:[],swatches:named([]),brushes:named([{name:'Live brush',applyTo(p){p.brushed=true;}}]),
      get pageItems(){return this.layers.flatMap(l=>flat(l.pageItems));},
      get selection(){return this.pageItems.filter(t=>t.selected);},
      set selection(v){assert.equal(v,null);this.pageItems.forEach(t=>{t.selected=false;});},
      get pathItems(){return this.pageItems.filter(t=>t.typename==='PathItem');},
      get groupItems(){return this.pageItems.filter(t=>t.typename==='GroupItem');},
      get compoundPathItems(){return this.pageItems.filter(t=>t.typename==='CompoundPathItem');},
      get textFrames(){
        const frames=this.pageItems.filter(t=>t.typename==='TextFrame');
        frames.pointText=pos=>{const t=makeItem('TextFrame',d.activeLayer);t.origin=pos.slice();return t;};
        for(const mode of ['areaText','pathText'])frames[mode]=p=>{
          const t=frames.pointText(p.pathPoints[0].anchor);t.kind=mode;p.remove();return t;
        };
        return frames;
      },
      activate(){app.activeDocument=this;},close(){remove(app.documents,this);},
      getPageItemFromUuid(uuid){
        const item=this.pageItems.find(t=>t.uuid===uuid);
        if(item?.clipped&&context.badClipProxy)return new Proxy(item,{get(t,k){
          if(k==='pageItems'||k==='clipped')throw Error('PARM');
          return t[k];
        }});
        return item;
      },
      exportFile(f,kind,opts){
        if(context.brokenPreview)throw Error('Test preview failure');
        if(kind===1)save(f.fsName+'.png',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAABGdBTUEAALGPC/xhBQAAAA1JREFUCB1jYGBg+A8AAQQBAHAgZQsAAAAASUVORK5CYII=','base64'));
        else {
          assert.equal(opts.fontSubsetting,constants.SVGFontSubsetting.GLYPHSUSED);
          assert.equal(opts.documentEncoding,constants.SVGDocumentEncoding.UTF8);
          save(f.fsName+'.svg','<svg width="1"><path/></svg>\n');
        }
      },
      saveAs(f,opts){save(f.fsName,'%PDF-1.4\n%Test\n%%EOF');}
    };
    d.artboards.add=function(rect){
      const b={name:'Board '+this.length,artboardRect:rect,remove(){remove(d.artboards,b);}};this.push(b);return b;
    };
    d.artboards.getActiveArtboardIndex=()=>artboard;
    d.artboards.setActiveArtboardIndex=i=>{if(!d.artboards[i])throw Error('No such artboard');artboard=i;};
    d.artboards.add([7,500,7+w,500-h]);
    d.layers.add=function(){
      const l=container({name:'Layer '+this.length,visible:true,locked:false,parent:d,typename:'Layer',remove(){remove(d.layers,l);}});
      this.unshift(l);d.activeLayer=l;return l;
    };
    d.swatches.add=function(){
      const s={name:'New swatch',remove(){remove(d.swatches,s);}};this.push(s);return s;
    };
    d.gradients.add=function(){
      const g={name:'New gradient',gradientStops:[{},{}],remove(){remove(d.gradients,g);}};
      g.gradientStops.add=function(){const s={};this.splice(1,0,s);return s;};
      this.push(g);return g;
    };
    d.layers.add();app.documents.push(d);d.activate();return d;
  }
  app.documents.add=makeDocument;
  context.original=makeDocument(1,600,600);
  function bridge(job){
    if(['launch','status'].includes(job.key))return {connected:true,running:true,version:'simulated',documents:app.documents.length};
    const res=JSON.parse(vm.runInContext(service.jsx(job),context,{timeout:5000}));
    assert.equal(app.userInteractionLevel,5);
    assert.equal(app.coordinateSystem,9);
    if(!res.ok)throw Error(res.error);
    return res.result;
  }
  return {mock:context,bridge};
}
module.exports={host};
