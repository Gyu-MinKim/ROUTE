// R11 canal scene. Only the opt-in caller uses this renderer. It never changes
// game geometry; quay, decks, wharf plots and water are derived from it.
const {sin,cos,hypot,floor,max,min,abs,atan2,PI}=Math;
const cap=(v,a,b)=>max(a,min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const palettes={
  channel:{soil:'#9b9b6c',grass:['#818751','#92945c','#a9a271','#817d51'],water:['#244c49','#36665f','#436a61'],stone:['#736953','#a69978','#c3b48f','#ded0ad'],brick:['#8c634d','#b87e5b','#ce9a6d'],roof:['#465653','#536868','#708184']},
  island:{soil:'#999d6f',grass:['#788450','#889360','#a7a971','#817f50'],water:['#264e4b','#3c6b61','#4f786b'],stone:['#716a50','#a6a27f','#c6bf94','#d7cba4'],brick:['#7b654c','#a97c57','#c79b6b'],roof:['#535745','#68755a','#849071']},
  fork:{soil:'#a19c74',grass:['#798650','#93965d','#aa9f67','#898354'],water:['#284f54','#3b666e','#4d7172'],stone:['#776b5e','#a5907c','#c8b29b','#d1c3a8'],brick:['#795b4b','#a36f5a','#bc8c65'],roof:['#435560','#516773','#6b7e88']},
  coast:{soil:'#a69d77',grass:['#848856','#9a9862','#a89762','#777c50'],water:['#315b59','#447168','#587b69'],stone:['#786c58','#a5977b','#cbb991','#dfcdae'],brick:['#795343','#b77e5d','#c99572'],roof:['#48606b','#627986','#82939c']},
};
const choose=(r,a)=>a[floor(r()*a.length)];
const assets = typeof Image==='function' ? await Promise.all(['r11-canal-ground.webp','r11-canal-buildings.webp','r11-canal-estates.webp'].map(async name=>{
  const img=new Image(); img.src=new URL(name,import.meta.url).href;
  try {await img.decode();return img;} catch{return null;}
})) : [];
const [meadow,workhouses,estates]=assets;
const transparentCrops=[
 [4,4,316,244],[324,4,316,244],[4,254,316,244],[324,254,316,244],
];
let mirror;
function mirroredMeadow(){
 if(mirror)return mirror;
 mirror=document.createElement('canvas');const w=meadow.width,h=meadow.height;mirror.width=w*2;mirror.height=h*2;
 const c=mirror.getContext('2d');
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){c.save();c.translate(i*2*w,j*2*h);c.scale(i?-1:1,j?-1:1);c.drawImage(meadow,0,0);c.restore();}
 return mirror;
}
function rasterGround(c,g,opacity){
 if(!meadow)return;
 const pat=c.createPattern(mirroredMeadow(),'repeat');
 if(!pat)return;
 pat.setTransform(new DOMMatrix().scale(372/(meadow.width*2),372/(meadow.height*2)));
 c.save();c.globalAlpha=opacity;rect(c,-2,-2,g.w+4,g.h+4,pat);c.restore();
}

function random(seed){
 let t=(seed|0)||0x17bee3a9;
 return ()=>{t^=t<<13;t^=t>>>17;t^=t<<5;return (t>>>0)/4294967296;};
}
const path=(p,closed=false)=>{
 const x=new Path2D();for(const [a,b] of p)x.lineTo(a,b);if(closed)x.closePath();return x;
};
function fill(c,p,col){c.fillStyle=col;c.fill(p)}
function line(c,p,col,w){c.strokeStyle=col;c.lineWidth=w;c.stroke(p instanceof Path2D?p:path(p))}
function rect(c,x,y,w,h,k){c.fillStyle=k;c.fillRect(x,y,w,h)}
function spot(c,x,y,w,h,k){c.beginPath();c.ellipse(x,y,w,h,0,0,2*PI);c.fillStyle=k;c.fill()}
function clipCircle(c,x,y,r){c.beginPath();c.arc(x,y,r,0,2*PI);c.clip()}
function lerpPath(g,x){
 const v=g.spine;
 if(x<=v[0][0])return v[0][1];
 if(x>=v.at(-1)[0])return v.at(-1)[1];
 const i=cap(floor((x-v[0][0])/4),0,v.length-2);
 return mix(v[i][1],v[i+1][1],cap((x-v[i][0])/(v[i+1][0]-v[i][0]),0,1));
}
function indexedProtection(g){
 const bin=22,M=new Map();
 function add(x,y,r){const key=floor(x/bin)+','+floor(y/bin);if(!M.has(key))M.set(key,[]);M.get(key).push([x,y,r]);}
 for(const e of g.edges)for(const [x,y] of e.points)add(x,y,e.kind==='secret'?3:5.5);
 for(const n of g.nodes)add(n.x,n.y,10);
 return (x,y,w,h,pad=2)=>{
   const l=x-pad,r=x+w+pad,t=y-pad,b=y+h+pad;
   for(let j=floor((t-12)/bin);j<=floor((b+12)/bin);j++)for(let i=floor((l-12)/bin);i<=floor((r+12)/bin);i++){
    for(const [x,y,k] of M.get(i+','+j)??[])if(hypot(max(l-x,0,x-r),max(t-y,0,y-b))<k)return false;
   }
   return true;
 };
}
const shoreMode={channel:[.72,2.1],island:[.9,9.2],fork:[1.05,13],coast:[.92,7]};
function localBanks(g){
 const [width,shift]=shoreMode[g.variant]??shoreMode.channel;
 const ph=(g.seed%101)/19, hh=typeof g.half==='number'?g.half:36;
 const k=g.spine.map(([x,m])=>[x,m,[-1,1].map(side=>
  hh*width+shift*sin(.014*x+ph+side*.8)+(hh*.09+1.2)*sin(x*.042+side+ph))]);
 for(const e of g.edges)if(!e.cross&&e.kind!=='secret')for(const [x,y] of e.points){
  const j=cap(floor((x-k[0][0])/4),0,k.length-1);
  for(let z=max(0,j-5);z<=min(k.length-1,j+5);z++){
    const p=k[z],d=y<p[1]?0:1,dist=abs(y-p[1])-12+max(0,abs(x-p[0])-3)*.45;
    p[2][d]=max(12,min(p[2][d],dist));
  }
 }
 const bank=(x,side,o=0)=>{
   const i=cap(floor((x-k[0][0])/4),0,k.length-2),a=k[i],b=k[i+1],f=cap((x-a[0])/(b[0]-a[0]),0,1),j=side>0?1:0;
   return mix(a[1]+side*a[2][j],b[1]+side*b[2][j],f)+side*o;
 };
 const band=(side,off=0,from=-4,to=g.w+4)=>{
   const arr=[];for(let x=from;x<to;x+=4)arr.push([x,bank(x,side,off)]);arr.push([to,bank(to,side,off)]);return arr;
 };
 return {bank,band};
}
function sampleTrack(points){
 if(points.length<2)return null;
 let L=0;
 const knots=points.map((p,i)=>{if(i)L+=hypot(p[0]-points[i-1][0],p[1]-points[i-1][1]);return [p[0],p[1],L]});
 const at=s=>{
  const S=cap(s,0,L);let lo=0,hi=knots.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(knots[m][2]>S)hi=m;else lo=m;}
  const a=knots[lo],b=knots[hi],t=(S-a[2])/(b[2]-a[2]||1);
  return {x:mix(a[0],b[0],t),y:mix(a[1],b[1],t),a:atan2(b[1]-a[1],b[0]-a[0])};
 };
 return {points,at,L};
}
const sides=(q,d)=>[q.x-sin(q.a)*d,q.y+cos(q.a)*d];
function crossingPlan(e,bank){
 const inside=([x,y],off=0)=>y>bank(x,-1,off)&&y<bank(x,1,off);
 const pts=e.points,l=pts.findIndex(p=>inside(p,3)),r=pts.findLastIndex(p=>inside(p,3));
 if(l<0||r<=l)return null;
 const start=max(0,l-2),end=min(pts.length-1,r+2),track=sampleTrack(pts.slice(start,end+1));
 if(!track||track.L<10)return null;
 return {e,track,start,end};
}
function terrainPlots(g,bank,clean,rand){
 const result=[],occupied=[];
 const dense=g.nodes.length>=18,K=dense?11:7, W=g.w,H=g.h;
 const qs=side=>{const a=[];
   for(const e of g.edges)if(e.kind!=='secret'&&!e.cross)for(let i=3;i<e.points.length-2;i+=5){
    const [x,y]=e.points[i],d=(y-bank(x,side))*side;
    if(d>15&&d<125)a.push({x,y,dist:d,edge:e.id});
   }return a};
 const wet=e=> {const a=e.points[0],b=e.points.at(-1);return e.cross?[a,b]:[];};
 const terminals=g.edges.filter(e=>e.cross&&e.kind!=='secret').flatMap(wet);
 for(const side of [-1,1]){
  const links=qs(side),sites=[];
  const mode=g.variant;
  const anchorStep=W>700?11:7;
  for(let x=21;x<W-20;x+=anchorStep)for(let d=25;d<(dense?126:150);d+=13)for(const W0 of [dense?28:32,dense?44:56]){
   const y=bank(x,side,d),w0=W0+rand()*20,h0=w0*(.62+rand()*.15);
   const x0=x-w0/2,y0=y-h0;
   if(x0<5||y0<22||x0+w0>W-5||y>H-20)continue;
   if(!clean(x0,y0,w0,h0,3))continue;
   if([x0,x,x0+w0].some(q=>side*((side<0?y:y0)-bank(q,side))<10))continue;
   const D=links.reduce((best,l)=>{const d=hypot(x-l.x,y-l.y);return d<best.d?{d,...l}:best;},{d:Infinity});
   if(!D.x||D.d>54)continue;
   const nearTerm=terminals.some(([a,b])=>hypot(a-x,b-y)<65);
   const score=2.1*rand()+max(0,27-abs(D.d-22))*.082+max(0,83-d)*.046+(nearTerm?.81:0)+(mode==='fork'&&x>W*.56?.46:0)+(w0-35)*.105;
   sites.push({x,y,x0,y0,w:w0,h:h0,d,score,side,nearTerm,link:D});
  }
  sites.sort((a,b)=>b.score-a.score);
  const xzones={};
  for(const b of sites){
   const n=side<0?ceilTiny(K*.54):floor(K*.52);
   if(result.filter(t=>t.side===side).length>=n)break;
   const zone=floor(b.x/(W*.24));
   if((xzones[zone]??0)>=2)continue;
   if(occupied.some(q=>b.x0<q.x0+q.w+13&&b.x0+b.w+13>q.x0&&b.y0<q.y+11&&b.y+11>q.y0))continue;
   occupied.push(b);xzones[zone]=(xzones[zone]??0)+1;
   const n0=result.filter(t=>t.side===side).length;
   result.push({...b,kind:n0===0?'goods':n0===1&&b.nearTerm?'gatehouse':n0===2?'cottage':'workshop',flip:rand()>.5,ink:rand()});
  }
 }
 return result;
}
function ceilTiny(x){return -floor(-x)}
export function planCanal(g){
 const {bank,band}=localBanks(g),r=random(g.seed^0x3699bf45),clean=indexedProtection(g);
 const legal=g.edges.filter(e=>e.kind!=='secret'),crossings=legal.filter(e=>e.kind==='ferry'||e.kind==='gate'||e.kind==='bridge'||e.cross).map(e=>crossingPlan(e,bank)).filter(Boolean);
 const sites=terrainPlots(g,bank,clean,r);
 return {bank,band,legal,crossings,sites,clean};
}
function grain(c,g,kit,id,size,alpha,mode='source-over'){
 if(!kit?.tile)return;
 try{c.save();c.globalAlpha=alpha;c.globalCompositeOperation=mode;c.fillStyle=kit.tile(c,id,size);c.fillRect(-1,-1,g.w+2,g.h+2);c.restore();}
 catch{c.restore();}
}
function banksFill(c,g,p,P,r,kit){
 const ct=c.createLinearGradient(0,0,g.w,g.h);ct.addColorStop(0,P.grass[1]);ct.addColorStop(.37,P.soil);ct.addColorStop(.78,P.grass[2]);ct.addColorStop(1,P.grass[0]);
 rect(c,0,0,g.w,g.h,ct);
 rasterGround(c,g,.93);
 for(let i=0;i<g.w*g.h/490;i++){
  const x=r()*g.w,y=r()*g.h,side=y<lerpPath(g,x)?-1:1,d=abs(y-p.bank(x,side));
  if(d<10)continue;
  let rw=1+r()**2*6,rh=1+r()**2*2.6;
  if(r()<.09){rw+=6;rh+=2.3;}
  spot(c,x,y,rw,rh,choose(r,P.grass)+'22');
 }
 grain(c,g,kit,'GROUND_04',135,.28,'multiply');
 for(const side of [-1,1]){
  const shoreRegion=path([...p.band(side,8),[g.w+5,side<0?-5:g.h+5],[-5,side<0?-5:g.h+5]],true);
  c.save();c.clip(shoreRegion);
  for(let i=0;i<13;i++){
   const x=r()*g.w,dep=(r()*.28+.05)*g.h,y=side<0?p.bank(x,side)-dep:p.bank(x,side)+dep;
   const rx=56+r()*116,ry=26+r()*77;
   c.save();c.translate(x,y);c.rotate((r()-.5)*.7);c.scale(rx,ry);
   const grad=c.createRadialGradient(0,0,.05,0,0,1);
   grad.addColorStop(0,choose(r,['#5f723884','#7e7c4a8a','#656d4f80','#b49b5986','#9a854a68','#8f9a587e']));
   grad.addColorStop(1,'#8d846000');rect(c,-1,-1,2,2,grad);c.restore();
  }
  c.restore();
  // Wide, irregular damp terraces and land bands are part of the bank,
  // not square textures detached from the geography.
  const region=path([...p.band(side,8),...p.band(side,g.variant==='fork'?31:43).reverse()],true);
  c.save();c.clip(region);rect(c,0,0,g.w,g.h,'#695d3833');grain(c,g,kit,'GROUND_04',68,.23,'multiply');c.restore();
  const lush=path([...p.band(side,49),...p.band(side,68+2*side).reverse()],true);
  c.save();c.clip(lush);rect(c,0,0,g.w,g.h,'#697f4838');c.restore();
 }
 for(const side of [-1,1]){
  const land=path([...p.band(side,0),[g.w+5,side<0?-5:g.h+5],[-5,side<0?-5:g.h+5]],true);
  c.save();c.clip(land);
  for(let x=22+r()*21;x<g.w-9;){
    const w=34+r()*49,o=20+r()*99,y=p.bank(x,side,o); x+=w*.54;
    if(y<33||y>g.h-24)continue;
    const near=p.sites.some(n=>hypot(n.x-x,n.y-y)<39);
    if(near||!p.clean(x-w/2,y-9,w,18,1))continue;
    const len=13+r()*20;
    c.save();c.translate(x,y); c.rotate((g.variant==='coast'?-.18:g.variant==='fork'?.16:.08)+(r()-.5)*.17);
    const cc=choose(r,P.grass);
    fill(c,path([[-w/2,-len*.45],[w*.38,-len*.5],[w*.53,len*.41],[-w*.46,len*.57]],true),cc+'52');
    for(let k=-len*.42;k<len*.48;k+=3.2){
      line(c,[[-w*.46,k],[w*.48,k+.5]],'#695d4665',.72);
      if(r()>.26)line(c,[[-w*.38,k-1],[w*.42,k-1]],'#b5b4816f',.78);
    }
    c.restore();
  }
  c.restore();
 }
}
function terraceRelief(c,g,p,P,r,kit){
 const phase=(g.seed%473)*.0088;
 const border=(side,depth,wiggle,lo=-6,hi=g.w+6)=>{
  const a=[];
  for(let x=lo;x<=hi;x+=4.7){
   const sw=sin(x*.010+phase+side)*.53+sin(x*.023-phase)*.37+cos(x*.041+side)*.10;
   a.push([x,p.bank(x,side,depth+wiggle*sw)]);
  }
  return a;
 };
 const band=(side,v,w,a,b)=>path([...border(side,v,a),...border(side,w,b).reverse()],true);
 for(const side of [-1,1]){
  const mature=g.variant==='channel'?'#858c58':g.variant==='fork'?'#7c8d62':'#87925e';
  const foo=[
   [7,28,0,8,'#a48b5a9d'],[24,62,7,13,'#b5a16d79'],[61,101,13,21,mature+'8b'],
   [98,154,20,37,'#8c9b6670'],[151,242,38,48,'#687f5150'],
  ];
  for(const [a,b,w0,w1,hue] of foo){
   const shape=band(side,a,b,w0,w1);
   fill(c,shape,hue);
   c.save();c.clip(shape);rasterGround(c,g,.36);c.restore();
  }
  for(const off of [31,58,89,132,180]){
    let x=-6+r()*36;
    while(x<g.w){
      const w=27+r()*95,z=min(g.w+1,x+w),y=p.bank(x+w/2,side,off);
      if(y<20||y>g.h-15){x=z+7+r()*14;continue;}
      const P0=border(side,off,off*.15,x,z);
      c.save();c.translate(1.1,3.1);line(c,P0,'#413d2a77',2.4);c.restore();
      line(c,P0,'#92815a9e',2.25);c.save();c.translate(0,-.6);line(c,P0,'#c9ba817d',.9);c.restore();
      for(let i=1;i<P0.length;i+=2){
       const [x,y]=P0[i]; if(r()>.3)spot(c,x,y+1.15,.72+r()*.61,.43+r()*.58,'#aba780b0');
      }
      x=z+9+r()*19;
    }
  }
 }
}
function terraceQuays(c,g,p,P,r,kit){
 for(const b of p.sites.filter(z=>z.kind==='goods'||z.kind==='gatehouse')){
   const bankY=p.bank(b.x,b.side), d=Math.abs(bankY-b.y);
   if(d>102)continue;
   const span=min(77,b.w*1.3+9);
   const a=max(0,b.x-span*.53),z=min(g.w,b.x+span*.47);
   if(z-a<27)continue;
   const strip=p.band(b.side,6,a,z);
   const verge=strip.map(([x,y],i)=>{
    const f=i/(strip.length-1),k=9+sin(PI*f)**.6*max(5,min(38,Math.abs(bankY-b.y)-8));
    return [x,p.bank(x,b.side,k)];
   });
   const cap=path([...strip,...verge.slice().reverse()],true);
   fill(c,cap,P.stone[2]+'b8');c.save();c.clip(cap);grain(c,g,kit,'ROAD_04',66,.63,'multiply');c.restore();
   line(c,verge,P.stone[1]+'b0',.87);
   for(let i=2;i<verge.length;i+=3){const [x,y]=verge[i];if(r()>.43)spot(c,x-1,y-1,.83,1.02,P.stone[0]+'bd');}
 }
}
function earthParcels(c,g,p,P,r,kit){
 const view=g.w<700?1:g.w/680;
 const lenBase=g.variant==='island'?105:g.variant==='fork'?112:104;
 for(const side of [-1,1]){
  const land=path([...p.band(side,9),[g.w+5,side<0?-4:g.h+4],[-5,side<0?-4:g.h+4]],true);
  c.save();c.clip(land);
  for(let i=0;i<(g.nodes.length>17?23:20)*view;i++){
   const x=r()*g.w,d=33+r()*(g.h*.24),y=p.bank(x,side,d);
   if(y<17||y>g.h-14)continue;
   const w=(lenBase*.58+r()*lenBase*.88)*view, h=(18+r()*38)*Math.min(1.2,view);
   if(!p.clean(x-w*.15,y-h*.15,w*.27,h*.32,1.4))continue;
   const a=atan2(p.bank(x+14,side)-p.bank(x-14,side),28)+(r()-.5)*.8;
   c.save();c.translate(x,y);c.rotate(a);
   const Q=path([[-w*.51,-h*.31],[-w*.37,-h*.5],[w*.18,-h*.43],[w*.47,-h*.31],[w*.49,h*.27],[w*.25,h*.44],[-w*.4,h*.42]],true);
   const cl=choose(r,['#9a903d65','#8f815278','#6369497b','#5e754e64','#aaa47f70','#b3a87977']);
   fill(c,Q,cl);
   const pattern=path([[-w*.42,h*.37],[w*.23,h*.42],[w*.46,h*.26]]);
   line(c,pattern,'#524c3772',1.25);
   line(c,[[-w*.46,h*.33],[-w*.2,h*.4],[w*.25,h*.38]],'#c2b98ba7',.6);
   if(i%3===0){
    c.save();c.clip(Q);
    for(let q=-h*.57;q<h*.6;q+=4+r()*.65){
      line(c,[[-w*.57,q],[w*.55,q+(r()-.5)*1.69]],'#554c3e5d',1.02);
      line(c,[[-w*.55,q-1.15],[w*.55,q-1.15]],'#afad7970',.72);
    }
    c.restore();
   }
   c.restore();
  }
  c.restore();
 }
}
function plantEstates(c,g,p,r){
 if(!estates)return;
 const blocks=[];
 for(const side of [-1,1]){
  for(let i=0;i<g.w/16&&blocks.filter(b=>b.side===side).length<(g.nodes.length>17?10:7);i++){
   const x=20+(g.w-40)*r(),d=20+r()*160,y=p.bank(x,side,d);
   const kind=i%5===0?1:i%5<=2?0:3;
   const w=(kind===1?49:kind===0?61:33)*(0.83+r()*.44),h=w*.78;
   if(y<85||y>g.h-16||x-w/2<2||x+w/2>g.w-2||!p.clean(x-w/2,y-h,w,h,2))continue;
   if([x-w/2,x+w/2].some(q=>side*((side<0?y:y-h)-p.bank(q,side,12))<0))continue;
   if(p.sites.some(b=>hypot(b.x-x,(b.y-b.h*.4)-y)<b.w*.65+w*.4))continue;
   if(blocks.some(b=>hypot(x-b.x,y-b.y)<w*.38+b.w*.45+8))continue;
   blocks.push({side,x,y,w,h,kind});
  }
 }
 for(const {x,y,w,h,kind} of blocks){
  spot(c,x+1,y-3,w*.34,h*.2,'#3c4b3352');
  c.drawImage(estates,...transparentCrops[kind],x-w/2,y-h,w,h);
 }
}
function waterFill(c,g,p,P,r,kit){
 const wet=path([...p.band(-1),...p.band(1).reverse()],true);
 c.save();c.clip(wet);
 const gr=c.createLinearGradient(0,g.h*.22,g.w*.87,g.h*.77);
 [P.water[0],P.water[2],P.water[1]].forEach((v,i)=>gr.addColorStop(i/2,v));rect(c,0,0,g.w,g.h,gr);
 grain(c,g,kit,'GROUND_08',102,.39,'overlay');
 for(let x=0;x<g.w;x+=2.5){
  const a=p.bank(x,-1),b=p.bank(x,1);
  for(let n=0;n<6;n++){
    const y=mix(a,b,r()); const opacity=r();
    line(c,[[x,y],[x+2+21*opacity*opacity,y+.35+r()*.82]],choose(r,['#bdcdb18f','#8bb8a16a','#2b514f76','#e2d5a957']),.37+r()*.61);
  }
 }
 for(const side of [-1,1]){
  line(c,p.band(side,-4),'#182f3296',6.1);
  c.setLineDash([7,8,3,13]);line(c,p.band(side,-6),'#b6c7a363',.87);c.setLineDash([]);
 }
 c.restore();
 return wet;
}
function quay(c,g,p,P,r,kit){
 for(const side of [-1,1]){
  const dynamic=g.variant==='fork'?3.2:g.variant==='coast'?2.8:1.9;
  const foot=p.band(side,-5.2),cut=p.band(side),back=p.band(side,9.4+dynamic);
  const face=path([...foot,...cut.slice().reverse()],true),capTop=path([...cut,...back.slice().reverse()],true);
  c.save();c.translate(1.1,1.7);line(c,foot,'#263b376b',3.4);c.restore();
  fill(c,face,P.stone[0]);fill(c,capTop,P.stone[2]);
  c.save();c.clip(capTop);grain(c,g,kit,'ROAD_04',54,.69,'multiply');c.restore();
  line(c,foot,'#36454091',1.13);
  for(let row=0;row<3;row++){
   const span=side<0?1.66:1.25,shift=-row*span;
   for(let x=-(row%2)*4;x<g.w+4;){
    const w=2.8+r()*4.7,a=p.bank(x,side,shift-.45),b=p.bank(x+w,side,shift-.45);
    const sub=path([[x,a],[x+w,b],[x+w,p.bank(x+w,side,shift-span-.29)],[x,p.bank(x,side,shift-span-.29)]],true);
    fill(c,sub,choose(r,[P.stone[0],P.stone[1],P.stone[1],P.stone[2],P.stone[1]+'b0']));
    line(c,[[x,a],[x+w,b]],'#6c665b94',.42);
    x+=w+.4;
   }
  }
  line(c,cut,P.stone[3],1.1);line(c,back,P.stone[0]+'93',.93);
  for(let x=2;x<g.w;x+=4.7+r()*5.7){
   const y=p.bank(x,side);
   line(c,[[x+.9,y+side*.4],[x+1.6,p.bank(x+1.6,side,7.4)]],P.stone[1]+'91',.57);
   if(r()>.9&&p.clean(x-1,y+side*5,2,2,.2)){
    spot(c,x,y+side*4.8,1.45,1.03,'#3b3b2fe5');spot(c,x-.3,y+side*4.4,1,.78,'#735339');
   }
  }
 }
}
function lane(c,points,P,kit,{w=7.5,deck=false}={}){
 if(!points||points.length<2)return;
 const stem=path(points);
 c.save(); c.lineJoin='round';c.lineCap=deck?'butt':'round';
 if(!deck){c.save();c.translate(.25,.8);line(c,stem,P.stone[0]+'83',w+1.6);c.restore();}
 line(c,stem,P.stone[0],w);
 line(c,stem,deck?P.stone[2]:'#b8a280',w-1.1);
 try{
  if(kit?.tile){c.globalAlpha=.6;line(c,stem,kit.tile(c,'ROAD_04',48),w-1.1);c.globalAlpha=1;}
 }catch{}
 const S=sampleTrack(points);
 for(let x=3;x<S.L;x+=deck?3.4:6.9){
  const q=S.at(x),v=w*.41,c2=deck?P.stone[1]+'91':P.stone[1]+'77';line(c,[sides(q,-v),sides(q,v)],c2,deck?.61:.48);
 }
 c.restore();
}
function localYard(c,b,P,kit){
 const {x,y,w,h,side,link,kind}=b;
 const x0=x-w*.49,x1=x+w*.51,t=y-h*.52,base=y+(kind==='goods'?9:6),reach=4;
 const a=path([[x0,t+3],[x1,t],[x1+reach,base-2],[x+5,base+1],[x0-3,base+2]],true);
 fill(c,a,P.stone[1]+'ac');
 line(c,[[x0,base],[x-12,base+1],[x1+4,base-1]],P.stone[0]+'83',1.4);
 line(c,[[x0,base-1],[x-12,base],[x1+4,base-2]],P.stone[3]+'8d',.5);
 c.save();c.clip(a);grain(c,{w:x1+16,h:base+9},kit,'GROUND_04',82,.35,'multiply');c.restore();
 if(link.d<39&&link.d>8){
   // The few steps read as a joined doorway, never a second playable road.
   const yi=base-2,dx=cap((link.x-x)*.22,-7,7);
   const d=hypot(link.x-x,link.y-yi)||1,tx=(link.x-x)/d,ty=(link.y-yi)/d,neck=min(d,39);
   fill(c,path([[x+ty*3,yi-tx*3],[x-ty*3,yi+tx*3],[x+tx*neck-ty*2,yi+ty*neck+tx*2],[x+tx*neck+ty*2,yi+ty*neck-tx*2]],true),P.stone[2]);
   for(let k=0;k<3;k++)line(c,[[x-4+dx,yi+2*k],[x+3+dx,yi+2*k]],P.stone[1],.85);
 }
}
function building(c,b,P,r,kit){
 const {x,y,w,h,kind,flip}=b;
 if(workhouses){
   const ix=kind==='goods'?(estates?2:1):kind==='gatehouse'?2:kind==='cottage'?0:3;
   const [sx,sy,sw,sh]=transparentCrops[ix];
   const dw=w*.95,dh=h*.98;
   spot(c,x+dw*.07,y,dw*.46,dh*.16,'#34453068');
   c.save();c.translate(x,y);if(flip)c.scale(-1,1);c.drawImage(kind==='goods'&&estates?estates:workhouses,sx,sy,sw,sh,-dw/2,-dh,dw,dh);c.restore();
   return;
 }
 const d=flip?1:-1,goods=kind==='goods',station=kind==='gatehouse';
 const width=w*(goods?.89:.8),left=x-width*.5,right=x+width*.5,base=y-2;
 const eave=base-h*(goods?.34:.41),ridge=eave-h*(goods?.31:.35);
 const up=w*.15,dep=h*.22,offX=d*up;
 const fa=[[left,base],[right,base],[right,eave],[left,eave]];
 const sideX=d===1?right:left;
 const side=[[sideX,base],[sideX+offX,base-dep],[sideX+offX,eave-dep],[sideX,eave]];
 const roofMain=[[left-1,eave+.4],[right+1,eave+.4],[right+offX*.43,ridge],[left+offX*.43,ridge]];
 const roofBack=[[left+offX*.43,ridge],[right+offX*.43,ridge],[right+offX,eave-dep-1],[left+offX,eave-dep-1]];
 const shadow=path([[left-4,base+2],[right+2,base+2],[right+12,base+8],[left+4,base+9]],true);
 fill(c,shadow,'#20392b57');
 fill(c,path(side,true),P.brick[0]);fill(c,path(fa,true),goods?P.brick[0]:P.brick[1]);
 const f=path(fa,true);c.save();c.clip(f);
 if(goods){
  rect(c,left+2,eave+1,width-4,base-eave-1,'#514434');
  for(let k=0;k<3;k++)rect(c,left+width*(.13+.36*k),eave+.4,1.75,base-eave-1,P.stone[1]);
  rect(c,left+4,base-4,5,3,'#ae8c52');rect(c,right-8,base-5,4,3.6,'#b89155');
 }else{
  for(let k=1;k<5;k++){
   const y=base-k*(base-eave)/5;
   line(c,[[left,y],[right,y]],P.brick[k%2===0?0:2]+'a3',.53);
   for(let x=left+((k%2)*2);x<right;x+=5+r()*2)line(c,[[x,y],[x,y-2]],P.brick[0]+'8c',.52);
  }
  const doorW=width*.21, doorH=(base-eave)*.61;
  rect(c,x-doorW/2,base-doorH,doorW,doorH,station?'#39534e':'#4b5844');
  line(c,[[x-doorW/2,base-doorH],[x+doorW/2,base-doorH]],P.stone[3],.65);
  for(const dx of [-width*.31,width*.3]){
   rect(c,x+dx-1.8,eave+(base-eave)*.3,3.6,3.5,'#d7bd8b');
   rect(c,x+dx-1.1,eave+(base-eave)*.34,2.2,2.65,'#31413f');
  }
 }
 c.restore();
 fill(c,path(roofBack,true),P.roof[0]);fill(c,path(roofMain,true),P.roof[1]);
 c.save();c.clip(path(roofMain,true));
 for(let k=1;k<8;k++){
  const t=k/8,ty=mix(eave,ridge,t);
  line(c,[[left-1,ty],[right+2,ty-.3]],P.roof[k%2?0:2]+'a0',.71);
  for(let j=left+(.5+k%2)*2.1;j<right;j+=3.6+r()*1.4)line(c,[[j,ty],[j+.34,ty+1.45]],P.roof[0]+'a0',.4);
 }
 c.restore();
 line(c,[roofMain[2],roofMain[3]],P.roof[2],1.1);line(c,[roofMain[0],roofMain[1]],'#b5a887',.72);
 if(!goods&&r()>.28){
  const ch=x+d*width*.22,cy=ridge+2;
  rect(c,ch,cy-4.6,3.25,5.6,P.brick[1]);rect(c,ch-.4,cy-5,4.12,1.15,P.stone[2]);
 }
 if(goods){
  for(const [a,b] of [[x+width*.36,base+2],[x+width*.48,base+3],[x-width*.38,base+2.6]]){
   rect(c,a,b-3.4,3.2,3.1,'#70583a');rect(c,a+.35,b-3.5,2.45,2.4,'#ae8e56');
   line(c,[[a,b-1.5],[a+3,b-1.6]],'#6e5b3d',.48);
  }
 }
}
function grove(c,g,p,P,r){
 const step=g.w>700?19:18;
 for(let x=13;x<g.w-7;x+=step+r()*9)for(const side of [-1,1]){
  let d=19+r()*120,y=p.bank(x,side,d);
  if(y<22||y>g.h-25)continue;
  if(p.sites.some(q=>hypot(q.x-x,q.y-y)<q.w*.63+9)||!p.clean(x-7,y-11,14,12,2))continue;
  const k=3.3+r()*4.1;
  spot(c,x+2.1,y+.6,k*1.45,k*.59,'#30483258');
  line(c,[[x,y],[x-.3,y-k*.75]],'#5c553c',1.1);
  spot(c,x,y-k*.72,k,k*.72,'#526849');
  for(let n=0;n<4;n++)spot(c,x+(r()-.5)*k*1.2,y-k*.88+(r()-.5)*k*.85,k*(.39+r()*.3),k*(.28+r()*.24),choose(r,['#6e8553','#72864b','#8a945d','#4c6949']));
 }
}
function crossPaint(c,g,P,kit,q,wet){
 const {e,track:t}=q;
 if(e.kind==='ferry'){
  const len=min(12,t.L*.19),L=t.L;
  if(L-len*2<18)return;
  for(const s of [3,L-len]){
   const d=min(L,s+len-3),a=t.at(s),b=t.at(d);
   const left=sides(a,-6),right=sides(a,6),endL=sides(b,-6),endR=sides(b,6);
   const pier=path([left,right,endR,endL],true);
   c.save();c.translate(1.4,1.1);fill(c,pier,'#193d3da1');c.restore();
   fill(c,pier,'#9d7d56'); line(c,pier,'#d2b484',.8);
   for(let z=s+.6;z<d;z+=2.7){const m=t.at(z);line(c,[sides(m,-5.8),sides(m,5.8)],'#795a43',.55);}
   for(const [x,y] of [endL,endR,left,right]){line(c,[[x,y+1],[x,y-3]],'#5b4935',1.65);spot(c,x,y-3,.88,.68,'#ceb57a');}
  }
  return;
 }
 const lock=e.kind==='gate',width=lock?11.8:13;
 const stem=path(t.points);
 c.save();c.clip(wet);
 c.translate(1.5,3.5);line(c,stem,'#203f40b2',width+4.3);
 c.restore();
 if(!lock){
  const N=max(2,min(4,floor(t.L/22)));
  c.save();c.clip(wet);
  for(let i=0;i<N;i++){
    const a=t.at(t.L*i/N+1), b=t.at(t.L*(i+1)/N-1);
    const out=cos(a.a+b.a)>0?1:-1;
    const pa=sides(a,out*width*.52),pb=sides(b,out*width*.52);
    const p0=[pa[0]+1,pa[1]+2],p1=[pb[0]+1,pb[1]+2];
    const span=path([pa,pb,[p1[0],p1[1]+6.2],[p0[0],p0[1]+6.2]],true);
    fill(c,span,P.stone[0]);
    c.save();c.clip(span);grain(c,g,kit,'ROAD_04',55,.73,'multiply');c.restore();
    const dx=(p1[0]-p0[0]),dy=(p1[1]-p0[1]),q=new Path2D();
    q.moveTo(p0[0]+dx*.17,p0[1]+dy*.17+6.1);
    q.quadraticCurveTo(p0[0]+dx*.5,p0[1]+dy*.5-4.5,p0[0]+dx*.83,p0[1]+dy*.83+6.1);
    line(c,q,P.stone[2],1.1);
    q.lineTo(p0[0]+dx*.17,p0[1]+dy*.17+6.1);q.closePath();
    fill(c,q,'#244b47');
  }
  c.restore();
 }
 c.save();c.translate(.43,1.4);line(c,stem,P.stone[0],width+1.9);c.restore();
 lane(c,t.points,P,kit,{w:width,deck:true});
 if(lock){
  c.save();c.globalAlpha=.73;line(c,stem,'#9d7356',width-3.6);c.globalAlpha=1;
  for(let z=3;z<t.L;z+=2.35){const m=t.at(z);line(c,[sides(m,-3.75),sides(m,3.75)],'#583f36',.47);}
  c.restore();
 }
 for(const d of [-1,1]){
  const A=[];for(let z=0;z<=t.L;z+=3)A.push(sides(t.at(z),d*width*.45));A.push(sides(t.at(t.L),d*width*.45));
  line(c,A,lock?'#4a6355':P.stone[0],1.7);c.save();c.translate(0,-.6);line(c,A,lock?'#b0ad80':P.stone[3],.72);c.restore();
 }
 if(lock){
   const q0=t.at(t.L*.5);
   for(const t0 of [.42,.58]){
    const m=t.at(t.L*t0),l=sides(m,-7.3),r=sides(m,7.3);
    line(c,[[l[0],l[1]],[l[0],l[1]-4.6]],'#2f534d',1.8);
    line(c,[[r[0],r[1]],[r[0],r[1]-4.6]],'#2f534d',1.8);
    line(c,[[l[0],l[1]-4.4],[r[0],r[1]-4.4]],'#5b7563',.83);
   }
   for(const d of [-1,1]){
    const [x,y]=sides(q0,d*8.6);
    spot(c,x+1,y+3,4.2,1.6,'#34463991');
    rect(c,x-2.4,y-3.4,4.8,6.9,P.stone[0]);rect(c,x-2.5,y-4.2,5.2,1.23,P.stone[2]);
    spot(c,x,y-2.1,1.9,1.9,'#504c3a');spot(c,x,y-2.1,1.23,1.23,'#998a59');spot(c,x,y-2.1,.5,.5,'#403b31');
   }
 }
}
function boat(c,x,y,angle,r=1){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r);
 spot(c,-2,2,9,2.4,'#b0c8b04d');
 fill(c,path([[-10,-1],[7,-2],[10,0],[6,3],[-8,3]],true),'#5c453a');
 fill(c,path([[-9,-1],[7,-1.6],[8,.1],[6,2],[-7,2.1]],true),'#bf9c66');
 rect(c,-5,-3,6,2.2,'#4b5949');
 rect(c,-3,-4.1,3.2,1.25,'#a5996b');
 c.restore();
}
export function paint(c,g,kit,_legacy){
 const p=planCanal(g),P=palettes[g.variant]??palettes.channel,r=random(g.seed^0x18932433);
 c.save();c.lineJoin='round';c.lineCap='round';
 try{
  banksFill(c,g,p,P,r,kit);
  terraceRelief(c,g,p,P,r,kit);
  earthParcels(c,g,p,P,r,kit);
  const wet=waterFill(c,g,p,P,r,kit);
  quay(c,g,p,P,r,kit);
  terraceQuays(c,g,p,P,r,kit);
  c.save();
  const land=new Path2D(wet);land.rect(-2,-2,g.w+4,g.h+4);c.clip(land,'evenodd');
  for(const b of p.sites)localYard(c,b,P,kit);
  for(const e of p.legal){
   const pts=e.points,n=e.kind==='express'?8.4:e.kind==='shortcut'?5.8:6.9;
   lane(c,pts,P,kit,{w:n});
  }
  if(estates)plantEstates(c,g,p,r);else grove(c,g,p,P,r);
  for(const b of [...p.sites].sort((a,b)=>a.y-b.y))building(c,b,P,r,kit);
  c.restore();
  const lanes=p.crossings.filter(x=>x.e.kind==='ferry');
  for(const q of p.crossings)crossPaint(c,g,P,kit,q,wet);
  for(let j=0;j<2;j++){
   const sx=(.26+j*.49+(r()-.5)*.13)*g.w;
   const sy=mix(p.bank(sx,-1),p.bank(sx,1),.32+.37*r());
   if(p.crossings.some(t=>t.track.points.some(([x,y])=>hypot(x-sx,y-sy)<16)))continue;
   const d=atan2(p.bank(sx+7,1)-p.bank(sx-7,1),14);
   boat(c,sx,sy,d,.78+r()*.28);
  }
  kit.composition={model:'r11-canal-quay',form:g.variant,clusters:p.sites.length,
   shops:p.sites.filter(t=>t.kind==='goods').length,bridges:p.crossings.filter(q=>q.e.kind==='bridge').length,
   locks:p.crossings.filter(q=>q.e.kind==='gate').length,ferries:lanes.length,landLinks:p.legal.length-lanes.length};
  // A static base avoids animation crossings that cannot be guaranteed clear.
  return null;
 } finally{c.restore();}
}
