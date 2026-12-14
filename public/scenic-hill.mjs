import {sceneObjectBudget} from './scenic-density.mjs';
import {planCentral,paintCentralFabric,paintCentralGround,paintCentralParcels} from './r11-central-v3.mjs';
// Scenery for the autumn highlands and the springtime civic district.
// Coordinates, entrances, crossings and silhouettes follow the generated routes.
const circle=Math.PI*2;
const clamp=(n,a,b)=>Math.min(b,Math.max(n,a));
const range=(a,b,v)=>a+(b-a)*v;
const choose=(list,v)=>list[Math.floor(v*list.length)];
const civicQuiet=g=>!g.vignette&&g.district==='central';
function random(seed){
  let value=seed|0;
  return ()=>{value^=value<<13;value^=value>>>17;value^=value<<5;return (value>>>0)/4294967296};
}
function bitmap(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c;
}
function ellipse(c,x,y,rx,ry,fill,angle=0){
  c.beginPath();c.ellipse(x,y,rx,ry,angle,0,circle);c.fillStyle=fill;c.fill();
}
function tint(c,x,y,rx,ry,color){
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();
}
function line(c,p,color,width){
  c.strokeStyle=color;c.lineWidth=width;c.stroke(p);
}
// A low relief of ridges, a river cut and sunken woodland. Directional
// lighting is calculated from neighbouring elevations in the same world.
function relief(c,g,kit,scene,water){
  const hill=water.hill,r=kit.rng(g.seed^0x6031cb);
  const k=Math.min(1,580/g.w),w=Math.ceil(g.w*k),h=Math.ceil(g.h*k);
  const tile=bitmap(w,h),q=tile.getContext('2d'),pixels=q.createImageData(w,h),p=pixels.data;
  const z=new Float32Array(w*h),damp=new Float32Array(w*h),n=new Float32Array(w*h);
  for(const [scale,amp] of [[123,.98],[56,.59],[24,.28],[9,.13],[4,.073],[1.5,.035]]){
    const cell=scale*k,nx=Math.ceil(w/cell)+2;
    const field=Float32Array.from({length:nx*(Math.ceil(h/cell)+2)},()=>r()-.5);
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const a=i/cell,b=j/cell,u=a|0,v=b|0,f=u+v*nx,dx=a-u,dy=b-v;
      n[j*w+i]+=amp*range(range(field[f],field[f+1],dx),range(field[f+nx],field[f+nx+1],dx),dy);
    }
  }
  const cliff=scene.major.find(o=>o.key==='PEAK');
  const px=cliff?.x??g.w*.53,py=cliff?.y??g.h*.35,phaseMix=water.phase*.54;
  for(let i=0;i<w;i++){
    const x=i/k,bank=kit.shore(x),wave=18*Math.sin(x*.025);
    for(let j=0;j<h;j++){
      const y=j/k,index=j*w+i,a=n[index],abyss=Math.abs(y-bank);
      const ridge=hill?Math.max(0,1-Math.abs(y-py+(x-px)*.42+wave+a*34)/162):0;
      const ravine=hill?Math.min(1,abyss/81):Math.min(1,abyss/108);
      if(hill){
        // Terrain relief is continuous with the river valley and responds
        // to exposure; no flat low-poly triangles detached from the hill.
        const side=y<bank?-1:1;
        const bend=76*Math.sin(x*.012+(side<0?.7:2.8)+water.phase*.12)+
          22*Math.sin(x*.035+side);
        const rise=Math.exp(-(((abyss-(side<0?188:171)-bend)/87)**2));
        const foot=Math.min(1,abyss/115);
        const ledge=Math.sin(abyss*.096+bend*.06+a*1.5)*Math.min(13,abyss*.37)*rise;
        const longitudinal=12*Math.cos(x*.026+.007*y+phaseMix)*rise;
        z[index]=56*ridge+46*ravine+85*rise+ledge+longitudinal+a*(ridge*44+rise*21+21);
        damp[index]=a+ridge*.16+.16+foot*.08-rise*.16;
      }else{
        z[index]=a*7+ravine*3;
        damp[index]=a+.06;
      }
    }
  }
  for(const grove of scene.woods){
    const x=grove.x*k,y=grove.y*k,rad=grove.radius*k*1.3;
    for(let j=Math.max(Math.floor(y-rad),0);j<Math.min(h,y+rad);j++)
      for(let i=Math.max(Math.floor(x-rad),0);i<Math.min(w,x+rad);i++){
        const dist=((x-i)**2+(y-j)**2)/(rad*rad);
        damp[j*w+i]+=.61*Math.max(0,1-dist)**2;
      }
  }
  const quietR11=g.scaleEdition===true&&civicQuiet(g);
  const green=hill?[34,74,56]:g.vignette?[52,119,59]:quietR11?[111,118,93]:[75,96,58],lit=hill?[181,153,103]:g.vignette?[199,215,110]:quietR11?[186,177,151]:[201,182,127];
  for(let t=0;t<z.length;t++){
    const delta=(z[t]-z[Math.max(0,t-w-1)])*k;
    const cover=clamp((damp[t]-.04)*.92,0,1);
    const gain=hill?clamp(1.025+delta*.174+n[t]*.10,.56,1.31):
      clamp(1.03+delta*.18+n[t]*.12,.61,1.29);
    const ink=(r()-.5)*8;
    for(let j=0;j<3;j++)p[t*4+j]=range(lit[j],green[j],cover)*gain+ink;
    p[t*4+3]=255;
  }
  q.putImageData(pixels,0,0);c.drawImage(tile,0,0,g.w,g.h);tile.width=tile.height=1;
  c.save();c.globalAlpha=g.vignette?.17:hill?.15:.12;c.fillStyle=kit.tile(c,'GROUND_02',164);c.fillRect(0,0,g.w,g.h);c.restore();
}
function path(points){
  const p=new Path2D();
  for(const [x,y] of points)p.lineTo(x,y);
  return p;
}
function block(c,points,fill){
  const p=path(points);p.closePath();c.fillStyle=fill;c.fill(p);
}
function ramp(c,x,y,u,v,...colors){
  const g=c.createLinearGradient(x,y,u,v);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}
const homes=['HOUSE_01','HOUSE_02','HOUSE_03','HOUSE_04','HOUSE_05','HOUSE_06','HOUSE_07','HOUSE_08'];
const shops=['SHOP_01','SHOP_03','SHOP_04','SHOP_05','SHOP_06','SHOP_07'];
const cabin=['HOUSE_07','HOUSE_08','HOUSE_03','SHOP_05','SHOP_01','HOUSE_01','HOUSE_04'];
const maples=['NATURE_04','NATURE_04','NATURE_06','NATURE_02','NATURE_06','NATURE_01','GINKGO'];

const sprigs=['NATURE_07','NATURE_08','NATURE_10','NATURE_11','NATURE_07','NATURE_10','NATURE_11'];
const talus=['NATURE_07','NATURE_08','NATURE_12','NATURE_11','NATURE_07','NATURE_12'];

// The waterline is a varying distance from the spine. The same function
// clips the paint and keeps buildings and their entries clear of the river.
function valley(g,kit){
  const hill=g.district==='mountain';
  const {w,variant,seed}=g;
  const phase=seed%17;
  const amplitude=g.vignette?35:hill?(variant==='saddle'?22:variant==='crest'?12:16):variant==='promenade'?32:variant==='plaza'?22:g.half;
  const half=x=>amplitude*(1+.16*Math.sin(x*.036+phase)+.11*Math.cos(x*.063))+1.3*Math.sin(x*.19);
  const bank=(x,d)=>kit.shore(x)+d*half(x);
  const falls=[];
  if(hill){
    for(let k=0;k<Math.ceil(w/610);k++){
      const target=w*(k+.46)/Math.ceil(w/610);
      for(let j=0;j<192;j++){
        const x=target+Math.ceil((j%64)*.5)*5*(j%2?-1:1);
        const factor=(k%2?.72:1)*[1,.69,.5][Math.floor(j/64)];
        const y=bank(x,-1),h=(40+6*Math.sin(x))*factor;
        if(x>38&&x<w-38&&kit.clear(x-23*factor,y-h-6,46*factor,h+13,1)){
          falls.push([x,y,h,factor]);break;
        }
      }
    }
  }
  return {hill,half,bank,phase,falls};
}

// Use a local index for foliage and private side streets. The shared clear()
// protects everything in the navigation layer including conditional routes.
function compose(g,kit,water){
  const {w,h}=g,{hill,bank}=water,r=kit.rng(g.seed^0x31d72ad4);
  const top=Math.min(h*.2,60/g.s),scale=clamp(Math.sqrt(w*h/329000),.95,1.36);
  const rows=new Map(),items=[],major=[],woods=[],entrances=[];
  const quiet=civicQuiet(g),wide=g.nodes.length>=14;
  const cap=quiet?{structures:wide?22:14,groves:wide?11:8,furniture:0}:sceneObjectBudget(g);
  const counts={structures:0,groves:0,furniture:0};
  const category=o=>o.kind==='house'?'structures':o.kind==='tree'?'groves':o.kind==='detail'?'furniture':null;
  const roads=[...g.streets.map(e=>({...e,width:clamp(e.width*.87,4.6,9),traffic:false})),...g.edges.filter(e=>e.kind!=='secret').map(e=>({...e,width:roadWidth(g,e),traffic:true}))];
  const south=(x,y)=>y>kit.shore(x);
  const freeRiver=(l,t,width,height,pad)=>{
    const side=south(l+width*.5,t+height*.5)?1:-1;
    const y=side>0?t:t+height;
    for(let i=0;i<width+8;i+=8){
      if((y-bank(l+Math.min(width,i),side))*side<pad)return false;
    }
    return true;
  };
  const blocked=routeMask(g);
  let square=null;
  function record(o){
    const {x,y,w,h}=o;
    for(let j=Math.floor((y-h)/40);j<=Math.floor(y/40);j++)
      for(let i=Math.floor((x-w*.5)/40);i<=Math.floor((x+w*.5)/40);i++){
        const key=i+j*10000;
        if(!rows.has(key))rows.set(key,[]);
        rows.get(key).push(o);
      }
  }
  for(const street of g.streets)for(const [x,y] of street.points){
    const size=street.width;
    record({x,y:y+size/2,w:size,h:size,kind:'lane'});
  }
  for(const [x,y,h,k] of water.falls)record({x,y:y+6,w:47*k,h:h+11,kind:'lane'});
  for(const {gate,points} of water.crossings){
    for(const [x,y] of points)record({x,y:y+14,w:26,h:28,kind:'lane'});
    if(gate)record({x:gate[0],y:gate[1]+3,w:53,h:34,kind:'lane'});
  }
  function available(o){
    const {x,y,w:width,h:height,kind,key}=o;
    const group=category(o);
    if(cap&&group&&counts[group]>=cap[group])return false;
    const site=kind==='site',plant=kind==='tree',detail=kind==='detail',soft=plant||detail;
    const l=x-width*.5,t=y-height;
    if(l+width<=0||l>=w||t>=h||y<=0)return false;
    if(site&&(l<5||l+width>w-5||t<top+1||y>h-8))return false;
    if(kind==='house'&&(x<1||x>w-1||y<height*.65||y>h+height*.25))return false;
    if(blocked(l,t,l+width,y)||!freeRiver(l,t,width,height,soft?1:hill?9:11))return false;
    if(!kit.clear(l,t,width,height,soft?0:1.5))return false;
    if(square&&!o.terrace){
      const dx=clamp(square.x,l,l+width)-square.x,dy=clamp(square.y,t,y)-square.y;
      if((dx/square.rx)**2+(dy/square.ry)**2<(soft?.86:1.1))return false;
    }
    for(let j=Math.floor(t/40);j<=Math.floor(y/40);j++)
      for(let i=Math.floor(l/40);i<=Math.floor((l+width)/40);i++){
        const group=rows.get(i+j*10000);
        if(!group)continue;
        for(const q of group){
          const dx=(width+q.w)*.5-Math.abs(x-q.x),dy=(height+q.h)*.5-Math.abs(y-height*.5-q.y+q.h*.5);
          if(dx<=0||dy<=0)continue;
          const back=y<q.y;
          const overlap=q.kind==='lane'?(soft?.23:0):plant?
            q.kind==='tree'?.62:q.kind==='site'?(back?.2:.03):back?.22:.08:
            detail?(q.kind==='tree'?.47:q.kind==='site'?.1:.18):0;
          if(dx>Math.min(width,q.w)*overlap&&dy>Math.min(height,q.h)*overlap)return false;
        }
      }
    return true;
  }
  function add(o){
    const group=category(o);if(group)counts[group]++;
    record(o);items.push(o);if(o.kind==='site')major.push(o);
    return o;
  }
  function seek(key,x,y,size,kind,tries=8,terrace=false){
    for(let i=0;i<tries;i++){
      const a=i*2.4,d=i*2.65,width=size*(i?1-.22*i/tries:1);
      const o={key,x:x+d*Math.cos(a),y:y+d*Math.sin(a),w:width,h:key==='GINKGO'?width:quiet&&kind==='house'?width*.78:kit.height(key,width),kind,terrace};
      if(available(o))return add(o);
    }
  }
  // Look for a landmark's largest clear silhouette close to its preferred
  // district. Landscapes can grow without ever covering station plates.
  function vista(key,fx,fy,width,reach=100,focal=false){
    if(!hill&&major.some(o=>o.key===key))return;
    const u=fx*w,v=top+fy*(h-top),step=focal?6:9;
    const m=width*scale,limit=reach*scale;
    let best,score=-Infinity;
    const minWidth=Math.min(m*.65,focal?32:37);
    for(let size=m;size>=minWidth&&size>score;size*=.912){
      const height=key==='SHRINE'?size*.82:kit.height(key,size);
      const rx=limit*(focal?Math.max(1,w/605):1);
      for(let q=0;q<=Math.ceil(limit*2/step);q++){
        const dy=Math.ceil(q/2)*step*(q%2?-1:1);
        const y=v+dy+height*.5;
        if(y>h-8||y-height<top+1)continue;
        for(let j=0;j<=Math.ceil(rx*2/step);j++){
          const dx=Math.ceil(j/2)*step*(j%2?-1:1),x=u+dx;
          if(x-size*.5<4||x+size*.5>w-4)continue;
          const current=size-Math.sqrt(dx*dx+dy*dy)*(key==='B02'&&!g.vignette?.44:focal?.115:.23);
          if(current<=score)break;
          const o={key,x,y,w:size,h:height,kind:'site'};
          if(!available(o))continue;
          if(key==='B02'&&size>38&&!g.vignette){
            const rx=size*.52,ry=size*.12;
            if(!kit.clear(x-rx,y-ry,rx*2,ry*2,0)||!freeRiver(x-rx,y-ry,rx*2,ry*2,4))continue;
          }
          best=o;score=current;break;
        }
      }
    }
    if(best)return add(best);
  }
  if(g.vignette){
    // The fixed eight-stop introduction uses the same server nodes at every
    // aspect ratio. Doorways and the public square are relative to these.
    const civic=g.nodes[4],market=g.nodes[1],park=g.nodes[5],west=g.nodes[0];
    const by=(key,node,dx,dy,width,kind='house')=>seek(key,node.x+dx*scale,node.y+dy*scale,width*scale,kind,9);
    const tower=by('B02',civic,-61,-17,108,'site')||vista('B02',.548,.33,111,145,true);
    if(tower)square={x:tower.x,y:tower.y,rx:tower.w*.54,ry:12};
    by('A06',market,48,-34,75,'site');
    by('A01',g.nodes[2],31,81,66,'site');
    by('A00',west,-28,-31,51,'site');
    by('A08',park,61,70,77,'site');
    by('A03',g.nodes[7],80,57,69,'site');
    const row=(node,x,y,ids,spaces=33,slope=.1)=>{
      for(const [i,id] of ids.entries())by(id,node,x+i*spaces,y+i*slope*spaces,spaces*(1+r()*.06));
    };
    row(market,-96,-10,['SHOP_01','SHOP_03','SHOP_05'],32,-.26);
    by('SHOP_04',market,80,26,29);
    by('SHOP_05',market,52,31,27);
    by('SHOP_07',market,31,50,27);
    by('SHOP_03',market,31,49,22);
    by('PROP_09',market,75,40,16,'detail');
    by('PROP_03',market,104,36,6,'detail');
    row(market,-82,-92,['HOUSE_07','HOUSE_05','HOUSE_08'],34,.09);
    row(g.nodes[2],44,-40,['HOUSE_06','HOUSE_01','HOUSE_04'],36,.25);
    row(g.nodes[3],3,114,['SHOP_04','SHOP_06'],36,.1);
    row(g.nodes[3],6,146,['SHOP_03','SHOP_07'],34,-.13);
    row(g.nodes[6],-70,49,['HOUSE_07','HOUSE_08'],36,-.16);
    const base=g.nodes[7];
    by('HOUSE_05',base,-139,-26,34);
    by('HOUSE_02',base,-175,-11,43);
    by('HOUSE_06',base,-103,-25,29);
    by('HOUSE_01',base,-134,4,36);
    by('HOUSE_04',base,-95,11,31);
    by('HOUSE_07',base,-138,-19,24);
    by('HOUSE_01',base,-150,26,32);
    by('HOUSE_05',base,-71,34,29);
    by('PROP_14',base,-121,29,21,'detail');
    by('NATURE_10',base,-119,34,15,'detail');
    by('HOUSE_07',base,143,-100,39);
    by('HOUSE_08',base,171,-77,36);
    by('HOUSE_01',base,102,-62,41);
    by('HOUSE_06',base,138,-49,28);
    by('SHOP_01',base,-123,105,49);
    by('HOUSE_03',base,-76,92,38);
    by('HOUSE_07',base,-44,127,46);
    by('HOUSE_08',base,5,96,40);
    by('HOUSE_04',g.nodes[2],-40,-66,42);
    by('HOUSE_06',g.nodes[2],-75,-56,39);
    by('SHOP_06',market,89,-43,35);
    by('SHOP_03',market,28,24,32);
    by('HOUSE_05',civic,77,-117,43);
    by('HOUSE_07',civic,111,-127,42);
    by('SHOP_05',civic,69,-98,39);
    by('HOUSE_03',g.nodes[6],8,51,31);
    by('HOUSE_02',g.nodes[6],-57,-6,42);
    by('HOUSE_04',g.nodes[7],147,-29,36);
    by('HOUSE_08',g.nodes[7],183,-44,42);
    by('HOUSE_05',g.nodes[7],-113,-7,41);
    by('HOUSE_04',g.nodes[6],80,17,32);
    by('HOUSE_03',g.nodes[6],113,12,35);
  }else if(hill){
    const around=(key,regex,fx,fy,size,reach,dx=0,dy=-40)=>{
      const n=g.nodes.find(o=>regex.test(o.name));
      if(!n)return;
      return vista(key,clamp((n.x+dx)/w,.085,.915),clamp((n.y+dy-top)/(h-top),.055,.945),size,reach,key==='PEAK');
    };
    around('PEAK',/정상|매봉/,0,0,190,150,0,-80)||
      around('PEAK',/소나무봉|구름재|능선|절벽길/,0,0,171,150,0,-60)||
      vista('PEAK',.45,.26,174,212,true)||vista('PEAK',.56,.65,130,256,true);
    const temple=g.nodes.find(o=>o.name==='사찰');
    if(temple){
      around('B00',/사찰/,0,0,103,95,0,-42);
      around('SHRINE',/사찰/,0,0,85,114,43,-21);
    }else{
      around('B01',/산장|대피소/,0,0,94,122,10,48);
      around('C11',/야영장|동굴|동터널|서터널/,0,0,69,91);
    }
    if(!major.some(o=>o.key==='B01'))around('B01',/동굴|산장|대피소|전망대/,0,0,82,78,28,65);
    around('A08',/약수터|샘터|휴양림/,0,0,72,86,15,-59);
    if(!temple)around('A03',/옛고개|북고개/,0,0,68,86,-28,39);
    else around('A00',/옛고개|북고개/,0,0,62,74,15,-54);
    if(w>620||g.variant==='crest'){
      const hero=major.find(o=>o.key==='PEAK');
      vista('PEAK',hero?.x>w*.5?.22:.8,.52,120,128);
    }
  }else{
    const landmark=(id,name,size,reach=84)=>{
      const node=g.nodes.find(o=>o.name===name);
      if(node)return vista(id,node.x/w,(node.y-top)/(h-top),size,reach,id==='B02');
    };
    const tower=landmark('B02','시청',quiet?117:103,93)||landmark('B02','시계탑',quiet?110:96,104)||
      landmark('B02','구청',quiet?103:83,121)||vista('B02',.52,.32,quiet?110:89,236,true)||vista('B02',.5,.745,quiet?78:59,235,true);
    if(tower)square={x:tower.x,y:tower.y,rx:tower.w*.54,ry:tower.w*.18};
    if(!quiet){
    landmark('A06','시장',78,72);
    landmark('A08','공원',81,63);
    landmark('A01','북광장',70,58);
    landmark('A03','동문',62,66);
    landmark('A00','서문',63,65);
    landmark('A05','중앙역',68,70);
    if(g.variant==='plaza'){
      vista('A01',.424,.242,89,111);
      vista('A02',.78,.321,97);
      vista('A05',.255,.725,81);
      vista('A06',.447,.72,85);
      vista('A07',.768,.759,69);
      vista('A03',.12,.403,64);
      vista('A04',.519,.873,67);
    }else if(g.variant==='promenade'){
      vista('A05',.245,.276,86);
      vista('A01',.759,.343,62);
      vista('A03',.17,.617,74);
      vista('A02',.488,.615,72);
      vista('A04',.694,.763,73);
      vista('C05',.594,.185,64);
      vista('A06',.29,.87,64);
    }else{
      vista('A08',.298,.682,88);
      vista('A01',.54,.164,80);
      vista('A00',.164,.36,63);
      vista('A04',.798,.854,77);
      vista('A03',.84,.277,64);
      vista('B00',.46,.813,63);
      vista('A02',.604,.647,71);
    }
    }
  }

  // Find walkable frontages on the same line the SVG route follows. A
  // house group starts at a street, not at a random lawn coordinate.
  const frontage=[];
  if(!g.vignette){
    const districtRand=kit.rng(g.seed^0x63fa2721);
    const rowsWanted=quiet?(wide?7:4):hill?Math.ceil(w*h/82000):Math.ceil(w*h/45400);
    const streetAnchors=[];
    for(const road of roads){
      if(road.cross||road.kind==='tunnel'||road.kind==='pass')continue;
      const pts=road.points;
      for(let j=2;j<pts.length-3;j+=2){
        const [x,y]=pts[j], [ax,ay]=pts[0], [bx,by]=pts.at(-1);
        if(Math.min(Math.hypot(ax-x,ay-y),Math.hypot(bx-x,by-y))<(quiet?22:32)*scale)continue;
        if(Math.abs(y-kit.shore(x))<water.half(x)+(quiet?19:27))continue;
        const near=pts[j-2],far=pts[j+2];
        const dx=far[0]-near[0],dy=far[1]-near[1],length=Math.hypot(dx,dy);
        if(length<4||Math.abs(dx)<length*(quiet?.39:.59)||x<31||x>w-31||y<top+57||y>h-12)continue;
        const sign=dx<0?-1:1,tx=sign*dx/length,ty=sign*dy/length;
        const town=g.nodes.some(n=>Math.hypot(n.x-x,(n.y-y)*1.04)<100&&
          (hill?/산장|대피소|야영장|옛고개|휴양림|사찰/:/시장|주거지|시청|구청|공원|광장|역|강변/).test(n.name));
        const score=districtRand()+(town?.43:0)+(road.traffic?.16:0);
        streetAnchors.push({x,y,tx,ty,score,road});
        if(quiet)streetAnchors.push({x,y,tx:-tx,ty:-ty,score:score-.03,road});
      }
    }
    streetAnchors.sort((a,b)=>b.score-a.score);
    const keys=quiet?['HOUSE_05','HOUSE_06','HOUSE_07','HOUSE_03','SHOP_05','HOUSE_02']:hill?['HOUSE_07','HOUSE_03','HOUSE_08','SHOP_05','HOUSE_04']:g.variant==='plaza'?
      ['SHOP_03','SHOP_05','SHOP_06','HOUSE_05','HOUSE_07','SHOP_04']:
      g.variant==='garden'?['HOUSE_04','HOUSE_07','HOUSE_01','HOUSE_08','SHOP_05','HOUSE_06']:
      ['HOUSE_06','SHOP_01','HOUSE_05','SHOP_07','HOUSE_02','SHOP_03'];
    const minimum=hill?1:2;
    for(const a of streetAnchors){
      const {x,y,tx,ty}=a;
      if(frontage.length>=rowsWanted)break;
      if(frontage.some(q=>Math.hypot(q.x-x,q.y-y)<(quiet?77:hill?103:91)*scale))continue;
      const gap=(quiet?25.3:hill?33:35)*scale;
      const setback=(a.road.width*.5+(hill?10:12))*scale;
      const depth=(quiet?14:hill?18:21)*scale;
      const trial=[];
      for(const slot of [0,-1,1,-2,2].slice(0,quiet?4:hill?3:5)){
        if(Math.abs(slot)>1&&g.variant==='garden')continue;
        const edge=Math.abs(slot)>1;
        const pos=slot*gap;
        const u=x+pos*tx+ty*(setback+depth*.2),v=y+pos*ty-tx*(setback+depth*.2);
        const k=Math.floor(districtRand()*keys.length);
        let idx=(k+slot+keys.length)%keys.length;
        while(trial.some(o=>o.key===keys[idx]))idx=(idx+1)%keys.length;
        const key=keys[idx],width=(quiet?26:hill?31:32)*scale*(.94+districtRand()*.13)*(edge?.93:1);
        const obj={key,x:u,y:v,w:width,h:quiet?width*.78:kit.height(key,width),kind:'house',front:true};
        if((slot===-2&&!trial.some(q=>q.slot===-1))||(slot===2&&!trial.some(q=>q.slot===1)))continue;
        if(!available(obj)||!freeRiver(u-width*.5,v-depth,width,depth+12,10))continue;
        if(trial.some(q=>Math.abs(q.x-u)<(q.w+width)*.45&&Math.abs(q.y-v)<(q.h+obj.h)*.46))continue;
        obj.slot=slot;trial.push(obj);
      }
      if(trial.length<minimum||!trial.some(o=>o.slot===0))continue;
      const availableSpan=trial.sort((a,b)=>a.slot-b.slot);
      if(availableSpan.at(-1).slot-availableSpan[0].slot>availableSpan.length-1)continue;
      // Use a widening sidewalk mapped to the local tangent, but reserve an
      // explicit tread at the section of the road that the group starts at.
      const near=availableSpan[0].slot*gap-(quiet?14:19)*scale;
      const far=availableSpan.at(-1).slot*gap+(quiet?14:19)*scale;
      const toWorld=(u,v)=>[x+u*tx+v*ty,y+u*ty-v*tx];
      const front=setback-7*scale;
      const boundary=[toWorld(near+3,front),toWorld(far-5,front+2),toWorld(far,front+9),
        toWorld(far-3,front+depth+5),toWorld(near+3,front+depth+6),toWorld(near,front+8)];
      if(boundary.some(([u,v])=>u<2||u>w-2||v<top+1||v>h-2||
        Math.sign(v-kit.shore(u))!==Math.sign(y-kit.shore(x))||
        Math.abs(v-kit.shore(u))<water.half(u)+8))continue;
      const box=[Math.min(...boundary.map(q=>q[0])),Math.min(...boundary.map(q=>q[1])),
        Math.max(...boundary.map(q=>q[0])),Math.max(...boundary.map(q=>q[1]))];
      const hit=(u,v,r=1)=>u>=box[0]-r&&u<=box[2]+r&&v>=box[1]-r&&v<=box[3]+r;
      if(g.nodes.some(n=>hit(n.x,n.y,14))||
         sceneObstacle(box,a.road,trial))continue;
      const inner=front+depth+5;
      const parapet=[toWorld(near+5,inner),toWorld(far-5,inner)];
      if(quiet&&counts.structures+trial.length>cap.structures)break;
      for(const obj of trial)add(obj);
      frontage.push({x,y,tx,ty,scale,items:trial,toWorld,parapet,boundary,front,near,far,
        main:a.road.traffic,walk:a.road.width*.5,depth,spacing:quiet?gap:undefined});
    }
  }
  function sceneObstacle(box,sameRoad,trial){
    const [l,t,r,b]=box;
    for(const road of roads){
      if(road===sameRoad)continue;
      for(const [u,v] of road.points){
        if(u>l+6&&u<r-6&&v>t+6&&v<b-6&&trial.some(q=>Math.hypot(u-q.x,v-q.y)<q.w*.7))return true;
      }
    }
    return false;
  }

  // Secondary streets fill in the town or continue into older landscape.
  if(!g.vignette){
    const rowTypes=hill?['HOUSE_07','SHOP_05','HOUSE_08','HOUSE_03']:['HOUSE_01','HOUSE_04','HOUSE_05','HOUSE_07','HOUSE_06'];
    for(const n of g.nodes){
      const urban=/주거지|시장|북광장|학원가|산장|야영장|대피소/.test(n.name);
      if(!urban&&hill||(!urban&&r()<.73))continue;
      const dx=n.x<.4*w?1:-1;
      const y=n.y+(n.ly<n.y?48:-28);
      const x=n.x+dx*21;
      for(let j=0;j<(urban?5:3);j++){
        const sign=j===4?-1:1;
        const id=rowTypes[(j+n.id)%rowTypes.length];
        seek(id,x+(j%3)*dx*29*sign,y+Math.floor(j/3)*29-(j%3)*5,31*scale,'house',10);
      }
    }
  }
  const peaks=major.filter(o=>o.key==='PEAK').sort((a,b)=>b.w-a.w);
  if(peaks[1])peaks[1].ridge=true;
  const treeKinds=cap&&hill?['NATURE_04','NATURE_04','NATURE_04','NATURE_02','NATURE_03']:{
    foothills:maples,crest:['NATURE_04','NATURE_04','NATURE_04','NATURE_01','NATURE_04','NATURE_02'],
    saddle:['NATURE_05','NATURE_04','NATURE_05','NATURE_02','NATURE_05','NATURE_01'],
    plaza:['NATURE_01','GINKGO','NATURE_02','NATURE_02'],
    garden:['NATURE_05','NATURE_05','NATURE_02','NATURE_01','NATURE_05','NATURE_04'],
    promenade:['NATURE_01','NATURE_02','NATURE_04','NATURE_02']
  }[g.variant];
  function grove(x,y,radius,count){
    woods.push({x,y,radius});
    for(let i=0;i<count*(cap?2:4);i++){
      const a=r()*circle,d=radius*Math.sqrt(r());
      const size=(i<count?range(32,53,r()):range(17,36,r()))*scale;
      seek(choose(treeKinds,r()),x+d*Math.cos(a),y+d*Math.sin(a)*.78,size,'tree',1);
    }
  }
  if(!g.vignette&&!quiet)for(const n of g.nodes){
    if(/공원|솔밭|숲|수목원|소나무|휴양림|대학로|학원가|강변|능선/.test(n.name)){
      const size=hill?63:46;
      grove(n.x+(r()-.5)*size,n.y+size*.42,size*scale,hill?12:9);
    }
  }
  for(const o of major){
    for(const sign of [-1,1]){
      const x=o.x+sign*o.w*.59;
      seek(choose(treeKinds,r()),x,o.y-3,range(29,42,r())*scale,'tree');
      if(o.key==='PEAK'||o.key==='SHRINE')grove(x,o.y+3,33,5);
    }
  }
  if(square&&!quiet)for(const sign of [-1,1]){
    const {x,y,rx,ry}=square;
    seek('PROP_03',x+sign*rx*.68,y+ry*.4,5.2*scale,'detail',1,true);
    seek('NATURE_10',x+sign*rx*.45,y+ry*.66,rx*.32,'detail',1,true);
  }
  // In the mountains the houses gather in small hamlets. Near the city,
  // a mixture of shops and apartments lines the main roads.
  function house(x,y,road,size){
    const choices=hill?cabin:g.variant==='plaza'?[...shops,'BUILDING_01','BUILDING_02','BUILDING_05','HOUSE_10']:road.traffic?shops:homes;
    const opts=choices.filter(id=>!items.some(o=>o.key===id&&(o.x-x)**2+(o.y-y)**2<(110*scale)**2));
    if(opts.length)return seek(choose(opts,r()),x,y,size,'house',6);
  }
  const area={crest:26300,foothills:24700,saddle:25000,plaza:7650,promenade:9500,garden:10800}[g.variant];
  let lots=quiet?Math.max(0,cap.structures-counts.structures):g.vignette?Math.max(0,Math.round((w-400)*h/17000)):Math.round(w*h/(area*scale*scale));
  for(let i=0;i<2000&&lots>0;i++){
    const road=choose(roads,r()),j=Math.floor(r()*(road.points.length-1)),[px,py]=road.points[j],[qx,qy]=road.points[j+1];
    const a=Math.atan2(qy-py,qx-px)+Math.PI/2;
    const offset=(road.width*.5+range(27,57,r())*scale)*(r()>.5?1:-1);
    const x=px+Math.cos(a)*offset,y=py+Math.sin(a)*offset+12;
    if(x<1||x>w-1||y<30||y>h+4)continue;
    if(hill&&(y<kit.shore(x)+water.half(x)+22||Math.abs(x-w*.52)>w*.32)&&i<320)continue;
    const o=house(x,y,road,range(31,46,r())*scale);
    if(o){
      lots--;
      for(const dx of quiet?[1,-1]:[1,-1,2])if(lots&&house(o.x+(o.w+2)*dx,o.y+range(-12,12,r()),road,range(29,41,r())*scale))lots--;
    }
    if(i>400&&lots>0)break;
  }
  for(const o of items)if(!o.front&&['site','house'].includes(o.kind)&&!['PEAK','A08'].includes(o.key)){
    let p,d=(o.kind==='site'?90:66)**2;
    for(const road of roads)for(const [x,y] of road.points){
      if(y<o.y-4||south(x,y)!==south(o.x,o.y)||Math.abs(y-kit.shore(x))<water.half(x)+3)continue;
      if(water.falls.some(([u,v,h])=>Math.abs((x+o.x)*.5-u)<40&&Math.max(y,o.y)>v-h-5&&Math.min(y,o.y)<v+6))continue;
      const dist=(x-o.x)**2+(y-o.y)**2;
      if(dist<d){d=dist;p=[x,y]}
    }
    if(p)entrances.push({x:o.x,y:o.y-1,x2:p[0],y2:p[1],width:o.key==='B02'?14:o.kind==='site'?7:4,item:o});
  }
  if(g.vignette){
    const x=u=>u*w/390,y=v=>top+(v-60)*(h-top)/784;
    for(const [a,b,rad,n] of [[-8,51,79,17],[61,81,48,11],[221,46,63,13],[390,213,63,17],
      [114,284,32,5],[93,373,48,11],[22,411,68,12],[63,454,45,9],[145,505,34,6],
      [333,489,33,7],[212,552,35,5],[29,701,44,6],[343,751,62,12],[368,810,41,9]]){
      grove(x(a),y(b),rad*scale,n);
    }
    for(const [key,a,b,size] of [['NATURE_05',88,293,46],['PROP_01',91,364,18],['CENTRAL_02',92,382,32],
      ['PROP_03',175,422,6],['PROP_03',249,423,6],['CENTRAL_03',176,421,26],['CENTRAL_03',245,421,26],
      ['NATURE_08',334,432,23]])seek(key,x(a),y(b),size,'detail',6);
  }else if(hill){
    for(const [a,b,rad,n] of [[.03,.07,73,21],[.56,.048,71,17],[.96,.18,95,34],[.55,.245,57,13],
      [.04,.405,64,24],[.15,.535,56,23],[.21,.672,79,28],[.78,.556,51,19],[.95,.766,93,27],
      [.055,.94,72,23],[.834,.995,74,18]])grove(a*w,b*h,rad*scale,n);
  }
  if(quiet){
    // A pair of park edges leave uninterrupted grass around the civic hall.
    for(const [u,side] of [[.10,-1],[.90,1],...(wide?[[.93,-1],[.08,1]]:[])]){
      const x=u*w,y=bank(x,side)+side*85;
      if(!square||Math.hypot(x-square.x,y-square.y)>square.rx+50)grove(x,y,34*scale,2);
    }
  }else{
  for(let side of [-1,1])for(let x=-10;x<w+20;x+=range(69,149,r())*scale){
    grove(x,bank(x,side)+side*range(29,64,r()),range(26,49,r()),hill?7:3);
  }
  for(let i=0;i<w*h/((hill?40000:26000)*scale*scale);i++){
    const x=r()*w,y=r()*h;
    if(g.vignette&&x>.1*w&&x<.85*w&&y<.5*h)continue;
    grove(x,y,range(29,54,r()),hill?13:6);
  }
  for(const o of items.slice())if(o.kind==='house'){
    const side=r()>.5?1:-1;
    if(r()>.39)seek(choose(treeKinds,r()),o.x+side*o.w*.65,o.y-5,range(24,41,r()),'tree',4);
  }
  for(const o of [...items]){
    const tree=o.kind==='tree';
    for(let i=0;i<(tree?2:5);i++){
      const x=o.x+(i%2?-1:1)*o.w*range(.26,.62,r()),y=o.y+range(0,8,r());
      const key=tree?choose(hill?talus:sprigs,r()):choose(hill?['NATURE_08','PROP_14','NATURE_07','NATURE_12']:['NATURE_10','PROP_08','NATURE_07','NATURE_08','PROP_14','NATURE_10'],r());
      seek(key,x,y,(key==='PROP_08'?7:range(10,21,r()))*scale,'detail',1);
    }
    if(o.kind==='site')seek(hill?'PROP_01':'PROP_09',o.x-o.w*.57,o.y+5,18,'detail',6);
  }

  // Mountain rooms on 24-stop boards are narrow. Reuse a compatible site
  // first; if it doesn't fit the commissioned inn, reserve a real street
  // approach on dry terrain. Never force art over navigation.
  }
  const signature=quiet?null:chooseSignature();
  function chooseSignature(){
    if(g.vignette)return null;
    const keys=hill?['B01','C11','A03','A00']:['A06','A07','A02'];
    const ratio=hill?310/466:317/466;
    const options=items.filter(o=>o.kind==='site'&&keys.includes(o.key)).sort((a,b)=>{
      const rank=o=>o.w-(keys.indexOf(o.key)>1?26:0);
      return rank(b)-rank(a);
    });
    for(const o of options){
      const width=Math.min(o.w*1.02,86,o.h/ratio);
      const min=hill?50:41;
      if(width>=min&&kit.clear(o.x-width*.5,o.y-width*ratio,width,width*ratio,1))return o;
    }
    if(!hill)return null;
    const choose=kit.rng(g.seed^0xa2da7fc9),candidates=[];
    for(const road of roads){
      if(road.cross||road.kind==='secret'||road.kind==='tunnel'||road.kind==='pass')continue;
      for(let j=1;j<road.points.length-1;j+=2){
        const [x,y]=road.points[j],a=road.points[j-1],b=road.points[j+1];
        const d=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(d<.5||x<25||x>w-25||y<top+27)continue;
        candidates.push({x,y,nx:(b[1]-a[1])/d,ny:(a[0]-b[0])/d,road,r:choose()});
      }
    }
    candidates.sort((a,b)=>b.r-a.r);
    const structure=items.filter(o=>o.kind==='site'||o.kind==='house');
    const pads=[58,55,52],offsets=[24,31,38,47,54];
    function fitting(x,y,width){
      const height=width*ratio;
      return y>=top+height&&y<=h-15&&x>=width*.58&&x<=w-width*.58&&
        freeRiver(x-width*.55,y-height-1,width*1.1,height+7,11)&&
        kit.clear(x-width*.5,y-height,width,height,1)&&
        !structure.some(o=>Math.abs(x-o.x)<(width+o.w)*.45&&
          Math.abs(y-height*.5-o.y+o.h*.5)<(height+o.h)*.43);
    }
    function attached(x,y,q){
      if(y>q.y+8||south(x,y)!==south(q.x,q.y))return false;
      // The walking spur may come diagonally across the shoulder, but the
      // entire sampled spur must stay dry. Avoid a broad rectangular test
      // that rejects diagonal places merely close to the crooked river.
      for(let k=0;k<=7;k++){
        const xx=range(x,q.x,k/7),yy=range(y,q.y,k/7);
        if(Math.abs(yy-kit.shore(xx))<water.half(xx)+5)return false;
      }
      return true;
    }
    function reserve(x,y,width,q){
      const height=width*ratio;
      const place={key:'B01',x,y,w:width,h:height,kind:'site',signaturePad:true};
      entrances.push({x,y:y-1,x2:q.x,y2:q.y,width:6,item:place});
      const crop=o=>Math.abs(o.x-x)<width*.44&&o.y>y-height*.93&&o.y<y+1;
      for(let i=items.length-1;i>=0;i--)if((items[i].kind==='tree'||items[i].kind==='detail')&&crop(items[i]))items.splice(i,1);
      add(place);
      return place;
    }
    for(const width of pads)for(const q of candidates)for(const offset of offsets)for(const dir of [-1,1]){
      const x=q.x+offset*q.nx*dir,y=q.y+offset*q.ny*dir;
      if(fitting(x,y,width)&&attached(x,y,q))return reserve(x,y,width,q);
    }
    // Near an elbow/end of a street, projecting only along its normal can
    // miss a perfectly dry diagonal approach. A bounded grid rechecks all
    // candidates against shapes, route/label masks, and a real nearby road.
    for(const width of [55,52,50]){
      let best=null,score=Infinity;
      const unit=Math.max(8,Math.sqrt(w*h/4400));
      for(let y=top+width*ratio+4;y<h-15;y+=unit)for(let x=width*.58;x<w-width*.58;x+=unit){
        if(!fitting(x,y,width))continue;
        let nearest=null,d=57**2;
        for(const q of candidates){
          if(q.y<y-8||Math.abs(q.x-x)>57||Math.abs(q.y-y)>57)continue;
          const ds=(x-q.x)**2+(y-q.y)**2;
          if(ds<d&&ds>=13**2&&attached(x,y,q)){nearest=q;d=ds}
        }
        if(nearest){
          const key=Math.sqrt(d)+Math.abs(x-w*.5)*.104+Math.abs(y-h*.64)*.064+choose()*3;
          if(key<score){best={x,y,road:nearest};score=key}
        }
      }
      if(best)return reserve(best.x,best.y,width,best.road);
    }
    return null;
  }

  return {items:items.sort((a,b)=>a.y-b.y),major,square,woods,roads,entrances,frontage,signature};
}
function roadWidth(g,e){
  if(g.vignette)return [8,7,6,9,5,10,5,8,10][e.id]||7;
  if(e.kind==='shortcut')return 3.9;
  if(e.cross)return e.kind==='pass'?6.8:9.6;
  return g.district==='mountain'?(e.kind==='express'?7.4:4.8+e.id%3*.9):5.8+e.id%4;
}
// Masonry has thickness: shaded vertical bed, horizontal cap, recessed
// mortar. Faces share the same footprint and light as their source sprites.
function masonry(c,pts,coping,face,depth=7){
  const outline=path(pts);outline.closePath();
  c.save();c.translate(3,depth+4);c.fillStyle='#382e265c';c.fill(outline);c.restore();
  c.save();c.translate(0,depth);c.fillStyle='#725841';c.fill(outline);c.restore();
  c.save();c.translate(0,depth*.67);c.fillStyle=face;c.fill(outline);c.restore();
  c.fillStyle=coping;c.fill(outline);
  line(c,outline,'#9b7d5fbf',1.2);
  if(pts.length>2){
    c.save();c.clip(outline);
    line(c,path(pts.slice(0,3)), '#fff0cbdb', 1.65);
    c.restore();
  }
  return outline;
}
function frontageFloor(c,kit,scene,water,seed){
  const hill=water.hill;
  if(!scene.frontage.length)return;
  const stone=kit.tile(c,hill?'ROAD_04':'ROAD_06',62);
  const patched=kit.tile(c,'ROAD_04',72);
  const paving=hill?'#ad9d77':'#d6c3a1';
  const face=hill?'#877255':'#a18365',light=hill?'#d3bd92':'#ecddb5',dark='#897452';
  const r=kit.rng(seed^0x51af4e29);
  for(const section of scene.frontage){
    const {toWorld,items,boundary,front,near,far,walk,depth,scale,tx,ty,main}=section;
    const cap=masonry(c,boundary,paving,face,(hill?6:5)*scale);
    c.save();c.clip(cap);
    c.fillStyle=main?stone:patched;c.globalAlpha=.48;
    const x0=Math.min(...boundary.map(q=>q[0])),y0=Math.min(...boundary.map(q=>q[1]));
    const x1=Math.max(...boundary.map(q=>q[0])),y1=Math.max(...boundary.map(q=>q[1]));
    c.fillRect(x0,y0,x1-x0,y1-y0);
    c.globalAlpha=1;
    for(let y=front+3;y<front+depth+4;y+=4.9*scale){
      line(c,path([toWorld(near-3,y),toWorld(far+3,y)]),'#6d574f35',.6);
      let x=near-r()*15;
      while(x<far){
        line(c,path([toWorld(x,y-.4),toWorld(x+1,y+5*scale)]),'#765d414d',.55);
        x+=(6+r()*16)*scale;
      }
    }
    c.restore();
    for(const o of items){
      const a=section.spacing==null?o.slot*(hill?33:35)*scale:o.slot*section.spacing;
      const l=a-o.w*.38,u=a+o.w*.38,q=front+depth;
      const slab=[toWorld(l,q-6),toWorld(u,q-6),toWorld(u+1,q),toWorld(l-1,q)];
      masonry(c,slab,light,dark,2.1);
    }
    // The four or five treads arrive at the actual road shoulder. Drawing
    // roads afterwards preserves their width and the centreline clearance.
    const count=hill?5:4;
    const width=(main?19:15)*scale;
    const start=Math.max(walk-.8,front-11*scale);
    const step=(front-start)/(count||1);
    if(step>.8)for(let j=0;j<count;j++){
      const u=start+step*j,v=u+step+.3,half=(width/2-j*.64);
      const pts=[toWorld(-half,u),toWorld(half,u),toWorld(half-.25,v),toWorld(-half+.25,v)];
      block(c,pts,j%2?paving:light);
      line(c,path(pts.slice(0,2)),dark,.95);
      line(c,path(pts.slice(2)), '#fff1caac', .75);
    }
    if(hill){
      const cliff=boundary.slice(0,2);
      for(let i=1;i<cliff.length;i++){
        const [x,y]=cliff[i-1],[u,v]=cliff[i];
        for(let j=8;j<Math.hypot(u-x,v-y)-7;j+=7+r()*6){
          const ratio=j/Math.hypot(u-x,v-y);
          const a=x+(u-x)*ratio,b=y+(v-y)*ratio;
          if(Math.hypot(a-section.x,b-section.y)<17)continue;
          block(c,[[a-2,b+4],[a+1,b+2],[a+5,b+5],[a+2,b+8]],r()<.5?'#9d8668':'#786a4d');
        }
      }
    }else if(main&&far-near>52){
      const [u,v]=toWorld(near+8,front+3);
      c.save();c.translate(u,v);c.rotate(Math.atan2(ty,tx));
      c.fillStyle='#72533953';c.fillRect(-4,1,12,3);
      c.fillStyle='#906644';c.fillRect(-5,-2,11,3.4);
      c.fillStyle='#f0c684';c.fillRect(-5,-2,11,1.3);
      c.restore();
    }
  }
}
// A single textured cut of contiguous ground per block, rather than a
// separate visible backplate on each sprite. Common walking paths come from
// the actual front doors and their street access before the traffic is painted.
function urbanFabric(c,g,kit,scene,water){
  if(g.vignette||water.hill)return;
  const random=kit.rng(g.seed^0xb3ef1285);
  const sameBank=(a,b)=>(a.y-kit.shore(a.x))*(b.y-kit.shore(b.x))>0;
  const bankRoom=(p,side)=>Math.abs(p[1]-kit.shore(p[0]))>=water.half(p[0])+2&&Math.sign(p[1]-kit.shore(p[0]))===side;
  const courts=[],seen=new Set();
  const approaches=new Map(scene.entrances.map(e=>[e.item,e]));
  const settle=scene.items.filter(q=>q.kind==='house'||q.kind==='site'&&
    !['A08','A01','B02','PEAK','B00'].includes(q.key));
  for(const center of settle){
    if(seen.has(center))continue;
    const {x,y}=center;
    const side=Math.sign(y-kit.shore(x));
    const neighbors=settle.filter(o=>o!==center&&!seen.has(o)&&sameBank(o,center)&&
      Math.abs(o.y-y)<(g.variant==='garden'?42:49)&&Math.hypot(o.x-x,o.y-y)<(g.variant==='plaza'?103:88))
      .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y));
    const items=[center,...neighbors.slice(0,g.variant==='garden'?1:3)];
    if(items.length===1&&center.kind==='house'&&(g.variant==='garden'||random()<.4)&&!approaches.has(center))continue;
    const paths=[];
    for(const q of items){
      const {x,y,w,h}=q,margin=w*(q.kind==='site'?.65:.72);
      const end=y+(q.kind==='site'?11:8);
      const r=Math.min(h*.48,26);
      const planter=q.front?3.5:11;
      const poly=[[x-margin*.91,y-r+2],[x-margin*.46,y-r-planter],[x+margin*.69,y-r-3],
        [x+margin*1.06,y-r*.55],[x+margin*.87,end+.9],[x-margin*.41,end+4],[x-margin,end-4]];
      if(poly.some(p=>!bankRoom(p,side)))continue;
      paths.push(poly);
      seen.add(q);
      const e=approaches.get(q);
      if(e&&Math.hypot(e.x-e.x2,e.y-e.y2)<62){
        const d=Math.max(1,Math.hypot(e.x-e.x2,e.y-e.y2));
        const u=(e.y2-e.y)/d,v=(e.x-e.x2)/d;
        const w=q.kind==='site'?8.2:4.7;
        const link=[[x+u*w,y+v*w],[e.x2+u*w*.83,e.y2+v*w*.83],[e.x2-u*w*.83,e.y2-v*w*.83],[x-u*w,y-v*w]];
        if(link.every(p=>bankRoom(p,side)))paths.push(link);
      }
    }
    for(let i=1;i<items.length;i++){
      const q=items[i],midX=(center.x+q.x)*.5,midY=(center.y+q.y)*.5-5;
      const d=Math.hypot(q.x-center.x,q.y-center.y);
      if(d>83||d<10||!sameBank(q,center))continue;
      const w=Math.min(center.w,q.w)*(q.kind==='site'?.47:.4),dx=(q.y-center.y)/d*w,dy=(center.x-q.x)/d*w;
      const link=[[center.x+dx,center.y+dy-4],[midX+dx,midY+dy],[q.x+dx,q.y+dy-4],
        [q.x-dx,q.y-dy-4],[midX-dx,midY-dy],[center.x-dx,center.y-dy-4]];
      if(link.every(p=>bankRoom(p,side)))paths.push(link);
    }
    if(paths.length)courts.push({paths,center});
  }
  const smooth=new Path2D();
  for(const {paths} of courts)for(const poly of paths){
    // Join with nonzero winding; otherwise opposing entry quadrilaterals
    // would punch holes in the foreground masonry.
    const area=poly.reduce((a,p,i)=>{const q=poly[(i+1)%poly.length];return a+p[0]*q[1]-p[1]*q[0]},0);
    const pts=area<0?poly.slice().reverse():poly;
    const mid=(l,r)=>[(l[0]+r[0])*.5,(l[1]+r[1])*.5];
    smooth.moveTo(...mid(pts.at(-1),pts[0]));
    for(let i=0;i<pts.length;i++){
      smooth.quadraticCurveTo(...pts[i],...mid(pts[i],pts[(i+1)%pts.length]));
    }
    smooth.closePath();
  }
  c.save();
  c.translate(1.3,3.3);c.fillStyle='#694d3360';c.fill(smooth);
  c.translate(-1.3,-2);c.fillStyle='#a88c68';c.fill(smooth);
  c.restore();
  c.fillStyle=({plaza:'#dbbd93',garden:'#d4bb8d',promenade:'#d4c5a8'})[g.variant]||'#d4c5a8';
  c.fill(smooth);
  c.save();c.clip(smooth);c.globalAlpha=g.variant==='plaza'?.54:.43;
  c.fillStyle=kit.tile(c,g.variant==='plaza'?'ROAD_04':'ROAD_06',95);
  c.fillRect(0,0,g.w,g.h);c.restore();
  // Retaining approaches are sized by the frontage above (not by sprite
  // transparency). Green park edges remain narrow trails, not spare plazas.
  for(const {center} of courts){
    if(center.kind!=='site'||!center.w||center.front)continue;
    const {x,y,w}=center,e=approaches.get(center);
    if(!e||Math.abs(y-e.y2)>42||Math.abs(x-e.x2)>34)continue;
    const wi=Math.min(26,w*.46),sign=Math.sign(e.y2-y)||1;
    for(let j=0;j<3;j++){
      const p=path([[x-wi*.5-j*.3,y+sign*(7+j*2)],[x+wi*.5+j*.3,y+sign*(7+j*2)]]);
      line(c,p,'#9a805e',2.1);c.save();c.translate(-.2,-.75);line(c,p,'#ffdfad',.8);c.restore();
    }
  }
}
function floors(c,g,kit,scene,water){
  const plaza=kit.tile(c,'ROAD_06',83),brick=kit.tile(c,'ROAD_04',70);
  const paved=(points,ink,fill)=>{
    const pad=path(points);pad.closePath();
    c.save();c.translate(2,3);c.fillStyle='#4a523759';c.fill(pad);c.restore();
    c.fillStyle=ink;c.fill(pad);c.save();c.globalAlpha=.47;c.fillStyle=fill;c.fill(pad);c.restore();
    line(c,pad,'#aa774f8e',1);
  };
  if(scene.signature?.signaturePad){
    const {x,y,w}=scene.signature;
    const apron=[[x-w*.58,y-7],[x-w*.28,y-13],[x+w*.4,y-10],[x+w*.56,y-3],
      [x+w*.47,y+5],[x-w*.37,y+7]];
    const p=masonry(c,apron,'#b4a183','#977a57',5);
    c.save();c.globalAlpha=.58;c.fillStyle=brick;c.fill(p);c.restore();
    for(let i=0;i<3;i++){
      line(c,path([[x-w*.29-i*.5,y+4+i*1.2],[x+w*.19+i*.5,y+4+i*1.2]]),'#775b41',1.35);
      c.save();c.translate(0,-.7);line(c,path([[x-w*.29-i*.5,y+4+i*1.2],[x+w*.19+i*.5,y+4+i*1.2]]),'#ddc69d',.83);c.restore();
    }
  }
  if(g.vignette){
    const p=(x,y)=>[x*g.w/390,y*g.h/844],tile=(...pts)=>paved(pts.map(([x,y])=>p(x,y)),'#d6bd8e',brick);
    tile([-8,173],[96,144],[110,221],[-10,247]);
    tile([117,128],[217,117],[241,152],[204,195],[129,214]);
    tile([128,219],[210,189],[236,256],[150,283]);
    tile([223,182],[298,174],[310,242],[247,262]);
    tile([301,332],[401,307],[404,422],[304,422]);
  }
  if(g.vignette){
    const n=g.nodes[7],k=clamp(Math.sqrt(g.w*g.h/329000),.95,1.36);
    const walk=(pts,width)=>kit.road(c,path(pts.map(([u,v])=>[n.x+u*k,n.y+v*k])),width);
    walk([[-209,-42],[-153,-18],[-103,-12],[-54,-21],[-25,-20]],4);
    walk([[-115,-13],[-101,10],[-93,47]],5);
    walk([[56,-51],[92,-34],[143,-36],[185,-21],[214,-4]],5);
    walk([[102,-34],[121,-16],[126,1]],4);
  }
  if(scene.square){
    const {x,y,rx}=scene.square;
    const s=rx/.54;
    const civic=[[-.59,-.34],[.46,-.45],[.68,-.38],[.75,.05],[.72,.22],[.22,.30],[-.48,.26],[-.62,.12]].map(([u,v])=>[x+u*s,y+v*s]);
    if(g.vignette)paved([[-.58,-.35],[.48,-.45],[.77,-.38],[.76,.22],[.22,.29],[-.59,.2]].map(([u,v])=>[x+u*s,y+v*s]),'#edd2a5',plaza);
    else{
      const rim=masonry(c,civic,'#e4d2ac','#a58465',8);
      c.save();c.globalAlpha=.5;c.fillStyle=plaza;c.fill(rim);c.restore();
    }
    for(let i=3;i>=0;i--){
      c.fillStyle='#ae7750';c.fillRect(x-s*.46,y+i*2,s*.92,2.4);
      c.fillStyle='#ffefbe';c.fillRect(x-s*.46,y+i*2,s*.92,1.45);
    }
  }
}
function avenues(c,g,scene,kit,water){
  c.lineCap='round';c.lineJoin='round';
  // Clear, stable pavement and curbs derived from the exact same path as
  // the route/animation. Only central's urban streets are widened at the
  // shoulders; mountain paths read as worn stone and compacted trails.
  const warm=kit.tile(c,water.hill?'GROUND_04':'ROAD_06',water.hill?91:82);
  const urban=!g.vignette&&!water.hill;
  const street=(p,width,main=false)=>{
    if(g.vignette)return kit.road(c,p,width);
    c.save();
    if(urban){
      c.save();c.translate(.8,1.45);line(c,p,'#6b55485f',width+3.5);c.restore();
      line(c,p,'#dcccaa',width+(main?3.05:1.8));
      line(c,p,'#ad9b83',width+.38);
      line(c,p,main?'#c6b195':'#d1b998',width-.48);
      c.globalAlpha=.43;line(c,p,warm,Math.max(.5,width-1.55));
    }else{
      line(c,p,'#594a344e',width+1.45);
      line(c,p,main?'#cbb18d':'#c8af80',width);
      c.globalAlpha=.59;line(c,p,warm,Math.max(.5,width-1));
    }
    c.restore();
  };
  for(const {x,y,x2,y2,width} of scene.entrances){
    if(width>=12||Math.hypot(x-x2,y-y2)>52)continue;
    const p=new Path2D();p.moveTo(x,y);p.lineTo(x+(x2-x)*.13,y+(y2-y)*.53);p.lineTo(x2,y2);
    street(p,Math.min(5.3,width*.9));
  }
  const roads=scene.roads.slice().sort((a,b)=>a.width-b.width);
  for(const road of roads){
    const p=new Path2D(road.d),[x,y]=road.points.at(-1);
    if(!road.traffic&&y>0&&y<42)p.lineTo(x+7,-8);
    street(p,road.width,road.traffic);
  }
}
// Original architecture motifs match the sheet's three-quarter light and
// attach to an actual front door. No repeated billboard foreground.
function atelier(c,o,style,seed){
  const R=random(seed),h=Math.min(o.h,o.w*.85);
  const hills=style==='inn',glass=style==='garden',civic=style==='civic';
  const stone=civic?'#d6c7ae':hills?'#c8af83':'#f3dbac',wood=civic?'#83695c':hills?'#6e5235':'#a87953';
  const civicRoof=civic?(R()>.73?['#a06a57','#764d45','#b58b72']:['#7f8588','#54585e','#a8abaa']):null;
  const roof=civic?civicRoof[0]:hills?'#6b8270':glass?'#8faca2':'#c66f4f';
  const edge=civic?civicRoof[1]:hills?'#314742':glass?'#647e72':'#854935';
  const add=(p,col)=>block(c,p,col);
  c.save();c.scale(o.w/80,h/66);
  if(!civic)add([[-38,-2],[25,-2],[38,4],[-21,7]],'#4c392b51');
  add([[-35,-7],[30,-7],[36,-2],[-37,-2]],'#997f63');
  add([[-34,-9],[28,-9],[33,-6],[-36,-6]],'#e2c8a0');
  // Odd-width frontages and a deep return are modelled with piano nobile
  // clearly under the pitched roof. Separate stone from upper cladding.
  add([[-32,-11],[-32,-39],[-21,-46],[23,-46],[23,-10]],ramp(c,0,-43,2,-8,stone,'#bd9d73'));
  add([[23,-46],[34,-39],[34,-17],[23,-10]],hills?'#a68d65':'#c4a07d');
  add([[-36,-39],[-18,-61],[14,-64],[26,-45],[24,-38]],roof);
  add([[14,-64],[30,-56],[37,-42],[25,-36],[26,-45]],edge);
  add([[-36,-39],[-18,-60],[-13,-60],[-28,-39]],civic?civicRoof[2]:hills?'#92a184':glass?'#bad1bf':'#e99570');
  add([[-36,-39],[24,-38],[37,-43],[36,-39],[25,-35],[-36,-36]],edge);
  line(c,path([[-36,-39],[24,-38],[37,-43]]),hills?'#b6ae83':'#ffe3b1',1.1);
  line(c,path([[-32,-13],[23,-12],[34,-18]]),'#775d485d',1.2);
  for(let y=-17;y>=-34;y-=4.1){
    line(c,path([[-31,y],[22,y+.4],[33,y-6.5]]),wood+'52',.55);
    if(hills)for(let x=-31+(R()*7);x<23;x+=5+R()*7)
      line(c,path([[x,y],[x,y+3.7]]),'#72553947',.55);
  }
  for(let j=0;j<6;j++){
    const t=(j+1)/7,a=-32+t*16,b=-39-t*23,z=23-t*9;
    line(c,path([[a,b],[z,b-1.1]]),edge+'9b',.65);
    if(!glass)for(let x=a+R()*5;x<z;x+=4+R()*5)
      line(c,path([[x,b],[x+1.7,b-3.2]]),'#5d423547',.5);
  }
  const window=(x,y,w,hh,bright=true)=>{
    add([[x-2,y-2],[x+w+1,y-2],[x+w+1,y+hh+1],[x-2,y+hh+1]],bright?'#eee0b5':'#a18d68');
    add([[x,y],[x+w,y],[x+w,y+hh],[x,y+hh]],glass?'#548b81':hills?'#344c44':'#4b6c68');
    line(c,path([[x+w*.53,y],[x+w*.53,y+hh],[x+.25,y+hh]]),'#e7c78a',.7);
    line(c,path([[x,y+hh*.54],[x+w,y+hh*.54]]),'#e1cf9f',.58);
    line(c,path([[x-2,y+hh+2],[x+w+2,y+hh+2]]),'#7e573e',1.1);
  };
  if(glass){
    window(-29,-35,13,19);window(-13,-35,13,19);window(3,-35,15,19);
    for(let i=0;i<5;i++){
      const x=-24+i*9;line(c,path([[x,-39],[x*.5+2,-61]]),'#e2dcc482',.7);
    }
    for(let k=0;k<20;k++){
      const x=-30+R()*52,y=-24+R()*11;
      ellipse(c,x,y,1+R()*2,.6+R()*1.1,k%3===0?'#dbae85':k%3===1?'#8da65d':'#415b3c');
    }
  }else{
    window(-29,-33,7.4,12);window(8,-33,9.4,12);window(25,-32,5.5,10,false);
    window(-14,-36,6.9,8.6);
  }
  add([[-9,-12],[-9,-23],[-2,-27],[4,-24],[4,-12]],hills?'#61432c':'#77593f');
  line(c,path([[-10,-12],[-10,-24],[-2,-27],[4,-25],[5,-12]]),'#f5cf97',1.15);
  for(let i=0;i<3;i++){
    const x=-8-i*.5,y=-12+i*1.38;
    line(c,path([[x,y],[5+i*.55,y]]),'#866448',1.8);
    line(c,path([[x,y-.45],[5+i*.55,y-.45]]),'#f1daa6',.65);
  }
  if(!hills&&!glass&&!civic){
    const colors=['#b65340','#f1d8a2'];
    for(let i=0;i<9;i++){
      const x=-30+i*5.5,shift=(i-4)*.28;
      add([[x,-23],[x+5.5,-23],[x+5.5+shift,-17],[x+shift,-17]],colors[i%2]);
      line(c,path([[x+shift,-17],[x+shift+5.2,-17.6]]),i%2?'#cfad79':'#864836',.8);
    }
    add([[-34,-8],[-26,-9],[-25,-5],[-34,-4]],'#9a684a');
    ellipse(c,-30,-9.5,3.1,1.4,'#c97769');ellipse(c,-32,-10.7,1.6,.88,'#faa187');
  }
  if(hills){
    add([[-18,-58],[-18,-65],[-12,-65],[-11,-58]],'#a88969');
    line(c,path([[-19,-65],[-11,-65]]),'#675945',1.1);
    for(const x of [-30,-24,15,20]){
      line(c,path([[x,-13],[x+1,-5]]),'#816039',1);
    }
    line(c,path([[-30,-10],[-24,-10],[15,-11],[20,-11]]),'#e1be84',.65);
  }
  for(let i=0;i<37;i++){
    const x=-31+R()*53,y=-34+R()*20;
    if((x< -22&&y< -19)||(x> -16&&x<9))continue;
    line(c,path([[x,y],[x+1+R()*1.4,y+R()*.5]]),R()>.6?'#f7dfa729':'#654f3125',.38);
  }
  c.restore();
}
function populate(c,scene,kit,g,water){
  const {items}=scene;
  const leaf=random(982654);
  const selection=scene.signature;
  let paintedSignature=false;
  for(const o of items){
    const {x,y,w,h,key}=o;
    if(o.kind!=='detail')tint(c,x+w*.08,y-h*.034,w*.68,w*.185,'#393811a6');
    if(!g.vignette&&!paintedSignature&&o===selection&&w>=47&&
      kit.signature?.(c,x,y,Math.min(w*1.02,86),{maxHeight:h,flip:(g.seed&8)!==0,maxUses:1})){
      paintedSignature=true;continue;
    }
    c.save();c.translate(x,y);
    const civic=civicQuiet(g)&&o.kind==='house';
    const drawn=civic||!g.vignette&&o.front&&o.slot===0&&w>=25;
    const customStyle=civic?'civic':water.hill?'inn':g.variant==='garden'?'garden':'market';
    if(drawn)atelier(c,o,customStyle,(g.seed+Math.imul(Math.round(x),139831)+Math.round(y)*577)>>>0);
    else if(key==='SHRINE')shrine(c,kit,o);
    else if(o.ridge)lesserPeak(c,kit,o.w,leaf);
    else if(key==='GINKGO')golden(c,0,0,w,leaf);
    else kit.art(c,key,0,0,w,{shadow:o.kind!=='detail'});
    c.restore();
  }
}
function creeks(c,g,kit,water){
  const {bank,hill}=water,r=kit.rng(g.seed^0x70a51d);
  const upper=[],lower=[];
  for(let x=-20;x<g.w+24;x+=2){
    upper.push([x,bank(x,-1)]);
    lower.push([x,bank(x,1)]);
  }
  const waterPath=path([...upper,...lower.slice().reverse()]);
  waterPath.closePath();
  for(const [ink,size] of [['#7c985d8a',20],['#996d4f',13],['#f3d4ab',11],['#a58964',3]])line(c,waterPath,ink,size);
  c.save();c.clip(waterPath);
  c.fillStyle=civicQuiet(g)?(g.scaleEdition===true?'#527980':'#438a95'):{crest:'#287c96',saddle:'#00c3ac',foothills:'#139e98',plaza:'#00abc7',garden:'#19c5ad',promenade:'#0096d6'}[g.variant];c.fillRect(0,0,g.w,g.h);
  c.globalAlpha=.27;c.fillStyle=kit.tile(c,g.variant==='promenade'?'GROUND_07':'GROUND_08',118);c.fillRect(0,0,g.w,g.h);c.globalAlpha=1;
  line(c,path(upper),'#1a46576e',13);
  line(c,path(lower),'#bdfba487',11);
  line(c,waterPath,'#fff9c4b9',3);
  for(let x=-1;x<g.w;x+=.85){
    const y=range(bank(x,-1),bank(x,1),r());
    ellipse(c,x,y,r()*2+.45,.2+r()*.42,r()>.4?'#d6fff59c':'#2187ac8d');
  }
  c.restore();
  if(!hill&&!g.vignette){
    const cut=water.crossings.flatMap(q=>q.points);
    for(const side of [-1,1]){
      const pathAt=d=>path(g.spine.map(([x])=>[x,bank(x,side)+d*side]));
      const coping=pathAt(5.6),retaining=pathAt(1.7);
      line(c,pathAt(9.3),'#9a835253',10);
      line(c,pathAt(10.3),'#d3ac82',8.2);
      line(c,pathAt(10.7),'#ebd2a8',6.9);
      line(c,retaining,side>0?'#715647':'#947356',5.6);
      line(c,coping,'#b99572',6.7);
      line(c,coping,'#e4c79b',3.7);
      for(let x=-3;x<g.w+4;){
        const next=x+5.5+r()*8;
        const y=bank(x,side);
        if(!cut.some(([u,v])=>Math.hypot(x-u,y-v)<11)){
          line(c,path([[x,y+2.1*side],[x-.82,bank(x-.82,side)+6.3*side]]),'#775a427a',.55);
          line(c,path([[x+1,bank(x+1,side)+7.3*side],[next-1,bank(next-1,side)+7.3*side]]),'#ffdf9e9a',.6);
        }
        x=next;
      }
    }
  }
  if(hill)cliffs(c,g,kit,water,r)
  if(hill||g.variant==='garden'&&!civicQuiet(g))for(const d of [-1,1])for(let x=-10;x<g.w+5;x+=range(10,34,r())){
    const y=bank(x,d),sz=range(14,29,r());
    kit.art(c,hill?'MOUNTAIN_03':'WATER_02',x,y,sz,{anchorY:.54,rotate:Math.atan((bank(x+8,d)-bank(x-8,d))/16)});
  }
  if(!hill)riverLife(c,g,kit,water,r);
}

// Overlooking the city, the same land is read first as banks + blocks.
// Broad sandstone bands define architecture before any independent art
// sprite is stamped. Their grades and opening widths follow this river.
function quietCityFabric(c,g,kit,scene,water){
  const kitStone=kit.tile(c,'ROAD_06',147),kitLawn=kit.tile(c,'GROUND_02',205);
  const ribbon=(side,inner,outer)=>{
    const row=d=>Array.from({length:Math.ceil(g.w/12)+3},(_,i)=>{
      const x=i*12-12;return [x,water.bank(x,side)+side*d(x)];
    });
    const p=path([...row(inner),...row(outer).reverse()]);p.closePath();return p;
  };
  const width=Math.min(96,57+g.w*.024);
  const belts=[];
  for(const side of [-1,1]){
    const span=x=>width+15*Math.cos(x/g.w*5+side*.6);
    // Stone/gravel logistics and quay ground connect frontages to the city.
    // Parks are pockets; the whole bank no longer reads as one lawn.
    for(let margin=14;margin>=0;margin-=3){
      const edge=ribbon(side,()=>9,x=>span(x)+margin);
      c.fillStyle='#d0baa526';c.fill(edge);
    }
    const common=ribbon(side,()=>9,span);
    c.save();c.clip(common);c.globalAlpha=.23;c.fillStyle=kitStone;c.fillRect(0,0,g.w,g.h);c.restore();
    const pocket=ribbon(side,()=>25,x=>38+9*Math.sin(x/g.w*5+side));
    c.save();c.clip(pocket);c.globalAlpha=.21;c.fillStyle=kitLawn;c.fillRect(0,0,g.w,g.h);c.restore();
    const walk=ribbon(side,()=>4,()=>16);
    c.fillStyle='#c8baa0';c.fill(walk);
    c.save();c.clip(walk);c.globalAlpha=.25;c.fillStyle=kitStone;c.fillRect(0,0,g.w,g.h);c.restore();
    belts.push({side,span});
    // An open hardscape at a real civic road junction, not a second
    // landmark/sprite or another drawn connection. Roads overpaint it.
    const options=g.nodes.filter(n=>(n.y-water.bank(n.x,side))*side>33&&
      n.x>50&&n.x<g.w-50&&n.y>90&&n.y<g.h-55);
    options.sort((a,b)=>{
      const score=n=>(/공원|광장|청|시계탑/.test(n.name)?-95:0)+
        Math.abs((n.y-water.bank(n.x,side))*side-84)+.31*Math.abs(n.x-g.w*.52);
      return score(a)-score(b);
    });
    const n=options[0];
    if(n){
      const rx=Math.min(57,g.w*.125),ry=23,poly=[[-1,-.43],[-.78,-1],[.75,-1],[1,-.55],[1,.48],[.78,1],[-.86,1],[-1,.45]]
        .map(([x,y])=>[n.x+x*rx,n.y+y*ry]);
      if(poly.every(([x,y])=>(y-water.bank(x,side))*side>=8)){
        const p=path(poly);p.closePath();
        c.fillStyle='#c1b298';c.fill(p);
        c.save();c.clip(p);c.globalAlpha=.34;c.fillStyle=kitStone;c.fillRect(0,0,g.w,g.h);c.restore();
        line(c,p,'#aea08690',1.05);
      }
    }
  }
  scene.urbanAt=(x,y)=>{const side=y>kit.shore(x)?1:-1;
    return (y-water.bank(x,side))*side<belts.find(q=>q.side===side).span(x);};
}
function cityFabric(c,g,kit,scene,water){
  if(civicQuiet(g))return quietCityFabric(c,g,kit,scene,water);
  const r=kit.rng(g.seed^0xbd19a74f);
  const arms={plaza:[.33,.74],garden:[.61,.24],promenade:[.46,.68]}[g.variant]||[.36,.75];
  const twist=(r()-.5)*.3,deep=g.variant==='promenade'?139:g.variant==='garden'?116:136;
  const fair=g.variant==='plaza';
  const relief=(x)=>Math.sin(x/g.w*9.1+water.phase)*.13+Math.sin(x/g.w*15+.76)*.08;
  const crown=(x,side)=>{
    const u=x/g.w,center=arms[side<0?0:1]+twist;
    const swell=Math.exp(-(((u-center)/(side<0?.43:.38))**2));
    return deep*(.6+.65*swell+relief(x))*Math.min(1.32,Math.pow(g.h/844,.24));
  };
  const stones=kit.tile(c,'ROAD_06',155);
  const cobble=kit.tile(c,'ROAD_04',102);
  const lawn=kit.tile(c,'GROUND_02',171);
  const cell=(a,b)=>{const p=path([...a,...b.slice().reverse()]);p.closePath();return p;};
  const bands=[];
  for(const side of [-1,1]){
    const quay=x=>water.bank(x,side)+side*8;
    const row=x=>water.bank(x,side)+side*(46+20*relief(x));
    const quarter=x=>water.bank(x,side)+side*crown(x,side);
    const outer=x=>water.bank(x,side)+side*(crown(x,side)+40+20*Math.sin(x*.009+side));
    const levels=[quay,row,quarter,outer];
    const cols=Array.from({length:Math.ceil(g.w/8)+8},(_,i)=>i*8-32);
    const profiles=levels.map(f=>cols.map(x=>[x,f(x)]));
    const shade=(positions,color)=>{
      const p=path(positions);
      c.save();c.translate(2.4,5.6);line(c,p,'#51483860',10);c.restore();
      line(c,p,color,8);c.save();c.translate(0,-2);line(c,p,'#c4ac86',5.3);
      c.translate(0,-1.3);line(c,p,'#efdfb7a3',1.9);c.restore();
      for(let k=2;k<positions.length-1;k+=1+(k%3)){
        const [x,y]=positions[k],[u,v]=positions[k+1],low=[x-.15,y+4.8];
        if(!kit.clear(x-1,y-1,4,9,2))continue;
        line(c,path([[x+1,y-2],low]),'#6f5b478f',.69);
        line(c,path([[x+1,y-3.5],[u-.6,v-3.8]]),'#ffe3a9ad',.67);
      }
    };
    const schemes=side<0?['#cfb28d','#d3b994','#a28762']:['#cec3a6','#cab592','#987f62'];
    // Base continuous across the major route network, not oval pads.
    for(let j=2;j>=0;j--){
      const p=cell(profiles[j],profiles[j+1]);
      const color=ramp(c,0,water.bank(g.w*.5,side),g.w,g.h*.55,schemes[j],side<0?'#ddc7a1':'#d5bc93',schemes[j]);
      c.fillStyle=color;c.fill(p);
      c.save();c.clip(p);c.globalAlpha=j===1?.32:.51;c.fillStyle=j===2?lawn:j===1?stones:cobble;
      c.fillRect(0,0,g.w,g.h);c.restore();
      if(j===2||j===1)shade(profiles[j+1],j===2?'#826c4d':'#9f815c');
    }
    // Rent frontages and long raised passages remain continuous with
    // the bank, but divide into different city blocks, never painted discs.
    c.save();c.clip(cell(profiles[0],profiles[3]));
    for(let blockIndex=0;blockIndex<Math.ceil(g.w/105)+1;blockIndex++){
      const x=(blockIndex+.38+(r()-.5)*.36)*g.w/(Math.ceil(g.w/105)+1);
      const x2=x+42+r()*54,slant=(r()-.5)*30;
      const y=quarter(x)-side*(7+r()*19),v=quarter(x2)-side*(15+r()*25);
      const d=side*(25+r()*39);
      const pts=[[x,y],[x2,v],[x2+slant,v-d],[x+slant*.65,y-d],
        [x-10+slant*.41,y-d*.45]];
      const roof=masonry(c,pts,fair?'#dec69e':'#cdb58e','#9e8565',6+r()*5);
      c.save();c.globalAlpha=.34;c.fillStyle=stones;c.fill(roof);c.restore();
      const wp=path([pts[0],pts[1]]);
      line(c,wp,'#765c4489',1.0);
      for(let i=1;i<4;i++){
        const p=path([[x+12,y+side*i*2.3],[x+33,y+(v-y)*.31+side*i*2.3]]);
        line(c,p,i===1?'#ebd5aa':'#9e825f',1.4);
      }
    }
    c.restore();
    bands.push({side,quarter,outer});
  }
  scene.urbanAt=(x,y)=>{
    const side=y>kit.shore(x)?1:-1;
    return (bands.find(q=>q.side===side).outer(x)-y)*side>2;
  };
  const hall=scene.square;
  const special=scene.major.filter(q=>['A08','A01'].includes(q.key)&&q.w>40);
  // Markets and station plazas join the paved network; gardens are carved
  // into it, so foliage has intentional boundaries rather than random lawn.
  for(const park of special){
    const fx=park.x,fy=park.y;
    if(!scene.urbanAt(fx,fy))continue;
    const w=park.w,y=fy-2;
    const p=[[fx-w*.83,y-10],[fx-w*.71,y-w*.53],[fx-w*.27,y-w*.79],[fx+w*.55,y-w*.66],
      [fx+w*.73,y-w*.4],[fx+w*.56,y+9],[fx+w*.06,y+15],[fx-w*.43,y+12]];
    if(p.some(([x,v])=>Math.abs(v-kit.shore(x))<water.half(x)+5))continue;
    const patch=masonry(c,p,'#879061','#68634e',6.5);
    c.save();c.globalAlpha=.42;c.fillStyle=lawn;c.fill(patch);c.restore();
    const edge=path([p[0],p[1],p[2],p[3]]);
    line(c,edge,'#b8b881',2.1);
    for(let j=0;j<32;j++){
      const x=fx+(r()-.5)*w*1.23,y=fy+2+r()*6;
      if(Math.abs(x-fx)<w*.16)continue;
      ellipse(c,x,y,1.6+r()*2.1,.7+r()*1.1,j%3?'#81935b':'#a8a16b');
    }
  }
  if(hall){
    const {x,y,rx}=hall;
    const sizing=clamp(rx/47,.65,1.1);
    const fore=[[x-61*sizing,y-24*sizing],[x+59*sizing,y-37*sizing],
      [x+73*sizing,y-8*sizing],[x+59*sizing,y+24*sizing],[x-42*sizing,y+28*sizing],[x-66*sizing,y+2*sizing]];
    if(fore.every(([u,v])=>Math.abs(v-kit.shore(u))>water.half(u)+9)){
      const p=masonry(c,fore,'#d9c9a5','#92775b',8);
      c.save();c.globalAlpha=.51;c.fillStyle=stones;c.fill(p);c.restore();
    }
  }
}

// Paint geological masses in scale-space before landmarks and shrubs. The
// cliffs have real dark sides and a weathered foot; foreground conifers
// may occlude them but cannot turn an isolated mound into a billboard.
function massifs(c,g,kit,scene,water){
  const r=kit.rng(g.seed^0xa325b45d),trunks=kit.tile(c,'GROUND_02',142);
  const anchors=scene.major.filter(o=>o.key==='PEAK')
    .map(o=>[o.x,o.y,Math.min(g.w*.42,o.w*1.05),o.h*.80]);
  for(const side of [-1,1]){
    const x=g.w*(side<0?.68:.32)+(r()-.5)*g.w*.27;
    anchors.push([x,water.bank(x,side)+side*(159+65*r()),Math.min(g.w*.54,250),96+57*r()]);
  }
  for(let index=0;index<anchors.length;index++){
    const [ax,ay,span,height]=anchors[index];
    const where=ay>kit.shore(ax)?1:-1;
    const point=(x,y)=>{
      const u=ax+span*x,fit=water.bank(u,where)+where*10;
      return [u,where>0?Math.max(ay+height*y,fit):Math.min(ay+height*y,fit)];
    };
    const smooth=(c,p)=>{
      const m=(a,b)=>[.5*(a[0]+b[0]),.5*(a[1]+b[1])];
      c.moveTo(...m(p.at(-1),p[0]));
      p.forEach((e,i)=>c.quadraticCurveTo(...e,...m(e,p[(i+1)%p.length])));
      c.closePath();
    };
    const silhouette=[point(-1.13,.16),point(-.65,-.56),point(-.29,-.97),point(.06,-1.09),
      point(.41,-.73),point(.88,-.32),point(1.07,.17),point(.78,.40),point(.14,.60),point(-.45,.53)];
    const area=new Path2D();smooth(area,silhouette);
    c.save();c.clip(area);
    tint(c,ax+span*.34,ay-height*.04,span*1.05,height*.68,'#263f35a0');
    tint(c,ax-span*.22,ay-height*.55,span*.79,height*.48,'#e5c48d62');
    c.save();c.globalAlpha=.17;c.fillStyle=trunks;c.fill(area);c.restore();
    for(let row=0;row<6;row++){
      const ps=[],slopeHeight=.68-row*.15,amp=.075+(r()-.5)*.048;
      let x=-1.1;
      while(x<1.14){
        const y=-(Math.sin((x+.89)*1.79)*.8+.19)*slopeHeight+amp*Math.sin(x*14+row*.8)+r()*.027;
        ps.push(point(x,y+row*.052));
        x+=.056+r()*.032;
      }
      const out=path(ps);
      c.save();c.translate(.9,2.1);
      line(c,out,row%2?'#374f3e73':'#4f493768',3.2+row*.15);c.restore();
      line(c,out,row%2?'#c3ac7556':'#ceb18464',1.16);
      for(let i=4;i<ps.length-4;i+=1+Math.floor(r()*3)){
        const a=ps[i],b=ps[i+1],d=5+r()*7;
        if(r()>.5)continue;
        const toe=[b[0]+2,b[1]+d];
        block(c,[a,b,toe,[a[0]-.8,a[1]+d*.74]],row%2?'#896b4d44':'#bfa47959');
        line(c,path([a,[a[0]+1,a[1]+d*.54]]),'#594d3e54',.7);
      }
    }
    c.restore();
    // A handful of readable rock stacks make the far strata feel large.
    // Never put them over painted roads or station labels.
    const number=index===0?17:14;
    for(let i=0;i<number;i++){
      const t=(i/(number-1)-.5)*1.45;
      const [x,y]=point(t,-.3+Math.sin(t*4)*.18+r()*.33);
      const w=7+r()*14,h=12+r()*21;
      if(!kit.clear(x-w*.58,y-h,w*1.16,h+3,2)||Math.abs(y-kit.shore(x))<water.half(x)+16)continue;
      granite(c,x,y,w,h,r);
    }
  }
}

export function paint(c,g,kit){
  const water=valley(g,kit);
  water.crossings=crossingShapes(g,water);
  const scene=compose(g,kit,water);
  let planned=null;
  if(civicQuiet(g)){
    planned=g.scaleEdition===true?planCentral(g,kit,scene,water):null;
    if(planned?.blocks.length){
      scene.items=scene.items.filter(o=>o.kind==='site');
      scene.frontage=[];
      scene.entrances=scene.entrances.filter(e=>e.item.kind==='site');
    }
    kit.composition={structures:scene.items.filter(o=>o.kind==='house').length+(planned?.metrics.adjacentStreetUnits??0),
      attachedFrontages:scene.frontage.length+(planned?.metrics.rowBlocks??0),
      rowBuildings:scene.frontage.reduce((k,r)=>k+r.items.length,0)+(planned?.metrics.adjacentStreetUnits??0),
      civicSites:scene.major.length,
      looseDecor:scene.items.filter(o=>o.kind==='detail').length,
      ...(planned?{r11:planned.metrics}:{})};
  }
  c.lineJoin='round';c.lineCap='round';
  relief(c,g,kit,scene,water);
  if(!g.vignette){
    if(water.hill)massifs(c,g,kit,scene,water);
    else cityFabric(c,g,kit,scene,water);
  }
  if(planned?.blocks.length){paintCentralFabric(c,g,kit,water,planned);paintCentralGround(c,g,kit,water,planned);Object.assign(kit.composition.r11,planned.metrics);}
  if(planned?.blocks.length){c.save();c.filter='saturate(57%)';woodland(c,g,kit,scene,water);c.restore();}
  else woodland(c,g,kit,scene,water);
  if(water.hill)mountains(c,g,kit,scene,water);
  urbanFabric(c,g,kit,scene,water);
  floors(c,g,kit,scene,water);
  frontageFloor(c,kit,scene,water,g.seed);
  if(planned?.blocks.length)paintCentralParcels(c,g,kit,planned);
  creeks(c,g,kit,water);
  avenues(c,g,scene,kit,water);
  guardrails(c,water.crossings,water.hill);
  for(const q of water.crossings)if(q.gate)passage(c,kit,q);
  if(!g.vignette&&!civicQuiet(g))kit.paintBlocks?.(c);
  populate(c,scene,kit,g,water);
  mist(c,g,scene);
  return glints(g,kit,water,scene);
}

// A shelf of weathered stone. The facets share endpoints, with the low,
// darker face on the right and the sun-struck lip at the upper left.
function shelf(c,x0,x1,base,depth,r){
  let x=x0,top=base(x)-depth(x),foot=base(x);
  while(x<x1-1){
    const u=x+6+r()*14,v=base(u),y=v-depth(u)*(.8+r()*.34);
    const ridge=x+(u-x)*(.24+r()*.27),mid=(top+y)*.5-r()*3;
    const ankle=ridge+1+r()*3,bottom=(foot+v)*.5+2;
    const light=ramp(c,x,top,x,foot,'#fff2bd','#ddac77','#a46c57','#836555');
    block(c,[[x,top],[ridge,mid],[u,y],[u+3,v],[ankle,bottom],[x+2,foot]],light);
    block(c,[[ridge,mid+2],[u,y],[u+3,v],[ankle,bottom],[ridge+2,(mid+bottom)*.5]],r()>.5?'#7a5e56a6':'#665157a5');
    block(c,[[x,top],[ridge,mid],[u,y],[ridge+1,mid+3],[x+2,top+4]],'#fff1b9bc');
    block(c,[[x,top],[x+1,top+3],[x+2,foot],[x-1,foot-1]],'#75564ebc');
    line(c,path([[ridge+1,mid+3],[ridge-1,(mid+bottom)*.5],[ridge+2,bottom-2]]),'#ffdf9957',.95);
    if(r()>.2)line(c,path([[x+1,top+6],[x+6,top+7],[u,(top+y)*.5+8]]),'#774c3a73',.9);
    for(let i=0;i<7;i++)ellipse(c,x+r()*(u-x),top+r()*3,1.5+r()*2,.7+r()*1.4,choose(['#527039','#849f37','#c4c73c','#dfdf62'],r()));
    x=u;foot=v;top=y;
  }
}
function cascade(c,kit,x,y,h,r){
  c.save();c.translate(x,y);
  escarpment(c,kit,0,0,h,r);
  tint(c,-1,5,33,14,'#e9fffbc2');
  for(const sign of [-1,1])for(let j=0;j<3;j++){
    const u=sign*(10+r()*6),v=-h+5+j*h*.46;
    kit.art(c,'NATURE_12',u,v,13+r()*10,{flip:sign<0,shadow:true});
    kit.art(c,'NATURE_07',u+sign*3,v-3,11+r()*8);
  }
  ellipse(c,0,-h,11,3,'#5acbad');
  const p=new Path2D();p.moveTo(-7,-h);
  p.bezierCurveTo(-13,-h+2,-6,-15,-15,4);
  p.lineTo(15,3);p.bezierCurveTo(9,-18,11,-h+4,7,-h);p.closePath();
  c.fillStyle=ramp(c,-13,0,13,0,'#64c4cb','#ccfdfb','#68cee0','#eeffff','#6fbebd');c.fill(p);
  for(let i=0;i<32;i++){
    const a=(r()-.5)*14,s=new Path2D();
    s.moveTo(a,-h+r()*4);
    s.bezierCurveTo(a*1.25,-h+2,a*.94,-11,a*1.8,4-r()*22);
    line(c,s,choose(['#fffde0d2','#ecffffb8','#55aaae94'],r()),.3+r()*1.1);
  }
  ellipse(c,0,-h,8.6,1.3,'#fffff1');
  for(let j=0;j<56;j++)ellipse(c,(r()-.5)*31,r()*9-4,r()*3.6+.4,r()*2+.7,j%3?'#f7fffdd4':'#c2f9f9b5');
  for(let j=0;j<11;j++)ellipse(c,(r()-.5)*46,r()*7+5,r()*4,.7,'#e3ffebc0');
  c.restore();
}
function cliffs(c,g,kit,water,r){
  const {bank,falls,phase}=water;
  const base=x=>bank(x,-1)+.5;
  shelf(c,-40,g.w+35,base,x=>13+Math.sin(x*.048+phase)*4+Math.cos(x*.07)*2,r);
  for(const [x,y,h,k] of falls){
    c.save();c.translate(x,y);c.scale(k,k);granite(c,2,-h/k+4,20,21,r);kit.art(c,'NATURE_04',9,-h/k-7,21,{shadow:true});cascade(c,kit,0,0,h/k,r);c.restore();
  }
}

// Distances and normals are measured on the actual curved rail, not between
// station centres. Rail posts stay in place when the view rotates.
function crossingShapes(g,water){
  const bridges=[];
  for(const e of g.edges){
    if(!e.cross||e.kind==='secret')continue;
    const wet=([x,y],offset=0)=>y>water.bank(x,-1)-offset&&y<water.bank(x,1)+offset;
    const points=e.points.filter(p=>wet(p,9));
    if(points.length<2)continue;
    if(points[0][1]>points.at(-1)[1])points.reverse();
    let length=0;
    const sections=points.map(([x,y],i)=>{
      if(i)length+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
      const a=points[Math.max(i-1,0)],b=points[Math.min(i+1,points.length-1)];
      const theta=Math.atan2(a[0]-b[0],b[1]-a[1]);
      return {x,y,nx:Math.cos(theta),ny:Math.sin(theta),s:length};
    });
    const at=(t,d=0)=>{
      const i=clamp(sections.findIndex(p=>p.s>=t*length),1,sections.length-1);
      const a=sections[i-1],b=sections[i],f=clamp((length*t-a.s)/(b.s-a.s||1),0,1);
      return [range(a.x,b.x,f)+d*range(a.nx,b.nx,f),range(a.y,b.y,f)+d*range(a.ny,b.ny,f)];
    };
    let gate,gateScale=1,gateSide=1;
    if(e.kind==='tunnel'){
      const side=e.points.filter(([x,y])=>y-water.bank(x,1)>=36);
      const n=side.sort((a,b)=>a[1]-b[1])[0];
      if(n&&g.nodes.every(o=>Math.hypot(n[0]-o.x,n[1]-o.y)>34&&Math.hypot(n[0]-o.lx,n[1]-o.ly)>33))gate=n;
      if(!gate){
        // The broad old portal often did not fit the last approach before a
        // station. Choose a shallower stone mouth on either actual shore.
        const eligible=e.points.map(p=>{
          const [x,y]=p,bank=y>water.bank(x,1)?1:-1;
          return {p,bank,depth:(y-water.bank(x,bank))*bank};
        }).filter(p=>p.depth>19&&p.depth<56).sort((a,b)=>Math.abs(a.depth-29)-Math.abs(b.depth-29));
        for(const {p:[x,y],bank} of eligible){
          if(x<17||x>g.w-17||y<23||y>g.h-13)continue;
          if(g.nodes.some(o=>Math.hypot(x-o.x,y-o.y)<19||
            Math.abs(x-o.lx)<o.name.length*6+10&&Math.abs(y-o.ly)<17))continue;
          if(g.edges.some(other=>other!==e&&other.kind!=='secret'&&
             other.points.some(([u,v])=>Math.abs(u-x)<14&&v>y-16&&v<y+4)))continue;
          gate=[x,y];gateScale=.59;gateSide=bank;break;
        }
      }
    }
    bridges.push({points,length,at,gate,gateScale,gateSide,route:e.points,kind:e.kind});
  }
  return bridges;
}
function guardrails(c,bridges,hill){
  for(const {at,length,kind,points} of bridges){
    c.save();c.lineCap="butt";const deck=path(points);
    c.save();c.translate(4,6);line(c,deck,"#0f364e85",13);c.restore();
    line(c,deck,"#755744",13);line(c,deck,"#dfac76",11.6);
    c.restore();
    for(const direction of [-1,1]){
      const t=direction<0?0:1,inside=direction<0?.045:.955;
      const [a,b]=at(t),[u,v]=at(inside);
      const ds=Math.hypot(u-a,v-b)||1,dx=(a-u)/ds,dy=(b-v)/ds;
      const ends=at(t,6),near=at(t,-6),l=[a+dx*6-dy*4,b+dy*6+dx*4],m=[a+dx*6+dy*4,b+dy*6-dx*4];
      block(c,[ends,near,l,m],"#caa06f");line(c,path([ends,near]),"#915f3e",1.2);
    }
    for(let i=0;i<length/3;i++)line(c,path([at(i*3/length,-5.5),at(i*3/length,5.5)]),"#9e684b7a",.7);
    const vermilion=hill&&kind!=='tunnel',iron=!hill&&kind==='express';
    const color=vermilion?'#bd3921':iron?'#b7552f':'#486775',edge=vermilion?'#823820':iron?'#803421':'#2b3944';
    const count=Math.max(4,Math.round(length/8));
    c.save();c.lineCap='round';
    for(const side of [-1,1]){
      const left=[],right=[],cap=[],posts=[];
      for(let i=0;i<=count;i++){
        const t=i/count,high=iron?15*Math.sin(Math.PI*t):vermilion?5*Math.sin(Math.PI*t):2.5;
        const [x,y]=at(t,side*6);
        const u=x+side*(high*.27+.3),v=y-4-high;
        left.push([x,y]);right.push([x+side*1.7,y+2.6]);cap.push([u,v]);posts.push([x,y,u,v]);
      }
      block(c,[...left,...right.reverse()],'#765038');
      line(c,path(left),edge,2.3);line(c,path(left),color,1.4);
      for(let i=0;i<posts.length;i++){
        const [x,y,u,v]=posts[i],end=i===0||i===posts.length-1;
        line(c,path([[x,y+1],[u,v-(end?2:.7)]]),edge,end?3.1:1.7);
        line(c,path([[x-.48,y],[u-.48,v-(end?2:.7)]]),end?'#d1a675':color,end?1.7:1.1);
        if(end){
          ellipse(c,u,v-2,2.4,1.05,edge);ellipse(c,u,v-2.8,2,1.1,'#ffe1a5');
          ellipse(c,u,v-4,1.2,1.65,'#f7bd59');
        }
      }
      line(c,path(cap),edge,2.4);line(c,path(cap),color,1.5);
      line(c,path(cap.map(([x,y])=>[x-.3,y-.7])),'#fff1b2c7',.63);
    }
    c.restore();
  }
}
function tunnel(c,kit,x,y){
  c.save();c.translate(x,y);
  tint(c,4,1,35,7,'#38212596');
  escarpment(c,kit,0,0,26,random(8219));
  for(const d of [-1,1]){
    kit.art(c,'NATURE_12',d*20,-2,21,{flip:d<0,shadow:true});
    kit.art(c,'NATURE_07',d*22,-10,16);
    kit.art(c,'NATURE_12',d*14,-10,15);
  }
  const p=new Path2D();
  p.moveTo(-17,1);p.lineTo(-17,-11);p.arc(0,-11,17,Math.PI,circle);p.lineTo(17,1);
  c.fillStyle=ramp(c,-17,-10,19,0,'#e8b472','#fce8c1','#c29364','#9a5943');c.fill(p);
  line(c,p,'#775139',1.4);
  for(let j=0;j<11;j++){
    const a=Math.PI+j*Math.PI/10,dx=Math.cos(a),dy=Math.sin(a);
    line(c,path([[dx*11,-11+dy*11],[dx*17,-11+dy*17]]),'#93623f',.8);
  }
  for(const sign of [-1,1])for(let i=0;i<3;i++)line(c,path([[11*sign,-11+i*4],[17*sign,-11+i*4]]),'#855238',.7);
  const arch=new Path2D();
  arch.moveTo(-11,1);arch.lineTo(-11,-10);arch.arc(0,-10,11,Math.PI,circle);arch.lineTo(11,1);
  c.fillStyle=ramp(c,0,-18,0,0,'#27232a','#4b3c39','#96684b');c.fill(arch);
  line(c,arch,'#70462d',1.2);
  block(c,[[-10,1],[-5,-10],[5,-10],[10,1]],ramp(c,0,-10,0,2,'#493531','#d59853','#f5c478'));
  for(const d of [-1,1]){
    tint(c,d*8.5,-9,4,5,'#faba3aba');
    ellipse(c,d*8.5,-9,.78,1.55,'#fff69e');
    kit.art(c,'NATURE_07',d*18,3,13);
  }
  c.restore();
}

// A sparse sample inside each protected shape turns large candidate checks
// into constant-time rejections. Candidates that pass still receive the
// shared exact route/label test, including the locked shortcuts.
function routeMask(g){
  const cols=Math.ceil(g.w/4)+3,rows=Math.ceil(g.h/4)+3;
  const mask=new Int32Array(cols*rows);
  function inset(x,y,a,b){
    const l=Math.max(1,Math.ceil((x-a)/4)+1),r=Math.min(cols-1,Math.floor((x+a)/4)+1);
    for(let j=Math.max(1,Math.ceil((y-b)/4)+1);j<=Math.min(rows-1,Math.floor((y+b)/4)+1);j++)
      for(let i=l;i<=r;i++)mask[j*cols+i]=1;
  }
  for(const edge of g.edges){
    const half=edge.kind==='secret'?2.7:3.35;
    for(const [x,y] of edge.points)inset(x,y,half,half);
  }
  for(const n of g.nodes){
    inset(n.x,n.y,8,8);inset(n.lx,n.ly,n.name.length*7.2,9);
  }
  for(let j=cols;j<mask.length;j+=cols){
    let sum=0;
    for(let i=j+1;i<j+cols;i++){sum+=mask[i];mask[i]=sum+mask[i-cols]}
  }
  return (left,top,right,bottom)=>{
    const l=Math.max(0,Math.ceil(left/4)),r=Math.min(cols-1,1+Math.floor(right/4));
    const t=Math.max(0,Math.ceil(top/4))*cols,b=Math.min(rows-1,1+Math.floor(bottom/4))*cols;
    return mask[b+r]-mask[b+l]-mask[t+r]+mask[t+l]!==0;
  };
}

// A small three-storey hillside shrine, built over a rocky planted terrace.
// Its geometry fits the same reserved rectangle as a transparent sprite.
function shrine(c,kit,o){
  const s=o.w/100,r=kit.rng(324056);
  c.save();c.scale(s,s);
  tint(c,0,-7,55,12,'#603d27ae');
  shelf(c,-35,29,x=>-7+Math.sin(x*.11)*1.5,x=>12-4*Math.cos(x*.16),r);
  kit.art(c,'NATURE_04',22,-14,37);
  kit.art(c,'NATURE_06',-29,-12,39);
  kit.art(c,'MOUNTAIN_01',-17,-13,35);
  kit.art(c,'MOUNTAIN_01',15,-13,37);
  kit.art(c,'MOUNTAIN_02',-4,0,17);
  for(let i=0;i<3;i++){
    const b=-17-i*13,v=22-3*i;
    c.fillStyle='#793c26';c.fillRect(-v,b-1,v*2,3);
    c.fillStyle='#f7d59c';c.fillRect(-v,b-2,v*2,1.7);
    c.fillStyle='#a4492d';c.fillRect(-v+3,b-13,v*2-6,11);
    c.fillStyle='#ed9963';c.fillRect(-v+3,b-7,v*1.25,5);
    for(let j=-2;j<=2;j++){
      const x=j*(v-4)*.5;
      c.fillStyle='#6b3020';c.fillRect(x-1.2,b-12,2.5,10);
      c.fillStyle='#f6562d';c.fillRect(x-1.15,b-12,1.1,10);
      c.fillStyle='#ffde79';c.fillRect(x-1.2,b-4,2.5,.6);
      if(j<2){
        c.fillStyle='#53332b';c.fillRect(x+1.2,b-11,(v-4)*.5-2.5,8.8);
        c.fillStyle='#ffcf75';c.fillRect(x+2,b-6,(v-4)*.5-4,2.6);
      }
    }
    c.fillStyle='#21665a';c.fillRect(-v,b-12,2*v,4);
    c.fillStyle='#f8be54';c.fillRect(-v,b-10,2*v,.9);
    const m=v+5,t=b-10;
    const roof=new Path2D();
    roof.moveTo(-m,t-5);roof.quadraticCurveTo(-m+6,t,0,t-(i===2?18:9));
    roof.quadraticCurveTo(m-6,t,m,t-5);
    roof.quadraticCurveTo(0,t+4,-m,t-5);
    c.fillStyle=ramp(c,-m,t-3,m,t-5,'#615253','#8c8790','#4e4b5a','#343545');c.fill(roof);
    line(c,roof,'#382e37',.8);
    for(let j=-7;j<=7;j++){
      const k=j/7,dx=k*m;
      line(c,path([[dx*.65,t-(1-Math.abs(k))*(i===2?16:7)-3],[dx,t-1-4*k*k]]),'#d1ae908a',.7);
      ellipse(c,dx,t-.5-4*k*k,1,.73,'#f6c577');
    }
    for(const d of [-1,1])ellipse(c,m*d,t-5,.9,1.7,'#ffe198');
  }
  line(c,path([[0,-69],[0,-80]]),'#744426',1.6);
  for(let i=0;i<4;i++)ellipse(c,0,-71-i*2.3,3-i*.57,1.2,'#ffc664');
  kit.art(c,'NATURE_07',-27,-5,18);kit.art(c,'NATURE_12',28,-5,23);
  kit.art(c,'NATURE_08',23,-2,29);kit.art(c,'NATURE_08',-21,-1,28);
  c.restore();
}

// Cracked granite faces support the high waterfall and the lower tunnel.
// Pine needles and autumn ginkgo leaves sit in small pockets of ledge.
function granite(c,x,y,rx,h,r){
  c.save();c.translate(x,y);
  const a=(r()-.6)*rx*.64;
  const crag=path([[-rx,0],[-rx*.85,-h*.26],[-rx*.78,-h*.56],[-rx*.55,-h*.63],[-rx*.42,-h*.92],[a-2,-h*.97],[a+1,-h],[rx*.48,-h*.91],[rx*.64,-h*.75],[rx*.66,-h*.44],[rx*.9,-h*.3],[rx,0],[rx*.51,2],[0,2]]);
  crag.closePath();
  c.fillStyle=ramp(c,-rx,-h*.65,rx,-h*.4,'#af7450','#ebbc8d','#fff5d3','#d49b78','#7a6764','#695752');
  c.fill(crag);line(c,crag,'#936756ab',.7);
  c.clip(crag);
  block(c,[[a,-h],[a+2,-h*.54],[rx*.35,-h*.33],[rx*.31,3],[rx+2,3],[rx,-h]],'#715d6299');
  block(c,[[a-1,-h],[a-1,-h*.8],[-rx*.44,-h*.54],[-rx*.76,-h*.22],[-rx*.52,-h*.66]],'#fff3c0e0');
  block(c,[[a-1,-h*.67],[-rx*.26,-h*.42],[-rx*.51,-h*.05],[-rx*.18,-h*.33]],'#c689629c');
  const dark=ramp(c,0,-h*.64,0,3,'#b5724700','#8258436e','#554c42ce');
  c.fillStyle=dark;c.fillRect(-rx,-h,rx*2,h+4);
  for(let n=0;n<10;n++){
    const u=rx*(n*.2-1),v=h*(.11+r()*.4);
    const face=path([[u,-h],[u-2,-h+v*.55],[u,-h+v*.66],[u+1,-h*.48],[u-3,-h*.3],[u-5,2]]);
    line(c,face,n%2?'#6750554b':'#f7e3afa3',rx*(.048+r()*.17));
    line(c,face,n%2?'#45343d49':'#ffd6a288',.52);
  }
  for(let i=0;i<48;i++){
    const u=(r()*2-1)*rx,v=-h*r();
    line(c,path([[u,v],[u+(r()-.5)*1.8,v-h*(.03+r()*.09)]]),r()>.5?'#ffe3a77e':'#7149367b',r()*.87+.31);
  }
  for(let i=0;i<5;i++){
    const u=r()*rx*1.5-rx*.75,v=r()*h*.6;
    line(c,path([[u,-v],[u+2,-v-.5],[u+3,-v+1],[u+6,-v]]),'#6d574296',.73);
  }
  c.restore();
}
function escarpment(c,kit,x,y,h,r){
  for(const d of [-1,1]){
    granite(c,x+d*12,y-1,13,h+6,r);
    granite(c,x+d*18,y-2,10,h*.78,r);
    granite(c,x+d*8,y-1,8,h*.68,r);
    kit.art(c,'NATURE_07',x+d*11,y-h-1,16);
    kit.art(c,'NATURE_07',x+d*17,y-h*.37,14);
  }
}
function golden(c,x,y,w,r){
  c.save();c.translate(x,y);c.scale(w/32,w/32);
  for(let i=-1;i<=1;i++){
    const p=path([[0,0],[.8,-7],[i*2,-10],[i*8,-15],[i*9,-19]]);
    line(c,p,'#754126',i?1.5:2.3);
  }
  for(const [u,v,size] of [[-7,-16,6],[7,-15,6],[1,-18,6],[-10,-20,5],[10,-20,5],[5,-23,6],[-5,-23,6],[0,-26,5]]){
    ellipse(c,u,v,size,size*.82,ramp(c,u-1,v-size,u+2,v+size,'#ffe440','#ffb81d','#c66b16','#9e5b1e'));
    for(let i=0;i<19;i++){
      const a=r()*circle,d=r()*size,dx=d*Math.cos(a),dy=d*Math.sin(a)*.79;
      ellipse(c,u+dx,v+dy,.45+r()*1.12,.35+r()*.8,dy<0?r()>.5?'#ffef66':'#ffd51e':r()>.5?'#f49a1e':'#ffb411',dx*.16);
    }
  }
  c.restore();
}

// The boat and wake are fitted to a clear stretch between real crossings.
function launch(c,x,y,turn,size){
  c.save();c.translate(x,y);c.rotate(turn);c.scale(size/36,size/36);
  tint(c,1,3,24,7,'#0044519e');
  for(const d of [-1,1]){
    const wake=new Path2D();wake.moveTo(17,1);wake.quadraticCurveTo(9,6*d,-17,7*d);wake.lineTo(-35,10*d);
    line(c,wake,'#9efaf2aa',1.7);line(c,wake,'#f5fffe',.72);
  }
  for(let j=0;j<14;j++)ellipse(c,-16-j*1.5,2.6*Math.sin(j),2-j*.08,.64,'#d9ffffbd');
  const hull=new Path2D('M-16 -3 Q-1 -7 18 -2 Q13 4 6 6 L-13 6 L-17 2 Z');
  c.fillStyle=ramp(c,0,-3,1,6,'#ffa66a','#e96c2b','#ae361e');c.fill(hull);line(c,hull,'#ffdda8',1);
  line(c,path([[-15,2],[5,2],[17,-2]]),'#fff6cf',1.25);
  c.fillStyle='#fff9dd';c.fillRect(-11,-6,20,7);
  for(let j=-10;j<8;j+=4){
    c.fillStyle='#3a595f';c.fillRect(j,-5,3,4);
    c.fillStyle='#83c6cf';c.fillRect(j,-5,2.5,1);
  }
  block(c,[[-13,-6],[-11,-9],[7,-9],[10,-6]],'#d9471b');
  line(c,path([[-12,-8],[7,-8]]),'#ffb85a',1.3);
  c.fillStyle='#fbf0db';c.fillRect(-6,-11,3,2);c.fillRect(0,-10,3,2);
  c.restore();
}
function riverLife(c,g,kit,water,r){
  const {bank}=water;
  const quay=g.vignette||g.variant==='promenade',garden=g.variant==='garden';
  for(const d of [-1,1]){
    const rim=[];
    for(let x=-16;x<g.w+22;x+=2)rim.push([x,bank(x,d)+d*(quay?6:3.5)]);
    const edge=path(rim);
    if(quay){
      line(c,edge,'#8f765d',13);line(c,edge,'#fcf2cb',11.5);line(c,edge,'#e9ba7e',8.4);
      for(let j=0;j<rim.length-2;j+=2){
        const [x,y]=rim[j],dx=(rim[j+2][1]-y)*.86;
        line(c,path([[x+dx*.5,y-3.9],[x-dx*.5,y+3.9]]),'#ffdd9d',1);
      }
      for(let j=0;j<rim.length-22;j+=22){
        const [u,v]=rim[j+10];
        if(!kit.clear(u-21,v-6,42,10))continue;
        const rail=rim.slice(j,j+21).map(([x,y])=>[x,y-5]);
        for(let n=0;n<21;n+=5)line(c,path([rail[n],rim[j+n]]),'#426668',1.1);
        line(c,path(rail),'#324d50',1.25);
        line(c,path(rail.map(([x,y])=>[x,y+2.6])),'#657d70',.73);
      }
    }else if(!garden){
      line(c,edge,'#a3866f',7.4);line(c,edge,'#ffebc3',6.4);line(c,edge,'#f1c998',3.7);
    }
    for(let x=12;x<g.w;x+=19+r()*28){
      const y=bank(x,d);
      if(garden&&kit.clear(x-10,y-5,21,10)){
        kit.art(c,'WATER_03',x,y-d*3+1,16,{anchorY:.48});
        kit.art(c,'NATURE_10',x,y+d*6,21);
      }
    }
  }
  const target=.5*g.w;
  for(let j=0;j<g.w/6;j++){
    const x=target+Math.ceil(j*.5)*6*(j%2?-1:1),y=kit.shore(x);
    if(x<36||x>g.w-36||!kit.clear(x-31,y-14,56,29))continue;
    const angle=Math.atan((kit.shore(x+12)-kit.shore(x-12))/24);
    water.boat={x,y};
    if(quay||!garden)launch(c,x,y,angle,quay?41:28);
    else kit.art(c,'WATER_05',x,y,26,{rotate:angle,anchorY:.5,shadow:true});
    break;
  }
}

function lesserPeak(c,kit,width,r){
  c.save();c.scale(width/100,width/100);
  kit.art(c,'PEAK',12,-11,71,{flip:true});
  granite(c,-14,-9,20,45,r);
  granite(c,-29,-7,15,33,r);
  kit.art(c,'NATURE_04',-18,-25,34);
  granite(c,-29,-5,19,17,r);
  granite(c,-1,-6,15,22,r);
  kit.art(c,'NATURE_08',-23,-1,43);
  kit.art(c,'NATURE_04',24,-7,29);
  kit.art(c,'NATURE_07',8,0,30);
  c.restore();
}

function mist(c,g,scene){
  if(g.variant!=='crest')return;
  const r=random(g.seed^0x27bef5);
  for(const o of scene.major.filter(q=>q.key==='PEAK')){
    for(let i=0;i<8;i++)tint(c,o.x+o.w*(r()-.5),o.y+o.w*(r()*.14-.07),o.w*(.4+r()*.6),o.w*(.07+r()*.07),'#f1fff337');
  }
}

// Only these moving highlights need to be replayed above the cached scene.
// Their paths are clipped in advance so a glint never marks a route or stop.
function glints(g,kit,water,scene){
  const light=[],leaves=[],r=kit.rng(g.seed^0x4f90ac7),boat=water.boat;
  for(let x=8;x<g.w;x+=4+r()*6){
    const y=range(water.bank(x,-1)+6,water.bank(x,1)-5,r());
    if(boat&&Math.abs(x-boat.x)<24&&Math.abs(y-boat.y)<11)continue;
    if(kit.clear(x-6,y-2,12,4,5))light.push([x,y,r()*circle,r()*2+1]);
  }
  for(const o of scene.items){
    if(!['GINKGO','NATURE_06','NATURE_05'].includes(o.key)||r()>.34)continue;
    const x=o.x+o.w*.37,y=o.y-o.h*.6;
    if(kit.clear(x-4,y,11,20,0))leaves.push([x,y,r()*5,o.key==='NATURE_05'?'#ffe8f2':'#ffc440']);
    if(leaves.length>14)break;
  }
  const falls=water.falls;
  return (c,t)=>{
    for(const [x,y,phase,size] of light){
      const a=Math.cos(phase+t*2.6);
      if(a<=0)continue;
      ellipse(c,x+Math.sin(t*1.45+phase)*1.7,y,a*size,.49*a,'#fffedbf2');
      if(size>2.66&&a>.7)ellipse(c,x+Math.sin(t*1.45+phase)*1.7,y,.52,6*(a-.7),'#fffffae1');
    }
    for(const [x,y,h,k] of falls){
      for(let j=0;j<10;j++){
        const f=(t*1.35+j*.16)%1,dx=Math.sin(j*2.21)*(6+1.85*f)*k;
        ellipse(c,x+dx,y-h+f*(h-6)+3,.61*k,3.1*k,'#ffffffcd',-dx*.009);
        ellipse(c,x+dx*1.9,y-1-3.6*k*Math.sin(f*Math.PI),.89*k,.92*k,'#ffffffdb');
      }
    }
    for(const [x,y,phase,color] of leaves){
      const f=((t+phase)%5)/5;
      if(f<.14||f>.93)continue;
      ellipse(c,x+Math.sin(f*10+phase)*3+f*3,y+19*f,1.4*Math.sin(f*Math.PI),.65,color,1.65*Math.sin(f*9));
    }
  };
}

// Coherent shadows cover each woodland, with leaf edges catching low sun.
function woodland(c,g,kit,scene,water){
  const r=kit.rng(g.seed^0x18c437b),hill=water.hill;
  for(const {x,y,radius} of scene.woods){
    const m=radius*(hill?1.22:1);
    if(Math.abs(y-kit.shore(x))<water.half(x)+9)continue;
    const blade=new Path2D(),leaves=[];
    for(let i=0;i<38;i++){
      const a=i*circle/38,rad=m*(.81+.15*Math.sin(a*4)+.17*r());
      const u=x+Math.cos(a)*rad,v=y+Math.sin(a)*rad*.66;
      blade.lineTo(u,v);
      if(i%2)leaves.push([u,v]);
    }
    blade.closePath();
    c.save();c.translate(m*.18,m*.14);c.fillStyle=scene.urbanAt?.(x,y)?'#293d3545':'#15403a57';c.fill(blade);c.restore();
    c.fillStyle=hill?'#1a523aa2':g.vignette?'#488e3fa8':scene.urbanAt?.(x,y)?'#48615035':'#5374499e';c.fill(blade);
    for(let i=0;i<(civicQuiet(g)?16:44);i++){
      const a=r()*circle,rad=m*.9*Math.sqrt(r());
      leaves.push([x+Math.cos(a)*rad,y+Math.sin(a)*rad*.66]);
    }
    leaves.sort((a,b)=>a[1]-b[1]);
    for(const [u,v] of leaves){
      const w=(3+r()*8)*(hill?1.27:.97),sun=Math.sin(u*.11+v*.075)+r();
      if(Math.abs(v-kit.shore(u))<water.half(u)+4)continue;
      const id=hill?(sun>.75?'NATURE_02':'NATURE_04'):(sun>.72?'NATURE_02':'NATURE_07');
      const b=kit.info[id].bounds;
      const width=w*(hill?2.4:2.7),height=kit.height(id,width)*.65;
      c.save();
      c.globalAlpha=.84;
      if(id==='NATURE_07')kit.art(c,id,u,v+2,width);
      else{
        const [bx,by,bw,bh]=b;
        c.drawImage(kit.image(id),bx,by,bw,bh*.69,u-width*.5,v-height*.77,width,height);
      }
      c.restore();
    }
  }
}
function passage(c,kit,q){
  const [x,y]=q.gate,r=kit.rng(9315);
  if(q.gateScale<1){
    // Constrained portal fits tight boards without covering an adjacent
    // station. The apron follows sampled route points, not a fake dashed path.
    const near=q.route.filter(([u,v])=>Math.hypot(u-x,v-y)<=13&&
      (v-y)*q.gateSide>-.5).sort((a,b)=>Math.hypot(a[0]-x,a[1]-y)-Math.hypot(b[0]-x,b[1]-y));
    if(near.length>1){
      line(c,path([[x,y],...near]),'#7a6346',9.5);
      line(c,path([[x,y],...near]),'#cead83',7.2);
    }
    c.save();c.translate(x,y);c.scale(q.gateScale,q.gateScale);tunnel(c,kit,0,0);c.restore();
    return;
  }
  const shadow=new Path2D();shadow.moveTo(x-39,y-29);shadow.lineTo(x+39,y-20);shadow.lineTo(x+68,y+17);shadow.lineTo(x+15,y+9);shadow.closePath();
  c.fillStyle='#153c375d';c.fill(shadow);
  for(let d=-50;d<=48;d+=10+r()*6){
    const u=x+d,v=y-2+r()*6,h=24+28*Math.sin((d+54)*.029)+10*r();
    granite(c,u,v,17+r()*10,h,r);
    if(Math.abs(d)>19)kit.art(c,d<0?'NATURE_04':'NATURE_02',u-4,v-h+10,17+r()*12,{shadow:true});
    if(Math.abs(d)>23)kit.art(c,'NATURE_07',u,v+3,26,{shadow:true});
  }
  tunnel(c,kit,x,y);
  const approach=q.route.filter(([u,v])=>v>y&&v<y+14);
  if(approach.length){
    if(approach[0][1]>approach.at(-1)[1])approach.reverse();
    const p=path([[x,y-.4],...approach]);
    c.lineCap='butt';line(c,p,'#a1714b',10);line(c,p,'#e3ba8a',8);
  }
}

// The mountain beneath a peak extends across smaller ledges all the way to
// the road. A separate, lower scarp is cut by the channel and its bridges.
function mountains(c,g,kit,scene,water){
  const r=kit.rng(g.seed^0x28deaa),{bank}=water;
  for(const o of scene.major.filter(q=>q.key==='PEAK')){
    const {x,y,w,h}=o;
    tint(c,x+.26*w,y-h*.08,w*1.42,h*.62,'#112822df');
    for(let row=0;row<3;row++){
      for(let u=-1.22;u<=1.24;u+=.115+r()*.13){
        const a=x+w*u,b=y-h*(.3-row*.118+u*.14)+r()*13;
        if(b>bank(a,-1)-3&&b<bank(a,1)+8)continue;
        const height=h*(.97-.2*row-Math.abs(u)*.45)*(.82+r()*.32);
        if(height<6)continue;
        granite(c,a,b,w*(.127+r()*.098),height,r);
        if(r()>.78)kit.art(c,'NATURE_04',a-3,b-height*.82,16+r()*12,{shadow:true});
        if(r()>.4)kit.art(c,'NATURE_07',a+5,b+1,19+r()*13);
      }
    }
  }
  const gates=water.crossings.filter(q=>q.gate).map(q=>q.gate[0]);
  for(let x=-22;x<g.w+36;x+=10+r()*14){
    const y=bank(x,1),dist=Math.min(...gates.map(a=>Math.abs(a-x)));
    const h=12+Math.max(0,1-dist/165)*24+12*Math.sin(x*.021+water.phase);
    const cliff=Math.max(13,h+10*Math.sin(x*.012)**2);
    const v=y+cliff+7;
    if(dist>32&&kit.clear(x-2,v-cliff,4,cliff*.6,0)){
      granite(c,x,v,12+r()*13,cliff,r);
      if(r()>.38)kit.art(c,'NATURE_04',x+3,v-cliff*.68,12+r()*9,{shadow:true});
      kit.art(c,'NATURE_07',x-4,v+1,19+r()*9);
    }
  }
}
