// Underground scenic-only compositor. Input roads, stop positions and hits are
// immutable: nothing drawn here is a graph edge or a UI affordance.
let artwork={},pending;
export async function prepare(){
 if(typeof Image==='undefined')return false;
 if(!pending)pending=Promise.all(['arcade','concourse','interchange'].map(async name=>{
  try{
   const pic=new Image();
   pic.src=new URL('./assets/r11/underground-wall-'+name+'.webp',import.meta.url);
   await pic.decode();return [name,pic];
  }catch{return [name,null]}
 })).then(vals=>Object.fromEntries(vals));
 artwork=await pending;return Object.values(artwork).some(Boolean);
}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const P=(p)=>{const v=new Path2D;v.moveTo(...p[0]);p.slice(1).forEach(q=>v.lineTo(...q));return v};
const poly=(c,p,col)=>{const d=P(p);d.closePath();c.fillStyle=col;c.fill(d);return d};
const rect=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
const ink=(c,p,col,w)=>{c.strokeStyle=col;c.lineWidth=w;c.stroke(p)};
function light(c,x,y,rx,ry,levels){
 c.save();c.translate(x,y);c.scale(rx,ry);
 const grad=c.createRadialGradient(0,0,0,0,0,1);
 for(const [p,col] of levels)grad.addColorStop(p,col);
 rect(c,-1,-1,2,2,grad);c.restore();
}
const pools=[[0,'#cf965238'],[.36,'#a7764026'],[1,'#5c403000']];
const colors={
 arcade:{bed:'#171819',wash:'#302826',stone:'#3a3632',fill:'#302c2b',rail:'#393f37',rust:'#5d4036',mortar:'#242224',deck:'#47413b',edge:'#302e2c'},
 concourse:{bed:'#161a1c',wash:'#303538',stone:'#363b3d',fill:'#2e3437',rail:'#394541',rust:'#60453a',mortar:'#25282b',deck:'#474e4e',edge:'#303434'},
 interchange:{bed:'#191819',wash:'#342b2b',stone:'#403736',fill:'#342c2b',rail:'#414744',rust:'#69423b',mortar:'#272126',deck:'#4b423e',edge:'#343030'},
};
function distance(q,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
 const t=l?clamp(((q[0]-a[0])*dx+(q[1]-a[1])*dy)/l,0,1):0;
 return Math.hypot(q[0]-a[0]-dx*t,q[1]-a[1]-dy*t);
}
function plan(g,edges,r){
 const step=9, cols=Math.ceil(g.w/step),rows=Math.ceil(g.h/step);
 const filled=new Uint8Array(rows*cols),dist=new Float32Array(rows*cols).fill(70);
 const avoid=(x,y,a,b,limit)=>{
  const l=clamp(Math.floor((x-limit)/step),0,cols-1),h=clamp(Math.ceil((x+limit)/step),0,cols-1);
  const t=clamp(Math.floor((y-limit)/step),0,rows-1),v=clamp(Math.ceil((y+limit)/step),0,rows-1);
  for(let j=t;j<=v;j++)for(let i=l;i<=h;i++){
   const k=j*cols+i,m=distance([i*step,j*step],a,b);
   if(m<dist[k])dist[k]=m;
  }
 };
 for(const e of edges)for(let j=0;j<e.points.length-1;j+=2){
  const p=e.points[j],q=e.points[Math.min(j+2,e.points.length-1)];
  avoid((p[0]+q[0])/2,(p[1]+q[1])/2,p,q,46);
 }
 for(const n of g.nodes){
  avoid(n.x,n.y,[n.x,n.y],[n.x,n.y],38);
 }
 const rooms=[], wanted=g.nodes.length>17?5:4, vertical=g.h>g.w*.88;
 function roomFits(i,j,rx,ry,pad){
  for(let y=j-ry;y<=j+ry;y++)for(let x=i-rx;x<=i+rx;x++){
   if(x<2||y<2||x>=cols-2||y>=rows-1)return false;
   if(dist[y*cols+x]<pad||filled[y*cols+x])return false;
  }
  return true;
 }
 // Choose sizeable chambers from the voids of the real route graph, not from
 // an identical horizontal band. Downweight HUD and isolated empty corners.
 for(let p=0;p<wanted;p++){
  let best=null;
  for(let j=2;j<rows-3;j++)for(let i=2;i<cols-3;i++){
   const k=j*cols+i;
   if(dist[k]<24||dist[k]>66||filled[k]||j*step<Math.min(96,g.h*.14))continue;
   const roomSizes=[[4,3],[3,4],[3,3],[3,2],[2,3],[2,2]];
   for(const [rx,ry] of roomSizes){
    if(!roomFits(i,j,rx,ry,15))continue;
    const spread=rooms.length?Math.min(...rooms.map(x=>Math.hypot(x.x-i*step,x.y-j*step))):Math.min(g.w,g.h)*.45;
    const centered=vertical?1-Math.abs(i*step/g.w-.5):1-Math.abs(j*step/g.h-.5);
    const value=rx*ry*3.2+Math.min(spread,220)*.17-Math.abs(dist[k]-35)*.28+7*centered+2*r();
    if(!best||value>best.value)best={i,j,rx,ry,value};
    break;
   }
  }
  if(!best)break;
  const {i,j,rx,ry}=best;
  for(let y=Math.max(0,j-ry-2);y<=Math.min(rows-1,j+ry+2);y++)
  for(let x=Math.max(0,i-rx-2);x<=Math.min(cols-1,i+rx+2);x++)filled[y*cols+x]=1;
  rooms.push({x:i*step,y:j*step,w:(rx*2+1)*step-6,h:(ry*2+1)*step-5,type:p});
 }
 return {rooms,free:(x,y)=>dist[clamp(Math.round(y/step),0,rows-1)*cols+clamp(Math.round(x/step),0,cols-1)]};
}
function shadowedStone(c,x,y,w,h,col,r,dark){
 rect(c,x,y,w,h,col);
 c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
 const brickH=8+3*r(), brickW=17+6*r();
 for(let j=0;j<h;j+=brickH){
  const jx=((j/brickH+.15)%2)*brickW*.55;
  for(let i=-20-jx;i<w;i+=brickW){
   rect(c,x+i+.4,y+j+.5,brickW-.7,brickH-1,['#8e796417','#15141512','#665c5422','#00000000'][Math.floor(r()*4)]);
   rect(c,x+i,y+j,brickW+.6,.42,dark);
   rect(c,x+i,y+j,.38,brickH,dark);
   rect(c,x+i+.55,y+j+.63,brickW-1,.36,'#a197832a');
  }
 }
 c.restore();
}
function chamberSilhouette(x,y,w,h,group,inner=false){
 let p=new Path2D();
 if(group==='arcade'){
  const r=w*.47, stem=h*.35;
  p.moveTo(x,y+h);
  p.lineTo(x,y+stem);
  p.bezierCurveTo(x,y-stem*.3,x+w,y-stem*.3,x+w,y+stem);
  p.lineTo(x+w,y+h);
 } else if(group==='interchange'){
  p.moveTo(x,y+h);p.lineTo(x,y+h*.25);p.lineTo(x+w*.19,y);p.lineTo(x+w*.81,y);p.lineTo(x+w,y+h*.25);p.lineTo(x+w,y+h);
 } else {
  const d=inner?3:6;
  p.moveTo(x,y+h);p.lineTo(x,y+d);p.quadraticCurveTo(x,y,x+d,y);p.lineTo(x+w-d,y);p.quadraticCurveTo(x+w,y,x+w,y+d);p.lineTo(x+w,y+h);
 }
 p.closePath();return p;
}
function lamp(c,x,y,size){
 light(c,x,y+2,size*.92,size*.65,pools);
 rect(c,x-1.2,y-4.5,2.4,3.9,'#171415');
 c.beginPath();c.ellipse(x,y,2.1,1.06,0,0,Math.PI*2);c.fillStyle='#c79659';c.fill();
 rect(c,x-1.3,y+.1,2.6,.36,'#f1c888');
}
function base(c,g,k,pal,r){
 const {w,h}=g;
 rect(c,0,0,w,h,pal.bed);
 // Quiet natural stone with tiny variation and texture across the full cut.
 // No large horizontal polygons: their repetitions read as wallpaper stripes.
 const art=artwork[g.variant]||null;
 if(art){
  const ar=art.naturalWidth/art.naturalHeight,ratio=w/h;
  if(ratio<=ar*1.13){
   const scale=Math.max(w/art.naturalWidth,h/art.naturalHeight),aw=art.naturalWidth*scale,ah=art.naturalHeight*scale;
   const horizontal=(w-aw)*(.33+r()*.3),vertical=(h-ah)*(.35+r()*.3);
   c.save();if((g.seed&1)===1){c.translate(w,0);c.scale(-1,1)}
   c.drawImage(art,horizontal,vertical,aw,ah);c.restore();
  }else{
   // Natural landscape lens uses a masonry bay at the sides and a broader
   // view at the middle, not a horizontally stretched portrait or a strip.
   const split=w*.17,mid=w-2*split;
   const sW=Math.min(art.naturalWidth,art.naturalHeight*mid/h);
   c.drawImage(art,(art.naturalWidth-sW)*.5,0,sW,art.naturalHeight,split,0,mid,h);
   for(let i=0;i<2;i++){
    const dest=i===0?0:w-split,W=Math.min(art.naturalWidth*.30,art.naturalHeight*split/h);
    c.drawImage(art,i===0?0:art.naturalWidth-W,0,W,art.naturalHeight,dest,0,split,h);
   }
   for(const s of [split,w-split]){
    const m=c.createLinearGradient(s-15,0,s+15,0);
    m.addColorStop(0,'#14171a00');m.addColorStop(.5,'#111216d6');m.addColorStop(1,'#14171a00');
    rect(c,s-15,0,30,h,m);
   }
  }
  rect(c,0,0,w,h,'#10101823');
 }else{
  const field=c.createRadialGradient(w*.50,h*.40,0,w*.50,h*.40,Math.max(w,h)*.70);
  field.addColorStop(0,'#2b2b2b');field.addColorStop(.66,pal.bed);field.addColorStop(1,'#0c1015');
  rect(c,0,0,w,h,field);
  c.save();c.globalCompositeOperation='soft-light';c.globalAlpha=.28;
  rect(c,0,0,w,h,k.tile(c,'ROAD_05',151));c.restore();
 }
 // Quiet jagged return walls, physically cut from the side planes.
 for(let side of [-1,1]){
  const x=side===-1?-10:w+10, pts=[[x,-15]];
  const cut=9+14*r();
  for(let y=0;y<h+30;y+=31){
   const t=side*(cut+3*r()+8*r()*r());
   pts.push([x-t,y]);
  }
  pts.push([x,h+15]);
  const edge=poly(c,pts,side===-1?'#181715':'#161618');
  c.save();c.clip(edge);c.globalAlpha=.23;rect(c,x-40,0,80,h,k.tile(c,'ROAD_05',103));c.restore();
 }
 // Pigment-scale grains and dark flecks keep room negative space tactile.
 for(let j=0;j<Math.min(2100,w*h/195);j++){
  const x=r()*w,y=r()*h, a=.09+r()*.25;
  rect(c,x,y,.5+2*r(),.45+r(),r()<.62?'#0000003a':'#ad9b8325');
 }
}
function attach(q,edges){
 let nearest=null;
 for(const e of edges)for(let j=1;j<e.points.length;j+=2){
  const [ax,ay]=e.points[j-1],[bx,by]=e.points[j],rx=bx-ax,ry=by-ay,len=rx*rx+ry*ry;
  if(!len)continue;
  const t=clamp(((q.x-ax)*rx+(q.y-ay)*ry)/len,0,1),x=ax+t*rx,y=ay+t*ry,d=Math.hypot(x-q.x,y-q.y);
  if(!nearest||nearest.d>d)nearest={x,y,rx,ry,d};
 }
 return nearest;
}
function chamber(c,g,k,pal,q,r,role,lighted,edges){
 const {x,y,w,h}=q,d=Math.min(w,h),group=g.variant, contact=attach(q,edges);
 if(contact&&contact.d<85){
  // Fill the alcove between its nearest corridor and the big wall. Two
  // contiguous deck solids ground the chamber, not a detached house stamp.
  const dx=(contact.x-x)/contact.d,dy=(contact.y-y)/contact.d,nx=-dy,ny=dx;
  const fl=Math.min(w,h)*.45, d0=fl*.22, d1=contact.d+3;
  const p=[[x+nx*fl+dx*d0,y+ny*fl+dy*d0],
    [x+nx*fl*.58+dx*d1,y+ny*fl*.58+dy*d1],
    [x-nx*fl*.58+dx*d1,y-ny*fl*.58+dy*d1],
    [x-nx*fl+dx*d0,y-ny*fl+dy*d0]];
  poly(c,p.map(([u,v])=>[u+1.2,v+6]),'#111218');
  const landing=poly(c,p,'#3b3632');
  c.save();c.clip(landing);
  c.globalCompositeOperation='soft-light';c.globalAlpha=.26;
  rect(c,x-90,y-90,180,180,k.tile(c,'ROAD_05',81));c.restore();
 }

 const a=x-w/2,b=y-h/2, pi=chamberSilhouette(a,b,w,h,group);
 c.save();c.translate(1.7,5);c.fillStyle='#0f1114b5';c.fill(pi);c.restore();
 c.fillStyle=artwork[g.variant]?'#2c2927dc':pal.stone;c.fill(pi);
 const border=Math.max(4,Math.min(8,d*.1));
 const inner=chamberSilhouette(a+border,b+border,w-2*border,h-border,group,true);
 c.save();c.clip(inner);
 c.save();c.globalAlpha=artwork[g.variant]?.68:1;shadowedStone(c,a,b,w,h,pal.fill,r,pal.mortar);c.restore();
 light(c,x,b+h*.35,w*.8,h*.75,[[0,'#7a6e5735'],[1,'#16161a00']]);
 const deckY=b+h*.61;
 rect(c,a,deckY,w,h*.4,'#282727');
 if(role!=='siding'){
  c.save();c.globalAlpha=.23;rect(c,a,deckY,w,h*.42,k.tile(c,'ROAD_04',80));c.restore();
  for(let j=deckY+3;j<b+h;j+=4)rect(c,a,j,w,.22,'#111316');
 }
 if(role==='siding'){
  // This is unconnected static twin rail in a chamber, NOT a travel route.
  const z=b+h*.78, len=w*.78, cx=x-len/2;
  rect(c,cx-2,z-6,len+4,12,'#1b1b1d');
  for(let t=cx;t<cx+len;t+=4.7)rect(c,t,z-4.5,1.4,9,'#55463d');
  for(let oy of [-3.2,3.2]){
   rect(c,cx,z+oy,len,.91,'#a0917473');rect(c,cx,z+oy+.75,len,.62,'#171417');
  }
  if(w>=47){
   const tw=Math.min(len*.62,43),th=Math.min(d*.22,13),tx=cx+len*.18,ty=z-4;
   rect(c,tx,ty-th,tw,th,pal.rail);rect(c,tx,ty-th,tw,1.6,'#5e645a');
   for(let u=tx+3;u<tx+tw-2;u+=6)rect(c,u,ty-th+3,3.5,Math.max(2,th*.29),'#11171a');
   rect(c,tx,ty-1,tw,1.35,'#6e6051');
  }
 }
 if(role==='doors'||role==='work'){
  const dw=Math.min(w*.48,35),dh=h*.48,dx=x-dw*.5,dy=deckY-dh;
  const entrance=chamberSilhouette(dx,dy,dw,dh,group,true);c.fillStyle='#202427';c.fill(entrance);
  ink(c,entrance,'#101416',.83);
  if(role==='doors'){
   rect(c,x-.17,dy+1,.34,dh-1,'#4b4e48');
   rect(c,x-4,dy+dh*.52,2,.69,'#7b715c');rect(c,x+2,dy+dh*.52,2,.69,'#7b715c');
  }else{
   for(let i=0;i<3;i++){
    const s=5+i*1.3, xx=dx+4+i*7,yy=deckY+5-i%2*3;
    rect(c,xx,yy-s,s,s,'#54463b');rect(c,xx,yy-s,s,.75,'#6c5847');rect(c,xx+.9,yy-s+.7,.5,s-1,'#3b3029');
   }
  }
 }
 if(role==='pool'){
  const air=chamberSilhouette(a+border+1,deckY,w-2*border-2,h*.42,'interchange',true);
  c.fillStyle='#273235';c.fill(air);
  c.save();c.clip(air);
  for(let i=0;i<6;i++){
   const u=deckY+2+i*3;rect(c,x-w*.3+7*r(),u,w*.44,.45,'#777c6f67');
  }
  c.restore();
 }
 if(lighted)lamp(c,x+w*.19,b+h*.39,Math.min(28,d*.66));
 c.restore();
 ink(c,pi,'#131418b0',.7);
 const rim=chamberSilhouette(a+1.8,b+1.6,w-3.6,h-2.8,group);
 ink(c,rim,'#62574a64',.61);
 rect(c,a-1,b+h-2,w+2,3.7,'#201e20');rect(c,a-1,b+h-2,w+2,.68,'#544a40');
}
function sample(points,sep,fn){
 let left=sep*.55;
 for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[b,d]=points[i],dx=b-x,dy=d-y,l=Math.hypot(dx,dy);
  if(!l)continue;
  while(left<l){fn(x+dx*left/l,y+dy*left/l,dx/l,dy/l);left+=sep;}
  left-=l;
 }
}
function structure(c,g,k,pal,edges,planned,r){
 const dense=g.nodes.length>=18;
 // In the XY play plane, translated feet are visual-only. They are drawn
 // underneath every actual corridor to keep crossings and inputs untouched.
 const size=e=>dense?(e.kind==='express'?10.3:8.7):(e.kind==='express'?12.2:10.8);
 const depth=dense?4.3:6.2;
 const columns=[];
 for(const e of edges){
  if(columns.length>=(dense?23:19))break;
  sample(e.points,dense?84:79,(x,y,dx,dy)=>{
   if(g.nodes.some(n=>Math.hypot(x-n.x,y-n.y)<16)||columns.some(q=>Math.hypot(q[0]-x,q[1]-y)<27))return;
   const n=12+Math.min(23,Math.abs(dx)*42)+r()*10;
   const a=2+Math.abs(dy)*4, cx=x+a*(dy>0?1:-1),b=y+depth+n;
   if(b>g.h-13||planned.free(cx,b)<13||!k.clear(cx-4,b-3,9,4,1))return;
   columns.push([cx,b]);
   c.save();
   poly(c,[[cx-3,y+depth],[cx+2,y+depth-1],[cx+3,b],[cx-3,b]],'#201c1e');
   poly(c,[[cx-4,y+depth],[cx-.5,y+depth],[cx-.5,b],[cx-4,b]],'#473e39');
   ink(c,P([[cx-.4,y+depth-1],[cx+.1,b-1]]),'#645041',.51);
   rect(c,cx-4.7,b-2,8.5,3.6,'#252020');rect(c,cx-4.7,b-2,8.5,.63,'#53473b');
   light(c,cx+2,b+1,10,3.4,[[0,'#0403099a'],[1,'#00000000']]);
   c.restore();
  });
 }
 for(const e of edges){
  const d=new Path2D(e.d),t=size(e);
  c.save();c.translate(2.4,depth+2.6);ink(c,d,'#0b0b10d2',t+3.6);c.restore();
 }
 for(const e of edges){
  const d=new Path2D(e.d),t=size(e);
  c.save();c.translate(.35,depth);ink(c,d,'#282021',t+1);
  c.translate(-.6,-1.85);ink(c,d,pal.rust,t+.3);
  c.translate(-.05,-1.35);ink(c,d,'#443a39',t-.25);
  c.restore();
  // Corbel selected from uninterrupted spans and only shows below the walk
  // plane. Underlying shapes cannot alter map occupancy or create shortcuts.
  sample(e.points,dense?61:73,(x,y,dx,dy)=>{
   if(g.nodes.some(n=>Math.hypot(x-n.x,y-n.y)<18))return;
   if(!k.clear(x+1.2,y+depth+2,7,8,0))return;
   const h=8+9*r(), side=dy<0?-1:1,px=x+2-deepShift(dx),py=y+depth-1;
   poly(c,[[px-3,py],[px+5,py],[px+3,py+h],[px-2,py+h+2]],'#211d1f');
   poly(c,[[px+2,py],[px+7,py+1],[px+4,py+5],[px+2,py+h]],pal.rust);
   rect(c,px-2,py+h+1,7,.61,'#4e433e');
  });
 }
 const junction=(n)=>{
  const d=dense?9.7:12.8, x=n.x-d*.5,y=n.y-d*.5;
  const shape=[[x+2,y],[x+d-2,y],[x+d,y+2],[x+d,y+d-2],[x+d-2,y+d],[x+2,y+d],[x,y+d-2],[x,y+2]];
  poly(c,shape.map(([x,y])=>[x+.7,y+depth+2]),'#191719');
  poly(c,shape.map(([x,y])=>[x+.32,y+depth]),pal.rust);
 };
 g.nodes.forEach(junction);
 for(const e of edges){
  const d=new Path2D(e.d),t=size(e);
  ink(c,d,pal.edge,t+1);
  ink(c,d,pal.deck,t-.4);
  c.save();c.globalCompositeOperation='soft-light';c.globalAlpha=.37;ink(c,d,k.tile(c,'ROAD_04',71),t-1.1);c.restore();
  c.save();c.translate(-.24,-.55);ink(c,d,'#a3927931',t-1.9);c.restore();
  // Paver seams follow turns. No yellow stripe or continuous central rail highlight.
  sample(e.points,dense?7.4:7.1,(x,y,dx,dy)=>{
   const w=t*(.34+r()*.065), path=P([[x-dy*w,y+dx*w],[x+dy*w,y-dx*w]]);
   ink(c,path,'#34343794',.44);
   ink(c,P([[x+dx*.49-dy*w,y+dy*.49+dx*w],[x+dx*.49+dy*w,y+dy*.49-dx*w]]),'#cabd9e4d',.31);
  });
 }
 for(const n of g.nodes){
  const d=dense?10.8:14.8,x=n.x-d*.5,y=n.y-d*.5;
  const shape=[[x+2,y],[x+d-2,y],[x+d,y+2],[x+d,y+d-2],[x+d-2,y+d],[x+2,y+d],[x,y+d-2],[x,y+2]];
  const p=poly(c,shape,pal.deck);
  c.save();c.clip(p);c.globalCompositeOperation='soft-light';c.globalAlpha=.27;rect(c,x,y,d,d,k.tile(c,'ROAD_04',73));c.restore();
  ink(c,P(shape.slice(0,5)),'#9181708c',.65);
  ink(c,P(shape.slice(3)),'#262428',.92);
  // Subdued plate inset (the actual stop marker stays in the SVG).
  rect(c,x+2.3,y+2.3,d-4.6,d-4.6,'#36363643');
 }
 function deepShift(dx){return Math.abs(dx)*1.7;}
}
export function paint(c,g,kit){
 const pal=colors[g.variant]??colors.concourse;
 const edges=g.edges.filter(e=>e.kind!=='secret'&&e.points?.length>1);
 const r=kit.rng(g.seed^0x13ac3f5a),p=plan(g,edges,r);
 c.save();c.lineCap='round';c.lineJoin='round';
 base(c,g,kit,pal,r);
 const roles=g.variant==='arcade'?['doors','siding','work','doors','pool']:g.variant==='interchange'?['work','siding','pool','doors','work']:['siding','doors','work','pool','doors'];
 for(const [i,q] of p.rooms.entries())chamber(c,g,kit,pal,q,r,roles[i],i===0||i===2,edges);
 structure(c,g,kit,pal,edges,p,r);
 c.restore();
 kit.undergroundComposition=kit.composition={renderer:'r11-underground',backing:!!artwork[g.variant],kind:g.variant,rooms:p.rooms.map((v,i)=>[roles[i],v.x,v.y,v.w,v.h]),decks:edges.length,stops:g.nodes.length};
 // Nothing moves or pulses. Repaint happens only on geometry/camera state.
}
