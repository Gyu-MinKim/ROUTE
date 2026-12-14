// Only new pieces designed for this district's camera and architecture are accepted.
// A generated atlas stores transparent sprites; all placement stays in world units.
const set=new Set(['central','waterfront','mountain','industrial','canal','underground']);
const root=new URL('./assets/scenic-signatures/',import.meta.url);
let prepared;
const sane=(r,w,h)=>Array.isArray(r)&&r.length===4&&r.every(Number.isInteger)
  &&r[0]>=0&&r[1]>=0&&r[2]>=12&&r[3]>=12&&r[0]+r[2]<=w&&r[1]+r[3]<=h;
export function loadSignatures(){
  return prepared??=(async()=>{
    const response=await fetch(new URL('manifest.json',root));
    if(!response.ok)return null;
    const {atlas, sprites}=await response.json();
    if(!/^[-a-z0-9.]+\.(?:png|webp)$/.test(atlas)||!sprites||!Object.keys(sprites).length)return null;
    const image=new Image();
    image.src=new URL(atlas,root).href;
    await image.decode();
    const pieces=new Map();
    for(const [name,box] of Object.entries(sprites))if(set.has(name)&&sane(box,image.naturalWidth,image.naturalHeight))pieces.set(name,box);
    return {image,pieces};
  })().catch(()=>null);
}
export function signatureBounds(set,district){
  return set?.pieces.get(district)??null;
}
