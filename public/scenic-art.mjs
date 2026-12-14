import {drawWholeMap} from './whole-map.mjs';
import {paintAuthoredAmbient} from './authored-ambient.mjs';
import {getScalePainter,scalePolicy} from './scenic-scale.mjs';
import {loadDistrictBlock,fitDistrictBlocks} from './scenic-blocks.mjs';
import {loadSignatures,signatureBounds} from './scenic-signatures.mjs';
// The five landscapes share original transparent art and one coordinate space.
const files = {
  waterfront:()=>import('./scenic-water.mjs'),canal:()=>import('./scenic-water.mjs'),
  mountain:()=>import('./scenic-hill.mjs'),central:()=>import('./scenic-hill.mjs'),
  industrial:()=>import('./scenic-works.mjs'),underground:()=>import('./scenic-works.mjs')
};
let loaded;
const url=path=>new URL(path,import.meta.url);
async function readBitmaps(){
  const [res,pack,plate]=await Promise.all([fetch(url('assets/city/manifest.json')),fetch(url('scenic-sprites.bin')),fetch(url('scenic-landmarks.webp'))]);
  if(!res.ok||!pack.ok||!plate.ok)throw Error('City art unavailable');
  const info=(await res.json()).assets;
  const bytes=await pack.arrayBuffer(), head=new DataView(bytes).getUint32(0,true);
  const index=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,head)));
  const images={};
  const atlas=new Image(), source=URL.createObjectURL(await plate.blob());
  atlas.src=source;
  const atlasDecoded=atlas.decode().finally(()=>URL.revokeObjectURL(source));
  await Promise.all([atlasDecoded,...Object.entries(index).map(async([id,[byte,length]])=>{
    const file=new Blob([new Uint8Array(bytes,byte+head+4,length)],{type:'image/png'});
    if('createImageBitmap' in window){
      try{images[id]=await createImageBitmap(file);return}catch{}
    }
    const img=new Image(), src=URL.createObjectURL(file);
    try{img.src=src;await img.decode(); images[id]=img}finally{URL.revokeObjectURL(src)}
  })]);
  for(const [key,x,y,w,h] of [
    ['PEAK',10,40,496,449],['FOUNDRY',522,9,492,477],['HALL',1038,20,483,455],
    ['MILL',37,515,444,498],['LINER',526,536,478,455],['TRAIN',1048,561,478,421]
  ]){
    info[key]={bounds:[x,y,w,h],width:atlas.naturalWidth,height:atlas.naturalHeight,atlas:'scenic-landmarks.webp'};
    images[key]=atlas;
  }
  return {images,info};
}
function rng(seed){
  let a=(seed|0)||0x9e3779b9;
  return ()=>{a^=a<<13;a^=a>>>17;a^=a<<5;return (a>>>0)/4294967296};
}
export function protectedTest(g,{labels=true}={}){
  const rect=[],cells=new Map(),step=34,unit=Math.max(1,.85/g.s);
  const point=(x,y,r)=>{
    const k=Math.floor(y/step)*4096+Math.floor(x/step);
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push([x,y,r]);
  };
  for(const n of g.nodes){
    point(n.x,n.y,12*unit);
    if(g.features?.includes(n.id)){
      const right=n.lx>n.x&&n.ly===n.y;
      point(n.x+(right?8:12)*unit,n.y+(right?14:n.ly<=n.y?11:-11)*unit,9*unit);
    }
    if(labels&&n.id===g.goal)rect.push([n.x-3*unit,n.y-30*unit,n.x+22*unit,n.y]);
    const a=n.name.length*7.35*unit+2,b=10*unit;
    if(labels)rect.push([n.lx-a,n.ly-b,n.lx+a,n.ly+b]);
  }
  for(const e of g.edges)for(const [x,y] of e.points)point(x,y, e.kind==='secret'?4:5);
  return (x,y,w,h,pad=2)=>{
    const l=x-pad,t=y-pad,r=x+w+pad,b=y+h+pad;
    for(const q of rect)if(l<q[2]&&t<q[3]&&r>q[0]&&b>q[1])return false;
    const margin=15*unit;
    for(let j=Math.floor((t-margin)/step);j<=Math.floor((b+margin)/step);j++)
    for(let k=Math.floor((l-margin)/step);k<=Math.floor((r+margin)/step);k++){
      const pts=cells.get(j*4096+k);if(!pts)continue;
      for(const p of pts)if(Math.max(l-p[0],0,p[0]-r)**2+Math.max(t-p[1],0,p[1]-b)**2<p[2]*p[2])return false;
    }
    return true;
  }
}
// Reuse reduced alpha silhouettes. The cast reaches down and to the right,
// even for flipped art. The lower strip is compressed into a contact shade.
const silhouettes=new WeakMap();
function silhouette(im,b,id){
  let atlas=silhouettes.get(im);
  if(!atlas)silhouettes.set(im,atlas=new Map());
  if(atlas.has(id))return atlas.get(id);
  const plate=document.createElement('canvas'),s=Math.min(1,76/Math.max(b[2],b[3]));
  plate.width=Math.max(3,Math.round(b[2]*s));plate.height=Math.max(3,Math.round(b[3]*s));
  const p=plate.getContext('2d');
  p.imageSmoothingQuality='high';p.drawImage(im,...b,0,0,plate.width,plate.height);
  p.globalCompositeOperation='source-in';p.fillStyle='#172637';p.fillRect(0,0,plate.width,plate.height);
  atlas.set(id,plate);return plate;
}
function cast(c,im,b,id,dx,dy,w,h){
  if(!(w>0&&h>0))return;
  const ink=silhouette(im,b,id),m=c.getTransform(),reflected=m.a*m.d<m.b*m.c?-1:1;
  const reach=Math.min(h*.44,w*.64+2);
  const rise=Math.min(h*.26,w*.39+1);
  c.save();
  c.translate(dx,dy+h-.45);
  c.save();c.globalAlpha*=.29;
  c.transform(1,0,-reflected*reach/h,-rise/h,0,0);
  c.drawImage(ink,0,-h,w,h);
  c.restore();
  // Contact follows the actual feet, wheels or wall, including gaps.
  c.globalAlpha*=.32;
  c.transform(1,0,-reflected*.19,-.23,0,0);
  c.drawImage(ink,0,ink.height*.72,ink.width,ink.height*.28,0,-h*.28,w,h*.28);
  c.restore();
}
const pavingScheme={
  central:['#79614e59','#bc9675','#e0c29a','#bca07d','#ddc3a0'],
  waterfront:['#694d4869','#ab8980','#dbc0aa','#ad9080','#d9bca6'],
  mountain:['#413a355e','#87816c','#c5b69c','#a29172','#ceb99a'],
  industrial:['#453d376b','#8f8779','#bdb0a1','#967f70','#ba9f88'],
  canal:['#66514462','#a58464','#caaf84','#aa9469','#cfb98b'],
  underground:['#30222370','#786759','#ad9579','#7b6a62','#a88c73'],
};
function road(c,d,width=8,g){
  const path=typeof d==='string'?new Path2D(d):d;
  const [shade,edge,main,sideEdge,side]=pavingScheme[g?.district]??pavingScheme.central;
  c.save();c.lineJoin='round';c.lineCap='round';
  c.strokeStyle=shade;c.lineWidth=width+1.4;
  c.save();c.translate(.34,.69);c.stroke(path);c.restore();
  c.strokeStyle=width>=8?edge:sideEdge;c.lineWidth=width;c.stroke(path);
  c.strokeStyle=width>=8?main:side;c.lineWidth=Math.max(.8,width-1.21);c.stroke(path);
  c.restore();
}
let townLoad;
async function readTown(){
  const {atlas}=await import('/central/central-art/atlas.mjs');
  const page=atlas.pages.findIndex(([name])=>name==='town.webp');
  const [name,w,h,version]=atlas.pages[page];
  const image=new Image();
  image.src='/central/central-art/'+name+'?v='+version;
  await image.decode();
  if(image.naturalWidth!==w||image.naturalHeight!==h)return null;
  const crops=new Map();
  for(const [id,[index,x,y,width,height]] of Object.entries(atlas.items)){
    if(index===page&&width>0&&height>0&&x>=0&&y>=0&&x+width<=w&&y+height<=h)
      crops.set(id,[x,y,width,height]);
  }
  return {image,crops};
}
function kitFor(g,{images,info},town,signatureSet,districtBlock){
  const spine=g.spine;
  function shore(x){
    if(x<=spine[0][0])return spine[0][1];
    if(x>=spine.at(-1)[0])return spine.at(-1)[1];
    let l=0,h=spine.length-1;
    while(l+1<h){let m=(l+h)>>1;if(spine[m][0]<x)l=m;else h=m;}
    const a=spine[l],b=spine[h];
    return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]||1);
  }
  function height(id,width){const b=info[id].bounds;return width*b[3]/b[2]}
  function art(c,id,x,y,width,opt={}){
    // Keep the original target rectangle and anchor. Only the source crop changes.
    const high=town?.crops.get(id),im=high?town.image:images[id];
    const b=high||info[id].bounds,h=opt.height??height(id,width);
    const dx=-width*(opt.anchorX??.5),dy=-h*(opt.anchorY??1);
    c.save();c.translate(x,y);if(opt.rotate)c.rotate(opt.rotate);if(opt.flip)c.scale(-1,1);
    if(opt.alpha!=null)c.globalAlpha*=opt.alpha;
    if(opt.shadow)cast(c,im,b,id,dx,dy,width,h);
    c.drawImage(im,...b,dx,dy,width,h);c.restore();
  }
  let drawn=0;
  const sprite=signatureBounds(signatureSet,g.district);
  function signature(c,x,y,width,{maxHeight=Infinity,flip=false,shadow=true,maxUses=2}={}){
    if(!sprite||drawn>=maxUses||!(width>0))return false;
    const height=width*sprite[3]/sprite[2],h=Math.min(maxHeight,height);
    const w=width*h/height;
    if(h<9||w<11||!clear(x-w/2,y-h,w,h,1))return false;
    const im=signatureSet.image;
    c.save();c.translate(x,y);if(flip)c.scale(-1,1);
    if(shadow)cast(c,im,sprite,'district-'+g.district,-w/2,-h,w,h);
    c.drawImage(im,...sprite,-w/2,-h,w,h);c.restore();
    drawn++;
    return true;
  }
  const clearOriginal=protectedTest(g);
  const macro=fitDistrictBlocks(g,districtBlock,{clear:protectedTest(g,{labels:false}),shore,protectLabels:clearOriginal});
  const clear=(x,y,w,h,pad=2)=>clearOriginal(x,y,w,h,pad)&&macro.clear(x,y,w,h,pad);
  function tile(c,id,size=128){
    const im=images[id],p=c.createPattern(im,'repeat');
    p.setTransform(new DOMMatrix().scale(size/im.width,size/im.height));return p
  }
  const paving=new Map();
  function pave(c,d,width=8){
    const p=typeof d==='string'?new Path2D(d):d;
    road(c,p,width,g);
    const id=width>=8?'ROAD_04':'GROUND_04';
    if(!paving.has(id))paving.set(id,tile(c,id,width>=8?69:93));
    c.save();c.lineJoin='round';c.lineCap='round';c.globalAlpha*=width>=8?.44:.72;
    c.lineWidth=Math.max(.8,width-.9);c.strokeStyle=paving.get(id);c.stroke(p);c.restore();
  }
  return {art,height,clear,signature,paintBlocks:macro.paint,macroPlanCount:macro.placed.length,get macroBlocks(){return macro.wasPainted?macro.placed:[]},rand:rng(g.seed),rng,info,image:id=>images[id],tile,shore,road:pave,get newAssetsDrawn(){return drawn}};
}
export async function paintScene(canvas,geo,{dpr=1,reducedMotion=false,paintLayer,skipWholeMap=false,skipCentralEdition=false,scaleBoardId=null}={}){
  canvas.dataset.district=geo.district;canvas.dataset.seed=geo.seed;
  const scale=scaleBoardId==null?null:scalePolicy(scaleBoardId,geo.district);
  delete canvas.dataset.scaleStatus;
  // Never substitute a legacy scene if the user opened the scale workbench.
  const ctxForPending=()=>canvas.getContext('2d');
  if(scale==='pending'){
    const c=ctxForPending();c.save();c.setTransform(1,0,0,1,0,0);c.fillStyle='#313e3c';c.fillRect(0,0,canvas.width,canvas.height);c.restore();
    canvas.dataset.scaleStatus='pending';return ()=>{};
  }
  // Art must be registered against the identical runtime road plan.
  if ((!scale||scale==='pinned') && !skipWholeMap && await drawWholeMap(canvas,geo,{skipCentralEdition})){
    if(scale==='pinned')canvas.dataset.scaleStatus='pinned';
    return paintAuthoredAmbient(canvas,geo,{paintLayer,reducedMotion});
  }
  if(scale==='pinned')throw new Error('Locked reference artwork unavailable');
  const load=files[geo.district]||files.central;
  const town=geo.vignette===true&&geo.district==='central'
    ?(townLoad??=readTown().catch(()=>null)):null;
  const dense=geo.nodes.length>=18;
  const [sheet,model,detail,signatures,districtBlock]=await Promise.all([loaded??=(readBitmaps().catch(err=>{loaded=null;throw err})),load(),town,loadSignatures(),scale==='ready'&&geo.district!=='central'?null:loadDistrictBlock(geo.district,dense)]);
  const ctx=canvas.getContext('2d');
  let kit=kitFor(geo,sheet,detail,signatures,districtBlock);
  // Never paint a larger artwork across a real street just to hit a count.
  // A particularly small parcel can safely use the alternate square block.
  if(dense&&districtBlock&&!kit.macroPlanCount){
     const alternative=await loadDistrictBlock(geo.district,false);
     if(alternative&&alternative.asset!==districtBlock.asset)kit=kitFor(geo,sheet,detail,signatures,alternative);
  }
  const painter=scale==='ready'?await getScalePainter(geo.district,model):model;
  const chosen=scale==='ready'?{...geo,scaleEdition:true}:geo;
  ctx.save();ctx.setTransform(canvas.width/geo.w,0,0,canvas.height/geo.h,0,0);ctx.imageSmoothingQuality='high';
  let animate;
  try{
    animate=painter.paint(ctx,chosen,kit);
  }finally{ctx.restore();}
  if(scale==='ready'){
    canvas.dataset.scaleStatus='rules';
    const evidence=kit.scaleComposition??kit.industrialComposition??kit.undergroundComposition??kit.waterfrontComposition??kit.composition?.r11;
    if(evidence)canvas.dataset.scaleComposition=JSON.stringify(evidence);
  }
  canvas.dataset.newAssets=String(kit.newAssetsDrawn);
  if(kit.composition) canvas.dataset.civicComposition=JSON.stringify(kit.composition);
  canvas.dataset.macroArt=JSON.stringify(kit.macroBlocks.map(p=>[p.x,p.y,p.w,p.h]));
  if(typeof animate!=='function')return ()=>{};
  let base=null, pending=0, last=-1, alive=true, start=performance.now();
  const animated=paintLayer&&!reducedMotion;
  const fx=animated?paintLayer.getContext('2d'):ctx;
  if(animated){
    // Static scenery stays on the opaque base. Paint moving glints, leaves,
    // and water traffic at bounded resolution without reading or copying it.
    const fxScale=Math.min(geo.nodes.length>17 ? 1.10 : 1.42,dpr);
    paintLayer.width=Math.ceil(geo.w*fxScale);
    paintLayer.height=Math.ceil(geo.h*fxScale);
    paintLayer.dataset.used='true';
  }else if(!reducedMotion){
    // Older direct callers may not supply a separate effects surface.
    base=document.createElement('canvas');base.width=canvas.width;base.height=canvas.height;
    base.getContext('2d').drawImage(canvas,0,0);
  }
  const frame=t=>{
    if(!alive)return;
    if(last<0||t-last>=(geo.nodes.length>17?92:67)){
      if(last>=0&&!canvas.isConnected){dispose();return}
      last=t;
      if(!document.hidden||reducedMotion){
        fx.save();fx.resetTransform();
        if(animated)fx.clearRect(0,0,paintLayer.width,paintLayer.height);
        else if(base)fx.drawImage(base,0,0);
        if(animated)fx.setTransform(paintLayer.width/geo.w,0,0,paintLayer.height/geo.h,0,0);
        else fx.setTransform(dpr,0,0,dpr,0,0);
        animate(fx,(t-start)/1000);fx.restore();
      }
    }
    if(!reducedMotion)pending=requestAnimationFrame(frame);
  };
  function dispose(){
    alive=false;cancelAnimationFrame(pending);
    if(base)base.width=base.height=1;
    if(animated){paintLayer.remove();paintLayer.width=paintLayer.height=1;}
  }
  frame(start);
  return dispose;
}
