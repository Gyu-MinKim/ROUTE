// Large illustrated neighborhoods are fitted into genuine unbuilt parcels.
// Play data, painted route centerlines, station positions and hit areas do not change.
const themes = {
 central:{fill:'#dfc6a2', lip:'#fff0c7', shaded:'#8b6851', mode:'civic', size:[155,138,118,104,90,79,70]},
 waterfront:{fill:'#d7b79b', lip:'#fff1d1', shaded:'#835f52', mode:'quay', size:[170,149,129,112,94,81,70]},
 mountain:{fill:'#908b69', lip:'#efe2b3', shaded:'#4a5451', mode:'ridge', size:[158,138,121,103,91,79,70]},
 industrial:{fill:'#bca58b', lip:'#e7cfac', shaded:'#715548', mode:'yard', size:[181,155,133,112,95,81,70]},
 canal:{fill:'#bbac82', lip:'#f6dea9', shaded:'#7c6954', mode:'court', size:[157,138,118,103,90,78,70]},
 underground:{fill:'#946a56', lip:'#f0c998', shaded:'#4c3535', mode:'hall', size:[168,146,127,111,98,82,70]}
};
const root=new URL('./assets/district-blocks/',import.meta.url);
const cache=new Map();
let registry;
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const fallbackAnchor=.5;
export async function loadDistrictBlock(district,dense=false){
 if(!Object.hasOwn(themes,district))return null;
 const key=district+(dense?':dense':':standard');
 if(!cache.has(key))cache.set(key,(async()=>{
   const data=await (registry??=fetch(new URL('manifest.json',root)).then(r=>r.ok?r.json():{}));
   const record=(dense?data[district]?.dense:null)??data[district];
   if(!record||!/^[-a-z0-9.]+\.webp$/.test(record.image))return null;
   const bitmap=new Image();
   bitmap.src=new URL(record.image,root).href;await bitmap.decode();
   if(!bitmap.naturalWidth||!bitmap.naturalHeight)return null;
   const profile=Array.isArray(record.profile)?record.profile.filter(r=>Array.isArray(r)&&r.length===4&&r.every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&r[1]>r[0]&&r[3]>r[2]):[];
   return {bitmap,asset:record.image,profile,anchor:Number.isFinite(record.anchor)?clamp(record.anchor,.13,.87):fallbackAnchor,anchorY:Number.isFinite(record.anchorY)?clamp(record.anchorY,.72,1):1};
 })().catch(()=>null));
 return cache.get(key);
}
function seedRoll(seed,id){
 let u=(seed^Math.imul(id+1,0x85ebca6b))>>>0;
 u^=u>>>16;u=Math.imul(u,0x7feb352d);u^=u>>>15;u=Math.imul(u,0x846ca68b);u^=u>>>16;
 return (u>>>0)/4294967296;
}
function row(c,a,b,fill,w){
 c.strokeStyle=fill;c.lineWidth=w;
 c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();
}
function poly(c,xy,fill){
 c.beginPath();c.moveTo(xy[0][0],xy[0][1]);for(const q of xy.slice(1))c.lineTo(q[0],q[1]);c.closePath();c.fillStyle=fill;c.fill();
}
function overlap(a,b,p=0){
 return a.x<b.x+b.w+p&&a.x+a.w>b.x-p&&a.y<b.y+b.h+p&&a.y+a.h>b.y-p;
}
export function fitDistrictBlocks(g,asset,{clear,shore,protectLabels=clear}){
 const theme=themes[g.district],placed=[];
 const shield=()=>true;
 if(!theme||!asset||g.vignette||!g.streets||!g.spine) return {placed,clear:shield,paint:shield,wasPainted:false};
 const top=Math.max(56,Math.min(g.h*.10,80)), hue=theme.mode, factor=asset.bitmap.naturalHeight/asset.bitmap.naturalWidth;
 const endpoints=[];
 const append=(edge,index,local)=>{
  if(edge.cross||edge.kind==='secret'||edge.kind==='ferry'||!edge.points?.length)return;
  let last=-150;
  const j0=local?0:3, j1=edge.points.length-(local?1:3);
  for(let j=j0;j<j1;j++){
   const [x,y]=edge.points[j], prev=typeof last==='number'?null:last;
   if(prev&&Math.hypot(x-prev[0],y-prev[1])<18)continue;
   if(x<16||x>g.w-16||y<top+12||y>g.h-15)continue;
   const t=shore(x),bank=y<t?-1:1;
   if(Math.abs(y-t)<g.half+(local?9:13))continue;
   endpoints.push({x,y,bank,quality:local?7:0,id:index*1024+j});
   last=[x,y];
  }
 };
 g.edges.forEach((e,i)=>append(e,i,false));
 g.streets.forEach((e,i)=>append(e,200+i,true));
 if(endpoints.length>370){
  // Cap evaluation; stable sub-sampling of the roads is based on this layout seed.
  endpoints.sort((a,b)=>seedRoll(g.seed,a.id)-seedRoll(g.seed,b.id)); endpoints.length=370;
 }
 function fits(x,y,w,h,mask=clear){
   if(mask(x+1,y+1,w-2,h-1,3))return true;
   if(!asset.profile?.length)return false;
   return asset.profile.every(([t,b,l,r])=>mask(x+w*l,y+h*t,w*(r-l),h*(b-t),2));
 }
 const labelUnit=Math.max(1,.85/g.s);
 const labels=g.nodes.map(n=>[n.lx,n.ly,n.name.length*7.35*labelUnit+2,10*labelUnit]);
 const labelCost=p=>labels.reduce((cost,[x,y,w,h])=>cost+
   Math.max(0,Math.min(p.x+p.w,x+w)-Math.max(p.x,x-w))*
   Math.max(0,Math.min(p.y+p.h,y+h)-Math.max(p.y,y-h)),0);
 const dry=(x,y,w,h,bank)=>{
   const inset=hue==='quay'?21:hue==='ridge'?19:13;
   for(const fx of [0,.5,1]){
     const v=shore(x+w*fx);
     const edge=bank<0?y+h:y;
     if(bank*(edge-v)<g.half+inset)return false;
   } return true;
 };
 let preferred, modest;
 for(const size of theme.size){
   const pool=[];
   for(const q of endpoints){
    if(placed.length>=1) break;
    const W=Math.min(size,g.w*.42), H=W*factor;
    for(const [offset,rise] of [[0,9],[-.24,9],[.24,9],[-.47,9],[.47,9],[0,20],[-.30,20],[.30,20],[0,34],[-.24,34],[.24,34]]){
      const footY=q.y-rise, x=q.x-W*asset.anchor+offset*W, y=footY-H;
      const block={x,y,w:W,h:H,anchor:[x+W*asset.anchor,y+H*(asset.anchorY??1)],road:[q.x,q.y],bank:q.bank,id:q.id};
      if(x<12||x+W>g.w-12||y<top||y+H>g.h-18)continue;
      if(!dry(x,y,W,H,q.bank)||!fits(x,y,W,H)||placed.some(b=>overlap(b,block,12)))continue;
      const dx=Math.abs(block.anchor[0]-q.x);
      if(dx>42)continue;
      // Admit a longer link only if its whole frontage is dry. Stop on
      // the first painted road it encounters instead of crossing it.
      if(rise>12){
        const start=block.anchor, nearest=block.road;
        let blocked=false;
        for(let k=2;k<=7;k++){
          const t=k/8,u=start[0]+(nearest[0]-start[0])*t,v=start[1]+(nearest[1]-start[1])*t;
          if(q.bank*(v-shore(u))<g.half+6){blocked=true;break}
          if(!clear(u-.5,v-.5,1,1,0)){block.road=[u,v];break}
        }
        if(blocked)continue;
      }
      // Prefer a usable frontage, a large footprint and different neighborhoods.
      block.score=W+q.quality+(placed.some(b=>b.bank===q.bank)?-14:16)-dx*.28-rise*.13
        +seedRoll(g.seed,q.id)*15-Math.abs(q.x-g.w*.5)*.018;
      block.nameCost=labelCost(block);
      block.score-=Math.min(34,block.nameCost*.028);
      pool.push(block);
    }
   }
   const candidates=pool.sort((a,b)=>b.score-a.score);
   if(candidates.length){
     const fallback=candidates[0];
     if(!modest||fallback.score>modest.score)modest=fallback;
     const best=candidates.slice(0,24).find(p=>fits(p.x,p.y,p.w,p.h,protectLabels));
     if(best && (!modest || best.w>=modest.w*.77)){
        preferred=best;break;
     }
     if(modest&&fallback.w<modest.w*.74)break;
   }
 }
 if(preferred||modest)placed.push(preferred??modest);

 placed.sort((a,b)=>a.y+a.h-b.y-b.h);
 let shown=false;
 function paint(c){
   if(shown)return; shown=true;
   c.save();c.lineJoin='round';c.lineCap='round';
   for(const p of placed){
    const a=p.anchor,b=p.road, eps=4;
    // A physically connected foot lane, with a darker retaining side and warm coping.
    row(c,a,b,theme.shaded,8.4);row(c,a,b,theme.lip,6.6);row(c,a,b,theme.fill,5.1);
    const w=clamp(p.w*.26,15,40);
    poly(c,[[a[0]-w*.55,a[1]-eps],[a[0]+w*.52,a[1]-eps],[a[0]+w*.44,a[1]+3],[a[0]-w*.48,a[1]+4]],theme.shaded);
    poly(c,[[a[0]-w*.54,a[1]-eps-1],[a[0]+w*.52,a[1]-eps],[a[0]+w*.42,a[1]+.5],[a[0]-w*.50,a[1]+1]],theme.lip);
    c.drawImage(asset.bitmap,p.x,p.y,p.w,p.h);
   }
   c.restore();
 }
 return {placed,clear:(x,y,w,h,p)=>!placed.some(b=>overlap({x,y,w,h},b,clamp(p,0,5))),paint,get wasPainted(){return shown}};
}
