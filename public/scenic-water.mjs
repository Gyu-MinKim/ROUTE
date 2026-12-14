// The two waterfronts share a continuous elevation profile. All geometry is in
// map units, so the quays, bridge decks and ripples survive the same camera.
const {sin, cos, abs, floor, sqrt, max, min, hypot, PI, atan2}=Math;
const tau=2*PI;
const clamp=(a,b,c)=>max(b,min(c,a));
const pick=(r,options)=>options[floor(r()*options.length)];
const stroke=(c,p,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke(p)};
const fill=(c,p,color)=>{c.fillStyle=color;c.fill(p)};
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

// Paint contiguous parcels and long, broken field boundaries in local coordinates.
function field(f,poly,type,r,angle){
  const {c}=f;
  const p=path(poly,true),colors=[
    ['#83ab4b','#bbca68','#617f36'],['#d8ad51','#ffdd83','#947533'],
    ['#a8bf52','#d5de79','#739436'],['#729745','#bed363','#4b692e'],
    ['#bc8c50','#dfad64','#86522f'],['#80b15e','#a9cf6b','#507540']
  ][type];
  c.save();c.translate(1.4,3);stroke(c,p,'#39512743',4);c.restore();
  fill(c,p,colors[0]);
  stroke(c,p,'#7c843c',1.8);
  stroke(c,p,'#d6c279',.75);
  c.save();c.clip(p);
  const x=poly.reduce((sum,a)=>sum+a[0],0)/poly.length;
  const y=poly.reduce((sum,a)=>sum+a[1],0)/poly.length;
  let span=0;
  for(const [u,v] of poly)span=max(span,abs(u-x)+abs(v-y));
  c.translate(x,y);c.rotate(angle);
  c.globalAlpha=.55;
  const step=type===0?9.3:4.7+r()*2;
  for(let i=-span;i<span;i+=step){
    const row=new Path2D();row.moveTo(-span,i);row.quadraticCurveTo(0,i+6,span,i+10);
    stroke(c,row,colors[2],type===0?.8:2.1);
    c.save();c.translate(-.72,-1.4);stroke(c,row,colors[1],1.4);c.restore();
  }
  c.restore();
}
function brush(f,x,y,w,h,angle,fillColor,r){
  const pts=[];
  for(let i=0;i<17;i++){
    const t=tau*i/17,u=w*cos(t)*(.76+r()*.27),v=h*sin(t)*(.73+r()*.33);
    pts.push([x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle)]);
  }
  fill(f.c,path(pts,true),fillColor);
}
function meadow(f){
  const {g,c,sea}=f,r=f.kit.rng(g.seed^18208);
  c.fillStyle=sea?'#a1bf69':'#96b74d';c.fillRect(-2,-2,g.w+4,g.h+4);
  const area=g.w*g.h/325000;
  for(let i=0;i<115*area;i++){
    const x=r()*g.w,y=r()*g.h;
    const hue=pick(r,sea?['#2754378c','#efd68465','#587b4570','#2d664972','#afcc709b']:['#aec14e74','#4779426a','#f1df8276']);
    wash(c,x,y,48+r()*137,31+r()*51,hue);
  }
  if(!sea){
    // Berm and ditches face the local direction of the waterway.
    for(const side of [-1,1]){
      const plotDepth=105+r()*42;
      const reach=(x,j)=>[x+side*j*23,f.bank(x+side*j*23,side,37+j*plotDepth+14*sin(x*.034+j*2))];
      for(let j=0;j<max(4,g.h/plotDepth);j++){
        for(let x=-250;x<g.w+170;){
          const next=x+47+r()*93;
          const poly=[reach(x,j),reach((x+next)*.5,j),reach(next,j),reach(next,j+1),reach((x+next)*.5,j+1),reach(x,j+1)];
          if(poly.some(a=>a[1]>-45&&a[1]<g.h+45)&&r()<.39)
            field(f,poly,pick(r,[0,1,1,2,2,3,4,5]),r,-.42+.53*(j%3));
          x=next;
        }
      }
    }
  }
  texture(f,'GROUND_02',247,.87,'overlay');
  texture(f,'GROUND_03',205,.44,'multiply');
  texture(f,'GROUND_04',131,.18,'overlay');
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
function streets(f){
  const {c,kit,sea,g}=f;
  c.save();c.clip(f.land,'evenodd');
  for(const a of f.ways){
    kit.road(c,path(a.pts),a.width);
  }
  c.restore();
}
function transit(f){
  const {g,c,sea,kit}=f;
  c.save();c.clip(f.land,'evenodd');
  for(const e of g.edges){
    if(e.kind==='secret')continue;
    const cut=e.kind==='shortcut',train=e.kind==='express';
    const wd=cut?3.1:train?6.5:e.cross?10.5:sea?7.2:6.3;
    c.save();c.globalAlpha=cut?.49:1;
    kit.road(c,e.d,wd);
    c.restore();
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

function strand(f){
  const {g,c,sea,kit,strip,bank}=f;
  for(const side of [-1,1]){
    const r=kit.rng(g.seed+(side>0?17:9));
    const wide=sea&&g.variant==='coast'&&side===1;
    const edge=path(strip(side)),promenade=path(strip(side,wide?29:sea?16:9));
    if(sea||wide){
      if(wide){
        stroke(c,edge,'#a1bf56',64);
        stroke(c,edge,'#ffe095',59);
        stroke(c,edge,'#ffecb6',43);
      }
      stroke(c,edge,'#c0b15b',34);
      stroke(c,edge,'#fee495',32);
      stroke(c,edge,'#ffeebf',22);
      stroke(c,edge,'#e9ce8b',12);

    }else{
      const wall=path(strip(side,1.5));
      stroke(c,promenade,'#74713690',15.2);
      stroke(c,promenade,'#a66947',14.1);
      stroke(c,promenade,'#bf835c',12.1);
      stroke(c,promenade,'#ebb592',10.8);
      stroke(c,promenade,'#ceac84',6.5);
      stroke(c,wall,'#795744',5.6);
      stroke(c,wall,'#cda987',4);
      stroke(c,path(strip(side,3.1)),'#fff8d2',1.35);
    }
    for(let x=-20;x<g.w+21;x+=sea?5+r()*6:4.5){
      const y=bank(x,side),d=(bank(x+2,side)-bank(x-2,side))*.25;
      if(sea||wide){
        for(let j=0;j<7;j++)oval(c,x+2*r(),y+side*(2+r()*11),.32+r()*.94,.27,r()>.42?'#c392485e':'#ffffffa2',-.2);
      }else{
        stroke(c,path([[x,y],[x-4*side*d,y+side*4]]),'#70413287',.78);
        stroke(c,path([[x-6*side*d,y+side*5],[x-14*side*d,y+side*14]]),'#7d351b42',.6);
      }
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
  const trim=arch?'#d84b30':'#24666a';
  const sun=arch?'#ff9864':'#6eae9b';
  const edge=arch?'#853e37':'#184b50';
  c.lineCap='round';
  for(const side of [-1,1]){
    const base=section(side);
    line(c,base,edge,2.8);
    line(c,base,sun,1.7);
    const high=arch?(f.sea?15:8):5;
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

// Build small street frontages in groups. A narrow driveway serves adjoining
// homes. The crown of a tree can shade a roof, but not a route marker.
function settlement(f){
  const {g,c,sea,kit,bank}=f;
  const rand=kit.rng(g.seed+91034);
  const styles=sea?
    [['HOUSE_06','SHOP_04','HOUSE_01','HOUSE_02'],['HOUSE_01','SHOP_03','HOUSE_06','HOUSE_03']]:
    [['HOUSE_05','HOUSE_04','HOUSE_03','SHOP_06'],['HOUSE_08','SHOP_01','HOUSE_01','HOUSE_04']];
  const network=f.streets.slice();
  for(const edge of g.edges)if(!edge.cross)network.push(...edge.points);
  const yards=[];
  function ok(p){
    if(p.x< -8||p.x>g.w+8||p.t>g.h||p.y<0)return false;
    if(!inland(f,p,10)||!kit.clear(p.l,p.t,p.w,p.h,.5))return false;
    for(const q of f.plots){
      const h=q.house?min(q.w,p.w)*.13:.2;
      const v=q.house?min(q.h,p.h)*.2:1;
      if(p.l<q.r-h&&p.r>q.l+h&&p.y>q.t+v&&p.t<q.y-v)return false;
    }
    if(f.streets.some(a=>abs(a[0]-p.x)<p.w*.38&&a[1]>p.y-p.h*.42&&a[1]<p.y+1.5))return false;
    return true;
  }
  function homestead(x,y,style,n,scale=1){
    const row=[];
    const slant=(rand()-.5)*.54;
    const start=floor(rand()*4),width=(26+rand()*6)*scale,step=width*.963;
    const pattern=[[0,0],[-1,0],[1,0],[0,1],[-1,1],[1,-1],[0,-1],[1,1],[2,0],[-2,0],[-1,-1],[2,-1],[-2,1]];
    for(let i=0;i<pattern.length;i++){
      const [u,v]=pattern[i];
      const w=width*(.86+.21*rand());
      const a=x+(u+.27*v)*step,b=y+(v*.89+u*slant)*step;
      const id=style[(i+start)%style.length];
      const p=plot(f,id,a,b,w,{house:true});
      if(!ok(p))continue;
      row.push(p);f.plots.push(p);
      if(row.length>=n)break;
    }
    if(row.length>1){
      row.sort((a,b)=>a.x-b.x);
      yards.push(row);
    }
    return row.length;
  }
  const first=[f.market,f.village,f.dock,f.tower,f.gatehouse].filter(Boolean);
  for(const q of first){
    for(const dir of [-1,1]){
      homestead(q.x+dir*(q.w*.5+20),q.y+rand()*12,pick(rand,styles),3);
    }
  }
  // The shore is busier than the inland roads. Unbuilt lots keep
  // the quay, fields, slopes and tree line continuous.
  for(const side of [-1,1]){
    for(let x=28;x<g.w;x+=87+rand()*81){
      const y=bank(x,side,side===1?64:34);
      const n=homestead(x,y,styles[0],5,.91);
      if(n<2)homestead(x-12,y+side*33,styles[1],4,.98);
    }
  }
  // Quayside cottages form a staggered frontage, following the actual wall.
  if(!sea)for(const side of [-1,1]){
    for(let x=14;x<g.w-14;x+=18+rand()*26){
      const w=19+rand()*6;
      const id=pick(rand,['HOUSE_05','HOUSE_04','SHOP_03','HOUSE_03','HOUSE_01']);
      const h=kit.height(id,w);
      const projected=max(...[-.5,0,.5].map(t=>side*bank(x+w*t,side,12)));
      const y=side*projected+(side===1?h:0);
      const p=plot(f,id,x,y,w,{house:true});
      if(!ok(p))continue;
      f.plots.push(p);
      lane(f,[[x,y],[x+2,bank(x+2,side,8)]],3.3);
    }
  }
  const density=g.w*g.h/328000;
  const nodes=g.nodes.filter(p=>p.name!=='풍차둑'&&p.name!=='조선소');
  const target=(sea?29:31)*density;
  for(let round=0;round<55*density;round++){
    if(f.plots.filter(p=>p.house).length>target)break;
    const center=pick(rand,nodes);
    const drift=round%2===1?-1:1;
    homestead(center.x+drift*(14+rand()*67),center.y-74+rand()*155,pick(rand,styles),4+floor(rand()*2),.78+.42*rand());
  }
  c.save();c.clip(f.land,'evenodd');
  for(const yard of yards){
    const m=yard[floor(yard.length/2)];
    wash(c,m.x,m.y-8,68,40,sea?'#d4bf7f8c':'#bfa765b3');
    for(let i=0;i<yard.length-1;i++){
      const a=yard[i],b=yard[i+1];
      if(hypot(a.x-b.x,a.y-b.y)<48)lane(f,[[a.x,a.y+3],[b.x,b.y+3]],3.9);
    }
  }
  for(const p of f.plots)if(p.house){
    let near,dist=54*54;
    for(const a of network){
      const d=(a[0]-p.x)**2+(a[1]-p.y)**2;
      if(d<dist&&a[1]>p.y-p.h*.18){near=a;dist=d}
    }
    if(near)lane(f,[[p.x,p.y-1],[p.x,p.y+4],near],3.1);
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
  for(const p of f.plots.slice().sort((a,b)=>a.y-b.y)){
    const {id,x,y,w}=p;
    if(['islet','inlet','LINER'].includes(id))continue;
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
    kit.art(c,id,x,y,w,{shadow:!p.small,flip:p.tree&&sin(x+y)<0});
    if(id==='WATER_04')kit.art(c,sea?'WATERFRONT_02':'CANAL_04',x+w*.30,y-.3*w,6.5,{shadow:true});
    if(p.house&&sin(y*3)>.44)kit.art(c,'NATURE_08',x+w*.3,y+2,w*.41);
  }
}

function garden(f,p){
  const {c}=f,r=f.kit.rng(f.g.seed+72), w=p.w;
  c.save();c.translate(p.x,p.y);
  wash(c,0,-4,.68*w,.3*w,'#416131cc');
  const colors=['#ffc916','#f85731','#fff4cd','#f9869f'];
  for(const side of [-1,1])for(let i=0;i<4;i++){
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
  const f={c,g,kit,sea,plots:[],ways:[],streets:[],jetties:[],...shoreline(g,kit,sea)};
  c.save();
  try{
    c.lineJoin='round';c.lineCap='round';
    reserve(f);smallCraft(f);
    meadow(f);alleys(f);settlement(f);groves(f);strand(f);surface(f);
    if(g.variant==='channel')clearChannel(f);
    if(f.fork)paintFork(f);
    if(f.islet)paintIslet(f);
    village(f);streets(f);inlet(f);transit(f);town(f);
    for(const e of g.edges)if(e.cross&&e.kind!=='secret')crossing(f,e);
  } finally {c.restore()}
  return animation(f);
}
