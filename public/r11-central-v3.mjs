// Central procedural segment parcels preserve the original scenario/route graph.
// Walkway and lane geometry are input; only bounded street-facing parcels are proposed.
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const hypot=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function lanes(e){
 const pts=e.points, lengths=[0];
 for(let i=1;i<pts.length;i++)lengths.push(lengths.at(-1)+hypot(pts[i],pts[i-1]));
 return {...e,lengths,length:lengths.at(-1)};
}
function sample(a,u){
 const pts=a.points,L=a.lengths;
 if(u<=0)return pts[0];if(u>=a.length)return pts.at(-1);
 let l=1,r=L.length-1;
 while(l<r){const m=(l+r)>>1;if(L[m]<u)l=m+1;else r=m;}
 const t=(u-L[l-1])/(L[l]-L[l-1]||1);
 return [lerp(pts[l-1][0],pts[l][0],t),lerp(pts[l-1][1],pts[l][1],t)];
}
function spatial(g,roads,scene){
 const cellSize=24,cells=new Map(),key=(x,y)=>Math.floor(x/cellSize)+Math.floor(y/cellSize)*8192;
 const add=(x,y,r)=>{const id=key(x,y);if(!cells.has(id))cells.set(id,[]);cells.get(id).push([x,y,r]);};
 for(const road of roads)for(const [x,y] of road.points)add(x,y,Math.max(4,road.width*.5+3));
 for(const edge of g.edges.filter(e=>e.kind==='secret'))for(const [x,y] of edge.points)add(x,y,5);
 const sizes=Math.max(1,.86/g.s);
 const rects=[];
 for(const n of g.nodes){
  add(n.x,n.y,14*sizes);
  if(g.features?.includes(n.id))add(n.x+10*sizes,n.y+12*sizes,10*sizes);
  const d=n.name.length*7.4*sizes+3;
  rects.push([n.lx-d,n.ly-11*sizes,n.lx+d,n.ly+11*sizes]);
  if(n.id===g.goal)rects.push([n.x-8*sizes,n.y-32*sizes,n.x+18*sizes,n.y+5]);
 }
 for(const m of scene.major){
  rects.push([m.x-m.w*.59-4,m.y-m.h-4,m.x+m.w*.6+4,m.y+13]);
  if(scene.square)rects.push([m.x-m.w*.61,m.y+8,m.x+m.w*.65,m.y+m.w*.24]);
 }
 return {
  hit(x,y){
   if(rects.some(q=>x>=q[0]&&x<=q[2]&&y>=q[1]&&y<=q[3]))return true;
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)for(const q of cells.get(key(x+i*cellSize,y+j*cellSize))??[]){
    if(Math.hypot(x-q[0],y-q[1])<=q[2]+1.9)return true;
   }return false;
  }
 };
}
function occupied(a,b,pad=2.4){
 const axes=[[a.tx,a.ty],[a.nx,a.ny],[b.tx,b.ty],[b.nx,b.ny]];
 const mid0=a.at(0,(a.front+a.back)*.5),mid1=b.at(0,(b.front+b.back)*.5);
 return axes.every(([x,y])=>{
  const d=Math.abs((mid0[0]-mid1[0])*x+(mid0[1]-mid1[1])*y);
  const rad=q=>Math.abs(q.tx*x+q.ty*y)*(q.len*.5+pad)+Math.abs(q.nx*x+q.ny*y)*((q.back-q.front)*.5+pad);
  return d<=rad(a)+rad(b);
 });
}
function rng(seed){let v=seed|0;return ()=>{v^=v<<13;v^=v>>>17;v^=v<<5;return (v>>>0)/4294967296;};}
export function planCentral(g,kit,scene,water){
 const roads=scene.roads.filter(e=>e.points.length>2).map(lanes), safe=spatial(g,roads,scene), r=rng(g.seed^0x0e2efa4);
 const view=Math.min(g.w,g.h),z=clamp(view/390,.87,1.12), raw=[];
 const maxBlocks=clamp(Math.round(7+g.nodes.length*.31+(g.w>640?1:0)),8,15);

 for(let id=0;id<roads.length;id++){
  const edge=roads[id];if(edge.length<28*z)continue;
  const max=Math.min(edge.length-22*z,80*z);
  for(const each of [...new Set([Math.min(63*z,max),Math.min(47*z,max),Math.min(33*z,max),Math.min(24*z,max),Math.min(17.6*z,max)])]){
   if(each<17*z)continue;
   for(let center=each*.5+9*z;center<=edge.length-each*.5-7*z;center+=8.5*z){
    const a=sample(edge,center-each*.5),b=sample(edge,center+each*.5),m=sample(edge,center), L=hypot(a,b);
    if(L<.77*each)continue;
    const tx=(b[0]-a[0])/L,ty=(b[1]-a[1])/L,mx=(a[0]+b[0])*.5,my=(a[1]+b[1])*.5;
    const bend=Math.hypot(mx-m[0],my-m[1]);
    if(bend>(L<36?2.8:4.1)*z)continue;
    for(const side of [-1,1]){
     const nx=-ty*side,ny=tx*side, at=(u,v)=>[mx+u*tx+v*nx,my+u*ty+v*ny];
     const bankSide=Math.sign(m[1]-kit.shore(m[0]))||1;
     if([a,m,b].some(([x,y])=>(y-water.bank(x,bankSide))*bankSide<16*z))continue;
     const front=Math.max(9.7,edge.width*.5+4.9)+bend;
     const depth=(L>48?31:L>30?23:17.4)*z,back=front+depth;
     let pass=true;
     // Sample the entire building projection and footprint, not only corners.
     for(let u=-L*.5;u<=L*.5+2.6&&pass;u+=3.6){
      for(let v=front;v<=back+.8;v+=3.3){
       const [x,y]=at(Math.min(L*.5,u),Math.min(back,v));
       if(x<3||y<13||x>g.w-3||y>g.h-4||safe.hit(x,y)||(y-water.bank(x,bankSide))*bankSide<7*z){pass=false;break;}
      }
     }
     if(!pass)continue;
     const bankDist=Math.abs(my-kit.shore(mx)),civic=scene.major[0];
     const civicDist=civic?Math.hypot(mx-civic.x,my-civic.y):130;
     const priority=L*.45+(edge.traffic?18:0)+(bankDist<175?6:0)+Math.max(0,110-civicDist)*.033+r()*8-bend*.8;
     const region=(mx>g.w*.5?1:0)+(bankSide>0?2:0)+(bankDist>g.h*.171?4:0);
     raw.push({tx,ty,nx,ny,at,side,front,back,len:L,edge,bankSide,id,center,region,mx,my,priority,salt:(r()*0xffffffff)>>>0});
    }
   }
  }
 }
 raw.sort((a,b)=>b.priority-a.priority);
 const out=[],usedEdges=new Map(),usedRegions=new Map(),limit=Math.ceil(maxBlocks*.65);
 // Begin in distinct parts of both banks. Qualifying compact plots around
 // upper loops are not displaced by a long, repeated quay at the river.
 const eligible=p=>{
  const key=p.id+':'+p.side, unit=p.edge.traffic?2:1;
  return (usedEdges.get(key)??0)<unit&&out.filter(q=>q.bankSide===p.bankSide).length<limit&&!out.some(q=>occupied(q,p));
 };
 const record=p=>{
  out.push(p);const key=p.id+':'+p.side;
  usedEdges.set(key,(usedEdges.get(key)??0)+1);
  usedRegions.set(p.region,(usedRegions.get(p.region)??0)+1);
 };
 for(let n=0;n<maxBlocks;n++){
  let best,score=-Infinity;
  for(const p of raw){
   const region=usedRegions.get(p.region)??0;
   // Seed underrepresented portions, then form staggered courtyards with
   // nearby other street facades instead of placing a line of unrelated lots.
   const close=out.some(q=>q.bankSide===p.bankSide&&Math.hypot(q.mx-p.mx,q.my-p.my)<66);
   const v=p.priority+(region===0?11:region===1?3:-2)+(close?3:0);
   if(v<=score||!eligible(p))continue;
   best=p;score=v;
  }
  if(!best)break;record(best);
 }
 // Paved rear courts and short attached wings turn useful street rows
 // into building blocks. Other courts remain small where space is tight.
 for(const q of out){
  const trial=q.back+(q.len>55?20:15)*z, short=q.len*.43;
  if(q.len<36)continue;
  let pass=true;
  for(let u=-short;u<=short+2&&pass;u+=3.6)for(let v=q.back;v<=trial+1;v+=3.4){
   const at=q.at(Math.min(u,short),Math.min(v,trial)),[x,y]=at;
   if(x<5||x>g.w-5||y<15||y>g.h-7||safe.hit(x,y)||(y-water.bank(x,q.bankSide))*q.bankSide<8*z){pass=false;break;}
   if(out.some(t=>{
    if(t===q)return false;
    const [tx,ty]=t.at(0,0),dx=x-tx,dy=y-ty;
    const along=dx*t.tx+dy*t.ty,depth=dx*t.nx+dy*t.ny;
    return Math.abs(along)<t.len/2+3&&depth>t.front-3&&depth<(t.court??t.back)+3;
   })){pass=false;break;}
  }
  if(pass){q.court=trial;q.wing=(q.salt%3===1?-1:1);}
 }
 const metrics={
  rowBlocks:out.length,adjacentStreetUnits:out.reduce((n,p)=>n+Math.max(2,Math.round(p.len/(13*z))),0),courtyards:out.filter(p=>p.court).length,
  banks:new Set(out.map(p=>p.bankSide)).size,
  networkEdges:new Set(out.filter(p=>p.edge.traffic).map(p=>p.id)).size,
  streets:out.filter(p=>!p.edge.traffic).length,
  candidateSpans:raw.length
 };
 return {blocks:out,z,metrics,roads};
}
const palette={
 plaza:{front:['#c6ac8d','#b49479','#c9b092','#bda080'],roof:['#856953','#785d54','#666765','#94765e'],court:'#b49c7d'},
 garden:{front:['#c6b397','#b5a58b','#c7af91','#bda083'],roof:['#727674','#8e7058','#716660','#887969'],court:'#aaa084'},
 promenade:{front:['#bb9c80','#c5b196','#c4a78c','#ac937e'],roof:['#777170','#926e5e','#796859','#626868'],court:'#b4a190'},
};
const P=(c,q,fill,stroke,width=1)=>{
 c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
 if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
};
function L(c,q,stroke,width){c.beginPath();q.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
export function paintCentralParcels(c,g,kit,plan){
 const s=palette[g.variant]??palette.plaza,z=plan.z;
 for(const q of plan.blocks){
  const [x,y]=q.at(0,0),r=rng(q.salt),len=q.len,f=q.front,b=q.back;
  const count=Math.max(2,Math.round(len/(12.9*z))),pl=len/count;
  const margin=Math.min(1.6,pl*.085);
  c.save();c.transform(q.tx,q.ty,q.nx,q.ny,x,y);
  const h=b-f,back=b-.75,front=f+1.6;
  // Common platform and gutter: meets the exact original lane shoulder,
  // but does not replace or duplicate that lane's artwork.
  const pavement=q.edge.width*.49-.7;
  const landing=[[-len*.53,pavement],[-len*.47,pavement-.3],[len*.47,pavement-.3],[len*.53,pavement],
    [len*.51,back+1],[-len*.52,back+1]];
  P(c,landing,'#b49d81');
  c.save();c.globalAlpha=.28;P(c,landing,kit.tile(c,'ROAD_06',114*z));c.restore();
  c.fillStyle='#d2bea1';c.fillRect(-len*.51,f-3.8,len*1.02,4.3);
  L(c,[[-len*.53,pavement+.4],[len*.53,pavement+.4]],'#8a755d82',.75);
  for(let u=-len*.49+3;u<len*.49;u+=5.7)L(c,[[u,pavement+.8],[u,f-.6]],'#8c77595c',.43);
  if(q.court){
    const a=len*.425,k=q.court-1;
    const courtyard=[[-a,back-2],[a,back-2],[a,k-1],[a*.75,k],[-a*.75,k],[-a,k-1]];
    P(c,courtyard,s.court,'#8d806b8a',.76);
    c.save();c.globalAlpha=.38;P(c,courtyard,kit.tile(c,'GROUND_04',78*z));c.restore();
    // Spare enclosed planted court, one back wing at most. The farther side
    // remains a private yard, not another recognisable navigation path.
    const dir=q.wing,x0=dir*a*.91,x1=dir*a*.52;
    const wing=[[x0,back-2],[x1,back-2],[x1,k-2],[x0,k-2]];
    P(c,wing,'#ad8d70','#51443e',.8);
    P(c,[[x0-dir,back-1.2],[x1+dir*.6,back+.5],[x1+dir*.6,k-2],[x0-dir,k-2]],s.roof[q.salt%4]);
    L(c,[[lerp(x0,x1,.54),back-.2],[lerp(x0,x1,.54),k-2.2]],'#493b37',.65);
    L(c,[[dir*a*.44,k-1.3],[-dir*a*.83,k-1.3]],'#76695685',1.05);
    if(a>22&&q.salt%2){
      const side0=-dir*a*.88,side1=-dir*a*.57;
      P(c,[[side0,back-1],[side1,back-1],[side1,k-3],[side0,k-3]], '#b19173','#5e514a',.7);
      P(c,[[side0+dir*.75,back],[side1-dir*.9,back],[side1-dir*.9,k-4],[side0+dir*.75,k-4]], s.roof[(q.salt+1)%4]);
      L(c,[[lerp(side0,side1,.5),back],[lerp(side0,side1,.5),k-4]],'#523f38',.61);
    }
    if(a>19){c.fillStyle='#78805b';c.fillRect(-a*.51,k-6.8,a*.43,3.9);}
  }
  // The attached bays share party walls and footing; only parapets and
  // roofing pitch vary in adjoining blocks.
  for(let i=0;i<count;i++){
   const l=-len*.5+pl*i,u=l+pl;
   const roof=s.roof[Math.floor(r()*s.roof.length)];
   const wall=s.front[Math.floor(r()*s.front.length)];
   const eave=front+(6.3+(i%3)*.85)*z,ridge=front+h*(.69+(r()-.5)*.16);
   const roofBack=back-(.6+(i%2)*2.75+r()*1.3)*z;
   P(c,[[l,front-1],[u,front-1],[u,roofBack],[l,roofBack]],'#53463d');
   P(c,[[l+.3,front-1],[u-.25,front-1],[u-.25,eave],[l+.35,eave]],wall);
   for(let v=front+.53;v<eave-2;v+=1.75)L(c,[[l+.46,v],[u-.41,v]],'#71605250',.42);
   L(c,[[l+.45,front-.8],[u-.38,front-.8]],'#e2c7a4',.56);
   L(c,[[l+.64,front+2.5],[u-.64,front+2.5]],'#80685277',.54);
   L(c,[[l+.5,eave-.56],[u-.45,eave-.56]],'#e2c7a7',.85);
   const v=(l+u)*.5,door=Math.min(pl*.19,2.05*z),w=Math.min(pl*.138,1.65*z);
   c.fillStyle='#584b42';c.fillRect(v-door*.5,front-.12,door,3.04*z);
   for(const p of [l+pl*.18,l+pl*.73]){
    c.fillRect(p,front+.55,w,1.85*z);
    c.fillStyle='#655b54';c.fillRect(p,eave-3.2,w,1.88*z);
    c.fillStyle='#dac29f';c.fillRect(p-.16,eave-1.25,w+.30,.42*z);
    c.fillStyle='#584b42';
   }
   L(c,[[v-door*.66,front-.35],[v+door*.66,front-.35]],'#755f4b',.66*z);
   if(i%3===1&&pl>10){
    P(c,[[v-2.9,front-.6],[v+3.1,front-.6],[v+2.55,front-2.1],[v-2.55,front-2.1]],r()>.5?'#9a6754':'#72695c');
   }
   P(c,[[l+margin,eave],[u-margin,eave],[u-.9,ridge],[l+.85,ridge]],roof,'#554b46',.53);
   P(c,[[l+.85,ridge],[u-.9,ridge],[u-margin,roofBack],[l+margin,roofBack]],roof,'#554b46',.42);
   P(c,[[l+.98,ridge+.1],[u-1,ridge+.1],[u-margin-.15,roofBack-.12],[l+margin+.15,roofBack-.12]],'#392f2d38');
   L(c,[[l+.84,ridge],[u-.88,ridge]],'#332d2c9b',.64);
   L(c,[[l+margin,eave+.46],[u-margin,eave+.46]],'#ccb19182',.42);
   for(let q0=eave+1.5;q0<ridge-.55;q0+=1.85){
    L(c,[[l+margin+.55,q0],[u-margin-.45,q0]],r()>.43?'#c4aa8a62':'#3b332f62',.43);
    for(let k=l+margin+2+(Math.floor(q0*10)%2)*1.1;k<u-margin-1;k+=2.5)
     L(c,[[k,q0],[k,q0+.73]],'#5141395e',.36);
   }
   for(let q0=ridge+1.3;q0<roofBack-.65;q0+=1.7)
    L(c,[[l+margin+.4,q0],[u-margin-.5,q0]],'#c3a48755',.37);
   if(pl>9&&(i%2||r()>.48)){
    const sx=l+pl*.31, sy=ridge-.9;
    c.fillStyle='#483a38ab';c.fillRect(sx+.8,sy-.2,2.12*z,2.53*z);
    c.fillStyle='#aa8970';c.fillRect(sx,sy,1.58*z,2.17*z);
    c.fillStyle='#d8ba9b';c.fillRect(sx-.2,sy,2.03*z,.5*z);
   }
  }
  P(c,[[-len*.5,back-1],[len*.5,back-1],[len*.5,back+1.1],[-len*.5,back+1.1]],'#81705455');
  c.restore();
 }
}

// District-scale mortar fields physically connect nearby rows and civic
// aprons. Underpaint only: exact lane surface and every label sit above.
export function paintCentralGround(c,g,kit,water,plan){
 const s=palette[g.variant]??palette.plaza,z=plan.z;
 const tile=kit.tile(c,'ROAD_06',153*z), turf=kit.tile(c,'GROUND_02',190*z);
 const banks=[-1,1];
 for(const side of banks){
  const rows=plan.blocks.filter(q=>q.bankSide===side);
  if(!rows.length)continue;
  const W=new Path2D(), material=new Path2D();
  const yr=side<0?-160:g.h+160,xs=Array.from({length:Math.ceil(g.w/9)+4},(_,i)=>i*9-11);
  W.moveTo(xs[0],yr);for(const x of xs)W.lineTo(x,water.bank(x,side)+side*3.4);
  W.lineTo(xs.at(-1),yr);W.closePath();
  function local(points){
   const area=points.reduce((k,p,i)=>{const q=points[(i+1)%points.length];return k+p[0]*q[1]-q[0]*p[1]},0);
   if(area<0)points=points.slice().reverse();
   const M=(p,q)=>[(p[0]+q[0])*.5,(p[1]+q[1])*.5];
   material.moveTo(...M(points.at(-1),points[0]));
   for(let i=0;i<points.length;i++)material.quadraticCurveTo(...points[i],...M(points[i],points[(i+1)%points.length]));
   material.closePath();
  }
  for(const q of rows){
   const h=(q.court??q.back)+17*z,l=q.len*.68;
   const patch=[[-l,-4*z],[-l+8,-16*z],[l-10,-13*z],[l+4,0],
    [l+2,h-8],[l-12,h+4],[-l+3,h+3],[-l-8,h-6]].map(([u,v])=>q.at(u,v));
   local(patch);
  }
  // These are visual paving zones around physically close houses, not
  // shortcuts. Keep lanes rendered only by the canonical path pass.
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
   const a=rows[i],b=rows[j],p=a.at(0,a.front),q=b.at(0,b.front);
   const d=hypot(p,q);
   if(d>105*z||d<19*z)continue;
   const nx=(q[1]-p[1])/d*15*z,ny=(p[0]-q[0])/d*15*z;
   local([[p[0]+nx,p[1]+ny],[q[0]+nx,q[1]+ny],[q[0]-nx,q[1]-ny],[p[0]-nx,p[1]-ny]]);
  }
  c.save();c.clip(W);c.save();c.globalAlpha=.54;c.fillStyle=s.court;c.fill(material);c.restore();
  c.save();c.clip(material);c.globalAlpha=.32;c.fillStyle=tile;c.fillRect(0,0,g.w,g.h);
  c.globalAlpha=.08;c.fillStyle=turf;c.fillRect(0,0,g.w,g.h);c.restore();
  c.strokeStyle='#927f6440';c.lineWidth=.75;c.stroke(material);c.restore();
 }
}

// Plot contiguous dry blocks by flood-filling actual route loops, not by
// stamping independent texture rectangles under every building. City
// ground extends from those loop faces to the river quay and nearby rows.
export function paintCentralFabric(c,g,kit,water,plan){
 const unit=5,w=Math.ceil(g.w/unit)+1,h=Math.ceil(g.h/unit)+1,N=w*h;
 const street=new Uint8Array(N),zone=new Uint8Array(N),level=new Int32Array(N);
 const to=(i,j)=>j*w+i;
 const bounds=(i,j)=>i>=0&&j>=0&&i<w&&j<h;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=i*unit,y=j*unit;
  if((y-water.bank(x,-1))>3&&(y-water.bank(x,1))< -3)street[to(i,j)]=2;
 }
 const q0=[];
 for(const lane of plan.roads)for(const p of lane.points){
  const i=Math.round(p[0]/unit),j=Math.round(p[1]/unit);if(!bounds(i,j))continue;
  q0.push(to(i,j));
  for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){
   const a=i+di,b=j+dj;
   if(bounds(a,b)&&street[to(a,b)]!==2)street[to(a,b)]=1;
  }
 }
 // Bounded Manhattan distance on the ground, no allocations per point.
 const dist=new Uint16Array(N);dist.fill(1200);
 for(const q of q0)dist[q]=0;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const q=to(i,j);if(i)dist[q]=Math.min(dist[q],1+dist[q-1]);if(j)dist[q]=Math.min(dist[q],1+dist[q-w]);
 }
 for(let j=h-1;j>=0;j--)for(let i=w-1;i>=0;i--){
  const q=to(i,j);if(i+1<w)dist[q]=Math.min(dist[q],1+dist[q+1]);if(j+1<h)dist[q]=Math.min(dist[q],1+dist[q+w]);
 }
 const parts=[];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const q=to(i,j);if(street[q]||level[q])continue;
  const label=parts.length+1,stack=[q];level[q]=label;let outside=false,min=10000,midX=0,midY=0;
  for(let p=0;p<stack.length;p++){
   const point=stack[p], x=point%w,y=point/w|0;
   if(x===0||y===0||x===w-1||y===h-1)outside=true;
   midX+=x*unit;midY+=y*unit;min=Math.min(min,dist[point]);
   for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const a=x+di,b=y+dj;if(!bounds(a,b))continue;
    const s=to(a,b);if(street[s]||level[s])continue;level[s]=label;stack.push(s);
   }
  }
  parts.push({label,stack,outside,min,x:midX/stack.length,y:midY/stack.length});
 }
 const parkNode=g.nodes.find(n=>n.name==='공원');
 const eligible=parts.filter(f=>!f.outside&&f.stack.length>90);
 eligible.sort((a,b)=>{
  const score=q=>(parkNode?Math.hypot(q.x-parkNode.x,q.y-parkNode.y):Math.hypot(q.x-g.w/2,q.y-g.h*.6))-.035*q.stack.length;
  return score(a)-score(b);
 });
 // Exactly one in-town quiet garden parcel; the rest are city land.
 const preserved=eligible[0]?.label;
 for(const p of parts)if(!p.outside){
  let code=p.label===preserved?3:p.stack.length>34?2:1;
  for(const q of p.stack)zone[q]=code;
 }
 const mask=document.createElement('canvas');mask.width=w;mask.height=h;
 const mc=mask.getContext('2d'),dst=mc.createImageData(w,h),data=dst.data,r=rng(g.seed^0xd683a9);
 const bases=[[156,153,130],[184,170,145],[180,166,141],[129,134,105]];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const q=to(i,j),x=i*unit,y=j*unit,fromWater=Math.abs(y-kit.shore(x));
  let code=zone[q],alpha=0;
  if(street[q]===2)continue;
  const nearest=dist[q]*unit;
  const front=plan.blocks.some(b=>{
   const P=b.at(0,b.front),dx=x-P[0],dy=y-P[1];
   return Math.abs(dx*b.tx+dy*b.ty)<b.len*.75+9&&Math.abs(dx*b.nx+dy*b.ny)<22+Math.min(18,(b.court??b.back)-b.front);
  });
  if(code===3)alpha=130;
  if(code===2)alpha=Math.max(192,244-nearest*.23);
  if(code===1)alpha=151;
  if(!code&&front){code=2;alpha=217;}
  if(!code&&fromWater<137&&nearest<100){code=1;alpha=Math.max(28,203-nearest*1.6);}
  if(!code&&nearest<43){code=1;alpha=Math.max(0,161-nearest*3.1);}
  if(!code||!alpha)continue;
  const ink=bases[code],d=(r()-.5)*7;
  for(let k=0;k<3;k++)data[4*q+k]=ink[k]+d;
  data[4*q+3]=alpha;
 }
 mc.putImageData(dst,0,0);
 const ground=document.createElement('canvas');ground.width=Math.ceil(Math.min(g.w,520));ground.height=Math.ceil(g.h*ground.width/g.w);
 const ctx=ground.getContext('2d');
 ctx.drawImage(mask,0,0,ground.width,ground.height);
 // Mortar strokes and mottling from kit materials, filtered by exact
 // connected-block footprint. No substitute route lines are drawn.
 ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=.33;
 ctx.fillStyle=kit.tile(ctx,'ROAD_06',126*ground.width/g.w);ctx.fillRect(0,0,ground.width,ground.height);
 ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
 c.drawImage(ground,0,0,g.w,g.h);
 plan.metrics.cityParcels=parts.length-parts.filter(p=>p.outside).length;
 plan.metrics.parkParcels=preserved?1:0;
}
