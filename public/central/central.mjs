import {centralLayout} from './central-plan.mjs';
import {openRun,move} from './central-ui-session.mjs';

const $ = s => document.querySelector(s);
const map=$('#map'), world=$('#world'), svg=$('#lines'), sheet=$('#transport');
const options=$('#options'), result=$('#result'), depart=$('#depart');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
const icon=(id,cls='')=>`<svg aria-hidden="true" class="${cls}"><use href="#${id}"/></svg>`;
const price=n=>n.toLocaleString('ko-KR')+'원';
const modeNames={walk:'도보',bus:'버스',subway:'지하철'};
const edgeKey=(a,b)=>[Math.min(a,b),Math.max(a,b)].join('-');
const here=()=>run.resources.node;
let geo,run,selected,choice,busy=false;
// The shared scene includes the water. Keep just one canvas beneath the network.
$('#river')?.remove();
let viewport, cleanScene, camera={x:0,y:0,z:1};
const stopName=id=>geo.nodes.find(n=>n.id===id).name;
const position=id=>geo.nodes.find(n=>n.id===id);
const playing=()=>run?.status==='PLAYING';
const enabled=id=>playing()&&run.moves.some(a=>a.to===id&&!a.invalid);
const currentStop=()=>position(here());

async function resize(force=false) {
  const w=map.clientWidth,h=map.clientHeight;
  if(!w||!h||(!force&&w===viewport?.w&&h===viewport.h))return;
  viewport={w,h};
  geo=centralLayout(w,h);
  const scene=geo;
  const dpr=Math.min(3,Math.max(2,devicePixelRatio*geo.s),Math.sqrt(8e6/(geo.w*geo.h)));
  const city=document.createElement('canvas');
  city.id='city';
  city.setAttribute('aria-hidden','true');
  city.width=Math.round(scene.w*dpr);
  city.height=Math.round(scene.h*dpr);
  setCamera(0,0,1);
  if(run) {
    drawLines();
    if(sheet.open)frameJourney();
  }
  map.dataset.district=scene.district;
  map.dataset.variant=scene.variant;
  const background=$('#city');
  background.dataset.ready='false';
  try {
    const {paintScene}=await import('./central-square.mjs');
    if(scene!==geo)return;
    const stop=await paintScene(city,scene,{dpr,reducedMotion:motion.matches});
    if(scene!==geo){stop?.();return}
    cleanScene?.();
    cleanScene=stop;
    city.dataset.ready='true';
    city.dataset.district=scene.district;
    city.dataset.variant=scene.variant;
    city.dataset.seed=scene.seed;
    background.replaceWith(city);
    $('#retry').hidden=true;
  } catch(error) {
    if(scene!==geo)return;
    cleanScene?.();
    cleanScene=null;
    background.width=city.width;
    background.dataset.ready='fallback';
    throw error;
  }
}

const flag=`<g class="flag" stroke-linejoin="round" stroke-linecap="round">
  <path d="M0-4V-26" stroke="#fff8eb" stroke-width="3.9"/>
  <path d="M0-4V-26" stroke="#663f30" stroke-width="1.8"/>
  <path d="M0-25Q4-28 9-25T19-24L16-19 19-14Q15-12 9-15T0-15Z" fill="#f05432" stroke="#fff8e8" stroke-width="1.65"/>
  <path d="M3-24Q6-25 10-23" stroke="#ff9c65" fill="none" stroke-width="1.5"/>
  <circle cy="-26" r="1.6" fill="#e99c37"/>
</g>`;
const markScale=()=>clamp(.76/geo.s,1,1.85);
function stop(n) {
  const active=enabled(n.id), current=n.id===here(), goal=n.id===run.mission.dest;
  const status=current?'현재 위치':active?'이동 가능':'';
  const label=[n.name,goal?'목적지':'',status].filter(Boolean).join(', ');
  const r=22.1/geo.s;
  const scale=markScale(),size=clamp(12.5/geo.s,14.4,30);
  const dx=n.lx-n.x,dy=n.ly-n.y;
  const left=Math.min(-r,dx),top=Math.min(-r,dy);
  const width=Math.max(r,dx)-left,height=Math.max(r,dy)-top;
  return `<g data-node="${n.id}" class="stop${active?' available':''}${current?' current':''}${goal?' goal':''}"
      transform="translate(${n.x} ${n.y})" role="${active?'button':'img'}" aria-label="${label}"
      ${active?'tabindex="0" aria-haspopup="dialog"':''}>
    <g transform="scale(${scale})">${goal?flag:''}
    <circle class="ring" r="11"/>
    <circle class="station" r="${goal||active?6.1:4.9}"/></g>
    <text class="name" x="${dx}" y="${dy}" dy=".35em" font-size="${size}" text-anchor="middle">${n.name}</text>
    <rect class="tap" x="${left}" y="${top}" width="${width}" height="${height}"/>
  </g>`;
}
function drawLines() {
  const {w,h,nodes,edges}=geo;
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
  const c=currentStop();
  // The painter and the player marker use the same road centreline.
  const routes=edges.map(({id,a,b,d})=>({
    id,key:edgeKey(a,b),d,open:(a===c.id&&enabled(b))||(b===c.id&&enabled(a))
  }));
  routes.sort((a,b)=>Number(a.open)-Number(b.open));
  const paths=routes.map(r=>`<path data-id="${r.id}" data-edge="${r.key}" class="route${r.open?' open':''}" d="${r.d}"/>`);
  svg.innerHTML=`<g aria-hidden="true">${paths.join('')}</g>
    ${nodes.map(stop).join('')}
    <g id="player" transform="translate(${c.x} ${c.y})" aria-hidden="true">
      <g transform="scale(${markScale()})"><circle class="ripple" r="11" fill="none" stroke="#04605d" stroke-width="1.5"/>
      <circle r="9" stroke="#fffcf3" stroke-width="2.5" fill="#006e67"/>
      <circle r="3.3" fill="#fffcf3"/></g>
    </g>`;
  markRoute();
}
function markRoute(target=selected){
  const key=target==null?null:edgeKey(here(),target);
  svg.classList.toggle('choosing',key!==null);
  for(const p of svg.querySelectorAll('[data-edge]'))p.classList.toggle('picked',p.dataset.edge===key);
  const picked=svg.querySelector('.route.picked');
  if(picked&&picked.nextElementSibling)picked.parentNode.append(picked);
  for(const el of svg.querySelectorAll('[data-node]'))el.classList.toggle('picked',Number(el.dataset.node)===target);
}
function render() {
  const s=run.resources;
  $('#minutes').textContent=`${s.limit-s.used}분`;
  $('#money').textContent=price(s.money);
  $('#energy').textContent=s.stamina;
  $('header').hidden=false;
  $('#location').textContent=`현재 ${stopName(s.node)}, 목적지 ${stopName(run.mission.dest)}. 남은 시간 ${s.limit-s.used}분, 교통비 ${price(s.money)}, 체력 ${s.stamina}.`;
  drawLines();
  $('#map').dataset.ready='true';
  if(!playing()){
    const won=run.status==='REWARD';
    const summary=won?`${run.path.length}회 이동 · ${s.used}분 소요`:run.endReason||'더 이동할 수 없어요.';
    message(won?'시청 도착':run.status==='ABANDONED'?'운행 종료':'이동 불가',summary);
  }
}

function showJourney(id) {
  if(busy||!enabled(id)||sheet.open)return;
  selected=id;
  choice=null;
  $('#from').textContent=stopName(here());
  $('#to').textContent=stopName(selected);
  const candidates=[...run.moves,...(run.blockedMoves||[])].filter(a=>a.to===id);
  const buttons=Object.entries(modeNames).flatMap(([mode,title])=>{
    const a=candidates.find(m=>m.mode===mode);
    if(!a)return [];
    const button=document.createElement('button');
    button.dataset.mode=mode;
    button.setAttribute('aria-pressed','false');
    button.disabled=!!a.invalid;
    button.innerHTML=`<span>${icon(mode)}${title}</span>`;
    if(a.invalid) {
      const reason=document.createElement('small');
      reason.textContent=a.invalid;
      button.append(reason);
    } else {
      button.innerHTML+=`<b>${a.time}분</b><span style="justify-content:flex-end">${price(a.cost)}</span>
        <span>${icon('heart','heart')}<span class="sr">체력</span>−${a.stamina}</span>`;
      button.onclick=()=>{
        choice=a;
        buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
        depart.disabled=false;
        depart.setAttribute('aria-label',`${stopName(selected)}까지 ${title} 이동 확정`);
      };
    }
    return [button];
  });
  $('#modes').replaceChildren(...buttons);
  depart.disabled=true;
  depart.removeAttribute('aria-label');
  markRoute();
  sheet.showModal();
  frameJourney();
}
function dismissJourney() {
  sheet.close();
  selected=choice=null;
  markRoute();
  for(const el of svg.querySelectorAll('.clipped'))el.classList.remove('clipped');
  transform(camera,true);
}
function travel(a,b) {
  if(motion.matches||a===b)return;
  const line=svg.querySelector(`[data-edge="${edgeKey(a,b)}"]`);
  if(!line)return;
  markRoute(b);
  const mark=$('#player');
  const length=line.getTotalLength();
  // Streets and bridges can be drawn from either end of an undirected edge.
  const startPoint=line.getPointAtLength(0),from=position(a),to=position(b);
  const reverse=Math.hypot(startPoint.x-to.x,startPoint.y-to.y)<Math.hypot(startPoint.x-from.x,startPoint.y-from.y);
  return new Promise(resolve=>{
    const start=performance.now();
    function step(now){
      const f=clamp((now-start)/460,0,1);
      const v=f*f*(3-2*f);
      const p=line.getPointAtLength((reverse?1-v:v)*length);
      mark.setAttribute('transform',`translate(${p.x} ${p.y})`);
      if(f<1&&mark.isConnected)requestAnimationFrame(step);
      else resolve();
    }
    requestAnimationFrame(step);
  });
}

async function request(task) {
  if(busy)return;
  busy=true;
  map.setAttribute('aria-busy','true');
  $('#menu').disabled=true;
  try {
    const next=await task();
    if(!next)return;
    run=next;
    render();
  } catch(e) {
    message('진행 확인',e.message,e.missing?'다시 시작':'다시 확인');
  } finally {
    busy=false;
    map.removeAttribute('aria-busy');
    $('#menu').disabled=false;
  }
}
depart.onclick=()=>{
  if(busy||!choice)return;
  request(async()=>{
    const step=choice;
    depart.disabled=true;
    sheet.inert=true;
    try {
      const next=await move(run,step);
      dismissJourney();
      await travel(here(),step.to);
      if(camera.z>1)centerOn(step.to,camera.z);
      return next;
    } finally {
      sheet.inert=false;
      if(sheet.open)dismissJourney();
    }
  });
};
function message(title,summary,action='다시 시작',confirm=false){
  $('#outcome').textContent=title;
  $('#summary').textContent=summary;
  $('#summary').hidden=!summary;
  $('#result .dismiss').hidden=!confirm;
  $('#start').textContent=action;
  result.showModal();
}
$('#start').onclick=()=>{
  const again=$('#start').textContent==='다시 시작';
  result.close();
  request(async()=>{
    const next=await openRun(again);
    setCamera(0,0,1,true);
    return next;
  });
};
$('#menu').onclick=()=>{
  $('#zoom').disabled=camera.z>=3;
  options.showModal();
};
$('#zoom').onclick=()=>{
  options.close();
  centerOn(here(),Math.min(3,camera.z*1.8));
};
$('#reset').onclick=()=>{options.close();setCamera(0,0,1,true)};
$('#restart').onclick=()=>{
  options.close();
  message('다시 시작할까요?','현재 진행은 사라져요.','다시 시작',true);
};
for(const d of [sheet,options,result]){
  const close=()=>{
    if(busy||d===result&&$('#result .dismiss').hidden)return;
    if(d===sheet)dismissJourney();
    else d.close();
  };
  d.querySelector('.dismiss').onclick=close;
  d.oncancel=e=>{e.preventDefault();close()};
  d.addEventListener('click',e=>{
    const b=d.getBoundingClientRect();
    if(e.target===d&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))close();
  });
}

// The illustration and SVG always move as a single coordinate system.
function transform({x,y,z},smooth=false){
  world.classList.toggle('smooth',smooth);
  world.style.transform=`translate(${x}px,${y}px) scale(${z})`;
}
function setCamera(x,y,zoom,smooth=false) {
  const z=clamp(zoom,1,3);
  camera={x:clamp(x,viewport.w*(1-z),0),y:clamp(y,viewport.h*(1-z),0),z};
  transform(camera,smooth);
}
function centerOn(id,z) {
  const n=position(id);
  setCamera(viewport.w/2-n.x*geo.s*z,viewport.h/2-n.y*geo.s*z,z,true);
}
function zoomFrom(origin,x,y,z,tx=x,ty=y) {
  const scale=clamp(z,1,3)/origin.z;
  setCamera(tx-(x-origin.x)*scale,ty-(y-origin.y)*scale,z);
}
// Leave the selected leg visible above the mobile sheet, even at the southern bridge.
// Preserve the user's zoom separately and restore it on close.
function frameJourney(){
  const a=currentStop(),b=position(selected),{w,h}=viewport;
  const low=Math.max(a.y,a.ly,b.y,b.ly)*geo.s+21;
  const high=Math.min(a.y,a.ly,b.y,b.ly)*geo.s-18;
  const edge=(a.x+b.x)*geo.s/2;
  const dock=matchMedia('(max-width:815px) and (orientation:portrait)').matches;
  sheet.style.left=sheet.style.right='';
  let shift=0,x=0,z=1;
  if(dock){
    shift=Math.max(0,Math.min(low+sheet.offsetHeight-h,high-62,sheet.offsetHeight-10));
    sheet.style.setProperty('--round',Math.min(22,sheet.offsetHeight-shift)+'px');
  } else if(low>h-sheet.offsetHeight-32) {
    const gap=`max(12px,env(safe-area-inset-${edge>w/2?'left':'right'}))`;
    if(edge>w/2){sheet.style.left=gap;sheet.style.right='auto'}
    else {sheet.style.right=gap;sheet.style.left='auto'}
    // On short landscape phones the park–city hall leg spans both halves.
    // Fit it opposite the panel while keeping the illustration edge-to-edge.
    const atLeft=edge>w/2;
    const occupied=atLeft?sheet.offsetLeft+sheet.offsetWidth:w-sheet.offsetLeft;
    const room=Math.min(...[a,b].map(n=>{
      const box=svg.querySelector(`[data-node="${n.id}"] text`).getBBox();
      const start=Math.min(n.x-10*markScale(),n.x+box.x)*geo.s;
      const end=Math.max(n.x+10*markScale(),n.x+box.x+box.width)*geo.s;
      return atLeft?start:w-end;
    }));
    z=clamp((occupied+10)/room,1,1.65);
    x=atLeft?0:w*(1-z);
    shift=clamp(Math.max(h*(z-1)/2,low*z-h),0,h*(z-1));
  }
  transform({x,y:-shift,z},true);
  // Ignore the sheet's entrance animation when checking the final label boxes.
  const y=dock?h-sheet.offsetHeight:sheet.offsetTop;
  const obstacles=[$('#hud').getBoundingClientRect(),$('#menu').getBoundingClientRect(),
    {left:sheet.offsetLeft,right:sheet.offsetLeft+sheet.offsetWidth,top:y,bottom:h}];
  for(const stop of svg.querySelectorAll('.stop:not(.current):not(.picked)')){
    const n=position(Number(stop.dataset.node));
    const text=stop.querySelector('text'),box=text.getBBox();
    const left=(n.x+box.x)*geo.s*z+x-3, right=left+box.width*geo.s*z+6;
    const top=(n.y+box.y)*geo.s*z-shift-4, bottom=top+box.height*geo.s*z+8;
    const clipped=top<0||bottom>h||left<0||right>w||obstacles.some(r=>top<r.bottom&&bottom>r.top&&left<r.right&&right>r.left);
    text.classList.toggle('clipped',clipped);
  }
}

const fingers=new Map();
let gesture,suppressTouch=false;
function pointers(){
  const [[ax,ay],[bx,by]=[ax,ay]]=fingers.values();
  return {x:(ax+bx)/2,y:(ay+by)/2,span:Math.hypot(ax-bx,ay-by)};
}
function track(){
  gesture=fingers.size?{...pointers(),camera}:null;
}
map.addEventListener('pointerdown',e=>{
  if(e.button!==0||busy)return;
  if(fingers.size===0)suppressTouch=false;
  fingers.set(e.pointerId,[e.clientX,e.clientY]);
  if(fingers.size>1)suppressTouch=true;
  track();
});
map.addEventListener('pointermove',e=>{
  if(!fingers.has(e.pointerId)||!gesture)return;
  fingers.set(e.pointerId,[e.clientX,e.clientY]);
  const {x,y,span}=pointers();
  if(!suppressTouch&&Math.hypot(x-gesture.x,y-gesture.y)<5)return;
  suppressTouch=true;
  if(!map.hasPointerCapture(e.pointerId))map.setPointerCapture(e.pointerId);
  const zoom=gesture.camera.z*(gesture.span?span/gesture.span:1);
  world.classList.add('dragging');
  zoomFrom(gesture.camera,gesture.x,gesture.y,zoom,x,y);
});
function endPointer(e) {
  fingers.delete(e.pointerId);
  track();
  if(!fingers.size)world.classList.remove('dragging');
}
for(const event of ['pointerup','pointercancel'])window.addEventListener(event,endPointer);
window.addEventListener('blur',()=>{fingers.clear();track();world.classList.remove('dragging')});
map.addEventListener('wheel',e=>{
  e.preventDefault();
  if(!busy)zoomFrom(camera,e.clientX,e.clientY,camera.z*Math.exp(-.002*e.deltaY));
},{passive:false});
svg.addEventListener('click',e=>{
  const stop=e.target.closest('.available');
  if(stop&&!suppressTouch)showJourney(Number(stop.dataset.node));
});
svg.addEventListener('focusin',e=>{
  const n=position(Number(e.target.dataset.node));
  if(n&&camera.z>1&&e.target.matches(':focus-visible'))centerOn(n.id,camera.z);
});
document.addEventListener('keydown',e=>{
  if(busy||e.ctrlKey||e.altKey||e.metaKey)return;
  if(sheet.open) {
    if(['1','2','3'].includes(e.key)) {
      const button=$('#modes').children[Number(e.key)-1];
      if(button&&!button.disabled){button.click();depart.focus()}
    }
    return;
  }
  if(!run||options.open||result.open)return;
  const stations=Array.from(svg.querySelectorAll('.available'));
  const arrow=['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].indexOf(e.key);
  if(arrow>=0&&stations.length){
    const i=stations.indexOf(document.activeElement);
    const next=i<0?0:(i+(arrow<2?-1:1)+stations.length)%stations.length;
    stations[next].focus({preventScroll:true});
  } else if((e.key==='Enter'||e.key===' ')&&e.target.matches('.available')) {
    showJourney(Number(e.target.dataset.node));
  } else if(['+','='].includes(e.key))centerOn(here(),Math.min(camera.z*1.5,3));
  else if(e.key==='-')centerOn(here(),camera.z/1.5);
  else if(e.key==='0'||e.key==='Escape')setCamera(0,0,1,true);
  else return;
  e.preventDefault();
});

function paint(force=false){
  resize(force).catch(error=>{
    console.warn('지도 그림을 불러오지 못했습니다.',error);
    $('#retry').hidden=false;
  });
}
new ResizeObserver(()=>paint()).observe(map);
motion.addEventListener('change',()=>paint(true));
paint();
request(()=>openRun());
