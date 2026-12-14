import {drawCentralEdition} from './central-edition.mjs';
import {paintAuthoredDensity} from './scenic-density.mjs';
let registry;
export function wholeMapGeometry(g){
 return {w:g.w,h:g.h,nodes:g.nodes.map(({id,x,y})=>({id,x,y})),edges:g.edges.map(({a,b,id,kind,d,points,cross})=>({a,b,id,kind,d,points,cross})),streets:g.streets.map(({d,width})=>({d,width})),spine:g.spine,half:g.half};
}
export function wholeMapCanonical(value){
 if(typeof value==='number')return Math.round(value*1e6)/1e6;
 if(Array.isArray(value))return value.map(wholeMapCanonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,k==='d'&&typeof v==='string'?v.replace(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi,x=>String(wholeMapCanonical(Number(x)))):wholeMapCanonical(v)]));
 return value;
}
export async function wholeMapFingerprint(g){
 return digest(wholeMapCanonical(wholeMapGeometry(g)));
}
async function digest(value){
 const bytes=new TextEncoder().encode(JSON.stringify(value));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function drawWholeMap(canvas,g,{skipCentralEdition=false}={}){
 if(g.authoredPlate){
   const {art,entry,offsetX,offsetY,width,height}=g.authoredPlate,ctx=canvas.getContext('2d');
   ctx.setTransform(canvas.width/g.w,0,0,canvas.height/g.h,0,0);
   ctx.fillStyle=entry.matte;ctx.fillRect(0,0,g.w,g.h);
   if(!skipCentralEdition&&await drawCentralEdition(ctx,g.authoredPlate)) canvas.dataset.density='central-edition';
   else {
     ctx.drawImage(art,offsetX,offsetY,width,height);
     if(await paintAuthoredDensity(ctx,entry,offsetX,offsetY,width,height))canvas.dataset.density='balanced';
   }
   canvas.dataset.art='whole-map';canvas.dataset.wholeMap=entry.file;
   return true;
 }
 return false;
}

// A different procedural seed can use the same streets. Require identical
// district, ordered station IDs, banks, and ALL directed, typed links, including
// crossings and secrets. Never substitute by station count or district alone.
export function streetPlan(g) {
 return digest([g.district,g.nodes.map(n=>[n.id,n.side]),
   g.edges.map(e=>[e.id,e.a,e.b,e.kind,e.cross])]);
}

const asset=name=>new URL('./assets/whole-map/'+name,import.meta.url);
async function json(name){
 const res=await fetch(asset(name));
 if(!res.ok)throw Error('Missing city artwork data');
 return res.json();
}

export async function loadAuthoredScene(raw,canonical){
 if(!globalThis.crypto?.subtle)return raw;
 try{
  const list=await(registry??=json('registry.json').catch(err=>{registry=null;throw err}));
  const guide=canonical?.()??raw;
  const plan=await streetPlan(guide);
  const pool=list.filter(e=>e.district===raw.district&&e.plan===plan);
  if(!pool.length)return raw;
  const signature=await wholeMapFingerprint(guide);
  const item=pool.find(e=>e.signature===signature)??pool[guide.seed%pool.length];
  if(!/^[a-z0-9-]+[.]webp$/.test(item.file)||!/^[a-z]+-\d{3}$/.test(item.fixtureId))return raw;
  const art=new Image();
  art.src=asset(item.file);
  const [trace]=await Promise.all([json('traces/'+item.fixtureId+'.json'),art.decode()]);
  const entry={...item,traced:trace};
  const w=art.naturalWidth,h=art.naturalHeight;
  if(w!==trace.width||h!==trace.height||!w||!h)return raw;
  const contains=([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=w&&y<=h;
  // Optional top matte reserved for live controls on portrait maps.
  // Registration uses the same translation for art, stations, traces and masks.
  const inset=Number(entry.frameInsetTopNative??0);
  if(!Number.isFinite(inset)||inset<0||inset>h*.2)return raw;
  const scale=Math.min(raw.w/w,raw.h/(h+inset)),offsetX=(raw.w-w*scale)/2,offsetY=(raw.h-(h+inset)*scale)/2+inset*scale;
  const project=([x,y])=>[x*scale+offsetX,y*scale+offsetY];
  const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  if(Object.keys(trace.nodes).length!==raw.nodes.length||
    Object.keys(trace.edges).length!==raw.edges.filter(e=>e.kind!=='secret').length||
    !/^#[0-9a-f]{6}$/i.test(entry.matte??''))return raw;
  const nodes=raw.nodes.map(n=>{
    const physical=trace.nodes[n.id];
    if(!physical||!contains(physical))throw Error('unmapped stop');
    const [x,y]=project(physical),clamp=(a,l,r)=>Math.min(Math.max(a,l),r);
    return {...n,x,y,lx:clamp(x+(n.lx-n.x),28,raw.w-28),ly:clamp(y+(n.ly-n.y),35,raw.h-20)};
  });
  const byId=new Map(nodes.map(n=>[n.id,n]));
  const edges=raw.edges.map(e=>{
    const a=trace.nodes[e.a], b=trace.nodes[e.b];
    const coords=e.kind==='secret'?[a,b]:trace.edges[e.id];
    if(!Array.isArray(coords)||coords.length<2||coords.length>80||!coords.every(contains)||
       gap(a,coords[0])>.1||gap(b,coords.at(-1))>.1)throw Error('unmapped street');
    const authored=coords.map(project),points=[];
    for(let i=1;i<authored.length;i++){
     const p=authored[i-1],q=authored[i],steps=Math.max(1,Math.ceil(gap(p,q)/3));
     for(let j=0;j<steps;j++)points.push([p[0]+(q[0]-p[0])*j/steps,p[1]+(q[1]-p[1])*j/steps]);
    }
    points.push(authored.at(-1));
    const d='M'+authored.map(([x,y])=>x.toFixed(4)+' '+y.toFixed(4)).join('L');
    return {...e,d,points};
  });
  if(edges.some(e=>!byId.has(e.a)||!byId.has(e.b)))return raw;
  const occlusion=(trace.occlusion??[]).map(poly=>{
   if(!Array.isArray(poly)||poly.length<3||poly.length>64||!poly.every(contains))throw Error('invalid foreground');
   return poly.map(project);
  });
  return {...raw,nodes,edges,authoredPlate:{art,entry,offsetX,offsetY,width:w*scale,height:h*scale,occlusion}};
 }catch{return raw}
}

export function occlusionMarkup(g,id='art-facades'){
 const p=g.authoredPlate?.occlusion;if(!p?.length)return '';
 const polygons=p.map(poly=>'<polygon points="'+poly.map(([x,y])=>x.toFixed(3)+','+y.toFixed(3)).join(' ')+'" fill="black"/>').join('');
 return '<defs><mask id="'+id+'" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="'+g.w+'" height="'+g.h+'"><rect width="'+g.w+'" height="'+g.h+'" fill="white"/>'+polygons+'</mask></defs>';
}

// Keep the closure cue legible next to a roof/deck that hides part of a route.
export function closureCuePoint(g,e){
 const a=g.nodes.find(n=>n.id===e.a),b=g.nodes.find(n=>n.id===e.b);
 const points=e.points?.length?e.points:[[a.x,a.y],[b.x,b.y]];
 const mid=Math.floor(points.length/2), polygons=g.authoredPlate?.occlusion??[];
 if(!polygons.length)return points[mid];
 function covered(x,y){
   return polygons.some(poly=>{
     let inside=false;
     for(let i=0,j=poly.length-1;i<poly.length;j=i++){
       const [xi,yi]=poly[i], [xj,yj]=poly[j];
       if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
     }
     return inside;
   });
 }
 const clear=([x,y])=>[[-5,0],[5,0],[0,-5],[0,5],[0,0]].every(([a,b])=>!covered(x+a,y+b));
 for(let i=0;i<points.length;i++){
   if(mid-i>=0&&clear(points[mid-i]))return points[mid-i];
   if(i&&mid+i<points.length&&clear(points[mid+i]))return points[mid+i];
 }
 return points[mid];
}
