// The water level is the datum shared by the embankments, their pavements,
// and the two masonry bridges. All points here are in the street plan's units.
const {min,max,abs,sin,cos,floor,ceil,hypot,PI}=Math;
const bound=(x,a,b)=>max(a,min(x,b));
const mix=(a,b,t)=>a+(b-a)*t;
function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function shape(points,close=false){
  const p=new Path2D();
  p.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)p.lineTo(...points[i]);
  if(close)p.closePath();
  return p;
}
const face=(c,pts,color)=>{c.fillStyle=color;c.fill(shape(pts,true))};
function stroke(c,pts,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.stroke(shape(pts));
}
function wash(c,p,color){c.fillStyle=color;c.fill(p)}
function range(x0,x1,step,point){
  const n=max(1,ceil(abs(x1-x0)/step)),out=[];
  for(let i=0;i<=n;i++)out.push(point(mix(x0,x1,i/n)));
  return out;
}

// A monotone cubic keeps the drawn banks on the planned contour even when
// the district gains lateral space on a landscape screen.
function contour(pts){
  const n=pts.length-1,slopes=[];
  for(let i=0;i<n;i++){
    slopes.push((pts[i+1][1]-pts[i][1])/(pts[i+1][0]-pts[i][0]));
  }
  const m=[slopes[0]];
  for(let i=1;i<n;i++){
    const a=slopes[i-1],b=slopes[i];
    m.push(a*b<=0?0:2*a*b/(a+b));
  }
  m.push(slopes[n-1]);
  return x=>{
    let i=0,j=n;
    while(j-i>1){const k=(i+j)>>1;if(x<pts[k][0])j=k;else i=k}
    const dx=pts[j][0]-pts[i][0],t=bound((x-pts[i][0])/dx,0,1);
    return mix(pts[i][1],pts[j][1],t*t*(3-2*t))+t*(1-t)*dx*((1-t)*m[i]-t*m[j]);
  };
}
const cache=new WeakMap();
function section(g){
  let value=cache.get(g);
  if(!value){
    const north=contour(g.river.north),south=contour(g.river.south);
    const water=shape([...range(-6,g.w+6,2,x=>[x,north(x)]),
      ...range(g.w+6,-6,2,x=>[x,south(x)])],true);
    value={north,south,water};cache.set(g,value);
  }
  return value;
}
export function banks(g,x){
  const {north,south}=section(g);
  return [north(x),south(x)];
}

function pigment(seed){
  const r=random(seed),values=Float32Array.from({length:16384},()=>r()*2-1);
  return (x,y)=>{
    const j=floor(x),k=floor(y),a=x-j,b=y-k;
    const u=j&127,v=(j+1)&127,p=(k&127)<<7,q=((k+1)&127)<<7;
    const t=a*a*(3-2*a);
    return mix(mix(values[p+u],values[p+v],t),mix(values[q+u],values[q+v],t),b*b*(3-2*b));
  };
}
// Submerged sand, the deeper reach, reflections and the broken shadow of
// the upstream wall are composited as one continuous field of colour.
function watercolour(c,g,f){
  const top=floor(min(...g.river.north.map(p=>p[1])))-3;
  const bottom=ceil(max(...g.river.south.map(p=>p[1])))+3;
  const w=ceil(g.w)+2,h=bottom-top;
  const paper=c.canvas?.ownerDocument?.createElement('canvas')||
    (typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):null);
  if(!paper){wash(c,f.water,'#669e96');return}
  paper.width=w;paper.height=h;
  const q=paper.getContext('2d'),im=q.createImageData(w,h),px=im.data;
  const noise=pigment(g.seed^0x54494445);
  for(let x=0;x<w;x++){
    const n=f.north(x),s=f.south(x),span=s-n;
    const lo=max(0,floor(n-top)-3),hi=min(h,ceil(s-top)+3);
    const drift=sin(x*.027)*1.7+noise(x/57,5)*3;
    for(let y=lo;y<hi;y++){
      const i=4*(y*w+x),u=x,v=y+top;
      const flick=noise(u/13,v*.66)*.78+noise(u*.19,v*1.21)*.36;
      const depth=v-n+flick*1.3, t=depth/span;
      const bank=bound(1-(s-v-drift+flick*2)/31,0,1);
      const shade=bound(1-depth/(23+noise(u/36,v*.08)*6),0,1);
      const pool=noise(u/88,v/35)+.45*noise(u/42,v/17);
      const reflection=noise(u/13+flick*.78,drift+v/108);
      // The reflection of the sunlit wall breaks up horizontally as it falls
      // away from the contact shadow, retaining a little warmth from the stone.
      const refraction=noise(u/8,v*.73);
      const wall=bound(1-abs(depth+refraction*2.6-9.6)/4.1,0,1)
        *bound(.4+reflection*.64+flick*.52,0,1);
      const ripple=bound(1-abs(s-v-flick*1.8-3.4)/1.6,0,1)*bound(.5-refraction,0,1);
      const brush=4*noise(u/18,v/8)+2.3*noise(u/4,v/3);
      const light=flick*5.1+brush+pool*9+reflection*(5+shade*9);
      const shallows=bank*bank*31;
      const deep=sin(PI*bound(t,0,1));
      const r=103+light+shallows*1.4-22*deep-36*shade+wall*60+ripple*29;
      const gr=164+light*.8+shallows*.78-12*deep-47*shade+wall*37+ripple*22;
      const b=150+light*.72+shallows*.6-6*deep-35*shade+wall*17+ripple*14;
      px[i]=r;px[i+1]=gr;px[i+2]=b;px[i+3]=255;
    }
  }
  q.putImageData(im,0,0);
  c.drawImage(paper,0,top);
}
function reflection(c,g,f){
  const rough=pigment(g.seed+13);
  const wet=range(-4,g.w+3,2,x=>[x,f.north(x)+2+rough(x/19,3)*1.4]);
  stroke(c,wet,'#27494450',4.6);
  const r=random(g.seed^991);
  // Small groups of colour strokes follow long eddies, never an even dot screen.
  for(let i=0;i<g.w/41;i++){
    const u=r()*g.w,v=mix(f.north(u),f.south(u),.14+.76*r());
    const sun=r()>.32;
    for(let j=0;j<4+r()*6;j++){
      const a=u+(r()+r()-1)*36,b=v+(r()+r()-1)*14;
      const w=2+r()**2*17;
      const dy=rough(a*.029,b*.1)*1.6;
      face(c,[[a-w*.45,b],[a+w*.05,b+dy*.33-.42],[a+w*.61,b+dy],[a,b+dy*.41+.28]],
        sun?'#e2e8c553':'#37695931');
    }
  }
}
// High north wall. The stones are set out by distance on the bend and the
// lowest masonry is wet. The south lip conceals most of the nearer elevation.
function embankment(c,g,f,near){
  const level=near?f.south:f.north;
  const r=random(g.seed+(near?151:421)),d=near?1:-1;
  const verge=near?18:27,wall=near?1:12.9;
  const C=(x,t)=>[x,level(x)+t*d];
  const edge=t=>range(-7,g.w+7,2.8,x=>C(x,t));
  const ribbon=(a,b,color)=>face(c,[...edge(a),...edge(b).reverse()],color);
  ribbon(0,verge,near?'#c7b594':'#b4a182');
  ribbon(verge-2.6,verge,'#8f7c6369');
  stroke(c,edge(verge-.75),'#f0d5a882',1.2);
  // A broad continuous strip of paving with occasional offset replacement flags.
  for(let start=-9;start<g.w+4;){
    const next=start+12+r()*23;
    const a=wall+3.6,b=verge-2.5;
    const x=next-1+r()*2;
    face(c,[C(start,a),C(next,a),C(x,b),C(start,b)],r()>.42?'#eddbb438':'#75604618');
    if(r()<.57)stroke(c,[C(next,a),C(x,b)],'#816f582e',.65);
    start=next;
  }
  if(!near){
    ribbon(-.5,wall,'#716953');
    const rows=[[0,3.8,'#616356'],[4,8.1,'#85795f'],[8.4,wall,'#8f826c']];
    for(const [a,b,tone] of rows){
      ribbon(a,b,tone);
      for(let x=-9;x<g.w+12;){
        const u=x+6+r()*14;
        const top=b-.14+r()*.2;
        const mid=(x+u)/2;
        face(c,[C(x,a),C(mid,a),C(u,a),C(u-.1,top),C(mid,top),C(x+.3,top)],
          r()<.53?'#dfd3ae32':'#45373427');
        if(r()<.71)stroke(c,[C(x,a-.2),C(x+.6,b)],'#352f293c',.7);
        if(r()<.59)stroke(c,[C(x+.6,top),C(mid,top),C(u-.8,top)],'#f1d1a541',.63);
        x=u;
      }
    }
    ribbon(10.1,12.7,'#4d463a71');
    ribbon(-.14,1.6,'#36554891');
    stroke(c,edge(-.2),'#213c37a6',1.25);
  }
  // Sun on the coping and a cooler, recessed gutter toward the street.
  ribbon(wall-.9,wall+4,near?'#827967':'#756850');
  ribbon(wall+.15,wall+3.75,near?'#d9c49f':'#e0c69e');
  stroke(c,edge(wall+3.45),'#f8e6bcaa',.72);
  stroke(c,edge(wall+4.3),'#6c5f495b',.95);
  for(let x=-5;x<g.w+3;x+=8+r()*17){
    const slope=(level(x+1)-level(x-1))*.5;
    stroke(c,[C(x,wall-.55),C(x-slope*d*3.3,wall+3.6)],'#6954385b',.68);
  }
  if(near){
    stroke(c,edge(.6),'#3f534955',1.2);
    stroke(c,edge(6.1),'#eed3a643',1.2);
  }
}

// The stair is cut through the retaining wall. The cheeks, landing and the
// five treads all follow the local fall of the embankment.
function watersideSteps(c,f,x,width){
  const at=(u,v)=>[x+u*width,f.north(x+u*width)+v];
  const patch=(a,b,t,d,color)=>face(c,[at(a,t),at(b,t),at(b,d),at(a,d)],color);
  c.save();c.clip(f.water);
  face(c,[at(-.46,0),at(.63,0),at(.67,13),at(-.33,13)],'#24474157');
  face(c,[at(-.52,-1),at(.56,-1),at(.61,9),at(-.46,10)],'#213e3f58');
  c.restore();
  patch(-.51,.52,-17,5,'#756754');
  patch(-.5,.5,-16,1,'#bba387');
  patch(-.48,.48,3,7,'#6e6858');
  patch(-.48,.48,-.5,4,'#d2b995');
  stroke(c,[at(-.48,3.8),at(.48,3.8)],'#f2d29c',.72);
  for(let j=0;j<5;j++){
    const t=-16+j*3.2,span=.36+j*.012;
    patch(-span,span,t,t+3.3,'#8d7658');
    patch(-span,span,t,t+1.87,j%2?'#dec8a2':'#d7bc90');
    stroke(c,[at(-span,t+.61),at(span,t+.61)],'#eedaaf9c',.52);
  }
  for(const side of [-1,1]){
    const outer=.51*side,inner=.368*side;
    face(c,[at(outer,-17),at(inner,-17),at(.421*side,2),at(outer,5)],'#7f6954');
    face(c,[at(outer,-18),at(inner,-18),at(.423*side,.44),at(outer,1)],'#ceaf85');
    stroke(c,[at(inner,-17.8),at(.423*side,.44)],'#f4deb3',1.1);
    patch(.415*side,.533*side,-2.4,1.6,'#857457');
    patch(.413*side,.546*side,-4.9,-1.9,'#ead3a6');
  }
}
export function paintQuay(c,g,kit){
  const f=section(g);
  c.save();c.lineJoin='round';c.lineCap='round';
  c.save();c.clip(f.water);
  watercolour(c,g,f);reflection(c,g,f);
  c.restore();
  embankment(c,g,f,false);
  embankment(c,g,f,true);
  const mid=g.xy(184,0)[0];
  watersideSteps(c,f,mid,46+10*(g.k-1));
  c.restore();
}

// Work in coordinates along and across the exact straight line of the SVG.
// For an oblique landing each edge meets the wall at a different distance.
function crossing(b,f){
  const [ox,oy]=b.start,[ex,ey]=b.end;
  const length=hypot(ex-ox,ey-oy);
  const tx=(ex-ox)/length,ty=(ey-oy)/length;
  const nx=tx>0?-ty:ty,ny=abs(tx);
  const half=b.width*.5;
  const at=(s,u)=>[ox+s*tx+u*nx,oy+s*ty+u*ny];
  function cut(near,u,dy){
    const level=near?f.south:f.north;
    let a=-10,z=length+10;
    for(let j=0;j<18;j++){
      const m=(a+z)*.5;
      const [x,y]=at(m,u);
      if(y<level(x)+dy)a=m;else z=m;
    }
    return (a+z)*.5;
  }
  return {at,cut,half,road:b.roadWidth*.5,tx,ty,nx,ny,ox,oy,length};
}
function bridgeShadow(c,f,q){
  const {half,at,cut}=q;
  const noise=pigment(5321);
  c.save();c.clip(f.water);
  for(let j=0;j<8;j++){
    const dx=14-j*.72,dy=16-j*.85,pad=3.1-j*.36;
    c.save();c.translate(dx,dy);
    const h=half+pad;
    const edge=d=>range(cut(false,d*h,-27),cut(true,d*h,8),1.2,t=>{
      const [x,y]=at(t,d*h);
      return [x+noise(x/12,y*.25)*.94+noise(x/19,y/13)*2.4,y];
    });
    face(c,[...edge(1),...edge(-1).reverse()],j<3?'#21494410':'#1f3f3c1c');
    c.restore();
  }
  c.restore();
}
function arcPoints(x,rise,r,a=0,b=PI,steps=28){
  return range(a,b,PI/steps,t=>[x+r*cos(t),-rise*sin(t)]);
}
function opening(c,x,r,height,index){
  const arc=arcPoints(x,height,r);
  face(c,arc,'#364b49');
  const high=arcPoints(x+1.6,height*.7,r*.88);
  face(c,high,'#273c3c');
  // Reflected light touches the springing of the arch.
  face(c,[[x-r,0],[x-r*.44,-height*.18],[x+r*.78,-.48],[x+r*.97,.2]],'#638373');
  stroke(c,arcPoints(x,height+.95,r+1.1),'#5b4e42',2.7);
  stroke(c,arcPoints(x,height+1.26,r+1.3),'#bea07c',1.62);
  const count=9;
  for(let j=1;j<count;j++){
    const t=PI*j/count;
    stroke(c,[[x+r*cos(t),-height*sin(t)],[x+(r+2.6)*cos(t),-(height+2.5)*sin(t)]],'#6b5946',.58);
  }
  face(c,[[x-1.75,-height-2.9],[x+1.75,-height-2.9],[x+1.18,-height+.32],[x-1.18,-height+.32]],
    index%2?'#d2b585':'#cfae82');
}
function masonry(c,f,q){
  const {half,tx,ty,nx,ny,ox,oy,cut}=q;
  // Shortening the apparent rise on the straighter span keeps its road clear.
  const depth=10.8+ny*4.2;
  const a=cut(false,half,-11),b=cut(true,half,-6);
  const length=b-a;
  if(length<20)return;
  const count=length>159?3:2,pitch=length/count;
  c.save();
  // The foreground coping hides the foot of the bridge and its reflection.
  const sx=q.at(q.length,0)[0];
  const lo=min(ox,sx)-52,hi=max(ox,sx)+52;
  c.clip(shape([[lo,oy-20],[hi,oy-20],...range(hi,lo,2,x=>[x,f.south(x)+.32])],true));
  c.transform(tx,ty,nx,ny,ox,oy);
  c.translate(a,half-2);
  c.transform(1,0,.47,1,0,0);
  c.translate(0,depth);
  // Darker broken water against the spandrel and cutwaters.
  const r=random(9821);
  const ripples=pigment(781);
  for(const d of [4.6,3.5,2.5,1.8,1.25,.81]){
    const wash=range(0,length,1.2,x=>[x,d*(1+.32*ripples(x*.27,d*.27)-sin(x/8)*.19)]);
    face(c,[[0,-3],[length,-3],...wash.reverse()],d>=3?'#25484218':'#25484229');
  }
  face(c,[[0,-depth],[length,-depth],[length,0],[0,0]],nx>0?'#89745e':'#96836b');
  for(let row=0;row<3;row++){
    const y=-depth+row*depth/3,dy=depth/3;
    for(let x=0;x<length;){
      const z=min(length,x+6+r()*10);
      face(c,[[x,y],[z-.15,y],[z-.45,y+dy-.22],[x,y+dy-.22]],r()>.46?'#e6cfac42':'#56423343');
      x=z;
    }
  }
  stroke(c,[[0,-.7],[length,-.7]],'#47574580',1.4);
  for(let j=0;j<count;j++){
    const x=(j+.5)*pitch, r=pitch*.389;
    opening(c,x,r,depth*.62,j);
  }
  // The pier cutwaters and their offset footing reach the water surface.
  for(let j=1;j<count;j++){
    const x=j*pitch;
    face(c,[[x-5,0],[x+5,0],[x+4.4,2.1],[x-.4,5],[x-5,1.6]],'#34534f7c');
    face(c,[[x-3.75,-depth*.83],[x+3.7,-depth*.83],[x+4.4,.6],[x-.5,3.2],[x-4.4,.7]],'#6c604c');
    face(c,[[x-3.75,-depth*.83],[x-.2,-depth*.56],[x-.5,2.8],[x-4.4,.7]],'#a18b69');
    face(c,[[x-4.25,-depth*.84],[x+4.3,-depth*.84],[x-.2,-depth*.54]],'#d1b793');
    stroke(c,[[x-4.3,.9],[x-.5,3.4],[x+4.3,.8]],'#c4cbafaa',.7);
  }
  c.restore();
}
// Paved approaches open into the riverside walks. Each return follows the
// contour of its own bank, including the two oblique corners at the far wall.
function approach(c,q,near){
  const {half,at,cut,road}=q;
  const p=(u,dy)=>at(cut(near,u,near?dy:-11-dy),u);
  const flare=side=>[
    p(side*half,.2),p(side*(half+5),6.3),p(side*(half+4.6),8.4),
    p(side*(road+3.2),10.1),p(side*(road+.9),12.7),p(side*(road-.2),near?17.6:15.6)
  ];
  const left=flare(-1),right=flare(1);
  face(c,[...left,...right.slice().reverse()],'#c2ad8e');
  for(const curve of [left,right]){
    stroke(c,curve.slice(2,-1),'#95785872',1.3);
  }
  if(near){
    // The low return projects into the last course of the parapet. Its top
    // fits the quay's cap, with most of the footing hidden by the pavement.
    const a=half-.8,b=half+7.9;
    face(c,[p(a,-4.2),p(b,-.4),p(b,1.2),p(a,3.25)],'#78664f');
    face(c,[p(a,-4.2),p(b,-.4),p(b,1.1),p(a,.5)],'#9e8360');
    face(c,[p(a,.45),p(b,1.12),p(b-.3,4.8),p(a,5)],'#d3b58c');
    stroke(c,[p(a,4.68),p(b-.3,4.52)],'#f3d4a2',.92);
    stroke(c,[p(b,1.12),p(b-.3,4.8)],'#866b4d99',.66);
  }
}
function post(c,q,t,u,width,height){
  const corner=(scale,dy)=>{
    const h=width*scale*.5;
    return [[-h,-h],[h,-h],[h,h],[-h,h]].map(([v,w])=>{
      const [x,y]=q.at(t+v,u+w);
      return [x,y-dy];
    });
  };
  c.save();c.translate(2.2,2.65);face(c,corner(1.12,0),'#5b473a62');c.restore();
  face(c,corner(1.04,0),'#766049');
  face(c,corner(1.04,1.3),'#bca27e');
  const base=corner(.82,1.4),top=corner(.82,height-1);
  for(const [a,b] of [[1,2],[2,3]]){
    const light=base[a][0]+base[b][0]<q.at(t,u)[0]*2;
    face(c,[base[a],base[b],top[b],top[a]],light?'#af9271':'#866a4f');
  }
  face(c,corner(1.1,height-1.3),'#8a6c4e');
  const cap=corner(1.1,height);
  face(c,cap,'#ddc39d');
  stroke(c,[cap[3],cap[0],cap[1]],'#fae3b9',.85);
}
function parapet(c,q,side){
  const {half,cut,at}=q;
  const u=side*(half-1.4);
  const first=cut(false,u,-12),last=cut(true,u,1.8);
  const corners=(a,b,w)=>[at(a,u-w),at(b,u-w),at(b,u+w),at(a,u+w)];
  const body=corners(first,last,1.56);
  c.save();c.translate(2.3,2.65);
  face(c,body,'#5143315d');c.restore();
  const cap=corners(first,last,1.84);
  face(c,body,'#755f48');
  c.save();
  c.translate(0,-1.75);
  face(c,cap,'#927358');
  c.translate(0,-1.35);
  face(c,cap,side>0?'#dabe94':'#d3b893');
  stroke(c,[cap[0],cap[1]],'#f4deba',.92);
  stroke(c,[cap[2],cap[3]],'#876d5087',.78);
  const r=random(543+side);
  for(let t=first+7+r()*6;t<last-2;t+=8+r()*9){
    stroke(c,[at(t,u-1.64),at(t+.05,u+1.78)],'#75573583',.69);
    stroke(c,[at(t+.56,u-1.64),at(t+.66,u+.88)],'#ffeac0aa',.53);
  }
  c.restore();
  // Small piers stand over the supporting masonry rather than forming
  // a fence of identically spaced blocks along the crossing.
  const len=cut(true,half,-6)-cut(false,half,-11);
  const n=len>159?3:2;
  for(let j=1;j<n;j++){
    const t=mix(first,last,j/n)-2.6;
    post(c,q,t,u,4.65,4.77);
  }
  for(const near of [false,true]){
    const t=near?last:first,wing=side*(half+3.1);
    const d=cut(near,wing,near?6.9:-17.9);
    const wall=[at(t,u-1.58),at(d,wing-1.96),at(d,wing+1.96),at(t,u+1.58)];
    c.save();c.translate(1.9,2.24);face(c,wall,'#553b2b4f');c.restore();
    face(c,wall,'#795e45');
    c.save();c.translate(0,-1.3);face(c,wall,'#9d7c5a');
    c.translate(0,-1.4);face(c,wall,'#d8b88f');
    stroke(c,[wall[0],wall[1]],'#f9e2b6',1.08);
    c.restore();
    post(c,q,d,wing,4.5,3.9);
    post(c,q,t,u,6,6.7);
  }
}
function stoneBridge(c,g,f,b){
  const q=crossing(b,f),{half,road,at,cut}=q;
  bridgeShadow(c,f,q);
  masonry(c,f,q);
  const corners=[[false,-half],[false,half],[true,half],[true,-half]];
  const deck=corners.map(([near,u])=>at(cut(near,u,near?2:-12),u));
  face(c,deck,'#c2ad8e');
  c.save();c.clip(shape(deck,true));
  const r=random(g.seed+17*b.a);
  const a=cut(false,0,-15),z=cut(true,0,4);
  for(let i=0;i<62;i++){
    const s=mix(a,z,r()),u=(r()-.5)*road*2;
    face(c,[at(s,u),at(s+r()*3,u-.36),at(s+4,u+.58),at(s+1.2,u+1.16)],
      r()<.46?'#f9e1b72e':'#65513d15');
  }
  for(const side of [-1,1]){
    const inset=side*(half-3);
    stroke(c,[at(a,inset),at(z,inset)],side===-1?'#6c665639':'#ffdd9e64',1.42);
  }
  c.restore();
  approach(c,q,false);approach(c,q,true);
  parapet(c,q,-1);parapet(c,q,1);
}
export function paintBridges(c,g,kit){
  const f=section(g);
  c.save();c.lineJoin='round';c.lineCap='butt';
  for(const bridge of g.bridges)stoneBridge(c,g,f,bridge);
  c.restore();
}
