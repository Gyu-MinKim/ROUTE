'use strict';
const $=selector=>document.querySelector(selector);
const main=$('main');
const modeNames={walk:'도보',bus:'버스',subway:'지하철'};
const endings={RETIRED:'안전 귀환',ABANDONED:'도전 포기',FAILED:'이동 불가'};
const won=n=>n.toLocaleString('ko-KR')+'원';
let openPanel = 'mission';
const uid=()=>crypto.randomUUID();
let contract,run,selected,choice,reward,districtId,busy=false;
const escapeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ending=({status,endCode})=>endCode==='NO_PATH'?'도착 불가':endings[status];
const station=(id,mission=run.mission)=>escapeText(mission.stationNames?.[id] ?? run.map.nodes[id]?.name ?? '이름 없는 역');
const active=()=>run && !run.expired && !endings[run.status];
const query = new URLSearchParams(location.search);
const scenicMode=query.get('classic')!=='1' && !!window.ScenicUI;
const picker=scenicMode?'/scenic.html':'/design.html';
const designSample = query.get('design');
const designMode = designSample !== null;
const dailyMode = !designMode && query.get('mode') === 'daily';
if (designMode) {
  const back=$('.app-bar .brand-word');
  back.href=picker;
  back.textContent='지구 선택';
  back.setAttribute('aria-label','지구 선택');
  document.body.classList.add('design-run');
}
let integrated = false, journalEnabled = false, dayInfo, rankRequested = query.get('view') === 'ranking';
const path=()=>'/runs/'+run.runId;

async function api(route,body) {
  const res=await fetch('/api/infinity'+route,{
    signal:AbortSignal.timeout(15000),
    ...(body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})
  });
  if (res.status===404) throw Error('연결된 도전을 찾지 못했어요. 모드 설정과 쿠키를 확인하세요.');
  const data=await res.json();
  if (!res.ok) throw Object.assign(Error(({
    CHALLENGE_EXPIRED:'한국 시간 자정에 일일 도전이 끝났어요. 오늘의 도전을 확인하세요.',
    CHALLENGE_VERSION_CHANGED:'규칙이 변경되어 오늘의 새 도전을 시작할 수 없어요.',
    SAVE_CONFLICT:'두 저장 기록이 충돌해 연결을 중단했어요. 쿠키를 유지하고 관리자에게 문의해 주세요.',
    STALE_VERSION:'다른 탭에서 진행했어요. 최신 상태를 확인하세요.',
    RATE_LIMITED:'요청이 많아요. 잠시 후 다시 확인하세요.',
    GENERATION_UNAVAILABLE:'다음 구간을 준비하지 못했어요. 마지막 이동은 저장되지 않았어요.',
    STORAGE_UNAVAILABLE:'저장 장치에 연결하지 못했어요.',
    INVALID_PHASE:'이미 처리된 단계예요.',
    INVALID_INPUT:'선택한 항목을 이용할 수 없어요. 저장 상태를 확인해 주세요.'
  })[data.error]||'요청을 처리하지 못했어요.'),{code:data.error});
  return data;
}
async function load(task) {
  if (busy) return;
  busy=true;
  main.inert=true;
  $('#error').hidden=true;
  try {
    const old=run;
    const next=await task();
    if (scenicMode && old && next) await window.ScenicUI.travel(old,next);
    run=next;
    contract=selected=choice=reward=districtId=null;
    if (run) {
      history.replaceState(null,'','#'+run.runId);
      render(old);
      return run;
    }
  } catch(e) {
    if (!run && !$('#begin')) main.replaceChildren();
    $('#error').textContent=(e instanceof TypeError || e.name==='TimeoutError' ? '서버에 연결할 수 없어요.' : e.message)+' ';
    const retry=document.createElement('button');
    retry.textContent='저장 상태 다시 확인';
    retry.onclick=boot;
    $('#error').append(retry);
    $('#error').hidden=false;
    retry.focus();
  } finally {
    busy=false;
    main.inert=false;
  }
}
function startDesign() {
  if (designSample!=='intro' && !/^[a-z]+-[0-9]{3}$/.test(designSample)) throw Error('지구를 다시 선택하세요.');
  return api('/design',{sample:designSample});
}
function boot() {
  load(async()=>{
    const normal=await api('/bootstrap');
    journalEnabled=normal.journalEnabled===true;
    const id=location.hash.slice(1);
    const hasRun=/^[a-f0-9-]{36}$/.test(id);
    // load() keeps the run ID in the URL. A reload must never start another sample.
    if (designMode) return hasRun ? api('/runs/'+id) : startDesign();
    const profile=await fetch('/api/profile',{signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).catch(()=>null);
    integrated=!!profile?.infinity?.enabled;
    dayInfo=integrated || dailyMode ? await api('/daily').catch(()=>null) : null;
    if (dayInfo && dailyMode) scheduleDayCheck();
    const info=dailyMode ? dayInfo : normal;
    if (hasRun) {
      try {return await api('/runs/'+id);}
      catch (e) {if (!e.message.startsWith('연결된')) throw e;}
    }
    if (!info) throw Error('일일 도전을 불러올 수 없어요. 잠시 뒤 다시 확인하세요.');
    // 기록 조회가 실패해도 진행 중인 도전은 열 수 있다.
    const {history} = dailyMode ? {history:[]} : await api('/history').catch(() => ({history: null}));
    const alternate = dailyMode ? normal : dayInfo;
    const best = info.best;
    window.ScenicUI?.hide();
    document.body.classList.remove('in-run');
    $('#context').replaceChildren();
    $('#resources').replaceChildren();
    $('#recovery').replaceChildren();
    $('#district-rules').hidden=true;
    $('#facility-rules').hidden=!journalEnabled;
    main.innerHTML=`<article class="intro">
      <section>
        <h1>INFINITY<span>.</span></h1>
        ${dailyMode ? `<p><b>일일 도전 · ${info.day}</b><br>한국 시간 자정 갱신</p>` : ''}
        <div class="intro-actions">
          <button class="primary" id="begin">${info.currentRunId?(dailyMode?'일일 도전 이어하기':'도전 이어하기'):dailyMode?'일일 도전 시작하기':'새 도전 시작하기'}</button>
          <button id="view-tutorial">튜토리얼 보기</button>
          ${normal.samplesEnabled===true ? '<a href="/scenic.html">지구 체험</a>' : ''}
        </div>
      </section>
    </article>
    <section class="summary" aria-label="도전과 기록">
      ${integrated ? `<a href="/infinity.html${dailyMode?'':'?mode=daily'}">
        <strong>${dailyMode?'일반 도전':'일일 도전'}</strong>
        ${alternate?.currentRunId?'<small>진행 중</small>':''}
      </a>` : ''}
      <div><strong>${dailyMode?'오늘의 최고 기록':'최고 기록'}</strong>
        <small>${best?.completedStages?`${best.completedStages}구간 완주 · 의뢰 ${best.optionalCount}건`:'완주 기록 없음'}</small>
      </div>
      ${integrated ? '<button data-ranking><strong>랭킹 보기</strong></button>' : ''}
      ${journalEnabled ? '<button data-journal aria-haspopup="dialog"><strong>탐험 도감</strong></button>' : ''}
    </section>
    ${history === null ? '<p>최근 기록을 불러오지 못했어요.</p>' : history.length?`<details class="history"><summary>최근 도전 기록</summary>${history.map(h=>`<p>${ending(h)} · ${h.completedStages}구간 완주 · 의뢰 ${h.optionalCount}건 · ${h.totalUsedTime}분</p>`).join('')}</details>`:''}
    <p class="save-note">이 브라우저에 자동 저장 · 쿠키를 지우면 기록을 불러올 수 없어요.</p>`;
    $('.intro').append($('#intro-map').content.cloneNode(true));
    $('#begin').onclick=()=>info.currentRunId?load(()=>api('/runs/'+info.currentRunId)):begin();
    $('#view-tutorial').onclick=showTutorial;
    if (rankRequested && integrated) { rankRequested=false; showRanking(dailyMode); }
    return null;
  });
}
async function begin() {
  if (designMode) return load(startDesign);
  const daily = run ? !!run.challengeDay : dailyMode;
  const started=await load(()=>api(daily ? '/daily/runs' : '/runs',{startRequestId:uid()}));
  if (started?.version===0 && tutorialEnabled() && !$('dialog[open]')) showTutorial();
}
function act(type,extra={}) {
  return load(async()=>{
    try { return await api(path()+'/'+type,{actionId:uid(),expectedVersion:run.version,...extra}); }
    catch (e) {
      if (e.code==='CHALLENGE_EXPIRED') return api(path());
      throw e;
    }
  }).then(next=>{
    if (next && !next.expired) document.dispatchEvent(new CustomEvent('infinity:commit',{detail:{type}}));
    return next;
  });
}
const journal=$('#journal');
let journalRequest=0;
// Artwork is chosen from a local list. Opaque journal IDs and undiscovered entries never resolve to detailed pictures.
const rewardArt={
  CASH:'bonus-CASH',REST:'bonus-REST',PACK:'bonus-PACK',
  LIGHT_STEP:'perk-LIGHT_STEP',TRANSFER:'perk-TRANSFER',EXPRESS:'perk-EXPRESS',
  SWITCHBACK:'perk-SWITCHBACK',SHORTCUT:'perk-SHORTCUT',CONTRACT:'perk-CONTRACT',
  RAINCOAT:'perk-RAINCOAT',RECOVERY:'perk-RECOVERY',INTERCHANGE:'perk-INTERCHANGE',
  SIDE_STREET:'perk-SIDE_STREET',FIELD_WORK:'perk-FIELD_WORK',
  FOOTWORK:'perk-LONG_WALK',CONNECTION:'perk-EXPRESS_LINK',SURVEY:'perk-LOCAL_GUIDE'
};
const rewardNames={
  '경량 보행':'LIGHT_STEP','환승 기술':'TRANSFER','급행 이용':'EXPRESS','복합 동선':'SWITCHBACK',
  '도시 개척':'SHORTCUT','의뢰 전문가':'CONTRACT','야외 장비':'RAINCOAT','회복 루틴':'RECOVERY',
  '연결 운행':'INTERCHANGE','골목 동선':'SIDE_STREET','현장 조사':'FIELD_WORK',
  '가벼운 발걸음':'FOOTWORK','바로 환승':'CONNECTION','교통 조사':'SURVEY'
};
const regionNames={'중앙지구':'central','수변지구':'waterfront','산악지구':'mountain','산업지구':'industrial','운하지구':'canal','지하지구':'underground'};
const siteArt={'탐험지':'star','상점':'shop','휴식처':'bonus-REST','스위치':'switch','비밀 노선':'shortcut'};
const rewardPic=id=>gamePic(Object.hasOwn(rewardArt,id)?rewardArt[id]:'parcel');
const facilityPic=kind=>gamePic(kind==='shop'?'shop':kind==='switch'?'switch':'bonus-REST');
function gamePic(key) {
  return `<img class="guide-icon" src="/assets/guide/${key}.svg" alt="">`;
}
function journalPic(e) {
  if (!e.found) return gamePic('lock');
  if (Object.hasOwn(regionNames,e.name)) return window.InfinityArt?.badge(regionNames[e.name]) || gamePic('map');
  if (Object.hasOwn(rewardNames,e.name)) return rewardPic(rewardNames[e.name]);
  if (Object.hasOwn(siteArt,e.name)) return gamePic(siteArt[e.name]);
  return gamePic('check');
}
function rewardSample(x) {
  const before=run.resources, after=x.resources;
  if(x.trait || x.empty || !before || !after)return '';
  const changes=[];
  if (after.money!==before.money)changes.push(`${gamePic('wallet')} ${won(before.money)} → ${won(after.money)}`);
  if (after.stamina!==before.stamina)changes.push(`${gamePic('heart')} 체력 ${before.stamina} → ${after.stamina}`);
  return changes.length?`<small class="reward-sample">${changes.join('<br>')}</small>`:'';
}
function journalEntries(entries) {
  const clues=new Map();
  const rows=[];
  for (const e of entries) {
    if (e.found) rows.push(`<div class="journal-entry"><dt>${journalPic(e)}${escapeText(e.name)}</dt><dd>${escapeText(e.text)}</dd></div>`);
    else clues.set(e.text,(clues.get(e.text)||0)+1);
  }
  for (const [hint,count] of clues) {
    rows.push(`<div class="journal-entry unknown"><dt>${gamePic("lock")}미발견${count>1?' · '+count+'개':''}</dt><dd>${escapeText(hint)}</dd></div>`);
  }
  return rows.join('');
}
async function showJournal() {
  const request=++journalRequest;
  const list=$('#journal-list');
  list.textContent='도감을 불러오고 있어요…';
  if (!journal.open) journal.showModal();
  journal.scrollTop=0;
  try {
    const {groups}=await api('/journal');
    if (!journal.open || request!==journalRequest) return;
    list.innerHTML=groups.map((group,i)=>{
      const found=group.entries.filter(e=>e.found).length;
      return `<details ${i===0?'open':''}>
        <summary>${escapeText(group.name)} <small>${found} / ${group.entries.length} 발견</small></summary>
        <dl>${journalEntries(group.entries)}</dl>
      </details>`;
    }).join('') || '<p>아직 도감에 등록된 항목이 없어요.</p>';
  } catch {
    if (request!==journalRequest) return;
    list.innerHTML='<p>도감을 불러올 수 없어요.</p><button type="button">다시 시도</button>';
    list.querySelector('button').onclick=showJournal;
  }
}
main.addEventListener('click',e=>{
  if (!busy && journalEnabled && e.target.closest('[data-journal]')) showJournal();
});
function objective(m,s={},extra=false) {
  const required=m.mandatoryVia!=null;
  const via=m.mandatoryVia??m.optionalVia;
  const done=required?s.viaVisited:s.optionalVisited;
  return `<strong>${station(m.start,m)} → ${station(m.dest,m)}</strong>
    ${via==null?'':`<span class="tag">${done?gamePic('check')+' 완료 · ':''}${required?'필수':'선택'} 경유 · ${station(via,m)}${m.bonus?' +'+won(m.bonus+(extra||run.traits.some(t=>t.id==='CONTRACT')?600:0)):''}</span>`}`;
}
function exploration(m,s={},compact=false) {
  const site=m.exploration;
  if (!site) return '';
  const location=station(site.node,m);
  const name=escapeText(site.name);
  if (compact) {
    const via=site.node===(m.mandatoryVia??m.optionalVia);
    const where=via||name===location?'':' · '+location;
    return `<p class="exploration"><b>${gamePic('star')} ${name}${where}</b> · ${s.explored?'방문 완료 · 완주 시':'경유 후 완주 시'} 구조권</p>`;
  }
  return `<p class="exploration"><b>${gamePic('star')} ${name}${name===location?'':' · '+location}</b><br>${
    s.explored?'들렀어요. 완주하면 구조권을 받아요.':escapeText(site.hint)}</p>`;
}
function rescueNote(compact=false) {
  const {rescue,lastRescue,lastResult,status}=run;
  const optional=compact && run.mission.optionalVia!=null && run.mission.mandatoryVia==null;
  if (lastRescue) return `<p class="rescue" role="status"><b>${gamePic("RESCUE")} ${escapeText(lastRescue.message)}</b>${optional?'<br>선택 경유는 건너뛸 수 있어요.':''}</p>
    ${lastRescue.reason?`<details><summary>구조 직전 상황</summary><p>${escapeText(lastRescue.reason)}</p></details>`:''}`;
  if (!rescue) return '';
  const earned=status==='REWARD' && lastResult?.rescueEarned;
  const label=rescue.used ? (rescue.usedAt?`${rescue.usedAt}구간에서 구조권 사용`:'구조권 사용 완료') :
    earned?'구조권을 받았어요.':rescue.available?'구조권 보유':'';
  return label ? `<p class="rescue">${gamePic("RESCUE")} ${label}${!compact && rescue.available && active()?' · 실패 시 한 번 자동으로 사용해요.':''}</p>` : '';
}
function forecast(m,s={}) {
  const e=m.event;
  return e?`<div class="alert ${s.used>=e.at?'on':''}">${gamePic(e.id==='RAIN'?'rain':e.id==='JAM'?'jam':e.id==='RAIL_OFF'?'rail-off':'clock')} ${s.used>=e.at?'진행 중 · ':''}${e.at}분부터 ${escapeText(e.name)}　${escapeText(e.effect)}</div>`:'<div class="alert">지금은 모든 수단이 정상 운행해요.</div>';
}
function difficulty(m,compact=false) {
  const level=m.difficulty;
  if (!level) return '';
  // Keep unfamiliar server warnings intact. The full guidance stays in the info tab.
  const text=compact?String(level.text)
    .replace(/^일반 노선으로 완주 가능 · /,'')
    .replace(/^완주 보급 감소 · 의뢰와 시설 활용 · /,'보급 감소 · '):level.text;
  return `<p class="difficulty"><b>${escapeText(level.name)}</b> · ${escapeText(text)}</p>`;
}
function hud(s) {
  return `<div class="hud"><span>남은 시간 <b>${s.limit-s.used}분</b></span><span>교통비 <b>${won(s.money)}</b></span></div>`;
}
function movementInfo(s) {
  return `<div class="movement-info"><span>체력 <b>${s.stamina}</b></span><span>환승 <b>${s.rem ? s.rem+'분 남음' : '없음'}</b></span></div>`;
}
const edgeKinds={express:'급행',bridge:'다리',ferry:'연락선 (버스 요금)',pass:'고갯길',tunnel:'터널',gate:'출입구',bypass:'우회로',shortcut:'지름길',secret:'비밀 노선'};
const facilityMarks={shop:'₩',rest:'＋',switch:'◆'};
const facilityTypes={shop:'상점',rest:'휴식',switch:'스위치'};
const districtLength=m=>m.length??5;
const finale=m=>m.finale??(m.slot===districtLength(m));
function progress(m) {
  const length=districtLength(m);
  const label=m.district ? escapeText(m.district.name)+' · '+m.slot+' / '+length : run.act+'지역 · 중앙지구';
  const phase=finale(m)?'지구 돌파':m.missionTemplateId==='RISK'?'위험 계약':(m.elite??(m.slot===4))?'정예 구간':'';
  const steps=Array.from({length},(_,i)=>`<i class="${i<m.slot?'filled':''}"></i>`).join('');
  return `<div class="progress"><small class="${m.district?'district-name':''}">${label}${phase?' · '+phase:''}</small>
    <div class="steps" role="img" aria-label="지구 진행 ${m.slot} / ${length}">${steps}</div></div>`;
}
function modeName(move) {
  if (move?.mode==='bus' && run.map.edges.find(e=>e.id===move.edgeId)?.kind==='ferry') return '연락선';
  return modeNames[move?.mode];
}
function edgeInfo() {
  const rows=run.map.edges.filter(e=>edgeKinds[e.kind] || e.lock || run.mission.event?.edgeIds?.includes(e.id));
  return rows.map(e=>`<p>${station(e.a)}–${station(e.b)} · ${edgeKinds[e.kind]||'도로'}${e.lock?' · '+escapeText(e.lock):''}</p>`).join('');
}
function facilityList(m,hint='',icons=false) {
  const sites=m.facilities || [];
  if (!sites.length && !hint) return '';
  return `<details class="facilities"><summary>${sites.map(f=>
    `<span aria-label="${facilityTypes[f.kind]} · ${station(f.node,m)}">${icons?facilityPic(f.kind):facilityMarks[f.kind]} ${station(f.node,m)}</span>`).join('')}${hint?'지구 단서':''}</summary>
    ${hint?`<p>${escapeText(hint)}</p>`:''}
    ${sites.map(f=>`<p><b>${facilityPic(f.kind)} ${escapeText(f.name)} · ${station(f.node,m)}</b><br>${escapeText(f.hint)}</p>`).join('')}
    </details>`;
}
function secretNote() {
  const route=run.map.edges.find(e=>e.kind==='secret');
  if (!route) return '';
  const state=route.lock?escapeText(route.lock):'이용 가능';
  const hint=run.secretUsed?(run.resources.secretTaken?'지하지구를 발견했어요.':''):
    run.resources.secretOpen?'이 길을 지나면 새로운 지구를 발견할 수 있어요.':'';
  return `<p class="secret-note"><b>${gamePic(route.lock?'locked':'shortcut')} 비밀 노선 · ${station(route.a)}–${station(route.b)}</b> · ${state}${hint?'<br>'+hint:''}</p>`;
}
function hereFacility() {
  return run.mission.facilities?.find(f=>f.node===run.resources.node)?.kind;
}
function serviceChoices() {
  if (!run.services?.length) return '';
  return `<div class="services" role="group" aria-label="현재 역 시설">
    ${run.services.map(x=>`<button type="button" data-service="${escapeText(x.id)}" aria-haspopup="dialog" ${x.disabled?'disabled':''}>
      <b>${facilityPic(hereFacility())} ${escapeText(x.name)}</b><span>${escapeText(x.text)}</span>
      ${x.disabled?`<small>${escapeText(x.disabled)}</small>`:''}</button>`).join('')}
  </div>`;
}
function recoveryLabel(m) {
  const amount=m.recovery??30;
  if (m.length) return '기본 '+amount;
  return String(amount+(run.traits.some(t=>t.id==='RECOVERY')?15:0));
}
const serviceDialog=$('#service-dialog');
function confirmService(id) {
  const offer=run.services?.find(x=>x.id===id);
  if (!offer || offer.disabled) return;
  $('#service-title').innerHTML=facilityPic(hereFacility())+' '+escapeText(offer.name);
  $('#service-text').textContent=offer.text;
  const s=run.resources;
  $('#service-note').textContent=`현재 ${s.limit-s.used}분 · ${won(s.money)} · 체력 ${s.stamina}`;
  $('#use-service').onclick=async()=>{
    serviceDialog.close();
    const next=await act('service',{offerId:id});
    if (next && !next.expired && !next.lastRescue && active()) {
      if (document.body.classList.contains('scenic-run')) {
        $('#location').prepend(offer.name+' 이용 완료. ');
        return;
      }
      const note=document.createElement('p');
      note.className='service-result';
      note.setAttribute('role','status');
      note.textContent=offer.name+' 이용 완료';
      $('#controls').prepend(note);
      note.scrollIntoView({block:'nearest'});
    }
  };
  serviceDialog.showModal();
}
function board(old) {
  const {map:{nodes,edges},mission:m,resources:s,path}=run;
  const width=run.map.width??1000, height=run.map.height??600;
  const facilities=m.facilities||[];
  const here=run.services?.length && facilities.find(f=>f.node===s.node && f.kind!=='switch');
  const last=old?.version+1===run.version && old.path.length<path.length && edges.find(e=>e.id===path.at(-1)?.edgeId);
  const unlock=old && !old.traits.some(t=>t.id==='SHORTCUT') && run.traits.some(t=>t.id==='SHORTCUT');
  const available = new Set(run.moves.map(a=>a.edgeId+':'+a.mode));
  const traveled = new Set(path.map(a=>a.edgeId+':'+a.mode));
  const adjacent=new Set([...run.moves,...run.blockedMoves].map(a=>a.to));
  function line(e,mode,offset=0) {
    const a=nodes[e.a],b=nodes[e.b];
    const length=Math.hypot(a.x-b.x,a.y-b.y)||1;
    const dx=(b.y-a.y)*offset/length,dy=(a.y===b.y?offset:(a.x-b.x)*offset/length);
    return `<line x1="${a.x+dx}" y1="${a.y+dy}" x2="${b.x+dx}" y2="${b.y+dy}" class="${mode}"/>`;
  }
  const links=edges.map(e=>{
    const timed=m.event?.edgeIds?.includes(e.id);
    const closed=e.id===m.closed || timed || e.lock==='폐쇄';
    if(e.lock) return line(e,'locked')+(closed?`<text class="cross" x="${(nodes[e.a].x+nodes[e.b].x)/2}" y="${(nodes[e.a].y+nodes[e.b].y)/2+12}">×</text>`:'');
    const shortcut=e.kind==='shortcut'||(!m.district && e.id>=20);
    const secret=e.kind==='secret';
    const event=s.used>=m.event?.at?m.event.id:null;
    const active={RAIN:'walk',JAM:'bus',RAIL_OFF:'subway'}[event];
    const modes=Object.keys(modeNames).filter(k=>e[k]);
    return modes.map((k,i)=>{
      const key=e.id+':'+k;
      const state=available.has(key)?'active':traveled.has(key)?'used':'idle';
      return line(e,`${k} ${state}${active===k?' affected':''}${shortcut?' opened'+(unlock?' flash':''):''}${secret?' secret':''}`,
        13*(i-(modes.length-1)/2));
    }).join('');
  }).join('');
  const stops=nodes.map(n=>{
    const current=n.id===s.node, goal=n.id===m.dest,via=n.id===(m.mandatoryVia??m.optionalVia);
    const button=adjacent.has(n.id);
    const reachable=run.moves.some(a=>a.to===n.id);
    const explore=n.id===m.exploration?.node;
    const facility=facilities.find(f=>f.node===n.id);
    const description=[station(n.id),current?'현재 위치':'',goal?'목적지':'',via?'경유지':'',explore?'탐험지':'',
      facility?escapeText(facility.name):'',reachable?'이동 가능':button?'이동 불가':''].filter(Boolean).join(', ');
    return `<g class="stop ${current?'here':''} ${goal?'goal':''} ${via?'via':''} ${reachable?'adjacent':''}"
      transform="translate(${n.x},${n.y})" ${button?`data-node="${n.id}" tabindex="0" role="button"`:'role="img"'} aria-label="${description}">
      <rect x="-80" y="-38" width="160" height="122" fill="transparent"/>
      ${goal?`<path class="flag" transform="${m.district?.axis==='y'?'translate(38 30)':'translate(0 0)'}" d="M0 -26V-74M1 -73Q13 -79 23 -73T47 -73V-48Q33 -42 23 -48T1 -48Z"/>`:''}
      ${via?'<path d="M0 -40L40 0 0 40 -40 0Z" class="ring"/>':''}
      ${explore?`<image class="explore-mark" href="/assets/guide/${s.explored?'check':'star'}.svg" x="-62" y="-59" width="40" height="40" pointer-events="none"/>`:''}
      ${facility?`<text class="facility-mark" x="${explore?50:-50}" y="0">${facilityMarks[facility.kind]}</text>`:''}
      <circle r="${current?22:17}" class="point"/>
      <text y="65">${station(n.id)}</text></g>`;
  }).join('');
  return `<div class="board">
    <div class="map-tools"><span>${escapeText(m.district?.name || '중앙지구 A')}</span><button id="zoom" aria-pressed="false" aria-label="지도 확대">확대 ＋</button></div>
    <div class="scroll"><svg class="map${height>width?' tall':''}" viewBox="${m.district?`0 0 ${width} ${height}`:'0 25 1000 575'}" role="group" aria-label="역 선택">
      <defs><pattern id="grid" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M80 0H0V80" fill="none" class="city-grid" stroke-width="2"/></pattern></defs>
      <rect width="${width}" height="${height}" fill="url(#grid)"/>
      ${window.InfinityArt?.terrain(run) || ''}
      <g>${links}</g><g>${last?line(last,'pulse'):''}</g><g>${stops}</g></svg></div>
    <div class="legend"><span><i class="dot here"></i>현재 위치</span><span><i class="dot adjacent"></i>이동 가능</span>
      <span>${gamePic("flag")} 목적지</span>${m.mandatoryVia!=null||m.optionalVia!=null?'<span>◇ 경유지</span>':''}
      ${m.exploration?`<span>${gamePic(s.explored?'check':'star')} ${s.explored?'탐험 완료':'탐험지'}</span>`:''}
      ${[...new Set(facilities.map(f=>f.kind))].map(kind=>`<span>${facilityMarks[kind]} ${facilityTypes[kind]}</span>`).join('')}
      ${here?`<button id="at-stop" aria-controls="controls">${escapeText(here.name)} 보기 ↓</button>`:''}</div>
  </div>`;
}
function serviceDetail(entry) {
  return [entry.time && entry.time+'분',entry.cost && won(entry.cost),'체력 +'+entry.healed].filter(Boolean).join(' · ');
}
function serviceSummary() {
  if (!run.serviceLog?.length) return '';
  // 사용 시간과 지출은 서버의 used와 spent에 이미 포함된다.
  return `<dt>시설 이용</dt><dd class="service-summary">
    ${run.serviceLog.map(entry=>`<div>${escapeText(entry.name)} · ${serviceDetail(entry)}</div>`).join('')}
    <small>시간과 비용은 위 합계에 포함돼요.</small></dd>`;
}
function journeyLog(view) {
  const entries=[];
  const add=(title,detail)=>{
    if (view==='log') entries.push(`<p><b>${title}</b><br>${detail}</p>`);
    else if (view==='reward') entries.push(`<p>${title} · ${detail}</p>`);
    else entries.push(`${title}　${detail}`);
  };
  function addServices(afterMove) {
    for (const entry of run.serviceLog||[]) {
      if (entry.afterMove===afterMove) add(station(entry.node)+' · '+escapeText(entry.name),serviceDetail(entry));
    }
  }
  addServices(0);
  run.path.forEach((a,i)=>{
    add((Object.hasOwn(modeNames,a.mode)?gamePic(a.mode)+' ':'')+station(a.from)+' → '+station(a.to),`${modeName(a)}${view==='reward'?' ':' · '}${a.time}분 · ${won(a.cost)} · 체력 −${a.stamina}`);
    addServices(i+1);
  });
  return entries.join(view==='finish'?'<br>':'');
}
function panels() {
  const {mission:m, resources:s, traits}=run;
  const options={mission:'미션',info:'정보',log:'기록'};
  return `<div class="choices" role="group" aria-label="게임 정보">${Object.entries(options).map(([id,name])=>
    `<button data-panel="${id}" aria-controls="${id}" aria-pressed="${openPanel===id}">${name}</button>`).join('')}</div>
    <section class="panel" id="mission" ${openPanel==='mission'?'':'hidden'}>
      ${progress(m)}
      ${objective(m,s)}
      ${m.event ? forecast(m,s) : ''}
      ${secretNote()}
      ${exploration(m,s,true)}
      ${rescueNote(true)}
      <div class="mission-time"><div class="timeline"><div style="width:${100*s.used/s.limit}%"></div>${m.event && m.event.at<=s.limit?`<i style="left:${100*m.event.at/s.limit}%"></i>`:''}</div>
      <div class="clock">${s.used}분 경과 / ${s.limit}분</div></div>
      ${difficulty(m,true)||`<div class="clock">완주 +${won(m.payout)} · 체력 ${m.length?'':'+'}${recoveryLabel(m)}</div>`}
    </section>
    <section class="panel" id="info" tabindex="0" aria-label="구간 정보" ${openPanel==='info'?'':'hidden'}>
      ${m.district?.hint?`<p class="district-hint">${escapeText(m.district.hint)}</p>`:''}
      ${facilityList(m)}
      ${difficulty(m)}
      ${exploration(m,s)}
      ${run.rescue?.available?'<p>구조권은 실패 시 한 번 자동으로 사용해요.</p>':''}
      ${synergies(run.synergies)}
      <h2>지도 범례</h2>
      <div class="legend"><span><i class="subway"></i>지하철</span><span><i class="bus"></i>버스</span><span><i class="walk"></i>도보</span></div>
      <p>회색 파선은 잠금, ×는 이번 구간의 폐쇄 표시예요.</p>
      ${m.district ? edgeInfo() : `<p>${traits.some(t=>t.id==='SHORTCUT')?'서문–중앙역, 주거지–강변이 열렸어요.':'도시 개척을 고르면 서문–중앙역, 주거지–강변이 열려요.'}</p>`}
      <h3>보유 특성 · ${traits.length}개</h3>${traitList()}
    </section>
    <section class="panel" id="log" ${openPanel==='log'?'':'hidden'}>
      <h2>내 이동 기록</h2>
      ${journeyLog('log')||'<p>아직 이동한 기록이 없어요.</p>'}
    </section>`;
}
// Only shorten familiar descriptions. Changed rules and unknown effects stay verbatim.
function compactEffect(text) {
  return String(text)
    .replace(/^도보 −1분, 폭우의 시간·체력 페널티 무효$/,'도보 −1분 · 폭우 페널티 없음')
    .replace(/^한 구간에서 세 이동 수단을 모두 쓰고 완주하면 체력 (\d+) 추가 회복$/,'세 수단 모두 써서 완주 시 체력 +$1')
    .replace(/^세 이동 수단을 모두 쓰고 완주하면 ([\d,]+원) 추가$/,'세 수단 모두 써서 완주 시 +$1')
    .replace(/^버스와 지하철 사이 환승 시 (\d+)분 단축$/,'버스 ↔ 지하철 환승 −$1분');
}
function synergies(list,upcoming=false) {
  if (!list?.length) return '';
  const traits=upcoming?[...run.traits,...run.pendingReward]:run.traits;
  return list.map(x=>{
    const names=x.needs?.map(id=>traits.find(t=>t.id===id)?.name);
    const pair=names?.length && names.every(Boolean)?`<span>${names.map(escapeText).join(' + ')}</span>`:'';
    return `<span class="synergy"><b>${upcoming?'새 조합':'조합 효과'} · ${escapeText(x.name)}</b>${pair}${escapeText(upcoming?compactEffect(x.text):x.text)}</span>`;
  }).join('');
}
function traitList() {
  return run.traits.map(t=>`<p class="trait-row"><b>${rewardPic(t.id)} ${escapeText(t.name)}</b>　${escapeText(t.text)}</p>`).join('')||'<p>아직 보유한 특성이 없어요.</p>';
}
function controls() {
  const s=run.resources;
  const destinations = [...new Set(run.moves.map(a=>a.to))];
  const prompt = selected==null?(destinations.length?'':'이동 가능한 역이 없어요. 현재 역의 시설을 확인하세요.'):
    destinations.includes(selected)?'이동 수단 선택':'현재 이동할 수 없는 역이에요.';
  let detail=prompt;
  if (choice) {
    const {effects,time,raw,cost,stamina}=choice;
    const timing=effects.length ? `기본 ${raw}분 → ${time}분 · ${effects.map(escapeText).join(' · ')}<br>이동 후` : `${time}분 이동 후`;
    detail=`${timing} <b>${s.limit-s.used-time}분 · ${won(s.money-cost)} · 체력 ${s.stamina-stamina}</b>`;
  }
  const options=Object.entries(modeNames).map(([key,label],i)=>{
    const a=[...run.moves,...run.blockedMoves].find(x=>x.to===selected && x.mode===key);
    return `<button data-mode="${key}" aria-pressed="${choice===a && !!a}" ${!a||a.invalid?'disabled':''}>
      <b><kbd>${i+1}</kbd>${gamePic(key)} ${modeName(a)||label}</b>
      ${a?.time?`<span>${a.time}분</span><span>${won(a.cost)}</span><span>체력 −${a.stamina}</span>`:''}
      ${a?.invalid||!a?`<small>${a?.invalid||'노선 없음'}</small>`:''}</button>`;
  }).join('');
  const site=run.mission.facilities?.find(f=>f.node===selected);
  const secret=run.map.edges.find(e=>e.kind==='secret' &&
    ((e.a===s.node && e.b===selected) || (e.b===s.node && e.a===selected)));
  $('#controls').innerHTML=`${movementInfo(s)}
    ${serviceChoices()}
    <div class="selection"><h2>${station(s.node)} → ${selected==null?'역 선택':station(selected)}</h2>
      ${selected==null?'':'<button id="cancel">선택 취소</button>'}
    </div>
    ${site?`<p class="facility-hint"><b>${escapeText(site.name)}</b> · ${escapeText(site.hint)}</p>`:''}
    ${secret?`<p class="facility-hint"><b>비밀 노선</b> · ${secret.lock?escapeText(secret.lock):'개방'}</p>`:''}
    ${selected==null?`<div class="stations">${destinations.map(id=>`<button data-station="${id}">${station(id)}</button>`).join('')}</div>`:options}
    <p id="move-detail" class="detail" role="status">${detail}</p>
    <button id="move" class="primary" aria-describedby="move-detail" ${choice?'':'disabled'}>${choice?station(selected)+'까지 ':''}이동 확정</button>`;
  document.querySelectorAll('[data-node]').forEach(el=>el.setAttribute('aria-pressed',Number(el.dataset.node)===selected));
}
function districtChoices() {
  if (!run.districtOffers?.length) return '';
  const button=offer=>{
    const event=offer.preview?.event;
    const length=offer.preview?.length;
    const risk=event?`${event.at}분 · ${escapeText(event.name)}`:offer.preview?.limit?`제한 ${offer.preview.limit}분`:escapeText(offer.hint);
    return `<button type="button" data-district="${escapeText(offer.id)}" aria-pressed="false" aria-controls="district-preview">
      <span class="district-picture" aria-hidden="true">${window.InfinityArt?.badge(offer.id) || ''}</span>
      <span class="district-caption">
        <span class="district-title"><b>${escapeText(offer.name)}</b>${length?`<small>${length}구간</small>`:''}</span>
        <span class="district-risk">${event?'<span class="sr-only">첫 구간 주의 사항 </span>':''}${risk}</span>
      </span>
    </button>`;
  };
  return `<h3 id="district-heading">다음 지구${run.districtOffers.every(x=>x.preview?.event)?'<small>첫 구간 운행 변경</small>':''}</h3>
    <div class="districts" role="group" aria-labelledby="district-heading">
      ${run.districtOffers.map(button).join('')}
    </div>`;
}
function nextMission() {
  return run.districtOffers?.find(x=>x.id===districtId)?.preview ||
    run.missionOffers?.find(x=>x.id===contract)?.preview || run.nextStagePreview;
}
function nextPreview() {
  const district=run.districtOffers?.find(x=>x.id===districtId);
  if (run.districtOffers?.length && !district) return '';
  const target=nextMission();
  const name=district?.name || target.district?.name;
  if (district) return `<div class="first-stop">${objective(target,{},reward==='CONTRACT')}
      <b>${gamePic('clock')} ${target.limit}분 제한</b></div>
    ${forecast(target)}${difficulty(target,true)}${exploration(target)}
    ${facilityList(target,district.hint,true)}`;
  return `<div class="kicker">${name?escapeText(name)+' · ':''}다음 구간　${target.limit}분 제한</div>
    ${objective(target,{},reward==='CONTRACT')}${difficulty(target)}${forecast(target)}${facilityList(target,'',true)}${exploration(target)}`;
}
function refreshReward() {
  const item=run.pendingReward.find(x=>x.id===reward);
  const take=$('#take');
  const needContract=run.missionOffers?.length && !contract;
  const needDistrict=run.districtOffers?.length && !districtId;
  const target=nextMission();
  const warningFor=offer=>!needContract && !needDistrict && offer?.warnings?.find(w=>
    w.districtId===target.district?.id && w.missionOfferId===(contract||'STANDARD'));
  const warning=warningFor(item);
  const notice=$('#reward-warning');
  notice.textContent=warning?warning.text:'';
  notice.hidden=!warning;
  document.querySelectorAll('[data-reward]').forEach((button,i)=>{
    button.querySelector('.unplayable').hidden=!warningFor(run.pendingReward[i]);
  });
  take.disabled=!item || needContract || needDistrict || !!warning;
  const preview=$('.preview');
  const expanded=preview.querySelector('details[open]');
  preview.innerHTML=nextPreview();
  if (expanded) preview.querySelector('details')?.setAttribute('open','');
  if (item) take.textContent=needDistrict?'지구 선택 필요':needContract?'계약 선택 필요':warning?'선택 변경 필요':
    item.empty?'계속':won(item.resources.money)+' · 체력 '+item.resources.stamina+' · 출발';
}
function result() {
  const {lastResult:l,nextStagePreview:n,stage,pendingReward:offers,resources:s,status}=run;
  const done=!!endings[status];
  if(done) return `<section class="panel finish"><div class="kicker">${gamePic(status==="RETIRED"?"bonus-RETIRED":"bonus-FAILED")} 운행 종료</div><h1>${ending(run)}</h1>
    <h2>${run.completedStages}구간 완주 · 의뢰 ${run.optionalCount}건 · 완주 시간 ${run.totalUsedTime}분</h2>
    ${run.endReason?`<p>${run.endCode==='NO_PATH'?'':station(s.node)+'에서 더 이동할 수 없어요. '}${escapeText(run.endReason)}</p>${objective(run.mission,s)}${forecast(run.mission,s)}${hud(s)}${movementInfo(s)}`:''}
    ${rescueNote()}
    ${!designMode && run.mission.district?`<p>${escapeText(run.mission.district.name)} · ${stage}구간 종료 · 새 도전은 첫 구간부터 · 개인 기록 유지</p>`:''}
    <p>${journeyLog('finish')}</p><div class="pair"><button id="again" class="primary">${designMode?'같은 지형 다시 시작':'새 도전 시작하기'}</button>
      ${designMode?`<a href="${picker}">지구 선택</a>`:'<a href="/">홈으로</a>'}</div>
    ${designMode?'':`<details><summary>도전 정보</summary><p>재현 시드　${run.seed} · ${run.profile}</p></details>`}</section>`;
  const cleared=finale(run.mission);
  const picking=!!run.districtOffers?.length;
  const allTraits=offers.every(x=>x.trait);
  // Keep the separate breakdown when the credited amount differs or includes bonuses.
  const breakdown=l.order || l.survey || l.payout!==l.gained || l.recovery!==l.healed;
  return `<section class="panel result ${cleared?'clear':''}${picking?' junction':''}">
    <div class="arrival"><div class="kicker">${gamePic(cleared?"bonus-BREAKTHROUGH":"bonus-CLEAR")} ${stage}구간 · ${cleared?'지구 돌파':'완주'}</div>
      <h2>${station(s.node)}${picking?'':' 도착'} · ${l.used}분 소요</h2></div>
    <dl class="settlement">
      <dt>사용</dt><dd>${won(l.spent)} · 체력 ${l.fatigue}</dd>
      ${serviceSummary()}
      ${breakdown?`<dt>완주 보상</dt><dd>${won(l.payout)}${l.order?' + 의뢰 '+won(l.bonus):''} · 체력 +${l.recovery}</dd>`:''}
      ${l.survey?`<dt>교통 조사</dt><dd>+${won(l.survey)}</dd>`:''}
      <dt>보상 후</dt><dd><b>${won(s.money)} (+${won(l.gained)}) · 체력 ${s.stamina} (+${l.healed})</b></dd>
    </dl>
    ${run.mission.missionTemplateId==='RISK'?(run.mission.length?'<p>위험 계약 완료 · 교통비 상한 7,500원</p>':`<p>위험 계약 추가 지급　${won(Math.max(0,l.gained-1900-l.bonus))} / 900원 (자금 상한 적용)</p>`):''}
    <div class="perks">${rescueNote(picking)}
    ${run.secretUsed && run.districtOffers?.some(x=>x.id==='underground')?`<p>${gamePic('shortcut')} 비밀 노선 · 지하 개방</p>`:''}</div>
    ${districtChoices()}
    <div id="district-preview" class="preview" role="status">${nextPreview()}</div>
    ${run.missionOffers?.length?`<h3>다음 계약 선택</h3>
      <div class="pair">${run.missionOffers.map(x=>`<button data-contract="${x.id}" aria-pressed="false">
        <b>${gamePic(x.id==='RISK'?'bonus-RISK':'bonus-STANDARD')} ${x.id==='RISK'?'위험 · 필수':'일반 · 선택'} 경유　${station(x.preview?.mandatoryVia ?? x.preview?.optionalVia ?? n.optionalVia,x.preview || n)}</b>
        <small>완주 ${won(x.successPayout)} + 경유 ${won(x.optionalPayout+(run.traits.some(t=>t.id==='CONTRACT')?600:0))}</small>
      </button>`).join('')}</div>
      <p>제한 시간 동일 · 위험 계약은 필수 경유 · 교통비 상한 7,500원</p>`:''}
    <h3 class="reward-heading">${offers.every(x=>x.empty)?'교통비와 체력 가득 참 · 보급 없이 출발':'보상 선택'}${allTraits?'<small>도전 중 유지</small>':''}</h3>
    ${synergies(run.synergies)}
    <div class="offers${allTraits?' traits-only':''}" ${offers.every(x=>x.empty)?'hidden':''}>${offers.map(x=>`<button data-reward="${escapeText(x.id)}" ${x.empty?'disabled':''} aria-pressed="false">${allTraits?'':`<small>${x.trait?'도전 중 유지':'즉시 보급'}</small>`}<b>${rewardPic(x.id)} ${escapeText(x.name)}</b><span class="effect">${escapeText(compactEffect(x.text))}</span>
      ${synergies(x.synergies,true)}
      <small hidden class="unplayable">이 조합으로는 완주할 수 없어요.</small>
      ${x.empty?'<small>상한 도달 · 변화 없음</small>':rewardSample(x)}</button>`).join('')}</div>
    <p id="reward-warning" role="alert" hidden></p>
    <div class="pair">${cleared?'<button id="retire" aria-label="기록 남기고 안전 귀환" title="기록 남기고 안전 귀환">안전 귀환</button>':''}<button class="primary" id="take" disabled>다음 구간으로</button></div>
    </section>`;
}
function scenicDetails() {
  const {mission:m,resources:s,traits}=run;
  return `${progress(m)}
    <div class="scenic-goal">${objective(m,s)}</div>
    ${movementInfo(s)}
    ${m.event?forecast(m,s):''}${rescueNote(true)}${exploration(m,s,true)}
    ${secretNote()}${facilityList(m,'',true)}
    <details><summary>구간 안내</summary>
      ${m.district?.hint?`<p>${escapeText(m.district.hint)}</p>`:''}${difficulty(m)}
      <p>점선은 잠긴 노선, ×는 폐쇄된 노선입니다.</p>${edgeInfo()}
    </details>
    <details><summary>보유 특성 · ${traits.length}개</summary>${synergies(run.synergies)}${traitList()}</details>
    <details><summary>이동 기록 · ${run.path.length}회</summary>
      ${journeyLog('log')||'<p>이동 전</p>'}
    </details>`;
}

function render(old) {
  if (serviceDialog.open) serviceDialog.close();
  const {mission:m,resources:s,status,traits,path}=run;
  const play=status==='PLAYING' && !run.expired;
  const keepZoom=play && old?.stage===run.stage && old.runId===run.runId && $('.map.zoom');
  document.body.classList.add('in-run');
  $('#context').textContent=`${run.challengeDay?'일일 도전':'INFINITY'} · ${run.stage}구간`;
  $('#resources').innerHTML=play?hud(s):'';
  $('#recovery').textContent=recoveryLabel(m)+'만큼 ';
  $('#district-rules').hidden=!m.district;
  $('#facility-rules').hidden=run.rulesetVersion!==3;
  if (old?.stage!==run.stage || run.lastRescue || s.explored && !old?.resources.explored ||
      s.secretOpen && !old?.resources.secretOpen || run.secretUsed && !old?.secretUsed ||
      m.event && old?.resources.used<m.event.at && s.used>=m.event.at) openPanel='mission';
  if (play && scenicMode) {
    window.ScenicUI.show(main,run,{
      details:scenicDetails,services:serviceChoices, integrated,journalEnabled,designMode,
      move:({edgeId,to,mode})=>act('move',{edgeId,to,mode})
    });
    return;
  }
  window.ScenicUI?.hide();
  if (run.expired && !endings[status]) {
    main.innerHTML=`<section class="panel finish"><div class="kicker">${run.challengeDay} · 일일 도전</div>
      <h2>이 도전은 자정에 끝났어요</h2><p>${run.completedStages}구간 완주 · 의뢰 ${run.optionalCount}건</p>
      <a href="/infinity.html?mode=daily">오늘의 도전 보기</a><button data-ranking>당일 랭킹</button></section>`;
    return;
  }
  main.innerHTML=`${play?`<div class="game">${board(old)}
      <aside>${panels()}<section id="controls" class="panel" aria-label="이동 선택" tabindex="-1"></section></aside>
    </div>`:result()}
    <footer>
      ${integrated?`<span>${run.challengeDay?'일일 도전 · '+run.challengeDay:'일반 도전'}</span><button data-ranking>랭킹 보기</button>`:''}
      ${journalEnabled?'<button data-journal aria-haspopup="dialog">탐험 도감</button>':''}
      ${!play?`<details><summary>특성 ${traits.length}개</summary>${synergies(run.synergies)}${traitList()}</details>`:''}
      ${status==='REWARD'?`<details><summary>이동 기록 ${path.length}${run.serviceLog?.length?' · 시설 '+run.serviceLog.length+'회':''}</summary>${journeyLog('reward')}</details>`:''}
      ${active()?`${designMode?`<a href="${picker}">지구 선택</a>`:'<a href="/">저장 후 나가기</a>'}<button id="abandon">도전 포기</button>`:''}
    </footer>`;
  if (play) controls();
  if (keepZoom) setZoom(true);
  if (status==='REWARD') {
    if (run.pendingReward.every(x=>x.empty)) reward=run.pendingReward[0].id;
    refreshReward();
    const group=$('.districts');
    if (group) import('/district-cards.mjs').then(m=>m.paintCards(group)).catch(()=>{ /* SVG badges remain available. */ });
  }
  if (old?.status!==status || run.lastRescue) window.scrollTo(0,0);
  else if (play && window.innerWidth <= 800) $('.board').scrollIntoView({block:'nearest'});
}
main.addEventListener('click',e=>{
  if (busy || !run) return;
  const el=e.target.closest('button,[data-node]');
  if (!el) return;
  const {node=el.dataset.station,mode,reward:pick,panel}=el.dataset;
  if (el.dataset.service) return confirmService(el.dataset.service);
  if (el.closest('#scenic') && el.id!=='abandon') return;
  if (el.id==='at-stop') {
    ($('#controls [data-service]:enabled') || $('#controls')).focus({preventScroll:true});
    $('#controls').scrollIntoView({block:'start'});
    return;
  }
  if (panel) {
    openPanel=panel;
    document.querySelectorAll('[data-panel]').forEach(button=>{
      button.setAttribute('aria-pressed',button===el);
      document.getElementById(button.dataset.panel).hidden=button!==el;
    });
  }
  if (el.id==='cancel') cancelSelection();
  if (node!=null) {
    selected=+node;
    choice=null;
    controls();
    if (el.dataset.station) $('#controls [data-mode]:enabled')?.focus({preventScroll:true});
    if (window.innerWidth <= 800) $('#move').scrollIntoView({ block: 'nearest' });
  }
  if (mode) {
    choice=run.moves.find(x=>x.to===selected && x.mode===mode);
    controls();
    $('#move').focus({preventScroll:true});
    $('#move').scrollIntoView({block:'nearest'});
  }
  if (pick) {
    reward=pick;
    document.querySelectorAll('[data-reward]').forEach(b=>b.setAttribute('aria-pressed',b===el));
  }
  if (el.dataset.contract) {
    contract=el.dataset.contract;
    document.querySelectorAll('[data-contract]').forEach(b=>b.setAttribute('aria-pressed',b===el));
  }
  if (el.dataset.district) {
    districtId=el.dataset.district;
    document.querySelectorAll('[data-district]').forEach(b=>b.setAttribute('aria-pressed',b===el));
  }
  if (pick || el.dataset.contract || el.dataset.district) refreshReward();
  if (el.id==='move' && choice) {
    const {edgeId,to,mode}=choice;
    act('move',{edgeId,to,mode});
  }
  if (el.id==='take' && reward && !el.disabled)
    act('reward',{rewardId:reward,missionOfferId:contract??undefined,districtId:districtId??undefined});
  if (el.id==='zoom') setZoom(!$('.map').classList.contains('zoom'));
  if (el.id==='retire' && confirm('완주 기록을 남기고 이 도전을 마칠까요?')) act('retire');
  if (el.id==='abandon' && confirm('도전을 포기하면 이어갈 수 없어요. 포기할까요?')) act('abandon');
  if (el.id==='again') begin();
});
function setZoom(zoomed) {
  $('.map').classList.toggle('zoom',zoomed);
  $('#zoom').textContent=zoomed?'축소 −':'확대 ＋';
  $('#zoom').setAttribute('aria-pressed',zoomed);
  if (zoomed) ($(`[data-node="${selected}"]`) || $('.stop.here')).scrollIntoView({block:'nearest',inline:'center'});
}
function cancelSelection() {
  const focus = $(`[data-node="${selected}"]`);
  selected=choice=null;
  controls();
  focus?.focus();
}
document.addEventListener('keydown',e=>{
  if (document.body.classList.contains('scenic-run') || busy || run?.expired || run?.status!=='PLAYING' || $('dialog[open]') || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key==='Escape' && selected!=null) cancelSelection();
  if (['1','2','3'].includes(e.key) && selected!=null) document.querySelectorAll('[data-mode]')[+e.key-1].click();
  if (e.target.dataset.node && ['Enter',' '].includes(e.key)) {
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  }
});
const tutorialKey='route.infinity.tutorial';
const tutorial=$('#tutorial');
const pages=tutorial.querySelectorAll('section');
let pageIndex=0;
function tutorialEnabled() {
  try { return localStorage.getItem(tutorialKey)!=='false'; }
  catch { return $('#auto-tutorial').checked; }
}
function setTutorialEnabled(enabled) {
  $('#auto-tutorial').checked=enabled;
  try { localStorage.setItem(tutorialKey,String(enabled)); }
  catch { /* Keep the setting for this tab when storage is blocked. */ }
}
// A separate example of the last hop after walking from 서문 through 북광장.
const originalMoves = {
  walk: { time: 10, cost: 0, stamina: 10 },
  bus: { time: 8, cost: 1500, stamina: 3 },
  subway: { time: 5, cost: 1550, stamina: 1 }
};
// 중앙역 → 시계탑 → 공원을 도보로 이동한 후의 마지막 한 구간.
const openingMoves = {
  walk: { time: 9, cost: 0, stamina: 9 },
  subway: { time: 5, cost: 1550, stamina: 1 }
};
const practiceLabels = [...tutorial.querySelectorAll('[data-opening]')].map(el=>[el,el.textContent]);
let practiceStart, practiceMoves;
const practiceModes = $('#practice-modes');
const practiceNext = $('#tutorial-next');
let practiceMove, practiceReward;

function preparePractice() {
  const opening = !dailyMode && !designMode && !run?.challengeDay &&
    (run?.stage !== 1 || run.mission.artworkId === 'central-024');
  tutorial.classList.toggle('central-opening', opening);
  for (const [el,original] of practiceLabels) el.textContent = opening ? el.dataset.opening : original;
  practiceStart = opening ? { time: 14, money: 4200, stamina: 80 } : { time: 13, money: 4200, stamina: 79 };
  practiceMoves = opening ? openingMoves : originalMoves;
  practiceModes.innerHTML = Object.entries(practiceMoves).map(([mode, move]) =>
  `<button data-practice-mode="${mode}">
    <b>${gamePic(mode)} ${modeNames[mode]}</b><span>${move.time}분</span>
    <span>${won(move.cost)}</span><span>체력 −${move.stamina}</span>
  </button>`).join('');
}

function previewPracticeMove(mode) {
  practiceMove = practiceMoves[mode];
  $('.practice-route span').className = mode || '';
  for (const button of practiceModes.children) {
    button.setAttribute('aria-pressed', button.dataset.practiceMode === mode);
  }
  const { time, money, stamina } = practiceStart;
  const move = practiceMove || { time: 0, cost: 0, stamina: 0 };
  $('#practice-budget').innerHTML = `<span>${practiceMove ? '이동 후' : '현재'}</span>
    <b>${time - move.time}분</b><b>${won(money - move.cost)}</b><b>체력 ${stamina - move.stamina}</b>`;
  practiceNext.disabled = !practiceMove;
}

function previewPracticeReward(reward) {
  practiceReward = reward;
  const cash = reward === 'cash';
  const transfer = reward === 'transfer';
  $('#practice-cash').setAttribute('aria-pressed', cash);
  $('#practice-transfer').setAttribute('aria-pressed', transfer);
  const trial = run?.profile === 'trial-1';
  const payout = trial ? 1100 : 1600;
  const money = practiceStart.money - practiceMove.cost + payout;
  const remaining = practiceStart.stamina - practiceMove.stamina;
  const recovered = Math.min(100 - remaining, trial ? 10 : 30);
  const stamina = remaining + recovered;
  $('#practice-arrival').textContent = `완주 보상　+${won(payout)} · 체력 +${recovered}`;
  $('#practice-carry').innerHTML = `<span>다음 구간</span>
    <b class="${cash ? 'changed' : ''}">${won(money + (cash ? 800 : 0))}</b>
    <b>체력 ${stamina}</b><b class="${transfer ? 'changed' : ''}">환승 +${transfer ? 1 : 3}분</b>`;
  practiceNext.disabled = !reward;
}

function tutorialPage(index) {
  pageIndex = index;
  pages.forEach((page, i) => page.hidden = i !== index);
  $('#tutorial-progress').textContent = `${index + 1} / ${pages.length}`;
  $('#practice-actions').hidden = index === 0;
  if (index === 1) {
    practiceNext.textContent = '이동 확정';
    practiceNext.disabled = !practiceMove;
  }
  if (index === 2) {
    practiceNext.textContent = '연습 완료';
    previewPracticeReward(null);
  }
  if (tutorial.open) pages[index].querySelector('h2').focus({preventScroll:true});
  tutorial.scrollTop = 0;
}
function showTutorial() {
  preparePractice();
  previewPracticeMove(null);
  tutorialPage(0);
  $('#hide-tutorial').checked = !tutorialEnabled();
  tutorial.returnValue='skipped';
  tutorial.showModal();
  $('#practice-goal').focus({preventScroll:true});
  tutorial.scrollTop = 0;
}
$('#practice-goal').onclick = () => tutorialPage(1);
practiceModes.onclick = event => {
  const button = event.target.closest('button');
  if (button) previewPracticeMove(button.dataset.practiceMode);
};
$('#practice-cash').onclick = () => previewPracticeReward('cash');
$('#practice-transfer').onclick = () => previewPracticeReward('transfer');
$('#tutorial-prev').onclick = () => tutorialPage(pageIndex - 1);
practiceNext.onclick = () => {
  if (pageIndex === 1 && practiceMove) tutorialPage(2);
  else if (pageIndex === 2 && practiceReward) tutorial.close('completed');
};
$('#tutorial-skip').onclick=()=>tutorial.close();
tutorial.addEventListener('close',()=>{
  if (integrated) fetch('/api/profile/tutorial',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({eventId:uid(),mode:'infinity',outcome:tutorial.returnValue})}).catch(()=>{});
});
$('#hide-tutorial').onchange=e=>setTutorialEnabled(!e.target.checked);
$('#auto-tutorial').onchange=e=>setTutorialEnabled(e.target.checked);
$('#settings').onclick=()=>{
  $('#auto-tutorial').checked=tutorialEnabled();
  $('#settings-dialog').showModal();
};
$('#replay-tutorial').onclick=()=>{
  $('#settings-dialog').close();
  showTutorial();
};
$('#help').onclick=()=>$('#rules').showModal();
// ROUTE의 기존 설정에서 화면 옵션만 바꾼다. 연습 A 조건은 이 화면에만 적용한다.
const motion = $('#motion');
const darkMode = $('#dark-mode');
const travelSpeed = $('#travel-speed');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const quietTrial = new URLSearchParams(location.search).get('feedback') === 'A';
function readSettings() {
  try { return JSON.parse(localStorage.getItem('route.settings')) || {}; }
  catch { return {}; }
}
function applyDisplay() {
  document.body.classList.toggle('dark', darkMode.checked);
  const quietDisplay = motion.checked || reducedMotion.matches || quietTrial;
  document.body.classList.toggle('quiet', quietDisplay);
  travelSpeed.disabled = quietDisplay;
}
function loadDisplay() {
  const settings = readSettings();
  darkMode.checked = settings.dark ?? false;
  motion.checked = settings.reduce ?? reducedMotion.matches;
  const speed = String(settings.travelSpeed ?? 1);
  travelSpeed.value = Array.from(travelSpeed.options).some(option => option.value === speed) ? speed : '1';
  applyDisplay();
}
function saveDisplay() {
  applyDisplay();
  try {
    localStorage.setItem('route.settings', JSON.stringify({
      ...readSettings(), dark: darkMode.checked, reduce: motion.checked,
      travelSpeed: Number(travelSpeed.value)
    }));
  } catch { /* 저장소가 차단돼도 이 탭에는 적용한다. */ }
}
darkMode.onchange = motion.onchange = travelSpeed.onchange = saveDisplay;
reducedMotion.addEventListener('change', applyDisplay);
window.addEventListener('storage', e => {
  if (e.key === 'route.erased') location.replace('/');
  if (e.key === 'route.settings') loadDisplay();
  if (e.key === tutorialKey) $('#auto-tutorial').checked = tutorialEnabled();
});
window.addEventListener('pageshow', e => {
  if (e.persisted) { loadDisplay(); boot(); }
});
// 순위와 동점 처리는 서버가 계산한다. 날짜를 바꿀 때 늦게 도착한 응답은 무시한다.
const rankDialog = $('#ranking');
let rankingRequest = 0;
async function showRanking(daily, day = 'today') {
  const request = ++rankingRequest;
  const list = $('#rank-list');
  if (!rankDialog.open) rankDialog.showModal();
  $('#rank-normal').setAttribute('aria-pressed',String(!daily));
  $('#rank-daily').setAttribute('aria-pressed',String(daily));
  $('#rank-day').hidden = !daily;
  list.textContent = '순위를 확인하고 있어요…';
  try {
    const data = await api('/leaderboard' + (daily ? '?day=' + encodeURIComponent(day) : ''));
    if (request !== rankingRequest) return;
    if (daily) {
      $('#rank-date').max = day === 'today' ? data.day : dayInfo?.day || '';
      $('#rank-date').value = data.day;
    }
    const mine = data.me ? '내 순위 ' + Number(data.me.rank) + '위' : '내 기록 없음';
    list.innerHTML = `<div class="rank-total"><b>${mine}</b><span>총 ${Number(data.total)}명</span></div>`;
    if (!data.entries.length) {
      list.insertAdjacentHTML('beforeend','<p>아직 완주 기록이 없어요.</p>');
      return;
    }
    const table = document.createElement('table');
    table.innerHTML = '<thead><tr><th>순위</th><th>닉네임</th><th>완주</th><th>의뢰</th><th>시간</th></tr></thead>';
    const body = table.createTBody();
    const rows = data.entries.slice();
    if (data.me && !rows.some(r=>r.isMe)) rows.push(data.me);
    for (const r of rows) {
      const tr = body.insertRow();
      if (r.isMe) tr.className='mine';
      for (const text of [r.rank, r.nickname, r.completedStages+'구간', r.optionalCount+'건', r.totalUsedTime+'분']) {
        tr.insertCell().textContent = text;
      }
    }
    list.append(table);
  } catch {
    if (request === rankingRequest) list.textContent = '순위를 불러오지 못했어요. 날짜를 확인하고 잠시 후 다시 시도해 주세요.';
  }
}
main.addEventListener('click', e=>{
  if (!busy && e.target.closest('[data-ranking]')) showRanking(run ? !!run.challengeDay : dailyMode,run?.challengeDay || 'today');
});
$('#rank-normal').onclick=()=>showRanking(false);
$('#rank-daily').onclick=()=>showRanking(true);
$('#rank-date').onchange=e=>showRanking(true,e.target.value || 'today');

let midnightTimer;
function scheduleDayCheck() {
  clearTimeout(midnightTimer);
  const midnight = Date.parse(dayInfo.day + 'T00:00:00+09:00') + 86400000;
  midnightTimer = setTimeout(checkDay, Math.max(60000, midnight - Date.now() + 1000));
}
async function checkDay() {
  if (busy || document.hidden || !integrated || !(dailyMode || run?.challengeDay)) return;
  try {
    const latest = await api('/daily');
    if (latest.day !== dayInfo?.day) boot();
  } catch { /* 진행 중인 화면을 유지하고 다음 요청에서 다시 확인한다. */ }
}
document.addEventListener('visibilitychange',checkDay);
loadDisplay();
boot();
