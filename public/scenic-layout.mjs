// SVG routes, painted roads and terrain share the same CSS-independent world.
const motifs={
  central:['plaza','garden','promenade'], mountain:['crest','saddle','foothills'],
  industrial:['siding','yard','freight'], underground:['arcade','concourse','interchange'],
  waterfront:['channel','island','fork','coast'], canal:['channel','island','fork','coast']
}
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
const xy=p=>[p.x,p.y]
const mix=(a,b,t)=>a+(b-a)*t
const rotate=(x,k)=>(x>>>k)|(x<<(32-k))

// city-v3 uses the last word of SHA-256. WebCrypto is asynchronous, but
// both the first paint and synchronous resizes need the very same motif.
const rounds=new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
])
function sceneSeed({map,mission:m,rulesetVersion,stage}){
  const d=m.district, numeric=(a,b)=>a.id-b.id
  const input=['city-v1',rulesetVersion,m.artworkStage??stage,d.id,d.axis,d.split,map.width,map.height,
    [...map.nodes].sort(numeric).map(n=>[n.id,n.name,n.x,n.y]),
    [...map.edges].sort(numeric).map(e=>[e.id,e.a,e.b,e.kind??null,e.walk>0,e.bus>0,e.subway>0]),
    m.start,m.dest,m.mandatoryVia??null,m.optionalVia??null,m.exploration?.node??null,
    [...(m.facilities??[])].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(f=>[f.id,f.node,f.kind]),
    m.closed??null,[...(m.event?.edgeIds??[])].sort((a,b)=>a-b)]
  const bytes=new TextEncoder().encode(JSON.stringify(input))
  const data=new Uint8Array(Math.ceil((bytes.length+9)/64)*64)
  const view=new DataView(data.buffer)
  data.set(bytes)
  data[bytes.length]=128
  view.setUint32(data.length-4,8*bytes.length)
  const hash=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19])
  const words=new Uint32Array(64)
  for(let offset=0;offset<data.length;offset+=64){
    for(let i=0;i<16;i++)words[i]=view.getUint32(offset+4*i)
    for(let i=16;i<64;i++){
      const x=words[i-15],y=words[i-2]
      words[i]=words[i-16]+(rotate(x,7)^rotate(x,18)^(x>>>3))+words[i-7]+(rotate(y,17)^rotate(y,19)^(y>>>10))
    }
    let [a,b,c,d,e,f,g,h]=hash
    for(let i=0;i<64;i++){
      const t=h+(rotate(e,6)^rotate(e,11)^rotate(e,25))+((e&f)^(~e&g))+rounds[i]+words[i]
      const u=(rotate(a,2)^rotate(a,13)^rotate(a,22))+((a&b)^(b&c)^(a&c))
      h=g;g=f;f=e;e=(d+t)|0;d=c;c=b;b=a;a=(t+u)|0
    }
    const block=[a,b,c,d,e,f,g,h]
    for(let i=0;i<8;i++)hash[i]+=block[i]
  }
  return hash[7]||1
}

function cubic(a,b,c,d){
  // The derivative is a convex combination of three control differences.
  const gap=(p,q)=>Math.hypot(q[0]-p[0],q[1]-p[1])
  const steps=Math.ceil(3*Math.max(gap(a,b),gap(b,c),gap(c,d))/4.95)
  const points=[a]
  for(let i=1;i<steps;i++){
    const t=i/steps,r=1-t,k=r*r*r,l=3*r*r*t,m=3*r*t*t,n=t*t*t
    points.push([a[0]*k+b[0]*l+c[0]*m+d[0]*n,a[1]*k+b[1]*l+c[1]*m+d[1]*n])
  }
  points.push(d)
  return {d:'M'+a+' C'+b+' '+c+' '+d,points}
}

// The design origin fixes the pose of each district. Other rolls rotate
// the banks independently, and slide the bend of the river between them.
const origins={waterfront:0x20430c40,mountain:0x3189fa51,canal:0x84d560fd,
  industrial:0x09a9dbae,underground:0xe5877850,central:0}
function pose(seed,district){
  const a=seed^origins[district]
  const wave=k=>Math.sin((a>>>k&255)*Math.PI/128)
  return [wave(0),wave(8),wave(16),wave(24)]
}

// The source axis describes the split, not a fixed screen direction. Group
// slight survey offsets before transposing the two sides onto the scene.
function survey(run){
  const {axis,split}=run.mission.district
  const along=axis==='x'?'y':'x'
  const groups=[]
  const nodes=run.map.nodes.map(n=>({...n,side:n[axis]<split?-1:1}))
  for(const p of [...nodes].sort((p,q)=>p[along]-q[along])){
    if(!groups.length||p[along]-groups.at(-1)[0][along]>48)groups.push([])
    groups.at(-1).push(p)
  }
  const banks=[-1,1].map(side=>groups.map((g,col)=>{
    const stops=g.filter(n=>n.side===side).sort((a,b)=>(a[axis]-b[axis])*side)
    stops.forEach((p,row)=>{p.col=col;p.row=row})
    return stops
  }))
  return {nodes,banks}
}

// Lateral change per terrace. Industrial yards climb perpendicular to the
// tracks, canal fields follow the levee and the metro is built in offsets.
const pitch={industrial:.143,canal:-.136,waterfront:-.086,mountain:.09,central:-.032,underground:0}
function parcels(banks,g,roll){
  const {w,h,top,shore,half,district}=g
  const gap=Math.max(60,top*.762)
  for(const cols of banks){
    const side=cols[0][0].side
    const edge=side<0?-top-Math.max(43,top*.42):h-Math.max(44,top*.46)
    const lean=side<0?roll[1]:roll[2],stagger=side<0?roll[2]:roll[3]
    const tall=cols.some(c=>c.length>2)
    for(const [i,col] of cols.entries()){
      const t=i/(cols.length-1),v=2*t-1
      const phase=stagger*2.6+side*1.1+i*2.2
      const bend=Math.sin(phase*.8+stagger*2.5)
      const offset=lean*.058+Math.cos(i*1.7+stagger)*.043
      const center=.5+(cols.length===3?.302:.338)*v+offset
      const shear=side*(pitch[district]+lean*.134)-.042*bend
      const lateral=u=>{
        const a=(u-.5)*shear+.042*Math.sin(phase+u*4.6)
        const step=.75/(cols.length-1)
        const span=(step-Math.max(.068,gap/w))*.5
        const x=.125+i*step
        const l=Math.max(.095,x-span),r=Math.min(.905,x+span)
        return w*clamp(center+a,l,r)
      }
      const start=side*shore(lateral(0))+half
      const reach=gap*(col.length-1)
      const low=clamp(start+30+(tall?22:44)*(1+Math.cos(phase))+14*(1+lean*side*v),start+26,edge-reach)
      const high=clamp(edge-5-(tall?36:56)*(1+Math.sin(phase+lean*1.8)),low+reach,edge)
      for(const [j,n] of col.entries()){
        const u=j===0?0:col.length===2?(tall?.72:1):j===1 ? .5+.215*Math.cos(phase):1
        n.x=lateral(u)
        const prev=col[j-1]
        const base=Math.max(prev?side*prev.y+gap:low,side*shore(n.x)+half+24)
        n.y=side*clamp(mix(low,high,u),base,edge-gap*(col.length-1-j))
      }
    }
  }
}

function corners(a,b,g,turn){
  const {district,shore,half,w}=g
  const dx=b.x-a.x,dy=b.y-a.y
  const point=(t,u=t)=>[a.x+t*dx,a.y+u*dy]
  const cross=a.side!==b.side
  const row=a.row===b.row,col=a.col===b.col
  const size=Math.hypot(dx*390/w,dy)||1
  const bend=(t,amount)=>[a.x+t*dx-amount*dy/size,a.y+t*dy+amount*dx*390/w/size]
  if(cross){
    if(!col)return []
    // Leave an uninterrupted bridge deck between the two approaches.
    const slant=(shore(a.x+10)-shore(a.x-10))/20
    const shift=clamp(slant*(half+16),-28,28)*a.side
    return [[mix(a.x,b.x,.48)+shift,shore(a.x)+a.side*(half+12)],
            [mix(a.x,b.x,.52)-shift,shore(b.x)-a.side*(half+12)]]
  }
  if(row&&!a.row){
    const follow=t=>{
      const x=a.x+t*dx
      const offset=mix(a.y-shore(a.x),b.y-shore(b.x),t)
      return [x,shore(x)+offset+a.side*turn*7]
    }
    return [follow(.32),follow(.72)]
  }
  if(district==='underground'){
    const t=clamp(.44+turn*.19,.25,.75)
    return Math.abs(dx)>Math.abs(dy)?[point(t,0),point(t+.21,1)]:[point(0,t),point(1,t+.21)]
  }
  if(district==='industrial'){
    if(!row&&!col)return [point(.53,.32)]
    return row?[point(.65,.55)]:[bend(.33,turn*21),bend(.52,turn*19)]
  }
  if(district==='central'){
    if(!row&&!col)return [point(.35,.48)]
    return row?[point(.41,.07),point(.47,.89)]:[point(.08,.55),point(.96,.61)]
  }
  if(district==='mountain'){
    const r=turn*Math.min(33,size*.21)
    return [bend(.28,r),bend(.61,-r*.65),bend(.84,r*.2)]
  }
  if(district==='canal')return col?[point(.14,.4),point(.87,.61)]:[point(.56,.4)]
  return [bend(.38,turn*20),bend(.71,turn*9)]
}

// Compare the turn skeletons first. A station is a junction, but its
// outgoing streets should diverge before the first bend.
function conflict(points,other){
  let cost=0
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],dx=points[i][0]-x,dy=points[i][1]-y
    for(let j=1;j<other.length;j++){
      const a=other[j-1],b=other[j]
      const u=a[0]-x,v=a[1]-y,du=b[0]-a[0],dv=b[1]-a[1]
      const det=dx*dv-dy*du
      const shared=(u===0&&v===0)||(u===dx&&v===dy)||(b[0]===x&&b[1]===y)||(b[0]===x+dx&&b[1]===y+dy)
      if(shared){
        const direction=(u===0&&v===0)||(b[0]===x+dx&&b[1]===y+dy)?1:-1
        const cos=(dx*du+dy*dv)*direction/(Math.hypot(dx,dy)*Math.hypot(du,dv)||1)
        if(cos>.945)cost+=25+(cos-.945)*1200
      }else if(Math.abs(det)>.01){
        const m=(u*dv-v*du)/det,n=(u*dy-v*dx)/det
        if(m>1e-5&&m<.99999&&n>1e-5&&n<.99999)cost+=500
      }
    }
  }
  return cost
}

function avenue(a,b,g,id,network){
  const {nodes,half,shore,w,h,top,district,seed}=g
  const side=a.side,cross=side!==b.side
  const radius=plans[district].radius
  const turn=Math.sin(seed%157+id*3.7)
  const shape=corners(a,b,g,turn)
  const others=nodes.filter(n=>n!==a&&n!==b&&(cross||n.side===side))
  let best=Infinity,path,chosen
  // Check the intended turns first. If a diagonal approaches an unrelated
  // station, move its elbow to the clear side without moving either end.
  for(let pass=0;pass<6;pass++){
    let turns=shape
    if(pass===1)turns=[]
    if(pass>=2){
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1
      const shift=[0,0,25,-25,51,-51][pass]
      turns=[[mix(a.x,b.x,.5)-dy/len*shift,mix(a.y,b.y,.5)+dx/len*shift]]
    }
    for(const q of turns){
      q[0]=clamp(q[0],19,w-19)
      q[1]=clamp(q[1],top+12,h-20)
      if(!cross)q[1]=side*Math.max(side*q[1],side*shore(q[0])+half+20)
    }
    const knots=[xy(a),...turns,xy(b)]
    let cost=pass,changes=0,previous=side
    for(const prev of network)cost+=conflict(knots,prev)
    if(cost>=best)continue
    const road=street(knots,radius)
    let bank=Infinity,closest=Infinity
    for(const [x,y] of road.points){
      const delta=y-shore(x)
      if(cross){
        const sign=delta<0?-1:1
        if(sign!==previous)changes++
        previous=sign
      }else bank=Math.min(bank,delta*side-half)
      for(const n of others){
        if(Math.abs(n.x-x)>30||Math.abs(n.y-y)>30)continue
        closest=Math.min(closest,(x-n.x)**2+(y-n.y)**2)
      }
    }
    if(cross&&changes!==1)cost+=1e6
    if(bank<15)cost+=5000*(15-bank)
    if(closest<28**2)cost+=1000*(28-Math.sqrt(closest))
    if(cost<best){best=cost;path=road;chosen=knots}
    if(cost===pass)break
  }
  if(best>150)g.penalty+=best
  network.push(chosen)
  return {...path,cross}
}

function branches(g,banks){
  const {shore,half,w,h,district,seed}=g
  const streets=[]
  for(const cols of banks){
    const sign=cols[0][0].side
    for(const [index,col] of cols.entries()){
      const end=col.at(-1),outer=index===0||index===cols.length-1
      const flank=index===0?-1:1
      const lean=Math.sin(seed%109+index*5+sign*2)
      const limit=sign<0?-40:h+40
      const width=6+((seed+index+sign)%5)
      if(!outer||lean>.15){
        const x=end.x+(district==='canal'?-36:district==='industrial'?44:lean*35)*sign
        streets.push({...street([xy(end),[x,mix(end.y,limit,.46)],[x+lean*18,limit]],plans[district].radius),width})
      }
      if(outer){
        const n=col[lean<-.3?col.length-1:0]
        const x=flank<0?-35:w+35
        const points=[xy(n)]
        for(const t of [.54,1]){
          const u=mix(n.x,x,t)
          points.push([u,sign*Math.max(sign*n.y+lean*27*t,sign*shore(u)+half+25)])
        }
        streets.push({...street(points,plans[district].radius),width:6+index})
      }
    }
  }
  return streets
}

// Label rectangles match the responsive SVG type and the feature badges.
// Query only the nearby path samples, then try more distant anchors if every
// preferred location covers part of a rail.
function labels(nodes,edges,w,h,top,s,mission,reserveBadge=false){
  const unit=clamp(12/s,14,30)/14,mark=clamp(.76/s,1,1.85)
  const side=12/s,bottom=h-16/s
  const {dest,facilities=[],exploration,mandatoryVia,optionalVia}=mission
  const tags=new Set([exploration?.node,mandatoryVia,optionalVia,...facilities.map(f=>f.node)])
  const boxes=[]
  let penalty=0
  const goal=nodes.find(n=>n.id===dest)
  const points=edges.flatMap(e=>e.points)
  const byRisk=[...nodes].sort((a,b)=>Number(b.id===dest)-Number(a.id===dest)||b.name.length-a.name.length||a.id-b.id)
  for(const n of byRisk){
    const a=(mission.stationNames?.[n.id]||n.name).length*7.35*unit+2,b=10*unit
    const u=a+16*unit,v=26*unit
    const range=118*unit
    const near=points.filter(p=>Math.abs(p[0]-n.x)<range&&Math.abs(p[1]-n.y)<range)
    let best=Infinity
    function test(dx,dy){
      const x=n.x+dx,y=n.y+dy
      if(x-a<side||x+a>w-side||y-b<top||y+b>bottom)return
      let score=Math.hypot(dx,dy)*.05
      if(score>=best)return
      if(x+a>goal.x-4*mark&&x-a<goal.x+22*mark&&y+b>goal.y-31*mark&&y-b<goal.y-7*mark)score+=1e6
      for(const p of nodes){
        if(score>=best)return
        if(Math.abs(x-p.x)>a+24*mark||Math.abs(y-p.y)>b+24*mark)continue
        const dist=(cx,cy)=>Math.max(0,Math.abs(x-cx)-a)**2+Math.max(0,Math.abs(y-cy)-b)**2
        if(dist(p.x,p.y)<(13*mark)**2)score+=1e6
        if(tags.has(p.id)){
          const py=n===p?y:p.ly,px=n===p?x:p.lx
          // In the spacious eight-stop designs keep the full badge
          // clearance, even if the UI can tuck it under a right label.
          const right=!reserveBadge&&py===p.y&&px>p.x
          const cx=p.x+12*mark,off=11*mark
          if((right||py===undefined)&&dist(p.x+8*mark,p.y+14*mark)<(8.4*mark)**2||
             (py===undefined||py>p.y)&&dist(cx,p.y-off)<(9*mark)**2||
             (py===undefined||!right&&py<=p.y)&&dist(cx,p.y+off)<(9*mark)**2)score+=1e6
        }
      }
      for(const [l,t,r] of boxes)if(Math.abs(l-x)<r+a+2&&Math.abs(t-y)<2*b+2)score+=1e6
      for(const p of near){
        if(score>=best)return
        const gap=Math.max(Math.abs(p[0]-x)-a,Math.abs(p[1]-y)-b)
        if(gap<7)score+=(7-gap)**2+(gap<2?1000:0)
      }
      if(score<best){best=score;n.lx=x;n.ly=y}
    }
    for(const [x,y] of [[0,v],[0,-v],[-u,0],[u,0],[-a,v],[a,v],[-a,-v],[a,-v],[-u,-16*unit],[u,-16*unit],[-u,16*unit],[u,16*unit]])test(x,y)
    if(best>100||nodes.length>8&&best>3){
      for(const factor of [1,1.22,1.5,1.85]){
        for(let j=0;j<32;j++){
          const t=j*Math.PI/16
          test(u*factor*Math.sin(t),v*factor*Math.cos(t))
        }
        if(best<20)break
      }
    }
    if(best>=1000){
      for(let i=0;i<=17&&best>=1000;i++)for(let j=-17;j<=17;j++){
        test(j*4*unit,i*4*unit)
        if(i>0)test(j*4*unit,-i*4*unit)
      }
    }
    boxes.push([n.lx,n.ly,a])
    const gap=Math.hypot(Math.max(0,Math.abs(n.lx-n.x)-a),Math.max(0,Math.abs(n.ly-n.y)-b))
    penalty+=Math.max(0,gap-32*unit)+(best>=1000?best:0)
  }
  return penalty
}

// Survey coordinates use a 390 × 844 drawing board. The street plan is keyed
// to roles (side, column, depth), never to a station name or run identifier.
// Each turn is an intersection, an entrance or a change of grade.
const plans={
  entry:{
    half:26,radius:11,bank:t=>463-75*t+24*Math.sin(6*t+.85),
    stops:[[51,180],[67,351],[65,570],[97,757],[190,123],[170,340],
      [177,513],[182,673],[300,193],[267,288],[303,510],[312,737]],
    turns:{'01':[49,280],'04':[98,132],'05':[133,234,139,300],'15':[121,355],
      '45':[186,242],'48':[227,162],'49':[227,207],'59':[210,310],
      '89':[304,271],'410':[337,126,359,166,359,454],
      '12':[84,401,84,513],'56':[169,391,177,489],'910':[274,361,296,475],
      '23':[44,627,60,691],'26':[115,568],'37':[179,743],
      '67':[163,583],'610':[233,529],'611':[225,641,288,688],
      '711':[246,723],'1011':[338,596,304,656]},
    lanes:[[8,0,-30,187],[7,4,185,45,124,-15],[9,1,-25,350],
      [7,8,360,187],[6,2,-22,575],[7,3,128,810,116,870],
      [8,10,365,517,410,554],[6,11,374,755,406,741]]
  },
  civic:{
    half:33,radius:13,bank:t=>661-113*t+18*Math.sin(6*t-.5),
    stops:[[57,334],[123,221],[242,150],[333,270],[271,428],[132,440],[87,547],[199,739]],
    turns:{'01':[76,237],'12':[211,192],'23':[316,169],'34':[300,294,300,425],
      '05':[35,398,64,447],'45':[196,428],'56':[142,518],'67':[121,615,164,705],
      '47':[278,508,266,664,249,711]},
    lanes:[[9,1,111,154,138,26],[7,2,268,44,322,-20],[9,3,421,223],
      [8,0,-18,325],[6,1,148,293,132,440],[7,3,261,253,150,285],
      [8,4,389,426,426,452],[6,6,15,564,-12,561],[9,7,241,787,249,885],
      [6,7,108,792,26,790,-12,812],[7,4,347,490,416,482]]
  },
  central:{
    half:28,radius:15,bank:t=>512-103*t+28*Math.sin(5*t),
    stops:[[93,369],[128,137],[277,297],[337,211],[80,625],[53,759],[264,511],[316,697]],
    turns:{'01':[100,217],'02':[181,348,179,295],'13':[229,155,231,213],
      '23':[329,293],'12':[175,191,280,192],'45':[114,713],'46':[195,610,209,519],
      '57':[263,749],'67':[266,668],'04':[62,476],'26':[281,416]},
    lanes:[[9,1,35,123,-30,83],[8,0,13,394,-20,462],[6,3,409,211],
      [7,2,351,305,434,288],[6,4,-35,605],[7,6,362,511,422,554],[9,7,398,644]]
  },
  waterfront:{
    half:54,radius:23,bank:t=>327+235*t+47*Math.sin(4.7*t+.45),
    stops:[[164,356],[49,264],[311,387],[249,144],[119,641],[57,513],[292,640],[227,765]],
    turns:{'01':[92,322],'02':[243,363],'03':[170,274,222,235],
      '13':[76,167,168,167],'23':[348,254,302,238,298,159],'12':[145,279,269,300],
      '45':[70,621],'46':[172,677,240,673],'56':[151,561,224,565],
      '57':[31,653,67,745],'67':[262,686,263,767],'47':[191,728],
      '04':[149,479,116,549],'26':[283,495]},
    lanes:[[8,0,136,413],[8,1,-35,226],[9,3,220,68,217,-15],[7,3,373,117,418,67],
      [7,2,402,346],[8,4,117,754,142,857],[7,5,4,492,-31,502],
      [9,6,365,587,435,596],[6,7,224,863]]
  },
  canal:{
    half:37,radius:9,bank:t=>298+300*t+12*Math.sin(5*t+.4),
    stops:[[61,256],[162,123],[315,439],[283,240],[96,465],[55,645],[294,597],[255,763]],
    turns:{'01':[99,199],'02':[212,368],'13':[201,173],'23':[351,356,319,278],
      '12':[178,204,268,285],'45':[35,546],'46':[199,543],'47':[189,616,228,646],
      '57':[139,698,179,697],'67':[336,632],'04':[39,340,57,406],'26':[259,514]},
    lanes:[[8,0,-42,180],[7,1,206,61,209,-18],[6,2,420,510],[7,3,334,177,405,177],
      [8,4,8,399,-21,397],[7,5,-15,739],[6,6,420,688],[6,7,206,833,133,875]]
  },
  mountain:{
    half:43,radius:32,bank:t=>580-268*t+23*Math.sin(10*t-1),
    stops:[[76,427],[81,237],[300,294],[234,124],[123,641],[176,770],[326,472],[270,633]],
    turns:{'01':[25,367,125,314,145,272],'13':[55,154,126,170,156,111],
      '02':[185,393,159,343,195,311,241,318],'12':[194,206,251,249],
      '23':[364,215,302,209,323,145],'45':[45,707,98,759],
      '46':[158,556,203,575,228,523],'47':[175,687,245,700],
      '56':[181,653,252,567],'57':[281,788,315,739],'67':[360,540,305,555],
      '04':[84,492,129,581],'26':[281,327,318,433]},
    lanes:[[6,0,-32,449],[7,1,-21,215],[6,3,269,51,250,-34],[7,2,410,260],
      [7,4,10,643,-18,680],[9,6,413,392],[6,7,360,667,404,625],[6,5,213,867]]
  },
  industrial:{
    half:32,radius:8,bank:t=>525-224*t+5*Math.sin(6*t),
    stops:[[73,393],[145,155],[261,282],[329,142],[124,556],[77,745],[314,456],[233,668]],
    turns:{'01':[31,322,111,277,83,197],'02':[152,351],'03':[188,231,277,190],
      '13':[267,90],'23':[353,222],'45':[92,574,44,688],'46':[223,503],
      '56':[140,646,276,511],'57':[183,692],'67':[355,525,304,554,262,646],
      '04':[96,465],'26':[290,366]},
    lanes:[[9,0,-36,447],[7,1,117,91,153,-20],[7,3,397,105],[8,2,232,217],
      [9,4,26,609,-16,602],[7,5,118,844],[9,6,423,403],[7,7,344,612,413,628]]
  },
  underground:{
    half:35,radius:6,bank:t=>377+108*t-29*Math.sin(4*t),
    stops:[[65,256],[89,127],[214,326],[324,214],[152,492],[75,667],[322,606],[229,748]],
    turns:{'01':[65,175,89,151],'02':[125,256,195,326],'03':[174,214],
      '13':[254,127,324,197],'23':[324,326],'45':[69,492,69,597,107,637],
      '46':[177,526,240,526,278,566],'56':[142,615,199,614,245,646],
      '57':[75,746],'67':[322,707,285,747],'04':[65,351,152,439],
      '26':[214,427,322,518],'06':[154,350,163,387,245,468,270,518]},
    lanes:[[8,0,-19,256],[7,1,89,19],[9,3,402,214],[6,2,214,270],
      [7,4,152,568],[7,5,-24,667],[8,6,420,606],[9,7,229,890]]
  }
}

// Keep long street frontages straight. Only the short turn at a junction
// gets rounded. The SVG path and painter use the same cubic segments.
function street(vertices,radius){
  let p=vertices[0],d='M'+p
  const points=[p]
  function add(a,b,end){
    if(Math.hypot(end[0]-p[0],end[1]-p[1])<1e-7)return
    const segment=cubic(p,a,b,end)
    d+=' C'+a+' '+b+' '+end
    points.push(...segment.points.slice(1))
    p=end
  }
  const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)]
  const line=q=>add(lerp(p,q,1/3),lerp(p,q,2/3),q)
  for(let i=1;i<vertices.length-1;i++){
    const a=vertices[i-1],b=vertices[i],c=vertices[i+1]
    const to=q=>lerp(b,q,Math.min(.42,radius/Math.hypot(q[0]-b[0],q[1]-b[1])))
    const left=to(a),right=to(c)
    line(left)
    add(lerp(left,b,.67),lerp(right,b,.67),right)
  }
  line(vertices.at(-1))
  return {d,points}
}

function neighbourhood(run,nodes,w,h,s,seed,district,variant,vignette=false,entry=false){
  const plan=plans[vignette?'civic':entry?'entry':district],{half,radius}=plan
  const top=Math.min(h*.2,60/s)
  const roll=vignette||entry?[0,0,0,0]:pose(seed,district)
  const X=x=>x*w/390,Y=y=>top+(h-top)*(y-60)/784
  const shore=x=>Y(plan.bank(x/w)+roll[0]*20+roll[2]*17*Math.sin(4*x/w))
  const spine=[]
  for(let x=-60;x<w+65;x+=4)spine.push([x,shore(x)])
  const slots=[],lookup=new Map()
  for(const n of nodes){
    const i=vignette?n.id:entry?n.col*4+(n.side>0?2+n.row:1-n.row):(n.side>0?4:0)+n.col*2+n.row
    slots[i]=n;lookup.set(n.id,i)
    const [a,b]=plan.stops[i]
    n.x=X(a+roll[i%4]*12)
    const y=Y(b+roll[(i+1)%4]*12)
    n.y=n.side*Math.max(n.side*y,n.side*shore(n.x)+half+29)
    n.y=clamp(n.y,top+(n.id===run.mission.dest?30:13)*clamp(.76/s,1,1.85),h-18/s-12)
  }
  const way=arr=>{
    const pts=[]
    for(let i=0;i<arr.length;i+=2)pts.push([X(arr[i]),Y(arr[i+1])])
    return pts
  }
  const edges=run.map.edges.map(e=>{
    const i=lookup.get(e.a),j=lookup.get(e.b)
    const a=slots[i],b=slots[j],cross=a.side!==b.side
    const turns=way(plan.turns[i<j?''+i+j:''+j+i]||[])
    if(i>j)turns.reverse()
    if(!cross)for(const p of turns)p[1]=a.side*Math.max(a.side*p[1],a.side*shore(p[0])+half+21)
    const path=street([xy(a),...turns,xy(b)],radius)
    return {...e,...path,cross}
  })
  const streets=plan.lanes.map(([width,i,...vertices])=>{
    const n=slots[i],turns=way(vertices)
    for(const q of turns)q[1]=n.side*Math.max(n.side*q[1],n.side*shore(q[0])+half+23)
    return {...street([xy(n),...turns],radius),width}
  })
  labels(nodes,edges,w,h,top,s,run.mission)
  return {w,h,s,nodes,edges,streets,spine,half,seed,district,variant}
}

export function centralLayout(width,height){
  if(!(Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0))throw RangeError('viewport')
  const s=Math.min(width/390,height/760)
  const nodes='서문 시장 북광장 동문 시청 공원 강변 남문'.split(' ').map((name,id)=>({id,name,side:id===7?1:-1}))
  const edges=[[0,1,7,4],[1,2,6,3],[2,3,7,4],[3,4,6,4],[0,5,8,5],[5,4,10,6],[5,6,5,3],[6,7,8,4],[7,4,12,5]]
    .map(([a,b,walk,bus],id)=>({id,a,b,walk,bus,kind:'road'}))
  const g=neighbourhood({map:{edges},mission:{dest:4}},nodes,width/s,height/s,s,0x43495459,'central','plaza',true)
  return {...g,vignette:true,goal:4,here:0,features:[]}
}

function compose(run,width,height){
  if(!(Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0))throw RangeError('viewport')
  const district=run.mission.district.id
  const seed=sceneSeed(run)
  let r=seed
  r^=r<<13;r^=r>>>17;r^=r<<5
  const variant=motifs[district][(r>>>0)%motifs[district].length]
  const s=Math.min(width/390,height/760),w=width/s,h=height/s
  const top=Math.min(h*.2,60/s)
  const {nodes,banks}=survey(run)
  if(nodes.length===8)return neighbourhood(run,nodes,w,h,s,seed,district,variant)
  // The introductory map has a fourth path from a far-side street across
  // the split. Route it outside the park so the warehouse is inside its fork.
  const index=new Map(nodes.map(n=>[n.id,n]))
  if(district==='central'&&nodes.length===12&&run.map.edges.some(e=>{
    const a=index.get(e.a),b=index.get(e.b)
    return a.side!==b.side&&(a.row||b.row)
  }))return neighbourhood(run,nodes,w,h,s,seed,district,variant,false,true)
  const roll=pose(seed,district)
  const plan=plans[district]
  const half=plan.half
  const reversed=!!(seed&0x10000)
  const lift=(banks[0].flat().length-banks[1].flat().length)*13
  const terrainMode=(seed>>>7)%5
  const center=(h+top)*.5
  const room=(h-top)*.5-half-62-top*.46
  const space=banks.map(cols=>Math.max(6,room-Math.max(60,top*.765)*(Math.max(...cols.map(c=>c.length))-1)))
  const shore=x=>{
    const u=reversed?1-x/w:x/w,t=2*u-1
    const natural=plan.bank(u)-445
    const phase=roll[0]*.74
    const tilt=terrainMode===0?155*t:terrainMode===1?145*Math.sin(4.9*u+phase):
      terrainMode===2?-143*Math.sin(4*u-.25+phase):terrainMode===3?147*Math.sin(7*u+phase):
      -178*t
    const grade=(district==='canal'||district==='industrial') ? .74 : .44
    const bend=grade*natural+(1-grade)*tilt+lift+roll[2]*54
    const r=space[bend<0?0:1]
    return center+r*Math.tanh(1.13*bend/r)
  }
  const spine=[]
  for(let x=-60;x<w+65;x+=4)spine.push([x,shore(x)])
  const g={w,h,s,seed,district,variant,spine,half,top,shore,nodes}
  const byId=new Map(nodes.map(n=>[n.id,n]))
  let best=Infinity,chosen
  for(let pass=0;pass<9;pass++){
    const tilt=pass===8?[0,0,0,0]:pass?pose(seed+Math.imul(0x9e3779b9,pass),district):roll
    for(const n of nodes){delete n.lx;delete n.ly}
    parcels(banks,g,tilt)
    g.penalty=0
    const network=[]
    const edges=run.map.edges.map(e=>({...e,...avenue(byId.get(e.a),byId.get(e.b),g,e.id,network)}))
    let penalty=labels(nodes,edges,w,h,top,s,run.mission)+g.penalty
    for(const a of nodes)for(const b of nodes){
      if(a.id>=b.id)continue
      const d=Math.hypot(a.x-b.x,a.y-b.y)*s
      if(d<44.2)penalty+=1e4*(45-d)
    }
    if(!chosen||penalty<best){
      chosen={w,h,s,seed,district,variant,spine,half,nodes:nodes.map(n=>({...n})),edges,streets:branches(g,banks)}
      best=penalty
    }
    if(penalty<22)break
  }
  return chosen
}

// Outer shoulders stay put. A rounded corner can still intersect a nearby
// branch after the straight turn skeleton has been checked. Inspect only
// visible streets, excluding the underground secret passage layer.
function roadBox(path){
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const [x,y] of path.points){
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
  return {l,t,r,b,path}
}
function intersects(a,b){
  if(a.r<b.l||b.r<a.l||a.t>b.b||b.t>a.b)return false
  const p=a.path.points,q=b.path.points
  for(let i=1;i<p.length;i++){
    const x=p[i-1][0],y=p[i-1][1]
    if(x<b.l-5||x>b.r+5||y<b.t-5||y>b.b+5)continue
    const dx=p[i][0]-x,dy=p[i][1]-y
    for(let j=1;j<q.length;j++){
      const u=q[j-1][0]-x,v=q[j-1][1]-y
      if(Math.abs(u)>10||Math.abs(v)>10)continue
      const du=q[j][0]-q[j-1][0],dv=q[j][1]-q[j-1][1]
      const det=dx*dv-dy*du
      if(Math.abs(det)<1e-6)continue
      const s=(u*dv-v*du)/det,t=(u*dy-v*dx)/det
      if(s<0||s>=1||t<0||t>=1)continue
      const hitX=x+s*dx,hitY=y+s*dy
      if(![p[0],p.at(-1),q[0],q.at(-1)].some(([cx,cy])=>(cx-hitX)**2+(cy-hitY)**2<144))return true
    }
  }
  return false
}

function separate(g){
  const {nodes,edges,spine,half,s,w,h}=g
  const top=Math.min(h*.2,60/s)
  const X=x=>x*w/390,Y=y=>top+(h-top)*(y-60)/784
  const byId=new Map(nodes.map(n=>[n.id,n]))
  const roads=edges.filter(e=>e.kind!=='secret').map(roadBox)
  const unit=clamp(12/s,14,30)/14
  const marker=clamp(.76/s,1,1.85)*11+9
  const elbow=plans[g.district].radius
  function repair(box){
    const e=box.path
    if(e.cross)return false
    const a=byId.get(e.a),b=byId.get(e.b)
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
    const at=(t,d)=>[a.x+t*dx-d*dy/len,a.y+t*dy+d*dx/len]
    const proposals=[]
    if(nodes.length===8){
      const key=n=>(n.side>0?4:0)+n.col*2+n.row
      const i=key(a),j=key(b)
      const role=i<j?''+i+j:''+j+i
      let turns
      if(g.district==='central'){
        turns={'03':[[159,257],[255,242]],'12':[[151,231],[240,254]],'56':[[165,695],[239,620]]}[role]
      }else if(g.district==='waterfront'&&role==='56'){
        // Pass between the two lanes of the fishing village instead of
        // crossing the landing of its western bridge.
        for(const x of [51,45,41,37])for(const y of [658,680,694]){
          const via=[[x,629],[x+3,y],[88,722],[224,708],[251,677]]
          proposals.push((i<j?via:via.reverse()).map(([x,y])=>[X(x),Y(y)]))
        }
      }else if(g.district==='underground'&&role==='56'){
        turns=[[171,648],[223,647],[250,664]]
      }
      if(turns)proposals.push((i<j?turns:turns.reverse()).map(([x,y])=>[X(x),Y(y)]))
    }
    proposals.push([])
    for(const d of [12,-12,26,-26,45,-45,68,-68]){
      proposals.push([at(.5,d)],[at(.26,d)],[at(.74,d)],[at(.25,d),at(.75,d)])
    }
    if(nodes.length===8&&g.district==='waterfront'&&e.kind==='shortcut'){
      for(const y of [735,727,716])for(const tip of [692,683,700]){
        const via=[[48,634],[53,705],[93,y],[152,y],[206,tip],[251,tip]]
        proposals.push((dx>0?via:via.reverse()).map(([x,y])=>[X(x),Y(y)]))
      }
    }
    // If a long diagonal meets a narrow entrance at an acute angle,
    // leave the junction to one side, then return to the centre line.
    for(const t of [.12,.25,.4,.6,.75,.88]){
      for(const u of [.1,.3,.65,.92]){
        const bend=[a.x+t*dx,a.y+u*dy]
        proposals.push([bend],[[bend[0],a.y+.1*dy],[bend[0],a.y+.9*dy]],
          [[a.x+.14*dx,bend[1]],[a.x+.86*dx,bend[1]]])
      }
    }
    for(const turns of proposals){
      const path=street([xy(a),...turns,xy(b)],elbow)
      const test=roadBox(path)
      if(test.l<12||test.r>w-12||test.t<top||test.b>h-16)continue
      if(roads.some(other=>other!==box&&intersects(test,other)))continue
      if(path.points.some(([x,y])=>{
        if((y-spine[Math.round((x+60)/4)][1])*a.side<half+12)return true
        return nodes.some(n=>
          n!==a&&n!==b&&(n.x-x)**2+(n.y-y)**2<marker**2||
          Math.abs(y-n.ly)<10*unit+1&&Math.abs(x-n.lx)<n.name.length*7.35*unit+3)
      }))continue
      Object.assign(e,path)
      Object.assign(box,test,{path:e})
      return true
    }
    return false
  }
  for(let i=1;i<roads.length;i++)for(let j=0;j<i;j++){
    let a=roads[i],b=roads[j]
    if(!intersects(a,b))continue
    if(b.path.kind==='shortcut')[a,b]=[b,a]
    if(!repair(a))repair(b)
  }
  return g
}

export function layout(run,width,height){
  const g=separate(compose(run,width,height))
  if(run.mission.artworkId)g.artworkId=run.mission.artworkId
  return g
}

// Dense authored plates move stations away from the procedural layout.
// Choose label offsets using the final, already projected station positions.
export function layoutAuthoredLabels(geo,mission){
 if(!geo.authoredPlate||geo.nodes.length<=8)return geo;
 const nodes=geo.nodes.map(({lx,ly,...n})=>n);
 const top=Math.min(geo.h*.2,60/geo.s);
 labels(nodes,geo.edges.filter(e=>e.kind!=='secret'),geo.w,geo.h,top,geo.s,mission);
 return {...geo,nodes};
}
