import {sceneObjectBudget} from './scenic-density.mjs';
import {paintWorkingHarbor,prepare as prepareR11} from './r11-waterfront.mjs';
export {prepareR11 as prepareWaterfrontR11};
// The two waterfronts share a continuous elevation profile. All geometry is in
// map units, so the quays, bridge decks and ripples survive the same camera.
const {sin, cos, abs, floor, sqrt, max, min, hypot, PI, atan2}=Math;
const tau=2*PI;
const clamp=(a,b,c)=>max(b,min(c,a));
const pick=(r,options)=>options[floor(r()*options.length)];
const stroke=(c,p,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke(p)};
const fill=(c,p,color)=>{c.fillStyle=color;c.fill(p)};
const wharfStructures=typeof Image==='function'?Object.fromEntries(await Promise.all(
  ['fish-hall','lock-garden','harbor-frontage','canal-frontage','esplanade-quarter','orchard-estate','coastal-outer-grove','canal-tree-lines'].map(async key=>{
    const image=new Image();
    image.src=new URL('water-detail-'+key+'.webp',import.meta.url).href;
    try{await image.decode();return [key,image]}catch{return [key,null]}
  })
)):{};
function path(points,closed=false){
  const p=new Path2D();
  for(const [x,y] of points)p.lineTo(x,y);
  if(closed)p.closePath();
  return p;
}
function oval(c,x,y,w,h,color,rotation=0){
  c.beginPath();c.ellipse(x,y,w,h,rotation,0,tau);c.fillStyle=color;c.fill();
}
function ramp(c,x,y,x2,y2,colors){
  const gr=c.createLinearGradient(x,y,x2,y2);
  colors.forEach((color,i)=>gr.addColorStop(i/(colors.length-1),color));
  return gr;
}
function wash(c,x,y,w,h,color){
  c.save();c.translate(x,y);c.scale(w,h);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function texture(f,id,size,opacity,mode='source-over',sy=1){
  const {c,g,kit}=f;
  c.save();c.scale(1,sy);c.globalCompositeOperation=mode;c.globalAlpha=opacity;
  c.fillStyle=kit.tile(c,id,size);c.fillRect(-1,-1,g.w+2,g.h/sy+2);c.restore();
}

// Keep the tide behind land routes, leaving a wider beach on open promontories.
function shoreline(g,kit,sea){
  const {spine,half,w,seed,variant}=g;
  const phase=seed%1271;
  const margin=spine.map(([x,y])=>{
    const widths=[-1,1].map(side=>{
      const a=x+phase*side;
      const extra=variant==='island'?11:variant==='coast'?8:variant==='fork'?12:-9;
      const coast=variant==='coast'&&side===1;
      if(sea)return half+extra+53+37*sin(x*.011+side*1.89)+19*cos(a*.024)+5*cos(a*.094)
         -(coast?11+8*cos(x*.048):0);
      return half+(variant==='fork'?14:variant==='island'?10:2)+2*cos(.014*x+side+phase)
        +(coast?4*sin(x*.039)-3:0);
    });
    return [x,y,...widths];
  });
  for(const e of g.edges)if(!e.cross)for(const [x,y] of e.points){
    const north=y<kit.shore(x);
    const j=north?2:3, d=north?-1:1;
    const target=clamp(floor((x-margin[0][0])/4),0,margin.length-1);
    for(let k=max(0,target-29);k<=min(target+29,margin.length-1);k++){
      const p=margin[k],dx=abs(x-p[0]);
      p[j]=min(p[j],d*(y-p[1])-14+max(0,dx-10)*.94);
    }
  }
  for(let s=0;s<3;s++){
    const temp=margin.map((p,i)=>[2,3].map(j=>.35*p[j]+.325*(margin[max(0,i-2)][j]+margin[min(margin.length-1,i+2)][j])));
    margin.forEach((p,i)=>{p[2]=max(half*.68,temp[i][0]);p[3]=max(half*.68,temp[i][1])});
  }
  const bank=(x,side,off=0)=>{
    const k=clamp((x-margin[0][0])/4,0,margin.length-1.0001), i=floor(k),t=k-i,j=side<0?2:3;
    const a=margin[i],b=margin[i+1];
    return (a[1]+side*a[j])*(1-t)+(b[1]+side*b[j])*t+side*off;
  };
  const strip=(side,off=0)=>margin.map(([x])=>[x,bank(x,side,off)]);
  const poly=off=>path([...strip(-1,off),...strip(1,off).reverse()],true);
  const water=poly(0),land=new Path2D(water);
  land.rect(-1,-1,w+2,g.h+2);
  return {bank,strip,poly,water,land};
}

function plot(f,id,x,y,w,opt={}){
  const h=opt.height||f.kit.height(id,w);
  return {id,x,y,w,h,l:x-w/2,r:x+w/2,t:y-h,...opt};
}
function available(f,p,pad=1){
  if(!f.kit.clear(p.l,p.t,p.w,p.h,pad))return false;
  for(const b of f.plots)if(b.l<p.r+pad&&b.r>p.l-pad&&b.t<p.y+pad&&(b.y+(b.terrace||0))>p.t-pad)return false;
  return true;
}
function inland(f,p,gap=12){
  const side=p.y<f.kit.shore(p.x)?-1:1;
  const y=side<0?p.y:p.t;
  for(let x=p.l;x<p.r+7;x+=7)if((y-f.bank(min(x,p.r),side))*side<gap)return false;
  return true;
}
function best(f,build){
  let choice,score=-Infinity;
  function test(p,value,pad=1){
    if(value>score&&available(f,p,pad)){choice=p;score=value;test.score=value}
  }
  test.score=score;build(test);
  if(choice)f.plots.push(choice);
  return choice;
}
function ship(f){
  const {g,bank}=f;
  const crossings=g.edges.filter(e=>e.cross&&e.kind!=='secret');
  return best(f,test=>{
    for(let w=min(136,94+(g.w-390)*.1);w>=22&&w*7>test.score;w*=.905){
      const sideGap=w>80?24:13;
      for(let x=w*.5+sideGap;x<=g.w-w*.5-sideGap;x+=4){
        const yTop=bank(x,-1),yBase=bank(x,1);
        const mid=yTop+(yBase-yTop)*.67;
        for(let dy=0;dy<=(w>74?36:62);dy+=5)for(const sign of (dy===0?[1]:[-1,1])){
          const y=mid+sign*dy;
          const p=plot(f,'LINER',x,y,w);
          if([-.38,-.13,.22,.42].some(q=>{
            const h=y-w*(q+.38)*.195;
            return h>bank(x+w*q,1)-9||h<bank(x+w*q,-1)+12
          }))continue;
          const score=w*7-abs(x-(g.nodes.find(n=>n.name==='유람선')?.x??g.w*.47))*.24-dy*.76-abs(w*.32-(y-yTop)*.45);
          if(score<=test.score)continue;
          if(crossings.some(e=>{
            const gap=e.kind==='ferry'?13:w>80?27:22;
            return e.points.some(([u,v])=>u>p.l-gap&&u<p.r+gap&&v>p.t-10&&v<p.y+10);
          }))continue;
          test(p,score,3);
        }
      }
    }
  });
}
// Prefix sums discard parcels that contain an entire occupied map cell.
// The exact route and lettering mask remains the final test on each candidate.
function occupied(g){
  const step=11,stride=Math.ceil(g.w/step)+2,rows=Math.ceil(g.h/step)+2;
  const cells=new Uint32Array(stride*rows);
  for(const e of g.edges)for(const [x,y] of e.points){
    if(x<0||y<0||x>=g.w||y>=g.h)continue;
    cells[(floor(y/step)+1)*stride+floor(x/step)+1]=1;
  }
  for(let j=1;j<rows;j++)for(let i=1;i<stride;i++){
    const k=j*stride+i;
    cells[k]+=cells[k-1]+cells[k-stride]-cells[k-stride-1];
  }
  return (x,y,w,h)=>{
    const l=Math.ceil((x-w*.5)/step),r=floor((x+w*.5)/step);
    const t=Math.ceil((y-h)/step)*stride,b=floor(y/step)*stride;
    return r>l&&b>t&&(cells[b+r]-cells[b+l]-cells[t+r]+cells[t+l])>0;
  };
}
function farQuay(f){
  const n=f.g.nodes.find(a=>a.name==='조선소');
  if(!n||n.side!==1)return;
  return best(f,test=>{
    for(let w=74;w>=24&&w>test.score;w*=.89){
      const lo=max(w*.5+4,n.x-130),hi=min(f.g.w-w*.5-4,n.x+130);
      for(let x=lo;x<=hi;x+=4){
        const hull=x-w*.27;
        const y=f.bank(hull,1)+w*.15;
        const score=w-abs(x-n.x)*.38;
        if(score<=test.score)continue;
        const p=plot(f,'A11',x,y,w,{side:1,quay:true,main:true,station:n});
        if(interferes(f,p,19))continue;
        test(p,score,2);
      }
    }
  });
}
// Reserve space for the bridge uprights and lock gates in addition to their roads.
function interferes(f,p,limit){
  for(const e of f.g.edges)if(e.cross&&(e.kind==='bridge'||e.kind==='gate')){
    const gap=e.kind==='gate'?max(limit,22):limit;
    for(const [x,y] of e.points){
      if(x<p.l-gap||x>p.r+gap||y<p.t-14||y>p.y+14)continue;
      if(y>f.bank(x,-1,10)&&y<f.bank(x,1,10))return true;
    }
  }
  return false;
}

function place(f,id,name,side,maxSize,anchor,settings={}){
  const {g,kit}=f;
  const s=g.nodes.find(q=>q.name===name);
  if(s)side=s.side;
  const aim=s||anchor;
  const mill=id==='MILL',dock=id==='A11',light=id==='B11';
  const size=maxSize*min(1.4,1+(g.w-390)/1450);
  let winner,score=-Infinity;
  for(let w=size;w>=max(19,size*.24)&&w>=score;w*=.928){
    const h=kit.height(id,w),rad=max(129,min(g.w*.34,210));
    const top=60/g.s+h;
    const lo=max(4+w*.5,aim.x-rad),hi=min(g.w-w*.5-4,aim.x+rad);
    for(let x=lo;x<hi;x+=4.5){
      const limit=side===1?f.bank(x,side,2)+(light?0:h):f.bank(x,side,3);
      const start=max(top,aim.y-rad*.94,side===1?limit:0);
      const end=min(g.h-(mill?8:11),aim.y+rad,side<0?limit+5:Infinity);
      for(let y=start;y<end;y+=4.5){
        if(f.occupied(x,y,w,h))continue;
        const d=hypot(x-aim.x,y-.43*h-aim.y);
        const foot=hypot(x-aim.x,y-aim.y);
        const depth=abs(f.bank(x,side)-y);
        if(dock&&(side===1||depth>min(175,w*2.33)))continue;
        let value=w-d*(mill?.16:.27)-foot*(mill?.14:.055)-(light?.14:dock?.13:0)*depth;
        if(mill&&s){
          if(foot>rad||w-foot*.19<=score)continue;
          const footpoint=y-h*.22;
          const signDistance=n=>max(0,abs(n.lx-x)-w*.5)+max(0,abs(n.ly-footpoint)-h*.27);
          const label=signDistance(s);
          const dist=hypot(x-s.x,footpoint-s.y);
          let altLabel=Infinity,other=Infinity,belongs=true;
          for(const n of g.nodes)if(n.id!==s.id){
            if((n.x-x)**2+(n.y-y)**2<foot*foot)belongs=false;
            altLabel=min(altLabel,signDistance(n));
            other=min(other,hypot(n.x-x,n.y-footpoint));
          }
          value=w-foot*.19-abs(x-s.x)*.08-label*.10;
          if(!belongs)value-=250;
          value-=min(60,max(0,label-altLabel+4)*1.18);
          value-=min(50,max(0,dist-other+2)*.96);
        }
        if(light&&x<w*.5+6)value-=6;
        if(value<=score)continue;
        const p=plot(f,id,x,y,w,{side,station:s,main:true,...settings});
        if((light?side*(y-f.bank(x,side))< -14:!inland(f,p,mill?2:6))||!available(f,p,1.4))continue;
        if(interferes(f,p,17))continue;
        if(g.streets.some(e=>e.points.some(([u,v])=>u>p.l-1&&u<p.r+1&&v>p.t+h*.46&&v<y+3)))value-=w*.47;
        if(value>score){score=value;winner=p}
      }
    }
  }
  if(winner)f.plots.push(winner);
  return winner;
}
function reserve(f){
  f.occupied=occupied(f.g);
  const {g,kit,sea,bank}=f,at=(u,v)=>({x:u*g.w,y:v*g.h});
  if(sea){
    f.hero=ship(f);
    f.dock=farQuay(f)||place(f,'A11','조선소',-1,83,at(.25,.32));
    if(f.dock&&!f.dock.quay){
      const {x,y,w}=f.dock,cx=x-w*.28,top=bank(cx,-1);
      f.dock.inlet=true;
      f.plots.push({id:'inlet',x:cx,l:cx-w*.23,r:cx+w*.23,t:y,y:top+7,w:w*.46,h:top+7-y});
    }
    f.beacon=place(f,'B11','등대곶',1,55,at(.24,.68));
    f.market=place(f,'A06','어시장',-1,77,at(.74,.37));
    f.village=place(f,'A04','섬마을',1,68,at(.57,.85));
  }else{
    f.hero=place(f,'MILL','풍차둑',-1,106,at(.22,.26));
    f.tower=place(f,'B02','수문탑',1,55,at(.47,.79));
    f.gatehouse=place(f,'B04','배수장',-1,57,at(.79,.36));
    f.market=place(f,'A06','수상가',1,53,at(.79,.75));
  }
  reserveVariant(f);
  const targets=sea?['유람선','포구','선착장']:['예인선','제방길'];
  for(let i=0;i<targets.length;i++){
    const mooring=g.nodes.find(n=>n.name===targets[i]);
    const side=mooring?.side??(i%2===1?1:-1);
    const goal=mooring?.x??g.w*(i===1?.66:i===0?.29:.86);
    const landing=best(f,test=>{
      for(let x=20;x<g.w-20;x+=6){
        const y=bank(x,side)+(side===1?6:16);
        const p=plot(f,'WATER_04',x,y,sea?34:27,{side,station:mooring});
        test(p,-abs(x-goal),3);
      }
    });
    if(landing)f.jetties.push(landing);
  }
}

function smallCraft(f){
  for(const p of f.plots){
    if(p.id!=='WATER_04')continue;
    const y=p.side<0?p.y+10:p.t-1;
    for(const d of [5,-6,-13,15]){
      const boat=plot(f,'WATER_05',p.x+d,y,17,{launch:true});
      if(!available(f,boat,1.4))continue;
      if(f.fork?.pts.some(q=>abs(q.x-boat.x)<13&&abs(q.y-boat.y)<q.r+8))continue;
      if(boat.t<f.bank(boat.x,-1)+4||boat.y>f.bank(boat.x,1)-4)continue;
      f.plots.push(boat);break;
    }
  }
}

function brush(f,x,y,w,h,angle,fillColor,r){
  const pts=[];
  for(let i=0;i<17;i++){
    const t=tau*i/17,u=w*cos(t)*(.76+r()*.27),v=h*sin(t)*(.73+r()*.33);
    pts.push([x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle)]);
  }
  fill(f.c,path(pts,true),fillColor);
}
// Each landscape is an actual bank-to-upland section. Consecutive terraces
// follow the shore's elevation and vary in depth along the same curves that
// receive the quays. Roads remain the server's unchanged centerlines.
function bankProfile(f,side,depth,wave=0,from=-8,to=f.g.w+8){
  const {g,bank}=f,phase=(g.seed%497)*.008;
  const points=[];
  function at(x){
    const wind=.57*sin(x*.012+phase+side)+.32*sin(x*.028-phase*2)+.11*cos(x*.081+phase);
    return bank(x,side,depth+wave*wind);
  }
  for(let x=from;x<to;x+=4.5)points.push([x,at(x)]);
  points.push([to,at(to)]);return points;
}
function belt(f,side,near,far,waveNear,waveFar,l=-8,r=f.g.w+8){
  return path([...bankProfile(f,side,near,waveNear,l,r),...bankProfile(f,side,far,waveFar,l,r).reverse()],true);
}
function stoneFace(f,side,x0,x1,depth,tail,shift,climate){
  const {c,g,bank,kit}=f;
  const r=kit.rng(g.seed^floor(x0*771+tail*131+side*33));
  const {pale,stone,shade,light,dark,mortar}=climate;
  const source=bankProfile(f,side,depth,shift,x0,x1);
  const lower=source.map(([x,y],i)=>[x+1.3,y+tail+sin(i*.52)*.39]);
  const wall=path([...source,...lower.slice().reverse()],true);
  c.save();c.translate(.9,1.9);fill(c,wall,dark);c.restore();
  fill(c,wall,ramp(c,x0,source[0][1],x1,lower.at(-1)[1],[pale,stone,shade]));
  c.save();c.clip(wall);
  for(let row=0;row<max(1,tail/3.1);row++){
    for(let x=x0+(row%2)*3;x<x1;){
      const span=3.7+r()*5.7;
      const p=source[min(source.length-1,max(0,floor((x-x0)/4.5)))];
      const k=(x-p[0])*.06,yy=p[1]+k+row*3.05,w=span*.89;
      const tone=pick(r,[pale,stone,stone,shade,light]);
      const pts=[[x+.1,yy+.30],[x+w,yy+.41+r()*.68],[x+w-.3,yy+2.63],[x+.3,yy+2.79+r()*.46]];
      fill(c,path(pts,true),tone);
      stroke(c,path(pts.slice(0,2)),mortar,.49);
      if(r()>.66)oval(c,x+w*.34,yy+2.11,.63,.25,light);
      x+=span;
    }
  }
  c.restore();
  stroke(c,path(source),light,.75);
}
function upland(f){
  const {g,c,sea,kit,bank}=f;
  const r=kit.rng(g.seed^0x4c0cecc3);
  const theme=sea?{
    ground:'#98ad70',soil:'#b0b687',sage:'#748553',shade:'#536945',ridge:'#d1c6a1'
  }:{
    ground:'#a2af6d',soil:'#b4ac75',sage:'#818e59',shade:'#65774c',ridge:'#cbad81'
  };
  fill(c,path([[-10,-10],[g.w+10,-10],[g.w+10,g.h+10],[-10,g.h+10]],true),theme.ground);
  c.save();c.clip(f.land,'evenodd');
  for(const side of [-1,1]){
    const foot=belt(f,side,0,19,0,4);
    const crown=belt(f,side,17,62,3,18);
    const grove=belt(f,side,59,142,17,41);
    const hill=belt(f,side,135,248,40,46);
    // Terraces grade away from the water; this colors the whole terrain,
    // including the gaps that previously looked like an empty flat board.
    fill(c,foot,sea?'#bda489':'#ab8b6b');
    fill(c,crown,ramp(c,0,bank(0,side,30),g.w,bank(g.w,side,55),
      sea?['#d3bf9e90','#c8b68d','#c6b78b80']:['#b7a378b5','#c4aa83','#a5916ba8']));
    fill(c,grove,ramp(c,0,bank(0,side,67),g.w,bank(g.w,side,144),
      sea?['#a0ad75','#c8b48a9c','#a0ad79']:['#a4a966','#a0a064','#8e995f']));
    grain(f,crown,sea?'GROUND_04':'GROUND_03',.38,87);
    fill(c,hill,ramp(c,0,bank(0,side,166),g.w,bank(g.w,side,233),
      sea?['#889963','#a3a77c90','#71895980']:['#939a61','#b4a66fb0','#959765']));
    for(let i=0;i<31*(g.w*g.h/320000);i++){
      const x=r()*g.w,off=63+r()*245,y=bank(x,side,off);
      wash(c,x,y,29+r()*97,15+r()*39,pick(r,sea?
        ['#4668427a','#d5c39a5a','#83975680','#c2c98b70']:['#6b864e69','#e1c68864','#6c885872','#c0bc6b54']));
    }
    // Leave breaks in the terrace levels for old street approaches.
    let x=-11;
    while(x<g.w+10){
      const w=(sea?44:67)+r()*(sea?97:143), line=x+w;
      const depth=(sea?44:35)+r()*(sea?27:38), kick=sea?13:9;
      const crest=bankProfile(f,side,depth,kick,x,line);
      const tail=sea?5.1+r()*4.1:3.5+r()*3.0;
      c.save();c.translate(1.9,tail);stroke(c,path(crest),sea?'#56654b58':'#73604058',tail);
      c.restore();
      stroke(c,path(crest),sea?'#998b6fb1':'#a28b619d',tail*.84);
      c.save();c.translate(0,-1.2);stroke(c,path(crest),sea?'#d2c4a39d':'#d2bc868f',tail*.34);c.restore();
      x=line+7+r()*21;
    }
  }
  c.restore();
  // Native stone texture, not a blanket checker field.
  texture(f,'GROUND_02',207,.23,'overlay');
  texture(f,'GROUND_03',281,.18,'multiply');
  if(!sea)cultivatedStrips(f);
}
function cultivatedStrips(f){
  const {g,c,bank,kit}=f;
  const r=kit.rng(g.seed^0x099457d2);
  const patterns=[
    ['#a8b474','#b8be7b','#788456','#e2d58e'],['#c5af73','#c9af75','#907049','#e4c989'],
    ['#8fa560','#b1bd75','#68814e','#d7ce84'],['#8da66d','#a2ae6e','#617a4e','#cbd27f'],
    ['#bca36c','#cab37f','#88704b','#ddc58a'],['#96a969','#aeb874','#748557','#d6c87e']
  ];
  c.save();c.clip(f.land,'evenodd');
  for(const side of [-1,1]){
    const div=27+r()*14;
    for(let row=0;row<8;row++){
      const near=52+row*div+(r()-.5)*14,depth=div*(.88+r()*.31);
      for(let x=-40+(row%2)*-41;x<g.w+29;){
        const farmWidth=39+r()*104,far=x+farmWidth,opening=2.8+r()*7.7;
        if((row<2&&r()<.16)||(row>2&&r()<.34)){x=far+opening;continue}
        const form=(floor(r()*patterns.length)+row)%patterns.length,colors=patterns[form];
        const shear=(r()-.5)*(row<2?10:20);
        const edge=bankProfile(f,side,near,7.2,x,far);
        const back=bankProfile(f,side,near+depth,9.8,x+shear,far+shear);
        if([...edge,...back].every(([,v])=>v<4||v>g.h-4)){x=far+opening;continue}
        const body=path([...edge,...back.slice().reverse()],true);
        c.save();c.translate(.65,2.5);fill(c,body,'#665f4562');c.restore();
        fill(c,body,ramp(c,x,edge[0][1],far,back.at(-1)[1],colors.slice(0,2)));
        c.save();c.clip(body);
        const step=form===2||form===3?8.3+r()*3.7:form===4?12.2+r()*8:4.0+r()*3.75;
        for(let pos=1.6;pos<depth-1;pos+=step){
          const t=pos/depth,line=bankProfile(f,side,near+pos,7.2+t*2.15,x+shear*t,far+shear*t);
          if(form===4)continue;
          stroke(c,path(line),colors[2],form===2||form===3?.76:.88);
          c.save();c.globalAlpha=.73;c.translate(0,-.53);stroke(c,path(line),colors[3],.53);c.restore();
          if(form===2||form===3)for(let j=1;j<line.length-1;j+=2){
            const [a,b]=line[j],p=r(),run=(j%2)*.7;
            oval(c,a+1.15,b+1.70,1.45+p*1.83,.76+p*.74,'#67754d76');
            oval(c,a,b-.67,1.42+p*.72,1.04+p*.61,form===2?'#80965d':'#79915d');
            oval(c,a-.44,b-1.07,1.49+p*.42,.68+p*.45,p>.7?'#d2bf83':'#abb978');
            if(p>.67)oval(c,a+run,b-1.26,.58,.46,form===2?'#e3ba7f':'#e4a97d');
          }
          else if(row<4&&r()>.66)for(let j=0;j<line.length-1;j+=2){
            const [a,b]=line[j],flip=r()<.23;
            oval(c,a+.7,b+(flip?-1:1)*.61,1.5,.68,flip?'#647a51':'#adb577');
          }
        }
        if(form===4)for(let j=1;j<back.length-2;j+=2){
          const [a,b]=back[j],v=b-side*(3.5+r()*depth*.71);
          oval(c,a+.6,v+.62,2.5,.65,'#8a8b526e');
          oval(c,a,v,2.35,.79,r()>.35?'#94a161':'#d8c88a');
        }
        c.restore();
        stroke(c,path(back),colors[2],1.52);
        c.save();c.translate(0,-.85);stroke(c,path(back),colors[3],.68);c.restore();
        x=far+opening;
      }
    }
  }
  c.restore();
}
function terrainCanopies(f){
  const {g,sea,kit,bank}=f,key=sea?'coastal-outer-grove':'canal-tree-lines';
  const image=wharfStructures[key];
  if(!image?.naturalWidth)return;
  const r=kit.rng(g.seed^0x6372aaf5),
    ratio=image.naturalHeight/image.naturalWidth,mask=apronMask(image);
  for(const side of [-1,1]){
    const cx=g.w*(side===-1?.4+.31*r():.53+.32*r());
    const cy=bank(cx,side,sea?116+r()*93:94+r()*89);
    const maxSize=g.w>660?154:122;
    let winner,merit=-Infinity;
    for(const size of [maxSize,maxSize*.84,maxSize*.71,maxSize*.59,maxSize*.48]){
      const height=size*ratio,dist=min(g.w*.333,132);
      for(let x=max(size*.5+4,cx-dist);x<min(g.w-size*.5-4,cx+dist);x+=11){
        const minY=max(height+33,cy-dist*.71),maxY=min(g.h-11,cy+dist*.81);
        for(let y=minY;y<maxY;y+=12){
          if((y-bank(x,side))*side<36)continue;
          if(f.canopies.some(p=>hypot(p.x-x,p.y-y)<75))continue;
          const L=x-size*.5,R=x+size*.5,T=y-height;
          const test=size-hypot(x-cx,(y-cy)*.93)*.22+r();
          if(test<=merit)continue;
          const ok=mask.every(([l,t,r,b])=>{
            const x=L+l*size,yy=T+t*height,w=(r-l)*size,h=(b-t)*height;
            return kit.clear(x,yy,w,h,.6)&&!f.plots.some(q=>q.l<x+w+2&&q.r>x-2&&q.t<yy+h+1&&q.y>yy-1)
              &&(b<.58||!f.streets.some(q=>q[0]>x-1.2&&q[0]<x+w+1.2&&q[1]>yy-.8&&q[1]<yy+h+.8))
              &&[x,x+w].every(u=>((side===1?yy:yy+h)-bank(u,side))*side>13);
          });
          if(!ok)continue;
          winner={id:'slope-canopy',x,y,w:size,h:height,l:L,r:R,t:T,canopy:true,image};
          merit=test;
        }
      }
      if(winner)break;
    }
    if(winner){
      f.canopies.push(winner);f.plots.push(winner);
    }
  }
}
function waterfrontWalls(f){
  const {g,c,sea,kit,bank}=f;
  const r=kit.rng(g.seed^0x91ab7b23);
  const climate=sea?
    {pale:'#c2ae8e',stone:'#b4a184',shade:'#92826d',light:'#e1d0b0',dark:'#47615b74',mortar:'#e2d1b49e'}:
    {pale:'#be9474',stone:'#a7785b',shade:'#815945',light:'#dab48e',dark:'#49615398',mortar:'#dfb6909f'};
  for(const side of [-1,1]){
    let x=-6;
    while(x<g.w+8){
      const span=(sea?36:60)+r()*(sea?71:64);
      const next=min(g.w+8,x+span);
      const openBeach=sea&&r()<.17&&g.variant!=='channel';
      const cap=belt(f,side,openBeach?-1:-3,openBeach?18:20,0,openBeach?4:3,x,next);
      const crown=path(bankProfile(f,side,openBeach?14:11,2,x,next));
      if(openBeach)fill(c,cap,ramp(c,x,bank(x,side),next,bank(next,side,19),
        ['#d8c7a2','#ddd0aa','#cabb91']));
      else {
        // Draw the base in the actual water first. On the foreground bank,
        // the masonry caps run along the lower lip rather than float above it.
        const wet=path(bankProfile(f,side,-4.3,0,x,next));
        stroke(c,wet,sea?'#27666070':'#3d665c7d',side<0?10.1:8.4);
        fill(c,cap,ramp(c,x,bank(x,side),next,bank(next,side,19),
          sea?['#b5a182','#d4c0a0','#c7b393']:['#9d775c','#b99473','#c49b7c']));
        grain(f,cap,sea?'ROAD_04':'GROUND_04',.66,48);
        stoneFace(f,side,x,next,side===1?-6.4:-2.3,r()> .4?6.1:4.2,0,climate);
        stroke(c,path(bankProfile(f,side,.10,0,x,next)),climate.light,1.55);
        stroke(c,crown,sea?'#998766':'#8d644d',.78);
      }
      for(let u=x+3;u<next-2;u+=5.1+r()*6){
        const yy=bank(u,side,openBeach?2.8:7.3);
        stroke(c,path([[u,yy],[u-.7+r()*1.5,yy+side*(3+r()*2.2)]]),
          openBeach?'#ad92646c':sea?'#746a557c':'#714b408a',.62);
        if(r()>.64)oval(c,u+.8,yy+.75,1.47,.40,sea?'#fff0d4a4':'#e2c29c80');
      }
      x=next;
    }
  }
}
function macroLane(f,p,w,t='lane'){
  const {sea,c,kit}=f,rail=t==='rail',pedestrian=t!=='main'&&t!=='rail';
  p=typeof p==='string'?new Path2D(p):p;
  const id=rail?'ROAD_01':sea?'ROAD_04':'GROUND_04';
  const key=id+(pedestrian?67:48);
  const pattern=f.groundPatterns.get(key)||kit.tile(c,id,pedestrian?67:48);
  f.groundPatterns.set(key,pattern);
  c.save();c.lineCap='round';c.lineJoin='round';
  c.save();c.translate(.5,1.05);
  stroke(c,p,sea?'#5c5c484f':'#67564563',w+1.25);c.restore();
  stroke(c,p,rail?'#716c61':sea?(pedestrian?'#9f916f':'#827c6c'):(pedestrian?'#a08264':'#936e55'),w);
  stroke(c,p,rail?'#999084':sea?(pedestrian?'#b7a687':'#ab9f88'):(pedestrian?'#bda480':'#b39475'),max(.8,w-.81));
  c.globalAlpha=pedestrian?.47:.52;
  stroke(c,p,pattern,max(.6,w-1.25));
  c.restore();
}
function waterfrontStreets(f){
  const {g,sea,c}=f;
  c.save();c.clip(f.land,'evenodd');
  for(const {pts,width} of f.ways)macroLane(f,path(pts),width);
  for(const e of g.edges){
    if(e.kind==='secret')continue;
    const light=e.kind==='shortcut',rail=e.kind==='express';
    const width=light?3.9:rail?6.0:e.cross?10.5:e.bus?8.2:sea?6.0:6.3;
    macroLane(f,e.d,width,light?'lane':rail?'rail':'main');
  }
  c.restore();
}
function neighborhoodRows(f){
  const {g,sea,kit,bank}=f;
  const r=kit.rng(g.seed^0xc76e3421);
  const roads=[];
  for(const e of g.edges)if(!e.cross&&e.kind!=='secret')
    for(let i=0;i<e.points.length;i+=4)roads.push(e.points[i]);
  const landUse=sea?[
    ['SHOP_03','HOUSE_06','HOUSE_01','SHOP_04','SHOP_01','HOUSE_06'],
    ['SHOP_07','HOUSE_01','SHOP_03','HOUSE_04','HOUSE_06','SHOP_04'],
    ['HOUSE_04','HOUSE_01','HOUSE_06','HOUSE_03','HOUSE_04','SHOP_01']
  ]:[
    ['HOUSE_05','SHOP_06','HOUSE_04','HOUSE_05','SHOP_05','HOUSE_08'],
    ['HOUSE_08','HOUSE_05','SHOP_01','HOUSE_04','HOUSE_08','HOUSE_03'],
    ['HOUSE_04','SHOP_05','HOUSE_05','HOUSE_08','HOUSE_04','SHOP_06']
  ];
  for(const side of [-1,1]){
    const compact=g.nodes.length<=12;
    const split=g.w>835?7:g.w>590?5:compact?4:5;
    const cell=g.w/split;
    const depths=side===1?(sea?[53,95,147,195]:[58,102,149]):(sea?[28,68,115,162]:[24,69,116]);
    // Alternate which blocks belong to the built front and which remain
    // passages to the water. Nearby cells use the same terrace frontage.
    for(let level=0;level<depths.length;level++){
      for(let k=0;k<split;k++){
        const step=level%2===0?k:split-1-k;
        if(level>1 && r()<(sea?.27:.45))continue;
        const xTarget=(step+.40+.18*r())*cell, depth=depths[level]+(r()-.5)*18;
        const yTarget=bank(xTarget,side,depth);
        const sizeSet=(compact?[42,36,31,26]:[36,31,27,23]);
        const style=landUse[(step+level+floor(r()*2))%landUse.length];
        let winning;
        for(const scale of sizeSet){
          const n=compact&&level===0?4:3;
          for(const dj of [0,-12,12,-24,24,-36,36]){
            const x=xTarget+dj,y=yTarget+dj*.108;
            if(y<90/g.s||y>g.h-18)continue;
            for(const dy of [0,11,-11,22,-22]){
              const y0=y+dy;
              const tangent=clamp((bank(x+15,side)-bank(x-15,side))/30,-.25,.31);
              const pieces=[];
              for(let j=0;j<n;j++){
                const u=j-(n-1)/2,wt=scale*(.88+.20*r()),at=u*scale*.89;
                const id=style[(j+k+level)%style.length], v=y0+at*tangent+(r()-.5)*3.5;
                const p=plot(f,id,x+at,v,wt,{house:true,frontage:true});
                if(p.l<3||p.r>g.w-3||p.t<62/g.s||p.y>g.h-8)continue;
                if(!inland(f,p,8.8)||!available(f,p,.55))continue;
                if(f.fork?.pts.some(a=>a.x>p.l-2&&a.x<p.r+2&&a.y+a.r>p.t-4&&a.y-a.r<p.y+2))continue;
                if(f.streets.some(q=>abs(q[0]-p.x)<p.w*.36&&q[1]>p.y-p.h*.27&&q[1]<p.y+1.1))continue;
                if(pieces.length&&p.l-pieces.at(-1).r>wt*.62)break;
                pieces.push(p);
              }
              if(pieces.length<2)continue;
              const lo=pieces[0],hi=pieces.at(-1),mid=pieces[floor(pieces.length/2)];
              const start=[mid.x,mid.y+7];
              let nearest=null, dist=(level===0?70:97)**2;
              for(const [a,b] of roads){
                const d=(a-start[0])**2+(b-start[1])**2;
                if(d<dist&&b>start[1]-15&&(b-bank(a,side))*side>7){dist=d;nearest=[a,b];}
              }
              const quay=[mid.x+(side>0?10:-10),bank(mid.x+(side>0?10:-10),side,13.5)];
              if(!nearest&&level<=1&&hypot(quay[0]-start[0],quay[1]-start[1])<65)nearest=quay;
              if(!nearest)continue;
              const [a,b]=nearest, mx=start[0]+(a-start[0])*.36,my=start[1]+(b-start[1])*.41;
              if(f.plots.some(q=>mx>q.l-1&&mx<q.r+1&&my>q.t-1&&my<q.y+1))continue;
              const connector=[start,[mx,my],nearest];
              const merit=pieces.length*24+scale-Math.sqrt(dist)*.17-hypot(x-xTarget,y0-yTarget)*.247;
              if(!winning||merit>winning.merit)winning={row:pieces,lo,hi,mid,side,connector,spot:{x,y:y0},merit,tier:level};
            }
            if(winning?.row.length>=n&&winning.merit>n*24+scale-8.4)break;
          }
          if(winning && winning.merit>scale+26)break;
        }
        if(!winning)continue;
        f.blocks.push(winning);f.plots.push(...winning.row);
        lane(f,winning.connector,sea?5.15:4.8);
      }
    }
  }
}
function terraces(f){
  const {g,c,kit,sea}=f;
  c.save();c.clip(f.land,'evenodd');
  for(const [i,b] of f.blocks.entries()){
    const r=kit.rng(g.seed^Math.round(b.lo.x*398+b.lo.y*123));
    const {lo,hi,row,connector}=b,m=b.mid;
    const foot=row.map((p,j)=>[p.x+(j===0?-4:j===row.length-1?4:0)+r()*1.5,p.y+5.8+r()*2.8]);
    const back=[[lo.l-3,lo.y-lo.h*.42],[m.x,m.y-m.h*.40-3],[hi.r+1.5,hi.y-hi.h*.50]];
    const left=[lo.l-2.2,lo.y+3.3],right=[hi.r+2.6,hi.y+2.3];
    const mass=[...(b.side>0?back:back.map(([x,y])=>[x-1.4,y])),right,...foot.slice().reverse(),left];
    const paving=path(mass,true),front=[left,...foot,right];
    const lip=2.8+(sea?2.75:1.6)+r()*2.0;
    c.save();c.translate(2.92,4.2);fill(c,paving,sea?'#3e51456c':'#4d504063');c.restore();
    const side=path([...front,...front.map(([x,y])=>[x+1.80,y+lip]).reverse()],true);
    fill(c,side,ramp(c,lo.l,lo.y,hi.r,hi.y,sea?['#a0957e','#7c7564','#a1977e']:['#a38565','#835e45','#9e795a']));
    fill(c,paving,ramp(c,lo.l,lo.y-13,hi.r,hi.y+5,
      sea?['#d9c3a1','#bdaa87','#cfb79a']:['#c9ae84','#ab8d6b','#c5a77d']));
    grain(f,paving,sea?'ROAD_04':'GROUND_04',.65,52);
    stroke(c,path(front),sea?'#e8d3aa':'#ddc69d',1.15);
    const m0=lo.l-2,m1=hi.r+2, y0=lo.y+3,y1=hi.y+3;
    c.save();c.clip(side);
    for(let u=m0;u<m1;u+=4.5+r()*2.7){
      const t=(u-m0)/(m1-m0);
      const v=y0+(y1-y0)*t;
      c.strokeStyle=sea?'#dcc39c8d':'#d2ac839a';c.lineWidth=.60;
      c.beginPath();c.moveTo(u,v+.51);c.lineTo(u+.24,v+lip+2.0);c.stroke();
      if(r()>.60)oval(c,u+1.8,v+lip*.55,.8,.34,'#fcdfbb70');
    }
    c.restore();
    if(b.painted){
      for(const n of [-.22,.23])steps(c,b.painted.x+b.painted.w*n,b.painted.y+3,b.painted.w*.19,lip+2,-.068);
    }else for(const [j,p] of row.entries()){
      steps(c,p.x,p.y+2,p.w*(j%2?.25:.33),lip+1.5,-.11);
      const kicker=p.w*.21;
      if((i+j)%4===0)oval(c,p.x+kicker,p.y+2,r()+1.45,1.22,'#748454');
    }
    // The same approach reaches a visible side street or the quay cap.
    const [a,z]=connector;
    steps(c,a[0],a[1]+1,Math.min(15,5+row.length*3),z[1]<a[1]?-5.5:5.5,-.05);
  }
  c.restore();
}
function quayNeighborhood(f){
  const {g,c,sea,kit,bank}=f,r=kit.rng(g.seed^0x6b83cd10);
  const groups=[];
  // The commerce terraces are attached to the quay where activity exists.
  // Split into real converging sections; the opposite gaps remain open.
  for(const side of [-1,1]){
    const signatures=[f.market,f.dock,f.village,f.tower,f.gatehouse].filter(v=>v&&v.side===side&&abs(v.y-bank(v.x,side))<151);
    const rows=f.blocks.filter(b=>b.side===side && b.tier<=1).sort((a,b)=>a.mid.x-b.mid.x);
    const centers=[...signatures.map(p=>p.x),...rows.map(b=>b.mid.x)].sort((a,b)=>a-b);
    for(const center of centers){
      const size=sea?49+r()*44:39+r()*34;
      const a=max(0,center-size*.52),b=min(g.w,center+size*.63);
      const previous=groups.at(-1);
      if(previous?.side===side&&a<previous.b+8){previous.b=max(previous.b,b);previous.centers.push(center);continue}
      groups.push({side,a,b,centers:[center]});
    }
  }
  c.save();c.clip(f.land,'evenodd');
  for(const {a,b,side,centers} of groups){
    const span=b-a;
    if(span<23)continue;
    const edge=bankProfile(f,side,sea?17:16,1.5,a,b);
    const crown=bankProfile(f,side,19+min(sea?44:24,span*.27),sea?8:5.5,a,b);
    const sidewall=path([...crown,...crown.map(([x,y],i)=>[x+1.4,y+4.3+sin(i*.9)*.66]).reverse()],true);
    const deck=path([...edge,...crown.slice().reverse()],true);
    fill(c,sidewall,sea?'#8779648e':'#865c4777');
    fill(c,deck,ramp(c,a,edge[0][1],b,crown.at(-1)[1],sea?
      ['#dbc6a4','#c9b395','#d1b997']:['#c5a481','#b79a73','#bb9b79']));
    grain(f,deck,sea?'ROAD_04':'GROUND_04',.58,53);
    stroke(c,path(crown),sea?'#dec3a5':'#d7b690',1.19);
    const route=bankProfile(f,side,sea?23:21,0,a,b);
    c.save();c.clip(deck);
    stroke(c,path(route),sea?'#977c6459':'#85645068',.65);
    for(let x=a+2.5;x<b;x+=4.6+r()*5.5){
      const y=bank(x,side,sea?22:20.5);
      stroke(c,path([[x,y],[x+r()*.7,bank(x,side,25.9+r()*7.7)]]),sea?'#95816c81':'#84644a8e',.66);
      if(r()>.58)oval(c,x+.9,y+.6,.77,.42,sea?'#f6e5c5':'#dbb78e');
    }
    c.restore();
    for(const x of centers){
      const y=bank(x,side,20);
      if(!kit.clear(x-4,y-5,8,10,.2))continue;
      steps(c,x,y,sea?9.5:7.8,side*(sea?5.5:4.5),atan2(bank(x+3,side)-bank(x-3,side),6));
    }
  }
  c.restore();
}
function woodedSlopes(f){
  const {g,sea,c,kit,bank}=f;
  const r=kit.rng(g.seed^0x3b64fc1);
  const themes=sea?
    [['NATURE_02','NATURE_03','NATURE_07'],['NATURE_04','NATURE_03','NATURE_10'],['NATURE_02','NATURE_07','NATURE_08']]:
    [['NATURE_05','NATURE_07','NATURE_08'],['NATURE_02','NATURE_06','NATURE_07'],['NATURE_03','NATURE_10','NATURE_08']];
  c.save();c.clip(f.land,'evenodd');
  for(const side of [-1,1]){
    for(let x=-9;x<g.w+15;x+=55+r()*67){
      const tier=(sea?68:77)+r()*(sea?142:114);
      const vy=bank(x,side,tier);
      const spread=23+r()*25;
      if(vy<21||vy>g.h-21)continue;
      const style=pick(r,themes),plantings=[];
      for(let i=0;i<(sea?39:34);i++){
        const u=x+(r()+r()-1)*spread*1.52,v=vy+(r()+r()-1)*spread*.94;
        const id=style[floor(r()*style.length)];
        const size=(i%6===0?24:12)+r()*(i%6===0?15:13);
        if(u<1||u>g.w-1||v>g.h-2)continue;
        const q=plot(f,id,u,v,size,{tree:true});
        if(!inland(f,q,7.5)||!available(f,q,-1.2)||plantings.some(p=>hypot(p.x-q.x,p.y-q.y)<(p.w+q.w)*.28))continue;
        if(f.streets.some(p=>abs(p[0]-u)<size*.30&&abs(p[1]-v)<4.25))continue;
        plantings.push(q);
        if(plantings.length>=(sea?9:7))break;
      }
      if(plantings.length>1){
        wash(c,x+spread*.14,vy+spread*.05,spread*1.34,spread*.54,sea?'#425a4684':'#4c5c4278');
        wash(c,x-spread*.41,vy-spread*.18,spread*.87,spread*.32,sea?'#84936b5f':'#8c905e63');
      }
      f.plots.push(...plantings);
    }
    // Small planting pockets along the quay cap create near/far depth, but
    // reserve the ramps, floating craft and actual stop hit targets.
    for(let x=7+r()*15;x<g.w-8;x+=39+r()*31){
      const y=bank(x,side,25+r()*9);
      const props=sea?['NATURE_07','NATURE_08','NATURE_10','PROP_03']:['CANAL_04','NATURE_07','NATURE_08','PROP_03'];
      const p=plot(f,pick(r,props),x,y,sea?8+r()*9:6+r()*8,{small:true});
      if(inland(f,p,5)&&available(f,p,1))f.plots.push(p);
    }
  }
  c.restore();
}
function lane(f,pts,width=5.2){
  const {c,kit}=f;
  if(pts.length<2)return;
  f.ways.push({pts,width});
  for(let i=0;i<pts.length-1;i++){
    const [x,y]=pts[i],[u,v]=pts[i+1];
    const n=max(1,Math.ceil(hypot(u-x,v-y)/6));
    for(let j=0;j<n;j++)f.streets.push([x+(u-x)*j/n,y+(v-y)*j/n]);
  }
}
function alleys(f){
  const {g,c,sea,bank}=f;
  for(const s of g.streets)lane(f,s.points,max(4,s.width*.8));
  for(const p of f.plots){
    if(!p.main&&p.id!=='WATER_04')continue;
    const x=p.inlet?p.x+p.w*.19:p.x;
    const y=p.id==='WATER_04'?bank(x,p.side,3):p.y-2;
    const n=p.station||g.nodes.filter(a=>a.side===p.side).sort((a,b)=>hypot(a.x-x,a.y-y)-hypot(b.x-x,b.y-y))[0];
    if(!n)continue;
    const elbow=p.inlet?[n.x,y-5]:[(x+n.x)*.5,y+(n.y-y)*.25];
    lane(f,[[x,y],elbow,[n.x,n.y]],p.id==='MILL'?7.7:p.inlet?8:5.1);
    if(p.main&&abs(y-bank(x,p.side))<125&&!['A11','B11'].includes(p.id)){
      lane(f,[[x,y],[x+13,bank(x+13,p.side,10)]],4.1);
    }
  }
  for(const side of [-1,1]){
    const quay=f.strip(side,sea?13:9);
    lane(f,quay,sea?5:8.6);
  }
}
function connectedFront(f){
  const {kit,sea}=f,image=wharfStructures[sea?'harbor-frontage':'canal-frontage'];
  if(!image?.naturalWidth)return;
  const ratio=image.naturalHeight/image.naturalWidth, options=[];
  for(const b of f.blocks){
    const {row,lo,hi}=b;
    const minY=min(...row.map(p=>p.y)),maxY=max(...row.map(p=>p.y));
    const low=lo.l,high=hi.r,span=high-low;
    if(row.length<2||maxY-minY>19||span<37)continue;
    // Compare the combined raster to the same row's earlier opaque envelope.
    // Joining the dwellings must not occupy a crossing or station gutter.
    const x=(low+high)*.5,y=(minY+maxY)*.5+1.85,
      top=min(...row.map(p=>p.t));
    const w=min(span*.973,(y-top-.8)/ratio),h=w*ratio;
    const L=x-w*.5,R=x+w*.5,T=y-h;
    if(w<span*.76||w<37||!kit.clear(L,T,w,h,.4))continue;
    if(f.plots.some(q=>!row.includes(q)&&q.l<R-2.5&&q.r>L+2.5&&q.t<y-2&&q.y>T+2))continue;
    const p={id:'frontage-block',x,y,w,h,l:L,r:R,t:T,frontageBlock:true,image};
    options.push({b,p,score:(b.side===1?7:0)+row.length*2+w-(maxY-minY)*.5});
  }
  const best=options.sort((a,b)=>b.score-a.score)[0];
  if(!best)return;
  const {b,p}=best;
  b.painted=p;
  for(const q of b.row)q.hiddenInBlock=true;
  f.plots.push(p);
}
const districtAlpha=new WeakMap();
function apronMask(image){
  if(districtAlpha.has(image))return districtAlpha.get(image);
  const raw=document.createElement('canvas');raw.width=112;
  raw.height=max(21,Math.round(112*image.naturalHeight/image.naturalWidth));
  const q=raw.getContext('2d',{willReadFrequently:true});q.drawImage(image,0,0,raw.width,raw.height);
  const pix=q.getImageData(0,0,raw.width,raw.height).data, bands=[];
  for(let top=0;top<raw.height;top+=6){
    const bottom=min(raw.height,top+6);
    let left=raw.width,right=-1;
    for(let row=top;row<bottom;row++)for(let col=0;col<raw.width;col++){
      if(pix[(row*raw.width+col)*4+3]<68)continue;
      left=min(col,left);right=max(col,right);
    }
    if(right>=left)bands.push([left/raw.width,top/raw.height,(right+1)/raw.width,bottom/raw.height]);
  }
  districtAlpha.set(image,bands);
  return bands;
}
function planWards(f){
  const {g,sea,kit,bank}=f;
  if(g.nodes.length<14)return;
  const r=kit.rng(g.seed^0x8db59fb4), buckets=new Map(), unit=46;
  const bucket=(i,j)=>i+2048*j;
  for(const e of g.edges){
    if(e.cross||e.kind==='secret')continue;
    for(let i=0;i<e.points.length;i+=4){
      const [x,y]=e.points[i], cell=bucket(floor(x/unit),floor(y/unit));
      if(!buckets.has(cell))buckets.set(cell,[]);
      buckets.get(cell).push([x,y]);
    }
  }
  // The lower bank is the residential harbor front, whereas the canal's
  // far bank rises through orchard terraces. These are relative to the
  // shoreline, not authored screen coordinates or a fixed seed.
  const quarters=sea?
    [{side:1,x:.81,depth:.87},{side:1,x:.39,depth:.57},{side:-1,x:.39,depth:.47}]:
    [{side:-1,x:.78,depth:.61},{side:-1,x:.28,depth:.63},{side:1,x:.39,depth:.59},
      {side:-1,x:.79,depth:.35}];
  for(const [index,{side,x,depth}] of quarters.entries()){
    const key=(sea?['esplanade-quarter','esplanade-quarter','harbor-frontage']:
      ['orchard-estate','orchard-estate','canal-frontage','lock-garden'])[index];
    const image=wharfStructures[key];
    if(!image?.naturalWidth)continue;
    const shape=apronMask(image),ratio=image.naturalHeight/image.naturalWidth;
    const centerX=g.w*(x+(r()-.5)*.088);
    const edge=bank(centerX,side);
    const end=side===1?g.h-16:81/g.s;
    const centerY=edge+(end-edge)*(depth+(r()-.5)*.14);
    const radius=clamp(g.w*.235,72,162);
    const sizeBias=g.w>650?1.28:1;
    let best;
    for(const width of (index>=2?[92,80,68,57,48]:[120,104,91,80,68,57,48]).map(w=>w*sizeBias)){
      const h=width*ratio;
      if(h<15)continue;
      const lo=max(width*.5+6,centerX-radius),hi=min(g.w-width*.5-5,centerX+radius);
      for(let u=lo;u<hi;u+=8.3){
        for(let v=max(h+61/g.s,centerY-radius*.75);v<min(g.h-13,centerY+radius*.79);v+=9.4){
          const L=u-width*.5,T=v-h,R=u+width*.5;
          const x0=u+width*(index>=2?.14:sea?.397:.351),y0=v-2;
          if((v-bank(u,side))*side<12 || f.wards.some(p=>hypot(p.x-u,p.y-v)<.44*(p.w+width)+14))continue;
          const farFront=sea&&index===0&&v>g.h*.79;
          let nearest=null,gap=farFront?116*116:63*63;
          const end=farFront?114:63;
          for(let j=floor((y0-(farFront?85:16))/unit);j<=floor((y0+63)/unit);j++)
            for(let i=floor((x0-end)/unit);i<=floor((x0+end)/unit);i++)
              for(const [a,b] of buckets.get(bucket(i,j))||[]){
                if(abs(a-x0)<4)continue;
                if(b>=y0-16){
                  const d=(a-x0)**2+(b-y0)**2+(farFront?24:0);
                  if(d<gap){nearest={a,b,wrap:null};gap=d}
                }else if(farFront&&b>=y0-85){
                  // Reach an uphill road along the side of the last block
                  // without running the pedestrian connector under its roof.
                  const outside=a<u?L-4.4:R+4.4;
                  if(outside<4||outside>g.w-4||abs(a-outside)>45)continue;
                  const dist=abs(x0-outside)*.89+abs(y0-b)*.66+abs(a-outside)*.65+6;
                  if(dist**2<gap){nearest={a,b,wrap:outside};gap=dist**2}
                }
              }
          if(!nearest)continue;
          const drift=hypot(u-centerX,(v-centerY)*.82);
          const score=width-Math.sqrt(gap)*.29-drift*.225+r()*.65;
          if(best&&score<=best.score)continue;
          if(f.fork?.pts.some(a=>a.x>L-4&&a.x<R+4&&a.y+a.r>T-3&&a.y-a.r<v+2))continue;
          const boxes=shape.map(([a,b,c,d])=>[L+a*width,T+b*h,(c-a)*width,(d-b)*h]);
          if(boxes.some(([a,b,w,h])=>!kit.clear(a,b,w,h,.8) ||
            f.plots.some(q=>q.l<a+w+2&&q.r>a-2&&q.t<b+h+1&&q.y>b-1)
            || [a,a+w].some(k=>( (side===1?b:b+h)-bank(k,side))*side<8)))continue;
          const {a,b,wrap}=nearest,knee=[x0+(a-x0)*.38,y0+(b-y0)*.39];
          const approach=wrap===null?[knee,[(knee[0]+a)*.5,(knee[1]+b)*.5]]:
            [[x0*.70+wrap*.30,y0+5],[wrap,y0+4],[wrap,b+(y0-b)*.24]];
          if(f.plots.some(q=>approach.some(([u,v])=>u>q.l-1&&u<q.r+1&&v>q.t-1&&v<q.y+1)))continue;
          best={id:'ward',x:u,y:v,w:width,h,l:L,r:R,t:T,access:[[x0,y0],...approach,[a,b]],image,score,index};
        }
      }
      if(best&&best.w>=width*.981)break;
    }
    if(best){
      f.wards.push(best);f.plots.push(best);
      lane(f,best.access,sea?5.6:4.5);
    }
  }
}
function wardGround(f,p){
  const {c,sea,kit,bank,g}=f;
  const {x,y,w,h,index,access}=p;
  const r=kit.rng(g.seed^Math.round(x*92+y*191));
  const near=access.at(-1);
  const xx=x+clamp((x-near[0])*.17,-8,8), yy=y-h*.59;
  const side=yy<kit.shore(xx)?-1:1;
  const extent=w*.63+16,strokePoly=[];
  function allowed(a,b,k=0){
    if(a<2||a>g.w-2||b<3||b>g.h-2|| (b-bank(a,side))*side<7)return false;
    return kit.clear(a-1.2-k,b-1.2-k,2.4+k*2,2.4+k*2,.3);
  }
  for(let j=0;j<23;j++){
    const ang=j*tau/23,wx=cos(ang),wy=sin(ang), slope=.70+r()*.23;
    let at=5;
    for(let i=5;i<extent*(.76+slope*.25);i+=2.65) {
      const a=xx+wx*i,b=yy+wy*i*slope;
      if(!allowed(a,b))break;
      at=i;
    }
    strokePoly.push([xx+wx*at,yy+wy*at*slope]);
  }
  const field=new Path2D();
  for(let j=0;j<strokePoly.length;j++){
    const [a,b]=strokePoly[j], [u,v]=strokePoly[(j+1)%strokePoly.length];
    if(!j)field.moveTo((strokePoly.at(-1)[0]+a)*.5,(strokePoly.at(-1)[1]+b)*.5);
    field.quadraticCurveTo(a,b,(u+a)*.5,(v+b)*.5);
  }
  field.closePath();
  c.save();c.clip(field);
  wash(c,xx+3,yy+2,extent*.91,extent*.68,sea?'#b9ae74d8':'#859359b6');
  wash(c,xx-w*.20,yy-h*.24,extent*.77,extent*.65,sea?'#71835398':'#b9ab758d');
  // Keep the outer relief feathered. A strong stamp here made the whole
  // planted patch read as a rigid tile rather than merging into the land.
  grain(f,field,'GROUND_04',.09,57);
  const planted=[];
  // Connected, narrow extensions of the same land use, not isolated boxes.
  const ribs=sea?2:4;
  for(let j=0;j<ribs;j++){
    const y0=yy-h*.51+j*h*.24;
    const row=new Path2D();
    const shift=(j%2===0?-1:1)*7.2;
    row.moveTo(xx-extent,y0-2);
    row.quadraticCurveTo(xx-shift,y0+h*.16,xx+extent,y0+h*.39);
    stroke(c,row,sea?'#9f956170':'#7b7452a1',sea?3.0:3.6);
    c.save();c.translate(0,-.77);stroke(c,row,sea?'#d8cc9289':'#cbd28c90',sea?1.2:1.56);c.restore();
    if(sea&&j===1)continue;
    for(let k=0;k<6;k++){
      const u=xx-extent*.78+k*extent*.31+r()*2.5;
      const v=y0+(u-xx+extent)*h*.20/extent-2.1+r()*1.7;
      if((u-p.x)**2/(p.w*.53)**2+(v-(p.y-p.h*.47))**2/(p.h*.49)**2<1.12)continue;
      if(!allowed(u,v,2.0))continue;
      planted.push([u,v]);
    }
  }
  c.restore();
  const pctx=c;
  pctx.save();pctx.clip(field);
  for(const [u,v] of planted){
    const n=r(),sz=sea?9+n*8.2:8+n*6.4;
    const id=sea?(n>.72?'NATURE_03':'NATURE_02'):(n>.80?'NATURE_06':n>.41?'NATURE_08':'NATURE_07');
    if(allowed(u,v-3.7,sz*.23))kit.art(pctx,id,u,v,sz,{shadow:true});
  }
  pctx.restore();
}
function wardAprons(f){
  const {c,sea,kit,g}=f;
  c.save();c.clip(f.land,'evenodd');
  for(const p of f.wards){
    const {x,y,w,h,access}=p,r=kit.rng(g.seed^Math.round(x*272+y*176));
    wardGround(f,p);
    wash(c,x+w*.18,y-h*.07,w*.77,h*.42,sea?'#646b4251':'#5e673a59');
    wash(c,x-w*.24,y-h*.14,w*.52,h*.32,sea?'#d9c98b52':'#b4a56c4f');
    const [[a,b],[u,v]]=access;
    const apron=path([[a-w*.11,b-3],[a+w*.10,b-4],[u+w*.073,v+1],[u-w*.05,v+2]],true);
    c.save();c.translate(1.5,2.6);fill(c,apron,'#5f614d84');c.restore();
    fill(c,apron,sea?'#e4cda2':'#cbaf8a');grain(f,apron,'ROAD_04',.66,46);
    stroke(c,path([[a+w*.101,b-3.5],[u+w*.065,v+1.6],[u-w*.036,v+1.7]]),sea?'#faf0c8':'#e9cda4',.91);
    for(let k=0;k<4;k++){const t=k/5;
      const sx=a+(u-a)*t,sy=b+(v-b)*t;
      stroke(c,path([[sx-w*.071+r()*1.5,sy],[sx+w*.06-r()*1.5,sy-.45]]),'#967c5685',.58);
    }
  }
  c.restore();
}
function planCommons(f){
  const {g,sea,kit,bank}=f;
  const r=kit.rng(g.seed^0xc0b37a57);
  const stream=g.edges.filter(e=>!e.cross&&e.kind!=='secret').flatMap(e=>e.points.filter((_,i)=>!(i%5)));
  // Leave the bay as the harbor's center, but turn one otherwise bare
  // approach into a specific place: a shaded esplanade or a canal orchard.
  for(const side of [1,-1]){
    if(side<0&&g.w<620&&f.commons.length)break;
    const seedX=g.w*(.39+.23*r());
    const sizes=sea?[77,61,49,39]:[86,67,50,40];
    let chosen=null,quality=-99;
    for(const w of sizes){
      const h=w*(sea?.57:.62);
      for(let x=w*.50+5;x<g.w-w*.5-6;x+=13)for(const band of [38,67,96,130,174]){
        const y=bank(x,side,band+side*h*.45);
        if(y-h<65/g.s||y>g.h-9|| f.blocks.some(b=>hypot(b.mid.x-x,b.mid.y-y)<w*.66))continue;
        const p=plot(f,'commons',x,y,w,{height:h,side});
        if(!inland(f,p,12)||!available(f,p,1.8))continue;
        if(f.fork?.pts.some(q=>q.x>p.l-4&&q.x<p.r+4&&q.y+q.r>p.t-3&&q.y-q.r<p.y+2))continue;
        let near=null,dist=62*62;
        for(const a of stream){
          const d=(a[0]-x)**2+(a[1]-y)**2;
          if(d<dist&&a[1]>y-h*.3){dist=d;near=a;}
        }
        if(!near)continue;
        const pts=[[x,y-1.1],[x+(near[0]-x)*.28,y+3.5+(near[1]-y)*.22],near];
        if(f.plots.some(q=>pts.slice(0,2).some(([u,v])=>u>q.l-1&&u<q.r+1&&v>q.t-1&&v<q.y+1)))continue;
        const merit=w*.87-abs(x-seedX)*.071-Math.sqrt(dist)*.15+r()*3.5;
        if(merit>quality){chosen={...p,pts};quality=merit}
      }
      if(chosen)break;
    }
    if(chosen){
      f.plots.push(chosen);f.commons.push(chosen);lane(f,chosen.pts,sea?4.2:3.1);
    }
  }
}
function commonTop(f,p){
  const {c,sea,kit}=f,{x,y,w,h}=p;
  const r=kit.rng(f.g.seed^Math.round(x*39+y*727));
  const a=w*.5;
  const pts=[[x-a,y-h*.43],[x-a*.77,y-h*.81],[x-a*.17,y-h*.92],
    [x+a*.40,y-h],[x+a*.90,y-h*.77],[x+a,y-h*.39],[x+a*.66,y-h*.22],
    [x+a*.48,y-h*.055],[x-a*.34,y],[x-a*.75,y-h*.165]];
  const lo=pts.slice(5),face=path([...lo,...lo.map(([u,v])=>[u+1.65,v+4.6]).reverse()],true);
  const ground=path(pts,true);
  c.save();c.translate(2.3,5.2);fill(c,ground,'#445d3c69');c.restore();
  fill(c,face,sea?'#978864':'#8e744c');
  fill(c,ground,ramp(c,x-a,y-h,x+a,y,
    sea?['#dad69b','#b2bd77','#ccc494']:['#afa563','#c2bc73','#aa9358']));
  grain(f,ground,sea?'GROUND_04':'GROUND_03',.6,63);
  stroke(c,path(lo),sea?'#e8dcb3':'#edd09b',1.2);
  stroke(c,path(lo.map(([u,v])=>[u+.5,v+3])),'#62674797',.7);
  const border=path(pts.slice(0,7));
  stroke(c,border,sea?'#72814bb3':'#7f754aab',1.6);
  if(sea){
    const center=[x,y-h*.45];
    oval(c,...center,w*.225,h*.23,'#6d855bb5',-.17);
    oval(c,center[0]-.8,center[1]-.65,w*.222,h*.221,'#e6d1a4',-.17);
    oval(c,center[0]-.6,center[1]-.80,w*.184,h*.174,'#d0bc96',-.17);
    const fountain=plot(f,'PROP_13',x,y-h*.43,w*.15);
    kit.art(c,fountain.id,x,fountain.y,fountain.w,{shadow:true});
    for(const k of [-1,1]){
      const tx=x+k*w*.33,ty=y-h*(k>0?.44:.31);
      const leaves=w*(.28+r()*.08);
      kit.art(c,k>0?'NATURE_03':'NATURE_02',tx,ty,leaves,{shadow:true});
      kit.art(c,'PROP_01',x+k*w*.147,y-h*(k<0?.29:.68),w*.12,{shadow:true});
    }
  }else{
    for(let j=0;j<3;j++){
      const yy=y-h*.29-j*h*.207,dx=j*w*.042;
      const lip=path([[x-a*.73+dx,yy],[x-a*.19+dx,yy-.9],[x+a*.65+dx,yy-h*.13]]);
      stroke(c,lip,'#735e3b8c',2.7);
      c.save();c.translate(0,-.8);stroke(c,lip,'#d7b885',.95);c.restore();
      for(let k=0;k<4;k++){
        const u=x-a*.57+k*w*.163+dx+(r()-.5)*1.67,v=yy-(k*.97+h*.09);
        const id=j===2&&k===2?'NATURE_06':j%2?'NATURE_07':'NATURE_05';
        kit.art(c,id,u,v,w*(.105+r()*.036),{shadow:true});
      }
    }
  }
  steps(c,x,y-1.45,w*.195,5.15,-.11);
}

function grain(f,p,id,opacity,size){
  // Canvas patterns are cached for every platform in this image.
  const {c,kit}=f;
  const key=id+size;
  const tile=f.groundPatterns.get(key)||kit.tile(c,id,size);
  f.groundPatterns.set(key,tile);
  c.save();c.globalAlpha*=opacity;fill(c,p,tile);c.restore();
}
function steps(c,x,y,width,depth,slant=0,wood=false){
  c.save();c.translate(x,y);c.rotate(slant);
  const h=depth<0?-1:1,d=abs(depth);
  fill(c,path([[-width*.5,0],[width*.5,0],[width*.57,depth],[-width*.57,depth]],true),
    wood?'#b38254':'#cbb183');
  for(let i=1;i<=4;i++){
    const s=i*d*.25,a=width*(.49+i*.017);
    stroke(c,path([[-a,h*s],[a,h*s]]),wood?'#6c5941ac':'#665e4d85',1.15);
    stroke(c,path([[-a+.3,h*s-.7],[a-.3,h*s-.7]]),'#fff3c8c0',.52);
  }
  c.restore();
}
function connectedYards(f){
  const {c,sea,g,kit,bank}=f;
  const r=kit.rng(g.seed^0x33d6d26c);
  // Adjacent work space, not a second copy of the landmark. Reserve visual
  // clearances before drawing a relief bed and its crops or fish crates.
  const anchors=sea?[f.dock,f.market,f.village]:[f.market,f.gatehouse,f.tower];
  c.save();c.clip(f.land,'evenodd');
  for(const [index,p] of anchors.entries()){
    if(!p)continue;
    const w=(sea?clamp(p.w*.52,19,41):clamp(p.w*.72,26,47)),h=sea?13:18;
    const side=p.side??(p.y<kit.shore(p.x)?-1:1);
    const preference=p.x<g.w*.5?1:-1;
    let site;
    for(const flip of [preference,-preference])for(const stretch of [0,1,2]){
      if(site)break;
      const x=p.x+flip*(p.w*.38+w*.5+3+stretch*3.25);
      const y=p.y-2+side*(stretch*3.1);
      const form=plot(f,'HOUSE_02',x,y,w,{height:h});
      if(x-w*.5<2||x+w*.5>g.w-2||!inland(f,form,6)||!available(f,form,1.25))continue;
      site={x,y,flip};
    }
    if(!site)continue;
    const {x,y}=site;
    const tilt=clamp((bank(x+3,side)-bank(x-3,side))*.11,-.24,.28);
    c.save();c.translate(x,y-h*.44);c.rotate(tilt);
    const wall=path([[-w*.51,-h*.39],[w*.42,-h*.46],[w*.52,h*.31],[w*.48,h*.51],[-w*.43,h*.51],[-w*.52,h*.37]],true);
    c.save();c.translate(2.8,3);fill(c,wall,'#394b314e');c.restore();
    fill(c,wall,sea?'#a58a6d':'#8d7259');
    const bed=path([[-w*.49,-h*.43],[w*.42,-h*.50],[w*.50,h*.26],[-w*.46,h*.39]],true);
    fill(c,bed,sea?'#e0bf91':'#c29c6b');
    grain(f,bed,sea?'ROAD_04':'GROUND_04',.44,48);
    stroke(c,path([[-w*.46,h*.39],[w*.50,h*.26]]),'#efdbad',1.05);
    if(sea){
      for(let i=0;i<4+index;i++){
        const u=(r()-.5)*w*.7,v=(r()-.64)*h*.55;
        const a=2.2+r()*2.8,b=2.2+r()*1.8;
        fill(c,path([[u,v],[u+a,v+.25],[u+a,v+b],[u,v+b-.6]],true),'#806045');
        fill(c,path([[u-1.25,v-.85],[u+a-1.25,v-.69],[u+a,v+.25],[u,v]],true),'#d2a267');
        stroke(c,path([[u+.55,v+.73],[u+.55,v+b-.62]]),'#b58e5f',.51);
      }
      const net=new Path2D();net.arc(-w*.16,h*.07,2.55,0,tau);
      stroke(c,net,'#876843',.78);stroke(c,net,'#f7d894',.44);
    }else{
      for(let j=0;j<3;j++){
        const u=-w*.36+.213*j*w,v=h*.12;
        const furrow=path([[u+1,-h*.29],[u+w*.144,-h*.31],[u+w*.175,v],[u,v+.8]],true);
        fill(c,furrow,'#8d633d');
        for(let i=0;i<4;i++){
          let ca=u+1.3+r()*w*.106,cb=-h*.236+i*h*.10;
          oval(c,ca+.62,cb+.53,1.4,.76,'#536648');
          oval(c,ca,cb,1.10,.66,i%2?'#b7b964':'#76915a');
        }
      }
    }
    const corner=site.flip<0?1:-1;
    steps(c,w*.39*corner,h*.29,8.4,4.6);
    c.restore();
    const interest=sea?'PROP_12':'PROP_08';
    const item=plot(f,interest,x+site.flip*w*.20,y-.8,sea?10:5);
    if(available(f,item,.4))f.plots.push({...item,small:true});
  }
  c.restore();
}
function tidalIslet(f){
  const {g,bank}=f;
  const small=f.sea&&g.nodes.length===8;
  const span=small?44:min(f.sea?98:88,g.w*.27);
  return best(f,test=>{
    for(let w=span;w>=17&&w>test.score;w*=.85){
      const h=w*(small?.31:f.sea?.57:.48);
      for(let x=w/2+5;x<g.w-w/2-4;x+=5){
        const y0=bank(x,-1),y1=bank(x,1);
        for(const pct of [.53,.44,.68,.32]){
          const y=(1-pct)*y0+pct*y1+h*(small?.45:.66);
          const p=plot(f,'islet',x,y,w,{height:h});
          const score=w-abs(x/g.w-.5)*9-abs(pct-.5)*3;
          if(score<=test.score)continue;
          if([-.46,0,.46].some(q=>y>bank(x+w*q,1)-10||y-h<bank(x+w*q,-1)+8))continue;
          if(g.edges.some(e=>e.cross&&e.kind!=='secret'&&e.points.some(([u,v])=>
            u>p.l-24&&u<p.r+24&&v>p.t-12&&v<p.y+12)))continue;
          test(p,score,3);
        }
      }
    }
  });
}
function paintIslet(f){
  const {islet:p,c,kit}=f;
  if(!p)return;
  const {x,y,w,h}=p;
  const middle=y-h*.27;
  const lean=clamp((f.bank(x+8,1)-f.bank(x-8,1))/18,-.35,.35);
  function rim(inset){
    const pts=[];
    for(let j=0;j<44;j++){
      const t=tau*j/44, d=1+.06*sin(3*t)+.08*sin(5*t);
      const u=cos(t)*w*.45*d*inset;
      pts.push([x+u,middle+sin(t)*h*.27*inset+lean*u*.31]);
    }
    return path(pts,true);
  }
  const beach=rim(1);
  for(const [color,sw] of [['#d1ffba30',13],['#cff5b457',8],['#ecffddc2',3.4],['#ecc27b',1.6]])stroke(c,beach,color,sw);
  fill(c,beach,'#ffecb7');
  const large=w>=50;
  if(large){
    const habitat=rim(.71);
    stroke(c,habitat,'#bccc5e',2.5);
    fill(c,habitat,'#80b340');
    kit.art(c,f.sea?'NATURE_04':'NATURE_05',x-w*.06,middle-1,h*.56,{shadow:true});
    kit.art(c,'NATURE_07',x+w*.14,middle+h*.035,w*.23);
    kit.art(c,'NATURE_10',x-w*.13,middle+h*.085,w*.28);
  }
  kit.art(c,'MOUNTAIN_03',x-w*.27,middle+h*.1,w*.29);
  kit.art(c,large?'WATER_02':'WATER_01',x+w*.22,middle,w*(large?.35:.25));
  kit.art(c,'WATER_07',x,y+2,w*.72,{alpha:.71});
}
function distributary(f){
  const {g,bank}=f;
  let choice;
  // A point bar enters from the frame edge. Keep its tip clear of the ferry
  // and the lock. A bridge can span both arms without breaking its deck.
  for(const side of (g.seed%3===0?[-1,1]:[1,-1])){
    const span=g.w*(g.w>560?.35:.43);
    for(const bend of [-1,1]){
      const pts=[];
      for(let i=0;i<80;i++){
        const t=i/79, x=(side>0?-21:g.w+21)+side*(span+21)*t;
        const a=bank(x,-1),b=bank(x,1), breadth=b-a;
        const share=.5+bend*(.18*cos(t*PI*.86)+.035*sin(PI*t*3));
        const y=a+breadth*share;
        const r=breadth*(.195+.038*cos(t*9))*sqrt(1-t**3);
        if(f.hero?.id==='LINER'&&x>f.hero.l-20&&x<f.hero.r+20&&y>f.hero.t-12&&y<f.hero.y+22)break;
        if(g.edges.some(e=>e.cross&&(e.kind==='gate'||e.kind==='ferry')&&e.points.some(([u,v])=>abs(x-u)<19&&abs(y-v)<r+8)))break;
        pts.push({x,y,r});
      }
      if(pts.length>8&&(!choice||pts.length>choice.pts.length))choice={side,pts};
    }
  }
  if(!choice)return;
  const {pts}=choice;
  for(let j=0;j<pts.length;j++){
    const p=pts[j];
    p.r*=sqrt(min(1,(pts.length-j-1)/9));
  }
  return choice;
}
function paintFork(f){
  const {g,c,kit,fork}=f;
  if(!fork)return;
  const {pts}=fork;
  const bank=(sign,k)=>pts.map(p=>[p.x,p.y+sign*p.r*k]);
  const shape=k=>path([...bank(-1,k),...bank(1,k).reverse()],true);
  const shore=shape(1);
  stroke(c,shore,'#78cfc5a0',10);
  stroke(c,shore,'#beffcac9',6);
  stroke(c,shore,'#fffbd9',2.8);
  fill(c,shore,f.sea?'#ffe6a5':'#ddad83');
  const ridge=shape(f.sea?.68:.8);
  stroke(c,ridge,f.sea?'#dca866':'#fff5c5',2);
  fill(c,ridge,ramp(c,pts[0].x,0,pts.at(-1).x,0,['#7fb83e','#add450','#c3d969']));
  const r=kit.rng(g.seed+803);
  let next=-1;
  for(let i=0;i<pts.length;i++){
    const {x,y,r:half}=pts[i];
    if(i<next||x<0||x>g.w||half<2)continue;
    const width=min(half*1.48,23);
    if(kit.clear(x-width/2,y-width,width,width,7)){
      kit.art(c,half>12?'NATURE_04':'NATURE_07',x,y+half*.18,width,{shadow:true});
      kit.art(c,'NATURE_10',x-width*.27,y+half*.4,width*.78);
    }
    if(kit.clear(x-6,y+half-4,12,7,4))kit.art(c,'WATER_02',x,y+half,16);
    next=i+floor((g.w>650?3:7)+r()*5);
  }
}
function reserveVariant(f){
  const {g}=f;
  if(g.variant==='island')f.islet=tidalIslet(f);
  if(g.variant==='fork')f.fork=distributary(f);
}
function clearChannel(f){
  const {g,c,sea,bank,kit}=f;
  for(const side of [-1,1]){
    const strip=f.strip(side,-(sea?12:8));
    c.setLineDash([14,21,16,36,29,27]);
    stroke(c,path(strip),'#e4ffff78',.76);
    c.setLineDash([]);
    for(let x=19+(side+1)*21;x<g.w-7;x+=61){
      const y=bank(x,side,sea?-13:-9);
      if(!available(f,plot(f,'WATERFRONT_03',x,y,6.5),5))continue;
      if(sea){
        kit.art(c,'WATER_07',x,y+3,15);
        kit.art(c,'WATERFRONT_03',x,y,6.4,{shadow:true});
      }else{
        kit.art(c,'CANAL_04',x,bank(x,side,3.6),5.4,{shadow:true});
      }
    }
  }
}

function quayFurniture(f){
  const {g,c,kit,sea,bank}=f;
  const r=kit.rng(g.seed^0x7af0629b);
  const palette=sea?
    ['#385c54a6','#8d7861','#c1a581','#e9d4a4','#fff0c9']:
    ['#41544ea0','#845845','#ab7757','#d3a57d','#f8dea8'];
  // Preserve untouched natural shoreline between developed sites. Only the
  // streets attached to an actual berth, lock landing or market get walls.
  const anchors=f.jetties.map(p=>({x:p.x,side:p.side,w:sea?21:17,boat:p}));
  for(const p of [f.dock,f.market,f.gatehouse,f.tower]){
    if(!p||abs(p.y-bank(p.x,p.side))>p.w*1.12)continue;
    anchors.push({x:p.x+(p.inlet?p.w*.25:0),side:p.side,w:sea?p.w*.34:p.w*.30});
  }
  const wetEdges=g.edges.filter(e=>e.cross&&e.kind!=='secret');
  for(const {x,side,w,boat} of anchors){
    const l=max(1,x-w),u=min(g.w-1,x+w);
    const safe=g.w>300&& !wetEdges.some(e=>e.points.some(([p,q])=>
      abs(x-p)<w+7&&abs(bank(p,side)-q)<11));
    if(!safe||l+8>=u)continue;
    const section=off=>{
      const points=[];
      for(let z=l;z<u;z+=3)points.push([z,bank(z,side,off)]);
      points.push([u,bank(u,side,off)]);
      return points;
    };
    const edge=section(-.4),low=section(-4.4),high=section(sea?9:7.7),lake=path([...low,...edge.slice().reverse()],true);
    c.save();c.translate(1.1,2.6);stroke(c,path(low),palette[0],5.3);c.restore();
    fill(c,lake,ramp(c,l,edge[0][1],u,low.at(-1)[1],palette.slice(1,3).reverse()));
    const cap=path([...edge,...high.slice().reverse()],true);
    const base=sea?palette[3]:palette[2];
    fill(c,cap,base);
    grain(f,cap,'ROAD_04',sea?.48:.56,51);
    stroke(c,path(high),palette[1],1.15);
    stroke(c,path(edge),palette[4],1.32);
    for(let q=l+3;q<u-1;q+=4.6+r()*3){
      const y=bank(q,side,-.5),v=bank(q,side,-4.1);
      stroke(c,path([[q,y],[q+.6,v]]),palette[1],.68);
      if(r()<.37)oval(c,q+.9,bank(q,side,-5)-.15,1.4,.36,'#f5ffe38f');
    }
    if(boat){
      const sy=bank(x,side),angle=atan2(bank(x+3,side)-bank(x-3,side),6);
      // A short articulated landing between the wood deck and stone cap
      // covers the varying shore gap without detaching the sprite.
      steps(c,x,sy+side*6,boat.w*.37,-side*12.6,angle,true);
      for(const offset of [-boat.w*.17,boat.w*.17]){
        const q=x+offset;
        oval(c,q+1,bank(q,side,-6),1.6,.75,'#1c625eb0',angle);
        stroke(c,path([[q,bank(q,side,-6)],[q,bank(q,side,1.2)]]),'#5d493c',1.75);
        stroke(c,path([[q-.51,bank(q,side,-5)],[q-.51,bank(q,side,1.4)]]),'#ddaf7f',.6);
      }
      const pole=plot(f,sea?'CANAL_04':'PROP_03',x+(side===1?-w*.72:w*.72),bank(x,side,6),sea?5.5:6.6);
      if(available(f,pole,.1))f.plots.push({...pole,small:true});
    }
  }
}
function surface(f){
  const {g,c,sea,kit,water,strip,bank}=f, r=kit.rng(g.seed+3);
  c.save();c.clip(water);
  c.fillStyle=sea?'#197da6':'#31867a';c.fillRect(-1,-1,g.w+2,g.h+2);
  for(let i=0;i<g.w*.145;i++){
    const x=g.w*r();
    brush(f,x,bank(x,-1)+r()*(bank(x,1)-bank(x,-1)),50+r()*87,15+r()*43,-.21,
      pick(r,sea?['#1ca9a43d','#25cdeb42','#09659945']:['#649d5f4e','#0d767248','#76b2815b']),r);
  }
  const mid=path(g.spine);
  for(let k=18;k>0;k--)stroke(c,mid,sea?'#00519709':'#005b6e09',k*(sea?6:3.7));
  for(const side of [-1,1]){
    const edge=path(strip(side));
    for(let k=21;k>0;k--){
      stroke(c,edge,sea?(k>7?'#a8f6c21b':'#fffac022'):'#cbffbd0d',k*(sea?3.4:2));
    }
  }
  texture(f,sea?'GROUND_07':'GROUND_08',158,.56,'overlay',.72);
  texture(f,'GROUND_08',121,sea?.57:.18,'overlay',.56);
  for(let i=0;i<g.w*(sea?3:1.9);i++){
    const x=r()*g.w,y=bank(x,-1)+(bank(x,1)-bank(x,-1))*r();
    oval(c,x,y,.4+r()**2*6,.24+r()*.52,r()>.32?'#e1fffd50':'#154b7d28',r()*.15-.07);
  }
  for(let i=0;i<g.w*.74;i++){
    const x=g.w*.39+(r()+r()+r()-1.5)*g.w*.27;
    const y=bank(x,-1)+(bank(x,1)-bank(x,-1))*r();
    c.globalAlpha=.23+r()*.64;
    oval(c,x,y,.45+r()**2*3.9,.28+r()*.44,'#fffde4',-.03);
  }
  c.globalAlpha=1;
  for(const side of [-1,1]){
    const edge=path(strip(side));
    if(sea){
      stroke(c,edge,'#fff63938',5);
      for(let k=0;k<3;k++){
        const surf=path(g.spine.map(([x])=>[x,bank(x,side,-3-k*6+sin(x*.11+side+k)*1.7)]));
        c.setLineDash(k===0?[18,1,7,2,36,8]:[7,5,16,14,21,17]);
        stroke(c,surf,k===0?'#fffedfae':'#efffff7d',k===0?1.5:.76);
        c.setLineDash([]);
      }
      for(let i=0;i<g.w*.57;i++){
        const x=r()*g.w;
        oval(c,x,bank(x,side,-r()*4),.45+r()**2*3,.31+r()*.62,'#ffffffb2');
      }
    }else{
      stroke(c,edge,'#0a5a5855',side===-1?20:8);
      stroke(c,edge,'#145963a0',7);
      if(side===-1){
        stroke(c,edge,'#885440',7);
        stroke(c,edge,'#b27d5f',4);
        stroke(c,edge,'#fceacb',1.4);
      }
      stroke(c,path(strip(side,side===1?-1:-4)),'#ecffe2aa',.88);
    }
  }
  c.restore();
}

function crossing(f,e){
  const points=e.points;
  const wet=([x,y])=>y>f.bank(x,-1,9)&&y<f.bank(x,1,9);
  let l=points.findIndex(wet),r=points.findLastIndex(wet);
  if(l<0||r-l<4)return;
  const b=track(points.slice(l,r+1));
  if(e.kind==='ferry'){
    const {c,kit}=f;
    for(const s of [6,b.length-6]){
      const p=b.at(s);
      kit.art(c,'WATER_04',p.x,p.y,25,{anchorY:.48,shadow:true});
    }
    for(let s=18;s<b.length-12;s+=19){
      const [x,y]=cross(b.at(s),6);
      oval(c,x,y+1,4,1,'#fffcd3');
      kit.art(c,'WATERFRONT_03',x,y,4.4);
    }
    return;
  }
  bridge(f.c,f,b,e.kind);
}
function track(points) {
  let length=0;
  const knots=points.map(([x,y],i)=>{
    if(i)length+=hypot(x-points[i-1][0],y-points[i-1][1]);
    const a=points[max(0,i-1)],b=points[min(i+1,points.length-1)];
    return {x,y,s:length,angle:Math.atan2(b[1]-a[1],b[0]-a[0])};
  });
  function at(s){
    let lo=0,hi=knots.length-1;
    while(hi-lo>1) {
      const m=(lo+hi)>>1;
      if(knots[m].s>s)hi=m;else lo=m;
    }
    const a=knots[lo],b=knots[hi],q=max(0,min(1,(s-a.s)/(b.s-a.s)));
    return {x:a.x+q*(b.x-a.x),y:a.y+q*(b.y-a.y),s,angle:a.angle+q*(b.angle-a.angle)};
  }
  return {knots,at,length};
}
function cross(p,d){return [p.x-sin(p.angle)*d,p.y+cos(p.angle)*d]}
function railing(p,side,t,high,outer=6.65){
  const rise=high*sin(Math.PI*t);
  const d=.42+max(0,side*cos(p.angle)*.55-.16);
  const q=cross(p,side*(outer+rise*d));
  q[1]-=rise*.55;
  return q;
}

function bridge(c,f,b,kind){
  const arch=kind!=='gate';
  const line=stroke;
  const span=path(b.knots.map(p=>[p.x,p.y]));
  const section=(side,lift=0)=>path(b.knots.map((p,j)=>railing(p,side,j/(b.knots.length-1),lift)));
  const ends=[b.at(0),b.at(b.length)];
  c.save();
  c.lineCap='butt';
  // The projected underside falls towards the lower right.
  c.save();
  c.clip(f.water);
  for(const [dx,dy,sw,color] of [[10,13,18,'#135b6b33'],[7,8,17,'#14516559'],[5,6,16,'#14556677']]){
    c.save();c.translate(dx,dy);line(c,span,color,sw);c.restore();
  }
  c.restore();
  for(const t of [.17,.83]) {
    const p=b.at(b.length*t);
    for (const side of [-1,1]){
      const [x,y]=cross(p,side*6.6);
      oval(c,x+3,y+8,6.5,2.4,'#176a6eb0');
      oval(c,x+2.1,y+8,5.9,2,'#f5ffe5da');
      for(let j=6;j>=0;j-=2){
        oval(c,x+j*.32,y+j,5.2,2.9,'#967456');
        oval(c,x+j*.32,y+j-.8,5,2.3,'#dec099');
      }
    }
  }
  c.save();c.clip(f.water);
  for(let y=5;y>0;y--) {
    c.save();c.translate(y*.4,y);
    line(c,span,y===5?'#98654a':y===3?'#cf996c':'#bc815f',14.5);
    c.restore();
  }
  c.restore();
  // Match the adjoining outer edge, dressed stone pavement and apricot deck.
  line(c,span,'#986847',14);
  line(c,span,'#d0b593',12.6);
  line(c,span,'#9d7054',10.3);
  line(c,span,'#d6b381',9.5);
  for(let t=1;t<b.length;t+=4.2){
    const p=b.at(t);
    line(c,path([cross(p,-6.4),cross(p,6.4)]),'#b8704140',.55);
  }
  const coastR11=arch&&f.sea&&f.g.scaleEdition===true;
  const trim=arch?(coastR11?'#957447':'#d84b30'):'#24666a';
  const sun=arch?(coastR11?'#d7b58c':'#ff9864'):'#6eae9b';
  const edge=arch?(coastR11?'#644733':'#853e37'):'#184b50';
  c.lineCap='round';
  for(const side of [-1,1]){
    const base=section(side);
    line(c,base,edge,2.8);
    line(c,base,sun,1.7);
    const high=arch?(coastR11?5.25:f.sea?15:8):5;
    const top=section(side,high);
    c.save();c.translate(1,1.8);line(c,top,'#854b343f',2.6);c.restore();
    const n=Math.ceil(b.length/(arch?11:9));
    let prev;
    for(let j=0;j<=n;j++){
      const t=j/n,p=b.at(b.length*t);
      const a=cross(p,side*6.65),v=railing(p,side,t,high);
      line(c,path([a,v]),trim,1.8);
      if(arch&&prev)line(c,path(j%2?[prev.a,v]:[prev.v,a]),trim,1.25);
      prev={a,v};
    }
    line(c,top,edge,2.8);line(c,top,trim,2);
    c.save();c.translate(-.35,-.8);line(c,top,sun,.84);c.restore();
    for(const p of ends) {
      const [x,y]=cross(p,side*6.6);
      oval(c,x+1,y+1,3.5,2.1,'#96684670');
      c.fillStyle='#aa815d';c.fillRect(x-2.1,y-4.2,4.6,5);
      c.fillStyle='#ebce98';c.fillRect(x-2,y-4,3.1,4);
      oval(c,x,y-4.2,2.9,1.6,'#ffebc3');
      oval(c,x,y-5,1.4,1.3,trim);
    }
  }
  if(!arch){
    const p=b.at(b.length*.47);
    c.save();c.translate(p.x,p.y);c.rotate(p.angle-PI/2);
    f.kit.art(c,'CANAL_03',0,0,42,{anchorY:.58,shadow:true});
    for(const side of [-1,1]){
      const x=side*18;
      f.kit.art(c,side===1?'CANAL_01':'CANAL_02',x,0,8.2,{anchorY:.52,shadow:true});
      f.kit.art(c,'CANAL_04',x-1,-7,7,{shadow:true});
      f.kit.art(c,'WATER_07',x+side*7,13,22,{alpha:.75});
      oval(c,x,13.5,2.8,2.8,'#5d4d36');
      oval(c,x,13.5,2.2,2.2,'#efcf8f');
      oval(c,x,13.5,1.6,1.6,'#373e40');
      oval(c,x,13.5,.79,.79,'#ffdf6b');
    }
    c.restore();
  }
  c.restore();
}

function groves(f){
  const {g,c,sea,bank,kit}=f;
  const rand=kit.rng(g.seed^681);
  const colors=sea?['NATURE_01','NATURE_04','NATURE_02','NATURE_01','NATURE_01']:['NATURE_02','NATURE_01','NATURE_03','NATURE_05'];
  const foliage=[];
  const density=g.w*g.h/328000;
  const candidates=[];
  const towns=f.plots.filter(p=>p.main||p.house);
  for(let i=0;i<(sea?52:29)*density;i++){
    const x=rand()*g.w,y=rand()*g.h;
    if(y>bank(x,-1,12)&&y<bank(x,1,12))continue;
    const distance=min(...towns.map(q=>hypot(q.x-x,q.y-y)),150);
    candidates.push({x,y,score:distance*.6+rand()*27});
  }
  const hubs=[];
  for(const {x,y} of candidates.sort((a,b)=>b.score-a.score)){
    if(hubs.some(a=>hypot(a.x-x,a.y-y)<62))continue;
    hubs.push({x,y});
    if(hubs.length>(sea?10:6)*density)break;
  }
  c.save();c.clip(f.land,'evenodd');
  for(const {x,y} of hubs){
    const spread=sea?46+rand()*36:34+rand()*17;
    const base=pick(rand,colors);
    const rot=rand()*1.3-1.1;
    for(let i=0;i<(sea?112:61);i++){
      const u=(rand()-.5)*spread*2.1, v=(rand()-.5)*spread*1.2;
      const a=x+cos(rot)*u-sin(rot)*v,b=y+sin(rot)*u+cos(rot)*v;
      const index=rand(), id=index<.36?base:index<.82?pick(rand,colors):'NATURE_07';
      const w=id==='NATURE_03'?8+rand()*4:id==='NATURE_07'?15+rand()*17:15+rand()*20;
      const p=plot(f,id,a,b,w,{tree:true});
      if(!inland(f,p,5)||!kit.clear(p.l,p.t,p.w,p.h,.6))continue;
      if(foliage.some(q=>hypot(q.x-a,q.y-b)<(w+q.w)*.285))continue;
      if(f.plots.some(q=>a>q.l-w*.28&&a<q.r+w*.28&&b>q.t+1&&p.t<q.y-2))continue;
      if(f.streets.some(q=>abs(q[0]-a)<w*.25&&abs(q[1]-b)<4))continue;
      foliage.push(p);
    }
  }
  for(const p of foliage){
    kit.art(c,'NATURE_11',p.x+4,p.y+6,p.w*1.23,{alpha:.44,flip:sin(p.y)>0});
  }
  c.restore();
  f.plots.push(...foliage);
  for(const p of towns){
    const id=pick(rand,['NATURE_07','NATURE_10','NATURE_08']);
    const q=plot(f,id,p.x+(rand()>.5?1:-1)*p.w*.58,p.y+2,11+rand()*11,{small:true});
    if(available(f,q,.1)&&inland(f,q,7))f.plots.push(q);
  }
  for(const side of [-1,1])for(let x=0;x<g.w;x+=sea?7+rand()*13:21+rand()*21){
    const y=bank(x,side);
    const id=sea?pick(rand,['WATER_02','MOUNTAIN_03','WATER_01']):pick(rand,['WATER_03','CANAL_04','PROP_03']);
    let item=plot(f,id,x,y+3,sea?17+rand()*19:id==='PROP_03'?4:id==='CANAL_04'?6:12,{coast:true});
    if(!sea)item=plot(f,id,x,y+side*(id==='WATER_03'?-7:5),item.w,{coast:true});
    if(sea&&sin(x*.048+g.seed)<-.6&&side===1)item=plot(f,'parasol',x,y+17,16,{height:18,coast:true});
    if(available(f,item,1.6))f.plots.push(item);
  }
}
function village(f){
  const {g,c,kit,sea}=f;
  c.save();c.clip(f.land,'evenodd');
  for(const p of f.plots){
    const {x,y,w}=p;
    if(p.inlet||p.quay||(!p.house&&!p.main)||p.id==='B11')continue;
    if(p.frontage)continue;
    if(p.house){
      kit.art(c,'NATURE_11',x,y+3,w*1.21,{alpha:.76});continue;
    }
    const a=p.house?w*.63:w*.54;
    const rise=p.house?4:8;
    const land=path([[x-a-3,y-4],[x-a+1,y-w*.33],[x+a-4,y-w*.29],[x+a+1,y],[x+a-6,y+rise],[x-a+6,y+rise]],true);
    const color=p.house?'#ab9b5d':'#ad8863';
    stroke(c,land,color,2.5);
    fill(c,land,p.house?'#c6b881':'#d4aa78');
    c.save();c.clip(land);texture(f,p.main?'ROAD_04':'GROUND_04',106,.47);c.restore();
  }
  c.restore();
}
// Original architecture for the two working towns. Planes get one sun
// direction (upper left); roof eaves and side walls, not drop shadows alone,
// establish height. Both buildings share the reserved market footprint.
function workingRoof(c,x,y,w,h,tones){
  const d=h*.44,rise=h*.39;
  const L=x-w*.5,R=x+w*.5,F=y,T=y-h;
  const seam=(lx,ly,rx,ry,shade,n)=>stroke(c,path([[lx,ly],[rx,ry]]),shade,n);
  const front=path([[L,F-d],[R,F-d],[R,F],[L,F]],true);
  const side=path([[R,F-d],[R+rise,F-d-rise*.58],[R+rise,F-rise*.58],[R,F]],true);
  fill(c,side,ramp(c,R,F,R+rise,F-d,['#856d60',tones[2], '#685b51']));
  fill(c,front,ramp(c,L,F-d,R,F,[tones[0],tones[1],tones[2]]));
  const tile=path([[L-1.3,F-d],[L+rise,T],[R+rise,T],[R+1.5,F-d]],true);
  const westRoof=path([[L-1.3,F-d],[L+rise,T],[L-1.5+rise,T+3.7],[L-3.2,F-d+3.1]],true);
  fill(c,tile,ramp(c,L,T,L,F-d,[tones[3],tones[4],tones[5]]));
  fill(c,westRoof,tones[5]);
  c.save();c.clip(tile);
  for(let i=1;i<6;i++){
    const t=i/6,y0=T+(F-d-T)*t;
    seam(L+rise*(1-t)-1,y0,R+rise*(1-t)+1,y0+.27,tones[5],.61);
    seam(L+rise*(1-t)-1,y0-.52,R+rise*(1-t)+1,y0-.29,tones[3],.47);
    for(let j=1;j<w/4;j++){
      const cx=L+rise*(1-t)+4*j+(i%2)*1.71;
      seam(cx,y0-.14,cx-1,y0+1.72,tones[5],.40);
    }
  }
  c.restore();
  seam(L-1,F-d,R+1,F-d,'#6f473ea6',1.55);
  seam(L+.1,F-d+.76,R-.9,F-d+.76,'#836c5461',1.32);
  seam(L+rise,T-.1,R+rise,T-.1,tones[3],1.25);
  seam(L,F-.54,R,F-.48,'#6f654b8a',.73);
  return {L,R,F,T,d,side,front};
}
function oldFishHall(f,p){
  const {c,kit}=f,{x,y,w,h}=p,scale=min(w/100,h/55);
  c.save();c.translate(x,y);c.scale(scale,scale);
  wash(c,8,-3,51,19,'#303a396e');
  fill(c,path([[-49,-13],[46,-13],[51,-2],[48,5],[-41,5],[-49,2]],true),
    ramp(c,0,-10,0,5,['#d9c6a1','#b2a184','#827869']));
  stroke(c,path([[-46,1],[-40,4],[47,4]]),'#fcdfab',1.10);
  const lime=['#faf1ce','#e6cb9f','#b39578','#eea16a','#c66649','#983d38'];
  const painted=['#ead2a2','#d3b68b','#a68369','#8ea7a2','#708e90','#486975'];
  workingRoof(c,24,-4,43,34,painted);
  workingRoof(c,-14,-4,52,42,lime);
  c.save();
  for(let i=0;i<4;i++){
    const x0=-32+12.7*i;
    // Painted narrow semicircular warehouse bays sit under the same eave.
    const bay=new Path2D();bay.moveTo(x0-4,-5);bay.lineTo(x0-4,-12.8);
    bay.quadraticCurveTo(x0,-19.9,x0+4,-12.8);bay.lineTo(x0+4,-5);bay.closePath();
    fill(c,bay,ramp(c,x0,-17,x0,-4,['#304c50','#527176','#8b765d']));
    stroke(c,bay,'#b67856',.72);
    stroke(c,path([[x0-.6,-13],[x0-.6,-5]]),'#8cafaa',.52);
    if(i===0||i===2)stroke(c,path([[x0-2,-10],[x0+2,-10]]),'#b8b2a0',.85);
  }
  c.restore();
  const awning=path([[-40,-13],[9.6,-13],[13,-8],[-37,-8]],true);
  fill(c,awning,'#a64f43');
  c.save();c.clip(awning);
  for(let i=-41;i<14;i+=6.4)stroke(c,path([[i,-14],[i+3.1,-7.4]]),'#f6d6ad',2.22);
  c.restore();
  stroke(c,path([[-37,-8],[13,-8]]),'#783c32',.8);
  for(const q of [-36,11.4])stroke(c,path([[q,-8],[q,-1]]),'#7b6750',.85);
  for(let i=0;i<5;i++){
    const q=20+6.0*i,v=-5.1+(i%2)*2.0;
    fill(c,path([[q-2,v],[q+2.1,v],[q+3,v-3.5],[q-.8,v-4]],true),
      i%3?'#8b6142':'#65756e');
    stroke(c,path([[q-.8,v-4],[q+3,v-3.5]]),'#dac693',.63);
  }
  oval(c,16,-3.2,2.8,1.9,'#73563e');
  oval(c,16,-3.78,2.15,1.11,'#c0a46e');
  stroke(c,path([[-45,4],[-29,4],[-28,7],[-45,7]]),'#7b745e',.9);
  c.restore();
}
function lockGardenHall(f,p){
  const {c}=f,{x,y,w,h}=p,scale=min(w/100,h/51);
  c.save();c.translate(x,y);c.scale(scale,scale);
  wash(c,10,-5,46,15,'#303c316c');
  const base=path([[-42,-12],[43,-12],[45,3],[37,6],[-45,4]],true);
  fill(c,base,ramp(c,0,-12,0,6,['#cfb28c','#b28f6c','#8b765b']));
  stroke(c,path([[-43,2],[37,4],[44,2]]),'#eadbab',.88);
  workingRoof(c,-15,-4,54,41,['#edcda6','#bd805e','#9c634e','#c58c68','#995d50','#814c47']);
  for(let brick=0;brick<4;brick++)for(let col=0;col<9;col++){
    const dx=-39+col*5.2+(brick%2)*2,dy=-10-brick*2.8;
    stroke(c,path([[dx,dy],[dx+3.9,dy-.23]]),brick%2===0?'#f1cd9a8a':'#72514360',.46);
  }
  for(const q of [-29,-16,.8]){
    const g=new Path2D();g.moveTo(q-2.8,-4.5);g.lineTo(q-2.8,-12);
    g.quadraticCurveTo(q,-16,q+2.8,-12);g.lineTo(q+2.8,-4.5);g.closePath();
    fill(c,g,ramp(c,q,-14,q,-4,['#355959','#52766d','#4a513f']));
    stroke(c,g,'#edc392',.76);
    stroke(c,path([[q,-12.5],[q,-4.7]]),'#a7ad87',.57);
  }
  const green=workingRoof(c,23,-1,38,27,['#9cafa0','#718f80','#657d72','#d4e1c1','#91b6a3','#638778']);
  c.save();c.clip(green.front);
  for(let i=0;i<7;i++){
    const dx=green.L+i*5.4;
    c.fillStyle=i%3?'#aaC4a2':'#e7e0bd';c.fillRect(dx+.55,green.F-9.3,4.65,7.2);
    stroke(c,path([[dx+.58,green.F-9],[dx+.58,green.F-.8]]),'#506e63',.77);
    stroke(c,path([[dx+4.45,green.F-8.7],[dx+1.1,green.F-2.1]]),'#ebf2d9a5',.62);
  }
  stroke(c,path([[green.L,green.F-4.8],[green.R,green.F-4.8]]),'#688177',.81);
  c.restore();
  for(let i=0;i<5;i++){
    const dx=12+i*6.8;
    const y2=4-i*.33;
    oval(c,dx+.8,y2+1,3,1.6,'#755e426a');
    oval(c,dx,y2+.3,2.7,1.45,i%2?'#46654e':'#74845a');
    oval(c,dx-.5,y2-.52,1.65,1.0,i%2?'#83a065':'#aab475');
  }
  steps(c,-20,-1.3,11,7.9,-.10);
  c.restore();
}
function paintedMarket(f,p){
  const {c,sea}=f,image=wharfStructures[sea?'fish-hall':'lock-garden'];
  if(!image?.naturalWidth)return false;
  const ratio=image.naturalHeight/image.naturalWidth;
  // Exactly the same proven protected footprint as the stock marketplace.
  const w=min(p.w,(p.h-1)/ratio),h=w*ratio;
  if(w<25)return false;
  const {x,y}=p;
  c.save();
  wash(c,x+w*.15,y+2,w*.56,w*.17,'#303e426b');
  stroke(c,path([[x-w*.44,y-1],[x+w*.42,y-1]]),'#4d433063',1.6);
  c.drawImage(image,x-w*.5,y-h,w,h);
  c.restore();
  return true;
}
function inlandLookout(f,p){
  const {c,kit}=f,{x,y,w,h}=p;
  const flank=p.station?.x<x?1:-1;
  // The access lane already reaches this site. Keep its approach open.
  kit.art(c,'NATURE_11',x,y,w);
  kit.art(c,'NATURE_04',x+flank*w*.31,y-w*.13,w*.37,{shadow:true});
  // The coastal illustration includes a blue waterline below its rock shelf.
  c.save();
  c.beginPath();c.rect(x-w*.5,y-h,w,h*.876);c.clip();
  kit.art(c,'B11',x,y,w,{shadow:true});
  c.restore();
  kit.art(c,'NATURE_12',x+flank*w*.21,y,w*.53,{shadow:true});
  kit.art(c,'NATURE_12',x-flank*w*.22,y-w*.045,w*.42,{flip:true,shadow:true});
  kit.art(c,'NATURE_07',x+flank*w*.34,y-w*.01,w*.29);
}
function town(f){
  const {g,c,kit,sea}=f;
  const caps=sceneObjectBudget(g), usage={groves:0,furniture:0,structures:0};
  // Big silhouettes, the working lock and rows stay; trim individual dressing,
  // not the clusters that explain why a canal street is here.
  const allowed=new Set();
  const category=p=>p.house?'structures':p.tree?'groves':p.small||p.coast?'furniture':'';
  if(caps)for(const p of f.plots.slice().sort((a,b)=>b.w-a.w||a.x-b.x)){
    if(p.hiddenInBlock||p.canopy||p.frontageBlock||p.main||p===f.market)continue;
    const k=category(p);if(k&&usage[k]<caps[k]){allowed.add(p);usage[k]++;}
  }
  for(const p of f.plots.slice().sort((a,b)=>a.y-b.y)){
    const {id,x,y,w}=p;
    if(p.hiddenInBlock)continue;
    if(caps&&!p.canopy&&!p.frontageBlock&&!p.main&&p!==f.market&&category(p)&&!allowed.has(p))continue;
    if(p.canopy){
      wash(c,x+w*.08,y-p.h*.21,w*.61,p.h*.36,'#4e654272');
      c.drawImage(p.image,p.l,p.t,w,p.h);continue;
    }
    if(id==='ward'){ c.drawImage(p.image,p.l,p.t,w,p.h);continue; }
    if(p.frontageBlock){
      wash(c,x+w*.075,y+1.1,w*.55,w*.096,'#42463775');
      c.drawImage(p.image,p.l,p.t,w,p.h);continue;
    }
    if(['islet','inlet','LINER','commons'].includes(id))continue;
    if(id==='parasol'){parasol(f,p);continue}
    if(id==='MILL')garden(f,p);
    if(id==='B11'&&p.side*(y-f.bank(x,p.side))>max(46,w)){
      inlandLookout(f,p);continue;
    }
    if(p.launch||id==='WATER_04'||id==='B11')kit.art(c,'WATER_07',x,y+3,w*1.03,{alpha:.62});
    if(id==='B11'){
      kit.art(c,'MOUNTAIN_03',x,y+3,w*1.17,{shadow:true});
      kit.art(c,'WATER_02',x-w*.21,y+4,w*.74);
    }
    if(p.tree)wash(c,x+4,y+2,w*.61,w*.26,'#30442e45');
    if(p===f.market && w>=28){
      if(!paintedMarket(f,p)){
        if(sea)oldFishHall(f,p);else lockGardenHall(f,p);
      }
    }else kit.art(c,id,x,y,w,{shadow:!p.small,flip:p.tree&&sin(x+y)<0});
    if(id==='WATER_04')kit.art(c,sea?'WATERFRONT_02':'CANAL_04',x+w*.30,y-.3*w,6.5,{shadow:true});
    if(p.house&&sin(y*3)>.44)kit.art(c,'NATURE_08',x+w*.3,y+2,w*.41);
  }
}

function garden(f,p){
  const {c}=f,r=f.kit.rng(f.g.seed+72), w=p.w;
  c.save();c.translate(p.x,p.y);
  wash(c,0,-4,.68*w,.3*w,'#416131cc');
  const colors=f.sea?['#ffc916','#f85731','#fff4cd','#f9869f']:['#a0a475','#9a9062'];
  for(const side of [-1,1])for(let i=0;i<colors.length;i++){
    const flowers=[];
    for(let j=0;j<15;j++){
      const u=j/14;
      flowers.push([side*(.09+.36*u)*w, w*(.003+.035*i-.057*u*u+.012*r())]);
    }
    stroke(c,path(flowers),'#658f23',w*.045);
    for(const [x,y] of flowers){
      oval(c,x+.6,y+.4,w*.015,w*.016,'#58611e');
      oval(c,x,y-1.1,w*.012,w*.015,colors[i]);
      oval(c,x-.5,y-1.6,w*.006,w*.006,r()<.62?'#fff7bb':'#fc7a24');
    }
  }
  c.restore();
}
function parasol(f,p){
  const {c}=f,{x,y}=p;
  c.save();c.translate(x,y);
  const stripe=sin(x*y)>.1?'#e94730':'#2e9cc4';
  oval(c,2,0,7,2.6,'#65583f5a');
  stroke(c,path([[0,0],[0,-10]]),'#8f5929',1.2);
  stroke(c,path([[-.4,-1],[-.4,-10]]),'#fff3cb',.56);
  for(let i=0;i<10;i++){
    const a=PI*i/5,b=a+PI/5;
    const shade=path([[0,-13],[7.7*cos(a),-9+sin(a)*3.3],[7.7*cos(b),-9+sin(b)*3.3]],true);
    fill(c,shade,i%2===0?'#fffbd7':stripe);
    stroke(c,shade,'#ad3b232b',.5);
    if(i<5)stroke(c,path([[7.7*cos(a),-8+sin(a)*3.3],[7.7*cos(b),-8+sin(b)*3.3]]),i%2===0?'#ffeabe':stripe,1.4);
  }
  oval(c,0,-13,.77,.72,'#fcb647');c.restore();
}
function sail(c,f,t){
  const {start,length,w,mid}=f.barge;
  const x=start+length*.5+(length-w-6)*.37*sin(t*.094-.53);
  const y=mid(x)+2.7+.4*sin(t*1.3);
  c.save();c.translate(x,y);c.rotate(.036*sin(t));
  wash(c,0,2,w*.73,5.2,'#015770cc');
  for(const side of [-1,1]){
    const wake=new Path2D();wake.moveTo(w*.35,0);
    wake.quadraticCurveTo(0,side*2,-w*.66,side*4.1);
    stroke(c,wake,'#e5ffef6b',2.7);stroke(c,wake,'#fffacc',.7);
  }
  f.kit.art(c,'WATER_05',0,1,w,{anchorY:.5});
  stroke(c,path([[0,1],[0,-w*.72]]),'#805135',1.1);
  const mainsail=new Path2D();mainsail.moveTo(-1,-w*.69);mainsail.quadraticCurveTo(-w*.34,-w*.44,-w*.37,-2);mainsail.lineTo(-1,-3);mainsail.closePath();
  fill(c,mainsail,ramp(c,-w*.32,-4,-1,-9,['#ffffe9','#ffecac']));
  stroke(c,mainsail,'#f0ab56',.56);
  const jib=path([[1,-w*.59],[w*.42,-5],[1,-3]],true);
  fill(c,jib,ramp(c,2,0,w*.4,-17,['#f37e37','#e64325']));stroke(c,jib,'#fff4d8',.7);
  fill(c,path([[0,-w*.75],[-7,-w*.69],[0,-w*.63]],true),'#e8542d');
  c.restore();
}

// The dry dock sits at the head of a short, sheltered basin. Its mouth meets
// the real coast; the navigable street above it is retained as a low viaduct.
function inlet(f){
  const {c,dock:p}=f;
  if(p?.quay){
    const {x,y,w}=p;
    const flap=path([[x-w*.18,y-w*.3],[x+w*.45,y-w*.36],[x+w*.55,y+w*.18],[x-w*.06,y+w*.22]],true);
    stroke(c,flap,'#74583e',3.6);fill(c,flap,'#d7b888');
    c.save();c.clip(flap);texture(f,'ROAD_04',66,.69);c.restore();
    return;
  }
  if(!p?.inlet)return;
  const wharf=path([[p.l+1,p.y-p.h*.4],[p.r+5,p.y-p.h*.41],[p.r+8,p.y-1],[p.x+8,p.y+12],[p.l+3,p.y+1]],true);
  stroke(c,wharf,'#645842',3);
  fill(c,wharf,'#bcab91');
  c.save();c.clip(wharf);texture(f,'ROAD_04',66,.8);c.restore();

  const x=p.x-p.w*.28, y=p.y-p.w*.28, w=p.w*.44;
  const wall=(side,k=0)=>x+side*(w/2+k);
  const end=(side,k=0)=>f.bank(wall(side,k),-1,-2);
  const left=wall(-1),right=wall(1);
  const channel=path([[left,end(-1)],[left,y],[right,y],[right,end(1)]]);
  const base=c.createLinearGradient(0,y,0,max(end(1),end(-1)));
  base.addColorStop(0,'#124c65');base.addColorStop(.64,'#199baa');base.addColorStop(1,'#a9f3d7');
  c.save();c.lineCap='butt';
  stroke(c,channel,'#87644a',10.7);stroke(c,channel,'#ffe9ba',8.6);
  stroke(c,channel,'#ae8260',5.2);stroke(c,channel,'#6c5e4e',2.2);
  fill(c,channel,base);c.restore();
  c.save();c.clip(channel);
  texture(f,'GROUND_08',121,.42,'overlay',.56);
  c.restore();
  const r=f.kit.rng(f.g.seed+91);
  for(const side of [-1,1]){
    const x=wall(side);
    stroke(c,path([[x-side*1.6,y+3],[x-side*1.6,end(side)]]),'#07566955',3.1);
    for(let row=y+2;row<end(side)-2;row+=4.7){
      stroke(c,path([[x,row],[x+side*4,row]]),'#6a564caf',.57);
      oval(c,x-side*3,row+1.2,1.36,.37,'#e7ffe4');
      oval(c,x-side*(4+r()*w*.38),row+2,2.3,.46,'#cbfff277');
    }
    if(end(side)-y>26){
      f.kit.art(c,'MOUNTAIN_03',x,end(side)+1,13);
      f.kit.art(c,'CANAL_04',x+side*1.6,end(side)-3,6);
    }
  }
  for(const e of f.g.edges){
    if(e.cross||e.kind==='secret')continue;
    const pts=e.points.filter(([u,v])=>u>=left-6&&u<=right+6&&v>y&&v<f.bank(u,-1));
    if(pts.length>2){
      c.save();c.lineCap='butt';c.lineJoin='round';
      c.save();c.translate(3.2,6);
      stroke(c,path(pts),'#113f4780',12.6);c.restore();
      c.save();c.translate(1,2.2);stroke(c,path(pts),'#66504b',12.7);c.restore();
      stroke(c,path(pts),'#997a67',12.4);stroke(c,path(pts),'#eed197',10.2);
      const b=track(pts);
      for(const q of [b.at(1),b.at(b.length-1)])for(const side of [-1,1]){
        const [x,y]=cross(q,side*5);
        c.fillStyle='#77573f';c.fillRect(x-1.7,y-1,3.4,3);
        c.fillStyle='#eddbae';c.fillRect(x-1.7,y-1.6,3.3,1.8);
      }
      c.restore();
    }
  }
}
function berth(f){
  const {g,bank}=f;
  let start=0,best;
  const mid=x=>(bank(x,-1)+bank(x,1))*.5;
  for(let x=2;x<=g.w;x+=3){
    const blocked=f.g.edges.some(e=>e.cross&&e.kind!=='secret'&&e.points.some(([u,v])=>
      abs(v-mid(x))<23&&abs(x-u)<(e.kind==='gate'?28:e.kind==='ferry'?12:23)));
    if(x+3>g.w||blocked||f.fork&&f.fork.pts.some(p=>abs(x-p.x)<10)||!available(f,plot(f,'WATER_07',x,mid(x)+10,4,{height:20}),9)){
      if(!best||best.length<x-start)best={start,length:x-start};
      start=x+3;
    }
  }
  if(!best||best.length<34)return;
  const w=min(f.sea?31:62,best.length*.68);
  return {...best,w,mid};
}
function barge(c,f,t){
  const {start,length,w,mid}=f.barge;
  const x=start+length*.5+(length-w-5)*.42*cos(t*.092+1.43);
  const y=mid(x)+.46*cos(t*1.4);
  const angle=atan2(mid(x+8)-mid(x-8),16)*.7;
  c.save();c.translate(x,y);c.rotate(angle);
  wash(c,w*.02,4,w*.69,w*.2,'#004b5cae');
  for(const side of [-1,1]){
    const wake=path([[-w*.5,3],[-w*.23,side*4+3],[w*.4,side*6+2],[w*.57,side*9]]);
    stroke(c,wake,'#e6fffd6b',2);stroke(c,wake,'#fffee0',.6);
  }
  f.kit.art(c,'CANAL_05',0,0,w,{anchorY:.5});
  for(let i=0;i<28;i++){
    const a=(i*.6211+t*.31)%1;
    oval(c,(-.45+a*.95)*w,6-a*2+.76*sin(i*5),.5+cos(i*27)**2*.73,.48,'#fffedba2');
  }
  c.restore();
}

function passenger(f,c,p,t){
  const {x,y,w}=p;
  c.save();c.translate(x,y+.48*sin(.86*t));c.scale(w/100,w/100);
  for(const side of [-1,1]){
    const washout=new Path2D();
    washout.moveTo(-47,0);washout.quadraticCurveTo(-30,side*5,13,-9+side*9);washout.lineTo(51,-14+side*11);
    stroke(c,washout,'#a7ffff85',6);
    stroke(c,washout,'#fffce3cb',1.2);
  }
  wash(c,0,-4,57,18,'#003858af');
  f.kit.art(c,'LINER',0,0,100);
  for(let i=0;i<95;i++){
    const a=(i*.61803+t*.29)%1;
    oval(c,-43+a*88,-a*13+sin(i*2.5+t)*1.91+1,.33+(1-a)*.84,.44,'#ffffffd0');
  }
  c.restore();
}
function animation(f){
  const {g,kit,hero}=f,r=kit.rng(g.seed+223);
  const stars=[];
  for(let i=0;i<g.w*.56;i++){
    const x=g.w*r(),y=f.bank(x,-1, -9)+(f.bank(x,1)-f.bank(x,-1)-18)*r();
    if(!available(f,plot(f,'WATER_07',x,y+1,6),7))continue;
    if(f.fork?.pts.some(p=>abs(x-p.x)<7&&abs(y-p.y)<p.r+5))continue;
    stars.push([x,y,r()**2*2.7+.32,1+r()*2,r()*tau]);
  }
  f.barge=berth(f);
  return (c,t)=>{
    for(const [x,y,size,rate,phase] of stars){
      const glow=(.5+.5*sin(t*rate+phase))**4;
      if(glow<.08)continue;
      c.globalAlpha=glow;
      oval(c,x,y,size*1.5,.49,'#fffede');
      if(size>1.64)oval(c,x,y,.51,size,'#fffed2');
    }
    c.globalAlpha=1;
    if(f.sea&&hero)passenger(f,c,hero,t);
    if(f.barge){
      if(f.sea)sail(c,f,t);else barge(c,f,t);
    }
  };
}
export function paint(c,g,kit){
  const sea=g.district==='waterfront';
  const f={c,g,kit,sea,plots:[],ways:[],streets:[],jetties:[],blocks:[],commons:[],wards:[],canopies:[],groundPatterns:new Map(),...shoreline(g,kit,sea)};
  c.save();
  try{
    c.lineJoin='round';c.lineCap='round';
    if(sea&&g.scaleEdition===true)return paintWorkingHarbor(f,{reserveVariant,upland,paintIslet,paintFork,waterfrontStreets,bridge,track,crossing});
    reserve(f);smallCraft(f);
    upland(f);alleys(f);planWards(f);neighborhoodRows(f);planCommons(f);terrainCanopies(f);groves(f);woodedSlopes(f);connectedFront(f);
    surface(f);waterfrontWalls(f);quayFurniture(f);
    if(g.variant==='channel')clearChannel(f);
    if(f.fork)paintFork(f);
    if(f.islet)paintIslet(f);
    quayNeighborhood(f);village(f);wardAprons(f);terraces(f);connectedYards(f);for(const common of f.commons)commonTop(f,common);
    inlet(f);waterfrontStreets(f);
    if(kit.paintBlocks){c.save();c.clip(f.land,'evenodd');kit.paintBlocks(c);c.restore();}
    town(f);
    for(const e of g.edges)if(e.cross&&e.kind!=='secret')crossing(f,e);
  } finally {c.restore()}
  return animation(f);
}
