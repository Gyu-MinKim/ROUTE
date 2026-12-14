// R11 working coast. Geometry, candidates, exclusion and animation all use
// the actual scenario map. The fixed authored renderer never invokes this.
const {min,max,abs,floor,hypot,sin,cos,atan2,PI}=Math;
const clamp=(x,l,h)=>max(l,min(h,x));
const tau=2*PI;
let decoded=null,load;
export async function prepare(){
 if(typeof Image!=='function')return;
 return load??=(async()=>{
   const names=['scale-harbor-fish-house.webp','scale-harbor-salt-yard.webp'];
   decoded=await Promise.all(names.map(async file=>{
     try{
      const im=new Image();im.src=new URL('./assets/scale-harbor/'+file,import.meta.url).href;await im.decode();
      if(!im.naturalWidth||!im.naturalHeight)return null;
      return im;
     }catch{return null}
   }));
 })();
}
export let revision='working-waterfront-c';
const path=(pts,closed=false)=>{const p=new Path2D();for(let i=0;i<pts.length;i++){const [x,y]=pts[i];if(i)p.lineTo(x,y);else p.moveTo(x,y)}if(closed)p.closePath();return p};
function fill(c,ps,color){c.fillStyle=color;c.fill(ps instanceof Path2D?ps:path(ps,true))}
function stroke(c,ps,color,w){c.strokeStyle=color;c.lineWidth=w;c.stroke(ps instanceof Path2D?ps:path(ps))}
function oval(c,x,y,rx,ry,color,a=0){c.beginPath();c.ellipse(x,y,rx,ry,a,0,tau);c.fillStyle=color;c.fill()}
function wash(c,x,y,rx,ry,color){
 c.save();c.translate(x,y);c.scale(rx,ry);const gr=c.createRadialGradient(0,0,0,0,0,1);
 gr.addColorStop(0,color);gr.addColorStop(1,color.slice(0,7)+'00');c.fillStyle=gr;c.fillRect(-1,-1,2,2);c.restore();
}
const bb=(x,y,w,h)=>({x,y,w,h,l:x-w/2,r:x+w/2,t:y-h});
function overlaps(p,q,pad=0){return p.l<q.r+pad&&p.r>q.l-pad&&p.t<q.y+pad&&p.y>q.t-pad}
function fits(f,p,pad=1.6,dry=true){
 const {g,kit,bank}=f;
 if(p.l<5||p.r>g.w-5||p.t<max(40,56/g.s)||p.y>g.h-9||!kit.clear(p.l,p.t,p.w,p.h,pad))return false;
 if(f.plots.some(q=>overlaps(p,q,pad)))return false;
 if(f.fork?.pts.some(q=>q.x+q.r>p.l-4&&q.x-q.r<p.r+4&&q.y+q.r>p.t-4&&q.y-q.r<p.y+4))return false;
 if(dry&&[p.l,p.x,p.r].some(x=>p.side<0?bank(x,-1)-p.y<12:p.t-bank(x,1)<12))return false;
 return true;
}
function pathStations(g){
 const contacts=[], crossings=[];const clear={};
 for(const n of g.nodes)clear[n.id]=n;
 for(const e of g.edges){
  if(e.kind==='secret')continue;
  if(e.cross){crossings.push({e,a:clear[e.a],b:clear[e.b]});continue}
  let mark=null;
  for(let j=2;j<e.points.length-2;j+=2){
   const [x,y]=e.points[j];if(mark&&hypot(x-mark[0],y-mark[1])<12)continue;
   const a=e.points[max(0,j-2)],z=e.points[min(e.points.length-1,j+2)];
   const dx=z[0]-a[0],dy=z[1]-a[1],l=hypot(dx,dy)||1;
   mark=[x,y];contacts.push({x,y,edgeId:e.id,u:-dy/l,v:dx/l,major:e.kind==='road'||e.kind==='express'});
  }
 }
 return {contacts,crossings};
}
function roadGap(contacts,x,y){
 let d=Infinity;for(const q of contacts)d=min(d,(x-q.x)**2+(y-q.y)**2);
 return Math.sqrt(d);
}
function selectFootprint(f,contacts,crossings,which,prior){
 const {g,kit,bank}=f;
 const art=decoded?.[which]??null,r=kit.rng(g.seed^Math.imul(which+1,0x05decb37));
 const ratio=art?art.naturalHeight/art.naturalWidth:.59;
 const artType=which?'salt-yard':'fish-house';
 const target=which?58:65;
 const sizes=[target,target-11,target-19,target-25,target-31,30];
 let best;
 for(const w of sizes){
  const h=w*ratio;if(w>g.w*.37)continue;
  for(const q of contacts){
   if(abs(q.v)<.35||q.x<18||q.x>g.w-18)continue;
   const side=q.y<kit.shore(q.x)?-1:1;
   const depth=side*(q.y-bank(q.x,side));if(depth<20||depth>min(g.h*.32,238))continue;
   const orient=q.v>0?-1:1;
   for(const gap of [11.5,14.5,17.5]){
    const x=q.x+q.u*gap*orient,y=q.y+q.v*gap*orient;
    const p={...bb(x,y,w,h),side,image:art,artType,connector:q,main:true};
    if(!fits(f,p))continue;
    // The narrow front apron may touch only the chosen dry street.
    const hx=x*.50+q.x*.5,hy=y*.5+q.y*.5;
    if(side*(hy-bank(hx,side))<12||!kit.clear(hx-2,hy-1.5,4,3,0))continue;
    if(prior&&(prior.side===p.side&&hypot(x-prior.x,y-prior.y)<124||
       hypot(x-prior.x,y-prior.y)<82))continue;
    const n=g.nodes.reduce((d,n)=>min(d,hypot(x-n.x,y-n.y)),220);
    const across=crossings.reduce((d,v)=>min(d,hypot(x-v.a.x,y-v.a.y),hypot(x-v.b.x,y-v.b.y)),130);
    const rate=w*1.55+(q.major?7:0)-(gap-11)*.9-abs(depth-(which?79:67))*.17
     -abs(n-50)*.08-abs(across-72)*.13+(prior?.side!==side?11:0)+r()*8;
    if(!best||rate>best.merit)best={...p,merit:rate};
   }
  }
  if(best)break;
 }
 return best;
}
function placeSecondary(f,contacts,groups){
 const {g,kit,bank}=f,rr=kit.rng(g.seed^0xe310f4f4);
 const dense=g.nodes.length>=17, cap=dense?3:2;
 const ordered=contacts.map(q=>({q,s:rr()+groups.reduce((d,g)=>min(d,hypot(q.x-g.x,q.y-g.y)),125)/142})).sort((a,b)=>b.s-a.s);
 const houses=[];
 for(const {q} of ordered){
  if(houses.length>=cap)break;
  const side=q.y<kit.shore(q.x)?-1:1;
  const type=side===-1?(houses.length%2?'HOUSE_01':'HOUSE_06'):'HOUSE_06';
  const w=23+rr()*6,h=kit.height(type,w),p={...bb(q.x,q.y-10,w,h),side,type,connector:q};
  if(!fits(f,p)||side*(q.y-bank(q.x,side))<38||houses.some(n=>hypot(p.x-n.x,p.y-n.y)<55))continue;
  houses.push(p);f.plots.push(p);
 }
 return houses;
}
function placeUpland(f,contacts,sites){
 const {g,kit,bank}=f,r=kit.rng(g.seed^0x34c139da), groves=[],fields=[];
 const dense=g.nodes.length>=17, cap=dense?15:11;
 for(const side of [-1,1]){
  for(let i=0;i<(dense?58:42)&&groves.length<cap;i++){
   const x=g.w*(.035+r()*.93),y=bank(x,side,53+r()*(g.h*.21));
   const type=r()>.48?'NATURE_02':'NATURE_07',w=10+r()*15,h=kit.height(type,w);
   const p={...bb(x,y,w,h),side,type};
   if(!fits(f,p,.2)||groves.some(q=>hypot(x-q.x,y-q.y)<25))continue;
   groves.push(p);f.plots.push(p);
   if(groves.filter(x=>x.side===side).length>=Math.ceil(cap/2))break;
  }
  for(let j=0;j<24&&fields.filter(f=>f.side===side).length<1;j++){
   const x=g.w*(.13+r()*.74),y=bank(x,side,93+r()*(g.h*.20));
   const rx=min(g.w*.13,24+r()*22),ry=rx*(.36+r()*.10);
   const p={...bb(x,y+ry,rx*2,ry*2),side,rx,ry,cy:y,tilt:(r()-.46)*.4};
   if(roadGap(contacts,x,y)<rx*.70||!fits(f,p,3)||sites.some(q=>hypot(x-q.x,y-q.y)<53))continue;
   fields.push(p);f.plots.push(p);
  }
 }
 return {groves,fields};
}
function placeAnnex(f,p) {
 const r=f.kit.rng(f.g.seed^Math.imul(p.connector.edgeId+1,0x937dac59));
 const dir=r()>.5?1:-1;
 for(const sign of [dir,-dir]) for(const w of [26,21,17]) for(const dy of [-3,1,-8]){
  const x=p.x+sign*(p.w*.5+w*.5+3),y=p.y+dy;
  const q={...bb(x,y,w,w*.62),side:p.side,artType:p.artType,connector:p.connector,annex:true};
  if(!fits(f,q,.9))continue;
  const left=min(x,p.x),right=max(x,p.x),py=max(y,p.y)+2;
  if(!f.kit.clear(left+2,py-2,right-left-4,5,0))continue;
  f.plots.push(q);
  return q;
 }
}
function forecourt(f,p) {
 const {c,kit}=f,{x,y,w,connector:q,annex:a}=p;
 const faces=(n)=>[[n.x-n.w*.39,n.y-4],[n.x+n.w*.39,n.y-4]];
 const back=[...faces(p),...(a?faces(a):[])].sort((a,b)=>a[0]-b[0]);
 const [l,z]=[back[0],back.at(-1)],m=(l[0]+z[0])*.5,ly=max(l[1],z[1])+4.1;
 const left=[l[0]+4,ly],right=[z[0]-3,ly+.65],bl=[m*.55+q.x*.45-min((z[0]-l[0])*.28,14),y*.46+q.y*.54],
 br=[m*.55+q.x*.45+min((z[0]-l[0])*.28,14),y*.46+q.y*.54];
 const samples=[left,right,bl,br]; // No courtyard wing over a nearby route.
 if(samples.some(([x,y])=>!kit.clear(x-2,y-1.3,4,2.6,0)))return;
 const yard=path([l,z,right,br,bl,left],true);
 c.save();c.clip(f.land,'evenodd');
 fill(c,yard,'#b4a187');
 c.save();c.clip(yard);c.globalAlpha=.65;c.fillStyle=kit.tile(c,'ROAD_04',33);
 c.fillRect(l[0]-3,min(l[1],z[1])-4,z[0]-l[0]+10,Math.max(22,q.y-y+8));c.restore();
 stroke(c,[left,bl],'#e0c7a1',.85);stroke(c,[br,right],'#84715e',.95);
 c.restore();
}
function makeApron(f,p){
 const {c,kit}=f,{x,y,w,connector:q}=p;
 const a=Math.min(w*.17,11),cap=path([[x-a,y-.9],[x+a,y-.9],[q.x+4.7,q.y],[q.x-4.7,q.y]],true);
 c.save();c.clip(f.land,'evenodd');
 fill(c,cap,'#b5a183');
 c.save();c.clip(cap);c.globalAlpha=.49;c.fillStyle=kit.tile(c,'ROAD_04',41);c.fillRect(x-w,y-1,w*2,Math.max(23,q.y-y+5));c.restore();
 c.restore();
}
function grovesAndGardens(f,landscape){
 const {c,kit,g,bank}=f,{groves,fields}=landscape,r=kit.rng(g.seed^0xce564b21);
 c.save();c.clip(f.land,'evenodd');
 // Ground color clusters are not decorations or routes: a mottled texture
 // under-drawing, thinned well before the street/label reservations.
 for(const side of [-1,1]){
  for(let i=0;i<21;i++){
   const x=r()*g.w,y=bank(x,side,18+r()*(g.h*.33)),rx=15+r()**1.55*52,ry=rx*(.35+r()*.32);
   if(y<20||y>g.h-8)continue;
   wash(c,x,y,rx,ry,i%6?'#455e3d21':'#b6ad6c55');
   for(let j=0;j<34;j++){
    const a=r()*tau,d=r()**.76,dx=cos(a)*rx*d,dy=sin(a)*ry*d,w=1+r()*2.2;
    if(!kit.clear(x+dx-w,y+dy-2,w*2,4,.5))continue;
    stroke(c,[[x+dx-w,y+dy+.6],[x+dx,y+dy-.5],[x+dx+w*.75,y+dy-.9]],
      j%5?'#657a4b38':'#e2d59f55',.48+r()*.3);
   }
  }
 }
 for(const p of fields){
  const {x,cy,rx,ry,tilt}=p;
  c.save();c.translate(x,cy);c.rotate(tilt);
  wash(c,0,1,rx*1.16,ry*1.25,'#776b4b78');
  c.beginPath();c.ellipse(0,0,rx*.965,ry*.90,0,0,tau);c.clip();
  c.fillStyle='#8d8c55';c.fillRect(-rx,-ry,2*rx,2*ry);
  for(let y=-ry;y<ry;y+=4.4){
   stroke(c,[[-rx,y-2.8],[-rx*.33,y-.7],[rx*.35,y+1.7],[rx,y+4.1]],'#67734b',2.1);
   stroke(c,[[-rx,y-3.8],[-rx*.31,y-1.5],[rx*.36,y+.8],[rx,y+3.4]],'#a3a275',.6);
  }
  c.restore();
 }
 for(const p of groves){
  wash(c,p.x+2,p.y+4,p.w*.97,max(6,p.h*.52),'#31483b62');
  for(let j=0;j<5;j++){
   const x=p.x+(r()-.5)*p.w*1.45,y=p.y+(r()-.5)*p.w*.45,rx=1.5+r()*3.5,ry=1.1+r()*2.5;
   if(!kit.clear(x-rx,y-ry,rx*2,ry*2,1))continue;
   oval(c,x+.55,y+.8,rx,ry,'#48543c52');
   oval(c,x,y,rx*.88,ry*.85,j%3?'#7a8253':'#8e905b');
  }
  kit.art(c,p.type,p.x,p.y,p.w,{shadow:true,flip:sin(p.x+p.y)<0});
 }
 c.restore();
}
function renderFallback(c,p){
 // Safe small local workshop if raster decoding failed. Geometry/approach
 // still comes from the same protected dry-land parcel.
 const {x,y,w,h}=p,facade=y-h*.3,top=y-h*.88,d=w*.12,l=x-w*.42,r=x+w*.4;
 fill(c,[[l-3,y+1],[r+d,y+1],[r+d,facade],[l,facade]],'#c1aa82');
 fill(c,[[l,facade],[r,facade],[r,y-2],[l,y-2]],p.artType==='salt-yard'?'#9c7c5b':'#b69167');
 fill(c,[[r,facade],[r+d,facade-h*.2],[r+d,y-5],[r,y-2]],'#776249');
 fill(c,[[l-4,facade],[r+5,facade],[r-w*.05,top],[l+w*.12,top]],'#46565d');
 fill(c,[[l-4,facade],[r+5,facade],[r+3,facade+2],[l-1,facade+1]],'#334544');
 stroke(c,[[l+w*.12,top],[r-w*.05,top]],'#879297',1.2);
 for(let a=l+6;a<r-4;a+=3.3){stroke(c,[[a,facade-1],[a+w*.1,top]],'#69777b',.48)}
 c.fillStyle='#423d31'; c.fillRect(x-w*.11,facade+1,w*.17,max(3,y-facade-4));
 for(let a=l+3;a<r-7;a+=11){c.fillStyle='#d3b787';c.fillRect(a,facade+4,2,4);}
}
function town(f,groups){
 for(const p of groups){
   wash(f.c,p.x+1.8,p.y+1,p.w*.60,max(3,p.h*.22),'#34463772');
   if(p.annex===true)renderFallback(f.c,p);
   else if(p.image)f.c.drawImage(p.image,p.l,p.t,p.w,p.h);
   else if(p.type)f.kit.art(f.c,p.type,p.x,p.y,p.w,{shadow:true});
   else renderFallback(f.c,p);
 }
}
function surface(f){
 const {c,g,bank}=f,r=f.kit.rng(g.seed^0xa6951831);
 c.save();c.clip(f.water);
 const depth=c.createLinearGradient(0,0,g.w*.83,g.h);
 depth.addColorStop(0,'#245657');depth.addColorStop(.52,'#27696c');depth.addColorStop(1,'#224f51');
 c.fillStyle=depth;c.fillRect(-2,-2,g.w+3,g.h+4);
 for(const [i,side] of [-1,1].entries()){
  const margin=f.strip(side);
  for(let k=17;k>0;k--)stroke(c,margin,k>8?'#43908a0d':'#9cb5980e',k*2.65);
 }
 c.save();c.globalAlpha=.26;c.globalCompositeOperation='soft-light';c.fillStyle=f.kit.tile(c,'GROUND_07',185);c.fillRect(-2,-2,g.w+4,g.h+4);c.restore();
 for(let i=0;i<g.w*.7;i++){
  const x=r()*g.w,n=bank(x,-1),s=bank(x,1),y=n+(s-n)*r(),len=1+r()**2*15;
  stroke(c,[[x-len*.5,y+.8],[x,y],[x+len*.63,y-.4]],i%7===1?'#dbe5c537':'#799d8f31',.3+r()*.48);
 }
 c.restore();
}
function coast(f,groups,crossings){
 const {c,g,bank}=f, rr=f.kit.rng(g.seed^0x5cb536d9);
 const cap=(l,r,side,off=0)=>{const q=[];for(let x=l;x<r;x+=3)q.push([x,bank(x,side,off)]);q.push([r,bank(r,side,off)]);return q;};
 const built=[];
 for(const p of groups){
  if(!p.center||p.type||abs(p.y-bank(p.x,p.side))>102)continue;
  const l=clamp(p.x-p.w*.44,0,g.w),r=clamp(p.x+p.w*.52,0,g.w),side=p.side;
  if(crossings.some(({e})=>e.points.some(([x,y])=>x>l-6&&x<r+6&&abs(y-bank(x,side))<12)))continue;
  if(built.some(q=>q.side===side&&q.l<r+8&&q.r>l-8))continue;
  built.push({l,r,side});
  const front=cap(l,r,side,-3),back=cap(l,r,side,5);
  fill(c,[...front,...back.reverse()],'#a99478');
  stroke(c,front,'#e0cba4',1.2);
  for(let x=l+3;x<r;x+=6+rr()*2)stroke(c,[[x,bank(x,side,-4)],[x+.7,bank(x,side,3)]],'#675d4c',.6);
 }
 for(const side of [-1,1]){
   for(let x=2;x<g.w-4;x+=6+rr()*12){
    if(built.some(p=>p.side===side&&x>p.l&&x<p.r))continue;
    const wet=bank(x,side,rr()*3-3),sx=2.7+rr()*7.8,sy=1.7+rr()*3.1;
    const t=atan2(bank(x+4,side)-bank(x-4,side),8);
    c.save();c.translate(x,wet);c.rotate(t);
    const rock=[[-sx*.95,sy*.24],[-sx*.63,-sy*.62],[sx*.12,-sy],[sx*.82,-sy*.44],[sx,sy*.29],[sx*.35,sy],[-sx*.55,sy*.87]];
    c.save();c.translate(.8,1.2);fill(c,rock,'#314e476c');c.restore();
    fill(c,rock,rr()>.42?'#8d8778':'#797869');
    stroke(c,rock.slice(1,4),'#c6b99d',.7);
    if(rr()>.26)stroke(c,[[-sx*.5,sy*1.56],[-sx*.12,sy*1.88],[sx*.45,sy*1.67]],'#d2e1c475',.6);
    c.restore();
   }
 }
 return built.length;
}
function smooth(v,w){const d=hypot(v[0]-w[0],v[1]-w[1]);return d>0?[(w[0]-v[0])/d,(w[1]-v[1])/d]:[0,1]}
function wetSection(f,e){
 const points=e.points,inside=p=>p[1]>f.bank(p[0],-1)&&p[1]<f.bank(p[0],1);
 const l=points.findIndex(inside),r=points.findLastIndex(inside);
 return l>=1&&r<points.length-1&&r>l+1?[l,r]:null;
}
function bisectShore(f,a,b){
 const inside=p=>p[1]>f.bank(p[0],-1)&&p[1]<f.bank(p[0],1);
 const mode=inside(a); let A=a,B=b;
 for(let i=0;i<12;i++){const mid=[(A[0]+B[0])/2,(A[1]+B[1])/2];if(inside(mid)===mode)A=mid;else B=mid;}
 return [(A[0]+B[0])/2,(A[1]+B[1])/2];
}
function ferryPier(f,p,axis){
 const c=f.c; const [x,y]=p,[u,v]=axis;
 c.save();c.translate(x,y);c.rotate(Math.atan2(v,u));
 fill(c,[[-4,-4.9],[12,-5.1],[15,-3.1],[15,4.1],[-4,4.8]],'#6f5947');
 fill(c,[[-4,-4.2],[12,-4.4],[14,-2.9],[14,3.7],[-4,4.2]],'#b08b64');
 for(let i=-3;i<14;i+=2.8)stroke(c,[[i,-4.2],[i,3.8]],'#795e47',.65);
 stroke(c,[[-4,-4.65],[12,-4.72]],'#dbc099',.85);
 for(const a of [2,12]) for(const b of [-4.15,4.15]){
   oval(c,a+.8,b,.86,1.4,'#544d40');oval(c,a,b,.72,.81,'#d7b88a');
 }
 c.restore();
}
// No decorative dashed faux route: two landings are physical; SVG uses the
// measured original ferry centreline when it becomes selectable.
function crossing(f,e,support){
 const s=wetSection(f,e);if(!s)return support.crossing(f,e);
 const p=e.points,[l,r]=s;
 if(e.kind==='ferry'){
  const A=bisectShore(f,p[l-1],p[l]),B=bisectShore(f,p[r],p[r+1]);
  ferryPier(f,A,smooth(p[l-1],p[min(r,l+3)]));
  ferryPier(f,B,smooth(p[r+1],p[max(l,r-3)]));
  return {edgeId:e.id,kind:'ferry',contacts:[A,B]};
 }
 const a=bisectShore(f,p[l-1],p[l]),b=bisectShore(f,p[r],p[r+1]);
 const aa=p[max(0,l-2)],bb=p[min(p.length-1,r+2)];
 support.bridge(f.c,f,support.track(p.slice(max(0,l-2),min(p.length,r+3))),e.kind);
 return {edgeId:e.id,kind:e.kind,contacts:[a,b]};
}
function localSkiff(f,crossings,groups){
 const {g,bank}=f;
 if(g.variant==='fork'&&g.seed%3===0)return null;
 const r=f.kit.rng(g.seed^0x942ef2a2);
 const order=[];
 for(let x=24;x<g.w-24;x+=8){
  const y=(bank(x,-1)+bank(x,1))*.5;
  if(bank(x,1)-bank(x,-1)<37)continue;
  const p={...bb(x,y+3,17+r()*6,15),y:y+3};
  if(!fits(f,p,9,false))continue;
  if([p.l,p.x,p.r].some(u=>p.t<=bank(u,-1)+3||p.y>=bank(u,1)-3))continue;
  if(crossings.some(({e})=>e.points.some(([u,v])=>abs(x-u)<26&&abs(y-v)<13)))continue;
  if(f.islet&&hypot(x-f.islet.x,y-f.islet.y)<50)continue;
  const distance=groups.reduce((d,q)=>min(d,abs(x-q.x)),192);
  order.push({...p,depth:y,rank:r()*20-abs(distance-40)*.32});
 }
 return order.sort((a,b)=>b.rank-a.rank)[0]??null;
}
function craft(c,f,p,t){
 if(!p)return;
 const y=p.depth+.36*sin(t*1.4),x=p.x,w=p.w;
 c.save();c.translate(x,y);c.rotate(-.13);
 const q=[[-w*.51,1],[-w*.36,-1],[w*.43,-1],[w*.54,1],[w*.28,4.1],[-w*.35,4.1]];
 wash(c,1,4,w*.67,3,'#173b3eaa');fill(c,q,'#695242');
 fill(c,[[-w*.49,.5],[-w*.29,-1.3],[w*.49,.18],[w*.26,2.55],[-w*.31,2.3]],'#b69b75');
 fill(c,[[-w*.20,-.6],[-w*.02,-4.3],[w*.23,-4.0],[w*.29,-.5]],'#747978');
 stroke(c,[[w*.06,-3.7],[w*.06,-9.3]],'#c2a882',.53);
 stroke(c,[[w*.06,-9.3],[w*.35,-1.5]],'#b5ad8c',.36);
 c.restore();
}
// Shared renderer calls this only for WATERFRONT when geo.scaleEdition is true.
export function paintWorkingHarbor(f,support){
 const {g,c,kit}=f,{contacts,crossings}=pathStations(g);
 support.reserveVariant(f);
 const first=selectFootprint(f,contacts,crossings,(g.seed>>>5)%2);
 if(first)f.plots.push(first);
 const second=g.nodes.length>=13?selectFootprint(f,contacts,crossings,first?.artType==='fish-house'?1:0,first):null;
 if(second)f.plots.push(second);
 const groups=[first,second].filter(Boolean).map(p=>({...p,center:true}));
 for(const p of groups)p.annex=placeAnnex(f,p);
 const annexes=groups.map(p=>p.annex).filter(Boolean);
 const extras=placeSecondary(f,contacts,groups),landscape=placeUpland(f,contacts,groups);
 support.upland(f);
 surface(f);
 if(f.islet) support.paintIslet(f);
 if(f.fork) support.paintFork(f);
 const quays=coast(f,groups,crossings);
 grovesAndGardens(f,landscape);
 for(const p of groups)forecourt(f,p);
 for(const p of [...groups,...extras])makeApron(f,p);
 support.waterfrontStreets(f);
 town(f,[...groups,...annexes,...extras].sort((a,b)=>a.y-b.y));
 const waterworks=crossings.map(({e})=>crossing(f,e,support)).filter(Boolean);
 const skiff=localSkiff(f,crossings,groups);
 kit.waterfrontComposition={
  revision,variant:g.variant,procedural:true,
  sites:groups.map(p=>({kind:p.artType,x:p.x,y:p.y,w:p.w,h:p.h,edgeId:p.connector.edgeId,anchor:[p.connector.x,p.connector.y],side:p.side,raster:!!p.image})),
  secondary:extras.length,annexes:annexes.length,groves:landscape.groves.length,fields:landscape.fields.length,quays,
  waterworks,skiff:skiff?[skiff.x,skiff.depth,skiff.w]:null
 };
 return (fx,t)=>{craft(fx,f,skiff,t)};
}
