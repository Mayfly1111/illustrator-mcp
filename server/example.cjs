'use strict';
// Small souvenir badge, 70 mm. The same scene works with illustrator_svg and illustrator_compose.
function badge(){
 const colors={cream:'#FFF1CA',gold:'#E7B467',night:'#102E40',jade:'#187678',foam:'#8ACDBC',sun:'#EE6446',deep:'#094959'};
 const {cream,gold,night,jade,foam,sun,deep}=colors;
 const items=[];
 let layer='01 · Border';
 const add=(name,s)=>items.push({layer,name,...s});
 const ellipse=(name,x,y,rx,ry,fill,stroke,strokeWidth)=>add(name,{kind:'ellipse',x:x-rx,y:y-ry,width:2*rx,height:2*ry,...(fill?{fill}:{}),...(stroke?{stroke,strokeWidth}:{})});
 const pt=(a,l,r)=>({anchor:a,...(l?{left:l}:{}),...(r?{right:r}:{})});
 function path(name,v,fill,stroke,strokeWidth=.35,closed=!!fill) {
   add(name,{kind:'path',knots:v.map(p=>Array.isArray(p)?pt(p):p),closed,...(fill?{fill}:{}),...(stroke?{stroke,strokeWidth}:{})});
 }
 const line=(name,from,to,color,w)=>path(name,[from,to],null,color,w);
 const text=(name,x,y,str,size,color)=>add(name,{kind:'text',x,y,text:str,align:'center',fontSize:size,fill:color});
 ellipse('Brass',35,35,34,34,gold);
 ellipse('Outer enamel',35,35,33.1,33.1,night);
 ellipse('Fine brass rim',35,35,31.9,31.9,null,gold,.23);
 ellipse('Celadon sky',35,31,24,24,cream,gold,.53);
 layer='02 · Sun and mountains';
 ellipse('Sun',42.6,19.7,6.65,6.65,sun);
 path('Distant ridge',[[11.5,28.5],[20,23.2],[26.4,25],[35.6,17.6],[44.7,27.4],[52,22.5],[58.65,28.7],[58,32],[12,32]],foam);
 path('West mountain',[[11.3,28.3],[17,25.8],[24.7,19.1],[29,24.9],[32.1,23.7],[44.8,32],[11.4,32]],jade);
 path('East mountain',[[30.3,31.9],[41,25.9],[45.4,26.8],[52.2,21.8],[58.5,26.3],[58.7,31.9]],deep);
 path('Snow line',[[17,25.8],[24.7,19.1],[29,24.9],[25.2,22.65],[24.1,23.9],[23.1,22.95]],'#FFFEF5','#FFFEF5',.047);
 path('Western shore',[[11,31.8],[11.2,27.8],[20.6,31.5],[28,32.8],[11.6,34.9]],night);
 path('Pine island',[[39,32],[49,29.5],[53.8,29.9],[58.8,27.8],[58.9,32]],night);
 layer='03 · Water';
 const coast=58.96,end=11.04;
 path('Lake', [pt([end,31.8],[11.45,45]),pt([coast,31.8],null,[58.5,45]),pt([35,55],[48.2,55],[21.8,55])],jade);
 line('Horizon',[11.3,31.82],[58.7,31.82],gold,.55);
 path('Current',[pt([12.24,38.5],null,[21.6,44.5]),pt([40.6,41.9],[30,42.9],[48,41.1]),pt([56.74,40.3],[54.9,42],[53.55,48.9]),pt([35,54.95],[45.55,54.95],[23,54.95])],deep);
 path('Foreground wave',[pt([15.1,44.1],[19.6,51.2],[25,47.9]),pt([35.5,47.8],[30.8,47.9],[40.9,47.8]),pt([55.6,43.05],[51,46.05],[52.1,49.6]),pt([35,55],[43.75,55],[26.1,55])],night);
 const shines=[[38.3,46.9,33.5],[41.4,45.6,34.95],[38.8,43.2,36.35],[41.6,44.4,37.75],[39.6,43.6,39.3],[42.35,46.2,40.75],[43,45.4,42.2],[40.6,43.7,43.55],[41.7,42.6,45.05]];
 shines.forEach(([x1,x2,y],i)=>line('Light '+i,[x1,y],[x2,y],i<3?cream:gold,i%2?.47:.63));
 [[14,21,34.6],[16.1,24.5,36.5],[47.1,54,36.1],[21,33,43.3],[25.8,37,45.3],[38.7,49.8,47.55],[32,37.1,49.45],[34,39,51.45]].forEach(([x1,x2,y],i)=>line('Ripple '+i,[x1,y],[x2,y],foam,.25));
 layer='04 · Sail';
 path('Sail', [pt([29.9,37.18],null,[32,34.7]),pt([33.3,26.05],[33.1,29.3]),[33.3,37.18]],cream,night,.22);
 path('Jib', [[34,28.4],pt([38.35,37.18],[35.2,33.9]),[34,37.18]],gold,night,.22);
 path('Boat',[[28.55,37.88],[39.5,37.88],[37.5,39.85],[31.1,39.85]],sun,night,.37);
 line('Keel',[29.2,38.05],[38.8,38.05],gold,.25);
 path('Flag',[[33.55,25.95],[30.72,25.36],[33.55,24.64]],sun);
 layer='05 · Gulls and gold';
 for(const [i,[x,y,s]] of [[23,14,.74],[28,16.35,1],[32,12.35,.49]].entries()){
    const q=(dx,dy)=>[x+dx*s,y+dy*s];
    path('Gull '+i,[pt(q(-2.6,-1),null,q(-1.2,-1)),pt(q(0,.32),q(-.83,-.67),q(.44,-.89)),pt(q(2.6,-1.55),q(1.8,-1.4))],null,night,.42*s+.06);
 }
 ellipse('Medallion rim',35,31,24,24,null,gold,.6);
 for(const [i,x] of [20.8,49.2].entries()){
   path('Star '+i,[[x,57.25],[x+.34,58.34],[x+1.35,58.65],[x+.34,59],[x,60.1],[x-.34,59],[x-1.35,58.65],[x-.34,58.34]],gold);
 }
 for(const [i,x] of [7.04,62.96].entries()){
   for(let j=0;j<7;j++){
     const y=25+j*2,dx=Math.pow((y-31)/6,2)*.65*(i?-1:1);
     ellipse('Rivet '+i+'-'+j,x+dx,y,j===3?.48:.23,j===3?.48:.23,gold);
   }
 }
 layer='06 · Live text';
 text('Title',35,60.2,'归  帆',4.8,cream);
 text('Subtitle',35,63.55,'H O M E W A R D',1.72,gold);
 return {width:70,height:70,units:'mm',name:'归帆 · Homeward',items};
}
module.exports={badge};
if(require.main===module){
 const m=require('./illustrator.cjs').newServer();
 console.log(m.call('illustrator_svg',badge()).content[0].text);
}
