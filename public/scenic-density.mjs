// Object groups, not individual leaves/windows/stone strokes. The signed-off
// coastal, works and underground renderers do not use these caps.
const profiles={
  central:{structures:16,groves:13,furniture:8,wide:1.55},
  mountain:{structures:12,groves:15,furniture:6,wide:1.42},
  canal:{structures:16,groves:13,furniture:8,wide:1.55},
};
export function sceneObjectBudget(g){
  if(g.vignette||!profiles[g.district])return null;
  const {wide,...base}=profiles[g.district];
  const slope=Math.max(0,Math.min(1,(g.nodes.length-8)/16));
  return Object.fromEntries(Object.entries(base).map(([k,n])=>[k,Math.round(n*(1+(wide-1)*slope))]));
}
// Hand-placed landscape groups for the 13 exact plans. Coordinates are in
// native plate space, not viewport pixels. R6 art and exact traces are retained.
const plateGroups={
 'central-civic-002.webp': {voids:[[310,922,50,60],[482,945,44,43],[408,788,40,31],[503,1344,55,35]]},
 'central-conservatory-013.webp': {voids:[[663,843,48,42],[546,936,57,41],[291,1012,57,45],[643,1120,61,40]]},
 'central-dense-039.webp': {voids:[[491,736,71,57],[735,874,48,43],[514,1038,50,43],[730,1311,52,52],[737,363,38,28]]},
 'central-market-019.webp': {voids:[[493,794,62,55],[397,863,45,36],[560,867,60,53],[537,1411,60,37]]},
 'central-promenade-059.webp': {voids:[[588,970,54,45],[882,1108,47,39],[754,431,48,42],[289,724,44,39]]},
 'canal-lock-012.webp': {voids:[[422,597,60,46],[332,1139,49,36],[717,1204,50,46],[429,1470,50,39]]},
 'canal-lock-019.webp': {voids:[[424,240,57,43],[758,288,53,41],[333,1157,52,44],[871,1177,52,39]]},
 'canal-lock-038.webp': {voids:[[497,351,48,39],[727,528,45,44],[388,955,49,34],[490,1360,46,40],[793,1149,53,47]]},
 'canal-lock-074.webp': {voids:[[457,244,52,42],[560,422,55,41],[362,1037,46,36],[768,1225,52,43]]},
 'canal-quays-045.webp': {voids:[[434,398,58,36],[583,591,57,36],[525,1028,62,37],[625,1264,58,47],[276,1305,53,43]]},
 'mountain-foothill-001.webp': {groves:[[356,242,63],[645,491,68],[235,636,69],[718,881,71],[480,1154,77],[731,1338,63]]},
 'mountain-crest-005.webp': {groves:[[502,212,63],[600,378,67],[337,607,69],[654,955,72],[284,1176,66],[688,1345,65]]},
 'mountain-tarn-060-r2.webp': {groves:[[375,225,63],[635,330,76],[172,532,64],[233,784,66],[711,1001,78],[446,1135,74],[638,1269,76],[348,1448,70]]},
};
let details;
async function load(){
 const files=['density-ground.webp','density-grove.webp'];
 return await Promise.all(files.map(async file=>{
   const im=new Image();im.src=new URL('./assets/whole-map/'+file,import.meta.url);await im.decode();return im;
 }));
}
function eraseRoads(ctx,trace,width=28){
 ctx.globalCompositeOperation='destination-out';ctx.lineWidth=width;ctx.lineJoin=ctx.lineCap='round';
 for(const list of Object.values(trace.edges)){
   ctx.beginPath();list.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke();
 }
 for(const [x,y] of Object.values(trace.nodes)){ctx.beginPath();ctx.arc(x,y,width*.61,0,Math.PI*2);ctx.fill()}
 for(const p of trace.occlusion??[]){
   ctx.beginPath();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();ctx.stroke();
 }
 ctx.globalCompositeOperation='source-over';
}
const layers=new Map();
async function paintNative(entry){
 const groups=plateGroups[entry.file];if(!groups)return null;
 const [terrain,trees]=await(details??=load().catch(()=>null))??[];
 if(!terrain||!trees)return null;
 const {traced:t}=entry,c=document.createElement('canvas');c.width=t.width;c.height=t.height;
 const x=c.getContext('2d'),scratch=document.createElement('canvas');
 for(const [i,[u,v,rx,ry]] of (groups.voids??[]).entries()){
   const fullW=2*rx,fullH=2*ry;scratch.width=fullW;scratch.height=fullH;
   const f=scratch.getContext('2d');
   // Central transitions to clipped lawn/paving; canal reads as service yards.
   const hard=entry.district==='canal'?i%2===0:i%4===3;
   const band=hard?0:1+(i%2);const bandH=Math.floor(terrain.height/3);
   f.drawImage(terrain,Math.floor(terrain.width*.12)+(i%3)*23,band*bandH+28,
      Math.min(540,terrain.width*.78),bandH-54,0,0,fullW,fullH);
   f.globalCompositeOperation='source-atop';
   f.fillStyle=hard?'#b18e5e28':entry.district==='central'?'#ad9d4c31':'#a6a06724';
   f.fillRect(0,0,fullW,fullH);
   if(!hard){
     // Low mowing bands indicate the quieter open lot without adding props.
     // A soft outer transition retains the original edge shrubs and shadow.
     f.globalAlpha=.1;f.fillStyle='#e3d894';
     f.save();f.translate(rx,ry);f.rotate(entry.district==='canal'?.30:-.24);
     for(let m=-fullW;m<fullW;m+=12)f.fillRect(m,-fullH,4,fullH*2);
     f.restore();f.globalAlpha=1;
   }
   f.globalCompositeOperation='destination-in';
   f.save();f.translate(rx,ry);f.scale(1,ry/rx);
   const soft=f.createRadialGradient(0,0,rx*.44,0,0,rx);
   soft.addColorStop(0,'#000f');soft.addColorStop(.77,'#0009');soft.addColorStop(1,'#0000');
   f.fillStyle=soft;f.fillRect(-rx,-rx,fullW,fullW);f.restore();
   x.drawImage(scratch,u-rx,v-ry);
 }
 for(const [i,[u,v,w]] of (groups.groves??[]).entries()){
   const h=w*trees.height/trees.width;
   x.save();x.translate(u,v);if(i%2)x.scale(-1,1);
   x.globalAlpha=.76;x.drawImage(trees,-w/2,-h,w,h);x.restore();
 }
 eraseRoads(x,t,entry.district==='mountain'?48:52);
 return c;
}
export async function paintAuthoredDensity(ctx,entry,x,y,w,h){
 if(!plateGroups[entry.file])return false;
 const key=entry.file;
 if(!layers.has(key)){
    if(layers.size>=5)layers.delete(layers.keys().next().value);
    layers.set(key,paintNative(entry).catch(()=>null));
 }
 const layer=await layers.get(key);if(!layer)return false;
 ctx.drawImage(layer,x,y,w,h);return true;
}
