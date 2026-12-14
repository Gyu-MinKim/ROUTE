// Mountain R11: deterministic geology, integrated route grades and locally raised detail.
let mat=null,matPending;
export function prepare(){
 if(mat||typeof Image!=='function')return Promise.resolve(mat);
 return matPending??=(async()=>{
   try{
    const image=new Image();image.src=new URL('./assets/r11-mountain-material.webp',import.meta.url);await image.decode();
    const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d',{willReadFrequently:true});
    q.drawImage(image,0,0,256,256);const {data}=q.getImageData(0,0,256,256);mat=new Float32Array(256*256);
    for(let i=0;i<mat.length;i++)mat[i]=.25*data[4*i]+.58*data[4*i+1]+.17*data[4*i+2];
    const total=mat.reduce((a,b)=>a+b,0)/mat.length;for(let i=0;i<mat.length;i++)mat[i]-=total;
   }catch{}
   return mat;
 })();
}
function material(x,y){
 if(!mat)return 0;
 const k=Math.floor(x),j=Math.floor(y),a=x-k,b=y-j;
 const fold=j=>{const v=(j%510+510)%510;return v>255?510-v:v;};
 const l=fold(k),r=fold(k+1),t=fold(j)*256,g=fold(j+1)*256;
 return (mat[t+l]*(1-a)+mat[t+r]*a)*(1-b)+(mat[g+l]*(1-a)+mat[g+r]*a)*b;
}
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
function rng(seed){let a=(seed|0)||1;return ()=>{a^=a<<13;a^=a>>>17;a^=a<<5;return (a>>>0)/4294967296}}
function gridNoise(w,h,step,r){
 const cols=Math.ceil(w/step)+2,a=Float32Array.from({length:cols*(Math.ceil(h/step)+2)},()=>2*r()-1);
 return (x,y)=>{const q=x/step,p=y/step,i=q|0,j=p|0,k=j*cols+i,jx=smooth(q-i),jy=smooth(p-j);
   return mix(mix(a[k],a[k+1],jx),mix(a[k+cols],a[k+cols+1],jx),jy)};
}
function geom(g,scale,w,h){
 const n=w*h,dist=new Float32Array(n),pub=new Float32Array(n);dist.fill(8192);pub.fill(8192);
 function seed(x,y,publicEdge){const i=clamp(Math.round(x*scale),0,w-1),j=clamp(Math.round(y*scale),0,h-1),k=j*w+i;dist[k]=0;if(publicEdge)pub[k]=0}
 for(const e of g.edges){
  const p=e.points;for(let i=0;i<p.length;i++){
   seed(...p[i],e.kind!=='secret');
   if(i===0)continue;
   const [ax,ay]=p[i-1],[bx,by]=p[i],nn=Math.ceil(Math.hypot(bx-ax,by-ay)*scale);
   for(let j=1;j<nn;j++)seed(mix(ax,bx,j/nn),mix(ay,by,j/nn),e.kind!=='secret');
  }
 }
 for(const a of g.nodes)for(let x=-4;x<=4;x+=2)for(let y=-4;y<=4;y+=2)if(x*x+y*y<=16)seed(a.x+x,a.y+y,true);
 const relax=(k,t,step)=>{if(dist[k]>dist[t]+step)dist[k]=dist[t]+step;if(pub[k]>pub[t]+step)pub[k]=pub[t]+step};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=y*w+x;if(x>0)relax(k,k-1,1);if(y>0){relax(k,k-w,1);if(x>0)relax(k,k-w-1,1.4142);if(x<w-1)relax(k,k-w+1,1.4142)}}
 for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const k=y*w+x;if(x<w-1)relax(k,k+1,1);if(y<h-1){relax(k,k+w,1);if(x>0)relax(k,k+w-1,1.4142);if(x<w-1)relax(k,k+w+1,1.4142)}}
 return {dist,pub};
}
function pool(g,dist,scale,w,h,coarse,r){
 if(g.variant==='crest')return null;
 const min=g.variant==='saddle'?16:29,center=g.variant==='saddle'?.53:.44;
 let result=null,score=-Infinity;
 for(let y=Math.max(43,Math.round(.14*h));y<h-41;y+=9)for(let x=42;x<w-41;x+=9){
  const d=dist[y*w+x],s=d-19*Math.abs(y/h-center)-22*Math.abs(x/w-.53)+coarse(x,y)*8;
  if(d>=min&&s>score){score=s;result=[x,y,d]}
 }
 if(!result)return null;
 const [x,y,d]=result,rad=Math.min(d*.80,64*scale,x*.69,(w-x)*.69,y*.69,(h-y)*.69)*mix(.84,1,r());
 return {x,y,rx:rad,ry:rad*mix(.73,1.15,r()),angle:r()*6.28};
}
const P={
 foothills:{moss:[113,119,96],bare:[135,130,119],shadow:[65,81,68],water:[94,112,109],ridge:.86,side:.58},
 crest:{moss:[111,113,95],bare:[143,136,122],shadow:[68,79,69],water:[89,108,110],ridge:1.08,side:.84},
 saddle:{moss:[106,116,98],bare:[130,131,117],shadow:[65,82,73],water:[88,109,111],ridge:.72,side:.32},
};
const shelfColor=(j,apron,slit,rock)=>apron*(j===2?-5:8)-slit*(15+rock*8);
function bankAt(spine,x){
 if(!spine?.length)return Infinity;
 if(x<=spine[0][0])return spine[0][1];if(x>=spine.at(-1)[0])return spine.at(-1)[1];
 let l=0,h=spine.length-1;while(l+1<h){const m=(l+h)>>1;if(spine[m][0]<x)l=m;else h=m;}
 const a=spine[l],b=spine[h];return mix(a[1],b[1],(x-a[0])/(b[0]-a[0]||1));
}
function terrain(ctx,g,r){
 const scale=Math.min(.87,475/g.w,770/g.h),w=Math.ceil(g.w*scale),h=Math.ceil(g.h*scale),n=w*h;
 const {dist,pub}=geom(g,scale,w,h);
 const coarse=gridNoise(w,h,Math.max(17,100*scale),r),middle=gridNoise(w,h,Math.max(7,35*scale),r),fine=gridNoise(w,h,Math.max(2.2,8*scale),r);
 const source=document.createElement('canvas');source.width=w;source.height=h;
 const c=source.getContext('2d'),bmp=c.createImageData(w,h),pix=bmp.data,f=new Float32Array(n),base=new Float32Array(n),macro=new Float32Array(n),water=new Float32Array(n),moss=new Float32Array(n);
 const p=P[g.variant]||P.foothills,a=(r()-.5)*1.6,phase=r()*6.28;
 const strata=new Float32Array(n),rockiness=new Float32Array(n);
 const side=x=>w*(.46+.18*Math.sin((x/h)*5.7+phase));
 const family=g.variant??'foothills',hand=r()<.5?-1:1;
 // A silhouette first: distinct large formations rather than all-over noise.
 // Crest has a single high longitudinal spur; saddle is a hollow flanked by
 // two broken shelves. Foothills stack three shorter transverse shoulders.
 const layout=family==='crest'?[[.81,.28,.27,.27,1.0,.61],[.08,.72,.32,.24,.62,-.33]]:
  family==='saddle'?[[.05,.28,.31,.40,.75,-.52],[.91,.61,.23,.28,.78,.29]]:
  [[.23,.23,.44,.15,.53,.38],[.76,.52,.34,.17,.59,-.30],[.25,.84,.36,.13,.45,.26]];
 const formations=layout.map(([x,y,rx,ry,h,a],i)=>{
   if(hand<0)x=1-x;
   return {x:x+(r()-.5)*.075,y:y+(r()-.5)*.12,rx,ry,h,a:a*hand+(r()-.5)*.26,phase:r()*6.28,early:i===0};
 });
 const apron=new Float32Array(n),face=new Float32Array(n);

 const lake=pool(g,dist,scale,w,h,coarse,r),cc=lake?Math.cos(lake.angle):1,ss=lake?Math.sin(lake.angle):0;
 const stream=family==='saddle'||family==='foothills'&&r()>.32;
 const waterway=stream?Array.from({length:w},(_,x)=>bankAt(g.spine,x/scale)*scale):null;
 const waterHalf=stream?((family==='saddle'?8.5:6.8)*scale):0;

 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=y*w+x,u=x/w,v=y/h,l=coarse(x,y),m=middle(x,y),f0=fine(x,y),d=Math.abs(x-side(y))/w;
   const warp=(u*.96+v*a*.79)+l*.16+m*.045;
   const ribs=Math.sin(warp*21+phase)+.39*Math.sin(warp*62+1.5*m+phase*.5);
   const shelter=smooth((d-.02)/.41);
   const speck= smooth((l*.59+m*.35+.30*f0+.24)/.47);
   const band=Math.sin(100*warp+.48*f0+.1)+.31*Math.sin(197*warp+f0);
   const seam=Math.pow(clamp((ribs+.38)/1.51),2.5)*( .28+.72*speck );
   let crest=0,abl=0,shelf=0;
   for(const f of formations){
    const yy=(v-f.y),xx=(u-f.x)+yy*f.a,lx=xx/f.rx,ly=yy/f.ry;
    const ir=Math.sqrt(lx*lx+ly*ly),q=ir+ .11*l+.07*m;
    const silhouette=1-smooth((q-.09)/.95);
    const lip=smooth((.18-Math.abs(q-.54))/.18);
    const heightSteps=(Math.sin(q*33+m*.92+f.phase)+.37*Math.sin(q*69+f0*.69));
    const stratum=smooth((heightSteps+.43)/1.45)*lip;
    crest+=f.h*(silhouette*74+lip*15+stratum*6);
    abl=Math.max(abl,lip*f.h+.19*silhouette);
    shelf=Math.max(shelf,stratum*f.h);
   }
   apron[k]=abl;face[k]=shelf;
   macro[k]=17*l+crest*.88+p.ridge*19*shelter;
   base[k]=17*l+7*m+3.1*f0+crest+p.ridge*(19*shelter+6*ribs*shelter+seam*7+band*seam*2);
   strata[k]=band;rockiness[k]=clamp(seam*.58+shelter*.14+speck*.24+abl*.66+shelf*.47);
   f[k]=.52*l+.36*m+.28*f0;
   moss[k]=clamp(.86-d*p.side-.27*seam-m*.23+l*.24);
   if(lake){
    const dx=x-lake.x,dy=y-lake.y,ux=(cc*dx+ss*dy)/lake.rx,uy=(cc*dy-ss*dx)/lake.ry;
    const q=Math.hypot(ux,uy)+.16*l+.09*m+.05*f0;
    water[k]=Math.max(0,(1.19-q)*smooth((dist[k]-9*scale)/(9*scale)));
   }
   if(stream){
     const bank=waterway[x],dy=Math.abs(y-bank+m*waterHalf*.24);
     const reach=waterHalf*(.93+.33*l+.20*m+.12*Math.sin(x*.043+phase));
     const cut=smooth((reach*2.3-dy)/(reach*2.3));base[k]-=16*cut;macro[k]-=16*cut;
     if(dy<reach*1.36)water[k]=Math.max(water[k],(1-dy/(reach*1.36))*.84);
   }
 }
 function z(k){const d=dist[k]/scale;return mix(macro[k],base[k],.23+.77*smooth((d-4)/17))}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=y*w+x,ux=Math.max(0,k-1),uy=Math.max(0,k-w),z0=z(k),dx=z0-z(ux),dy=z0-z(uy);
   const relief=clamp((-dx*.65-dy*.79)*22,-55,48),grit=(r()-.5)*20+f[k]*13;
   const pat=material(x*.94+y*.31+phase*27,y*.91-x*.21+phase*45);
   const wet=water[k],rock=smooth((.50-moss[k])*.8+rockiness[k]*1.29),wood=smooth((moss[k]-.55)*2.9)*.73;
   const salt=pub[k]/scale,stone=smooth((7-salt)/3.4),verge=smooth((13-salt)/8)*.36;
   for(let j=0;j<3;j++){
    let v=mix(mix(p.moss[j],p.bare[j],rock),p.shadow[j],wood*(1-rock*.5))+relief+grit+strata[k]*rock*7+pat*(.12+.22*rock)+shelfColor(j,apron[k],face[k],rock);
    if(wet>.14)v=mix(v,p.water[j]-21*smooth((wet-.20)/.7)+f[k]*11+Math.sin(y*.35+f[k]*6)*smooth(wet-.22)*4,smooth((wet-.135)/.085));
    else if(wet>.03)v=mix(v,p.bare[j]-15,.31*smooth(wet/.15));
    // Stone from the same shale, blended grade/shoulder; secret links never marked.
    v=mix(v,p.bare[j]-7+relief*.28+grit*.51,verge);
    v=mix(v,p.bare[j]+4+relief*.17+grit*.54,stone);
    pix[k*4+j]=v;
   }
   pix[k*4+3]=255;
 }
 c.putImageData(bmp,0,0); ctx.drawImage(source,0,0,g.w,g.h);
 return {dist,pub,water,moss,rockiness,scale,w,h,lake,stream,waterHalf};
}
function polygon(c,p,color){c.beginPath();for(const [x,y] of p)c.lineTo(x,y);c.closePath();c.fillStyle=color;c.fill();}
function ellipse(c,x,y,rx,ry,ink){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=ink;c.fill();}
function pine(c,x,y,s,r){
 const shade=r();
 ellipse(c,x+s*.27,y+.4,s*.52,s*.16,'#202d2780');
 c.fillStyle='#736a53';c.fillRect(x-s*.06,y-s*.5,s*.12,s*.55);
 const lean=(r()-.5)*s*.32;
 for(let i=0;i<4;i++){
  const width=s*(.32+i*.065),top=y-s*(1-i*.16),a=width*mix(.83,1.17,r()),b=width*mix(.84,1.18,r()),low=y-s*(.48-i*.115);
  polygon(c,[[x+lean,top],[x-a,low],[x-lean*.8,low-s*.07],[x+b,low+s*.025]],shade>.54?['#4f6355','#435848','#394f42','#33473d'][i]:['#536256','#48594d','#435145','#384a41'][i]);
 }
}
function hut(c,x,y,w,angle,damp){
 const h=w*.59; c.save();c.translate(x,y);c.rotate(angle);
 ellipse(c,w*.04,h*.12,w*.68,h*.35,'#39403883');
 polygon(c,[[-w*.5,-h*.29],[w*.5,-h*.29],[w*.5,h*.16],[-w*.5,h*.16]],damp?'#8b8777':'#988c78');
 polygon(c,[[-w*.58,-h*.27],[-w*.5,-h*.52],[w*.5,-h*.52],[w*.58,-h*.26],[w*.49,-h*.14],[-w*.49,-h*.14]],'#686e63');
 polygon(c,[[-w*.58,-h*.27],[-w*.5,-h*.52],[w*.5,-h*.52],[w*.54,-h*.29]],'#82857a');
 c.strokeStyle='#4c554a8f'; c.lineWidth=.52;
 for(let k=-3;k<4;k++){c.beginPath();c.moveTo(k*w/8,-h*.48);c.lineTo(k*w/8+.7,-h*.25);c.stroke()}
 c.fillStyle='#504c3e'; c.fillRect(-w*.18,-h*.12,w*.19,h*.27);
 c.fillStyle='#d6c5a2';c.fillRect(w*.22,-h*.08,w*.09,h*.09);c.restore();
}
function dress(c,g,t,r,kit){
 const {w,h,scale,dist,water,moss,rockiness}=t, idx=(x,y)=>clamp(Math.floor(y*scale),0,h-1)*w+clamp(Math.floor(x*scale),0,w-1),used=[];
 const clear=(x,y,dx,dy,pad=3)=>dist[idx(x,y)]/scale>Math.hypot(dx,dy)+pad&&water[idx(x,y)]<.045&&
   x>dx+3&&y>dy+6&&x<g.w-dx-3&&y<g.h-dy-3&&(!kit?.clear||kit.clear(x-dx,y-dy,dx*2,dy*2,0))&&
   used.every(o=>Math.abs(o[0]-x)>o[2]+dx||Math.abs(o[1]-y)>o[3]+dy);
 const park=(x,y,a,b)=>used.push([x,y,a,b]),pockets=[];
 const target=Math.max(3,Math.min(12,Math.round(g.w*g.h/87000)+(g.variant==='foothills'?1:0)));
 for(let k=0;k<target*85&&pockets.length<target;k++){
   const x=(.08+r()*.84)*g.w,y=(.10+r()*.80)*g.h,z=idx(x,y);
   if(dist[z]/scale<23||water[z]>.05||moss[z]<.46||pockets.some(o=>Math.hypot(o[0]-x,o[1]-y)<48))continue;
   pockets.push([x,y]);
 }
 let count=0;
 const ribs=[];
 for(let k=0;k<230&&ribs.length<10;k++){
   const x=r()*g.w,y=r()*g.h,z=idx(x,y);
   if(rockiness[z]<.55||dist[z]/scale<19||water[z]>.07||ribs.some(o=>Math.hypot(o[0]-x,o[1]-y)<40))continue;
   ribs.push([x,y]);
 }
 for(const [x,y] of ribs){
  const swing=(r()-.5)*1.45,slope=Math.tan(swing),n=5+(r()*12|0);
  for(let j=0;j<n;j++){
   const dx=(r()-.5)*45,x0=x+dx,y0=y+dx*slope+(r()-.5)*17,s0=mix(1.6,6.3,r()),ratio=mix(.34,.73,r());
   if(!clear(x0,y0,s0,s0*.72,2))continue;
   const q=[[x0-s0,y0+s0*.23],[x0-s0*.46,y0-s0*ratio],[x0+s0*.19,y0-s0*.45],[x0+s0*.69,y0-s0*.11],[x0+s0,y0+s0*.28],[x0-s0*.35,y0+s0*.54]];
   polygon(c,q,['#817f71','#929080','#747b6d','#a09a86'][r()*4|0]);
   polygon(c,[q[0],q[1],q[2],[x0-s0*.18,y0+s0*.18]],'#b1aa946b');
   polygon(c,[q[0],q[5],q[4],q[3],[x0-s0*.18,y0+s0*.18]],'#424d416e');
  }
 }
 for(const [x,y] of pockets){
   const base=mix(12,26,r()),countHere=4+Math.floor(r()*8);
   for(let k=0;k<countHere;k++){
     const a=r()*6.283,s=Math.sqrt(r())*base*1.8,x0=x+Math.cos(a)*s,y0=y+Math.sin(a)*s,v=mix(5.0,12.2,r());
     if(!clear(x0,y0-v*.22,v*.49,v*.65,1))continue;
     pine(c,x0,y0,v,r);park(x0,y0-v*.22,v*.33,v*.43);count++;
   }
 }
 let structures=0;
 const ordered=[...g.nodes].sort((a,b)=>a.x-b.x||a.y-b.y);
 const budget=g.nodes.length>=18?3:2;
 for(let j=0;j<ordered.length*2&&structures<budget;j++){
  const n=ordered[(Math.floor(r()*ordered.length)+j)%ordered.length],a=r()*6.283,d=mix(22,42,r()),x=n.x+Math.cos(a)*d,y=n.y+Math.sin(a)*d,w0=mix(11,17,r());
  if(!clear(x,y,w0*.70,w0*.60,4))continue;
  hut(c,x,y,w0,(r()-.5)*1.15,g.variant==='saddle');park(x,y,w0*.68,w0*.54);structures++;
  if(structures>=budget||r()>.52)continue;
  const ax=x+Math.cos(a+1.6)*(w0+5),ay=y+Math.sin(a+1.6)*(w0+5);
  if(clear(ax,ay,w0*.52,w0*.43,4)){hut(c,ax,ay,w0*.70,(r()-.5)*.7,true);park(ax,ay,w0*.60,w0*.50);structures++;}
 }
 return {groves:pockets.length,trees:count,huts:structures,talus:ribs.length,lake:!!t.lake,stream:t.stream,variant:g.variant};
}
// Clip the real sampled centerline against the actual wet terrain, rather
// than putting a straight tangent deck across a curved or grazing road.
function wetTracks(e,t){
 const active=([x,y])=>{
  const xx=Math.round(x*t.scale),yy=Math.round(y*t.scale);
  return xx>=0&&xx<t.w&&yy>=0&&yy<t.h&&t.water[yy*t.w+xx]>.055;
 };
 const tracks=[];let sections=[],wetStart=-1,wetEnd=-1,total=0;
 const add=(x,y)=>{const prev=sections.at(-1);if(prev)total+=Math.hypot(x-prev[0],y-prev[1]);sections.push([x,y,total]);if(active([x,y])){if(wetStart<0)wetStart=total;wetEnd=total;} };
 const nextDry=()=>{if(wetStart>=0&&total-wetEnd>=6){tracks.push([wetStart,wetEnd]);wetStart=wetEnd=-1;}};
 const [x,y]=e.points[0];add(x,y);
 for(let j=1;j<e.points.length;j++){
  const [ax,ay]=e.points[j-1],[bx,by]=e.points[j],n=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/.85));
  for(let i=1;i<=n;i++){add(mix(ax,bx,i/n),mix(ay,by,i/n));nextDry();}
 }
 if(wetStart>=0)tracks.push([wetStart,wetEnd]);
 return tracks.filter(([a,b])=>b-a>.75).map(([a,b])=>sections.filter(([, ,d])=>d>=a-4&&d<=b+4));
}
function crossings(c,g,t){
 if(!t.stream&&!t.lake)return 0;
 let count=0;
 c.save();c.lineCap='round';c.lineJoin='round';
 for(const e of g.edges){
  if(e.kind==='secret')continue;
  for(const track of wetTracks(e,t)){
   if(track.length<2)continue;
   c.beginPath();c.moveTo(...track[0].slice(0,2));
   for(const [x,y] of track.slice(1))c.lineTo(x,y);
   const stroke=(color,w)=>{c.strokeStyle=color;c.lineWidth=w;c.stroke();};
   stroke('#363c34bb',9.3);stroke('#d2c6a9',7.9);stroke(e.kind==='tunnel'?'#999689':'#a3957f',6.3);
   let mark=track[0][2];
   c.strokeStyle='#6f6e6188';c.lineWidth=.6;
   for(let i=1;i<track.length-1;i++){
    const [x,y,d]=track[i];if(d-mark<3.4)continue;mark=d;
    const [a,b]=track[i-1],[q,r]=track[i+1],l=Math.hypot(q-a,r-b)||1,dx=(r-b)*2.85/l,dy=(q-a)*2.85/l;
    c.beginPath();c.moveTo(x+dx,y-dy);c.lineTo(x-dx,y+dy);c.stroke();
   }
   count++;
  }
 }
 c.restore();return count;
}
export function paint(c,g,kit,legacy){
 const r=rng(g.seed^0x128cafc1),t=terrain(c,g,r);
 for(const e of g.edges){
  if(e.kind==='secret')continue;
  const p=new Path2D(e.d); c.lineCap='round';c.lineJoin='round';
  c.strokeStyle='#555a51a1';c.lineWidth=7.2;c.stroke(p);
  c.strokeStyle='#a59f8d';c.lineWidth=4.85;c.stroke(p);
  c.strokeStyle='#bab3a15c';c.lineWidth=2.3;c.stroke(p);
 }
 for(const n of g.nodes){ellipse(c,n.x,n.y,5.3,5.15,'#7e7e6e');ellipse(c,n.x,n.y,4.2,4.1,'#aaa593');}
 const bridgeDecks=crossings(c,g,t),metrics=dress(c,g,t,r,kit);
 if(kit){kit.composition={district:'mountain',method:'rights-of-way damped relief',bridgeDecks,...metrics};}
 return null;
}
