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
function ground(c,g,k,under){
  const {w,h}=g;
  if(under){
    rect(c,0,0,w,h,'#121f2b');material(c,k,'ROAD_04',146,.096,0,0,w,h);
    // Recessed walls in the upper and lower cutaways.
    for(let y=7;y<h;y+=15){
      rect(c,0,y,w,1,'#1021287c');
      for(let x=y%2?17:0;x<w;x+=47)rect(c,x,y,1,15,'#14293368');
    }
    for(const x of [0,w-15])for(let y=-10;y<h;y+=86){
      rect(c,x,y,15,81,'#0c151e');rect(c,x+1,y,11,76,'#294049');
      rect(c,x+4,y+3,5,67,'#192732');rect(c,x+1,y,1.2,74,'#816650');
    }
  }else{
    rect(c,0,0,w,h,'#779743');
    material(c,k,'GROUND_02',130,.51,0,0,w,h);
    material(c,k,'GROUND_03',212,.32,0,0,w,h);
    const grove=railside(g);
    line(c,grove,'#62732f82',g.half*2+295);
    line(c,grove,'#a3ab54',g.half*2+276);
    // A continuous brick-and-concrete rail estate ends in long retaining
    // walls. The north and south wharves have different setbacks.
    for(const side of [-1,1]){
      const strip=d=>railside(g,side*d);
      const at=strip(g.half+65);
      line(c,at,'#4c442e',137);
      line(c,at,'#c7bd7d',134);
      line(c,at,'#ad8855',130);
      line(c,at,side<0?'#bd8454':'#c6965e',127);
      c.save();c.globalAlpha=.53;line(c,at,k.tile(c,side<0?'ROAD_05':'GROUND_05',122),127);c.restore();
      c.save();c.lineCap='butt';c.setLineDash([1,14]);line(c,strip(g.half+131),'#514731',5.2);c.restore();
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
        const col=['#d04b21','#267285','#e89924','#b54121','#19625f'][(j*2+i+g.seed%5)%5];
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
    for(const e of roads){
      if(e.cross){
        line(c,e.d,'#98784e',10.6);line(c,e.d,'#c29d6d',9);
      }else k.road(c,e.d,e.bus>0?7:5.5);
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
  const {w,h,s}=g,r=k.rng(g.seed^0xcbf53528),shore=k.shore;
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
  const specials={CRANE:.93,DEPOT:1.07,TOWER:1.87,STALL:.95,VAULT:.94,CASH:.58,BENCH:.64,STAIR:.83,PAVILION:.95,LIGHT:2.55,PLANT:1.53,TIMBER:.585,SILO:1.07,ARCH:.55};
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
    // Houses collect around the streets approaching the yards.
    const homes=['HOUSE_01','HOUSE_05','HOUSE_06','HOUSE_10','SHOP_03','SHOP_06','HOUSE_02','HOUSE_04','SHOP_07','HOUSE_08'];
    for(let i=0;i<w*h/19000;i++){
      const x=r()*w,y=r()*h;
      if(y>h*.15&&y<h*.91)continue;
      const id=choose(r,homes);
      site(id,x,y,30+r()*15,24,.88,4);
    }
    for(let i=0;i<w*h/1670;i++){
      const x=r()*w,y=r()*h;
      if(Math.abs(k.shore(x)-y)<g.half+140)continue;
      const id=choose(r,['NATURE_01','NATURE_02','NATURE_02','NATURE_06','NATURE_05']);
      const anchor=site(id,x,y,21+r()*15,19,.92,1.4);
      if(anchor)for(const dx of [-.78,.88]){
        const id=choose(r,['NATURE_08','NATURE_01','NATURE_03','NATURE_10']);
        near(anchor,id,id==='NATURE_03'?8:18,dx,-5,8,1.3);
      }
    }
    for(let i=0;i<w*h/2080;i++){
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

const yardSites=['TIMBER','SILO','CRANE','FOUNDRY','TOWER','INDUSTRIAL_01','INDUSTRIAL_03','A09','C09','B04'];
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
  const wings=railside(g);
  line(c,wings,'#3b3531',2*g.half+159);
  line(c,wings,'#96704a',2*g.half+154);
  line(c,wings,'#322c2c',2*g.half+151);
  line(c,wings,'#856347',2*g.half+146);
  c.save();c.globalAlpha=.18;line(c,wings,k.tile(c,'ROAD_02',183),2*g.half+146);c.restore();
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
  fill(c,depots,'#ac7751');c.clip(depots);material(c,k,'ROAD_05',102,.61,0,0,w,h);
  for(let xx=1;xx<w;xx+=22)rect(c,xx,0,.67,h,'#6b43344b');
  for(let yy=3;yy<h;yy+=15)rect(c,0,yy,w,.59,'#fedf8e4f');
  c.restore();
  line(c,concrete,'#614332',2*half+129);
  line(c,concrete,'#a07950',2*half+126);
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
    line(c,at(81),'#ad6243',16);
    c.save();c.globalAlpha=.52;line(c,at(81),k.tile(c,'ROAD_05',89),15);c.restore();
    line(c,at(81),'#bf9057',2);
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
function facade(c,k,it,lights){
  const {x,y,width:w,id}=it;
  if(id==='COALS'||id==='PIPES'){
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
  if(id==='STAIR'){
    fill(c,'M-18 -30H16V-8L8 0H-18Z','#1d2426');
    line(c,'M-17 0V-30H17V-8','#885633',3.2);
    line(c,'M-17 0V-30H17V-8','#e5b464',1.29);
    for(let u=-13;u<=6;u+=4)rect(c,u,-28,.76,10,'#d9bb8b');
    rect(c,-15,-27,23,7,'#1f3b3d');rect(c,-11,-26,15,1.3,'#f7dc7c');
    piece('CENTRAL_01',-3,-1,20,it.flip);
    piece('UNDERGROUND_02',13,-5,10);
    piece('PROP_08',7,-.5,8);
    lights.push([x+w*.33,y-w*.45,w*.29]);
  }else if(id==='BENCH'){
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

  walkways(c,g,k,items,under);
  track(c,g,k,under);
  if(!under)freightStacks(c,g,k);
  pointwork(c,g,k,under);
  rollingStock(c,g,k,under,lights);

  for(const it of items)apron(c,k,it,under);
  roads(c,g,k,under,lights);
  for(const it of items){
    facade(c,k,it,lights);
    if(it.id==='HALL')for(const dx of [-.336,.336])lights.push([it.x+dx*it.width,it.y-.325*it.width,it.width*.15]);
    if(it.id==='UNDERGROUND_02')lights.push([it.x,it.y-it.height*.54,11]);
  }
  c.restore();
  const factory=items.find(p=>p.id==='FOUNDRY');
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
