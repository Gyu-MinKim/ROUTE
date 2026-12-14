import {layout} from './layout.mjs'

const version = {schemaVersion:2,generatorVersion:'city-v3'}
const kinds = {central:'grid',waterfront:'river',mountain:'ridge',industrial:'rail',canal:'canal',underground:'platform'}
const districts=Object.keys(kinds)
const assets = ['LANDMARK_01','HOUSE_01','SHOP_01','NATURE_01']
const protection = {marker:38,labelUnit:23,line:24,cross:36}
const numeric = (a,b) => a.id-b.id
const byId = (a,b) => a.id<b.id?-1:a.id>b.id?1:0
const int = (x,max=0x7fffffff) => Number.isInteger(x)&&x>=0&&x<=max

function check(condition,reason='INVALID_INPUT'){
  if(!condition) throw Error(reason)
}

export function initMessage(backend='js'){
  check(backend==='js'||backend==='wasm')
  return {type:'init',...version,backend,assets:[...assets],protection:{...protection}}
}

export async function seedFor(input){
  const bytes=new TextEncoder().encode(JSON.stringify(input))
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
}

export async function makeRequest(run,requestId){
  const {map,mission:m}=run
  const d=m.district
  const input=['city-v1',run.rulesetVersion,run.stage,d.id,d.axis,d.split,map.width,map.height,
    [...map.nodes].sort(numeric).map(n=>[n.id,n.name,n.x,n.y]),
    [...map.edges].sort(numeric).map(e=>[e.id,e.a,e.b,e.kind??null,e.walk>0,e.bus>0,e.subway>0]),
    m.start,m.dest,m.mandatoryVia??null,m.optionalVia??null,m.exploration?.node??null,
    [...(m.facilities??[])].sort(byId).map(f=>[f.id,f.node,f.kind]),
    m.closed??null,[...(m.event?.edgeIds??[])].sort((a,b)=>a-b)]
  validate(input)
  check(Number.isSafeInteger(requestId)&&requestId>0)
  return {type:'generateScene',requestId,...version,sceneSeed:await seedFor(input),input}
}

function validate(a){
  const [tag,rules,stage,d,axis,split,w,h,nodes,edges,start,dest,via,opt,site,facilities,closed,events]=a
  check(a.length===18&&tag==='city-v1'&&rules===3&&int(stage)&&stage>0&&typeof d==='string')
  check(int(w,2048)&&int(h,2048)&&w>=100&&h>=100&&['x','y'].includes(axis)&&Number.isFinite(split))
  check(nodes.length>=1&&nodes.length<=64&&edges.length<=256&&facilities.length<=64&&events.length<=256)
  const ids=new Set(),links=new Set()
  for(const [id,name,x,y] of nodes){
    check(int(id)&&!ids.has(id)&&typeof name==='string'&&name.length<=128&&int(x,w)&&int(y,h))
    ids.add(id)
  }
  for(const [id,x,y,kind,...modes] of edges){
    check(int(id)&&!links.has(id)&&ids.has(x)&&ids.has(y)&&x!==y&&(kind===null||typeof kind==='string'))
    check(modes.length===3&&modes.every(m=>typeof m==='boolean'))
    links.add(id)
  }
  check(ids.has(start)&&ids.has(dest)&&[via,opt,site].every(id=>id===null||ids.has(id)))
  check((closed===null||links.has(closed))&&events.every(id=>links.has(id)))
  const seen=new Set()
  for(const [id,node,kind] of facilities){
    check(typeof id==='string'&&!seen.has(id)&&ids.has(node)&&typeof kind==='string')
    seen.add(id)
  }
}

// A zero pad represents a rectangle. Other records are padded line segments.
export function reservations(input,whole=false){
  const [,,,,axis,,,,nodes,edges,,dest,via,opt,site,facilities,closed,events]=input
  const obstacles=[]
  const box=(l,t,r,b)=>obstacles.push([l,t,r,b,0])
  const coords=new Map()
  for(const [id,name,x,y] of nodes){
    coords.set(id,[x,y])
    const label=protection.labelUnit*[...name].length+8
    if(whole){
      const r=Math.max(90,label)
      box(x-r,y-85,x+Math.max(r,id===dest&&axis==='y'?100:0),y+88)
      continue
    }
    const radius=id===(via??opt)?46:protection.marker
    box(x-radius,y-radius,x+radius,y+radius)
    box(x-label,y+16,x+label,y+88)
    if(id===dest){
      const dx=axis==='y'?38:0,dy=axis==='y'?30:0
      box(x+dx-6,y+dy-85,x+dx+54,y+dy-20)
    }
    if(id===site)box(x-80,y-85,x-4,y-4)
    if(facilities.some(f=>f[1]===id)){
      const fx=x+(id===site?50:-50)
      box(fx-36,y-54,fx+36,y+22)
    }
  }
  for(const [id,a,b] of edges){
    const [x,y]=coords.get(a),[u,v]=coords.get(b)
    obstacles.push([x,y,u,v,protection.line])
    if(id===closed||events.includes(id)){
      const cx=(x+u)/2,cy=(y+v)/2,r=protection.cross
      box(Math.floor(cx-r),Math.floor(cy-r),Math.ceil(cx+r),Math.ceil(cy+r))
    }
  }
  return obstacles
}

export function pack(req,whole=false){
  check(req.type==='generateScene'&&req.generatorVersion===version.generatorVersion&&
    req.schemaVersion===version.schemaVersion,'VERSION')
  check(Number.isSafeInteger(req.requestId)&&req.requestId>0&&/^[a-f0-9]{64}$/.test(req.sceneSeed))
  validate(req.input)
  const [,,,district,,,w,h,nodes]=req.input
  const index=districts.indexOf(district)
  check(index>=0,'DISTRICT')
  const vertical=req.input[4]==='x',split=req.input[5]
  check(Number.isInteger(split)&&split>=48&&split<=(vertical?w:h)-48)
  const count=req.candidateCount??Math.ceil(w*h/2500)
  check(int(count,5000),'BUDGET')
  const areas=reservations(req.input,whole)
  const words=req.sceneSeed.match(/.{8}/g).map(s=>parseInt(s,16))
  // Independent, non-zero xorshift streams for roads, lots and decorations.
  const seeds=[words[0]^words[3]^words[6],words[1]^words[4]^words[7],words[2]^words[5]]
  return Int32Array.from([w,h,count,...seeds.map(x=>x||1),nodes.length,areas.length,
    ...nodes.flatMap(([id,,x,y])=>[id,x,y]),...areas.flat(),index,Number(vertical),split,words[7]||1])
}

export function header(req){
  return {type:'sceneReady',requestId:req.requestId,...version,sceneSeed:req.sceneSeed}
}

export function decodeScene(data,req){
  for(const [key,value] of Object.entries(header(req)))check(data[key]===value,'STALE')
  const {buffer}=data
  check(buffer instanceof ArrayBuffer&&buffer.byteLength%4===0,'BUFFER')
  const a=new Int32Array(buffer)
  const [attempted,retries,checks,missingLandmarks,nr,nl,placed]=a
  const [,,,,,,width,height,nodes]=req.input
  const count=req.candidateCount??Math.ceil(width*height/2500)
  check(a.length===60+5*nr+5*nl+7*placed&&int(nr,128)&&int(nl,4225)&&int(placed,count+nodes.length)&&
    attempted===count+nodes.length&&int(missingLandmarks,nodes.length)&&int(retries)&&int(checks),'LENGTH')
  let p=60
  const roads=[],lots=[],objects=[]
  for(let i=0;i<nr;i++){
    const x=a[p++],y=a[p++],u=a[p++],v=a[p++],w=a[p++]
    check(int(x,width)&&int(u,width)&&int(y,height)&&int(v,height)&&w>0&&w<=20,'ROAD')
    roads.push({points:[[x,y],[u,v]],width:w})
  }
  for(let i=0;i<nl;i++){
    const x=a[p++],y=a[p++],w=a[p++],h=a[p++],zone=a[p++]
    check(x>=0&&y>=0&&w>0&&h>0&&x+w<=width&&y+h<=height&&int(zone,1),'LOT')
    lots.push({x,y,width:w,height:h,zone:zone?'commercial':'residential'})
  }
  const stations=new Set(nodes.map(n=>n[0]))
  let last=-1
  for(let i=0;i<placed;i++){
    const objectId=a[p++],asset=a[p++],x=a[p++],y=a[p++],w=a[p++],h=a[p++],id=a[p++]
    check(objectId>last&&objectId<attempted&&int(asset,3)&&w>0&&h>0&&x>=w/2&&x+w/2<=width&&y>=h&&y<=height,'OBJECT')
    check(asset===0?stations.delete(id):id===-1,'STATION')
    last=objectId
    objects.push({objectId,assetId:assets[asset],x,y,width:w,height:h,rotationDeg:0,
      layer:asset===3?'nature':'buildings',stationId:id===-1?null:id})
  }
  check(stations.size===missingLandmarks,'MISSING')
  objects.sort((a,b)=>Number(a.layer==='nature')-Number(b.layer==='nature')||a.y-b.y||a.objectId-b.objectId)
  const geography=terrainFor(req.input,a.subarray(7,60),lots)
  const {axis,split,terrain}=geography
  const clipped=terrain.halfWidth?clipRoads(roads,axis,split,terrain.reserve):roads
  return {...header(req),width,height,...geography,roads:clipped,lots,objects,stats:{attempted,placed,retries,omitted:attempted-placed,missingLandmarks,checks}}
}

export function generateJS(req){
  return decodeScene({...header(req),buffer:layout(pack(req)).buffer},req)
}

// A board has exactly one split axis. All terrain is built in local coordinates
// (across the split, along it), then mapped back to the server's world space.
const motifs={
  central:['plaza','garden','promenade'],
  mountain:['crest','saddle','foothills'],
  industrial:['siding','yard','freight'],
  underground:['arcade','concourse','interchange'],
  waterfront:['channel','island','fork','coast'],
  canal:['channel','island','fork','coast']
}
function terrainFor(input,profile,lots){
  const [,,,district,axis,split,w,h,nodes,edges]=input
  const [halfWidth,code,accent]=profile
  const variant=motifs[district][code]
  const reserve=[0,38,32,17,27,19][districts.indexOf(district)]
  check(variant&&int(accent,65535)&&halfWidth===[0,28,21,14,24,16][districts.indexOf(district)],'TERRAIN')
  const vertical=axis==='x',across=vertical?w:h,along=vertical?h:w
  const point=(u,v)=>vertical?[u,v]:[v,u]
  const wet=district==='waterfront'||district==='canal'
  const coords=new Map(nodes.map(([id,,x,y])=>[id,vertical?[x,y]:[y,x]]))
  const crossings=[]
  for(const [edgeId,a,b,kind] of edges){
    if(kind==='secret')continue
    const [u,v]=coords.get(a),[s,t]=coords.get(b)
    if((u<split)===(s<split))continue
    const at=pos=>point(pos,Math.round(v+(pos-u)*(t-v)/(s-u)))
    const [x,y]=at(split)
    const reach=reserve||16,dir=Math.sign(s-u)
    const span=pos=>at(Math.max(Math.min(u,s),Math.min(Math.max(u,s),pos)))
    const points=[span(split-dir*reach),span(split+dir*reach)]
    crossings.push({edgeId,kind,points,width:kind==='bridge'?24:kind==='gate'?22:16,x,y})
  }
  const bridges=wet?crossings.filter(c=>c.kind==='bridge'):[]
  const lines=[],patches=[],islands=[]
  const add=(kind,points,width)=>lines.push({kind,points,width})
  const patch=(kind,points)=>patches.push({kind,points})
  const count=24
  const knots=Array.from({length:count+1},(_,i)=>Math.floor(along*i/count))
  const clearance=v=>crossings.reduce((d,c)=>Math.min(d,Math.abs((vertical?c.y:c.x)-v)),along)
  const values=knots.map((v,i)=>{
    let u=profile[3+i*2],r=profile[4+i*2]
    check(Math.abs(u-split)<=9&&r>=0&&r<=halfWidth,'TERRAIN')
    if(!halfWidth)return {u:split,v,r:0}
    if(wet){
      // Pin engineered spans to the server's actual centerline.
      if(clearance(v)<35+Math.ceil(along/count)){u=split;r=halfWidth}
      else if(variant==='coast'){
        u=split+Math.sign(u-split)*(Math.abs(u-split)+3)
      }else if(variant==='island'||variant==='fork')r=reserve-3
    }else if(district==='mountain'){
      if(variant==='saddle')r=clearance(v)<48?9:25
      if(variant==='foothills')r=i%4<2?12:24
    }
    r=Math.min(r,reserve-2-Math.abs(u-split))
    check(r>=6,'TERRAIN')
    return {u,v,r}
  })
  const spine=values.map(({u,v})=>point(u,v))
  const banks=halfWidth?[-1,1].map(side=>values.map(({u,v,r})=>point(u+side*r,v))):[]
  const terrain={kind:kinds[district],spine,halfWidth,banks,reserve,variant,lines,patches,islands}
  const ground=wet?[
    [point(0,0),...banks[0],point(0,along)],
    [point(across,0),point(across,along),...[...banks[1]].reverse()]
  ]:[[[0,0],[w,0],[w,h],[0,h]]]
  const water=[]
  if(wet){
    // Two monotone water ribbons, sharing a seam wherever the divider vanishes.
    const widths=knots.map(()=>0)
    if(variant==='fork'){
      const reverse=clearance(along)>clearance(0)
      const base=reverse?along:0
      const length=Math.max(28,clearance(base)-37)
      for(let i=0;i<=count;i++){
        const d=Math.abs(knots[i]-base)
        if(d<length)widths[i]=Math.max(4,Math.round(12*(length-d)/length))
      }
    }
    if(variant==='island'||variant==='coast'){
      const choices=knots.map((v,i)=>({i,v,d:Math.min(clearance(v)-28,v,along-v)}))
        .filter(({i})=>i>=1&&i<count).sort((a,b)=>b.d-a.d||a.i-b.i)
      const first=choices[0]
      const second=choices.find(c=>c.d>along/count&&Math.abs(c.i-first.i)>4)
      for(const c of [first,...(variant==='coast'&&second?[second]:[])]){
        const span=Math.max(1,Math.min(variant==='coast'?2:4,Math.floor(c.d*count/along)))
        for(let j=1-span;j<span;j++){
          const k=c.i+j
          widths[k]=Math.min(values[k].r-7,Math.round((variant==='coast'?7:11)*(1-Math.abs(j)/span)))
        }
      }
    }
    if(widths.some(Boolean)){
      const inner=[-1,1].map(side=>values.map(({u,v},i)=>point(u+side*widths[i],v)))
      for(let side=0;side<2;side++){
        water.push([...banks[side],...[...inner[side]].reverse()])
      }
      for(let i=0;i<=count;){
        if(!widths[i]){i++;continue}
        const start=i
        while(widths[i])i++
        const a=Math.max(0,start-1),b=Math.min(count,i)
        const divider=[...inner[0].slice(a,b+1),...inner[1].slice(start,i).reverse()]
        ground.push(divider)
        if(start===0||i>count)patch('shore',divider)
        else islands.push(divider)
        for(const side of [-1,1]){
          add('channel',values.slice(a,b+1).map(({u,v,r},j)=>
            point(u+side*Math.floor((r+widths[a+j])/2),v)),2)
        }
      }
    }else water.push([...banks[0],...[...banks[1]].reverse()])
  }else if(district==='central'){
    urbanPatches(input,lots,variant,accent,patch,add)
  }else if(district==='mountain'){
    const levels=variant==='crest'?[-3,-1,1,3]:[-2,0,2]
    for(const level of levels)add('contour',values.map(({u,v,r})=>point(u+Math.trunc(level*r/4),v)),2)
    for(let i=2+(accent%3);i<count;i+=variant==='foothills'?3:5){
      const {u,v,r}=values[i]
      if(clearance(v)>36)patch('rock',[point(u-r+2,v+6),point(u,v-13),point(u+r-2,v+6),point(u,v+12)])
    }
  }else{
    const industrial=district==='industrial'
    const tracks=code===0?[-6,6]:code===1?[0]:[-9,0,9]
    for(const off of tracks){
      add('track',values.map(({u,v},i)=>point(u+((i+accent)%12<3&&code===0?0:off),v)),2)
    }
    for(let i=1+(accent%3);i<count;i+=code===2?4:6){
      const {v}=values[i]
      const dy=Math.min(20,Math.floor(clearance(v)-28),v,along-v)
      if(dy<6)continue
      const l=split-halfWidth+1,r=split+halfWidth-1
      patch(industrial?'yard':'platform',[point(l,v-dy),point(r,v-dy),point(r,v+dy),point(l,v+dy)])
    }
  }
  return {district,districtId:district,axis,split,ground,water,terrain,crossings,bridges}
}
// Decorative streets terminate at the reserved strip, independently of game edges.
function clipRoads(roads,axis,split,reserve){
  const i=axis==='x'?0:1
  return roads.flatMap(({points:[a,b],width})=>{
    if(a[i]===b[i])return Math.abs(a[i]-split)>reserve+width/2?[{points:[a,b],width}]:[]
    const end=a.slice(),start=b.slice()
    end[i]=split-reserve
    start[i]=split+reserve
    return [{points:[a,end],width},{points:[start,b],width}]
  })
}

// Ground paint only. Fit each footprint inside one lot and away from
// protected glyphs and the full width of every possible transit line.
function urbanPatches(input,lots,variant,accent,patch,add){
  const boxes=reservations(input)
  const clear=(x,y,dx,dy)=>boxes.every(([a,b,c,d,p])=>{
    if(x+dx<Math.min(a,c)-p||x-dx>Math.max(a,c)+p||
       y+dy<Math.min(b,d)-p||y-dy>Math.max(b,d)+p)return true
    if(!p)return false
    const u=c-a,v=d-b
    const gap=Math.abs(u*(y-b)-v*(x-a))-Math.abs(u)*dy-Math.abs(v)*dx
    return gap>0&&gap*gap>p*p*(u*u+v*v)
  })
  for(let j=0;j<lots.length;j++){
    const lot=lots[(accent+j)%lots.length]
    const x0=lot.x+Math.floor(lot.width/2),y0=lot.y+Math.floor(lot.height/2)
    choose:for(const size of [38,32,24,16,10]){
      const dx=variant==='promenade'?size+12:size
      const dy=variant==='plaza'?size:variant==='garden'?size-4:8
      for(const [ox,oy] of [[0,0],[24,0],[-24,0],[0,28],[0,-28],[44,28],[-44,-28]]){
        const x=x0+ox,y=y0+oy
        if(x-dx<=lot.x||x+dx>=lot.x+lot.width||y-dy<=lot.y||y+dy>=lot.y+lot.height||!clear(x,y,dx,dy))continue
        const k=variant==='garden'?Math.floor(dy/2):3
        patch(variant,[[x-dx+k,y-dy],[x+dx-k,y-dy],[x+dx,y-dy+k],[x+dx,y+dy-k],
          [x+dx-k,y+dy],[x-dx+k,y+dy],[x-dx,y+dy-k],[x-dx,y-dy+k]])
        if(variant!=='plaza')add('walk',[[x-dx+3,y],[x+dx-3,y]],3)
        if(variant==='garden')add('walk',[[x,y-dy+3],[x,y+dy-3]],2)
        break choose
      }
    }
  }
}
