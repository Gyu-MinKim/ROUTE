// Ironworks and the underground terminal share a rail alignment.  Every
// platform, access road and crossing is derived from the current board.
const tau=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const choose=(r,pool)=>pool[Math.floor(r()*pool.length)];
const path=d=>typeof d==='string'?new Path2D(d):d;
function fill(c,p,ink){c.fillStyle=ink;c.fill(path(p))}
function line(c,p,ink,w){c.strokeStyle=ink;c.lineWidth=w;c.stroke(path(p))}
function rect(c,x,y,w,h,ink){c.fillStyle=ink;c.fillRect(x,y,w,h)}
function dot(c,x,y,rx,ry,ink,a=0){
  c.beginPath();c.ellipse(x,y,rx,ry,a,0,tau);c.fillStyle=ink;c.fill();
}
function ramp(c,y,h,...colors){
  const g=c.createLinearGradient(0,y,0,y+h);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
}
function wash(c,x,y,rx,ry,col){
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
  rect(c,-1,-1,2,2,g);c.restore();
}
function points(ps){
  const p=new Path2D();p.moveTo(...ps[0]);
  for(let i=1;i<ps.length;i++)p.lineTo(...ps[i]);return p;
}
function railside(g,dy=0){
  return points(g.spine.map(([x,y])=>[x,y+(typeof dy==='function'?dy(x):dy)]));
}
function lamp(c,x,y,k=1){
  c.save();c.translate(x,y);c.scale(k,k);
  dot(c,1,.25,2.2,.7,'#43292a65');
  rect(c,-1.5,-2,3,2,'#3c3730');
  rect(c,-1,-10,2,8,'#1e4641');rect(c,-.5,-10,.55,8,'#ddad54');
  rect(c,-1.6,-10,3.2,1,'#8d5329');rect(c,-1.2,-11.6,2.4,1.6,'#4a3626');
  wash(c,0,-13.5,10,10,'#ffba31fc');
  dot(c,0,-13.5,2.56,2.96,'#ec9e20');dot(c,-.12,-13.4,2.18,2.59,'#ffffcd');
  dot(c,-.4,-13.9,1.65,1.98,'#ffffff');
  c.restore();
}
function column(c,x,y,h){
  c.save();c.translate(x,y);c.scale(h/51,h/51);
  const g=c.createLinearGradient(-5,0,5,0);
  ['#734125','#e8bb7a','#ffebb3','#cb8f50','#915f3e'].forEach((t,i)=>g.addColorStop(i/4,t));
  rect(c,-4.6,-50,9.2,48,g);
  for(const px of [-3,-1,1,3])rect(c,px,-43,.5,34,'#8e542670');
  for(const i of [0,-42]){
    rect(c,-7,i-6,14,6,g);rect(c,-6.5,i-7,13,1,'#fee3a0');
    rect(c,-7,i-4,14,1,'#7a4a2a');rect(c,-7.2,i-2.5,14.4,2,'#215553');rect(c,-7.2,i-1.6,14.4,.6,'#f6d178');
  }
  c.restore();
}
// A glazed vaulted arcade. Recessed doors, radial fanlights, amber windows,
// stone pilasters and brass fillets give a continuous wall at the cutaway.
function arcade(c,x,y,w,h){
  c.save();c.translate(x,y);c.scale(w/70,h/70);
  const door=new Path2D('M-35 0V-30 A35 35 0 0 1 35 -30V0Z');
  fill(c,door,ramp(c,-67,67,'#173e41','#327675','#78522c','#a16c38'));
  const inner=new Path2D('M-24 -4V-32 A24 24 0 0 1 24 -32V-4Z');
  fill(c,inner,ramp(c,-57,55,'#2c807a','#ffc551','#fff1a5','#ec8b2f','#904422'));
  c.save();c.clip(inner);
  rect(c,-24,-30,48,25,ramp(c,-30,25,'#73401b','#ffac34','#ffe575','#bc651d'));
  for(let j=-20;j<=20;j+=8){
    rect(c,j-2.7,-28,5.4,22,'#ffcb5f');rect(c,j-2.2,-24,4.4,8,'#fff2a6');
    rect(c,j-4.4,-31,1.25,27,'#723619');
    rect(c,j-4.1,-30,.55,25,'#ffe19f');
    rect(c,j-3,-13,6,7,'#984d20');rect(c,j-2,-12,4,4.7,'#ad6521');
  }
  for(let j=0;j<=10;j++){
    const phi=j*Math.PI/10;
    line(c,'M0 -32L'+(Math.cos(phi)*31)+' '+(-32-Math.sin(phi)*31),'#574526',1.25);
  }
  for(const r of [11,18,23]){
    const p=new Path2D();p.arc(0,-32,r,Math.PI,2*Math.PI);
    line(c,p,'#224547',2);line(c,p,'#f9cd6e',.6);
  }
  rect(c,-25,-33,50,3,'#763a18');rect(c,-25,-31,50,1,'#f8c060');
  c.restore();
  for(const [r,v,k] of [[31,'#163834',6],[31,'#448281',3],[32,'#99c7ad',.76],[28,'#f7bc55',1.3],[26,'#895728',2],[24,'#ffe39e',.8]]){
    const p=new Path2D();p.moveTo(-r,-2);p.lineTo(-r,-32);p.arc(0,-32,r,Math.PI,tau);p.lineTo(r,-2);
    line(c,p,v,k);
  }
  for(let j=1;j<10;j++){
    const a=j*Math.PI/10;
    dot(c,Math.cos(a)*30.2,-32-Math.sin(a)*30.2,1.25,1.25,'#fbd875');
  }
  for(let j=0;j<3;j++){rect(c,-25-j,-5+j*2,50+j*2,2,'#b97543');rect(c,-25-j,-5+j*2,50+j*2,.95,'#ffeeb7')}
  wash(c,0,-21,35,27,'#ffc73b58');
  column(c,-35,0,40);column(c,35,0,40);
  c.restore();
}
function material(c,k,id,size,alpha,x,y,w,h){
  c.save();c.globalAlpha*=alpha;rect(c,x,y,w,h,k.tile(c,id,size));c.restore();
}
// These themed landscape shapes are assembled below structures and transit.
// Explicit seeded features are used instead of putting a grass image under
// the same three road lines. All connected d strings remain owned by layout.
function seededContour(c,g,k){
  const {w,h,half,variant}=g;
  const light=c.createLinearGradient(w*.12,0,w*.82,h);
  light.addColorStop(0,'#a7a387');light.addColorStop(.45,'#989b79');
  light.addColorStop(.83,'#adb38c');light.addColorStop(1,'#9aa27b');
  rect(c,0,0,w,h,light);
  material(c,k,'GROUND_02',161,.30,0,0,w,h);
  material(c,k,'ROAD_05',137,.18,0,0,w,h);
  const r=k.rng(g.seed^0x8fcb0d0a),amplitude=variant==='yard'?19:30;
  for(const side of [-1,1]){
    const mid=w*(side===1?.65:.36),landWidth=w*(.6+.21*r());
    const depth=half+75+r()*22,bend=r()*6;
    const valley=x=>k.shore(x)+side*(depth+amplitude*Math.sin(x/w*4.6+bend)+
      (variant==='siding'?16:26)*Math.sin(x/w*7.2+bend*.64)+
      Math.max(0,1.13-Math.abs(x-mid)/landWidth)*(43+rRoot(g.seed,side)*24));
    const hinge=railside(g,x=>(valley(x)-k.shore(x))*.68);
    const real=railside(g,x=>valley(x)-k.shore(x));
    const bank=g.spine.map(([x])=>[x,valley(x)]);
    const back=side===-1?-50:h+50;
    const field=points([...bank,[bank.at(-1)[0],back],[bank[0][0],back]]);
    field.closePath();
    c.save();c.clip(field);
    const ink=side===-1?'#99a17e':'#adb083';
    rect(c,0,0,w,h,ink);
    material(c,k,'GROUND_03',134,.24,0,0,w,h);
    const glade=c.createLinearGradient(w*.1,0,w*.82,h);
    glade.addColorStop(0,'#d5c89c18');glade.addColorStop(.55,'#47613c32');
    glade.addColorStop(1,'#ebe1a938');
    rect(c,0,0,w,h,glade);c.restore();
    line(c,real,'#606d5448',10);
    line(c,real,'#dbccaa90',4);
    line(c,real,'#8b866e',1.25);
    line(c,hinge,'#655b453d',14.2);
    line(c,hinge,'#e0c39f62',4.8);
  }
  function rRoot(n,j){return ((Math.imul(n^(j+17),0x9e3779b1)>>>0)%1000)/1000;}
}
function ground(c,g,k,under){
  const {w,h}=g;
  if(!under){seededContour(c,g,k);return;}
  const base=c.createLinearGradient(-6,0,w,h);
  base.addColorStop(0,'#263833');base.addColorStop(.3,'#1d2e31');
  base.addColorStop(.66,'#1a2730');base.addColorStop(1,'#242933');
  rect(c,0,0,w,h,base);
  material(c,k,'ROAD_04',146,.12,0,0,w,h);
  // Border is structural bedrock, not an ornamental hairline around a
  // floor image. Layered stone extends out past the visible cut face.
  for(let y=7;y<h;y+=19.3){
    rect(c,0,y,w,1,'#101925a0');
    for(let x=y%2?17:0;x<w;x+=46)rect(c,x,y,1,19,'#20343b9e');
  }
  for(const x of [0,w-15])for(let y=-10;y<h;y+=86){
    rect(c,x,y,15,81,'#0c151e');rect(c,x+1,y,11,76,'#294049');
    rect(c,x+4,y+3,5,67,'#192732');rect(c,x+1,y,1.2,74,'#816650');
  }
}
function factoryEstates(c,g,k,items){
  const {w,h,half,variant}=g;
  const r=k.rng(g.seed^0x74e1a438),factories=items.filter(p=>p.big&&
    ['FOUNDRY','B04','A09','C09','SILO','CRANE','INDUSTRIAL_03','WORKSHOP','BOILERHOUSE'].includes(p.id)&&p.width>=39);
  // Long continuous wall fragments frame distinct, linked work pockets.
  // High walls are checked against the live road, captions and art bounds.
  for(const side of [-1,1]){
    const filtered=factories.filter(p=>(p.y-k.shore(p.x))*side>0);
    filtered.sort((a,b)=>a.x-b.x);
    const levels=side<0?['#b6aa96','#c7baa1','#9b9587','#554c43']:['#bd9a7f','#c6ae93','#9b8068','#665347'];
    for(const [i,p] of filtered.entries()){
      const previous=filtered[i-1],next=filtered[i+1],width=clamp(p.width*(variant==='yard'?2.22:1.95),76,222);
      const cover=x=>k.shore(x)+side*(half+51);
      const L=clamp(Math.max(previous?(p.x+previous.x)*.5-12:-18,p.x-width*.63),-15,w+8);
      const R=clamp(Math.min(next?(p.x+next.x)*.5+14:w+17,p.x+width*.66),-7,w+16);
      if(R-L<28)continue;
      const y0=p.y+side*(33+Math.min(p.width*.24,24)),end=clamp(y0,19,h-14);
      if(side*(end-cover((L+R)*.5))<13)continue;
      const D=Math.min(18,(R-L)*.22),A=L+D,B=R-D;
      const leg=clamp(Math.abs(end-cover((L+R)*.5))*.23,8,36);
      const ps=[[L,cover(L)-side*5],[L,end-side*leg],[A,end],
        [B,end+side*(4+4*r())],[R,end-side*(5+leg*.66)],[R,cover(R)-side*5]];
      const rim=points(ps);rim.closePath();
      c.save();c.translate(2.4,3.7);fill(c,rim,'#362b2d58');c.restore();
      fill(c,rim,ramp(c,Math.min(end,cover(L)),Math.abs(end-cover(L))+13,
        levels[i%2],levels[(i+1)%2],levels[2]));
      c.save();c.clip(rim);
      material(c,k,side<0?'ROAD_05':'GROUND_05',83,side<0?.38:.32,L,0,R-L,h);
      // Actual paving joints, paved work bays, loading paint wear.
      for(let a=L+4;a<R-3;a+=14.2){
        line(c,points([[a,3],[a+4,h]]),'#6e49372b',.6);
        line(c,points([[a+.74,3],[a+4.74,h]]),'#fff0cb36',.51);
      }
      for(let z=6;z<h;z+=12.1){
        line(c,points([[L,z],[R,z+2]]),'#64564638',.65);
        line(c,points([[L,z+.7],[R,z+2.7]]),'#fff7d045',.44);
      }
      c.restore();
      line(c,points(ps.slice(1,-1)),levels[3],2);
      line(c,points(ps.slice(1,-1).map(([x,y])=>[x-.5,y-.6])),'#f4d8b199',.84);
      const m=(L+R)/2,rows=[L+6,R-7];
      for(const x of rows) {
        const y=end-side*13;
        if(!k.clear(x-3,y-9,6,15,1))continue;
        rect(c,x-2,y-2,5,3,'#493b3a70');rect(c,x-2,y-7,3.8,10,'#8b5f44');
        rect(c,x-2,y-8,3.8,2,'#e2c08e');
      }
      const front=points([[L+4,end-side*leg-3],[L+13,end-side*9],[A+4,end-1],
        [B-3,end+side*4],[R-9,end-side*leg*.65]]);
      c.save();c.setLineDash([11,12]);c.lineCap='butt';line(c,front,'#504739',1.9);c.restore();
      const access=accessTo(g,k,{x:m,y:end-side*13},{max:110});
      if(access){
        line(c,access.curve,'#786e5aad',8.3);
        line(c,access.curve,'#d1baa188',6.4);
      }
    }
  }
}
function track(c,g,k,under){
  const {w,half:b,variant}=g,r=k.rng(g.seed^0xeca4c04);
  const spine=railside(g),y=k.shore;
  const primary=under?11:10;
  if(!under){
    line(c,spine,'#916a3590',b*2+5);
    line(c,spine,'#efd090',b*2+1);
    line(c,spine,'#c78e59',b*2-2);
    line(c,spine,'#e6ae74',b*2-8);
    for(let i=0;i<w*2.4;i++){
      const x=r()*w;
      dot(c,x,y(x)+(r()-.5)*(b*2+6),.4+r()*1.9,.25+r()*.69,choose(r,['#eab377','#f6d986','#9b6835','#ffe4b1','#9d8a4839']));
    }
  }else{
    line(c,spine,'#d7a367',b*2+12);
    line(c,spine,'#ffdc97',b*2+9);
    line(c,spine,'#ecb561',b*2+5);
    line(c,spine,'#fce5ba',b*2+2);
    for(const side of [-1,1]){
      line(c,railside(g,side*(b-4)),'#975525',4.5);
      line(c,railside(g,side*(b-4)),'#fcac1b',3.7);
      for(let x=0;x<w;x+=3.8){
        dot(c,x,y(x)+side*(b-4),1.1,1.07,'#ffe979');
        rect(c,x,y(x)+side*(b-.8),.55,3.1*side,'#6d563ca6');
      }
      for(const [dy,color,width] of [[8,'#123f42',5],[7,'#167b79',2],[6,'#79cab3',.95]])
        line(c,railside(g,side*(b-dy)),color,width);
    }
    line(c,spine,'#51392f',2*b-20);
  }
  for(const side of [-1,1]){
    const deviation=x=>{
      const curve=variant==='siding'?Math.cos(x*4.7/w+.65):variant==='yard'?Math.cos(x*6/w):0;
      return side*(primary+curve*3);
    };
    const p=railside(g,deviation);
    for(const [color,width] of [['#58342085',18.5],['#e1b078',17],['#876a58',15]])
      line(c,p,under?({18.5:'#493533',17:'#6e5036',15:'#452f29'})[width]:color,width);
    for(let x=-3;x<w+6;x+=4.7){
      const a=y(x)+deviation(x),slope=(y(x+2)-y(x-2))*.25;
      c.save();c.translate(x,a);c.rotate(Math.atan(slope));
      rect(c,-.96,-6.8,2.56,14.2,'#29181f8a');rect(c,-1.3,-7,2.3,14,under?'#765131':'#815030');
      rect(c,-1.15,-7,.72,13.9,'#c39366');
      for(const j of [-5,5])rect(c,-.73,j-.52,1.1,1.25,'#463324');
      c.restore();
    }
    for(const edge of [-1,1]){
      const rail=railside(g,x=>deviation(x)+edge*4.35);
      line(c,rail,'#2c2223',2.43);line(c,rail,'#8c877d',1.86);
      line(c,railside(g,x=>deviation(x)+edge*4.35-.47),'#fff6d9',.82);
    }
  }
}

// Select an exposed stretch of track for loaded flatcars or a local train,
// accounting for all bridges, including unopened routes.
function rollingStock(c,g,k,under,lights){
  const {w}=g;
  const blocks=[];
  for(const e of g.edges)if(e.cross)for(const [x,y] of e.points){
    const room=e.kind==='secret'?5:16;
    if(Math.abs(y-k.shore(x))<19)blocks.push([x-room,x+room]);
  }
  blocks.sort((a,b)=>a[0]-b[0]);
  let last=-6;
  const slots=[];
  for(const [a,b] of [...blocks,[w+6,w+6]]){
    if(a-last>=31)slots.push([last,a]);
    last=Math.max(last,b);
  }
  slots.sort(([a,b],[c,d])=>(d-c)-(b-a));
  for(let i=0;i<Math.min(slots.length,w>710?3:2);i++){
    const [a,b]=slots[i],n=Math.min(Math.floor((b-a)/31),under?5:4),step=Math.min(under?54:45,(b-a)/n);
    const dir=(i%2?1:-1);
    if(i&&under&&w<600&&n>=2)continue;
    for(let j=0;j<n;j++){
      const x=(a+b)/2+(j-(n-1)*.5)*step;
      const u=step/2-1.5,offset=dir*(under?11:10);
      const y=k.shore(x)+offset;
      const slope=(k.shore(x+u)-k.shore(x-u))/(2*u);
      c.save();c.translate(x,y);c.transform(1,slope,0,1,0,0);
      rect(c,-u,-1,u*2+3,6,'#2c1c1bb3');
      rect(c,-u-2.4,-1.6,u*2+5,1.8,'#382e27');
      for(const z of [-u+5,-u+10,u-10,u-5]){
        dot(c,z,2,2.16,2.16,'#352726');dot(c,z,2.1,1.5,1.5,'#858274');dot(c,z,2,.79,.79,'#322a2a');
      }
      rect(c,-u,-5,u*2,6.6,'#3f3430');
      if(under){
        const body=new Path2D();body.roundRect(-u,-15,2*u,15.5,[4,4,1.7,1.7]);
        fill(c,body,ramp(c,-15,16,'#ffd780','#ffffd3','#ffe4a4','#11837e','#134c51'));
        line(c,body,'#4c3824',.8);
        rect(c,-u,-5.85,u*2,1,'#ffdc80');rect(c,-u,-1.4,u*2,.75,'#ffbd50');
        for(let px=-u+3;px<u-4;px+=6.55){
          rect(c,px,-11.7,5.2,5.51,'#684021');rect(c,px+.66,-11.1,3.94,4.35,ramp(c,-11.4,5,'#de671d','#ffba28','#ffff98'));
          rect(c,px+1,-10.8,.93,3.95,'#fff8b780');
        }
        const roof=new Path2D();roof.roundRect(-u-.12,-18,2*u+.24,5.8,2.8);
        fill(c,roof,ramp(c,-18,6,'#173c41','#4a9290','#a6ccae','#145e62','#124043'));
        line(c,roof,'#654121',.6);rect(c,-u+4,-16.5,2*u-8,1.8,'#646359');
        for(let q=-u+5;q<u-4;q+=7.1)rect(c,q,-17,1.1,2.6,'#d6ddb9');
        if(!j){
          dot(c,-u+2,-3,1.36,1.24,'#fff9af');
          lights.push([x-u+2,y-3-slope*u,11]);wash(c,-u+1,-3,10,7,'#fff4a595');
        }
      }else{
        const col=['#bf4f2c','#316b74','#b98638','#a7422d','#37645c'][(j*2+i+g.seed%5)%5];
        rect(c,-u,-4,2*u,3,'#624338');rect(c,-u,-2,2*u,.96,'#eca344');
        rect(c,-u+1,-14,2*u-2,11,col);
        rect(c,-u+1,-14,2*u-2,11,ramp(c,-14,11,'#ffc56740','#31142120','#3c171968'));
        for(let q=-u+2.5;q<=u-2;q+=2.8){
          rect(c,q,-12.5,.9,8.75,'#370c0b66');rect(c,q+.7,-12.5,.63,8.75,'#ffefb560');
        }
        rect(c,-u+1,-16.3,2*u-2,3.4,col);rect(c,-u+1,-16.3,2*u-2,3.3,'#ffd6867c');
        rect(c,-u+1,-13.8,2*u-2,.61,'#fff5b4');rect(c,u-9,-11.4,4.8,2.6,'#fff9c7cf');
      }
      c.restore();
    }
  }
}

function roads(c,g,k,under,lights){
  const width=g.nodes.length<=10?8.6:7.4;
  const roads=g.edges.filter(e=>e.kind!=='secret');

  const crossings=[];
  for(const e of roads)if(e.cross){
    const slice=e.points.filter(([x,y])=>Math.abs(y-k.shore(x))<g.half+9);
    if(slice.length<4)continue;
    const p=points(slice);crossings.push(slice);c.lineCap='butt';
    c.save();c.translate(2,4);
    line(c,p,'#2c161689',width+9);c.restore();
    line(c,p,under?'#234047':'#612c22',width+8);
    line(c,p,under?'#4b998b':'#d6612a',width+6);
    line(c,p,under?'#bfda98':'#ffd070',width+2.7);
  }
  if(!under){
    const crushed=k.tile(c,'ROAD_05',66);
    for(const e of roads){
      if(e.cross){
        line(c,e.d,'#7b725f',10.6);line(c,e.d,'#baa589',9);
      }else{
        const width=e.bus>0?7.4:5.5;
        const d=path(e.d);
        line(c,d,'#5f5848',width+1.32);
        line(c,d,e.bus>0?'#b5a48b':'#c1ac8a',width);
        c.save();c.globalAlpha=.52;line(c,d,crushed,width-1.1);c.restore();
        if(e.bus>0){c.save();c.setLineDash([3,5]);line(c,d,'#f1de9a9a',.67);c.restore();}
      }
    }
  }
  for(const pl of crossings){
    if(under){line(c,points(pl),'#ae7844',width+2);c.save();c.globalAlpha=.39;line(c,points(pl),k.tile(c,'ROAD_05',82),width);c.restore()}
    for(const side of [-1,1]){
      const rail=pl.map(([x,y],i)=>{
        const [u,v]=pl[Math.max(i-1,0)],[a,b]=pl[Math.min(i+1,pl.length-1)];
        const d=Math.hypot(a-u,b-v)||1;
        return [x+side*(width/2+2)*(b-v)/d,y-side*(width/2+2)*(a-u)/d];
      });
      const outside=points(rail);
      line(c,outside,under?'#163c41':'#8e3522',2.7);
      line(c,outside,under?'#c99c4f':'#ff9732',1.44);
      if(!under){
        const deck=rail.map(([x,y],i)=>{
          const f=i/(rail.length-1),d=Math.sin(f*Math.PI);
          return [x+side*(rail[0][1]<rail.at(-1)[1]?1:-1)*7*d,y-4*d];
        });
        line(c,points(deck),'#6b2815',3.1);
        line(c,points(deck),'#f9681f',2.1);
        line(c,points(deck),'#ffbd3c',.74);
        for(let i=1;i<rail.length;i+=2){
          const e=Math.min(rail.length-1,i+2);
          const frame=points([rail[i],deck[i],rail[e]]);
          line(c,frame,'#933119',1.64);line(c,frame,'#ff8b23',.96);
          dot(c,...deck[i],.81,.8,'#ffec96');
        }
      }
      for(let j=2;j<rail.length-1;j+=3){
        const [x,y]=rail[j];dot(c,x,y,.92,.92,under?'#fffab8':'#fff0aa');
      }
      for(const [x,y] of [rail[0],rail.at(-1)]){
        rect(c,x-2.2,y-2.5,4.4,5,'#94532f');rect(c,x-2.2,y-2.5,4.4,3.1,'#ffd891');
        if(under){
          lamp(c,x,y-1,.6);lights.push([x,y-9,9]);
        }else{
          rect(c,x-1.3,y-6,2.6,5,'#99351c');rect(c,x-1.45,y-6.7,2.9,1.3,'#ffda6d');
        }
      }
    }
  }
}

// A small spatial hash keeps the search for a site local. The public kit
// guards routes and names; this layer additionally protects art and platforms.
function plan(g,k,under){
  const {w,h,s,variant}=g,r=k.rng(g.seed^0xcbf53528),shore=k.shore;
  const items=[],bins=new Map();
  function visit(left,top,right,bottom,put){
    for(let x=Math.floor(left/54);x<=Math.floor(right/54);x++)
      for(let y=Math.floor(top/54);y<=Math.floor(bottom/54);y++){
        const i=x+1024*y;
        let bin=bins.get(i);
        if(put){if(!bin)bins.set(i,bin=[]);bin.push(put)}
        else if(bin)for(const p of bin)
          if(left<p.right&&right>p.left&&top<p.y&&bottom>p.top)return true;
      }
  }
  const specials={CRANE:.93,DEPOT:1.07,TOWER:1.87,STALL:.95,VAULT:.94,CASH:.58,BENCH:.64,STAIR:.83,PAVILION:.95,LIGHT:2.55,PLANT:1.53,TIMBER:.585,SILO:1.07,ARCH:.55,A09:.64,C09:.64,WORKSHOP:.59,BOILERHOUSE:.83};
  function site(id,tx,ty,size,range=0,minimum=1,margin=2,big=false){
    const ratio=specials[id]||k.height(id,1);
    let candidate;
    const angle=r()*tau;
    for(let scale=1;scale>minimum-.055;scale-=.085){
      const width=size*scale,height=width*ratio,half=width*.5;
      const attempts=range?Math.ceil(18+range*2.4):1;
      for(let i=0;i<attempts;i++){
        const dist=range*Math.sqrt(i/attempts),a=i*2.399963+angle;
        const x=tx+Math.cos(a)*dist,y=ty+Math.sin(a)*dist*.89+height*.5;
        const left=x-half,right=x+half,top=y-height;
        if(top<(under?Math.max(60/s+7,78):big?60/s:-height*.37)||y>h-(under?38:big?4:-height*.19))continue;
        if(left<(under?14:big?3:-half*.57)||right>w+(under?-14:big?-3:half*.57))continue;
        if(Math.abs(shore(x)-(top+y)*.5)<g.half+height*.5+1)continue;
        const lo=Math.min(shore(left),shore(right)),hi=Math.max(shore(left),shore(right));
        if(y>lo-g.half-1&&top<hi+g.half+1)continue;
        if(visit(left-margin,top-margin,right+margin,y+margin))continue;
        if(!k.clear(left,top,width,height,Math.min(3,margin)))continue;
        const score=width-(big&&size>92&&g.nodes.length>9?.05:.17)*dist;
        if(!candidate||score>candidate.score)candidate={x,y,left,top,right,width,height,id,score,big,flip:false};
        break;
      }
      if(candidate&&candidate.score>=width*.93)break;
    }
    if(candidate){
      const q=candidate;
      visit(q.left,q.top,q.right,q.y,q);
      if(!['HALL','TRAIN','FOUNDRY','DEPOT'].includes(id))q.flip=r()<.48;
      items.push(q);
    }
    return candidate;
  }
  const a=clamp(w/520,1,1.22),n=g.nodes.length;
  const hero=(id,x,y,size)=>site(id,x*w,y*h,size*a,n<=9?124:162,.32,4,true)||site(id,w*.5,h*(y<.5?.26:.76),68,Math.max(172,w*.45),.39,2,true);
  if(under){
    hero('HALL',.705,.194,114);
    hero('DEPOT',.39,.693,110);
  }else{
    const found=g.nodes.find(n=>n.name==='제철소');
    hero('FOUNDRY',found?clamp(found.x/w-.13,.145,.86):.21,found?clamp(found.y/h+.038,.15,.85):.68,113);
    hero('CRANE',.81,.65,90);
    // Railworks have a small number of true sub-complexes beyond the
    // main embankment. Each shares a single yard with its neighbouring bays.
    const lands=variant==='yard'?[[.78,-1],[.31,1],[.72,1]]:variant==='siding'?[[.22,-1],[.72,-1],[.54,1]]:[[.29,-1],[.54,1],[.83,1]];
    for(const [i,[ratio,side]] of lands.entries()){
      const x=w*ratio,y=clamp(shore(x)+side*(g.half+139+(i%2)*36),h*.098,h*.914);
      const work=site(i%2?'BOILERHOUSE':'WORKSHOP',x,y,n>11?78:86,88,.56,3.9,true);
      if(work){
        const nearby=work.x>w*.49?-1:1;
        site(i%2?'INDUSTRIAL_01':'SILO',work.x+nearby*(work.width*.64),work.y-6,25,24,.74,1.8);
      }
    }
  }
  if(g.variant==='arcade'){
    for(const side of [-1,1])for(let x=40;x<w;x+=83){
      site('ARCH',x,k.shore(x)+side*73-19,77,32,.7,2,true);
    }
  }
  if(g.variant==='interchange'){
    for(const side of [-1,1])for(let x=49;x<w;x+=95){
      site('STAIR',x,k.shore(x)+side*68,43,22,.72,3,true);
    }
  }
  const supports=under?
    [['C04',.275,.288,91],['C10',.812,.78,82],['C01',.19,.495,69],
     ['VAULT',.17,.81,55],['STALL',.71,.373,44],['ARCH',.44,.899,83]]:
    [['B04',.449,.339,108],['A09',.151,.282,83],['TOWER',.675,.256,35],
     ['A04',.75,.922,83],['INDUSTRIAL_03',.841,.47,55],['C09',.401,.846,85],
     ['INDUSTRIAL_01',.535,.62,46],['B04',.872,.68,84],['INDUSTRIAL_03',.235,.409,51],
     ['TIMBER',.374,.675,54],['SILO',.119,.376,58],['C09',.873,.291,67]];
  for(const [id,x,y,size] of supports)site(id,x*w,h*y,size*a,Math.min(w*.167,84),.61,4,true);
  if(w>530){
    const support=under?['C05','C04','C09','C01','VAULT','C10','C07','STALL']:
      ['B04','INDUSTRIAL_03','TIMBER','C09','A09','SILO','B04','INDUSTRIAL_01','A04','TOWER'];
    for(let i=0;i<w*h/(under?18750:21700);i++){
      const id=support[i%support.length];
      const size=id==='TOWER'?27:id==='SILO'?40:['INDUSTRIAL_03','INDUSTRIAL_01','STALL'].includes(id)?44:62+r()*17;
      site(id,(.03+r()*.94)*w,(.125+r()*.811)*h,size,47,.74,6);
    }
  }
  const near=(p,id,size,dx,dy,range=16,pad=2)=>site(id,p.x+p.width*dx,p.y+dy,size,range,.82,pad);
  if(under){
    // Trading counters and waiting areas form little furnished groups.
    for(const p of items.slice()){
      const {id,width:wide}=p;
      const side=p.flip?-1:1;
      if(id==='ARCH')continue;
      if(id==='DEPOT'||id==='HALL'){
        for(const dx of [-.59,.59])near(p,'CENTRAL_03',wide*.206,dx,-4,8);
        continue;
      }
      const spot=near(p,choose(r,['BENCH','CASH','BENCH','PLANT']),29+r()*9,.16*side,12,15);
      if(!spot)near(p,'PLANT',15,.63*side,-4);
      if(needsColumn(id))near(p,'UNDERGROUND_02',13,-.63*side,-17,12);
      if(r()>.43)near(p,'CENTRAL_03',18,.58*side,-3,11);
    }
    for(const n of g.nodes){
      if(n.id%2===0)continue;
      const side=n.ly>n.y?-1:1;
      const options=['STAIR','STAIR','BENCH'];
      const id=choose(r,options),wide=id==='PLANT'?19:id==='PAVILION'?45:35;
      site(id,n.x+(n.x>w*.5?-35:35),n.y+side*38,wide,41,.81,4);
    }
    for(let i=0;i<w*h/81000;i++){
      const id=choose(r,['CASH','STAIR','BENCH','PAVILION','LIGHT','PLANT']);
      const width=id==='LIGHT'?6:id==='PLANT'?16:31+r()*14;
      site(id,r()*w,r()*h,width,24,.82,5);
    }
  }else{
    // Loading sheds, silos and conveyors form a single works complex
    // around each department rather than solitary outbuildings.
    const steel=items.find(p=>p.id==='FOUNDRY'),crane=items.find(p=>p.id==='CRANE');
    const crowd=(anchor,rows)=>{
      if(!anchor)return;
      for(const [id,dx,dy,width] of rows)
        site(id,anchor.x+dx,anchor.y+dy,width,36,.61,1);
    };
    crowd(steel,[['B04',2,24,66],['SILO',38,5,31],['TOWER',-24,-48,23],['INDUSTRIAL_01',52,13,27],['PROP_12',19,37,23]]);
    crowd(crane,[['INDUSTRIAL_01',-26,12,38],['SILO',26,16,37],['PROP_12',-61,6,23]]);
    const fuel=g.nodes.find(n=>n.name==='연료고')||g.nodes.find(n=>n.name==='급수탑');
    if(fuel){
      const tanks=site('SILO',fuel.x-31,fuel.y-67,44,56,.6,1);
      if(tanks)crowd(tanks,[['INDUSTRIAL_03',37,-13,36],['INDUSTRIAL_01',-31,-6,25],['PROP_12',5,11,22]]);
      site('B04',fuel.x-82,fuel.y-42,78,57,.55,1);
      site('INDUSTRIAL_01',fuel.x+37,fuel.y-15,29,30,.7,1);
    }
    const assembly=g.nodes.find(n=>n.name==='조립동');
    if(assembly){
      site('B04',assembly.x-40,assembly.y-51,65,47,.57,1);
      site('INDUSTRIAL_03',assembly.x-39,assembly.y-14,43,41,.6,1);
      site('INDUSTRIAL_01',assembly.x+24,assembly.y+37,40,44,.57,1);
    }
    for(const p of items.slice()){
      if(!p.big)continue;
      if(['B04','A09','C09'].includes(p.id)){
        near(p,'SILO',26,-.66,-13,21,1.3);
        near(p,'INDUSTRIAL_01',26,.69,-8,16,1.3);
      }
    }

    for(const p of items.slice()){
      const {id}=p,side=p.flip?1:-1;
      if(['CRANE','FOUNDRY','B04','C09','INDUSTRIAL_03'].includes(id)){
        near(p,choose(r,['INDUSTRIAL_01','PROP_12','INDUSTRIAL_02']),24,side*.654,-7,18);
        near(p,choose(r,['PROP_12','PROP_11','PROP_09']),18,-side*.28,12,14);
      }else if(id==='INDUSTRIAL_01'){
        near(p,'TIMBER',23,side*.72,-6,12);
      }
    }
    for(const side of [-1,1])for(let x=8;x<w-10;x+=47+r()*29){
      const y=k.shore(x)+side*(g.half+42);
      const id=choose(r,['INDUSTRIAL_01','PROP_12','TIMBER','PROP_12']);
      site(id,x,y,id==='PROP_12'?24:31,14,.85,1);
    }
    // A few compact worker terraces, not lone country houses scattered
    // throughout the city works. Rail stock and machinery dominate the estate.
    const settlement=w>690?3:2,roots=Array.from({length:settlement},(_,i)=>{
      const f=.16+(i+.3)/settlement*.69,side=i%2===0?-1:1,x=w*f;
      const y=clamp(k.shore(x)+side*(g.half+179+29*r()),48,h-12);
      return [x,y,side]
    });
    for(const [x,y,side] of roots){
      const anchor=site('A04',x,y,66+r()*17,43,.64,3);
      if(!anchor)continue;
      const front=site(side<0?'SHOP_06':'HOUSE_08',anchor.x+(side<0?37:-37),anchor.y-3,33,14,.89,2.5);
      if(front)near(front,'NATURE_08',15,-.66,-4,8);
    }
    for(let i=0;i<w*h/2850;i++){
      const x=r()*w,y=r()*h;
      if(Math.abs(k.shore(x)-y)<g.half+140)continue;
      const id=choose(r,['NATURE_01','NATURE_02','NATURE_02','NATURE_06','NATURE_05']);
      const anchor=site(id,x,y,21+r()*15,19,.92,1.4);
      if(anchor)for(const dx of [-.78,.88]){
        const id=choose(r,['NATURE_08','NATURE_01','NATURE_03','NATURE_10']);
        near(anchor,id,id==='NATURE_03'?8:18,dx,-5,8,1.3);
      }
    }
    for(let i=0;i<w*h/4200;i++){
      const x=r()*w,y=r()*h;
      if(Math.abs(k.shore(x)-y)<g.half+140)continue;
      const id=choose(r,['NATURE_08','NATURE_07','NATURE_10','NATURE_11']);
      site(id,x,y,10+r()*10,0,1,2.1);
    }
  }
  if(!under){
    // Windbreaks soften the edges of fenced lots. Use the corners of the
    // occupied sites so that the trees frame the loading doors.
    for(const p of items.slice())if(p.big&&yardSites.includes(p.id)&&Math.abs(k.shore(p.x)-p.y)>g.half+119){
      const sign=p.x<w*.5?1:-1;
      const tree=near(p,choose(r,['NATURE_01','NATURE_02','NATURE_06']),23+r()*8,sign*.62,-p.height*.6,23,2);
      if(tree){
        near(tree,'NATURE_08',14,.55,-.15,9);
        near(tree,'NATURE_03',7,-.64,-8,16);
      }
    }
  }else{
    const byKind=new Map();
    for(const p of items){
      if(p.id!=='PAVILION'&&p.id!=='STAIR'&&p.id!=='CASH')continue;
      const seen=byKind.get(p.id)||[];
      if(seen.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<142)){
        if(p.id==='PAVILION')p.id='BENCH';
        else if(p.id==='STAIR')p.id='CASH';
        else {p.id='BENCH';p.width*=.83;}
      }else{seen.push(p);byKind.set(p.id,seen)}
    }
  }
  if(!under){
    const sent=[],crates=[];
    let loads=0;
    for(const p of items){
      const list=p.id==='PROP_12'?sent:p.id==='INDUSTRIAL_01'?crates:null;
      if(!list)continue;
      const tooClose=list.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<(list===sent?130:82));
      if(tooClose)p.id=loads++%2?'COALS':'PIPES';
      else list.push(p);
    }
  }
  return (under?items:offRoad(items,k,g)).sort((a,b)=>a.y-b.y);
}
function needsColumn(id){return ['VAULT','STALL','C10','C04'].includes(id)}

// Project a loading door or hall entrance onto the same route samples used
// by movement. Non-route paths are only short apron/access connections.
function accessTo(g,k,p,{under=false,max=145}={}){
  const x=p.x,y=p.y,sign=y<k.shore(x)?-1:1;
  let best=null,least=max;
  for(const edge of g.edges){
    if(edge.kind==='secret')continue;
    for(const [u,v] of edge.points){
      if(sign*(v-k.shore(u))<g.half+(under?5:13))continue;
      const d=Math.hypot(x-u,y-v);
      if(d>18&&d<least){least=d;best={u,v,d}}
    }
  }
  if(!best)return null;
  const {u,v,d}=best,z=Math.min(14,d*.23);
  const dx=(u-x)/d,dy=(v-y)/d;
  return {u,v,dx,dy,d,curve:points([[x,y],[x+dx*z,y+dy*z],[u,v]])}
}
// A cutaway with a sunlit top and a visibly thicker lower edge, not an
// elevation fictitiously baked into the art sprite.
function parcelPedestal(c,k,x,y,W,H,{dark=false,floorLimit=Infinity,foot=y-H*.5}={}){
  const depth=Math.min(clamp(W*.092,5,10),Math.max(0,(floorLimit-foot-1)/1.9));
  const a=x-W*.5,b=x+W*.5,cy=Math.min(y+H*.5,floorLimit-depth*1.77-1),upper=cy-H;
  const p=[[a+11,upper],[b-13,upper],[b,upper+9],[b,cy-3],[b-5,cy],[a+4,cy],[a,cy-4],[a,upper+8]];
  // Southern rim: the vertical stone face shows where the sunlit slab ends.
  if(depth>=1.7){
    const cut=dark?Math.min(3,depth*.5):3;
    const rim=points([[a+4,cy],[b-5,cy],[b-5,cy+depth-cut],[b-11,cy+depth],[a+7,cy+depth],[a+4,cy+depth-cut]]);
    rim.closePath();
    c.save();c.translate(6,depth*.77);fill(c,rim,dark?'#121822a8':'#55473464');c.restore();
    fill(c,rim,dark?ramp(c,cy,depth,'#74584d','#332f34','#121d28'):ramp(c,cy,depth,'#c1845c','#926444','#725439'));
    if(depth>=4.5)for(let xx=a+7;xx<b-9;xx+=12){
      const dy=xx%2?0:2;
      line(c,points([[xx,cy+dy],[xx,cy+depth-2]]),dark?'#211f25b3':'#8d6648',.65);
      line(c,points([[xx+1,cy+1+dy],[xx+1,cy+depth-2]]),dark?'#ba947453':'#d8a772',.52);
    }
  }
  const q=points(p);q.closePath();
  fill(c,q,dark?ramp(c,upper,H,'#67726a','#506e66','#676451','#605045'):ramp(c,upper,H,'#c4a285','#dbc5a2','#cfad83'));
  c.save();c.clip(q);
  material(c,k,dark?'ROAD_06':'ROAD_05',92,dark?.32:.54,a,upper,W,H);
  for(let yy=upper+4;yy<cy;yy+=10.5)rect(c,a,yy,W,.56,dark?'#262a3580':'#97745071');
  for(let xx=a+3.5;xx<b;xx+=14.2)rect(c,xx,upper,.50,H,dark?'#b4a78b39':'#f1dcab9d');
  c.restore();
  line(c,q,dark?'#263b3b':'#8f6550',1.27);
  line(c,points([[a+4,cy],[b-5,cy]]),dark?'#c5a378':'#f9dfb7',1.16);
  return {a,b,cy,depth,upper};
}
function stairs(c,x,y,W,of,dark){
  const d=Math.abs(of)||7,sign=Math.sign(of)||1,a=x-W/2,b=x+W/2;
  const p=points([[a,y],[b,y],[b+3,y+of],[a-3,y+of]]);p.closePath();
  fill(c,p,dark?'#483e37':'#ad815d');
  for(let j=0;j<=d;j+=2.6){
    const yy=y+sign*j,t=j/d;
    line(c,points([[a-3*t,yy],[b+3*t,yy]]),dark?'#d1ab79':'#f0d1a2',.78);
  }
  for(const t of [-1,1]){
    const xx=x+t*W/2;
    const ban=points([[xx,y-3],[xx+t*3,y+of-3]]);
    line(c,ban,dark?'#234047':'#764d32',2.3);
    line(c,ban,dark?'#d3ac63':'#f0cf9a',.8);
  }
}
const freightFronts=new Set(['FOUNDRY','B04','C09','A09','INDUSTRIAL_03','WORKSHOP','BOILERHOUSE']);
function freightCourt(c,g,k,p,link,i){
  const w=p.width,x=p.x,y=p.y;
  const W=clamp(w*1.51,48,132),H=clamp(w*.46,19,40);
  const base=parcelPedestal(c,k,x,y+H*.15,W,H);
  const ext=p.id==='FOUNDRY'||p.id==='CRANE';
  // Concrete loading pockets, slots and cross-hatching sit on the same
  // terrace as the building's foundation.
  const count=ext?3:w>61?3:2,step=W*.71/count;
  for(let a=0;a<count;a++){
    const xx=x-W*.355+a*step;
    const slot=points([[xx,y+1],[xx,y+H*.38],[xx+step,y+H*.38]]);
    line(c,slot,'#966e48',1.2);line(c,slot,'#ffe1a7',.56);
    rect(c,xx+step*.32,y+H*.43,step*.36,.74,'#b87b43');
  }
  for(const side of [-1,1]){
    const xx=x+side*W*.433;
    for(let j=0;j<3;j++){
      const v=y+H*.22+j*2;
      line(c,points([[xx-2,v],[xx+1,v+1.3]]),'#c98538',.95);
    }
  }
  if(link){
    const gateX=clamp(x+link.dx*W*.40,base.a+8,base.b-8);
    if(link.dy>.10) stairs(c,gateX,base.cy,clamp(w*.3,11,27),base.depth+3,false);
  }
  if(ext){
    // The loading siding dispatch office sits on a visible platform with
    // dark inset doors and a warm projecting hood.
    for(const sign of [-1,1]){
      const A=clamp(W*.18,8,19),xx=x+sign*W*.4,yy=y-H*.09;
      if(!k.clear(xx-A/2,yy-12,A,15,1))continue;
      const canopy=[[xx-A/2,yy-9],[xx+A/2,yy-9],[xx+A/2+3,yy-6],[xx-A/2+3,yy-6],[xx-A/2,yy-9]];
      rect(c,xx-A/2,yy-6,A,7,'#995539');rect(c,xx-A*.19,yy-5,A*.38,5.7,'#54382e');
      fill(c,points(canopy),i%2?'#527675':'#b36c43');
      line(c,points([canopy[2],canopy[3]]),'#e6aa77',1);
      rect(c,xx-A/2,yy+.8,A,.68,'#ffd397');
    }
  }
}
function joinedFreight(c,g,k,items){
  const parcels=[],tags=[];
  const majors=items.filter(p=>p.big&&freightFronts.has(p.id)&&p.width>=36);
  for(const p of majors.sort((a,b)=>b.width-a.width)){
    const tooClose=tags.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<(p.width+q.width)*.56);
    if(tooClose&&p.id!=='FOUNDRY')continue;
    if(parcels.length>=Math.ceil(g.w/85)+1)break;
    const link=accessTo(g,k,p,{max:137});
    if(!link&&p.id!=='FOUNDRY'&&p.width<55)continue;
    parcels.push({p,link});tags.push(p);
  }
  // Access is below the rail deck and overlays; never repaint the moving
  // SVG or shift a stop. The path starts underneath the loading threshold.
  for(const {link} of parcels)if(link){
    line(c,link.curve,'#78634d',12.7);line(c,link.curve,'#c2a582',11.4);
    line(c,link.curve,'#a68f76',8.9);
    c.save();c.setLineDash([3,4]);line(c,link.curve,'#ffdca693',.79);c.restore();
  }
  for(const [i,{p,link}] of parcels.entries())freightCourt(c,g,k,p,link,i);
}
function sideGalleries(c,g,k,items){
  const {w,h,s,half,variant}=g;
  const occupied=[];
  const edge=clamp(w*.039,12,40);
  const free=(x,y,W,H)=>k.clear(x,y,W,H,3)&&
    !items.some(t=>t.left<x+W&&t.right>x&&t.top<y+H&&t.y>y)&&
    !occupied.some(t=>t[0]<x+W&&t[1]>x&&t[2]<y+H&&t[3]>y);
  // These four wings are attached to the framing masonry; platform access
  // breaks each wing. Seed/site clearance chooses the actual wing layout.
  const sections=[
    [1,.198,.34,variant==='arcade'],[-1,.273,.36,false],
    [-1,.639,.39,true],[1,.724,.35,variant==='interchange']
  ];
  for(const [side,fraction,run,lit] of sections){
    const W=Math.min(w*run,178),x=side===1?edge:w-edge-W;
    const offset=(g.seed%13-6)*2.9, H=37;
    let slot=null;
    for(let i=0;i<29&&!slot;i++){
      const j=i?Math.sign(i%2-.5)*(Math.ceil(i/2))*9.5:0;
      const y=h*fraction+offset+j;
      for(let p=1;p>=.33;p-=.11){
        const A=W*p,a=side===1?x:w-edge-A;
        if(y<Math.max(58/s,69)+31||y>h-92)continue;
        if(Math.abs(k.shore(a+A*.5)-y)<half+77)continue;
        if(free(a,y,A,H+8)){slot={a,y,A};break;}
      }
    }
    if(!slot)continue;
    const {a,y,A}=slot,front=y+H,F=a+A,depth=13;
    occupied.push([a-6,F+9,y-4,front+14]);
    const slab=points([[a,y],[F-7,y],[F,y+6],[F,front],[a,front]]);slab.closePath();
    const shadow=points([[a,front],[F,front],[F+11,front+14],[a+4,front+15]]);shadow.closePath();
    fill(c,shadow,'#11172296');
    fill(c,slab,ramp(c,y,H,'#293139','#464b43','#7b6a54','#494344'));
    rect(c,a,front-2,A,7,ramp(c,front-2,7,'#b3895d','#705446','#302d34'));
    rect(c,a,front-1,A,1.02,'#dfbc7f');
    rect(c,a,y+1,A,1,'#b29c78');
    c.save();c.clip(slab);material(c,k,'ROAD_06',74,.30,a,y,A,H);c.restore();
    const bays=Math.max(2,Math.floor(A/24));
    for(let i=0;i<bays;i++){
      const u=a+3+(A-6)*(i+.5)/bays,Wb=(A-6)/bays-4,base=front-5;
      const vault=new Path2D();
      vault.moveTo(u-Wb/2,base);vault.lineTo(u-Wb/2,base-depth);
      vault.arc(u,base-depth,Wb/2,Math.PI,tau);vault.lineTo(u+Wb/2,base);vault.closePath();
      fill(c,vault,lit&&i%3!==1?ramp(c,base-depth,Wb*.73,'#325951','#a36834','#e89f4b','#553f30'):ramp(c,base-depth,15,'#243737','#1c2530','#34423f'));
      line(c,vault,'#a3815d',1.7);
      line(c,points([[u,base-depth-4],[u,base-1]]),lit?'#efb56c':'#596154',.84);
      line(c,points([[u-Wb/2+1,base-3],[u+Wb/2-1,base-3]]),'#383c36',1.16);
      if(i%2===1&&lit)wash(c,u,base+4,Wb*.74,10,'#ffb64d71');
      if(i===0||i===bays-1){column(c,u-Wb/2-1,base+2,21);lamp(c,u+Wb*.43,base+2,.47);}
    }
    stairs(c,side===1?F-13:a+13,front+4,12,9,true);
  }
}
function hallTerraces(c,g,k,items,rooms=[]){
  const {w,h,half,variant}=g;
  sideGalleries(c,g,k,items);
  // Rail-aligned mezzanine levels. Elevation is conveyed by a section face
  // along the uninterrupted inner wall and glints only at its lintel.
  for(const side of [-1,1]){
    const offset=side*(half+(variant==='interchange'?105:92));
    const wallFits=(x,y)=>k.clear(x-4,y-5,8,10,1)&&
      !rooms.some(r=>x>r[0]-3&&x<r[2]+3&&y>r[1]-8&&y<r[3]+7)&&
      !items.some(p=>x>p.left-3&&x<p.right+3&&y>p.top-5&&y<p.y+6);
    const runs=[];let continuous=[];
    function closeGap(){
      if(continuous.length>=8)runs.push(continuous);
      continuous=[];
    }
    for(const [x,v] of g.spine){
      const y=v+offset;
      if(wallFits(x,y))continuous.push([x,y]);else closeGap();
    }
    closeGap();
    const section=dy=>{
      const wall=new Path2D();
      for(const run of runs){
        wall.moveTo(run[0][0],run[0][1]+dy);
        for(const [x,y] of run.slice(1))wall.lineTo(x,y+dy);
      }
      return wall;
    };
    const outer=section(0),ease=section(side);
    c.save();c.lineCap='butt';
    c.translate(0,5);
    line(c,outer,'#171a21b0',10);
    c.restore();
    line(c,outer,'#292e36',7.5);
    line(c,ease,'#776356',4.3);
    line(c,outer,'#c8ad80',1.16);
    for(let x=20;x<=w-8;x+=23){
      const y=k.shore(x)+offset;
      if(y<90||y>h-38||!runs.some(run=>x>run[0][0]&&x<run.at(-1)[0]))continue;
      line(c,points([[x,y+1],[x,y+4.6]]),'#433b39',.85);
    }
  }
  // Floor inlays are cut into the surrounding field, rather than poured
  // over it as taupe strips. Twin narrow brass/greenstone seams terminate
  // before each junction, while the natural floor tile stays in between.
  const trails=g.edges.filter(e=>e.kind!=='secret'&&!e.cross&&e.points.length>1);
  const connectorTile=k.tile(c,'ROAD_06',62);
  for(const edge of trails){
    const q=path(edge.d),major=edge.kind==='express'||edge.bus>0;
    const section=variant==='interchange'?'#6f988432':'#ae98682d';
    c.save();c.lineCap='butt';
    line(c,q,section,major?6.8:4.25);
    const ps=edge.points, first=ps[0],last=ps.at(-1),off=major?3.2:2.05;
    for(const side of [-1,1]){
      const cutway=new Path2D();let active=false;
      for(let i=1;i<ps.length-1;i++){
        const [x,y]=ps[i],a=ps[i-1],b=ps[i+1];
        if(Math.hypot(x-first[0],y-first[1])<10||Math.hypot(x-last[0],y-last[1])<10)continue;
        const d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
        const u=x+side*off*(b[1]-a[1])/d,v=y-side*off*(b[0]-a[0])/d;
        if(active)cutway.lineTo(u,v);else cutway.moveTo(u,v);
        active=true;
      }
      line(c,cutway,side===1?'#171e25b0':variant==='interchange'?'#9ab1a272':'#beab8a70',major?.8:.59);
    }
    c.restore();
  }
  const floorLimit=h-37;
  function accessInlay(link,width){
    line(c,link.curve,'#302a2688',width+1.1);
    line(c,link.curve,'#8e785953',width);
    c.save();c.globalAlpha=.11;line(c,link.curve,connectorTile,width-.4);c.restore();
  }
  const structural=new Set(['HALL','DEPOT','VAULT','C04','C10','ARCH']);
  for(const p of items)if(p.id==='STAIR'){
    const link=accessTo(g,k,p,{under:true,max:72});
    if(link){
      accessInlay(link,4.3);
    }
  }
  for(const p of items){
    if(!p.big||!structural.has(p.id)||p.width<37)continue;
    const {width:wide,x,y}=p, W=wide*clamp(w/370,1.08,1.39),H=clamp(wide*.43,25,47);
    const link=accessTo(g,k,p,{under:true,max:127});
    if(link){
      accessInlay(link,5.85);
    }
    const pedestal=parcelPedestal(c,k,x,y+4,W,H,{dark:true,floorLimit,foot:y});
    const forward=Math.min(pedestal.depth+4,floorLimit-pedestal.cy-1);
    if((!link||link.dy>.15)&&forward>=6)stairs(c,x,pedestal.cy,clamp(wide*.37,16,34),forward,true);
    else if(link?.dy<-.25||forward<6)stairs(c,x,pedestal.upper+5,clamp(wide*.38,15,34),-7,true);
    for(const side of [-1,1]){
      const xx=x+W*.42*side,yy=Math.min(y+H*.36,pedestal.cy-2);
      if(!k.clear(xx-4,yy-18,8,20,1))continue;
      column(c,xx,yy,19);lamp(c,xx,yy-4,.60);
    }
  }
}
const yardSites=['WORKSHOP','BOILERHOUSE','TIMBER','SILO','CRANE','FOUNDRY','TOWER','INDUSTRIAL_01','INDUSTRIAL_03','A09','C09','B04'];
function loadingLane(k,p,half){
  const x=p.x,y=p.y-6,side=p.y<k.shore(x)?-1:1;
  const dx=side*(p.flip?1:-1)*Math.min(p.width*.59,42),u=x+dx,v=k.shore(u)+side*(half+20);
  const lead=p.id==='INDUSTRIAL_03'||p.id==='CRANE'?5:0;
  return [x,y-lead,x,mix(y,v,.34),u,mix(y,v,.68),u,v];
}
function offRoad(items,k,g){
  const samples=g.streets.flatMap(e=>e.points);
  for(const p of items)if(yardSites.includes(p.id)&&p.width>38){
    const [x,y,a,b,c,d,u,v]=loadingLane(k,p,g.half);
    const steps=Math.ceil(Math.hypot(u-x,v-y)/5);
    for(let i=1;i<steps;i++){
      const t=i/steps,s=1-t;
      samples.push([x*s**3+3*a*s*s*t+3*c*s*t*t+u*t**3,y*s**3+3*b*s*s*t+3*d*s*t*t+v*t**3]);
    }
  }
  return items.filter(p=>{
    if(!p.id.startsWith('NATURE'))return true;
    const x=p.x,y=p.y-p.height*.079;
    if(Math.abs(Math.abs(y-k.shore(x))-g.half-20)<9)return false;
    return !samples.some(([u,v])=>Math.abs(u-x)<8&&Math.abs(v-y)<7.5);
  });
}
// The rooms are independent of edge topology. A continuous platform leads
// to the ticket hall above and the dining gallery below. Thick walls cut
// deep into the surrounding bedrock and cast shadows across the floor.
// Multi-room station cutaway. The existing track bed remains the section
// axis; public ticketing and lower mechanical spaces have distinct floor
// fields, local light and heavier masonry edges attached to the enclosure.
function concourseChambers(c,g,k,items,left,right,top,floorY){
  const {w,variant,half}=g;
  const r=k.rng(g.seed^0x1d995f4d);
  const extent=right-left,blocks=extent>680?3:2;
  const colors=[
    {base:'#526861',faint:'#ead5a336',joint:'#1d363e55',rim:'#827e64',lamp:'#f8b75c82',mat:'ROAD_06',w:16,h:11},
    {base:'#847057',faint:'#f9dc9d63',joint:'#47393259',rim:'#a9815f',lamp:'#ffc57791',mat:'ROAD_04',w:19,h:10},
    {base:'#756262',faint:'#eecb9f4f',joint:'#41414c7c',rim:'#a3816c',lamp:'#eeb27585',mat:'ROAD_05',w:14,h:12},
    {base:'#515d60',faint:'#d9dab243',joint:'#2735376d',rim:'#7f8174',lamp:'#e6a75754',mat:'ROAD_06',w:21,h:12}
  ];
  const clearWall=(x,y)=>k.clear(x-3,y-6,6,12,1.6)&&
    !items.some(p=>x>p.left-3&&x<p.right+3&&y>p.top-6&&y<p.y+5);
  for(const side of [-1,1]){
    const north=side<0,edge=north?top+21:floorY-1;
    const middle=left+extent*(.39+.25*r());
    const ends=[left];
    if(blocks>2)ends.push(left+extent*(.19+.17*r()));
    ends.push(middle,right);
    for(let i=1;i<ends.length;i++){
      const a=ends[i-1]+3.3,b=ends[i]-3.3,W=b-a;
      if(W<=34)continue;
      const role=(north?0:2)+(i-1+(variant==='arcade'?1:0))%2,ink=colors[role];
      const depth=half+(north?63:62)+20*r(),taper=5+r()*17,ridge=8+r()*10;
      const boundary=x=>{
        const t=(x-a)/W,shape=Math.min(1,t*5,(1-t)*5);
        // Two semi-independent depths create a small vestibule at one
        // chamber end and a rear wall at the other.
        const F=k.shore(x)+side*(depth+shape*(i%2===0?taper+ridge*t:taper+ridge*(1-t)));
        return north?clamp(F,edge+25,floorY-75):clamp(F,top+58,edge-25);
      };
      const section=[];
      for(let x=a;x<=b;x+=Math.max(6,W/34))section.push([x,boundary(x)]);
      section.push([b,boundary(b)]);
      const room=points([[a,edge],[b,edge],...section.slice().reverse()]);
      room.closePath();
      c.save();c.clip(room);
      const y0=north?edge:Math.min(...section.map(p=>p[1])),
        y1=north?Math.max(...section.map(p=>p[1])):edge,H=y1-y0;
      rect(c,a,y0,W,H,ink.base);
      material(c,k,ink.mat,89,.19,a,y0,W,H);
      for(let row=0;row*ink.h<H;row++){
        const yy=y0+row*ink.h;
        line(c,points([[a,yy],[b,yy]]),ink.joint,role===3?.78:.58);
        line(c,points([[a,yy+.61],[b,yy+.61]]),ink.faint,.57);
        const step=ink.w*(role===3?1.45:1);
        for(let x=a+(row%2)*step/2;x<b;x+=step){
          rect(c,x,yy,.64,ink.h,ink.joint);
          if((row+Math.floor((x-a)/step))%6===0){
            c.save();c.globalAlpha=.49;
            rect(c,x+1,yy+1,step-2,Math.max(1,ink.h-2),ink.faint);
            c.restore();
          }
        }
      }
      const glowX=a+W*(.27+.46*r()),glowY=north?edge+H*.45:edge-H*.48;
      const shade=c.createLinearGradient(a,y0,b,y1);
      shade.addColorStop(0,'#13242913');shade.addColorStop(.45,'#ffffff00');
      shade.addColorStop(.78,'#111c2468');shade.addColorStop(1,'#0b141dc6');
      rect(c,a,y0,W,H,shade);
      wash(c,glowX,glowY,W*.58,Math.min(H*.68,91),ink.lamp);
      // Within each room the tiled floor has its own formal inlay.
      if(role===0||role===1){
        const ring=new Path2D(),rx=Math.min(58,W*.37),ry=Math.min(35,H*.29);
        ring.ellipse(glowX,glowY,rx,ry,0,0,tau);
        line(c,ring,'#372f4170',4.1);line(c,ring,'#e2be7689',.74);
        const ring2=new Path2D();ring2.ellipse(glowX,glowY,Math.max(1,rx-3),Math.max(1,ry-3),0,0,tau);
        line(c,ring2,'#f3d9955b',.74);
        for(let t=0;t<9;t++){
          let j=t*tau/9,xx=glowX+rx*.79*Math.cos(j),yy=glowY+ry*.8*Math.sin(j);
          dot(c,xx,yy,1.08,.76,'#fee2ab62');
        }
      }else{
        c.save();c.setLineDash([1,5]);c.lineCap='butt';
        line(c,points([[a+16,y0+6],[a+16,y1-4]]),'#f2b95289',2.2);
        c.restore();
      }
      c.restore();
      const seam=points(section);
      line(c,seam,'#252934a9',5.4);
      line(c,seam,ink.rim,2.85);
      line(c,seam,'#eece9a66',.88);
      // Tall sections have explicitly open intervals where beds, props or
      // a platform entrance cross the boundary.
      const wall=new Path2D();let run=[];
      const flush=()=>{if(run.length>=3)wall.addPath(points(run));run=[]};
      for(const [x,y] of section){if(clearWall(x,y))run.push([x,y]);else flush();}
      flush();
      c.save();c.translate(1.4,2.7);line(c,wall,'#181b2299',7.4);c.restore();
      line(c,wall,'#514d4b',4.4);
      line(c,wall,'#b79e7a',1.3);
      if(i<ends.length-1){
        const x=b+2.4,y=boundary(x);
        const min=Math.min(edge,y),max=Math.max(edge,y);
        const divider=new Path2D();let draw=false;
        for(let yy=min;yy<=max;yy+=4){
          if(!clearWall(x,yy)){draw=false;continue;}
          if(draw)divider.lineTo(x,yy);else divider.moveTo(x,yy);
          draw=true;
        }
        line(c,divider,'#222e356d',4.25);
        c.save();c.translate(-1.6,0);line(c,divider,'#c6a77d5f',1.04);c.restore();
        for(let yy=min+15;yy<max-11;yy+=35){
          if(!clearWall(x,yy))continue;
          const shadow=points([[x-4,yy+1],[x+1,yy],[x+9,yy+4],[x+4,yy+9]]);
          shadow.closePath();fill(c,shadow,'#1c2430ac');
          column(c,x,yy+2,15);
        }
      }
    }
  }
}
function concourse(c,g,k,items){
  const {w,h}=g, r=k.rng(g.seed^0x71a063), belt=railside(g);
  c.save();
  const slice=(x,y,width,height,tone)=>{
    if(height<4||width<4)return;
    rect(c,x,y,width,height,tone);
    material(c,k,'ROAD_06',124,.114,x,y,width,height);
    c.save();c.beginPath();c.rect(x,y,width,height);c.clip();
    const step=23;
    for(let q=-height*2;q<width+height*2;q+=step){
      const px=x+q;
      line(c,points([[px,y],[px+height*1.47,y+height]]),'#211e2338',.64);
      line(c,points([[px-1,y],[px-1+height*1.47,y+height]]),'#ffea9d13',.62);
      line(c,points([[px,y],[px-height*1.47,y+height]]),'#211e233e',.61);
    }
    c.restore();
  };
  const top=Math.max(58/g.s,69),left=clamp(w*.039,12,40),right=w-left;
  const floorY=h-36;
  // Broad stonework and the two full depth halls share a tiled threshold.
  rect(c,left-7,top-21,right-left+14,h-top-1,'#0b141c');
  rect(c,left-5,top-17,right-left+10,h-top-7,'#655143');
  rect(c,left-4,top-16,right-left+8,h-top-10,'#332f34');
  slice(left,top,right-left,floorY-top,g.variant==='interchange'?'#34464b':'#604533');
  concourseChambers(c,g,k,items,left,right,top,floorY);
  const wings=railside(g);
  line(c,wings,'#3b3531',2*g.half+145);
  line(c,wings,'#9c7858',2*g.half+141);
  line(c,wings,'#322c2c',2*g.half+138);
  line(c,wings,'#8d7058',2*g.half+132);
  c.save();c.globalAlpha=.24;line(c,wings,k.tile(c,'ROAD_02',153),2*g.half+132);c.restore();
  for(const side of [-1,1]){
    const at=d=>railside(g,side*(g.half+d));
    line(c,at(38),'#352d2e',2);line(c,at(41),'#ab825c',.85);
    for(let x=17;x<w;x+=15.3){
      const y=k.shore(x)+side*g.half;
      line(c,points([[x,y],[x,y+side*36]]),'#493932aa',.85);
      line(c,points([[x+1,y],[x+1,y+side*36]]),'#ffe9b02b',.5);
    }
    line(c,at(6),'#57382b',1.8);line(c,at(4),'#ffad29',3.04);
    c.save();c.setLineDash([1.3,2.2]);line(c,at(4),'#ffec9d',1.87);c.restore();
  }
  // Projecting bays and pilasters divide the halls into rooms. Keep their
  // doorways open at crossings and keep tall masonry outside every label.
  const blocked=(x,y,W,H)=>items.some(p=>p.left<x+W&&p.right>x&&p.y>y&&p.top<y+H)||!k.clear(x,y,W,H,1.1);
  function bay(x,y,W,H,side){
    c.save();c.translate(x,y);
    const shade=points([[0,H],[W,H],[W,0],[W+16,15],[W+16,H+19],[13,H+19]]);
    fill(c,shade,'#15172394');
    rect(c,0,0,W,H,'#1c2630');rect(c,2,0,W-4,H-5,'#273439');
    rect(c,5,0,W-11,H-7,'#17242b');
    for(let j=3;j<H-8;j+=7)rect(c,2,j,W-4,1,'#85624355');
    rect(c,0,H-9,W,4,'#876442');rect(c,0,H-8,W,1,'#dfae62');
    rect(c,0,H-5,W,6,'#3e3431');
    rect(c,1,H-12,W-2,2,'#326460');
    if(side<0)column(c,W-4,H+1,27);else column(c,4,H+1,27);
    c.restore();
  }
  // The cross section of a coffered wall under the ceiling.
  rect(c,left,top-8,right-left,30,'#293035');
  for(let x=left+2;x<right-18;x+=37){
    rect(c,x,top-6,32,24,'#151c26');
    rect(c,x,top-5,30,21,'#3c4941');
    rect(c,x+2,top-2,26,14,'#132830');
    for(let j=0;j<3;j++)rect(c,x+5+j*8,top,3,11,'#ce8a3655');
  }
  rect(c,left,top+19,right-left,4,'#704c32');rect(c,left,top+19,right-left,1,'#eacb83');
  rect(c,left,top+23,right-left,9,'#181a2370');
  for(const side of [-1,1]){
    const end=side<0?left:right;
    for(const y of [top+47,h*.304,h*.682,h*.792]){
      const diff=Math.abs(k.shore(end)-y);
      if(diff<g.half+76)continue;
      const H=clamp(44+r()*51,36,floorY-y);
      for(let W=Math.min(116,w*.22);W>=22;W-=11){
        const x=end+(side<0?0:-W);
        if(blocked(x-4,y-5,W+8,H+6))continue;
        bay(x,y,W,H,side);break;
      }
    }
  }
  // Recessed lamp niches and continuous bronze threshold strips.
  for(const x of [left,right]){
    rect(c,x-3,top,6,floorY-top,'#243235');
    rect(c,x-1.5,top,1.2,floorY-top,'#b68a50');
    for(let y=top+27;y<floorY;y+=78){
      if(Math.abs(k.shore(x)-y)<g.half+63||blocked(x-7,y-26,14,34))continue;
      rect(c,x-5,y-23,10,26,'#614532');column(c,x,y,27);
      lamp(c,x,y,.82);wash(c,x,y-10,31,42,'#ffa52a82');
    }
  }
  rect(c,left,floorY,right-left,12,'#594334');
  rect(c,left,floorY,right-left,1.5,'#c0955f');
  rect(c,left,floorY+6,right-left,3,'#1b272c');
  for(let x=left+6;x<right;x+=28)rect(c,x,floorY+1,2,10,'#231d24');
  for(let j=0;j<4;j++){
    const topHalf=j<2,px=(j%2?.79:.255)*w;
    const py=topHalf?h*.282:h*.772;
    wash(c,px,py,clamp(w*.36,95,210),125,'#15142598');
  }
  // The room partitions are not isolated furniture. Long glazed booking
  // counters back onto paneled walls, with benches sharing the same plinth.
  const rooms=[];
  const free=(x,y,W,H)=>!blocked(x,y,W,H)&&!rooms.some(q=>q[0]<x+W&&q[1]<y+H&&q[2]>x&&q[3]>y);
  function wallStrip(x,y,W,H){
    const rear=points([[x,y],[x+W,y],[x+W+12,y+8],[x+W+12,y+H+11],[x+12,y+H+11],[x,y+H]]);
    fill(c,rear,'#171625a7');
    rect(c,x,y,W,H,'#392b2a');rect(c,x+1,y+1,W-2,H-3,'#584334');
    for(let u=x+3;u<x+W-10;u+=11){
      rect(c,u,y+3,9,H-6,'#273839');rect(c,u+.8,y+4,6.8,H-9,'#163437');
      rect(c,u+1,y+4,1,H-10,'#b28a51');
    }
    for(const dy of [0,H-4]){
      rect(c,x,y+dy,W,4,'#754927');rect(c,x,y+dy,W,1.2,'#f4c17f');
    }
  }
  const roomAt=(tx,ty,kind,W,H)=>{
    let base;
    for(let i=0;i<144&&!base;i++){
      const a=i*2.39996,dr=8*Math.sqrt(i);
      const x=clamp(tx-W*.5+Math.cos(a)*dr,left+3,right-W-3);
      const y=clamp(ty-H*.5+Math.sin(a)*dr,top+14,floorY-H-3);
      if(Math.abs(y+H*.5-k.shore(x+W*.5))<g.half+H*.69+5)continue;
      if(free(x,y,W,H))base=[x,y];
    }
    if(!base)return false;
    const [x,y]=base;rooms.push([x-4,y-4,x+W+4,y+H+4]);
    const seat=kind==='seats',count=Math.max(2,Math.floor((W-9)/(seat?23:28)));
    const width=(W-10)/count;
    wallStrip(x,y,W,seat?13:H-2);
    for(let n=0;n<count;n++){
      const mid=x+5+(n+.5)*width;
      if(seat){
        k.art(c,'PROP_01',mid,y+H,width-2.5,{shadow:true});
        rect(c,mid-3,y+3,6,2.8,'#a77e49');
      }else{
        c.save();c.translate(mid,y+H);c.scale(width/40,width/40);
        furniture(c,k,{x:0,y:0,width:40,id:'CASH'},[]);c.restore();
        rect(c,mid-4,y+3,8,3.2,'#234237');rect(c,mid-2.5,y+4,5,.87,'#ffc063');
      }
    }
    for(const xx of [x+2,x+W-2]){
      lamp(c,xx,y+H-3,.87);wash(c,xx,y+H-12,29,22,'#eb892c8e');
    }
    return true;
  };
  for(let i=0;i<Math.max(1,Math.floor(w/420));i++){
    const inset=i*w/Math.max(1,Math.floor(w/420));
    const centers=[[.4,.16,'tickets'],[.44,.304,'seats'],[.42,.674,'seats'],[.75,.838,'tickets']];
    for(const [nx,ny,key] of centers){
      const x=inset+Math.min(415,w)*nx,y=ny*h;
      if(!roomAt(x,y,key,114,29))roomAt(x,y,key,76,25);
    }
  }
  // A bay track enters the smaller depot on the lower level.
  const shed=items.find(p=>p.id==='DEPOT');
  if(shed){
    const {x,y,width:w}=shed;
    c.save();
    const start=x+w*.28,base=y-w*.33;
    let run=start-left+8;
    for(let m=w*.78;m<run;m+=3){
      const px=start-m,py=base+m*.5125;
      if(py>floorY-4||!k.clear(px-4,py-w*.081,8,w*.162,0)){run=m-3;break;}
    }
    const p=points([[start-run,base+run*.5125],[start,base]]);
    c.beginPath();c.rect(left,top,g.w-left*2,floorY-top);c.clip();
    line(c,p,'#211d24',w*.205);line(c,p,'#584338',w*.185);
    for(let m=2;m<run;m+=Math.max(3,w*.053)){
      const px=start-m,py=base+m*.5125;
      line(c,points([[px-w*.032,py-w*.061],[px+w*.032,py+w*.061]]),'#2a2521',w*.03);
    }
    for(const sign of [-1,1]){
      c.save();c.translate(sign*w*.02,sign*w*.04);
      line(c,p,'#1f2422',2.38);line(c,p,'#d5b488',1.15);c.restore();
    }
    const ix=start-run,iy=base+run*.5125;
    const stop=points([[ix-w*.046,iy-w*.086],[ix+w*.046,iy+w*.086]]);
    line(c,stop,'#702c24',3.3);line(c,stop,'#ffa146',1.41);
    c.restore();
  }
  for(const p of items)if(p.big&&['C04','C10','VAULT','ARCH','STALL','HALL'].includes(p.id)){
    const span=p.width*(p.id==='HALL'?1.07:1.05);
    const height=Math.min(25,p.height*.5);
    if(p.id!=='ARCH')wallStrip(p.x-span*.5,p.y-height-1,span,height);
    if(p.id==='HALL'||p.id==='VAULT'){
      const side=p.x<w*.5?-1:1,edge=p.x+side*span*.5;
      const far=side<0?left:right;
      const x=Math.min(edge,far);
      if(Math.abs(far-edge)<54&&Math.abs(far-edge)>4)wallStrip(x,p.y-height,Math.abs(edge-far),height);
    }
  }
  // The platform lamps throw pools of light away from the dark side walls.
  for(const side of [-1,1])for(let x=28;x<w;x+=83){
    const y=k.shore(x)+side*(g.half+28);
    wash(c,x,y,57,39,'#ffb94079');
    if(!blocked(x-9,y-39,18,42)){
      fill(c,points([[x-4,y],[x+5,y],[x+20,y+11],[x+13,y+11]]),'#2f2327b8');
      column(c,x,y,33);lamp(c,x,y-6,.77);
    }
  }
  for(const p of items)if(p.big){
    const width=Math.max(37,p.width),x=p.x,y=p.y;
    wash(c,x,y-width*.22,width*1.18,width*.87,'#ffac387f');
    wash(c,x,y+3,width*.77,width*.37,'#ffbc4fbd');
    if(p.id==='HALL'||p.id==='C04'){
      for(const s of [-1,1]){
        const right=x+s*width*.59;
        if(!blocked(right-5,y-20,10,23))lamp(c,right,y,.94);
      }
    }
  }
  c.restore();
  return rooms;
}
function walkways(c,g,k,items,under){
  if(under)return concourse(c,g,k,items);
  const {w,h,half}=g;
  const concrete=railside(g),lane=new Path2D(),trails=new Path2D();
  // The dark firing yard and the assembly apron are wings of the main
  // freight platform, projected to the backs of their associated buildings.
  const depots=new Path2D();
  for(const p of items){
    if(!(p.big&&['FOUNDRY','B04','CRANE','C09','A09'].includes(p.id)||p.id==='SILO'&&p.width>29))continue;
    const W=Math.max(64,p.width*1.28),x=p.x;
    const dir=p.y<k.shore(x)?-1:1;
    const bound=x=>k.shore(x)+dir*(half+56);
    const Y=p.y+(dir<0?-p.height*.42:p.id==='FOUNDRY'?49:29);
    if(dir*(Y-bound(x))<4)continue;
    const l=x-W*.77,t=x+W*.6,z=dir*-1;
    const slab=points([[l,bound(l)],[l,Y+z*22],[l+21,Y],[t-23,Y],[t,Y+z*19],[t,bound(t)],[x,bound(x)]]);
    slab.closePath();depots.addPath(slab);
  }
  c.save();c.lineJoin='bevel';
  line(c,depots,'#6e4935',3);line(c,depots,'#e1b276',1.82);
  fill(c,depots,'#b39a85a3');c.clip(depots);material(c,k,'ROAD_05',102,.38,0,0,w,h);
  for(let xx=1;xx<w;xx+=22)rect(c,xx,0,.67,h,'#6b43344b');
  for(let yy=3;yy<h;yy+=15)rect(c,0,yy,w,.59,'#fedf8e4f');
  c.restore();
  line(c,concrete,'#62544b',2*half+129);
  line(c,concrete,'#ae9b83',2*half+126);
  c.save();c.globalAlpha=.39;line(c,concrete,k.tile(c,'ROAD_04',105),2*half+126);c.restore();
  c.save();c.lineCap='butt';c.lineJoin='bevel';
  for(const side of [-1,1]){
    const at=d=>railside(g,side*(half+d));
    lane.addPath(at(34));
    line(c,at(3),'#674328',2.8);line(c,at(2),'#ebbf8c',.95);
    line(c,at(25),'#73563e',.8);
    c.save();c.setLineDash([1.16,21.5]);line(c,at(14),'#f4cd8d',16);c.restore();
    const pipeline=at(62);
    line(c,pipeline,'#5e3429',5.3);line(c,pipeline,'#c95f31',3.7);line(c,at(61.35),'#ffaf58',1.13);
    c.save();c.setLineDash([1.4,9.2]);line(c,pipeline,'#885537',6);c.restore();
    line(c,at(81),side===-1?'#b4aa92':'#996f57',14);
    c.save();c.globalAlpha=.37;line(c,at(81),k.tile(c,'ROAD_05',89),13);c.restore();
    line(c,at(81),side===-1?'#cdc0a1':'#c3a184',1.22);
  }
  for(const p of items){
    if(!p.big||!yardSites.includes(p.id)||p.width<38)continue;
    const sign=p.y>k.shore(p.x)?1:-1,x=p.x;
    const y=k.shore(x)+sign*(half+34),z=p.y-p.height*.097;
    if(Math.abs(y-z)<12)continue;
    const dx=Math.min(24,Math.abs(y-z)*.27)*sign;
    lane.moveTo(x,z);lane.lineTo(x+dx,y);
  }
  line(c,lane,'#805532',11.3);line(c,lane,'#997051',10.2);
  c.save();c.globalAlpha=.5;line(c,lane,k.tile(c,'ROAD_02',91),9.4);c.restore();
  c.save();c.setLineDash([4,8]);line(c,lane,'#ffefbb85',.78);c.restore();
  // The residential lanes stop at the outer factory gates.
  for(const p of g.streets)if(p.width<8&&p.points.every(([x,y])=>Math.abs(k.shore(x)-y)>half+111))
    trails.addPath(path(p.d));
  for(const p of items)if(/^HOUSE|^SHOP|^A04/.test(p.id)){
    const n=g.nodes.reduce((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)<Math.hypot(b.x-p.x,b.y-p.y)?a:b);
    if(Math.hypot(n.x-p.x,n.y-p.y)>123)continue;
    trails.moveTo(p.x,p.y-5);trails.bezierCurveTo(p.x,p.y+17,n.x,p.y,n.x,n.y);
  }
  k.road(c,trails,4.9);c.restore();
}
function freightStacks(c,g,k){
  // Pallets, coils and spare lumber are grouped on the apron that runs
  // beside the rails. A gap stays open for bridge and ramp access.
  const r=k.rng(g.seed^0x313fac2);
  for(const side of [-1,1])for(let x=-8;x<g.w;x+=47+r()*31){
    const y=k.shore(x)+side*(g.half+16);
    if(!k.clear(x-19,y-15,38,21,4))continue;
    const slope=(k.shore(x+13)-k.shore(x-13))/26;
    c.save();c.translate(x,y);c.transform(1,slope,0,1,0,0);
    const tone=choose(r,['#8a3d24','#276562','#964524','#946023']);
    for(let j=0;j<2;j++){
      const px=j*17-17,py=j?-2:-6;
      rect(c,px+2,py,16,6,'#45231c88');
      rect(c,px,py-5,15,9,tone);
      rect(c,px,py-5,15,4,'#ffdb8c8a');
      rect(c,px,py-5,15,.72,'#ffe3a7');
      for(let m=0;m<5;m++)rect(c,px+1+m*3,py,1,3,'#28192068');
      rect(c,px+2,py-5,1,9,'#302a25b8');rect(c,px+12,py-5,1,9,'#302a25b8');
    }
    c.restore();
  }
}
function crane(c){
  // Riveted traveling crane on a pair of wide concrete sleepers.
  function truss(x,y,u,v,h){
    const a=Math.atan2(v-y,u-x),len=Math.hypot(u-x,v-y),steps=Math.ceil(len/h);
    c.save();c.translate(x,y);c.rotate(a);
    const p=new Path2D();
    p.moveTo(0,0);p.lineTo(len,0);p.lineTo(len,h);p.lineTo(0,h);p.closePath();
    for(let i=0;i<steps;i++){
      const x=i/steps*len;p.moveTo(x,0);p.lineTo(x,h);p.lineTo((i+1)/steps*len,0);
    }
    line(c,p,'#843016',2.35);line(c,p,'#f16b18',1.51);
    rect(c,0,-.7,len,.74,'#ffce45');rect(c,0,h-.75,len,.81,'#ffb329');
    for(let i=0;i<=steps;i++)dot(c,i*len/steps,h,.48,.48,'#ffecd5');
    c.restore();
  }
  for(const x of [-7,27]){
    rect(c,x-5,-6,13,5,'#8f6344');rect(c,x-4,-7,12,4,'#eacb8f');
    rect(c,x-3,-10,10,4,'#79401e');rect(c,x-3,-10,10,1,'#ffab25');
  }
  truss(-6,-8,10,-58,7);truss(27,-7,11,-58,7);
  truss(-2,-25,27,-25,4);truss(-40,-61,44,-67,8);
  line(c,'M-39 -62L12 -86L42 -68M-34 -60L11 -82L36 -67','#613523',.9);
  truss(9,-62,12,-86,4.5);
  rect(c,5,-55,18,4,'#843018');rect(c,6,-56,16,2.5,'#ffac22');
  rect(c,-8,-53,16,14,'#8b3414');rect(c,-7,-52,14,11,'#fc7d10');
  rect(c,-5,-51,10,7,ramp(c,-51,7,'#173a43','#46a6ac','#afe0cb'));rect(c,-.5,-51,1.15,7,'#ffaa28');
  rect(c,-9,-54,18,2.2,'#ffca42');
  rect(c,30,-67,14,14,ramp(c,-67,14,'#f8b541','#cb4a12'));
  for(let i=0;i<4;i++)rect(c,31+3*i,-64,1,9,'#732014a3');
  for(const px of [-31,-26])rect(c,px,-53,.9,25,'#452c1c');
  rect(c,-33,-30,10,4,'#b53f16');rect(c,-32,-30,8,2,'#ffc03e');
  line(c,'M-28 -26L-28 -23M-42 -17L-28 -24L-16 -17','#573122',1.09);
  rect(c,-44,-18,30,13,'#692b1d');rect(c,-44,-18,30,11.7,'#2a747e');
  rect(c,-44,-18,30,1.86,'#77c4ba');rect(c,-44,-7,30,1,'#388c99');
  for(let x=-42;x<=-16;x+=3.4){
    rect(c,x,-15.6,1,8,'#174653');rect(c,x+1,-15.6,.73,8,'#71b7b2');
  }
  rect(c,-23,-15,5.6,2.5,'#fff7c1');
  dot(c,14,-88,1.79,1.75,'#d4340b');dot(c,13.6,-88.4,.97,.97,'#fff9ca');
}
function tower(c){
  for(const [x,z] of [[-12,-6],[12,6]]){
    line(c,'M'+x+' 0L'+z+' -30','#5e3220',3);
    line(c,'M'+x+' 0L'+z+' -30','#c98840',1.35);
  }
  line(c,'M-10 -5L9 -23M-8 -23L10 -5','#74442e',1.8);
  rect(c,-14,-47,28,21,'#7f3216');
  for(let x=-13;x<13;x+=3)rect(c,x,-47,2.85,20,x<2?'#df7333':'#be4a27');
  const g=c.createLinearGradient(-14,0,14,0);
  ['#59201294','#ffe5868c','#bd4a2400','#5d1b18a0'].forEach((v,i)=>g.addColorStop(i/3,v));
  rect(c,-14,-47,28,21,g);
  for(const j of [-44,-30]){
    rect(c,-14.7,j,29.4,2.4,'#2e4b48');rect(c,-14.7,j,29.4,.76,'#f4c87e');
  }
  fill(c,'M-16 -46L0 -57L16 -46Z',ramp(c,-57,11,'#184142','#64a783','#235654'));
  fill(c,'M-16 -46L0 -57L-5 -46Z','#e0e9b797');
  rect(c,-16,-47,32,1.1,'#ffca6f');
  rect(c,-15,-26,30,3,'#775125');rect(c,-15,-26,30,1,'#e8b969');
}
function kiosk(c){
  rect(c,-17,-25,34,25,'#714521');
  rect(c,-16,-24,32,22,ramp(c,-24,22,'#683622','#fc9f3c','#91461d'));
  for(let x=-14;x<=10;x+=8){
    rect(c,x,-23,6,16,ramp(c,-23,16,'#f6a325','#ffef9b','#ed8317'));
    rect(c,x+1,-21,1.3,12,'#ffffbe89');
  }
  rect(c,-16,-9,32,8,'#255351');rect(c,-16,-8,32,1,'#ebb65c');rect(c,-16,-3,32,1,'#daa952');
  fill(c,'M-19 -23L-11 -33H11L19 -23Z',ramp(c,-33,9,'#235052','#4ca8a3','#26625a'));
  for(let i=0;i<7;i++){
    const x=-16.3+i*5.45;
    dot(c,x,-22.5,2.7,2.5,i%2?'#e99d38':'#fff5a1');
  }
  line(c,'M-19 -23H19M-12 -33H12','#754114',1.13);
  dot(c,0,-34,2,2,'#f4af31');dot(c,-.36,-34,.95,.95,'#ffffaa');
}
// Silver silos and bound timber use the same vanishing angles as the
// warehouse art, with a darker coaming and reflected light along the barrels.
function coilCargo(c,kind){
  if(kind==='COALS'){
    // Open coal skip in dark slate planking with an iron rim.
    const side=points([[-17,-19],[16,-19],[12,-3],[-13,-3]]);
    fill(c,side,'#314c4b');line(c,side,'#322825',1.4);
    rect(c,-17,-19,34,3,'#243b3e');
    rect(c,-13,-6,26,1.5,'#b4602d');
    for(let i=0;i<5;i++){rect(c,-12+6*i,-16,.96,12,'#8d977d')}
    for(let i=0;i<23;i++){
      const x=(i*7%27)-13,y=-18-(i*11%5)-Math.floor((16-Math.abs(x))*.35);
      dot(c,x,y,3.1,2.3,'#25262d');
      dot(c,x-.8,y-1,1.7,.73,'#666265');
    }
    rect(c,-17,-17,34,.93,'#dec596');
  }else{
    for(let j=0;j<2;j++)for(let i=0;i<3-j;i++){
      const x=-14+8*i+4*j,y=-5-j*7;
      const p='M'+x+' '+y+'l13 -8';
      line(c,p,'#3b3e43',8.55);line(c,p,'#889195',6.9);
      line(c,'M'+x+' '+(y-1.65)+'l13 -8','#e6d7b5',1.35);
      dot(c,x,y,4.57,4.49,'#464140');dot(c,x,y,3.77,3.73,'#bdb496');
      dot(c,x,y,2.91,2.87,'#282934');dot(c,x+.4,y+.43,2.13,2.24,'#474a47');
    }
    line(c,'M-9 -17l17 1l5 8','#a45723',2.6);
    line(c,'M-9 -17l17 1l5 8','#f4a336',1.1);
  }
}
function cargo(c,kind){
  if(kind==='TIMBER'){
    for(let j=0;j<3;j++)for(let i=0;i<4-j;i++){
      const x=-17+2.62*j+5.25*i,y=-3-4.2*j;
      const p='M'+x+' '+y+'l17 -8';
      line(c,p,'#77381a',5.67);line(c,p,'#b95c2c',4.96);
      line(c,'M'+x+' '+(y-1.7)+'l17 -8','#eb9542',1.48);
      dot(c,x,y,2.78,2.66,'#633312');dot(c,x,y,2.29,2.19,'#ffc55e');
      dot(c,x,y,1.37,1.25,'#ca762e');dot(c,x-.1,y,.65,.65,'#ffdf8c');
    }
    for(let dx=0;dx<2;dx++){
      const x=-10+dx*8,y=-15.5-dx*3.61;
      const p='M'+x+' '+y+'l10 -.5l6.4 9.12';
      line(c,p,'#3f2b25',2.35);line(c,p,'#6b7771',1.32);
    }
  }else{
    for(const [x,y,h] of [[9,-5,28],[-9,-3,34]]){
      const g=c.createLinearGradient(x-9,0,x+9,0);
      ['#6f6660','#d3c4a0','#fff6d8','#bfc0b7','#968673','#6e645b'].forEach((v,i)=>g.addColorStop(i/5,v));
      dot(c,x+1,y,10.5,3,'#73503d');dot(c,x,y-1,9.4,3,g);
      rect(c,x-9,y-h,18,h-1,g);
      for(let step=0;step<4;step++){
        const py=y-h+4+step*(h-8)/4;
        const rim='M'+(x-9)+' '+py+'q9 3 18 0';
        line(c,rim,step===0?'#b24926':'#73624d',step===0?3.5:.87);
        line(c,'M'+(x-9)+' '+(py+.74)+'q9 3 18 0','#ffe5ac',.54);
      }
      dot(c,x,y-h,9.5,3.1,'#7f6146');dot(c,x,y-h-.61,9.3,2.8,'#fff5d0');
      dot(c,x,y-h-.7,7.4,2.1,'#c4b7a0');
      rect(c,x-2,y-h-3.5,4,3,'#87664a');dot(c,x,y-h-3.4,2.4,.82,'#ffe0a9');
      rect(c,x+5.1,y-h,1.02,h-1,'#ffeab8');
    }
  }
}
function pointwork(c,g,k,under){
  const {w,variant}=g;
  if(variant!=='interchange'&&variant!=='siding')return;
  // Real turnouts run from one track to the other. Short levers, a pair of
  // check rails and a signal box make the interchange legible at phone scale.
  const direct=variant==='siding'?1:-1;
  for(let step=0;step<w;step+=395){
    const start=step+52,span=Math.min(136,(w-step)*.37);
    if(span<63)continue;
    const pathAt=dy=>{
      const p=new Path2D();
      for(let i=0;i<=40;i++){
        const t=i/40,x=start+t*span;
        const y=k.shore(x)+direct*(11-22*t*t*(3-2*t))+dy;
        if(i)p.lineTo(x,y);else p.moveTo(x,y);
      }
      return p;
    };
    line(c,pathAt(0),under?'#452a1dc7':'#6b4630c4',12.2);
    for(let i=0;i<26;i++){
      const t=i/26,x=start+t*span,y=k.shore(x)+direct*(11-22*t*t*(3-2*t));
      rect(c,x,y-6.7,2.36,13.4,under?'#966b40':'#97603b');
      rect(c,x,y-6.7,.49,13.4,'#ffcc88');
    }
    for(const d of [-4.35,4.35]){
      const p=pathAt(d);
      line(c,p,'#2c2320',2.61);line(c,p,'#b6af98',1.57);line(c,pathAt(d-.4),'#fff6dc',.73);
    }
    const x=start+span*.68,y=k.shore(x)+direct*20;
    rect(c,x-3,y-2,6,3.6,'#403729');rect(c,x-2.2,y-1.8,4.4,1.89,'#ffc334');
    rect(c,x+1,y-3,3,1,'#fdf8b1');
  }
}
function variantFloor(c,g,k){
  const {variant,w}=g;
  if(variant==='arcade'){
    // A jade gallery with continuous columns at both platform thresholds.
    for(const side of [-1,1]){
      const strip=railside(g,side*73);
      line(c,strip,'#884b2f',31.8);line(c,strip,'#efb858',30.2);
      line(c,strip,'#215c54',26.9);line(c,strip,'#86b49a',22);
      c.save();c.lineCap='butt';c.setLineDash([1.8,5.2]);line(c,strip,'#f7eab771',20);c.restore();
    }
  }else if(variant==='interchange'){
    for(const side of [-1,1]){
      const floor=railside(g,side*67);
      line(c,floor,'#a75f2a',69);line(c,floor,'#fff3b3',65);line(c,floor,'#e5ac5d',62);
      line(c,floor,'#f6d7a3',58);
      c.save();c.lineCap='butt';c.setLineDash([1,15]);line(c,floor,'#97602e54',57);c.restore();
    }
  }else if(variant==='yard'){
    const field=railside(g);
    line(c,field,'#b4783a',2*g.half+226);
    line(c,field,'#fff09e',2*g.half+222);
    line(c,field,'#d79962',2*g.half+217);
    c.save();c.globalAlpha=.54;line(c,field,k.tile(c,'ROAD_05',109),2*g.half+214);c.restore();
    for(const side of [-1,1]){
      const lineAt=d=>railside(g,side*(g.half+d));
      line(c,lineAt(83),'#e9ac6d',36);
      line(c,lineAt(67),'#ffe99a',1.42);line(c,lineAt(100),'#ffe99a',1.42);
      c.save();c.lineCap='butt';c.setLineDash([1.1,22]);line(c,lineAt(84),'#fff4ae',31);c.restore();
    }
  }
  if(variant==='siding'){
    for(let x=0;x<w;x+=54){
      wash(c,x,k.shore(x)-118,70,97,'#d79e50a3');
      wash(c,x+17,k.shore(x)+105,76,78,'#f6be59ba');
    }
  }
}
function colonnade(c,x,y,w){
  c.save();c.translate(x,y);c.scale(w/79,w/79);
  for(let i=-1;i<=1;i++){
    const u=i*28;
    column(c,u,0,31);
    if(i===1)break;
    const p='M'+u+' -23a14 14 0 0 1 28 0';
    line(c,p,'#72542b',7.85);line(c,p,'#e19b43',6.73);
    line(c,p,'#174947',5.12);line(c,p,'#3c8576',3.18);line(c,p,'#9cd5ad',.83);
    rect(c,u+13.5,-36,1,7,'#704324');rect(c,u+11,-30,6,1.5,'#754524');
    dot(c,u+14,-26,2.4,3.44,'#fff3a3');wash(c,u+14,-26,9,9,'#fff17ec9');
  }
  rect(c,-35,-42,70,3.4,'#275551');rect(c,-35,-42,70,.74,'#ffe694');
  rect(c,-34,-39,68,.72,'#d98d33');
  c.restore();
}
function rosette(c,it){
  const {x,y,width:w}=it;
  c.save();c.translate(x,y-w*.04);c.scale(w/100,w/100);
  const p=new Path2D();p.ellipse(0,0,81,45,0,0,tau);
  fill(c,p,'#ffe4a6ae');line(c,p,'#b46627',2.75);line(c,p,'#fbf6c4',1.47);
  for(let i=0;i<40;i++){
    const a=i*tau/40,petal=new Path2D();
    c.save();c.scale(1,.545);c.rotate(a);
    petal.moveTo(47,0);petal.lineTo(63,-5);petal.lineTo(78,0);petal.lineTo(63,5);petal.closePath();
    fill(c,petal,i%2?'#d18a33c9':'#479485bf');
    line(c,petal,'#fff4c6',.89);c.restore();
  }
  c.restore();
}
// New district-native asset, constructed as a fixed orthographic shell.
// Bay doors, masonry and roof depth are drawn in shared view with the apron,
// unlike the previous detached house with a mismatched viewing angle.
function freightShed(c,k,it){
  const {x,y,width:w,id,flip}=it, brick=id==='C09',O=flip?-1:1;
  c.save();c.translate(x,y);c.scale(w/99,w/99);
  const poly=ps=>{const q=points(ps);q.closePath();return q};
  const ink=brick?{
    front:['#b86b4c','#dc9264','#ad664c'], side:['#bc7955','#784e42'],
    roof:['#8ea19b','#5d7e78','#456760'], ridge:'#e0c29d',door:'#59493d',trim:'#ebb688'
  }:{front:['#b89978','#e4c59e','#b89066'],side:['#af8e6d','#756050'],
    roof:['#929aa3','#607884','#3f596a'],ridge:'#d1cfc0',door:'#455b64',trim:'#f1d3a5'};
  // True building contact and one consistent cast, beneath all faces.
  fill(c,poly([[-46,-5],[-9,-14],[42,-4],[48,-1],[63,7],[52,15],[-28,11],[-48,2]]),'#45342c50');
  const front=poly([[-45,-29],[34,-29],[34,0],[-45,0]]);
  const side=poly([[34,-29],[47,-36],[47,-7],[34,0]]);
  fill(c,front,ramp(c,-30,30,...ink.front));
  fill(c,side,ramp(c,-38,38,...ink.side));
  c.save();c.clip(front);
  material(c,k,'ROAD_05',89,.22,-45,-30,79,30);
  for(let row=0;row<7;row++){
    const yy=-27+row*4.27;
    rect(c,-45,yy,80,.52,brick?'#784f405c':'#856b595e');
    for(let col=0;col<12;col++){
      const xx=-47+col*7.8+row%2*3.9;
      rect(c,xx,yy,.49,4.2,brick?'#82473845':'#9a785a41');
    }
  }
  c.restore();
  // Sawtooth running the length of one connected roof. Rows run with the
  // façade; projected side planes and the front return all sit on one shell.
  const start=-47,span=82,bays=3,step=span/bays;
  for(let i=0;i<bays;i++){
    const a=start+i*step,b=a+step,t=a+step*.33;
    const left=poly([[a,-31],[t,-49],[t+14,-57],[a+14,-38]]);
    const top=poly([[t,-49],[b,-31],[b+14,-38],[t+14,-57]]);
    fill(c,left,ramp(c,-57,27,ink.roof[1],ink.roof[2]));
    fill(c,top,ramp(c,-57,27,...ink.roof));
    c.save();c.clip(top);
    for(let j=1;j<7;j++){
      const v=j/7,u=t+(b-t)*v,y=-49+18*v;
      line(c,points([[u,y],[u+14,y-7.6]]),'#182e3d63',.7);
      line(c,points([[u+.85,y+.1],[u+14.85,y-7.5]]),'#e9dccd41',.61);
    }
    c.restore();
    line(c,points([[t,-49],[t+14,-57],[b+14,-38]]),ink.ridge,1.12);
    fill(c,poly([[a,-31],[t,-49],[b,-31]]),brick?'#9c6452':'#8b795e');
    line(c,points([[a,-31],[t,-49],[b,-31]]),ink.trim,1.15);
    // Clerestory glints sit inside the gable, not on the wall.
    const skylight=poly([[t-2,-43],[t+8,-37],[t+3,-35],[t-6,-40]]);
    fill(c,skylight,'#263e44');line(c,skylight,'#e6b47d',.66);
  }
  rect(c,-46,-31,81,3.3,brick?'#795446':'#6f6959');
  rect(c,-46,-31.4,81,1.06,ink.trim);
  line(c,points([[34,-29],[47,-36]]),'#e3bb856e',1.32);
  const wallBases=[-31,-6,21];
  for(const [i,u] of wallBases.entries()){
    const gateway=new Path2D();
    gateway.moveTo(u-9.7,-1.4);gateway.lineTo(u-9.7,-18);
    gateway.quadraticCurveTo(u,-25,u+9.7,-18);gateway.lineTo(u+9.7,-1.4);gateway.closePath();
    fill(c,gateway,'#554436');line(c,gateway,ink.trim,2.12);
    c.save();c.clip(gateway);
    rect(c,u-8.4,-21,16.8,21,ramp(c,-21,21,'#242c2b',ink.door,brick?'#986e4b':'#819087'));
    if(i===1){
      rect(c,u-7,-16,14,16,ramp(c,-16,16,'#2e3835','#4f584e','#d19d67'));
      rect(c,u-2,-14,4,9,'#d7a15d');rect(c,u-2,-14,1,9,'#ffe1a0');
      rect(c,u+1,-14,.75,9,'#513a2e');
    }else{
      for(let j=0;j<6;j++){
        const yy=-17+j*2.7;
        rect(c,u-9,yy,18,.48,'#272b2b87');
        rect(c,u-9,yy+.65,18,.36,'#dec8a754');
      }
    }
    c.restore();
    const sill=points([[u-10,-1],[u+10,-1],[u+11,.72],[u-11,.72]]);sill.closePath();
    fill(c,sill,'#d2ac8d');
    if(i===1){wash(c,u,-1,15,7,'#ffbe626a');dot(c,u,-21,.83,.7,'#ffdd98')}
  }
  for(const xx of [-44,-18,7,33]){
    rect(c,xx,-29,2.2,29,brick?'#9a5b46':'#ac8864');
    rect(c,xx,-29,.75,29,ink.trim);
  }
  // Recessed side loading door and downpipe cast along the side wall.
  const wing=poly([[36,-18],[43,-22],[43,-8],[36,-4]]);
  fill(c,wing,'#55493e');line(c,wing,'#b49977',.74);
  line(c,points([[45,-34],[45,-9],[42,-4]]),'#544d41',1.95);
  line(c,points([[45.5,-34],[45.5,-9],[42.5,-4]]),'#c6b293',.72);
  if(O===-1){
    rect(c,-37,-27,10.1,2.0,'#4e6861');
    rect(c,-35.6,-26.4,7.3,.62,'#f4d29e');
  }else{
    rect(c,17,-27,10.1,2.0,'#4e6861');
    rect(c,18.2,-26.4,7.3,.62,'#f4d29e');
  }
  c.restore();
}
// New ornamental stair: the visible risers and rail continue the geometry
// of the station flooring. Nothing is pasted into a frame or texture card.
// Two joined workshops on the same dimensional service court. Their
// material, orientation and access match the railway siding, not houses.
function estateHall(c,k,it){
  const {x,y,width:w,id}=it,heavy=id==='BOILERHOUSE';
  const ratio=heavy?.83:.59,H=w*ratio;
  c.save();c.translate(x,y);c.scale(w/110,w/110);
  const solid=(ps,ink)=>{const P=points(ps);P.closePath();fill(c,P,ink);return P};
  const shadow=solid([[-45,-4],[34,-11],[50,-15],[59,-8],[68,4],[62,10],[41,13],[-24,8]],'#493a325b');
  const front=solid([[-48,-31],[38,-31],[38,0],[-48,0]],ramp(c,-34,35,
    heavy?'#86574c':'#bdad91',heavy?'#ac7159':'#d4bf9f',heavy?'#bb775d':'#a68563'));
  const side=solid([[38,-31],[50,-41],[50,-8],[38,0]],ramp(c,-40,40,'#967b62','#6d524a'));
  c.save();c.clip(front);material(c,k,'ROAD_05',58,.25,-49,-32,88,32);
  for(let yy=-29,j=0;yy<0;yy+=3.45,j++){
    rect(c,-49,yy,88,.45,'#654b448e');
    for(let xx=-50+j%2*3.33;xx<39;xx+=6.66)rect(c,xx,yy,.4,3.45,'#714c4261');
  }
  c.restore();
  solid([[-49,-31],[-35,-45],[49,-45],[38,-31]],ramp(c,-46,15,'#48706b','#75857b','#aaa898'));
  solid([[-35,-45],[-22,-57],[57,-57],[49,-45]],ramp(c,-57,12,'#a8a89a','#6e8d89','#517675'));
  solid([[38,-31],[49,-45],[57,-57],[56,-43],[50,-40]],'#426b65');
  for(let n=0;n<8;n++){
    const X=-42+n*10.28;
    const p=points([[X,-32],[X+11,-44],[X+24,-56]]);
    line(c,p,'#31544f9e',.77);line(c,points([[X+.75,-32],[X+11.75,-44],[X+24.75,-56]]),'#e7e0b956',.62);
  }
  line(c,points([[-35,-45],[49,-45],[57,-57]]),'#dacba088',.83);
  line(c,points([[-50,-31],[40,-31],[51,-41]]),'#d9af82',1.82);
  rect(c,-49,-32,88,1.05,'#ebd2a3a4');
  for(const [i,u] of [-33,-4,23].entries()){
    rect(c,u-9.2,-21,18.4,20.6,'#6f5647');
    const niche=new Path2D();niche.moveTo(u-8,0);niche.lineTo(u-8,-16);
    niche.quadraticCurveTo(u,-22,u+8,-16);niche.lineTo(u+8,0);niche.closePath();
    fill(c,niche,ramp(c,-21,21,'#323b38','#41514c','#705648'));line(c,niche,'#dbbc90',.96);
    if(i===1){
      rect(c,u-6,-8,12,8,'#ad763d');
      line(c,points([[u-6,-8],[u+6,0],[u+6,-8],[u-6,0]]),'#d4ac60',1.06);
      wash(c,u,-.9,11,5,'#f2a83d66');
    }else{
      for(let n=0;n<5;n++)rect(c,u-6,-15+n*2.88,12,.55,'#aba08b');
    }
    rect(c,u-9,-1,18,1.02,'#ecd1a4');
    rect(c,u-10.5,-24,21,2.4,'#655043');rect(c,u-9.5,-25,19,1.03,'#e4c79f');
  }
  for(const u of [-46,-20,9,36]){
    rect(c,u,-29,2.65,27,'#9e765b');rect(c,u,-30,.78,27,'#e7b58b');
  }
  if(heavy){
    // Boiler exhaust stack projecting out of the rear, and its fixed shadow
    // falls only on the roof plane.
    const px=28;
    solid([[px-5,-47],[px+5,-47],[px+20,-37],[px+11,-37],[px+2,-44]],'#203d415e');
    rect(c,px-4,-82,8,33,ramp(c,-82,33,'#ad6d50','#bb8362','#945f50'));
    rect(c,px+2,-81,2,31,'#735049');
    rect(c,px-5,-82,10,3.6,'#8b5342');rect(c,px-4.9,-83,10,1,'#efc68c');
    for(let s=0;s<4;s++)rect(c,px-4,-74+s*5.5,8,.64,'#774d458d');
  }else{
    const awning=solid([[-40,-25],[-15,-25],[-12,-21],[-42,-21]],'#e0ad72');
    line(c,awning,'#b17750',.81);
    for(let i=0;i<7;i++){
      const s=-39+i*3.8;line(c,points([[s,-25],[s-.4,-21]]),'#94624d95',.54);
    }
  }
  c.restore();
}
function hallStair(c,it,lights){
  const {x,y,width:w,flip}=it,dir=flip?-1:1;
  const q=ps=>{const p=points(ps.map(([a,b])=>[a*dir,b]));p.closePath();return p};
  c.save();c.translate(x,y);c.scale(w/40,w/40);
  fill(c,q([[-18,-2],[11,-9],[23,-4],[27,0],[11,4],[-18,3]]),'#191d26aa');
  const A=[-17,0],B=[7,0],C=[19,-23],D=[-4,-23], E=[-7,-32],F=[18,-32],G=[23,-24];
  fill(c,q([A,B,[10,3],[-17,3]]),'#463b34');
  fill(c,q([B,C,G,[23,-21],[11,-3],[10,3]]),ramp(c,-24,26,'#625644','#5d4a37','#2b3236'));
  fill(c,q([D,E,F,G,C]),ramp(c,-32,9,'#4c7a70','#648676','#a08d67'));
  fill(c,q([A,B,C,D]),ramp(c,-24,24,'#74867c','#b1a584','#cdb893'));
  for(let i=0;i<10;i++){
    const t=(i+.05)/10,u=(i+1)/10;
    const a=[mix(A[0],D[0],t),mix(A[1],D[1],t)],b=[mix(B[0],C[0],t),mix(B[1],C[1],t)];
    const v=[mix(B[0],C[0],u),mix(B[1],C[1],u)],d=[mix(A[0],D[0],u),mix(A[1],D[1],u)];
    fill(c,q([a,b,[v[0],v[1]+1],[d[0],d[1]+1]]),i%3?'#ad9d79':'#bfa785');
    line(c,points([[a[0]*dir,a[1]],[b[0]*dir,b[1]]]),'#593f33',.58);
    line(c,points([[a[0]*dir,a[1]-.66],[b[0]*dir,b[1]-.66]]),'#f4d991',.69);
  }
  for(const pair of [[A,D],[B,C]]){
    const [a,b]=pair, posts=[];
    for(let i=0;i<=4;i++){
      const t=i/4,u=mix(a[0],b[0],t)*dir,v=mix(a[1],b[1],t);
      rect(c,u-.64,v-7,1.24,7,'#244643');rect(c,u-.42,v-7,.42,6.8,'#dda85b');
      dot(c,u,v-7.2,.9,.83,'#ffe3a1');posts.push([u,v-7.2]);
    }
    line(c,points(posts),'#3b4841',1.9);line(c,points(posts),'#dfbe78',.91);
  }
  const panel=q([[-6,-32],[-6,-27],[18,-27],[18,-32],[-6,-32]]);
  fill(c,panel,'#183f3b');line(c,panel,'#dcad62',.83);
  line(c,points([[dir*-2,-30],[dir*15,-30]]),'#f4dc96',.75);
  lamp(c,dir*19,-22,.38);
  c.restore();lights.push([x+dir*w*.47,y-w*.66,w*.18]);
}
function facade(c,k,it,lights){
  const {x,y,width:w,id}=it;
  if((id==='FOUNDRY'||id==='HALL')&&w>=50&&k.signature?.(c,x,y,Math.min(w,105),{
    maxHeight:it.height*.99,maxUses:1
  })){
    it.signature=true;return;
  }
  if(id==='WORKSHOP'||id==='BOILERHOUSE'){
    estateHall(c,k,it);
  }else if(id==='A09'||id==='C09'){
    freightShed(c,k,it);
  }else if(id==='STAIR'){
    hallStair(c,it,lights);
  }else if(id==='COALS'||id==='PIPES'){
    c.save();c.translate(x,y);c.scale(w/40,w/40);coilCargo(c,id);c.restore();
  }else if(id==='TIMBER'||id==='SILO'){
    c.save();c.translate(x,y);c.scale(w/40,w/40);cargo(c,id);c.restore();
  }else if(id==='ARCH'){
    colonnade(c,x,y,w);lights.push([x-w*.175,y-w*.33,w*.13],[x+w*.175,y-w*.33,w*.13]);
  }else if(id==='DEPOT'){
    c.save();c.translate(x,y);c.scale(w/100,w/100);
    arcade(c,15,-33,57,69);
    // The head of the vintage tram stands on a capped pair of rails.
    const bed='M-46 5L28 -33';
    line(c,bed,'#362c2a',17);line(c,bed,'#67503d',15);
    for(let i=0;i<15;i++){
      const u=-51+i*5.44,v=8-i*2.8;
      line(c,'M'+(u-3)+' '+(v-5.8)+'l6 11.6','#32241e',2.9);
    }
    for(let j of [-1,1]){
      const d='M'+(-52+j*2)+' '+(8+j*4)+'l80 -41';
      line(c,d,'#302d2a',2.7);line(c,d,'#dfc48c',1.17);
    }


    k.art(c,'TRAIN',-4,-4,74,{shadow:true});
    lamp(c,38,-18,.98);k.art(c,'CENTRAL_03',31,-8,23,{shadow:true});
    c.restore();
    lights.push([x-w*.37,y-w*.23,w*.105],[x-w*.16,y-w*.226,w*.095],[x-w*.27,y-w*.54,w*.14]);
  }else if(id==='CRANE'||id==='TOWER'||id==='STALL'||id==='VAULT'){
    const size=id==='CRANE'?100:id==='VAULT'?70:id==='TOWER'?32:40;
    c.save();c.translate(x,y);c.scale((it.flip?-1:1)*w/size,w/size);
    if(id==='CRANE')crane(c);
    if(id==='TOWER')tower(c);
    if(id==='STALL')kiosk(c);
    if(id==='VAULT')arcade(c,0,0,60,65);
    c.restore();
  }else if(['BENCH','CASH','PLANT','STAIR','PAVILION','LIGHT'].includes(id))furniture(c,k,it,lights);
  else k.art(c,id,x,y,w,{shadow:w>12,flip:it.flip});
}
function furniture(c,k,it,lights){
  const {id,x,y,width:w}=it;
  c.save();c.translate(x,y);c.scale(w/40,w/40);
  const piece=(id,x,y,width,flip=false)=>k.art(c,id,x,y,width,{shadow:true,flip});
  if(id==='BENCH'){
    piece('CENTRAL_03',1,-7,31);piece('PROP_01',-4,-1,22);piece('PROP_08',13,0,11);
  }else if(id==='PLANT'){
    piece('PROP_08',0,0,32);
    piece('NATURE_01',0,-16,34);
  }else if(id==='PAVILION'){
    piece('PROP_13',0,-1,27);piece('CENTRAL_03',-11,0,16);piece('NATURE_08',11,-1,17);
  }else if(id==='CASH'){
    rect(c,-17,-20,34,19,ramp(c,-20,19,'#215752','#5eaa90','#154440'));
    for(let j=0;j<3;j++){
      const px=-15+j*10.45;
      rect(c,px,-15,8.7,9,'#56351c');
      rect(c,px+.67,-14.4,7.3,7.9,ramp(c,-14,8,'#d8640f','#ffff94'));
      rect(c,px+3.95,-14.7,.89,7.8,'#975721');
      rect(c,px+1,-5.9,6.3,.78,'#ffdf63');rect(c,px+1,-2.1,6.3,.72,'#ffdd8b');
    }
    piece('UNDERGROUND_03',0,-15,40);piece('PROP_08',15,0,8.7);
  }else if(id==='LIGHT')lamp(c,0,0,5.5);
  c.restore();
}
function apron(c,k,it,under){
  const {x,y,width:w}=it;
  if(under&&w>20)wash(c,x,y-.1*w,.84*w,w*.51,'#f39c3276');
}
export function paint(c,g,k){
  const under=g.district==='underground',lights=[];
  const items=plan(g,k,under);
  c.save();c.lineJoin='round';c.lineCap='round';
  ground(c,g,k,under);

  if(!under)factoryEstates(c,g,k,items);
  const rooms=walkways(c,g,k,items,under);
  if(under)hallTerraces(c,g,k,items,rooms);
  else joinedFreight(c,g,k,items);
  track(c,g,k,under);
  if(!under)freightStacks(c,g,k);
  pointwork(c,g,k,under);
  rollingStock(c,g,k,under,lights);

  for(const it of items)apron(c,k,it,under);
  roads(c,g,k,under,lights);
  k.paintBlocks?.(c);
  for(const it of items){
    facade(c,k,it,lights);
    if(it.id==='HALL'&&!it.signature)for(const dx of [-.336,.336])lights.push([it.x+dx*it.width,it.y-.325*it.width,it.width*.15]);
    if(it.id==='UNDERGROUND_02')lights.push([it.x,it.y-it.height*.54,11]);
  }
  c.restore();
  const factory=items.find(p=>p.id==='FOUNDRY'&&!p.signature);
  return (ctx,time)=>{
    for(let i=0;i<lights.length;i++){
      const [x,y,w]=lights[i],phase=time*1.87+i*7.12;
      wash(ctx,x,y,w*(.92+.14*Math.sin(phase)),w,'#ffbc3387');
      dot(ctx,x,y,.62,.62,'#ffffce');
    }
    if(factory){
      const {x,top:y,width:w}=factory;
      for(let j=0;j<2;j++)for(let i=0;i<6;i++){
        const f=(time*.19+i/6+.4*j)%1;
        const dx=w*((j?.26:.115)+f*f*.32+Math.sin(f*12+i)*.013);
        const z=w*(.05+.083*f);
        ctx.save();ctx.globalAlpha=Math.sin(Math.PI*f)*.79;
        wash(ctx,x+dx,y+w*((j?.022:.072)-f*.36),z,z*.82,'#fffbedee');ctx.restore();
      }
    }
  };
}
