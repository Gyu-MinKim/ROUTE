// Add each area only after its new renderer works with real fixture geometry.
// 'guarded' means the original family module has new code behind geo.scaleEdition.
// A standalone module handles its own composition, sharing only the asset kit.
// A pending area must not be silently reclassified on seeing an old bitmap.
const entries=Object.freeze({
  central:{type:'guarded'},
  waterfront:{type:'guarded'},
  mountain:{type:'standalone',load:()=>import('./r11-mountain.mjs')},
  industrial:{type:'standalone',load:()=>import('./r11-industrial.mjs')},
  canal:{type:'standalone',load:()=>import('./r11-canal.mjs')},
  underground:{type:'standalone',load:()=>import('./r11-underground.mjs')},
});
const pinned=new Set([
  'waterfront-004','industrial-043','underground-040',
  'central-024','central-087','waterfront-025','waterfront-040','mountain-010','mountain-066',
  'industrial-015','industrial-045','canal-023','canal-036','underground-029','underground-065',
]);
const loaded=new Map();
export const getScaleDistrictStatus=d=>entries[d]?.type??'pending';
const newPlates=new Set(['waterfront-055']);
export const isNewScaleBoard=id=>newPlates.has(id);
export const isPinnedScaleBoard=id=>pinned.has(id)||isNewScaleBoard(id);
export function scalePolicy(id,district){
  if(isPinnedScaleBoard(id))return 'pinned';
  return entries[district]?'ready':'pending';
}
export async function getScalePainter(d,legacy){
  const entry=entries[d];
  if(!entry)return null;
  if(entry.type==='guarded'){
    if(d==='waterfront')await legacy.prepareWaterfrontR11?.();
    return legacy;
  }
  if(!loaded.has(d)){
    loaded.set(d,entry.load().then(async m=>{
      if(typeof m.paint!=='function')throw new Error('Missing review painter');
      await m.prepare?.();return m;
    }).catch(e=>{loaded.delete(d);throw e}));
  }
  const module=await loaded.get(d);
  return {paint(c,g,k){return module.paint(c,g,k,legacy.paint);}};
}
