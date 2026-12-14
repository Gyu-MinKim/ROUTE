import {atlas} from './central-art/atlas.mjs';

// Bounds supplied with each PNG. The originals on disk include all transparent
// padding. The layout always uses the same visible rectangles as the atlas.
const sourceBoxes={
  B02:[211,48,773,1105],
  A00:[25,70,334,244],
  A03:[31,92,320,201],
  A06:[29,77,325,229],
  A01:[43,79,298,226],
  SHOP_03:[202,109,835,1019],
  SHOP_04:[229,195,849,874],
  SHOP_06:[279,110,679,1044],
  SHOP_01:[199,215,858,795],
  SHOP_05:[216,227,815,847],
  SHOP_07:[196,301,865,672],
  HOUSE_01:[197,293,830,728],
  HOUSE_02:[141,370,974,556],
  HOUSE_03:[168,260,917,741],
  HOUSE_04:[228,177,795,901],
  HOUSE_05:[227,185,792,914],
  HOUSE_06:[237,196,757,858],
  HOUSE_07:[156,199,941,895],
  HOUSE_08:[188,206,856,885],
  NATURE_01:[324,224,606,736],
  NATURE_02:[144,85,966,1027],
  NATURE_05:[180,155,892,870]
};
const url=name=>new URL('./central-art/'+name,import.meta.url);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
let ready;
function surface(w,h){
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));
  return c;
}
function smooth(canvas){
  const c=canvas.getContext('2d');
  c.imageSmoothingEnabled=true;
  c.imageSmoothingQuality='high';
  return c;
}
async function bitmap(name){
  const im=new Image();
  im.decoding='async';im.src=url(name);
  await im.decode();return im;
}
// Decode only two large PNGs at once. Discard transparent margins in memory,
// and keep the tower at its full 773 × 1105 visible resolution.
async function original(id){
  const [x,y,w,h]=sourceBoxes[id];
  const im=await bitmap('hi/'+id+'.png');
  if(x+w>im.naturalWidth||y+h>im.naturalHeight)throw Error('PNG_BOUNDS_'+id);
  const factor=Math.min(1,(id==='B02'?1105:512)/Math.max(w,h));
  const cropped=surface(w*factor,h*factor);
  smooth(cropped).drawImage(im,x,y,w,h,0,0,cropped.width,cropped.height);
  return {im:cropped,rect:[0,0,cropped.width,cropped.height],original:true};
}
async function sources(){
  const pages=await Promise.all(atlas.pages.map(async([name,w,h,hash])=>{
    const im=await bitmap(name+'?v='+hash);
    if(im.naturalWidth!==w||im.naturalHeight!==h)throw Error('ATLAS_SIZE_'+name);
    return im;
  }));
  const byId=new Map();
  for(const [id,[page,x,y,w,h]] of Object.entries(atlas.items)){
    byId.set(id,{im:pages[page],rect:[x,y,w,h],original:false});
  }
  const queue=Object.keys(sourceBoxes);
  async function next(){
    for(let id;(id=queue.shift());){
      try{byId.set(id,await original(id));}
      catch{/* The matching atlas crop remains available offline. */}
    }
  }
  await Promise.all([next(),next()]);
  return byId;
}
function height(id,width){
  const entry=atlas.items[id];
  if(!entry)throw Error('Unknown central artwork '+id);
  return width*entry[5];
}

// A small set of filtered levels avoids undersampling roof tiles and window
// mullions. Levels are made lazily and shared by houses using the same art.
const canopy=id=>/^NATURE_0[1-6]$/.test(id);
function detail(id,src,pixels,noTone){
  const [x,y,w,h]=src.rect;
  const tree=canopy(id);
  const level=Math.max(0,Math.floor(Math.log2(w/Math.max(24,pixels*(tree?1.32:1.08)))));
  const key=level*2+Number(noTone);
  const levels=src.levels??=new Map();
  if(levels.has(key))return levels.get(key);
  const scale=2**-level;
  const out=surface(w*scale,h*scale),d=smooth(out);
  const green=(tree||/^NATURE_0[7-9]$/.test(id))&&id!=='NATURE_05'&&id!=='NATURE_06';
  if(!noTone){
    if(green)d.filter='hue-rotate(12deg) saturate(67%) brightness(94%) contrast(96%)';
    else if(tree)d.filter='saturate(75%) brightness(96%) contrast(95%)';
    else d.filter='saturate(90%) contrast(104%)';
  }
  d.drawImage(src.im,x,y,w,h,0,0,out.width,out.height);
  if(!noTone){
    // A warm sunward face, cool bounced light below the eaves. Source-atop
    // preserves the alpha of fine edges, foliage and all door openings.
    d.filter='none';d.globalCompositeOperation='source-atop';
    const glaze=d.createLinearGradient(0,0,out.width,out.height*.78);
    if(tree||green){
      // Keep the cherry blossom and maple as warm accents among sage greens.
      glaze.addColorStop(0,green?'#c0d59f33':'#ffe5c327');
      glaze.addColorStop(.46,green?'#78966824':'#95a57b1b');
      glaze.addColorStop(1,'#264f472a');
    }else{
      glaze.addColorStop(0,'#ffdf9624');
      glaze.addColorStop(.46,'#ffda8200');
      glaze.addColorStop(1,'#164e5820');
    }
    d.fillStyle=glaze;d.fillRect(0,0,out.width,out.height);
  }
  levels.set(key,out);
  return out;
}

// Keep a silhouette of the rendered subject and a separate wall-foot mask.
// The latter follows the slope of the facade, including gaps and steps.
function masks(src){
  if(src.masks)return src.masks;
  const [x,y,w,h]=src.rect;
  const k=Math.min(1,160/Math.max(w,h));
  const shape=surface(w*k,h*k),s=smooth(shape);
  s.drawImage(src.im,x,y,w,h,0,0,shape.width,shape.height);
  s.globalCompositeOperation='source-in';
  s.fillStyle='#143837';s.fillRect(0,0,shape.width,shape.height);
  const foot=surface(shape.width,shape.height),f=smooth(foot);
  f.drawImage(shape,0,0);
  f.globalCompositeOperation='source-in';
  const shade=f.createLinearGradient(0,foot.height*.61,0,foot.height);
  shade.addColorStop(0,'#291e1400');shade.addColorStop(.54,'#30251f80');shade.addColorStop(.91,'#241e17ff');
  f.fillStyle=shade;f.fillRect(0,0,foot.width,foot.height);
  return src.masks={shape,foot};
}
// An indirect shadow made from the actual crown, roof and front-wall masks.
// Keep these small, in local units. This lets adjacent crowns cast joined shade
// over the grass without a screen-space blur on the full scene.
function groundLight(src,tree,sign){
  const cache=src.ground??=new Map();
  if(cache.has(sign))return cache.get(sign);
  const {shape,foot}=masks(src);
  const light=surface(252,154),d=smooth(light);
  d.translate(126,86);
  const cast=(mask,x,y,w,h,tilt,skew,soft,alpha)=>{
    d.save();
    d.filter='blur('+soft+'px)';
    d.globalAlpha=alpha;
    d.transform(1,tilt*sign,skew*sign,1,x*sign,y);
    d.drawImage(mask,-w/2,-h,w,h);
    d.restore();
  };
  if(tree){
    // Project the mass of leaves, slightly foreshortened. Its penumbra
    // spreads out farther than the directionally lit twigs and branches.
    cast(shape,0,23,139,52,.041,-.53,10,.22);
    cast(shape,4,23,111,41,.056,-.53,3.4,.14);
    cast(foot,0,5,111,114,0,-.2,5,.41);
  }else{
    // The full eave and the wall base have different light falloffs.
    cast(shape,4,13,110,40,.048,-.58,8,.17);
    cast(foot,3,6,103,101,0,-.14,5,.36);
    cast(foot,1,3,102,101,0,-.14,1.5,.22);
  }
  cache.set(sign,light);
  return light;
}
function project(c,id,src,width,h,footScale){
  if(!footScale)return;
  const {shape,foot}=masks(src);
  const tree=canopy(id);
  const small=/^(PROP_|NATURE_)/.test(id)&&!tree;
  // The roots occupy the lowest 5% of each tree. Start the cast inside
  // them so the flattening of the crown never leaves a bright gap beneath.
  const base=tree?.951:id==='B02'?.966:small?.951:.942;
  const reach=Math.min(h*(tree?.20:.23),width*.33+3)*footScale;
  const lift=reach*.56;
  const contact=clamp(h*(tree?.022:.029),.74,tree?2.1:3.85)*footScale;
  const t=c.getTransform();
  const handed=t.a*t.d<t.b*t.c?-1:1;
  const sign=handed*(t.d<0?-1:1);
  if(!small){
    const shade=groundLight(src,tree,sign);
    const unit=(tree?Math.max(width,Math.min(h*.7,width*1.35)):width)/100;
    c.save();
    c.globalAlpha*=Math.min(1,footScale);
    c.drawImage(shade,-126*unit,-86*unit,shade.width*unit,shade.height*unit);
    c.restore();
  }
  // A stepped penumbra is independent of camera zoom. All three passes
  // originate at the same baseline, even when the building faces left.
  c.save();
  c.translate(0,-h*(1-base));
  for(const [extent,opacity] of [[1.075,.072],[1,.142],[.919,.093]]){
    c.save();
    c.globalAlpha*=opacity*(tree?.47:small?.78:.83);
    c.transform(1,0,-sign*reach*extent/h,-lift*extent/h,0,0);
    c.drawImage(shape,-width*.5,-h,width,h);
    c.restore();
  }
  c.restore();
  // The near shadow comes straight from the actual contour. A trunk or a
  // pair of legs contacts the ground separately, without an ellipse or pad.
  c.save();
  for(const [distance,alpha] of [[1.38,.14],[.86,.28],[.43,.36]]){
    c.save();c.globalAlpha*=alpha;
    c.drawImage(foot,-width*.5+sign*contact*distance*.58,-h+contact*distance,width,h);
    c.restore();
  }
  c.restore();
}
function makeKit(byId){
  function art(ctx,id,x,y,width,opt={}){
    const src=byId.get(id);
    if(!src)throw Error('Unknown central artwork '+id);
    if(!(width>0))return;
    const h=height(id,width);
    const t=ctx.getTransform();
    globalThis.__assetSample?.({id,x,y,w:width,h,flip:!!opt.flip,
      transform:[t.a,t.b,t.c,t.d,t.e,t.f],original:src.original});
    const sprite=detail(id,src,width*Math.hypot(t.a,t.b),!!opt.noTone);
    ctx.save();
    ctx.translate(x,y);
    if(opt.flip)ctx.scale(-1,1);
    if(opt.alpha!=null)ctx.globalAlpha*=clamp(opt.alpha,0,1);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    if(opt.shadow!==false)project(ctx,id,src,width,h,clamp(opt.footScale??1,0,2));
    ctx.drawImage(sprite,-width*.5,-h,width,h);
    ctx.restore();
  }
  return {art,height};
}
export async function materials(){
  return ready??=(sources().then(makeKit).catch(err=>{ready=undefined;throw err}));
}
