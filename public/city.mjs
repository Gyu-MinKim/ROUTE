// INFINITY only. The active board, route graph and actions belong to infinity.js.
// The worker supplies immutable world geometry. A missed city frame never blocks SVG interaction.
const source = new URL('./assets/city/', import.meta.url);
const choice = typeof window === 'undefined' ? 'off' : new URLSearchParams(location.search).get('city');
const codes = s => s.split(' ');
const profiles = {
  central: {
    ground:'GROUND_01', open:'GROUND_02', hard:'ROAD_06', road:'ROAD_03', wash:'#fff6df',
    home:codes('HOUSE_01 HOUSE_02 HOUSE_04 HOUSE_05 HOUSE_07 HOUSE_10 BUILDING_01 BUILDING_02 HOUSE_06'),
    shop:codes('SHOP_01 SHOP_02 SHOP_03 SHOP_04 SHOP_06 SHOP_08 BUILDING_03 BUILDING_04'),
    nature:codes('NATURE_01 NATURE_02 NATURE_05 NATURE_07 NATURE_04 NATURE_02'),
    fittings:codes('PROP_01 PROP_03 PROP_08 PROP_09 NATURE_10 CENTRAL_02 CENTRAL_03 PROP_13'),
    landmarks:codes('BUILDING_04 BUILDING_02 BUILDING_05 SHOP_08 C04 C05 C06 C10 C11 B02')
  },
  waterfront: {
    ground:'GROUND_06', open:'GROUND_01', hard:'ROAD_06', road:'ROAD_03', wash:'#fff7e1',
    water:'GROUND_08', bank:'BORDER_11',
    home:codes('HOUSE_02 HOUSE_03 HOUSE_06 HOUSE_08 HOUSE_09 HOUSE_04'),
    shop:codes('SHOP_01 SHOP_04 SHOP_05 SHOP_07 SHOP_08 HOUSE_06'),
    nature:codes('NATURE_01 NATURE_07 NATURE_05 NATURE_12 NATURE_04 NATURE_03'),
    fittings:codes('PROP_01 PROP_03 NATURE_08 PROP_14 PROP_09 HOUSE_03'),
    landmarks:codes('B00 B01 B04 A06 A04 A05 HOUSE_07 SHOP_05 C05')
  },
  mountain: {
    ground:'GROUND_02', open:'GROUND_03', hard:'GROUND_04', road:'GROUND_05', wash:'#eef5d6',
    home:codes('HOUSE_03 HOUSE_04 HOUSE_07 HOUSE_08 NATURE_04 NATURE_04 NATURE_02'),
    shop:codes('HOUSE_08 SHOP_05 SHOP_07 NATURE_03 NATURE_06 NATURE_04'),
    nature:codes('NATURE_03 NATURE_04 NATURE_04 NATURE_06 NATURE_07 NATURE_12 NATURE_01'),
    fittings:codes('PROP_01 PROP_14 NATURE_08 NATURE_11 NATURE_12 NATURE_04'),
    landmarks:codes('MOUNTAIN_01 B00 B01 A08 HOUSE_08 HOUSE_07 NATURE_04')
  },
  industrial: {
    ground:'GROUND_05', open:'ROAD_03', hard:'ROAD_04', road:'ROAD_02', wash:'#f1e7da',
    home:codes('INDUSTRIAL_01 INDUSTRIAL_02 INDUSTRIAL_03 B04 C09 HOUSE_09'),
    shop:codes('C09 INDUSTRIAL_01 INDUSTRIAL_03 BUILDING_05 A09 INDUSTRIAL_01'),
    nature:codes('NATURE_01 NATURE_07 NATURE_12 NATURE_09 PROP_08 INDUSTRIAL_01'),
    fittings:codes('PROP_02 PROP_12 PROP_15 INDUSTRIAL_01 INDUSTRIAL_03 PROP_04'),
    landmarks:codes('B04 C09 INDUSTRIAL_01 INDUSTRIAL_02 INDUSTRIAL_03 C01 A09 C11')
  },
  canal: {
    ground:'GROUND_04', open:'GROUND_01', hard:'ROAD_05', road:'ROAD_03', wash:'#f5f4df',
    water:'GROUND_07', bank:'BORDER_10',
    home:codes('HOUSE_01 HOUSE_03 HOUSE_05 HOUSE_08 B04 INDUSTRIAL_01 HOUSE_07'),
    shop:codes('SHOP_01 SHOP_03 SHOP_06 SHOP_07 C09 HOUSE_05'),
    nature:codes('NATURE_01 NATURE_07 NATURE_04 NATURE_05 PROP_08 NATURE_02'),
    fittings:codes('PROP_01 PROP_09 PROP_12 PROP_15 NATURE_10'),
    landmarks:codes('B00 B04 C04 C09 A09 SHOP_08 B02 A05')
  },
  underground: {
    ground:'ROAD_01', open:'ROAD_03', hard:'ROAD_04', road:'ROAD_02', wash:'#d1dbe5',
    home:codes('UNDERGROUND_04 INDUSTRIAL_03 C05 C07 PROP_01'),
    shop:codes('C01 C05 SHOP_02 UNDERGROUND_04 C07'),
    nature:codes('UNDERGROUND_02 UNDERGROUND_04 PROP_08 PROP_04 PROP_01'),
    fittings:codes('PROP_01 PROP_04 PROP_09 UNDERGROUND_04 UNDERGROUND_02'),
    landmarks:codes('C10 C11 C05 UNDERGROUND_04 C04 C01 C09')
  }
};
// Keep the association stable when the server changes node order. Wet-only assets
// are reserved for a matching shoreline or a verified part of a real channel.
const landmarks = {
  central:{서문:'A00',북광장:'A01',시청:'A02',동문:'A03',주거지:'A04',중앙역:'A05',시장:'A06',상업지:'A07',공원:'A08',창고:'A09',강변:'B00',항구:'B04',시계탑:'B02',체육관:'C11',미술관:'C05',박물관:'BUILDING_06',도서관:'SHOP_06',버스역:'C07',구청:'BUILDING_05',대학로:'C06',학원가:'BUILDING_02',성당:'B02',공회당:'C04',대극장:'C10'},
  waterfront:{어시장:'A06',선착장:'C05',해녀촌:'HOUSE_08',갈대숲:'NATURE_04',섬마을:'A04',등대곶:'B02',포구:'B00',항구:'B04',조선소:'C09',부표섬:'B01',유람선:'A05',방파제:'WATERFRONT_02',도선장:'C04',북부두:'HOUSE_07',남부두:'C05',해안길:'WATERFRONT_02',염전:'A09',수족관:'A05',고래곶:'B01',백사장:'HOUSE_03',바닷길:'B00',수문:'INDUSTRIAL_03',돛대섬:'B01',모랫길:'SHOP_04'},
  mountain:{계곡:'MOUNTAIN_03',절벽길:'MOUNTAIN_01',숲길:'MOUNTAIN_02',오솔길:'MOUNTAIN_02',산장:'HOUSE_08',사찰:'HOUSE_07',솔밭:'NATURE_04',휴양림:'A08',정상:'B01',전망대:'B00',대피소:'HOUSE_03',서터널:'C10',동터널:'C01',산자락:'B01',구름재:'B00',동굴:'MOUNTAIN_01',능선:'NATURE_04',매봉:'B01',옛고개:'A03',북고개:'A00',소나무봉:'NATURE_04',야영장:'HOUSE_08',샘터:'A08',약수터:'PROP_13'},
  industrial:{물류창고:'B04',부두:'A09',하역장:'INDUSTRIAL_02',조립동:'INDUSTRIAL_03',자재동:'INDUSTRIAL_01',화물역:'C09',공단역:'C04',기숙사:'BUILDING_01',철길:'C01',발전소:'BUILDING_05',차고지:'C09',연료고:'INDUSTRIAL_01',정문:'C10',정비소:'C11',급수탑:'B02',부품동:'INDUSTRIAL_03',공구동:'B04',남문:'C05',방직동:'BUILDING_06',공장길:'A09',북문:'C07',제철소:'C09',보일러:'INDUSTRIAL_03',유통단지:'A07'},
  canal:{강철교:'C04',부교:'C05',창고길:'B04',흰등대:'B02',석탄항:'INDUSTRIAL_01',도크:'B04',예인선:'C09',해운관:'BUILDING_05',운하역:'C04',수상가:'SHOP_03',수문탑:'B02',인양장:'INDUSTRIAL_02',선로:'C01',수위계:'BUILDING_04',제방길:'B00',준설장:'INDUSTRIAL_03',남수로:'B00',북수로:'B01',풍차둑:'B01',갑문:'INDUSTRIAL_03',물길:'B00',수리창:'C11',수문촌:'A04',배수장:'C09'},
  underground:{지하역:'C04',환기탑:'UNDERGROUND_04',승강장:'C07',대합실:'C05',비상구:'C05',개찰구:'UNDERGROUND_01',분기점:'C01',중앙홀:'UNDERGROUND_02',지하문:'UNDERGROUND_05',지하상가:'SHOP_02',보관소:'C09',광차역:'C09',대피실:'C10',방공호:'C09',암반길:'MOUNTAIN_01',집수정:'UNDERGROUND_04',수직갱:'UNDERGROUND_02',배전실:'INDUSTRIAL_03',통신실:'C10',굴착장:'INDUSTRIAL_02',승강기:'UNDERGROUND_02',지하도:'UNDERGROUND_05',역무실:'C07',지하광장:'C05'}
};
// The engine reserves all landmarks and traffic before sampling additional lots.
// Preserve the original tutorial. Only the decoration budget changes on generated maps.
export function withDensity(req){
  const [,,stage,district,,,width,height]=req.input;
  if(stage===1&&district==='central')return req;
  const area={central:1310,waterfront:1430,canal:1450,industrial:1580,mountain:1180,underground:1710}[district]||2500;
  return {...req,candidateCount:Math.min(5000,Math.ceil(width*height/area))};
}
function salt(v){
  v=Math.imul(v^(v>>>16),0x7feb352d);
  v=Math.imul(v^(v>>>15),0x846ca68b);
  return (v^(v>>>16))>>>0;
}
// Keep wet-only decorations inside the generated reserve. A disk enclosing
// each sprite must clear the exact protection rectangles and line capsules.
function clearOfTransit(x,y,r,areas){
  return areas.every(([x0,y0,x1,y1,pad])=>{
    const dx=x1-x0,dy=y1-y0;
    const clamp=(a,b=0,c=1)=>Math.max(b,Math.min(c,a));
    const t=clamp(((x-x0)*dx+(y-y0)*dy)/(dx*dx+dy*dy||1));
    const u=pad?x0+t*dx:clamp(x,x0,x1),v=pad?y0+t*dy:clamp(y,y0,y1);
    return (x-u)**2+(y-v)**2>(r+pad)**2;
  });
}
function inside([x,y],ring){
  let yes=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
  }
  return yes;
}
function crosses(l,t,r,b,[x,y],[u,v],pad=0){
  if(l>Math.max(x,u)+pad||r<Math.min(x,u)-pad||t>Math.max(y,v)+pad||b<Math.min(y,v)-pad)return false;
  const dx=u-x,dy=v-y;
  const gap=Math.abs(dx*(t+b-2*y)-dy*(l+r-2*x))-Math.abs(dx)*(b-t)-Math.abs(dy)*(r-l);
  return gap<=0||gap*gap<=4*pad*pad*(dx*dx+dy*dy);
}
function channelDetails(scene,catalog,areas,seed,map){
  const {axis,terrain,water,district}=scene;
  if(!water.length||!areas.length)return [];
  const cross=axis==='x'?0:1,along=1-cross;
  const length=terrain.spine.at(-1)[along];
  const result=[];
  const [left,right]=terrain.banks;
  // Only real banks and island outlines are coastlines. Adjacent water polygons
  // can share internal seams, which do not block a boat.
  const boundary=[];
  const dividers=[...(terrain.islands??[]),...(terrain.patches??[]).filter(p=>p.kind==='shore').map(p=>p.points)];
  for(const line of [left,right,...dividers.map(r=>[...r,r[0]])]){
    for(let i=1;i<line.length;i++)boundary.push([line[i-1],line[i]]);
  }
  function across(bank,v){
    const i=Math.max(1,bank.findIndex(p=>p[along]>=v));
    const a=bank[i-1],b=bank[i];
    return a[cross]+(v-a[along])/(b[along]-a[along])*(b[cross]-a[cross]);
  }
  const canal=district==='canal';
  const pier=map.nodes.find(n=>/선착장|북부두|남부두|포구|도크|항구/.test(n.name));
  const light=map.nodes.find(n=>/등대/.test(n.name));
  const items=[
    [canal?'CANAL_05':'WATER_05',38],
    [light?'B11':canal?'CANAL_04':'WATERFRONT_01',light?27:20,true,light],
    [pier?canal?'WATER_04':'B07':canal?'WATER_06':'B10',25,true,pier],
    ['WATERFRONT_03',16],
    [canal?'WATER_03':'WATER_02',25,true],
    [canal?'WATER_01':'WATER_05',canal?23:32,canal],
    [canal?'CANAL_04':'WATERFRONT_01',19,true]
  ];
  for(const [i,[key,size,onBank,node]] of items.entries()){
    const [,,bw,bh]=catalog[key].bounds;
    const k=size/Math.max(bw,bh),w=bw*k,h=bh*k;
    const hw=w/2,hh=h/2,r=Math.hypot(hw,hh)+1;
    const a=cross===0?hw:hh,side=node?(cross===0?node.x:node.y)>scene.split:!!(salt(seed+i)&1);
    const home=node?(along===0?node.x:node.y):null;
    const start=salt(seed+i)%43;
    for(let n=0;n<(node?13:43);n++){
      const v=node?home+(n%2?1:-1)*Math.ceil(n/2)*15:length*((start+n*11)%43+1)/44;
      if(v<r+2||v>length-r-2)continue;
      const low=across(left,v),high=across(right,v);
      if(high-low<2*a+6)continue;
      const u=onBank?(side?high-a-3:low+a+3):(low+high)/2;
      const [x,y]=cross===0?[u,v]:[v,u];
      const l=x-hw,t=y-hh,b=y+hh,end=x+hw;
      if(result.some(v=>Math.hypot(v.x+v.w/2-x,v.y+v.h/2-y)<r+Math.hypot(v.w,v.h)/2+23))continue;
      if(!clearOfTransit(x,y,r,areas))continue;
      if(scene.crossings.some(c=>crosses(l,t,end,b,c.points[0],c.points.at(-1),c.width/2+5)))continue;
      if(boundary.some(([p,q])=>crosses(l,t,end,b,p,q,.75)))continue;
      if(!water.some(ring=>inside([x,y],ring)))continue;
      result.push({key,x:l,y:t,w,h,v});
      break;
    }
  }
  return result;
}
// Small bays are decorative. Only edge-facing named terminal slots can
// receive a pier or river landmark, never a randomly chosen inland lot.
function coastalSlots(scene,names){
  if(scene.district!=='central')return [];
  return scene.objects.filter(o=>o.stationId!=null&&['강변','항구'].includes(names.get(o.stationId))
    &&o.y>=scene.height-66&&o.y<scene.height-4
    &&!scene.objects.some(p=>p.y>o.y&&Math.abs(p.x-o.x)<(o.width+p.width)/2+3));
}
function shoreline(scene,slots){
  if(!slots.length)return [];
  const {width:w,height:h}=scene;
  const start=Math.max(0,Math.floor(Math.min(...slots.map(o=>o.x-1.65*o.width))));
  const end=Math.min(w,Math.ceil(Math.max(...slots.map(o=>o.x+1.65*o.width))));
  const line=[];
  for(let x=start;x<=end;x++){
    let y=h;
    for(const o of slots){
      const d=Math.abs(o.x-x)/o.width;
      const t=Math.min(1,Math.max(0,(d-.4)/1.25));
      y=Math.min(y,h-(h-o.y+o.height*.14)*(1-t*t*(3-2*t)));
    }
    if(x>slots[0].x&&x<slots[slots.length-1].x)y=Math.min(y,h-19);
    for(const o of scene.objects){
      if(slots.includes(o)||o.y<y-4)continue;
      const margin=Math.max(0,Math.abs(o.x-x)-o.width/2-4);
      y=Math.max(y,o.y+4-margin*.85);
    }
    line.push([x,Math.min(y,h)]);
  }
  const first=slots[0].x,last=slots.at(-1).x;
  let lo=0,hi=line.length-1;
  for(let i=0;i<line.length;i++)if(line[i][1]===h){
    if(line[i][0]<first)lo=i;
    if(line[i][0]>last){hi=i;break}
  }
  return line.slice(lo,hi+1);
}

function streetItem(o,group,profile,id,hash,scene){
  const from=ids=>ids[(hash>>>8)%ids.length];
  const near=scene.roads.some(({points:[p,q]})=>crosses(o.x-21,o.y-20,o.x+21,o.y+8,p,q,3));
  // Furniture only occupies a full-sized lot. Keep small nature slots legible as
  // leaves and shrubs, not shrunken vehicles, lamps or signposts.
  if(group==='nature'){
    if(o.width<10)return id==='underground'?'PROP_04':id==='industrial'?'NATURE_12':'NATURE_07';
    if(near&&hash%6===2&&id!=='underground'&&id!=='mountain')return hash%5?'PROP_02':'PROP_03';
    return from(profile.nature);
  }
  if(group!=='landmarks'){
    if(near&&hash%7===1&&id!=='underground'&&id!=='mountain'){
      if(id==='industrial')return 'PROP_12';
      return ['PROP_05','PROP_09','PROP_10','PROP_11'][(hash>>>9)%4];
    }
    if(id==='central'&&near&&hash%13===0)return 'CENTRAL_01';
    if(group==='home'&&hash%8===3)return from(profile.fittings);
  }
  return from(profile[group]);
}
// Draw a forecourt to the nearest clear street, never through another frontage
// or across the reserved river, rail line or ridge.
function frontages(scene,rows){
  const result=[];
  for(const [i,o] of scene.objects.entries()){
    if(o.layer==='nature'||/^(NATURE|PROP|MOUNTAIN|WATER|A1[01])/.test(rows[i].key))continue;
    const x=o.x,y=o.y-2;
    let best=null,limit=o.stationId==null?62:92;
    for(const {points} of scene.roads)for(let j=1;j<points.length;j++){
      const [a,b]=points[j-1],[u,v]=points[j],dx=u-a,dy=v-b;
      const f=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
      const p=[a+f*dx,b+f*dy],d=Math.hypot(p[0]-x,p[1]-y);
      if(d>=limit||p[1]<y-3)continue;
      if(scene.terrain.reserve){
        const side=scene.axis==='x'?0:1;
        if(((side?y:x)<scene.split)!==(p[side]<scene.split))continue;
      }
      if(scene.objects.some(g=>g!==o&&crosses(g.x-g.width/2,g.y-g.height,g.x+g.width/2,g.y,[x,y],p,3)))continue;
      best=p;limit=d;
    }
    if(best)result.push({points:[[x,y],best],width:o.stationId==null?4:6});
  }
  return result;
}

// New terrain overlays are floor plans, not new building slots. Only add a
// material accent if its entire painted footprint fits a free patch.
function terraceDetails(scene,catalog,areas,seed){
  if(!areas.length)return [];
  const details=[];
  const palettes={
    plaza:['PROP_13','PROP_09','PROP_01'],garden:['NATURE_10','NATURE_08','NATURE_05'],
    promenade:['PROP_01','NATURE_10','PROP_14'],rock:['NATURE_12','NATURE_11'],
    yard:['INDUSTRIAL_01','INDUSTRIAL_02'],platform:['UNDERGROUND_03','UNDERGROUND_04']
  };
  for(const [index,{kind,points}] of (scene.terrain.patches??[]).entries()){
    const styles=palettes[kind];
    if(!styles)continue;
    const key=styles[salt(seed+index)%styles.length], [,,bw,bh]=catalog[key].bounds;
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const l=Math.min(...xs),t=Math.min(...ys),r=Math.max(...xs),b=Math.max(...ys);
    const x=(l+r)/2,y=(t+b)/2;
    const size=kind==='plaza'?26:kind==='garden'?28:20;
    const scale=Math.min((r-l-4)/bw,(b-t-4)/bh,size/Math.max(bw,bh));
    const w=scale*bw,h=scale*bh;
    if(Math.min(w,h)<6||!clearOfTransit(x,y,Math.hypot(w,h)/2+1,areas))continue;
    if(![-1,1].every(i=>[-1,1].every(j=>inside([x+i*w/2,y+j*h/2],points))))continue;
    if(scene.objects.some(o=>Math.abs(o.x-x)<(o.width+w)/2+3&&o.y>y-h/2-3&&o.y-o.height<y+h/2+3))continue;
    if(scene.roads.some(({points:[p,q],width})=>crosses(x-w/2,y-h/2,x+w/2,y+h/2,p,q,width/2+1)))continue;
    if(scene.crossings.some(c=>crosses(x-w/2,y-h/2,x+w/2,y+h/2,c.points[0],c.points.at(-1),c.width/2+2)))continue;
    if(details.some(d=>Math.abs(x-d.x-d.w/2)<(w+d.w)/2+4&&Math.abs(y-d.y-d.h/2)<(h+d.h)/2+4))continue;
    details.push({key,x:x-w/2,y:y-h/2,w,h,kind,index});
  }
  return details;
}
function bankAsset(scene,side){
  if(scene.district==='canal')return scene.terrain.variant==='fork'&&side===0?'BORDER_09':'BORDER_10';
  return scene.terrain.variant==='coast'&&side===1?'BORDER_12':'BORDER_11';
}
export function plan(scene,map,catalog,areas=[]){
  const {district:id,objects,sceneSeed}=scene, t=profiles[id];
  const keys=new Set([t.ground,t.open,t.hard,t.road,'ROAD_04']);
  if(t.water)for(const k of [t.water,bankAsset(scene,0),bankAsset(scene,1),'WATER_07','WATER_08'])keys.add(k);
  if(scene.terrain.islands?.length||scene.terrain.patches?.some(p=>p.kind==='shore'))keys.add(id==='canal'?'GROUND_02':'GROUND_01');
  if(id==='canal'&&scene.crossings.some(v=>v.kind==='gate')){
    for(const k of ['CANAL_01','CANAL_02','CANAL_03'])keys.add(k);
  }
  if(id==='underground')for(const k of ['UNDERGROUND_01','UNDERGROUND_02','UNDERGROUND_03','UNDERGROUND_05'])keys.add(k);
  const names=new Map(map.nodes.map(n=>[n.id,n.name]));
  const seed=parseInt(sceneSeed.slice(-8),16);
  const coast=coastalSlots(scene,names).sort((a,b)=>a.x-b.x);
  const accents=channelDetails(scene,catalog,areas,seed,map);
  for(const a of accents)keys.add(a.key);
  const rows=objects.map(o=>{
    const name=names.get(o.stationId);
    const group=o.stationId!=null?'landmarks':o.layer==='nature'?'nature':o.assetId==='SHOP_01'?'shop':'home';
    const hash=salt(seed^o.objectId),atShore=coast.includes(o);
    const key=atShore?(name==='강변'?'A10':'A11'):(o.stationId!=null&&landmarks[id][name])||
      streetItem(o,group,t,id,hash,scene);
    keys.add(key);
    const m=catalog[key], [, , bw,bh]=m.bounds;
    // Bound visible ink, including fringes. Slot coordinates always denote bottom centre.
    const limit=key==='WATERFRONT_02'?36:key==='PROP_04'?12:key==='PROP_08'?15:key==='PROP_09'?18:
      key==='PROP_01'?21:key.startsWith('PROP_')&&o.stationId==null?26:Infinity;
    const ratio=Math.min(o.width/bw,o.height/bh,limit/Math.max(bw,bh));
    const w=bw*ratio,h=bh*ratio;
    return {key,objectId:o.objectId,stationId:o.stationId,x:o.x-w/2,y:o.y-h,w,h,group};
  });
  // The gateway and pier get a small waterside apron where their slots meet the map edge.
  const shore=shoreline(scene,coast);
  if(shore.length)keys.add('GROUND_07');
  const lanes=frontages(scene,rows);
  const borders=[];
  if(id!=='industrial'&&id!=='underground'){
    for(const [i,lot] of scene.lots.entries()){
      const {x,y,width:w,height:h,zone}=lot;
      if(w<78||h<56||zone==='commercial')continue;
      const hash=salt(seed+i);
      const key=(id==='mountain'?['BORDER_01','BORDER_04','BORDER_08']:['BORDER_05','BORDER_08','BORDER_04'])[hash%3];
      const [,,bw,bh]=catalog[key].bounds;
      const length=Math.min(w-28,78);
      borders.push({key,x:x+(w-length)/2,y:y+((hash&4)?h-6:6),w:length,h:length*bh/bw});
      keys.add(key);
    }
  }
  const details=terraceDetails(scene,catalog,areas,seed).filter(a=>
    !shore.some(([x,y])=>x>=a.x-2&&x<=a.x+a.w+2&&y<=a.y+a.h+2));
  for(const a of details)keys.add(a.key);
  return {keys:[...keys],rows,shore,seed,accents,lanes,borders,details};
}

function path(points,closed=false){
  const p=new Path2D();
  for(const [x,y] of points)p.lineTo(x,y);
  if(closed)p.closePath();
  return p;
}
function rectangle(x,y,w,h,r=0){
  const p=new Path2D();
  if(r&&p.roundRect)p.roundRect(x,y,w,h,r);
  else p.rect(x,y,w,h);
  return p;
}
// The packed image omits transparent margins. Full-panel placements project those
// margins back onto the target. Station and prop slots use visible bounds only.
function stamp(ctx,images,catalog,key,x,y,w,h,full=false){
  const info=catalog[key],im=images.get(key);
  if(full){
    const [left,top,width,height]=info.bounds;
    x+=w*left/info.width;y+=h*top/info.height;
    w*=width/info.width;h*=height/info.height;
  }
  ctx.drawImage(im,...(info.frame||info.bounds),x,y,w,h);
}
function surface(ctx,scene,map,art,images,dark,catalog){
  const put=(key,...args)=>stamp(ctx,images,catalog,key,...args);
  const {district:id,width:w,height:h,terrain:t}=scene, profile=profiles[id];
  const full=rectangle(0,0,w,h);
  const patterns=new Map();
  function paint(p,color,alpha=1,width=0,period=144){
    if(!color.startsWith('#')){
      const key=color+':'+period;
      if(!patterns.has(key)){
        const im=images.get(color),pattern=ctx.createPattern(im,'repeat');
        pattern.setTransform(new DOMMatrix().scale(period/im.width));
        patterns.set(key,pattern);
      }
      color=patterns.get(key);
    }
    ctx.globalAlpha=alpha;
    if(width){
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke(p);
    }else{
      ctx.fillStyle=color;ctx.fill(p);
    }
    ctx.globalAlpha=1;
  }
  ctx.lineJoin='round';
  paint(full,profile.ground,1,0,212);
  // Ground texture first. Block colours follow use, with softer mixed edges in parkland.
  for(const [index,l] of scene.lots.entries()){
    const {x,y,width,height,zone}=l, k=salt(art.seed+index);
    if(width<10||height<10)continue;
    const green=zone!=='commercial' && id!=='underground' && id!=='industrial';
    const box=rectangle(x+2,y+2,width-4,height-4,Math.min(8,width/6,height/6));
    paint(box,green?profile.open:profile.hard,green?.46+k%4*.07:.54+k%5*.06);
    if(!green)paint(box,'#fffae9',.24,1.5);
  }
  // Terrain annotations are entirely ornamental. No extra transit edges are created.
  const materials={
    plaza:['#ede0bc','#c7ab7c'],garden:['#91b65d','#a1ba77'],promenade:['#e7c49c','#cd9a6b'],
    rock:['#948870','#796951'],yard:['#9b775b','#735543'],platform:['#859fb4','#4e7189'],
  };
  function patches(kinds){
    for(const {kind,points} of t.patches??[]){
      if(!kinds.includes(kind))continue;
      const p=path(points,true),pair=materials[kind];
      paint(p,pair[0],.75);paint(p,pair[1],.64,2);
      if(kind==='plaza'||kind==='yard')paint(p,profile.hard,.45,0,72);
    }
  }
  patches(['garden','plaza','promenade']);
  for(const line of t.lines??[])if(line.kind==='walk'){
    const p=path(line.points),w=Math.max(1,line.width);
    paint(p,'#c3986f',.64,w+2);paint(p,'#fff0ca',.93,w);
  }
  ctx.globalAlpha=.68;
  for(const b of art.borders)put(b.key,b.x,b.y-b.h/2,b.w,b.h);
  ctx.globalAlpha=1;
  const walks=new Path2D(),access=new Path2D();
  for(const front of art.lanes)(front.width===4?walks:access).addPath(path(front.points));
  ctx.lineCap='round';
  paint(walks,'#ffedc4',.85,4);paint(access,'#a59379',.36,8);paint(access,'#fff6da',.88,6);
  ctx.lineCap='butt';
  for(const obj of scene.objects){
    if(obj.layer==='nature')continue;
    const pad=new Path2D();
    const r=obj.width;
    if(obj.stationId!=null)pad.ellipse(obj.x,obj.y-r*.14,r*.5,r*.14,0,0,Math.PI*2);
    else pad.rect(obj.x-r*.5,obj.y-r*.32,r,r*.32);
    paint(pad,'ROAD_04',obj.stationId!=null?.85:.6);
    // Ground contact stays inside the reserved footprint, even on tight maps.
    const contact=new Path2D();
    contact.ellipse(obj.x,obj.y-r*.105,r*.465,r*.102,0,0,Math.PI*2);
    paint(contact,'#5e472e',obj.stationId!=null?.25:.17);
  }
  // Join all intersections before stroking the face, so a perpendicular curb
  // cannot cut the roadway in two. No lane dashes competing with route hints.
  const streets=new Map();
  for(const {points,width} of scene.roads){
    if(!streets.has(width))streets.set(width,new Path2D());
    streets.get(width).addPath(path(points));
  }
  for(const [w,p] of streets)paint(p,'#987f60',.86,w);
  for(const [w,p] of streets)paint(p,'ROAD_04',1,Math.max(1,w-1.5),95);
  for(const [w,p] of streets)paint(p,profile.road,1,Math.max(1,w-4),104);
  if(t.reserve){
    // Closed curb ends terminate in a continuous walkway on each side of a
    // divide. The path stays inside the reserved band. It never spans the river.
    const vertical=scene.axis==='x';
    for(const side of [-1,1]){
      const u=scene.split+side*(t.reserve-1.5);
      const edge=path(vertical?[[u,0],[u,h]]:[[0,u],[w,u]]);
      paint(edge,id==='underground'?'#717881':'#baa88d',.94,3);
      paint(edge,id==='industrial'?'#ded0b3':'#fff3cf',.9,2);
    }
  }
  if(art.shore.length){
    const waterline=path(art.shore);
    const wet=path(art.shore);
    wet.lineTo(art.shore.at(-1)[0],h+1);wet.lineTo(art.shore[0][0],h+1);wet.closePath();
    paint(waterline,'#997252',1,6);paint(waterline,'#ffe7c1',1,4);
    paint(wet,'GROUND_07',1,0,150);
  }
  const strip=path(t.spine);
  const span=Math.max(1,t.halfWidth*2);
  if(profile.water){
    // Sum all actual wet polygons with one winding and one clip to avoid seams
    // across fork segments. The inner island shores are separate from outer banks.
    const body=new Path2D();
    for(const ring of scene.water){
      let area=0;
      for(let i=0,j=ring.length-1;i<ring.length;j=i++)area+=ring[j][0]*ring[i][1]-ring[i][0]*ring[j][1];
      body.addPath(path(area<0?[...ring].reverse():ring,true));
    }
    paint(body,profile.water,1,0,186);
    ctx.save();ctx.clip(body);
    for(const line of t.lines??[])if(line.kind==='channel'){
      paint(path(line.points),'#338c9e',.26,Math.max(2,line.width));
    }
    for(const [i,[x,y]] of t.spine.entries()){
      ctx.globalAlpha=.52;put(i%2?'WATER_08':'WATER_07',x-30,y-30,60,60,true);
    }
    ctx.globalAlpha=1;
    for(const a of art.accents)put(a.key,a.x,a.y,a.w,a.h);
    ctx.restore();
    // The source bank is a horizontal transparent strip, mapped continuously around each bend.
    for(const [side,bank] of t.banks.entries()){
      paint(path(bank),'#ad906d',.85,3);
      for(let i=1;i<bank.length;i++){
        const [x,y]=bank[i-1],[u,v]=bank[i];
        const angle=Math.atan2(v-y,u-x),len=Math.hypot(v-y,u-x);
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        if(side!==(scene.axis==='x'?1:0))ctx.scale(1,-1);
        put(bankAsset(scene,side),0,-30,len+.2,60,true);ctx.restore();
      }
    }
  }else if(id==='mountain'){
    const ridge=path([...t.banks[0],...[...t.banks[1]].reverse()],true);
    const base=t.variant==='saddle'?'#889c69':t.variant==='foothills'?'#9ab66d':'#758857';
    paint(ridge,base,.95);paint(ridge,'#515f44',.8,3);
    ctx.save();ctx.clip(ridge);
    paint(strip,'#adc687',.72,t.variant==='crest'?12:18);
    for(const line of t.lines??[])if(line.kind==='contour')paint(path(line.points),'#455934',.66,line.width);
    patches(['rock']);
    ctx.restore();
  }else if(id==='industrial'||id==='underground'){
    const bed=path([...t.banks[0],...[...t.banks[1]].reverse()],true);
    paint(bed,id==='industrial'?'#9d856e':'#728093',1);paint(bed,'#605851',.94,2);
    const u=id==='underground',vertical=scene.axis==='x';
    const length=vertical?h:w;
    ctx.save();ctx.clip(bed);ctx.translate(vertical?scene.split:0,vertical?0:scene.split);
    if(vertical)ctx.rotate(Math.PI/2);
    if(u){
      ctx.clip(rectangle(0,-span/2,length,span));
      for(const [j,key] of ['UNDERGROUND_01','UNDERGROUND_05'].entries()){
        const b=catalog[key].bounds;
        const advance=b[2]/b[3]*span*.5;
        for(let x=0;x<length;x+=advance)put(key,x,(j-1)*span/2,advance+.1,span/2);
      }
      for(let x=18;x<length;x+=t.variant==='concourse'?133:t.variant==='interchange'?62:86){
        put('UNDERGROUND_02',x,-13,10,26);
        put('UNDERGROUND_03',x+26,-15,32,6);
      }
    }else{
      const half=t.variant==='freight'?12:t.variant==='yard'?6:9;
      for(let x=2;x<length;x+=8){ctx.fillStyle='#796147';ctx.fillRect(x,-half,4,half*2)}
      if(!t.lines?.length)for(const y of [-6,5]){ctx.fillStyle='#454345';ctx.fillRect(0,y,length,2)}
    }
    ctx.restore();
    ctx.save();ctx.clip(bed);
    for(const line of t.lines??[])if(line.kind==='track'){
      const p=path(line.points);
      paint(p,u?'#405467':'#413c36',u?.73:.97,line.width+1.4);
      paint(p,u?'#eed59c':'#c3b297',.9,1);
    }
    patches(['yard','platform']);
    ctx.restore();
  }
  if(id!=='central')for(const cross of scene.crossings){
    if(cross.kind==='ferry')continue;
    const deck=path(cross.points);
    if(id==='canal'&&cross.kind==='gate'){
      const size=span*1024/936;
      ctx.save();ctx.translate(cross.x,cross.y);
      if(scene.axis==='y')ctx.rotate(Math.PI/2);
      for(const [asset,offset] of [['CANAL_03',0],['CANAL_01',-384],['CANAL_02',384]]){
        put(asset,(offset/1024-.5)*size,-size*.5,size,size,true);
      }
      ctx.restore();
    }else{
      paint(deck,cross.kind==='bridge'?'#96714c':'#8a775c',.98,cross.width);
      paint(deck,'#f9e5b7',.96,cross.width-4);
      paint(deck,'ROAD_04',.85,cross.width-9,82);
    }
  }
  for(const a of art.details)put(a.key,a.x,a.y,a.w,a.h);
  paint(full,dark?'#151723':profile.wash,dark?.77:.24);
  if(profile.water){
    // Paint both the inland island and the land wedge of a fork on top of
    // the water. Distinguish shallow water, sand, and grass at overview scale.
    const banks=[...(t.islands??[]),...(t.patches??[]).filter(p=>p.kind==='shore').map(p=>p.points)];
    for(const ring of banks){
      const island=path(ring,true);
      paint(island,dark?'#142934':'#276f74',.98,6);
      paint(island,dark?'#dabe91':'#ffebb7',1,3.5);
      paint(island,id==='canal'?'GROUND_02':'GROUND_01',1,0,72);
      paint(island,dark?'#527346':'#4b8132',.81);
    }
  }
  // Keep quiet bands beneath every route, including currently locked links.
  const links=new Path2D(),nodes=new Map(map.nodes.map(n=>[n.id,n]));
  for(const edge of map.edges){
    const a=nodes.get(edge.a),b=nodes.get(edge.b);
    links.moveTo(a.x,a.y);links.lineTo(b.x,b.y);
  }
  ctx.lineCap='round';
  for(const [width,alpha] of [[39,.12],[29,.17],[18,.25]])paint(links,dark?'#24242a':'#fffdf4',alpha,width);
}

// Budget for both zoom states at mount. A zoom is then just a CSS resize:
// no clearing, texture rebuild, or allocation triggered by crossing a scale threshold.
function quality(scene){
  const mobile=innerWidth<=600;
  const limited=(navigator.deviceMemory||4)<=2;
  const pixels=limited?1100000:mobile?1350000:2300000;
  const dpr=Math.min(2,devicePixelRatio||1);
  const zoom=mobile?Math.max(620,innerWidth*1.75):Math.min(1480,innerWidth*1.6);
  const scale=Math.min(dpr,Math.ceil(zoom*dpr/scene.width*8)/8,Math.sqrt(pixels/(scene.width*scene.height)));
  const detail=mobile?(innerWidth/scene.width<.33?9:7):0;
  return {scale,detail};
}
function draw(entry,dark,{scale,detail}){
  const {scene,map,art,images,catalog}=entry;
  const {width,height}=scene;
  const canvas=entry.layer||document.createElement('canvas');
  canvas.width=Math.floor(width*scale);canvas.height=Math.floor(height*scale);
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('CONTEXT');
  ctx.scale(canvas.width/width,canvas.height/height);
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='medium';
  surface(ctx,scene,map,art,images,dark,catalog);
  let hidden=0;
  for(const row of art.rows){
    const {key,x,y,w,h}=row;
    // Suppress sub-pixel furniture in overview. Keep every stop landmark at all zoom levels.
    if(row.stationId==null&&Math.min(w,h)<detail){hidden++;continue}
    ctx.globalAlpha=row.stationId!=null?(dark?.94:1):(dark?.74:.91);
    stamp(ctx,images,catalog,key,x,y,w,h);
  }
  entry.layer=canvas;entry.dark=dark;entry.scale=scale;
  entry.detail=detail;entry.hidden=hidden;
  return canvas;
}

function engineFor(api,backend){
  let worker;
  const jobs=new Map();
  function stop(reason='STOP'){
    worker?.terminate();worker=null;
    for(const job of jobs.values()){clearTimeout(job.timer);job.reject(Error(reason))}
    jobs.clear();
  }
  function start(){
    const w=worker=new Worker(new URL('./city-engine/worker.mjs',import.meta.url),{type:'module'});
    w.onerror=event=>{event.preventDefault();if(w===worker)stop('WORKER')};
    w.onmessageerror=()=>{if(w===worker)stop('MESSAGE')};
    w.onmessage=({data})=>{
      if(w!==worker)return;
      if(data?.type==='sceneError'&&data.requestId==null)return stop(data.reason);
      const job=jobs.get(data?.requestId);
      if(!job)return;
      jobs.delete(job.req.requestId);clearTimeout(job.timer);
      try{
        if(data.type==='sceneError')throw Error(data.reason);
        job.resolve(api.decodeScene(data,job.req));
      }catch(e){job.reject(e)}
    };
    w.postMessage(api.initMessage(backend));
  }
  function generate(req){
    if(!worker)start();
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>stop('TIMEOUT'),3000);
      jobs.set(req.requestId,{req,resolve,reject,timer});
      try{worker.postMessage(req)}catch{stop('WORKER')}
    });
  }
  return {generate,stop};
}
async function fetchArt(info,version,signal){
  if(!/^[A-Z0-9_]+\.(png|webp)$/.test(info.file))throw Error('MANIFEST');
  const url=new URL(info.file,source);
  if(version)url.searchParams.set('v',version);
  const r=await fetch(url,{signal,cache:version?'force-cache':'default'});
  if(!r.ok)throw Error('IMAGE');
  const blob=await r.blob();
  let im;
  if('createImageBitmap' in window)im=await createImageBitmap(blob);
  else{
    const path=URL.createObjectURL(blob);
    try{im=new Image();im.src=path;await im.decode()}finally{URL.revokeObjectURL(path)}
  }
  if(im.width!==info.width||im.height!==info.height||signal.aborted){
    im.close?.();throw Error(signal.aborted?'STALE':'IMAGE_SIZE');
  }
  return im;
}
function release(images){
  for(const im of new Set(images.values()))im.close?.();
  images.clear();
}
async function pictures(art,{assets,atlases,artVersion},signal){
  const images=new Map(),sources=new Map(),groups=new Map();
  for(const key of art.keys){
    const m=assets[key],info=atlases?atlases[m.atlas]:m;
    if(!info)throw Error('MANIFEST');
    if(!groups.has(info.file))groups.set(info.file,{info,keys:[]});
    groups.get(info.file).keys.push(key);
  }
  // Tiles need independent bitmap dimensions for createPattern. Keep one shared
  // image per other material group, including duplicate originals.
  const queue=[...groups.values()];
  let failure,atlasBytes=0,tileBytes=0;
  async function load(){
    while(queue.length&&!signal.aborted&&!failure){
      const {info,keys}=queue.shift();
      const im=await fetchArt(info,artVersion,signal);
      sources.set(info.file,im);
      atlasBytes+=4*im.width*im.height;
      for(const key of keys){
        const m=assets[key];
        if(!atlases){images.set(key,im);continue}
        const [x,y,w,h]=m.frame;
        if(!(x>=0&&y>=0&&w>0&&h>0&&x+w<=im.width+.001&&y+h<=im.height+.001))throw Error('FRAME');
        if(!m.tileable){images.set(key,im);continue}
        const tile=document.createElement('canvas');
        tile.width=w;tile.height=h;
        tile.getContext('2d',{alpha:false}).drawImage(im,x,y,w,h,0,0,w,h);
        tileBytes+=4*w*h;
        images.set(key,tile);
      }
    }
  }
  const tasks=Array.from({length:Math.min(7,queue.length)},()=>load().catch(e=>{failure??=e}));
  await Promise.all(tasks);
  if(signal.aborted||failure){release(sources);throw failure||Error('STALE')}
  const retained=new Set(images.values());
  let liveBytes=tileBytes;
  for(const im of sources.values()){
    if(retained.has(im))liveBytes+=4*im.width*im.height;
    else im.close?.();
  }
  return {images,files:groups.size,atlasBytes:liveBytes,peakArtBytes:atlasBytes+tileBytes};
}
function install(readRun){
  const main=document.querySelector('main');
  const state={status:'idle',backend:choice==='js'?'js':'wasm',requests:0,paints:0,hits:0,skipped:0};
  if(choice==='off'||!main)return {state:{...state,status:'off'}};
  let engine,manifest,ticket=0,active,cache,pending,controller,disposed=false;
  const dark=()=>document.body.classList.contains('dark');
  const resize=new ResizeObserver(sync);
  function repaint(entry){
    const spec=quality(entry.scene);
    if(!entry.layer||entry.dark!==dark()||entry.scale!==spec.scale||entry.detail!==spec.detail){
      const started=performance.now();
      draw(entry,dark(),spec);state.paints++;
      state.lastDrawMs=performance.now()-started;
      state.detailHidden=entry.hidden;
      state.canvasBytes=entry.layer.width*entry.layer.height*4;
    }
  }
  function sync(){
    if(!active)return;
    const {svg,entry,host}=active;
    const matrix=svg.getScreenCTM();
    if(!matrix||!svg.isConnected)return;
    try{repaint(entry)}catch(e){fallback(e);return}
    const bounds=host.getBoundingClientRect();
    Object.assign(entry.layer.style,{
      width:matrix.a*entry.scene.width+'px',height:matrix.d*entry.scene.height+'px',
      left:matrix.e-bounds.left+host.scrollLeft-host.clientLeft+'px',
      top:matrix.f-bounds.top+host.scrollTop-host.clientTop+'px'
    });
  }
  function detach(){
    resize.disconnect();
    if(!active)return;
    const {entry,under,svg,host,positions}=active;
    active=null;
    entry.layer.remove();
    for(const [el,v] of under)el.style.display=v;
    [host.style.position,svg.style.position]=positions;
  }
  function clear(){
    controller?.abort();controller=null;pending=null;
    if(cache){
      release(cache.images);
      if(cache.layer)cache.layer.width=cache.layer.height=0;
      cache=null;
    }
  }
  function fallback(error){
    detach();clear();engine?.stop();engine=null;
    state.status='fallback';state.reason=error.message;
  }
  function mount(svg,entry){
    repaint(entry);
    const {layer,scene}=entry,host=svg.parentElement;
    state.accents=entry.art.accents.length;state.variant=scene.terrain.variant||scene.terrain.kind;
    const under=Array.from(svg.querySelectorAll(':scope > rect, :scope > g[aria-hidden="true"]'),el=>[el,el.style.display]);
    layer.dataset.city=scene.sceneSeed;layer.dataset.district=scene.district;
    layer.setAttribute('aria-hidden','true');
    Object.assign(layer.style,{position:'absolute',display:'block',pointerEvents:'none'});
    active={entry,host,svg,under,positions:[host.style.position,svg.style.position]};
    host.style.position='relative';svg.style.position='relative';
    host.insertBefore(layer,svg);
    for(const [el] of under)el.style.display='none';
    resize.observe(host);resize.observe(svg);
    state.status='ready';state.district=scene.district;state.seed=scene.sceneSeed;
    state.files=entry.files;state.artCount=entry.art.keys.length;state.objects=scene.objects.length;
    state.atlasBytes=entry.atlasBytes;state.peakArtBytes=entry.peakArtBytes;
    sync();
  }
  async function getManifest(signal){
    if(manifest)return manifest;
    const r=await fetch(new URL('manifest.json',source),{signal});
    if(!r.ok)throw Error('MANIFEST');
    const data=await r.json();
    if(data.schemaVersion!==1||!data.assets)throw Error('MANIFEST');
    if(signal.aborted)throw Error('STALE');
    return manifest=data;
  }
  async function prepare(key,req,api,map,signal){
    engine??=engineFor(api,state.backend);
    state.requests++;
    const [scene,data]=await Promise.all([engine.generate(req),getManifest(signal)]);
    if(signal.aborted)throw Error('STALE');
    const catalog=data.assets;
    const art=plan(scene,map,catalog,api.reservations(req.input));
    const loaded=await pictures(art,data,signal);
    return {key,scene,map,art,catalog,...loaded};
  }
  async function refresh(){
    const n=++ticket;
    detach();
    const svg=main.querySelector('svg.map'),value=readRun();
    state.status='svg';delete state.reason;
    if(!svg||value?.rulesetVersion!==3||!profiles[value.mission?.district?.id]){
      clear();return;
    }
    state.status='pending';
    try{
      // Leave the first paint to the interactive SVG before the first engine import.
      if(!engine){
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        if(n!==ticket||!svg.isConnected)return;
        state.firstImportAt??=performance.now();
      }
      const api=await import('./city-engine/scene.mjs');
      const req=withDensity(await api.makeRequest(value,n));
      if(n!==ticket)return;
      const key=[req.schemaVersion,req.generatorVersion,req.sceneSeed,req.candidateCount||0].join('/');
      if(cache?.key!==key){
        if(pending?.key!==key){
          clear();controller=new AbortController();
          const abort=controller,timer=setTimeout(()=>abort.abort(),5900);
          const promise=prepare(key,req,api,value.map,abort.signal).finally(()=>clearTimeout(timer));
          pending={key,promise};
        }
        const entry=await pending.promise;
        if(n!==ticket||!svg.isConnected){state.skipped++;return}
        cache=entry;pending=null;
      }else state.hits++;
      mount(svg,cache);
    }catch(e){if(n===ticket)fallback(e)}
  }
  const board=new MutationObserver(refresh);
  board.observe(main,{childList:true});
  const theme=new MutationObserver(sync);
  theme.observe(document.body,{attributes:true,attributeFilter:['class']});
  function dispose(){
    if(disposed)return;
    disposed=true;++ticket;
    board.disconnect();theme.disconnect();detach();clear();engine?.stop();
    window.removeEventListener('resize',sync);
    window.removeEventListener('pagehide',leave);
    state.status='disposed';
  }
  window.addEventListener('resize',sync);
  function leave(e){if(!e.persisted)dispose()}
  window.addEventListener('pagehide',leave);
  refresh();
  return {state,dispose,get scene(){return active?.entry.scene},get art(){return active?.entry.art}};
}
if(typeof window!=='undefined')window.InfinityCity=install(()=>typeof run==='undefined'?null:run);
