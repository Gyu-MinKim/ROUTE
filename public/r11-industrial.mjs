// Repeatable industrial expansion. Per-map reservations derive from the live
// renderer's exact public paths, never from a saved plate or an inferred node.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
const path=d=>new Path2D(d);
const box=(x,y,w,h)=>({x,y,w,h});
const grow=(q,n)=>box(q.x-n,q.y-n,q.w+2*n,q.h+2*n);
const collide=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
const len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const project=(p,a,b)=>{
 const x=b[0]-a[0],y=b[1]-a[1],t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1),0,1);
 const q=[a[0]+t*x,a[1]+t*y];
 return {q,dist:len(p,q)};
};
const segInter=(a,b,c,d)=>{
 const f=(u,v,w)=>(v[0]-u[0])*(w[1]-u[1])-(v[1]-u[1])*(w[0]-u[0]);
 return f(a,b,c)*f(a,b,d)<=0 && f(c,d,a)*f(c,d,b)<=0&&
 Math.min(a[0],b[0])<=Math.max(c[0],d[0])&&Math.min(c[0],d[0])<=Math.max(a[0],b[0])&&
 Math.min(a[1],b[1])<=Math.max(c[1],d[1])&&Math.min(c[1],d[1])<=Math.max(a[1],b[1]);
};
function segRect(a,b,r){
 const u=[r.x,r.y],v=[r.x+r.w,r.y],w=[r.x+r.w,r.y+r.h],z=[r.x,r.y+r.h];
 const within=p=>p[0]>=u[0]&&p[0]<=w[0]&&p[1]>=u[1]&&p[1]<=w[1];
 return within(a)||within(b)||segInter(a,b,u,v)||segInter(a,b,v,w)||segInter(a,b,w,z)||segInter(a,b,z,u);
}
function world(g){
 const step=33,bins=new Map(),streets=[],marker=[];
 const u=Math.max(1,.76/g.s);
 for(const n of g.nodes){
  marker.push(box(n.x-11*u,n.y-11*u,22*u,22*u));
  const a=(n.name?.length??4)*7.35*u+4;
  if(Number.isFinite(n.lx+n.ly))marker.push(box(n.lx-a,n.ly-11*u,2*a,22*u));
  if(g.features?.includes(n.id))marker.push(box(n.x+4*u,n.y-17*u,18*u,37*u));
  if(g.goal===n.id)marker.push(box(n.x-4*u,n.y-32*u,27*u,32*u));
 }
 const put=(s,r)=>{
  for(let x=Math.floor(r.x/step);x<=Math.floor((r.x+r.w)/step);x++)
   for(let y=Math.floor(r.y/step);y<=Math.floor((r.y+r.h)/step);y++){
    const k=x+','+y;
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(s);
   }
 };
 for(const e of g.edges){
  if(e.kind==='secret'||e.kind==='ferry'||!e.points?.length)continue;
  for(let i=1;i<e.points.length;i++){
   const a=e.points[i-1],b=e.points[i];if(len(a,b)<.01)continue;
   const r=box(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
   const s={a,b,id:e.id,r};streets.push(s);put(s,r);
  }
 }
 const hits=r=>{
  const set=new Set();
  for(let x=Math.floor(r.x/step);x<=Math.floor((r.x+r.w)/step);x++)
   for(let y=Math.floor(r.y/step);y<=Math.floor((r.y+r.h)/step);y++)for(const s of bins.get(x+','+y)??[])set.add(s);
  return set;
 };
 const clear=(r,pad=6)=>{
  const q=grow(r,pad);
  return !marker.some(m=>collide(q,m))&&![...hits(q)].some(({a,b})=>segRect(a,b,q));
 };
 const near=(p,max=50)=>{
  let winner=null,d=max;
  for(const s of hits(box(p[0]-max,p[1]-max,2*max,2*max))){
   const k=project(p,s.a,s.b);
   if(k.dist<d){d=k.dist;winner={...k,id:s.id}}
  }
  return winner;
 };
 const pathClear=(a,b,lane,limit=7)=>{
  const r=grow(box(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])),limit);
  if(marker.some(m=>segRect(a,b,grow(m,2))))return false;
  for(const s of hits(r)){
   if(s.id===lane && project(b,s.a,s.b).dist<11)continue;
   if(segRect(a,b,grow(s.r,3)))return false;
  }
  return true;
 };
 return {clear,near,pathClear,marker,streets};
}
function random(seed){
 let x=(Number(seed)|0)^0x66cf293b;
 return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296};
}
const configs={
 siding:{kinds:['siding','inspection','freight','siding','inspection'],profiles:[[178,102],[150,91],[124,80],[105,68],[89,63],[72,57],[58,49],[47,43]],max:9,ink:['#63614b','#69654e','#645a48']},
 freight:{kinds:['freight','transfer','inspection','freight','siding'],profiles:[[163,130],[140,113],[118,100],[105,94],[92,81],[77,70],[64,57],[51,47]],max:8,ink:['#706452','#817060','#685e4c']},
 yard:{kinds:['inspection','transfer','siding','inspection','freight'],profiles:[[165,113],[145,100],[124,87],[120,81],[98,72],[78,63],[65,56],[51,46]],max:9,ink:['#665d50','#777064','#5e5e4b']},
};
const pointIn=(p,q)=>p[0]>=q.x&&p[0]<=q.x+q.w&&p[1]>=q.y&&p[1]<=q.y+q.h;
const center=q=>[q.x+q.w/2,q.y+q.h/2];
const connection=(r,env,variant)=>{
 const entries=[
  {p:[r.x+r.w*.29,r.y+r.h], side:'bottom'},
  {p:[r.x+r.w*.71,r.y+r.h], side:'bottom'},
  {p:[r.x,r.y+r.h*.72], side:'left'},
  {p:[r.x+r.w,r.y+r.h*.72], side:'right'},
 ];
 let best=null;
 for(const {p,side} of entries){
  const v=env.near(p,variant==='siding'?42:49);
  if(!v||v.dist<6)continue;
  const m=[mix(p[0],v.q[0],.24),mix(p[1],v.q[1],.24)];
  if(pointIn(m,r)||!env.pathClear(p,v.q,v.id))continue;
  const score=v.dist+(side==='bottom'?0:7);
  if(!best||score<best.score)best={p,q:v.q,id:v.id,dist:v.dist,side,score};
 }
 return best;
};
export function planIndustrial(g){
 const variant=g.variant in configs?g.variant:'yard',cfg=configs[variant],env=world(g);
 const place=[],r=random(g.seed),sideZones=[0,0,0,0,0,0],candidates=[],service=[];
 const n=g.nodes.length,ratio=clamp(Math.sqrt(g.w*g.h/(390*844)),.84,1.23);
 // Outer planting is preserved as a deliberate margin. No fake extension of an
 // actual station road; the only approach lines end inside working parcels.
 const step=n>=18?13:15,x0=12+Math.floor(r()*7),y0=60/(g.s||1)+Math.floor(r()*9);
 for(let y=y0;y<g.h-32;y+=step)for(let x=x0;x<g.w-26;x+=step){
  let p=null;
  for(const [i,[a,b]] of cfg.profiles.entries()){
   const w=a*ratio,h=b*ratio;
   const q=box(x-w*.5,y-h*.5,w,h);
   if(q.x<9||q.x+q.w>g.w-9||q.y<y0-12||q.y+q.h>g.h-14||!env.clear(q,7.2))continue;
   const portal=connection(q,env,variant);if(!portal)continue;
   const zone=clamp(Math.floor(y/g.h*3),0,2)*2+Number(x>g.w*.53);
   const weight=(cfg.profiles.length-i)*16+w*h*.0025+11*r()-portal.dist*.16;
   p={...q,portal,zone,weight,family:variant};break;
  }
  if(p)candidates.push(p);
 }
 const cap=Math.min(cfg.max+(g.w>640?3:0),n>=17?10:9);
 for(let count=0;count<cap;count++){
  let best=null,score=-Infinity;
  for(const q of candidates){
   if(place.some(p=>collide(grow(p,9),q)||segRect(p.portal.p,p.portal.q,grow(q,4))||segRect(q.portal.p,q.portal.q,grow(p,4))))continue;
   if(sideZones[q.zone]>=3)continue;
   const st= q.weight-sideZones[q.zone]*32;
   if(st>score){score=st;best=q}
  }
  if(!best)break;
  sideZones[best.zone]++;
  const kind=cfg.kinds[count%cfg.kinds.length];
  place.push({...best,kind,jitter:r(),palette:Math.floor(r()*3)});
 }
 // Paint open but legibly used transfer courts in additional clearance,
 // with no automatic shed placed just to make the board appear dense.
 const reserveRoles=variant==='siding'?['repair-spur','stores']:variant==='yard'?['stocks','repair-spur']:['stocks','transfer-apron'];
 const reserveCap=g.w>640?6:g.nodes.length>=15?4:5;
 for(let i=0;i<reserveCap;i++){
  let best=null,score=-Infinity;
  for(const q of candidates){
   if([...place,...service].some(p=>collide(grow(p,6),q)||segRect(p.portal.p,p.portal.q,grow(q,4))||segRect(q.portal.p,q.portal.q,grow(p,4))))continue;
   const ch=place.reduce((a,b)=>Math.min(a,len(center(q),center(b))),Infinity);
   if(ch>160)continue;
   const st=q.weight+Math.max(0,80-ch)*.12;
   if(st>score){score=st;best=q}
  }
  if(!best)break;
  service.push({...best,kind:'transfer',role:reserveRoles[i%2],jitter:r(),palette:Math.floor(r()*3)});
 }
 return {variant,facilities:place,service,check:r=>env.clear(r,6),near:env.near,reservations:env.streets.length};
}
let artPromise,structures,materials;
export function prepare(){
 if(!artPromise){
  const load=id=>async key=>{
   const im=new Image();im.src=new URL('./assets/r11-industrial/'+key+'.webp',import.meta.url);
   try{await im.decode();return [key,im]}catch{return [key,null]}
  };
  artPromise=Promise.all([
   Promise.all(['railshop','freight','boiler','siding'].map(load('struct'))),
   Promise.all(['ballast','stone','verge','yardground'].map(load('material')))
  ]).then(([a,b])=>{structures=Object.fromEntries(a);materials=Object.fromEntries(b);return structures});
 }
 return artPromise;
}
const poly=pts=>path('M'+pts.map(p=>p.join(' ')).join('L')+'Z');
function fill(c,pts,color){c.fillStyle=color;c.fill(Array.isArray(pts)?poly(pts):pts)}
function rect(c,x,y,w,h,ink){c.fillStyle=ink;c.fillRect(x,y,w,h)}
function wire(c,ps,color,width=1){
 c.strokeStyle=color;c.lineWidth=width;c.stroke(typeof ps==='string'?path(ps):Array.isArray(ps)?path('M'+ps.map(p=>p.join(' ')).join('L')):ps);
}
function oval(c,x,y,w,h,ink){
 c.beginPath();c.ellipse(x,y,w,h,0,0,6.2832);c.fillStyle=ink;c.fill();
}
const frame=q=>[q.x,q.y,q.w,q.h];
const textureCache=new WeakMap();
function material(c,key,size){
 const im=materials?.[key];if(!im)return null;
 let row=textureCache.get(c);
 if(!row){row=new Map();textureCache.set(c,row)}
 const id=key+'/'+size;if(row.has(id))return row.get(id);
 const pt=c.createPattern(im,'repeat');
 if(pt?.setTransform)pt.setTransform(new DOMMatrix().scale(size/im.width,size/im.height));
 row.set(id,pt);return pt;
}
function coat(c,key,size,x,y,w,h,alpha){
 const p=material(c,key,size);if(!p)return false;
 c.save();c.globalAlpha*=alpha;rect(c,x,y,w,h,p);c.restore();return true;
}
function turf(c,g,k,r,plan){
 rect(c,0,0,g.w,g.h,'#5a5948');
 const tints=['#43533d','#596147','#766f50','#726b58','#434d39'];
 const coast=i=>g.w*(i?.85:.15);
 for(let side=0;side<2;side++){
  for(let y=-12;y<=g.h+12;y+=13){
   const firm=coast(side)+(side?1:-1)*Math.sin(y*.026)*12;
   oval(c,firm+(r()-.5)*g.w*.2,y,g.w*(.09+r()*.083),9+r()*17,tints[(r()*tints.length)|0]+'80');
  }
 }
 for(let i=0;i<Math.floor(g.w*g.h/180);i++){
  const x=r()*g.w,y=r()*g.h,s=4+r()*18;
  oval(c,x,y,s,s*(.35+.5*r()),tints[i%tints.length]+['30','48','61'][i%3]);
 }
 coat(c,'verge',115,0,0,g.w,g.h,.62);
 // Insignia-free, rough-edged yard parcels: the dark industrial earth
 // visibly belongs to existing loading buildings and transfer courts.
 for(const p of [...plan.facilities,...plan.service]){
  const {x,y,w,h,portal}=p,side=15+13*r();
  const q=[[x-side,y+5],[x-8,y-side*.68],[x+w*.38,y-side*.44],[x+w+.62*side,y-7],[x+w+.35*side,y+h*.5],[x+w+side*.53,y+h],[x+w*.65,y+h+side*.63],[x+.09*w,y+h+side*.38],[x-side*.69,y+h*.82]];
  c.save();c.clip(poly(q));
  rect(c,x-side,y-side,w+2*side,h+2*side,'#7366519b');
  coat(c,'yardground',103,x-side,y-side,w+2*side,h+2*side,.64);
  c.restore();
  for(let i=0;i<44;i++){
   const j=(r()*q.length)|0,a=q[j],b=q[(j+1)%q.length],t=r();
   const u=mix(a[0],b[0],t)+(r()-.5)*6,v=mix(a[1],b[1],t)+(r()-.5)*5;
   // Micro-roughness softens the paint edge without a broad composited wash.
   oval(c,u,v,.25+r()*1.4,.27+r()*.78,['#5e593f8a','#8b785f83','#434d3770','#96816577'][i%4]);
  }
 }
 if(k?.tile){
  try{c.save();c.globalAlpha=.18;rect(c,0,0,g.w,g.h,k.tile(c,'GROUND_03',105));c.globalAlpha=.14;rect(c,0,0,g.w,g.h,k.tile(c,'GROUND_05',173));c.restore();}catch{}
 }
 const stones=['#c2ac78','#95846c','#4f503d','#6e6b55','#a79369','#4e5942'];
 for(let i=0;i<Math.floor(g.w*g.h/67);i++){
  const x=r()*g.w,y=r()*g.h,w=.22+r()*1.16;
  if(i%9===0)wire(c,[[x,y],[x+w*.7,y-w*1.3]],stones[i%stones.length]+'90',w*.34);
  else oval(c,x,y,w,.43*w,stones[i%stones.length]+(i%3?'70':'a0'));
 }
 let trees=0;const vegetation=[];
 const treesCap=Math.min(79,Math.ceil(g.w*g.h/5300));
 for(let i=0;i<500&&trees<treesCap;i++){
  const x=6+r()*(g.w-12),y=34+r()*(g.h-42),s=7+r()*10;
  if((x>g.w*.20&&x<g.w*.82)&&(r()<.95))continue;
  const q=box(x-s*.85,y-s*1.45,1.7*s,s*1.69);
  if(!plan.check(q)||vegetation.some(v=>collide(grow(v,-2),q))||[...plan.facilities,...plan.service].some(p=>collide(grow(p,3),q)||segRect(p.portal.p,p.portal.q,grow(q,4))))continue;
  vegetation.push(q);
  if(i%4!==0 && k?.info?.NATURE_02){
   const kid=['NATURE_01','NATURE_02','NATURE_03'][i%3],ww=Math.min(q.w*.99,(q.h*.96)*k.info[kid].bounds[2]/k.info[kid].bounds[3]);
   c.save();c.filter='saturate(.62) brightness(.87)';k.art(c,kid,x,y+s*.06,ww,{shadow:true});c.restore();trees++;continue;
  }
  oval(c,x+s*.29,y+s*.27,s*.92,s*.48,'#262d2690');
  rect(c,x-.5,y-s*.25,1,s*.62,'#5f4b37');
  for(let j=0;j<33;j++){
   const t=r()*6.28,d=Math.sqrt(r())*s*.8,sz=s*(.12+r()*.25);
   const color=['#394a32','#4b5835','#56623c','#5e6840','#6b7042','#76774b'][Math.min(5,Math.floor((j/33)*6))];
   oval(c,x+Math.cos(t)*d,y-.55*s+Math.sin(t)*d*.75,sz,sz*.74,color);
   if(j>16)oval(c,x+Math.cos(t)*d-.25,y-.58*s+Math.sin(t)*d*.75,sz*.46,sz*.30,'#83865580');
  }
  trees++;
 }
}
function pad(c,k,p,r){
 const {x,y,w,h,kind,palette}=p;
 const v=p.jitter;
 const outline=[[x+3+v*6,y+1],[x+w-5,y+1],[x+w-1,y+5+v*7],[x+w-(kind==='siding'?5:1),y+h-8],[x+w-11,y+h-1],[x+7,y+h-3],[x+1,y+h-8],[x+2,y+9]];
 const hardEdge=poly(outline);
 fill(c,hardEdge,'#534c3fa0');
 c.save();c.clip(hardEdge);
 const base=configs[p.family].ink[palette],typ=kind==='siding'?'GROUND_05':kind==='inspection'?'ROAD_02':'GROUND_04';
 rect(c,x+1.2,y+1.2,w-2.4,h-2.4,base);
 coat(c,kind==='siding'?'ballast':'yardground',kind==='siding'?54:77,x+1.2,y+1.2,w-2.4,h-2.4,.68);
 if(k?.tile){c.save();c.globalAlpha=kind==='siding'?.31:.37;try{rect(c,x+1.3,y+1.3,w-2.6,h-2.6,k.tile(c,typ,59));}catch{}c.restore();}
 // Specific hardstanding partly bounds the transfer fronts, but the rest of
 // parcel perimeter blends into ground cover rather than drawing a UI box.
 const bottom=y+h;
 if(kind!=='siding'){
  fill(c,[[x+4,y+h*.37],[x+w*.63,y+h*.37],[x+w*.91,y+h*.7],[x+w*.87,bottom-4],[x+8,bottom-5]],'#887b6986');
  for(let z=0;z<w*.47;z+=7){const u=x+8+z;wire(c,[[u,bottom-5],[u+3,bottom-h*.42]],'#b8a4874a',.55);}
 }else{
  fill(c,[[x+w*.18,y+4],[x+w*.73,y+3],[x+w*.91,bottom-6],[x+w*.26,bottom-3]],'#50493f82');
 }
 for(let i=0;i<w*h/13;i++){
  const ax=x+2+r()*(w-4),ay=y+2+r()*(h-4);
  const tone=['#9a8973','#423d35','#cab599','#64574b'][i%4]+(i%3?'60':'95');
  rect(c,ax,ay,.3+r()*1.38,.35+r()*.45,tone);
 }
 for(let i=0;i<w*.55;i++){
   const gx=x+r()*w,gy=bottom-2-r()*7;
   const gap=p.portal.side==='bottom'&&Math.abs(gx-p.portal.p[0])<5;
   if(!gap)oval(c,gx,gy,.43+r()*1.2,.35+r()*.59,['#4d533d','#6e6d49','#857456'][i%3]+'99');
 }
 if(kind==='freight'||kind==='transfer'){
   wire(c,[[x+4,y+h*.32],[x+4,y+8],[x+23,y+7]],'#473b31',1.45);
   wire(c,[[x+4,y+h*.32-.7],[x+4,y+7.3],[x+23,y+6.3]],'#c0a892',.61);
 }
 c.restore();
}
function setts(c,r,color,light){
 const {x,y,w,h}=r;rect(c,x,y,w,h,color);coat(c,'stone',34,x,y,w,h,.61);
 for(let i=0;i<=h/3.8;i++){
  const v=y+i*3.8;
  wire(c,[[x,v],[x+w,v]],'#554d4360',.38);
  for(let j=0;j<=w/6;j++){
   const u=x+j*6+(i%2?3:0);if(u<x+w-.2&&v+3.8<y+h)wire(c,[[u,v],[u,v+3.8]],'#74665880',.35);
  }
 }
 wire(c,[[x+.4,y+.4],[x+w-.4,y+.4]],light,1);
}
function rail(c,x,y1,y2,w=6){
 if(y2-y1<8)return;
 rect(c,x-w*.9,y1,w*1.8,y2-y1,'#493f37');
 rect(c,x-w*.76,y1,w*1.52,y2-y1,'#615448');coat(c,'ballast',24,x-w*.76,y1,w*1.52,y2-y1,.66);
 for(let y=y1+1;y<y2-1;y+=2.6){
  rect(c,x-w*.55,y,w*1.1,.8,'#382f28');
  rect(c,x-w*.52,y+.17,w*.96,.24,'#a18b72');
 }
 for(const z of [-1,1]){wire(c,[[x+z*w*.29,y1],[x+z*w*.29,y2]],'#302924',1.10);wire(c,[[x+z*w*.29-.19,y1],[x+z*w*.29-.19,y2]],'#c2a98f',.40);}
 wire(c,[[x-w*.51,y2],[x+w*.51,y2]],'#b37d51',1.34);
 for(const z of [-1,1])wire(c,[[x+z*w*.50,y2],[x+z*w*.36,y2-3]],'#362b24',.9);
}
function crate(c,x,y,w,h,id){
 const d=w*.23,t=h*.37;
 const sides=[['#93623b','#5d412a','#b98e5b'],['#625d56','#48443f','#918879'],['#685343','#493929','#948369']][id%3];
 oval(c,x+w*.58,y+h*.91,w*.69,h*.38,'#28241e68');
 fill(c,[[x,y+t],[x+w-d,y+t],[x+w-d,y+h],[x,y+h]],sides[0]);
 fill(c,[[x+w-d,y+t],[x+w,y],[x+w,y+h-t],[x+w-d,y+h]],sides[1]);
 fill(c,[[x,y+t],[x+d,y],[x+w,y],[x+w-d,y+t]],sides[2]);
 wire(c,[[x+.7,y+t+.6],[x+w-d-.4,y+t+.6]],'#f3d6a07e',.5);
 wire(c,[[x+1.1,y+h-.4],[x+w-d-.5,y+t+1]],'#30282078',.6);
}
function loadout(c,x,y,w,h,r,p){
 const nt=p.kind==='transfer'?5:p.kind==='inspection'?3:4;
 for(let i=0;i<nt;i++){
  const a=w*(.14+.11*r()),px=x+(i%3)*Math.max(3,w/3)+r()*1.6,py=y+Math.floor(i/3)*Math.max(3,h*.43)+r()*2;
  crate(c,px,py,a,h*.37,((r()*3)|0)+i);
 }
}
const ids={inspection:'boiler',siding:'siding',freight:'freight',transfer:'railshop'};
// Normalized contacts measured at the visible floor threshold of the new
// sprite faces. Rail endings actually meet the mapped doors as buildings
// grow or shrink; they are not centered by a guessed image bounding-box.
const doorContact={
 boiler:[[.688,.927]],railshop:[[.495,.946],[.825,.848]],
 freight:[[.365,.941],[.594,.853],[.826,.775]],siding:[[.307,.938],[.524,.883],[.710,.840]]
};
function drawnBuilding(c,img,x,y,w,h,palette,id){
 if(img){
  c.save();c.translate(x+w*.07,y+h*.072);c.globalAlpha=.27;c.filter='brightness(0) blur(1.1px)';c.drawImage(img,0,0,w,h);c.restore();
  c.drawImage(img,x,y,w,h);return;
 }
 const b=y+h,t=y+h*.58,col=w*.12,drop=h*.14;
 const walls=['#9a6048','#775d49','#8f6550'][palette],roof=['#625f5a','#536367','#6b6256'][palette];
 fill(c,[[x+4,t+4],[x+w+7,t+4],[x+w+9,b+5],[x+7,b+5]],'#342d2666');
 fill(c,[[x,t],[x+w-col,t],[x+w-col,b],[x,b]],walls);
 fill(c,[[x+w-col,t],[x+w,y+h*.36],[x+w,b-drop],[x+w-col,b]],'#483e38');
 fill(c,[[x,y+h*.56],[x+col,y+h*.19],[x+w,y+h*.19],[x+w-col,y+h*.56]],roof);
 fill(c,[[x+col,y+h*.19],[x+w*.29,y+h*.04],[x+w,y+h*.04],[x+w,y+h*.19]],'#8f897b');
 for(let i=1;i<w/3.9;i++){
  const px=x+col+i*3.6; if(px>x+w-col*.6)break;
  wire(c,[[px,y+h*.20],[px-col*.68,y+h*.53]],i%3?'#403c395f':'#b4a897a5',.47);
 }
 wire(c,[[x+1,t],[x+w-col,t]],'#c4a58b',1);
 for(let j=1;j<5;j++)wire(c,[[x+1,t+j*(b-t)/5],[x+w-col-.3,t+j*(b-t)/5]],'#c18e608a',.34);
 const count=id==='freight'||id==='railshop'?3:2;
 for(let i=0;i<count;i++){
  const gx=x+(i+1)*(w-col)/(count+1),dw=(w-col)/(count+2)*.56,dh=h*.24;
  rect(c,gx-dw/2-.75,b-dh-.5,dw+1.5,dh+.5,'#c99974');
  rect(c,gx-dw/2,b-dh,dw,dh,'#302823');
  for(let k=0;k<4;k++)wire(c,[[gx-dw/2,b-dh+(k+1)*dh/5],[gx+dw/2,b-dh+(k+1)*dh/5]],'#76635779',.43);
  rect(c,gx-dw*.13,b-dh+1,dw*.26,1.8,'#9b805d');
 }
 if(id==='boiler'){
  const sx=x+w*.64,cy=y+h*.03,sw=w*.06;
  rect(c,sx,cy,sw,h*.33,'#6b4c3b');rect(c,sx,cy,sw*.35,h*.33,'#b47d60');oval(c,sx+sw*.5,cy,sw*.57,sw*.19,'#47312b');
 }
}
function facility(c,k,p,r){
 const {x,y,w,h,kind}=p,ix=5,wide=w>79;
 const annex=w>=120||w>94&&kind==='inspection';
 const bw=w*(annex?.65:kind==='siding'?.70:kind==='inspection'?.74:kind==='transfer'?.70:.88);
 const bh=Math.min(h*.49,bw*(kind==='siding'?.51:.56));
 const bx=x+(w-bw)*(annex?.12:kind==='siding'?.15:.49),by=y+ix,foot=by+bh;
 pad(c,k,p,r);
 const bottom=y+h;
 // Approach belongs to the actual public edge and one private facility only.
 // In-pad vehicle movements use material joins, not mapped lane strokes.
 const port=p.portal,reach=Math.min(12,Math.max(6,p.portal.dist*.27));
 const inner=port.side==='bottom'?[port.p[0],bottom-reach]:[port.p[0]+(port.side==='left'?reach:-reach),port.p[1]];
 wire(c,[port.q,port.p,inner],'#3e3b31',6.6);
 wire(c,[port.q,port.p,inner],'#a39480',4.7);
 wire(c,[port.q,port.p,inner],'#c2ad8c76',.68);
 const id=ids[kind]??'siding',sprite=structures?.[id];
 const sh=sprite?Math.min(bh,bw*sprite.height/sprite.width):bh;
 const contacts=sprite?doorContact[id]:null;
 const apron=box(Math.max(x+3,bx-3),foot-.55,Math.min(w-7,bw+6),Math.max(8,Math.min(14,h*.23)));
 setts(c,apron,'#9a8b75','#c4af91');
 const yardsBottom=Math.min(bottom-5,foot+(kind==='siding'?h*.43:h*.36));
 const trackCount=kind==='freight'&&wide?3:kind==='transfer'&&wide?2:1;
 if(kind!=='inspection'||p.jitter>.58){
  for(let i=0;i<trackCount;i++){
   const contact=contacts?.[contacts.length===trackCount?i:trackCount===1?Math.floor(contacts.length/2):Math.min(i,contacts.length-1)];
   const u=bx+bw*(contact?.[0]??(i+1)/(trackCount+1)),fy=foot-sh+sh*(contact?.[1]??1);
   rail(c,u,fy-.35,yardsBottom,kind==='siding'?7.2:5.9);
   if(i===0&&p.jitter>.38&&yardsBottom-fy>11){
    const a=fy+Math.min(7,(yardsBottom-fy)*.37),z=clamp((yardsBottom-fy)*.55,5.4,13.2);
    rect(c,u-2.7,a,5.9,z,'#352e28');rect(c,u-2.5,a,4.9,z-1.4,['#805c43','#635a47','#536667'][p.palette]);rect(c,u-1.9,a+.4,3,.9,'#cdab7c');
   }
  }
 }
 // Three or four objects at the working edge, not uniformly scattered.
 const cargoX=x+w*(p.portal.side==='right'?.08:.73);
 if(h>45)loadout(c,cargoX,Math.min(bottom-14,foot+9),w*.21,h*.27,r,p);
 else crate(c,cargoX,foot+5,5,4,p.palette);
 if(kind==='transfer'&&wide){
  const a=x+10,b=bottom-10;
  wire(c,[[a,b],[a+7,b-14],[a+25,b-14],[a+26,b]],'#3f3b30',1.7);
  wire(c,[[a+7,b-14],[a+24,b-14]],'#b39365',.95);
  wire(c,[[a+16,b-14],[a+16,b-4]],'#3d362e',.55);
 }
 if(sprite)drawnBuilding(c,sprite,bx,foot-sh,bw,sh,p.palette,id);
 else drawnBuilding(c,null,bx,by,bw,bh,p.palette,id);
 if(annex){
  const sw=w*.29,sy=by+h*.18,sx=x+w-sw-4,sh=h*.27;
  setts(c,box(sx-1,sy+sh,sw+2,4.1),'#837668','#a79680');
  const aid=kind==='inspection'?'siding':'boiler',as=structures?.[aid],fit=as?Math.min(sh,sw*as.height/as.width):sh;
  drawnBuilding(c,as,sx,sy+sh-fit,sw,fit,p.palette,aid);
  if(w>=133) loadout(c,sx+1,sy+sh+5,sw*.85,6,r,p);
 }
}
function stockCourt(c,k,p,r){
 const {x,y,w,h,role}=p,portal=p.portal;
 pad(c,k,p,r);
 const foot=[[x+4,y+h*.64],[x+w*.89,y+h*.64],[x+w-4,y+h*.91],[x+6,y+h*.94]];
 fill(c,foot,'#a2947d9e');
 const entry=portal.side==='bottom'?[portal.p[0],y+h-8]:[portal.p[0]+(portal.side==='left'?6:-6),portal.p[1]];
 wire(c,[portal.q,portal.p,entry],'#463e32',5.9);
 wire(c,[portal.q,portal.p,entry],'#9d8d72',4.35);
 if(role==='repair-spur'){
  const n=w>=75?2:1;
  for(let i=0;i<n;i++){
   const u=x+w*(.31+i*.25);
   rail(c,u,y+6,y+h*.66,8);
   rect(c,u-7,y+3,14,3.1,'#423b33');
   wire(c,[[u-5,y+3],[u+5,y+3]],'#ac8762',.9);
   if(i===0){rect(c,u-2,y+h*.21,5,h*.24,'#44413e');rect(c,u-1.8,y+h*.211,4.4,h*.21,'#8b6550');}
  }
  loadout(c,x+w*.72,y+h*.11,w*.21,h*.28,r,p);
 } else {
  const inset=5,rows=role==='stocks'?3:2;
  for(let j=0;j<rows;j++){
   const v=y+7+j*Math.min(12,h*.16);
   rect(c,x+inset,v,w-2*inset,h*.12,'#625444');
   const n=role==='stocks'?7:4;
   for(let i=0;i<n;i++){
    const U=x+8+(w-16)*i/(n+.4);
    crate(c,U,v+1,Math.min(8,w*.095),h*.087,(i+j)%3);
   }
   for(let i=0;i<2;i++){
    const U=x+w*.73+i*3.5;
    wire(c,[[U,v+.75],[U+7,v+.75]],'#9a7a5c',1.15);
   }
  }
  wire(c,[[x+4,y+h*.59],[x+4,y+5],[x+w-9,y+5]],'#56473a',1.32);
  wire(c,[[x+4,y+h*.59-.8],[x+4,y+4.2],[x+w-9,y+4.2]],'#c1a790',.63);
 }
}
function paintRoads(c,g,k){
 const w=g.nodes.length>=18?7.6:9.5;
 c.save();c.lineJoin='round';c.lineCap='round';
 const es=g.edges.filter(e=>e.kind!=='secret'&&e.kind!=='ferry'&&e.points?.length);
 for(const e of es){
  const flank=e.kind==='express'?w+.7:w;
  wire(c,e.d,'#413e35aa',flank+2.35);
 }
 for(const e of es){
  const flank=e.kind==='express'?w+.7:w;
  wire(c,e.d,'#77716a',flank+.65);
 }
 for(const e of es){
  const flank=e.kind==='express'?w+.7:w;
  wire(c,e.d,e.kind==='express'?'#ada294':'#bdb09d',flank-1.18);
 }
 if(k?.tile){try{
  const stone=material(c,'stone',42)??k.tile(c,'ROAD_04',45);
  c.globalAlpha=.34;for(const e of es)wire(c,e.d,stone,(e.kind==='express'?w+.7:w)-1.7);c.globalAlpha=1;
 }catch{}}
 c.restore();
}
export function paint(c,g,k,legacy){
 if(!g.scaleEdition||g.district!=='industrial'||g.authoredPlate)return legacy?.(c,g,k);
 const scene=planIndustrial(g),r=random(g.seed^0xa73407);
 c.save();
 turf(c,g,k,r,scene);
 // Large blocks first; each has its own physical front and setts.
 for(const p of scene.service)stockCourt(c,k,p,r);
 for(const p of scene.facilities.sort((a,b)=>a.y+a.h-b.y-b.h))facility(c,k,p,r);
 paintRoads(c,g,k);
 c.restore();
 k.industrialComposition={variant:scene.variant,facilities:scene.facilities.map(({x,y,w,h,kind,portal})=>({x,y,w,h,kind,portal})),service:scene.service.map(({x,y,w,h,role,portal})=>({x,y,w,h,role,portal})),sources:structures?.freight?'authored-modular':'vector-fallback',ground:materials?.yardground?'authored-materials':'legacy-tiles',actualPaths:scene.reservations};
 return null;
}
