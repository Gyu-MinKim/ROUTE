// Central scenery edition. Derived art is independent of the signed-off
// registry's physical road/stop geometry. The original road layer is composited
// back on top, including buildings that actually occlude movement.
const ART=new Map();
const entries=new Set(['central-civic-002.webp','central-conservatory-013.webp',
 'central-market-019.webp','central-dense-039.webp','central-promenade-059.webp']);
const settings={
  'central-civic-002.webp':{core:55,shoulder:70,soft:11,frontage:[[0,0,87,1610],[911,0,66,1610],[0,1546,977,64]]},
  'central-conservatory-013.webp':{core:46,shoulder:61,soft:10,frontage:[[0,540,80,1010],[908,450,69,1010],[0,1518,977,92]]},
  'central-market-019.webp':{core:46,shoulder:59,soft:10,frontage:[[0,0,114,1609],[0,1485,977,124],[825,800,152,690]]},
  'central-dense-039.webp':{core:32,shoulder:42,soft:9,frontage:[[0,1440,979,166],[905,155,74,1250],[0,125,59,1060]]},
  'central-promenade-059.webp':{core:30,shoulder:40,soft:8,frontage:[[0,0,131,1607],[862,0,117,1607],[0,0,979,130],[0,1534,979,73]]}
};
function primitive(ctx,t,width){
 ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=width;
 for(const line of Object.values(t.edges)){
   ctx.beginPath();line.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
 }
 for(const [x,y] of Object.values(t.nodes)){
   ctx.beginPath();ctx.arc(x,y,Math.max(14,width*.58),0,Math.PI*2);ctx.fill();
 }
 for(const mask of t.occlusion??[]){
   ctx.beginPath();mask.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
 }
}
function getCanvas(w,h){return Object.assign(document.createElement('canvas'),{width:w,height:h})}
async function compose(entry,original){
 const image=new Image();
 image.src=new URL('./assets/whole-map/central-edition/'+entry.file,import.meta.url);
 await image.decode();
 const t=entry.traced,{width:w,height:h}=t, s=settings[entry.file],base=getCanvas(w,h);
 const ctx=base.getContext('2d');
 ctx.drawImage(image,0,0,w,h);
 const road=getCanvas(w,h), r=road.getContext('2d');
 r.fillStyle=r.strokeStyle='black';
 r.filter='blur('+s.soft+'px)';primitive(r,t,s.shoulder);
 if(s.frontage){r.filter='blur(23px)';for(const box of s.frontage)r.fillRect(...box);}
 r.filter='none';primitive(r,t,s.core);
 r.globalCompositeOperation='source-in';r.drawImage(original,0,0,w,h);
 ctx.drawImage(road,0,0);
 return base;
}
export async function drawCentralEdition(ctx,{entry,art,offsetX,offsetY,width,height}){
 if(entry.district!=='central'||!entries.has(entry.file))return false;
 if(!ART.has(entry.file))ART.set(entry.file,compose(entry,art).catch(()=>null));
 const plate=await ART.get(entry.file);if(!plate)return false;
 ctx.drawImage(plate,offsetX,offsetY,width,height);
 // The visible road shoulders are blended in native pixel space above.
 // Draw the protected exact center again straight from the source image at
 // view scale, so resampling the composite canvas cannot recolor the center.
 const t=entry.traced, sx=width/t.width, sy=height/t.height, rad=9*sx, clip=new Path2D();
 const local=([x,y])=>[offsetX+x*sx,offsetY+y*sy];
 const circle=([x,y])=>{clip.moveTo(x+rad,y);clip.arc(x,y,rad,0,2*Math.PI);clip.closePath();};
 for(const line of Object.values(t.edges)){
   let a=local(line[0]);circle(a);
   for(const p of line.slice(1)){
      const b=local(p), dx=b[0]-a[0], dy=b[1]-a[1], d=Math.hypot(dx,dy);
      if(d>.0001){
         const nx=-dy/d*rad, ny=dx/d*rad;
         clip.moveTo(a[0]-nx,a[1]-ny);clip.lineTo(b[0]-nx,b[1]-ny);
         clip.lineTo(b[0]+nx,b[1]+ny);clip.lineTo(a[0]+nx,a[1]+ny);clip.closePath();
      }
      circle(b);a=b;
   }
 }
 for(const pos of Object.values(t.nodes))circle(local(pos));
 ctx.save();ctx.clip(clip);ctx.drawImage(art,offsetX,offsetY,width,height);ctx.restore();
 return true;
}
