// Keep this integer kernel in sync with src/lib.rs. No DOM, clock or rendering.
function stream(seed){
  return n=>{
    seed^=seed<<13
    seed^=seed>>>17
    seed^=seed<<5
    return (seed>>>0)%n
  }
}

// Separating axes of a rectangle and a line corridor with padded ends.
// Bounds <= 2048 keep squared projections within exact JS integers.
function hit(l,t,r,b,[x,y,u,v,pad]){
  if(!pad)return l<=u&&r>=x&&t<=v&&b>=y
  if(l>Math.max(x,u)+pad||r<Math.min(x,u)-pad||t>Math.max(y,v)+pad||b<Math.min(y,v)-pad)return false
  const dx=u-x,dy=v-y
  const gap=Math.abs(dx*(t+b-2*y)-dy*(l+r-2*x))-Math.abs(dx)*(b-t)-Math.abs(dy)*(r-l)
  return gap<=0||gap*gap<=4*pad*pad*(dx*dx+dy*dy)
}

function avenues(points,rand){
  // Collapse small offsets between stops on the same block axis.
  points.sort((a,b)=>a-b)
  const lines=[]
  for(let i=0;i<points.length;){
    let j=i+1
    while(j<points.length&&points[j]-points[i]<=48)j++
    lines.push(Math.floor((points[i]+points[j-1])/2)+rand(9)-4)
    i=j
  }
  return lines
}

// Rasterize the exact forbidden center interval on each scan line. An integral
// center grid lets us consider narrow gaps skipped by the radial fallback.
function assign(stops,shapes,w,h,vertical,split,divided){
  const stride=w+1, mask=new Uint8Array(stride*(h+1))
  function block([x,y,u,v,p]){
    const dx=u-x,dy=v-y
    const left=Math.max(36,Math.min(x,u)-p-34),right=Math.min(w-36,Math.max(x,u)+p+34)
    const bottom=Math.min(h-36,Math.max(y,v)+p+34)
    // For a padded diagonal, intersect the projected strip with the AABB.
    const reach=p&&dy?Math.floor(Math.sqrt(p*p*(dx*dx+dy*dy)))+34*(Math.abs(dx)+Math.abs(dy)):0
    for(let row=Math.max(36,Math.min(y,v)-p-34);row<=bottom;row++){
      let l=left,r=right
      if(p&&dy){
        const center=x*Math.abs(dy)+dx*(row-y)*Math.sign(dy)
        l=Math.max(l,Math.ceil((center-reach)/Math.abs(dy)))
        r=Math.min(r,Math.floor((center+reach)/Math.abs(dy)))
      }
      const base=row*stride
      if(l<=r)mask.fill(1,base+l,base+r+1)
    }
  }
  for(const shape of shapes)block(shape)
  const candidates=stops.map(([x,y],i)=>{
    let count=0
    const pts=[]
    const l=Math.max(36,x-176),r=Math.min(w-36,x+176)
    const b=Math.min(h-36,y+176)
    for(let v=Math.max(36,y-176);v<=b;v++){
      const base=v*stride
      for(let u=l;u<=r;u++){
        const idx=base+u
        if(mask[idx])continue
        if(divided&&((vertical?x:y)<split)!==((vertical?u:v)<split))continue
        const d=(u-x)**2+(v-y)**2
        if(d>176**2)continue
        if(d<=120**2)count++
        pts.push(idx)
      }
    }
    return {i,count,pts}
  }).sort((a,b)=>a.count-b.count||a.pts.length-b.pts.length||a.i-b.i)
  const result=[]
  for(const {i,pts} of candidates){
    const [x,y]=stops[i]
    let best=Infinity,chosen
    for(const idx of pts){
      if(mask[idx])continue
      const u=idx%stride,v=Math.floor(idx/stride)
      const score=(u-x)**2+(v-y)**2
      if(score<best){best=score;chosen=[u,v]}
    }
    if(chosen){
      const [u,v]=chosen
      result.push([i,u,v])
      block([u-36,v-36,u+36,v+36,0])
    }
  }
  return result
}

export function layout(a){
  const [w,h,count,roadSeed,lotSeed,decorSeed,n,m]=a
  const road=stream(roadSeed),lot=stream(lotSeed),decor=stream(decorSeed)
  const shapes=[],cells=new Map(),roads=[],lots=[],objects=[]
  let checks=0,retries=0,missing=0
  function add(x,y,u,v,pad=0){
    const shape=[x,y,u,v,pad]
    shapes.push(shape)
    for(let j=(Math.min(y,v)-pad)>>7;j<=(Math.max(y,v)+pad)>>7;j++)
      for(let i=(Math.min(x,u)-pad)>>7;i<=(Math.max(x,u)+pad)>>7;i++){
        const key=j*64+i
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(shape)
      }
  }
  for(let p=8+3*n;p<8+3*n+5*m;p+=5)add(a[p],a[p+1],a[p+2],a[p+3],a[p+4])
  const [district,vertical,split,seed]=a.subarray(-4)
  const half=[0,28,21,14,24,16][district]
  const bend=[0,7,8,0,0,0][district]
  const rng=stream(seed)
  const variant=rng(district===1||district===4?4:3)
  const accent=rng(65536)
  const profile=[]
  let offset=0
  for(let i=0;i<=24;i++){
    const wet=district===1||district===4
    const amplitude=wet?(variant===3?9:4):district===2?8:0
    const span=wet?(variant===3?13:6):district===2?9:0
    const step=rng(2*amplitude+1)-amplitude
    offset=Math.max(-amplitude,Math.min(amplitude,Math.trunc(offset/2)+step))
    const radius=half-rng(span+1)
    profile.push(split+offset,radius)
  }
  const reserve=half+bend+3
  if(half){
    if(vertical)add(split-reserve,0,split+reserve,h)
    else add(0,split-reserve,w,split+reserve)
  }
  const points=offset=>Array.from({length:n},(_,i)=>a[8+3*i+offset])
  const xs=avenues(points(1),road),ys=avenues(points(2),road)
  const tutorial=district===0&&w===1000&&h===600&&n===12
  for(const x of xs){
    roads.push(x,0,x,h,10)
    add(x-5,0,x+5,h)
  }
  for(const y of ys){
    roads.push(0,y,w,y,10)
    add(0,y-5,w,y+5)
  }
  xs.push(w+6)
  ys.push(h+6)
  let top=0
  for(const y of ys){
    let left=0
    for(const x of xs){
      if(x>left+6&&y>top+6)lots.push(left,top,x-left-6,y-top-6,lot(2))
      left=x+6
    }
    top=y+6
  }

  function place(id,asset,x,y,width,height,station){
    const l=x-width/2,r=x+width/2,t=y-height
    if(l<2||r>w-2||t<2||y>h-2)return false
    for(let j=t>>7;j<=y>>7;j++){
      for(let i=l>>7;i<=r>>7;i++){
        const cell=cells.get(j*64+i)
        if(cell)for(const shape of cell){
          checks++
          if(hit(l,t,r,y,shape))return false
        }
      }
    }
    objects.push(id,asset,x,y,width,height,station)
    add(l-2,t-2,r+2,y+2)
    return true
  }

  const stops=Array.from({length:n},(_,i)=>[a[9+3*i],a[10+3*i]])
  const doneIds=new Set()
  if(!tutorial)for(const [i,x,y] of assign(stops,shapes,w,h,vertical,split,half)){
    if(place(i,0,x,y+34,68,68,a[8+i*3]))doneIds.add(i)
  }
  // Visit diagonals nearest the station first. Keep each landmark local.
  for(let i=0;i<n;i++){
    if(doneIds.has(i))continue
    const p=8+i*3
    let done=false,tries=0
    search: for(const size of (tutorial?[68,56,44,32,20]:[68,66,64,62,60,56,52,48,44,40,36,32,28,24,20])){
      const start=size/2+26
      for(let ring=0;ring<=10;ring++){
        for(let k=0;k<=ring;k++){
          const dx=start+k*8,dy=start+(ring-k)*8
          for(let q=0;q<4;q++){
            const x=a[p+1]+((q^i)&1?dx:-dx),y=a[p+2]+(q&2?dy:-dy)
            tries++
            if(place(i,0,x,y+size/2,size,size,a[p])){
              done=true
              break search
            }
          }
        }
      }
    }
    retries+=tries-1
    if(!done)missing++
  }
  const sorted=[]
  for(let i=0;i<objects.length;i+=7)sorted[objects[i]]=objects.slice(i,i+7)
  objects.length=0
  objects.push(...sorted.flat())
  for(let i=0;i<count;i++){
    const p=decor(lots.length/5)*5
    const asset=decor(3)===0?3:1+lots[p+4]
    for(let j=0;j<6;j++){
      const width=(asset===3?16:32)-(j>=4?8:0)
      const height=width+(asset===3?4:8)
      const x=lots[p]+decor(lots[p+2]),y=lots[p+1]+decor(lots[p+3])
      if(j)retries++
      if(place(n+i,asset,x,y,width,height,-1))break
    }
  }
  return Int32Array.from([n+count,retries,checks,missing,roads.length/5,lots.length/5,objects.length/7,
    half,variant,accent,...profile,...roads,...lots,...objects])
}
