(() => {
'use strict';
const root=document.getElementById('scenic-template').content.firstElementChild;
const $=s=>root.querySelector(s);
const map=$('#map'), world=$('#world'), svg=$('#lines'), sheet=$('#transport');
const options=$('#options'), info=$('#scenic-details'), depart=$('#move');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const routeDisplay=import('./route-display.mjs');
let routeInk,routePose;
svg.setAttribute('preserveAspectRatio','none');
const quiet=()=>motion.matches||document.body.classList.contains('quiet');
const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
const icon=(id,cls='')=>`<svg aria-hidden="true" class="${cls}"><use href="#${id}"/></svg>`;
const price=n=>n.toLocaleString('ko-KR')+'원';
const modeNames={walk:'도보',bus:'버스',subway:'지하철'};
const edgeKey=(a,b)=>[Math.min(a,b),Math.max(a,b)].join('-');
const here=()=>run.resources.node;
const stopName=id=>run.mission.stationNames?.[id]||run.map.nodes.find(n=>n.id===id)?.name||'';
const position=id=>geo.nodes.find(n=>n.id===id);
const currentStop=()=>position(here());
const enabled=id=>run.moves.some(a=>a.to===id&&!a.invalid);
const blocked=id=>!enabled(id)&&run.blockedMoves?.some(a=>a.to===id);
const html=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let run,hooks,geo,viewport,selected,choice,cleanup,occlusionMarkup,closureCuePoint,sequence=0;
let camera={x:0,y:0,z:1},allNames=false;
const busy=()=>!run||root.closest('[inert]')||!root.isConnected;

// If the illustration is unavailable the same API network stays playable.
function plainLayout(r,w,h) {
  const nodes=r.map.nodes.map(n=>{
    const x=32+(w-64)*n.x/(r.map.width||1000),y=92+(h-155)*n.y/(r.map.height||600);
    return {...n,x,y,lx:clamp(x,34,w-34),ly:y-19};
  });
  const edges=r.map.edges.map(e=>{
    const a=nodes.find(n=>n.id===e.a),b=nodes.find(n=>n.id===e.b);
    return {...e,d:`M${a.x} ${a.y}L${b.x} ${b.y}`};
  });
  return {w,h,s:1,nodes,edges,streets:[],district:r.mission.district?.id};
}
async function resize(force=false) {
  const w=map.clientWidth,h=map.clientHeight;
  if(!run||!w||!h||(!force&&w===viewport?.w&&h===viewport.h))return;
  viewport={w,h};
  fitNotices();
  const token=++sequence;
  let layout,layoutAuthoredLabels;
  try {({layout,layoutAuthoredLabels}=await import('./scenic-layout.mjs'))}catch{layout=plainLayout}
  if(token!==sequence)return;
  let next;
  try {next=layout(run,w,h)}catch{next=plainLayout(run,w,h)}
  try {
    const artTools=await import('./whole-map.mjs');
    occlusionMarkup=artTools.occlusionMarkup;closureCuePoint=artTools.closureCuePoint;const {loadAuthoredScene}=artTools;
    next=await loadAuthoredScene(next,()=>w===390&&h===844?next:layout(run,390,844));
    if(layoutAuthoredLabels) next=layoutAuthoredLabels(next,run.mission);
  }catch{}
  if(token!==sequence)return;
  const scene=next;
  scene.goal=run.mission.dest;
  scene.here=here();
  scene.features=[...(run.mission.facilities||[]).map(f=>f.node),run.mission.exploration?.node,run.mission.optionalVia,run.mission.mandatoryVia].filter(Number.isInteger);
  const floor=w>=920&&devicePixelRatio<1.5?1.65:2;
  const dpr=Math.min(3,Math.max(floor,devicePixelRatio*scene.s),Math.sqrt(8e6/(scene.w*scene.h)));
  const canvas=document.createElement('canvas');
  const paintLayer=document.createElement('canvas');
  paintLayer.id='city-motion';
  paintLayer.setAttribute('aria-hidden','true');
  canvas.width=Math.round(scene.w*dpr);
  canvas.height=Math.round(scene.h*dpr);
  canvas.id='city';
  canvas.setAttribute('aria-hidden','true');
  const background=$('#city');
  // Keep the previous picture and its matching SVG visible while a new
  // layout loads. Commit them together in the same animation frame.
  background.dataset.ready='false';
  const wantedRun=run;
  let stop, ready=true;
  try{
    const [{paintScene},display]=await Promise.all([import('./scenic-art.mjs'),routeDisplay]);
    if(token!==sequence)return;
    ({routeInk,routePose}=display);
    stop=await paintScene(canvas,scene,{dpr,reducedMotion:quiet(),paintLayer});
  }catch(e){
    if(token!==sequence)return;
    ready=false;
    console.warn('지도 그림을 불러오지 못했습니다.',e.message);
  }
  if(token!==sequence){stop?.();return}
  cleanup?.();
  cleanup=stop;
  geo=scene;
  geo.here=here();
  if(run!==wantedRun && !sheet.open){selected=choice=null;}
  canvas.dataset.ready=ready?'true':'fallback';
  canvas.dataset.painted='true';
  canvas.dataset.district=scene.district;
  canvas.dataset.variant=scene.variant||'';
  background.replaceWith(canvas);
  if(paintLayer.width>0 && paintLayer.dataset.used) canvas.after(paintLayer);
  setCamera(0,0,1);
  drawLines();
  if(sheet.open)frameJourney();
  map.dataset.ready='true';
  map.dataset.district=geo.district;
  map.dataset.variant=geo.variant||'';
}
// One destination mark, and no duplicate stop dot under the moving player.
const goalMark='<path class="goal-mark" d="M0-9 9 0 0 9-9 0Z"/>';
const markScale=()=>clamp(.76/geo.s,1,1.85);
function site(id){return run.mission.facilities?.find(f=>f.node===id)}
const stamps={
  shop:'<path d="M-4-2h8l.5 6h-9z M-2-2v-1a2 2 0 0 1 4 0v1"/>',
  rest:'<path d="M-4-1h6v2a3 3 0 0 1-6 0z M2-1h1a1.6 1.6 0 0 1 0 3H2 M-2-4v1 M0-4v1"/>',
  switch:'<path d="M-4 3h8 M-1 2l3-5"/><circle cx="2.5" cy="-3" r="1.3"/>',
  via:'<path d="M0-4.6 4.6 0 0 4.6-4.6 0Z" fill="white"/>',
  optional:'<path d="M0-4.6 4.6 0 0 4.6-4.6 0Z"/>',
  explore:'<path d="M0-5 1.4-1.6 5-1.5 2 1 3 4.3 0 2.3-3 4.3-2 1-5-1.5-1.4-1.6Z"/>'
};
function marker(id){
  const m=run.mission,s=run.resources;
  const facility=site(id);
  if(id===m.mandatoryVia&&!s.viaVisited)return ['via','필수 경유','#97441f'];
  if(id===m.optionalVia&&!s.optionalVisited)return ['optional','선택 경유','#8b5422'];
  if(id===m.exploration?.node&&!s.explored)return ['explore','탐험지','#915320'];
  if(facility)return ({shop:['shop','상점','#985218'],rest:['rest','휴식','#246847'],switch:['switch','스위치','#695282']})[facility.kind];
}
function stop(n,contextNames) {
  const active=enabled(n.id), locked=blocked(n.id),current=n.id===here(),goal=n.id===run.mission.dest;
  const facility=current&&run.services?.length;
  const tag=marker(n.id);
  const must=tag?.[0]==='via';
  const context=active||locked||current||goal||must;
  const status=current?'현재 위치':active?'이동 가능':locked?'이동 제한':'';
  const label=[stopName(n.id),goal?'목적지':'',status,tag?.[1]].filter(Boolean).join(', ');
  const r=22.1/geo.s;
  const scale=markScale(),size=clamp(12/geo.s,14,30);
  const markAt=n.lx>n.x&&n.ly===n.y?'8 14':n.ly<=n.y?'12 11':'12 -11';
  // Include the gap between a station and its label in the same tap target.
  const dx=n.lx-n.x,dy=n.ly-n.y;
  const left=Math.min(-r,dx),top=Math.min(-r,dy);
  const width=Math.max(r,dx)-left,height=Math.max(r,dy)-top;
  return `<g data-node="${n.id}" ${active?`data-station="${n.id}"`:""} class="stop${context?' primary-stop':''}${contextNames.has(n.id)?' context-stop':''}${active?' available':''}${locked||facility?' blocked':''}${current?' current here':''}${goal?' goal':''}"
      transform="translate(${n.x} ${n.y})" role="${active||locked||facility?'button':'img'}" aria-label="${html(label)}"
      ${active||locked||facility?'tabindex="0" aria-haspopup="dialog"':''}>
    <g transform="scale(${scale})">${goal?goalMark:''}
      <circle class="ring" r="11"/>
      <circle class="station" r="${active?5.5:4.15}"/>
      ${tag&&!goal?`<g class="feature" data-kind="${tag[0]}" transform="translate(${markAt})"><circle r="7.6" stroke="#fffdf6" stroke-width="1.3" fill="${tag[2]}"/>
       <g stroke="#fffdf6" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5">${stamps[tag[0]]}</g></g>`:''}
    </g>
    <text class="name" x="${n.lx-n.x}" y="${n.ly-n.y}" dy=".35em" style="--label:${size}px" text-anchor="middle">${html(stopName(n.id))}</text>
    <rect class="tap" x="${left}" y="${top}" width="${width}" height="${height}"/>
  </g>`;
}
// Keep essential labels, then add enough nearby context to plan the next leg.
function contextStationNames(nodes,edges) {
  const picked=new Set();
  if(nodes.length<=12)return picked;
  const start=here(),goal=run.mission.dest;
  const essential=new Set(nodes.filter(n=>n.id===start||n.id===goal||enabled(n.id)||blocked(n.id)||marker(n.id)?.[0]==='via').map(n=>n.id));
  const remaining=Math.max(0,8-essential.size);
  if(!remaining)return picked;
  const adjacent=new Map(nodes.map(n=>[n.id,[]]));
  for(const e of edges)if(e.kind!=='secret'&&!e.lock&&e.id!==run.mission.closed){
    adjacent.get(e.a)?.push(e.b);adjacent.get(e.b)?.push(e.a);
  }
  function distances(id){
    const at=new Map([[id,0]]),queue=[id];
    for(let i=0;i<queue.length;i++)for(const dest of adjacent.get(queue[i])??[]){
      if(at.has(dest))continue;
      at.set(dest,at.get(queue[i])+1);queue.push(dest);
    }
    return at;
  }
  const from=distances(start),to=distances(goal);
  const choices=nodes.filter(n=>!essential.has(n.id)&&from.has(n.id)).map(n=>({
    id:n.id, rank:Math.min(from.get(n.id),(to.get(n.id)??Infinity)+.5),
    next:from.get(n.id), space:Math.hypot(n.x-position(start).x,n.y-position(start).y),
  })).sort((a,b)=>a.rank-b.rank||a.next-b.next||a.space-b.space||a.id-b.id);
  for(const n of choices.slice(0,remaining))picked.add(n.id);
  return picked;
}
function drawLines() {
  const {w,h,nodes}=geo;
  svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
  map.toggleAttribute('data-many-stops',nodes.length>12);
  updateNameLevel();
  const roads=new Map(run.map.edges.map(e=>[e.id,e]));
  // An unlocked edge has no lock field in the new response. Never inherit
  // its old lock from the geometry cached at the start of the stage.
  const edges=geo.edges.map(e=>({...e,lock:roads.get(e.id)?.lock}));
  const contextNames=contextStationNames(nodes,edges);
  const availableIds=new Set(run.moves.filter(m=>!m.invalid).map(m=>m.edgeId));
  const path=edge=>{
    const {a,b}=edge;
    const d=routeInk?.(edge,nodes)??edge.d;
    const open=availableIds.has(edge.id);
    const lock=!!edge.lock||edge.id===run.mission.closed;
    return `<path data-id="${edge.id}" data-edge="${edgeKey(a,b)}" class="route${open?' open':''}${lock?' lock':''}${edge.kind==='secret'?' secret':edge.kind==='ferry'?' ferry':''}" d="${d}"/>`;
  };
  // A scheduled closure is only in force once the server locks that edge.
  const event=run.mission.event;
  const closed=edges.filter(e=>e.kind!=='secret'&&(e.lock==='폐쇄'||e.id===run.mission.closed||
    (e.lock&&event?.edgeIds?.includes(e.id)&&e.lock===event.name))).map(e=>{
    const a=position(e.a),b=position(e.b);
    const [x,y]=closureCuePoint?.(geo,e)??e.points?.[Math.floor(e.points.length/2)]??[(a.x+b.x)/2,(a.y+b.y)/2];
    return `<path class="closure" data-id="${e.id}" d="M-4-4L4 4M4-4L-4 4" transform="translate(${x} ${y}) scale(${markScale()})" stroke="#af4627" stroke-width="2.5" stroke-linecap="round"/>`;
  }).join('');
  const c=currentStop();
  const defs=occlusionMarkup?.(geo,'art-live-facades')??'',mask=defs?' mask="url(#art-live-facades)"':'';
  const ordinary=edges.filter(e=>e.kind!=='secret').map(path).join('');
  const passages=edges.filter(e=>e.kind==='secret').map(path).join('');
  svg.innerHTML=`${defs}<g aria-hidden="true"${mask}>${ordinary}</g><g aria-hidden="true">${passages}${closed}</g>
    ${nodes.slice().sort((a,b)=>Number(enabled(a.id))-Number(enabled(b.id))).map(n=>stop(n,contextNames)).join('')}
    <g${mask}><g id="player" transform="translate(${c.x} ${c.y})" aria-hidden="true">
      <g transform="scale(${markScale()})"><circle r="8" stroke="#fffcf3" stroke-width="2.2" fill="#006e67"/><circle r="2" fill="#fffcf3"/></g>
    </g></g>`;
  markRoute();
}
function markRoute(target=selected,edgeId=choice?.edgeId){
  const key=target==null?null:edgeKey(here(),target);
  svg.classList.toggle('choosing',key!==null);
  const available=new Set(run.moves.filter(m=>!m.invalid&&m.to===target).map(m=>m.edgeId));
  for(const p of svg.querySelectorAll('[data-edge]')){
    const id=Number(p.dataset.id);
    p.classList.toggle('picked',key!==null&&p.dataset.edge===key&&(edgeId==null?available.has(id):id===edgeId));
  }
  for(const el of svg.querySelectorAll('[data-node]'))el.classList.toggle('picked',Number(el.dataset.node)===target);
}
function fitNotices(){
  const panel=$('#notices');
  panel.className='';
  panel.parentElement.classList.remove('compact');
  if(!run)return;
  const width=panel.clientWidth;
  if(panel.scrollWidth>width)panel.classList.add('shorter');
  if(panel.scrollWidth>width)panel.classList.add('icons');
  if(panel.scrollWidth>width)panel.parentElement.classList.add('compact');
}
function update(){
  const s=run.resources,m=run.mission;
  $('#minutes').textContent=`${s.limit-s.used}분`;
  $('#money').textContent=price(s.money);
  $('#energy').textContent=s.stamina;
  const label=`현재 ${stopName(s.node)}, 목적지 ${stopName(m.dest)}. 남은 시간 ${s.limit-s.used}분, 교통비 ${price(s.money)}, 체력 ${s.stamina}.`;
  $('#location').textContent=label;
  $('#hud').setAttribute('aria-label',label+' 구간 정보');
  $('#brief').textContent=`${m.district?.name||'중앙지구'} · ${run.stage}구간`;
  $('#leave').href=hooks.designMode?'/scenic.html':'/';
  $('#leave').textContent=hooks.designMode?'지구 선택':'저장 후 나가기';
  $('[data-journal]').hidden=!hooks.journalEnabled;
  $('[data-ranking]').hidden=!hooks.integrated;
  const f=site(s.node);
  $('#view-sites').hidden=$('#facility').hidden=!run.services?.length;
  $('#facility').textContent=({shop:'상점',rest:'휴식'})[f?.kind]||'시설';
  const cue=$('#cue'),e=m.event;
  const note=[];
  if(run.lastRescue)note.push('구조 완료');
  if(m.mandatoryVia!=null&&!s.viaVisited)note.push('필수 '+stopName(m.mandatoryVia));
  if(e)note.push((s.used>=e.at?'':(e.at-s.used)+'분 후 ')+e.name);
  cue.hidden=!note.length;
  cue.classList.toggle('urgent',!!e&&s.used>=e.at);
  const text=note.join(' · ');
  const required=m.mandatoryVia!=null&&!s.viaVisited;
  const id=run.lastRescue?'RESCUE':required?'star':({RAIN:'rain',JAM:'jam',RAIL_OFF:'rail-off'})[e?.id]||'clock';
  const compact=required?'필수':run.lastRescue?'구조':e&&s.used<e.at?(e.at-s.used)+'분 후':e?.name||'';
  cue.setAttribute('aria-label',text+' · 미션 보기');
  cue.title=text;
  cue.innerHTML=`<img width="17" height="17" src="/assets/guide/${id}.svg" alt=""><span class="short">${html(compact)}</span><span class="long">${html(text)}</span>`;
  $('#facility').setAttribute('aria-label',($('#facility').textContent||'시설')+' 이용');
  if(!$('#facility').hidden)$('#facility').innerHTML=`<img width="18" height="18" src="/assets/guide/${f?.kind==='rest'?'bonus-REST':'shop'}.svg" alt=""><span>${f?.kind==='rest'?'휴식':'상점'}</span>`;
  fitNotices();
  map.classList.toggle('still',quiet());
}
function showJourney(id) {
  if(busy()||sheet.open)return;
  if(id===here()&&run.services?.length)return detail(true);
  if(!enabled(id)&&!blocked(id))return;
  selected=id;
  choice=null;
  $('#from').textContent=stopName(here());
  $('#to').textContent=stopName(selected);
  const candidates=[...run.moves,...(run.blockedMoves||[])].filter(a=>a.to===id);
  const buttons=Object.entries(modeNames).flatMap(([mode,title])=>{
    const a=candidates.find(m=>m.mode===mode);
    if(!a)return [];
    const link=geo.edges.find(e=>e.id===a.edgeId);
    if(link?.kind==='secret')title='비밀 통로';
    else if(link?.kind==='ferry')title='연락선';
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
        markRoute(id,a.edgeId);
        depart.setAttribute('aria-label',`${stopName(selected)}까지 ${title} 이동 확정`);
      };
    }
    return [button];
  });
  $('#modes').replaceChildren(...buttons);
  depart.disabled=true;
  depart.removeAttribute('aria-label');
  markRoute();
  const notes=[];
  const tag=marker(id);
  if(tag)notes.push(tag[1]);
  const estimate=$('#estimate');
  estimate.hidden=true;
  estimate.textContent='';
  if(run.mission.event){
    const e=run.mission.event;
    const timeLeft=e.at-run.resources.used;
    const affected=timeLeft<=0||candidates.some(x=>x.time>=timeLeft);
    if(affected)notes.push((timeLeft>0?timeLeft+'분 후 ':'')+e.name+' · '+e.effect);
  }
  $('#leg-note').hidden=!notes.length;
  $('#leg-note').textContent=notes.join(' · ');
  const baseNote=notes.join(' · ');
  for(const b of buttons)b.addEventListener('click',()=>{
    if(!choice)return;
    const s=run.resources;
    estimate.textContent=`이동 후　${s.limit-s.used-choice.time}분 · ${price(s.money-choice.cost)} · 체력 ${s.stamina-choice.stamina}`;
    estimate.hidden=false;
    const impact=choice.effects?.length?choice.effects.join(' · '):choice.transfer?'환승':'';
    const text=[baseNote,impact].filter(Boolean).join(' · ');
    const note=$('#leg-note');
    note.textContent=text;note.hidden=!text;
    frameJourney();
  });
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
function travel(a,b,edgeId) {
  if(quiet()||a===b)return;
  const edge=Number.isInteger(edgeId)
    ?geo.edges.find(e=>e.id===edgeId&&edgeKey(e.a,e.b)===edgeKey(a,b))
    :geo.edges.find(e=>edgeKey(e.a,e.b)===edgeKey(a,b));
  if(!edge)return;
  const line=svg.querySelector(`path[data-edge][data-id="${edge.id}"]`);
  if(!line)return;
  markRoute(b,edge.id);
  const mark=$('#player');
  const length=line.getTotalLength();
  // This only scales the visual playback after a successful server move.
  const selection=Number(document.getElementById('travel-speed')?.value);
  const speed=[0.75,1,1.5,2].includes(selection)?selection:1;
  const duration=(edge.kind==='secret'?340:460)/speed;
  return new Promise(resolve=>{
    const start=performance.now();
    function step(now){
      if(quiet()){resolve();return;}
      const f=clamp((now-start)/duration,0,1);
      const v=f*f*(3-2*f);
      const p=routePose(edge,geo.nodes,line,a,v,length);
      mark.setAttribute('transform',`translate(${p.x} ${p.y})`);
      mark.setAttribute('opacity',p.opacity);
      if(f<1&&mark.isConnected)requestAnimationFrame(step);
      else resolve();
    }
    requestAnimationFrame(step);
  });
}

depart.onclick=()=>{
  if(!choice||busy())return;
  const next=choice;
  dismissJourney();
  hooks.move(next);
};
function detail(facility=false){
  options.close();
  $('#scenic-title').textContent=facility?stopName(here())+' · '+$('#facility').textContent:$('#brief').textContent;
  $('#scenic-body').innerHTML=facility?hooks.services()+(run.mission.event?`<p>${html($('#cue').title)} · ${html(run.mission.event.effect)}</p>`:''):hooks.details();
  info.showModal();info.scrollTop=0;
}
$('#hud').onclick=$('#cue').onclick=$('#view-details').onclick=$('#brief').onclick=()=>detail();
$('#view-sites').onclick=$('#facility').onclick=()=>detail(true);
$('#scenic-body').addEventListener('click',e=>{if(e.target.closest('[data-service]'))info.close()});
$('#menu').onclick=()=>{
  $('#zoom').disabled=!geo||camera.z>=3;
  options.showModal();
};
options.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b)return;
  options.close();
  if(b.dataset.open)document.getElementById(b.dataset.open).click();
  if(b.id==='zoom')centerOn(here(),Math.min(3,camera.z*1.8));
  if(b.id==='reset')setCamera(0,0,1,true);
  if(b.id==='names'){allNames=!allNames;updateNameLevel();}
});
for(const d of [sheet,options,info]){
  const close=()=>d===sheet?dismissJourney():d.close();
  d.querySelector('.dismiss').onclick=close;
  d.oncancel=e=>{e.preventDefault();close()};
  d.addEventListener('click',e=>{
    const b=d.getBoundingClientRect();
    if(e.target===d&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))close();
  });
}

function transform({x,y,z},smooth=false){
  world.classList.toggle('smooth',smooth);
  world.style.transform=`translate(${x}px,${y}px) scale(${z})`;
}
function updateNameLevel(){
  map.toggleAttribute('data-full-names',allNames||camera.z>=1.62);
  $('#names').setAttribute('aria-pressed',String(allNames));
  $('#names').textContent=allNames?'역 이름 간결하게':'모든 역 이름 보기';
}
function setCamera(x,y,zoom,smooth=false) {
  const z=clamp(zoom,1,3);
  camera={x:clamp(x,viewport.w*(1-z),0),y:clamp(y,viewport.h*(1-z),0),z};
  transform(camera,smooth);
  updateNameLevel();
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
  const bounds=[...svg.querySelectorAll('.route.picked')].map(p=>p.getBBox());
  const low=Math.max(a.y,a.ly,b.y,b.ly,...bounds.map(r=>r.y+r.height))*geo.s+21;
  const high=Math.min(a.y,a.ly,b.y,b.ly,...bounds.map(r=>r.y))*geo.s-18;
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
      const box=svg.querySelector(`[data-node="${n.id}"] .name`).getBBox();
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
  const obstacles=[...Array.from(root.querySelectorAll('header button:not([hidden])'),el=>el.getBoundingClientRect()),
    {left:sheet.offsetLeft,right:sheet.offsetLeft+sheet.offsetWidth,top:y,bottom:h}];
  for(const stop of svg.querySelectorAll('.stop:not(.current):not(.picked)')){
    const n=position(Number(stop.dataset.node));
    const text=stop.querySelector('.name'),box=text.getBBox();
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
  if(e.button!==0||busy())return;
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
  if(!busy())zoomFrom(camera,e.clientX,e.clientY,camera.z*Math.exp(-.002*e.deltaY));
},{passive:false});
svg.addEventListener('click',e=>{
  const stop=e.target.closest('.available,.blocked');
  if(stop&&!suppressTouch)showJourney(Number(stop.dataset.node));
});
svg.addEventListener('focusin',e=>{
  const n=position(Number(e.target.dataset.node));
  if(n&&camera.z>1&&e.target.matches(':focus-visible'))centerOn(n.id,camera.z);
});
document.addEventListener('keydown',e=>{
  if(busy()||!geo||e.ctrlKey||e.altKey||e.metaKey)return;
  if(sheet.open) {
    if(['1','2','3'].includes(e.key)) {
      const button=$('#modes').children[Number(e.key)-1];
      if(button&&!button.disabled){button.click();depart.focus()}
    }
    return;
  }
  if(document.querySelector('dialog[open]'))return;
  const stations=Array.from(svg.querySelectorAll('.available'));
  const arrow=['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'].indexOf(e.key);
  if(arrow>=0&&stations.length){
    const i=stations.indexOf(document.activeElement);
    const next=i<0?0:(i+(arrow<2?-1:1)+stations.length)%stations.length;
    stations[next].focus({preventScroll:true});
  } else if((e.key==='Enter'||e.key===' ')&&e.target.matches('.available,.blocked')) {
    showJourney(Number(e.target.dataset.node));
  } else if(['+','='].includes(e.key))centerOn(here(),Math.min(camera.z*1.5,3));
  else if(e.key==='-')centerOn(here(),camera.z/1.5);
  else if(e.key==='0'||e.key==='Escape')setCamera(0,0,1,true);
  else return;
  e.preventDefault();
});

const watcher=new ResizeObserver(()=>resize());
new MutationObserver(()=>{
  if(!run||map.classList.contains('still')===quiet())return;
  map.classList.toggle('still',quiet());resize(true);
}).observe(document.body,{attributes:true,attributeFilter:['class']});
motion.addEventListener('change',()=>{if(run)resize(true)});
function hide(){
  if(!run)return;
  for(const d of [options,info,sheet])d.close();
  sequence++;
  selected=choice=run=geo=viewport=null;
  cleanup?.();cleanup=null;
  watcher.disconnect();
  root.remove();
  document.body.classList.remove('scenic-run');
}
function show(parent,next,actions){
  const fresh=!run||run.stage!==next.stage||run.runId!==next.runId;
  if(fresh)hide();
  run=next;
  hooks=actions;
  if(!root.isConnected){
    document.body.classList.add('scenic-run');
    parent.replaceChildren(root);
    // A different stage must not briefly accept input at the last stage's stations.
    svg.replaceChildren();
    const city=$('#city');
    city.removeAttribute('data-painted');
    city.dataset.ready='false';
    city.width=1;
    city.height=1;
    map.dataset.ready='false';
    watcher.observe(map);
  }
  selected=choice=null;
  update();
  if(fresh||!geo)resize(true);
  else {
    geo.here=here();
    drawLines();
    if(camera.z>1)centerOn(here(),camera.z);
  }
}
window.ScenicUI={show,hide,travel:async(old,next)=>{
  if(run!==old||!geo||next.runId!==old.runId||next.stage!==old.stage||next.lastRescue||next.path?.length!==old.path.length+1)return;
  const step=next.path.at(-1);
  await travel(step.from,step.to,step.edgeId);
}};
})();
