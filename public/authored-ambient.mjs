// Subtle surface-light ripples on two hand-checked, immutable painted waters.
// Coordinates use the complete plate, not runtime station/route geometry.
const sites = {
  'harbor-island-004.webp': {size:[977,1610], sites:[[200,381,0.04],[267,388,.54],[299,360,.26],[277,437,.78]]},
  'r9-canal-023.webp': {size:[1000,1640], sites:[[104,286,.21],[150,301,.60],[216,329,.05],[391,407,.79]]},
};
const referenceWidth=455, referenceHeight=750, noOp=()=>{};

export function paintAuthoredAmbient(canvas,geo,{paintLayer,reducedMotion=false}={}) {
  const plate=geo.authoredPlate, spec=sites[plate?.entry.file];
  if(!paintLayer || reducedMotion || !spec || plate.art.naturalWidth!==spec.size[0] || plate.art.naturalHeight!==spec.size[1])return noOp;
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  if(media.matches)return noOp;
  const fx=paintLayer.getContext('2d');
  if(!fx)return noOp;
  const w=paintLayer.width=Math.ceil(geo.w), h=paintLayer.height=Math.ceil(geo.h);
  paintLayer.dataset.used='true';
  paintLayer.dataset.ambient='water-ripples';
  const start=performance.now();
  let timer=0, disposed=false;
  const clear=()=>{fx.resetTransform();fx.clearRect(0,0,w,h);};
  const paused=()=>document.hidden||media.matches||document.body.classList.contains('quiet');
  function frame(){
    timer=0;
    if(disposed)return;
    if(!canvas.isConnected||!paintLayer.isConnected){dispose();return;}
    clear();
    if(paused())return;
    fx.setTransform(w/geo.w,0,0,h/geo.h,0,0);
    const seconds=(performance.now()-start)/1000;
    const scale=plate.width/referenceWidth;
    for(const [sx,sy,phase] of spec.sites){
      const t=(seconds/5.9+phase)%1;
      // Soft beginnings and ends. A narrow stroke is cut into the water's
      // existing texture; it should never resemble a navigable route.
      const alpha=Math.sin(Math.PI*t)**2*.18;
      if(alpha<=.01)continue;
      const x=plate.offsetX+(sx+5*t)*scale;
      const y=plate.offsetY+sy/referenceHeight*plate.height+1.4*t*scale;
      const len=(4+8*t)*scale;
      const g=fx.createLinearGradient(x-len,y,x+len,y);
      g.addColorStop(0,'rgba(200,246,233,0)');
      g.addColorStop(.5,`rgba(200,246,233,${alpha})`);
      g.addColorStop(1,'rgba(200,246,233,0)');
      fx.strokeStyle=g;
      fx.lineWidth=Math.max(.5,.9*scale);
      fx.beginPath();fx.moveTo(x-len,y);fx.quadraticCurveTo(x,y-1.3*scale,x+len,y+.25*scale);fx.stroke();
    }
    timer=setTimeout(frame,100);
  }
  function sync(){
    clearTimeout(timer);timer=0;clear();
    if(!disposed&&!paused())timer=setTimeout(frame,0);
  }
  function dispose(){
    if(disposed)return;
    disposed=true;clearTimeout(timer);clear();
    document.removeEventListener('visibilitychange',sync);
    media.removeEventListener('change',sync);
    paintLayer.remove();paintLayer.width=paintLayer.height=1;
  }
  document.addEventListener('visibilitychange',sync);
  media.addEventListener('change',sync);
  timer=setTimeout(frame,100);
  return dispose;
}
