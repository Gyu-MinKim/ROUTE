'use strict';
// ROUTE 경로 플래너 — 클라이언트. 모든 판정/계산은 서버(/api)가 한다.
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Only local identifiers are used for pictures. Server-provided labels remain text.
function routePic(key, alt='') {
  return `<img class="guide-icon" src="/assets/guide/${key}.svg" alt="${escapeHtml(alt)}">`;
}
const MODES = {subway:{name:'지하철'},bus:{name:'버스'},walk:{name:'도보'}};
const messageIcons = new Map([
  [0x1f3c6,'bonus-CLEAR'],[0x1f642,'check'],[0x1f635,'clock'],[0x1f62e,'heart'],[0x1f628,'clock'],
  [0x1f4f1,'NOTE'],[0x1f437,'wallet'],[0x2602,'perk-RAINCOAT'],[0x1f327,'rain'],[0x26d4,'rail-off'],
  [0x1f6a7,'jam'],[0x1f4d3,'NOTE'],[0x1f5a8,'printer'],[0x1f48a,'medicine'],[0x1f4da,'BOOK']
]);
function messageArt(text, fallback) {
  const line=String(text);
  const prefix=line.match(/^\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*\s*/u);
  const key=prefix ? messageIcons.get(line.codePointAt(0)) || fallback || 'NOTE' : fallback;
  return (key ? routePic(key)+' ' : '')+escapeHtml(line.slice(prefix?.[0].length || 0));
}
const errandArt = errand => messageIcons.get(errand?.icon?.codePointAt(0)) || 'parcel';
const eventArt = event => event.off ? 'rail-off' : event.mode==='walk' ? 'rain' : 'jam';
const personaArt = key => key==='injured' ? 'PATCH' : key==='fit' ? 'perk-RECOVERY' : key==='weak' ? 'bonus-REST' : 'heart';
const starsArt = count => [1,2,3].map(i=>routePic(i<=count?'star':'empty')).join('');
function pinImage(key,node,label,done=false) {
  return `<image data-stop-pin="${node.id}" href="/assets/guide/${key}.svg" x="${node.x-14}" y="${node.y-48}" width="28" height="28" pointer-events="none" role="img" aria-label="${escapeHtml(label)}" opacity="${done ? .55 : 1}"/>`;
}
const won = (n) => '₩' + Number(n).toLocaleString('ko-KR');
const MODE_ORDER = ['subway', 'bus', 'walk'];
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const syncUI = () => document.dispatchEvent(new Event('route:ui'));

/* ── 저장소: 실패해도(시크릿 모드/초기화) 게임은 정상 동작 ── */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const sess = {
  get(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};
let settings = Object.assign({
  dark: false,
  reduce: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  tut: true
}, store.get('route.settings', {}));
function applySettings(save = true) {
  document.body.classList.toggle('dark', settings.dark);
  document.body.classList.toggle('reduce', settings.reduce);
  if (save) store.set('route.settings', settings);
}
function syncSettings() {
  Object.assign(settings, store.get('route.settings', {}));
  applySettings(false);
  if ($('#m-dark')) $('#m-dark').checked = settings.dark;
  if ($('#m-reduce')) $('#m-reduce').checked = settings.reduce;
  if ($('#m-infinity-tut')) $('#m-infinity-tut').checked = store.get('route.infinity.tutorial', true);
}
window.addEventListener('storage', syncSettings);
window.addEventListener('pageshow', syncSettings);

async function api(path, body, controller = new AbortController()) {
  const timeout = setTimeout(() => controller.abort(), path === '/api/simulate/start' ? 35000 : path === '/api/feedback' ? 25000 : 15000);
  try {
    const res = await fetch(path, { ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(data.error || 'error'); e.code = data.error; e.status = res.status; e.upstreamStatus = data.upstreamStatus; throw e; }
    layoutGeo(data); layoutGeo(data && data.state);
    return data;
  } finally { clearTimeout(timeout); }
}

/* ── 실제 위치 기준 지도 배치 (화면 표시만 바꾸며 판정에는 쓰이지 않음) ── */
// 위도·경도를 가로·세로 같은 축척으로 그리되, 배율은 역 수와 분포에 맞춘다.
// 가장 가까운 역까지 거리의 중앙값이 화면에서 MAP_GAP 정도가 되도록 키우고, 지도 크기는 그만큼 늘어난다.
const MAP_GAP = 130, MAP_PAD = 200, MIN_MARKER_GAP = 56;
function layoutGeo(state) {
  if (!state || !Array.isArray(state.nodes) || !state.nodes.length) return;
  if (!(state.realMapEnabled || state.usesSegmentTimes || state.subwayPreview)) return;
  if (!state.nodes.every((n) => Number.isFinite(n.lat) && Number.isFinite(n.lng))) return;
  const lats = state.nodes.map((n) => n.lat), lngs = state.nodes.map((n) => n.lng);
  const lat1 = Math.max(...lats), lng0 = Math.min(...lngs);
  const c = Math.cos(((Math.min(...lats) + lat1) / 2) * Math.PI / 180);
  const pts = state.nodes.map((n) => ({ x: (n.lng - lng0) * c, y: lat1 - n.lat }));
  const near = nearestGaps(pts).sort((x, y) => x - y);
  const median = near.length ? near[Math.floor(near.length / 2)] : 0.01;
  // 1km 당 40~600 단위 사이로 제한 (역이 1~2개이거나 한 점에 몰린 경우 대비)
  const k = Math.min(600 * 111, Math.max(40 * 111, MAP_GAP / Math.max(median, 1e-4)));
  pts.forEach((p) => { p.x *= k; p.y *= k; });
  nudgeClose(pts, MIN_MARKER_GAP);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(1000, Math.max(...xs) - x0 + 2 * MAP_PAD), h = Math.max(600, Math.max(...ys) - y0 + 2 * MAP_PAD);
  const ox = (w - (Math.max(...xs) - x0)) / 2 - x0, oy = (h - (Math.max(...ys) - y0)) / 2 - y0;
  state.nodes.forEach((n, i) => { n.x = Math.round(pts[i].x + ox); n.y = Math.round(pts[i].y + oy); });
  state.geo = { c, k, ox, oy, lng0, lat1 };
  // 축소해서 볼 수 있는 바깥 여백까지 포함한 지도 범위 (가로:세로 = 5:3 이상)
  const ww = Math.max(w + 800, (h + 600) / 0.6), wh = Math.max(h + 600, ww * 0.6);
  state.world = { x: w / 2 - ww / 2, y: h / 2 - wh / 2, w: ww, h: wh };
}
function nearestGaps(pts) {
  return pts.map((a, i) => Math.min(...pts.map((b, j) => (i === j ? Infinity : Math.hypot(a.x - b.x, a.y - b.y)))));
}
// 마커끼리 맞닿을 만큼 붙은 역만 살짝 떨어뜨린다
function nudgeClose(pts, minGap) {
  for (let round = 0; round < 30; round++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        let dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y, d = Math.hypot(dx, dy);
        if (d >= minGap) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const push = (minGap - d) / 2;
        pts[i].x -= (dx / d) * push; pts[i].y -= (dy / d) * push;
        pts[j].x += (dx / d) * push; pts[j].y += (dy / d) * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
}
const geoPoint = (g, lat, lng) => [Math.round((g.ox + (lng - g.lng0) * g.c * g.k) * 10) / 10, Math.round((g.oy + (g.lat1 - lat) * g.k) * 10) / 10];
function smoothPath(pts, closed) {
  if (pts.length < 3) return 'M' + pts.map((p) => p.join(' ')).join(' L');
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2].map((v) => Math.round(v * 10) / 10);
  const list = closed ? [...pts, pts[0], pts[1]] : pts;
  let d = closed ? `M${mid(pts[0], pts[1]).join(' ')}` : `M${pts[0].join(' ')}`;
  for (let i = closed ? 1 : 1; i < list.length - 1; i++) d += ` Q${list[i].join(' ')} ${mid(list[i], list[i + 1]).join(' ')}`;
  return closed ? d + ' Z' : d + ` L${pts[pts.length - 1].join(' ')}`;
}
// 배경: 실제 지도 모드는 강·산을 실제 자리에, 기본 모드는 격자만 그린다.
// taken: 역 마커·이름이 차지한 영역. 강·산 이름은 이 영역과 겹치지 않는 자리에만 쓴다.
function backgroundSvg(taken = []) {
  const W = world();
  let h = `<rect x="${W.x}" y="${W.y}" width="${W.w}" height="${W.h}" fill="var(--map)" pointer-events="none"/>`;
  if (S.geo && typeof GEO_FEATURES !== 'undefined') {
    const g = S.geo, P = ([lat, lng]) => geoPoint(g, lat, lng);
    h += GEO_FEATURES.parks.map((f) => `<path class="geo-park" d="${smoothPath(f.points.map(P), true)}"/>`).join('');
    h += GEO_FEATURES.rivers.map((f) => `<path class="geo-water" stroke-width="${f.width * 1.4}" d="${smoothPath(f.points.map(P), false)}"/>`).join('');
    const free = (box) => !taken.some((t) => boxHit(box, t));
    const put = (cls, spots, name) => {
      const width = name.length * 12 + 6;
      for (const [x, y] of spots) {
        const box = cls === 'park' ? [x - width / 2, y - 12, x + width / 2, y + 4] : [x, y - 12, x + width, y + 4];
        if (free(box)) { taken.push(box); return `<text class="geo-label ${cls}" x="${x}" y="${y}">${escapeHtml(name)}</text>`; }
      }
      return '';
    };
    h += GEO_FEATURES.parks.map((f) => { const [x, y] = P(f.label); return put('park', [[x, y], [x, y - 22], [x, y + 22]], f.name); }).join('');
    h += GEO_FEATURES.rivers.filter((f) => f.label).map((f) => {
      const n = f.points.length, spots = [0.5, 0.35, 0.65, 0.2, 0.8].map((t) => P(f.points[Math.min(n - 1, Math.round(t * (n - 1)))])).map(([x, y]) => [x + 10, y]);
      return put('water', spots, f.name);
    }).join('');
  } else {
    let grid = '';
    for (let x = Math.floor(W.x / 100) * 100; x <= W.x + W.w; x += 100) grid += `M${x} ${W.y}V${W.y + W.h}`;
    for (let y = Math.floor(W.y / 100) * 100; y <= W.y + W.h; y += 100) grid += `M${W.x} ${y}H${W.x + W.w}`;
    h += `<path class="map-grid" d="${grid}"/>`;
  }
  return h;
}
const boxHit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
// 노선 색 (서울교통공사·코레일 노선도 대표색). 기본 모드처럼 호선 정보가 없으면 중립색.
const LINE_COLOR = { 1: '#0052A4', 2: '#00A84D', 3: '#EF7C1C', 4: '#00A5DE', 5: '#996CAC', 6: '#CD7C2F', 7: '#747F00', 8: '#E6186C', 9: '#BDB092', K: '#77C4A3', B: '#F5A200', S: '#D4003B' };
const edgeMode = (e) => MODE_ORDER.find((m) => e.opts && e.opts[m] != null) || null;
const edgeColor = (e, m = edgeMode(e)) => (m === 'subway' ? LINE_COLOR[e.lineId] || '#4b6a66' : m === 'bus' ? '#E8590C' : m === 'walk' ? '#6b7280' : 'var(--edge)');

// 역 이름 자리 고르기: 아래 · 위 · 오른쪽 · 왼쪽 · 대각선 중 다른 마커·이름·아이콘과 가장 덜 겹치는 곳.
// 중요한 역(현재·선택·이동 가능·목적지·출발)부터 자리를 잡는다.
function placeLabels(reach, look) {
  const marks = S.nodes.map((n) => { const r = look(n).r + 4; return [n.x - r, n.y - r, n.x + r, n.y + r]; });
  [S.start, S.dest, S.errand && S.errand.node].filter((id) => id != null).forEach((id) => { const n = S.nodes[id]; marks.push([n.x - 15, n.y - 48, n.x + 15, n.y - 16]); });
  const order = [...S.nodes].sort((a, b) => rank(a) - rank(b));
  function rank(n) { return n.id === S.cur ? 0 : n.id === sel ? 1 : reach.has(n.id) ? 2 : n.id === S.dest ? 3 : n.id === S.start ? 4 : 5; }
  const segs = S.edges.map((e) => [S.nodes[e.a], S.nodes[e.b]]);
  const placed = [], at = {};
  order.forEach((n) => {
    const { quiet, r } = look(n), fs = quiet ? 12 : 14, w = n.name.length * fs + 6;
    const spots = [[0, r + fs + 6, 'middle'], [0, -r - 8, 'middle'], [r + 8, 5, 'start'], [-r - 8, 5, 'end'], [r + 4, r + fs + 2, 'start'], [-r - 4, r + fs + 2, 'end'], [r + 4, -r - 4, 'start'], [-r - 4, -r - 4, 'end']];
    let best = null;
    spots.forEach(([dx, dy, anchor], i) => {
      const x = n.x + dx, y = n.y + dy, left = anchor === 'middle' ? x - w / 2 : anchor === 'start' ? x : x - w;
      const box = [left, y - fs, left + w, y + 4];
      let score = i * 0.5;
      marks.forEach((m, j) => { if (j !== n.id && boxHit(box, m)) score += 100; });
      placed.forEach((p) => { if (boxHit(box, p)) score += 100; });
      segs.forEach(([a, b]) => { if (a !== n && b !== n && segHitsBox(a, b, box)) score += 3; });
      if (!best || score < best.score) best = { x, y, anchor, box, score };
    });
    placed.push(best.box);
    const mk = marks[n.id];
    at[n.id] = { x: best.x, y: best.y, anchor: best.anchor, hit: [Math.min(best.box[0], mk[0]) - 4, Math.min(best.box[1], mk[1]) - 4, Math.max(best.box[2], mk[2]) + 4, Math.max(best.box[3], mk[3]) + 4] };
  });
  return { at, taken: [...placed, ...marks] };
}
function segHitsBox(a, b, box) {
  const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12));
  for (let i = 0; i <= steps; i++) {
    const x = a.x + ((b.x - a.x) * i) / steps, y = a.y + ((b.y - a.y) * i) / steps;
    if (x > box[0] && x < box[2] && y > box[1] && y < box[3]) return true;
  }
  return false;
}

// 노선도 창: 지도 크기가 판마다 달라서 역이 있는 범위로 맞춘다
function subwayViewBox() {
  if (!S.geo) return '0 0 1000 600';
  const xs = S.nodes.map((n) => n.x), ys = S.nodes.map((n) => n.y);
  const x0 = Math.min(...xs) - 80, y0 = Math.min(...ys) - 60, w = Math.max(...xs) - x0 + 80, h = Math.max(...ys) - y0 + 80;
  return `${x0} ${y0} ${Math.max(w, h / 0.6)} ${Math.max(h, w * 0.6)}`;
}

/* ── 상태 ── */
let S = null;            // 서버가 준 라운드 상태
let result = null;       // 라운드 결과
let ctx = { kind: 'endless', round: 1, scenarioId: null };
let scenarios = [], levels = [], personas = {};
const WX = {clear:'sun',rain:'rain'};
const progress = () => store.get('route.progress', {});
const unlocked = (id, pr) => id === 1 || pr[id - 1] > 0;
const nextLevel = (pr = progress()) => levels.find(l => unlocked(l.id, pr) && !(pr[l.id] > 0));
let sel = null, selMode = null;
let overlay = null;      // { opt:[steps], my:[steps] }
let busy = false;
let markerPos = { x: 0, y: 0 };
let vb = { x: 0, y: 0, w: 1000, h: 600 }, anim = 0;
let replayTok = 0, paused = false, replaying = false;
let roundToken = 0;
let sessionCtx = null;
let weekBriefing = null;
let weekResultPending = false;

/* ── 모달 ── */
let modalDismiss = null;
function modal(title, html, actions = [], options = {}) {
  $('#modal-title').innerHTML = messageArt(title, title==='CLEAR'?'bonus-CLEAR':title==='FAILED'?'bonus-FAILED':null);
  $('#modal-body').innerHTML = html;
  const box = $('#modal-actions');
  box.innerHTML = ''; box.style.flexDirection = '';
  modalDismiss = options.onDismiss || null;
  $('#modal-close').classList.toggle('hidden', options.dismissible === false);
  actions.forEach((a) => {
    const b = document.createElement('button');
    b.className = 'btn' + (a.primary ? ' primary' : '') + (a.danger ? ' danger' : '');
    b.innerHTML = messageArt(a.label);
    b.onclick = () => { closeModal(false); a.fn && a.fn(); };
    box.appendChild(b);
  });
  $('#modal').classList.remove('hidden');
  document.dispatchEvent(new Event('route:modal'));
}
function closeModal(dismiss = true) {
  const fn = modalDismiss;
  modalDismiss = null;
  $('#modal').classList.add('hidden');
  document.dispatchEvent(new Event('route:modal-closed'));
  if (dismiss && fn) fn();
}
function notify(message) {
  const el = $('#ui-notice');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => el.classList.add('hidden'), 5500);
}
function confirmNewGame(action, continuingWeekId = null) {
  const activeRound = S?.status === 'active' || records.roundId;
  const pendingWeek = weekBriefing && weekBriefing.weekId !== continuingWeekId;
  if (!activeRound && !pendingWeek && !weekResultPending) return action();
  modal('진행 중인 여정을 바꿀까요?', '<p>새 게임을 시작하면 현재 판으로 돌아올 수 없어요. 완료한 레벨과 별점은 유지돼요.</p>', [
    { label: '취소' }, { label: '새 게임 시작', primary: true, fn: action },
  ]);
}
function goHome() {
  if (busy) return;
  replayTok++; replaying = false; paused = false; anim++;
  if (S) { markerPos = { x: S.nodes[S.cur].x, y: S.nodes[S.cur].y }; render(); setReplayBtn(); }
  closeModal(false);
  $('#tutorial').classList.add('hidden');
  $('#subway').classList.add('hidden');
  show('start'); refreshStats();
}

/* ── 화면 전환 / 시작 화면 ── */
function show(id) { $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id)); syncUI(); }

async function refreshStats() {
  const mine = store.get('route.plays', 0), thisSession = sess.get('plays', 0);
  let line = `이 기기 플레이 ${mine}회 · 이번 접속 ${thisSession}회`;
  $('#stats').textContent = line;
  try { const h = await api('/api/history'); line += ` · 전체 ${h.plays}회 (클리어 ${h.clears})`; } catch { /* 서버 기록 없어도 OK */ }
  $('#stats').textContent = line;
  if ($('#route-stats')) $('#route-stats').textContent = line;
}

// 설정 팝업 (시작 화면의 설정 버튼 / 게임 내 설정 버튼 공용)
function openSettings() {
  const row = (id, label, on) => `<label class="row"><span>${label}</span><input type="checkbox" id="${id}" ${on ? 'checked' : ''}></label>`;
  const infinityTutorial = $('a[href="/infinity.html"]')
    ? row('m-infinity-tut', 'INFINITY 새 도전 시 튜토리얼 표시', store.get('route.infinity.tutorial', true))
    : '';
  const remoteReset = records.profile ? '<div class="reset-section"><b>서버에 저장한 개인 기록</b><p>기기 초기화 후에도 서버에 저장된 별점은 다음 접속 때 복원돼요.</p><button class="btn small danger" id="erase-profile">서버와 기기 기록 모두 삭제</button></div>' : '';
  modal('설정',
    row('m-dark', '다크 모드', settings.dark) + row('m-reduce', '애니메이션 줄이기', settings.reduce) + row('m-tut', 'ROUTE 튜토리얼 자동 표시', settings.tut) +
    infinityTutorial +
    '<div class="reset-section"><b>이 브라우저의 ROUTE 기록</b><p>레벨 해금과 별점, 플레이 횟수만 삭제해요.</p><button class="btn small danger" id="m-reset">기록 초기화</button></div><div class="stats" id="m-note"></div>' + remoteReset,
    [{ label: '닫기', primary: true }]);
  $('#m-dark').onchange = (e) => { settings.dark = e.target.checked; applySettings(); };
  $('#m-reduce').onchange = (e) => { settings.reduce = e.target.checked; applySettings(); };
  $('#m-tut').onchange = (e) => { settings.tut = e.target.checked; if (settings.tut) store.del('route.tutDone'); applySettings(); };
  $('#m-infinity-tut')?.addEventListener('change', (e) => store.set('route.infinity.tutorial', e.target.checked));
  if ($('#erase-profile')) $('#erase-profile').onclick = records.confirmErase;
  $('#m-reset').onclick = () => modal('진행 기록을 지울까요?', '<p>이 기기에 저장된 레벨 해금과 별점, 플레이 횟수를 삭제해요. 삭제한 기록은 복구할 수 없어요.</p><p>화면 설정과 서버의 전체 플레이 기록은 유지돼요.</p>', [
    { label: '취소', fn: openSettings },
    { label: '기록 삭제', danger: true, fn: () => {
      ['route.plays', 'route.progress'].forEach(store.del);
      refreshStats(); syncUI(); openSettings();
      $('#m-note').textContent = '이 기기의 진행 기록을 삭제했어요.';
    } },
  ], { onDismiss: openSettings });
}

/* ── 지도 뷰 (viewBox 줌 애니메이션) ── */
const map = $('#map');
const BASE_WORLD = { x: -500, y: -300, w: 2000, h: 1200 };   // 지도 바깥 여백 (축소 시 보이는 영역)
const world = () => (S && S.world) || BASE_WORLD;
function setVB() {
  map.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  const px = Math.min(map.clientWidth / vb.w, map.clientHeight / vb.h);   // 화면px / 지도단위
  const bar = $('#scale-bar'); if (bar) bar.style.width = Math.max(20, Math.min(160, 200 * px)) + 'px';
  fitMobileStops();
  if (typeof placeModes === 'function') placeModes();
}
// 처음 화면·전체 보기: 실제 지도 모드는 역이 있는 범위에 맞춰 확대하고, 기본 모드는 전체 지도를 보여 준다.
// 주어진 역들이 화면에 다 들어오는 위치·배율
function fitView(nodes, m = 95) {
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const ratio = map.clientWidth && map.clientHeight ? Math.max(0.6, map.clientHeight / map.clientWidth) : 0.6;
  const s = Math.min(maxScale(), Math.max(0.25, Math.max(x1 - x0 + 2 * m, (y1 - y0 + 2 * m) / ratio) / 1000));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s };
}
const maxScale = () => Math.max(1, world().w / 1000);
// 전체 보기: 실제 지도 모드는 모든 역, 기본 모드는 기본 지도 전체
const homeView = () => (S && S.geo ? fitView(S.nodes) : { cx: 500, cy: 300, s: 1 });
const zoomHome = (ms) => { const h = homeView(); return zoomTo(h.cx, h.cy, h.s, ms); };
// 시작 화면: 출발역과 지금 갈 수 있는 역 중심
function startView() {
  if (!S || !S.geo) return homeView();
  const focus = [S.nodes[S.cur], ...availableDestinations().map((id) => S.nodes[id])];
  const v = fitView(focus, 150);
  return { ...v, s: Math.max(v.s, 0.6) };
}
// 이동한 역이 화면 가장자리에 걸리면 따라간다
function keepInView(n) {
  const mx = vb.w * 0.15, my = vb.h * 0.15;
  if (n.x < vb.x + mx || n.x > vb.x + vb.w - mx || n.y < vb.y + my || n.y > vb.y + vb.h - my) zoomTo(n.x, n.y, vb.w / 1000, 400);
}
function clampVB() {
  const W = world();
  vb.w = Math.min(W.w, Math.max(250, vb.w)); vb.h = vb.w * 0.6;
  vb.x = Math.min(W.x + W.w - vb.w, Math.max(W.x, vb.x));
  vb.y = Math.min(W.y + W.h - vb.h, Math.max(W.y, vb.y));
}
// 마우스 휠: 커서 위치 기준 확대/축소 / 드래그: 이동 / 더블클릭: 전체 보기
function svgPoint(ev) { const p = map.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; return p.matrixTransform(map.getScreenCTM().inverse()); }
const wrap = $('.map-wrap');
wrap.addEventListener('wheel', (ev) => {
  ev.preventDefault(); anim++;
  const f = ev.deltaY > 0 ? 1.15 : 1 / 1.15, p = svgPoint(ev);
  vb.x = p.x - (p.x - vb.x) * f; vb.y = p.y - (p.y - vb.y) * f; vb.w *= f; vb.h *= f;
  clampVB(); setVB();
}, { passive: false });
let drag = null, dragged = false, pinch = null;
const ptrs = new Map();   // 터치/마우스 포인터 (두 손가락 핀치 줌 지원)
const dist2 = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
wrap.addEventListener('pointerdown', (ev) => {
  if (ev.target.closest('button') || replaying || busy) return;
  anim++; ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d0: dist2(), vb0: { ...vb }, p: svgPoint({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }) };
    drag = null; dragged = true;
  } else if (ptrs.size === 1) { drag = { x: ev.clientX, y: ev.clientY, vx: vb.x, vy: vb.y }; dragged = false; }
});
window.addEventListener('pointermove', (ev) => {
  if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (pinch && ptrs.size >= 2) {
    const f = Math.min(4, Math.max(0.25, pinch.d0 / Math.max(1, dist2())));
    vb.w = pinch.vb0.w * f; vb.h = pinch.vb0.h * f;
    vb.x = pinch.p.x - (pinch.p.x - pinch.vb0.x) * f; vb.y = pinch.p.y - (pinch.p.y - pinch.vb0.y) * f;
    clampVB(); setVB(); return;
  }
  if (!drag) return;
  const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
  if (!dragged && Math.hypot(dx, dy) < 6) return;
  dragged = true; wrap.classList.add('dragging');
  const u = 1 / Math.min(map.clientWidth / vb.w, map.clientHeight / vb.h);
  vb.x = drag.vx - dx * u; vb.y = drag.vy - dy * u;
  clampVB(); setVB();
});
const endPtr = (ev) => {
  ptrs.delete(ev.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 0) { drag = null; wrap.classList.remove('dragging'); setTimeout(() => { dragged = false; }, 50); }
};
window.addEventListener('pointerup', endPtr);
window.addEventListener('pointercancel', endPtr);

/* ── 정보 패널 접기/펴기 (지도 제외) ── */
const mobile = () => window.matchMedia('(max-width:800px)').matches;
function setCollapsed(id, on) { const el = document.getElementById(id); if (el) { el.classList.toggle('collapsed', on); el.querySelector('.panel-title')?.setAttribute('aria-expanded', String(!on)); } }
$$('aside .panel-title').forEach((t) => { t.onclick = () => setCollapsed(t.parentElement.id, !t.parentElement.classList.contains('collapsed')); });
function initPanels() { setCollapsed('panel-mission', false); setCollapsed('panel-log', false); }
wrap.addEventListener('dblclick', (ev) => { if (ev.target.closest('button, [data-id]')) return; zoomHome(400); });   // 역·카드 더블클릭은 전체 보기로 취급하지 않는다
$('#z-reset').onclick = () => zoomHome(400);
window.addEventListener('resize', () => { if (S) setVB(); });
function zoomTo(cx, cy, scale, ms = 700) {
  const t = { x: cx - 500 * scale, y: cy - 300 * scale, w: 1000 * scale, h: 600 * scale };
  const id = ++anim;
  if (settings.reduce || ms <= 0) { vb = t; setVB(); return Promise.resolve(); }
  const f = { ...vb };
  return new Promise((res) => {
    const t0 = performance.now();
    (function step(now) {
      if (id !== anim) return res();
      const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      for (const p in t) vb[p] = f[p] + (t[p] - f[p]) * e;
      setVB();
      if (k < 1) requestAnimationFrame(step); else res();
    })(t0);
  });
}
function zoomBy(m) {
  const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2;
  const s = Math.min(maxScale(), Math.max(0.25, (vb.w / 1000) * m));
  zoomTo(cx, cy, s, 200);
}
$('#z-in').onclick = () => zoomBy(0.75);
$('#z-out').onclick = () => zoomBy(1.33);


function availableDestinations() {
  if (S?.status !== 'active') return [];
  return [...new Set(Object.entries(S.quotes)
    .filter(([, quote]) => !moveUnavailable(quote))
    .map(([key]) => Number(key.split(':')[0])))];
}
const ln = (a, b, cls) => { const A = S.nodes[a], B = S.nodes[b]; return `<line class="edge ${cls}" x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}"/>`; };

// Project labels and hit targets in screen pixels. The route graph, world positions,
// pan/zoom viewBox and Kakao layer remain unchanged.
function fitMobileStops() {
  if (!S || !map.getScreenCTM) return;
  if (!mobile()) {
    if (map.classList.contains('mobile-stops')) {
      map.classList.remove('mobile-stops');
      map.style.removeProperty('--route-unit');
      for (const e of map.querySelectorAll('[data-fit]')) {
        e.removeAttribute('transform');
        e.removeAttribute('data-fit');
        e.style.removeProperty('visibility');
      }
    }
    return;
  }
  const frame=map.getBoundingClientRect(), matrix=map.getScreenCTM();
  if (!matrix || !frame.width || !frame.height || matrix.a<=0) return;
  map.classList.add('mobile-stops');
  const z=matrix.a, ox=matrix.e-frame.left, oy=matrix.f-frame.top;
  const nodes=[...map.querySelectorAll('.station-target')].map(g=>{
    const n=S.nodes[+g.dataset.id], circle=g.querySelector('.node'), text=g.querySelector('.label');
    const priority=n.id===S.cur||n.id===sel?0:g.hasAttribute('role')?1:
      [S.start,S.dest,S.errand?.node,result?.hintDetail?.from].includes(n.id)?2:3;
    const r=priority===3?4.5:n.id===S.cur?8:7;
    return {n,g,circle,text,priority,r,x:ox+n.x*z,y:oy+n.y*z,ink:text.getBBox(),hit:g.querySelector('.station-hit')};
  }).sort((a,b)=>a.priority-b.priority);
  const controls=[...wrap.querySelectorAll('.map-switch,.location-btns,.round-options,.event-banner,.map-attrib')]
    .map(e=>e.getBoundingClientRect()).filter(b=>b.width&&b.height)
    .map(b=>[b.left-frame.left-2,b.top-frame.top-2,b.right-frame.left+2,b.bottom-frame.top+2]);
  // Keep the zoom controls in the top margin. On short screens, leave
  // gaps for station taps and pins before laying out their names.
  const tools=wrap.querySelector('.zoom-btns');
  if (tools.offsetWidth) {
    const occupied=controls.concat(nodes.map(({x,y,r,g})=>{
      const pad=g.hasAttribute('role')?24:r+4;
      return [x-pad,y-pad,x+pad,y+pad];
    }));
    const inset=tools.offsetLeft, top=tools.offsetTop, bottom=top+tools.offsetHeight;
    const buttons=[...tools.children].map(el=>({el,x:inset+el.offsetLeft,w:el.offsetWidth}));
    let shift=0;
    for (const {el,x,w} of buttons.reverse()) {
      const area=dx=>[x-dx-2,top-2,x-dx+w+2,bottom+2];
      const options=[shift,...occupied.map(b=>x+w+3-b[0]).filter(dx=>dx>shift && dx<=inset-4)];
      shift=options.sort((a,b)=>a-b).find(dx=>occupied.every(b=>!boxHit(b,area(dx)))) ?? shift;
      el.style.setProperty('--zoom-offset',(-shift)+'px');
      controls.push(area(shift));
    }
  }
  const square=(x,y,r)=>[x-r,y-r,x+r,y+r];
  const bounds=[...controls,...nodes.map(o=>square(o.x,o.y,o.r+2))];
  const lines=S.edges.map(e=>[e.a,e.b].map(id=>({x:ox+S.nodes[id].x*z,y:oy+S.nodes[id].y*z})));
  const fits=b=>b[0]>=2&&b[1]>=2&&b[2]<=frame.width-2&&b[3]<=frame.height-2&&!bounds.some(t=>boxHit(t,b));
  function position(el,x,y,cx,cy,sx,sy=sx) {
    el.dataset.fit='';
    el.setAttribute('transform',`translate(${(x-ox)/z} ${(y-oy)/z}) scale(${sx/z} ${sy/z}) translate(${-cx} ${-cy})`);
  }
  const zoomText=Math.max(1,Math.min(1.26,z));
  const baseLabels=[...map.querySelectorAll('.geo-label')].map(el=>[el,el.getBBox()]);
  map.style.setProperty('--route-unit',(1/z)+'px');
  for (const el of map.querySelectorAll('[data-stop-pin]')) {
    const o=nodes.find(row=>row.n.id===Number(el.dataset.stopPin));
    const spot=[[0,-1],[1,-1],[-1,-1],[1,0],[-1,0]].map(([dx,dy])=>[o.x+dx*19,o.y+dy*20])
      .find(([x,y])=>fits(square(x,y,8)));
    el.dataset.fit='';
    el.style.visibility=spot?'visible':'hidden';
    if(!spot)continue;
    bounds.push(square(...spot,8));
    position(el,...spot,o.n.x,o.n.y-34,16/28);
  }
  for (const {g,n,x,y,text,ink,r,circle,priority,hit} of nodes) {
    position(circle,x,y,n.x,n.y,r/Number(circle.getAttribute('r')));
    for(const ring of g.querySelectorAll('.xfer-ring,.hint-ring'))
      position(ring,x,y,n.x,n.y,(r+4)/Number(ring.getAttribute('r')));
    const area=hit.getBBox();
    position(hit,x,y,area.x+area.width/2,area.y+area.height/2,44/area.width,44/area.height);
    const w=ink.width*zoomText/2+2,h=ink.height*zoomText/2+1;
    const dy=r+h+3, dx=r+w+4;
    const offsets=[[0,dy],[0,-dy],[dx,0],[-dx,0],[w+2,dy],[-w-2,dy],[w+2,-dy],[-w-2,-dy]];
    if(priority<3)offsets.push([0,dy+12],[0,-dy-12],[dx+10,0],[-dx-10,0],[w+4,dy+10],[-w-4,dy+10],[w+4,-dy-10],[-w-4,-dy-10]);
    let best=null;
    if(x>=0 && x<=frame.width && y>=0 && y<=frame.height) {
      for(const [i,[a,b]] of offsets.entries()){
        const tx=Math.max(w+3,Math.min(frame.width-w-3,x+a)),ty=y+b;
        const box=[tx-w,ty-h,tx+w,ty+h];
        if(!fits(box))continue;
        const score=i+lines.filter(([p,q])=>segHitsBox(p,q,box)).length*3;
        if(!best||score<best.score)best={box,score,tx,ty};
        if(!score)break;
      }
    }
    text.dataset.fit='';
    text.style.visibility=best?'visible':'hidden';
    if (!best)continue;
    bounds.push(best.box);
    position(text,best.tx,best.ty,ink.x+ink.width/2,ink.y+ink.height/2,zoomText);
  }
  for(const [el,b] of baseLabels){
    const x=ox+z*b.x,y=oy+z*b.y;
    el.dataset.fit='';
    el.style.visibility=fits([x,y,x+b.width*z,y+b.height*z])?'visible':'hidden';
  }
}

function render() {
  if (!S) return;
  const reach = new Set(availableDestinations());
  const hintId = result?.hintDetail?.from;
  const look = (n) => {
    const reachable = reach.has(n.id);
    const quiet = !reachable && n.id !== hintId && n.id !== S.cur && n.id !== S.dest && n.id !== S.start;
    return { reachable, quiet, r: n.id === S.cur ? 12 : quiet ? 7 : 10 };
  };
  const labels = placeLabels(reach, look);
  let h = '';
  h += backgroundSvg(labels.taken);
  // 간선: 지금 갈 수 있는 구간과 지나온 구간만 진하게, 나머지는 옅게. 대표 수단 하나의 모양으로 그린다.
  const done = new Set(S.path.map((st) => [Math.min(st.from, st.to), Math.max(st.from, st.to)].join(':')));
  const parts = { idle: '', act: '' };
  S.edges.forEach((e) => {
    const m = edgeMode(e), A = S.nodes[e.a], B = S.nodes[e.b];
    const other = e.a === S.cur ? e.b : e.b === S.cur ? e.a : null;
    const hot = sel != null && other === sel;
    const used = !overlay && done.has([Math.min(e.a, e.b), Math.max(e.a, e.b)].join(':'));
    const state = hot ? 'hot' : other != null && reach.has(other) ? 'act' : used ? 'used' : 'idle';
    const line = (cls) => `<line class="edge ${cls}" style="stroke:${edgeColor(e, m)}" x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}"/>`;
    if (state === 'idle') { parts.idle += line(`m-${m || 'none'} idle`); return; }
    if (used) parts.act += `<line class="edge casing" x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}"/>`;
    parts.act += line(`m-${m || 'none'} ${state}`);
  });
  h += parts.idle + parts.act;
  if (overlay) {
    overlay.opt.forEach((st) => { h += ln(st.from, st.to, 'opt'); });
    overlay.my.forEach((st) => { h += ln(st.from, st.to, 'my'); });
  }
  h += S.nodes.map((n) => {
    const cls = ['node'];
    if (reach.has(n.id)) cls.push('reach');
    if (n.id === sel) cls.push('sel');
    if (n.id === S.cur) cls.push('cur');
    if (n.id === S.dest) cls.push('dest');
    const { reachable, quiet, r } = look(n);
    if (quiet) cls.push('quiet');
    const L = labels.at[n.id], hit = L.hit;
    return `<g class="station-target${n.id === hintId ? ' hint-stop' : ''}" data-id="${n.id}" ${reachable ? `role="button" tabindex="0" aria-label="${escapeHtml(n.name)} 선택" aria-pressed="${n.id === sel}"` : ''}>
      ${n.id === hintId ? `<circle class="hint-ring" cx="${n.x}" cy="${n.y}" r="20"/>` : ''}
      <rect class="station-hit" x="${hit[0]}" y="${hit[1]}" width="${hit[2] - hit[0]}" height="${hit[3] - hit[1]}" rx="10"/>
      ${n.isTransfer && !quiet ? `<circle class="xfer-ring" cx="${n.x}" cy="${n.y}" r="${r + 5}"/>` : ''}
      <circle class="${cls.join(' ')}" cx="${n.x}" cy="${n.y}" r="${r}"/>
      <text class="label${quiet ? ' quiet' : ''}" x="${L.x}" y="${L.y}" text-anchor="${L.anchor}">${escapeHtml(n.name)}</text></g>`;
  }).join('');
  const st = S.nodes[S.start], ds = S.nodes[S.dest];
  h += pinImage('home',st,'출발') + pinImage('flag',ds,'목적지');
  if (S.errand) h += pinImage(S.errand.done?'check':errandArt(S.errand),S.nodes[S.errand.node],S.errand.done?'심부름 완료':S.errand.goal,S.errand.done);
  h += `<circle id="mk" class="marker" pointer-events="none" cx="${markerPos.x}" cy="${markerPos.y}" r="11"/>`;
  map.innerHTML = h;
  fitMobileStops();
  if (typeof kakaoMapRender === 'function') kakaoMapRender(); // 실제 지도(kakaoMap.js)도 같은 상태로 갱신
}

function moveMarker(a, b, ms, follow) {
  const movementToken = roundToken, replayId = replayTok;
  const mk = () => $('#mk');
  const kakaoStep = (k) => { if (typeof kakaoMarkerAt === 'function') kakaoMarkerAt(a, b, k, follow); }; // 실제 지도 현재 위치 동기화
  if (settings.reduce) { markerPos = { x: b.x, y: b.y }; if (mk()) { mk().setAttribute('cx', b.x); mk().setAttribute('cy', b.y); } kakaoStep(1); return Promise.resolve(); }
  return new Promise((res) => {
    const t0 = performance.now();
    (function step(now) {
      if (movementToken !== roundToken || (follow && replayId !== replayTok)) return res();
      const k = Math.min(1, (now - t0) / ms);
      markerPos = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      const m = mk();
      if (m) { m.setAttribute('cx', markerPos.x); m.setAttribute('cy', markerPos.y); }
      kakaoStep(k);
      if (follow) { vb.x = markerPos.x - vb.w / 2; vb.y = markerPos.y - vb.h / 2; setVB(); }
      if (k < 1) requestAnimationFrame(step); else res();
    })(t0);
  });
}

/* ── HUD / 하단 바 ── */
function updateHud() {
  $('#hud-time').textContent = `${Math.max(0, S.limit - S.used)}분`;
  $('#hud-res').textContent = won(S.resLeft);
  $('#hud-round').textContent = S.mode === 'campaign' ? 'C' : S.mode === 'level' ? 'L' + S.levelId : S.week ? S.week.name : S.round;
  const ev = S.event, bn = $('#event-banner');
  bn.classList.toggle('hidden', !ev); bn.classList.toggle('on', !!ev && ev.active);
  if (ev) {
    const when=ev.active?'진행 중':ev.at!=null?`${Math.max(0,ev.at-S.used)}분 후 · 출발 ${ev.at}분부터`:'예보 · 시각 미정';
    bn.innerHTML=routePic(eventArt(ev))+' '+escapeHtml(ev.title)+' · '+when+' · '+evEffect(ev);
  }
  $('#mission-sub').innerHTML = missionSub();
  if (ev) fitMobileStops();
  $('#map-attrib').classList.toggle('hidden', !S.usesSegmentTimes);
  document.body.classList.toggle('has-stam', !!S.stamina);
  if (S.stamina) {
    $('#hud-stam').textContent = `${S.stamina.left} / ${S.stamina.max}`;
    $('#stam-fill').style.width = Math.max(0, 100 * S.stamina.left / S.stamina.max) + '%';
  }
  $('#log').innerHTML = S.path.map((p) => `<li>${escapeHtml(S.nodes[p.from].name)} → ${escapeHtml(S.nodes[p.to].name)} <small>(${routePic(p.mode,MODES[p.mode].name)} ${p.time}분 · ${p.transfer && p.cost === 0 ? '환승 무료' : won(p.cost)})</small></li>`).join('') || '<li style="list-style:none;opacity:.6">이동 기록 없음</li>';
}

function moveUnavailable(q) {
  if (!q) return '노선 없음';
  if (q.cost > S.resLeft) return `교통비 ${won(q.cost - S.resLeft)} 부족`;
  if (S.stamina && q.stam > S.stamina.left) return `체력 ${q.stam - S.stamina.left} 부족`;
  if (S.used + q.time > S.limit) return `제한 시간 ${S.used + q.time - S.limit}분 초과`;
  return '';
}
// 수단 카드 위치: 넓은 화면에서는 선택한 역 옆 팝오버, 좁은 화면(또는 좌표 계산 불가 환경)에서는 하단 바.
function placeModes() {
  const modesEl = $('.modes'), modesSlot = $('#modes-slot');
  const open = !!S && S.status === 'active' && sel != null && !busy;
  const pop = !mobile() && !wrap.classList.contains('kakao-active') && typeof map.getScreenCTM === 'function' && typeof map.createSVGPoint === 'function';
  const host = pop ? wrap : modesSlot;
  if (modesEl.parentElement !== host) host.appendChild(modesEl);
  modesEl.classList.toggle('pop', pop);
  modesEl.setAttribute('aria-describedby',pop?'move-rule':'selection-step');
  modesEl.classList.toggle('hidden', pop && !open);
  if (!pop || !open) { modesEl.style.left = modesEl.style.top = ''; return; }
  const m = map.getScreenCTM(); if (!m) return;
  const p = map.createSVGPoint(); p.x = S.nodes[sel].x; p.y = S.nodes[sel].y;
  const s = p.matrixTransform(m), r = wrap.getBoundingClientRect();
  const x = s.x - r.left, y = s.y - r.top, w = modesEl.offsetWidth, h = modesEl.offsetHeight, gap = 20;
  const hit=map.querySelector(`[data-id="${sel}"] .station-hit`)?.getBoundingClientRect();
  const rightEdge=Math.max(x+gap,hit ? hit.right-r.left+7 : x+gap);
  const leftEdge=Math.min(x-gap,hit ? hit.left-r.left-7 : x-gap);
  const left=rightEdge+w<=r.width-8 ? rightEdge : leftEdge-w;
  let top=y-h/2;
  if(left<8 && hit) {
    if(hit.bottom-r.top+h+15<=r.height)top=hit.bottom-r.top+7;
    else if(hit.top-r.top-h>=15)top=hit.top-r.top-h-7;
  }
  modesEl.style.left = Math.max(8, Math.min(r.width - w - 8, left)) + 'px';
  modesEl.style.top = Math.max(8, Math.min(r.height - h - 8, top)) + 'px';
}

function updateFooter() {
  const active = S && S.status === 'active' && !busy;
  const quote = (m) => (S && sel != null ? S.quotes[`${sel}:${m}`] : null);
  $$('.mode').forEach((b) => {
    const m = b.dataset.mode, q = quote(m), reason = sel != null ? moveUnavailable(q) : '';
    const ok = active && sel != null && !reason;
    b.disabled = !ok;
    const hinted = result?.hintDetail?.mode === m;
    b.classList.toggle('hint-mode', hinted);
    const detail = hinted ? '힌트 수단' : !active ? (busy ? '이동 준비 중' : '라운드 종료') : sel == null ? '' : reason || `${q.time}분 · ${q.transfer && q.cost === 0 ? '환승 무료' : won(q.cost)}${S.stamina ? ` · 체력 −${q.stam}` : ''}`;
    const values=text=>text.split(' · ').map(part=>`<em>${escapeHtml(part)}</em>`).join(' ');
    const left = ok ? `${S.limit-S.used-q.time}분 · ${won(S.resLeft-q.cost)}${S.stamina?' · 체력 '+(S.stamina.left-q.stam):''}` : '';
    const after = ok ? `<small class="after-move"><b>이동 후</b> ${values(left)}</small>` : '';
    b.innerHTML = `<span class="mode-symbol" aria-hidden="true">${routePic(m)}</span><span>${MODES[m].name}</span><small class="move-quote">${ok?values(detail):escapeHtml(detail)}</small>${after}`;
    b.title = detail;
    b.setAttribute("aria-keyshortcuts",String(MODE_ORDER.indexOf(m)+1));
  });
  $('#info-xfer').textContent = S && S.status === 'active' ? (S.rem > 0 ? `환승 가능 · ${S.rem}분 이내 탑승` : '다음 탑승 시 결제') : '';
  placeModes();
  $('#btn-giveup').disabled = !active;
  $$('#game header button').forEach((b) => { b.disabled = busy; });
  $('#game').setAttribute('aria-busy', String(busy));
  syncUI();
}

/* ── 라운드 시작 ── */
const evEffect = (ev) => (ev.off ? `${MODES[ev.mode].name} 이용 불가` : `${MODES[ev.mode].name} 시간 ×${ev.mul}`);
// Keep optional tasks and their star condition in one place.
function assignment() {
  if (!S.errand) return '';
  const task=S.errand;
  return `${routePic(task.done?'check':errandArt(task))} 선택 경유 · ${escapeHtml(S.nodes[task.node].name)} · ${task.done?'완료':escapeHtml(task.goal)}`;
}
function conditions() {
  const tags=S.scenario?.tags || [];
  if (tags.length) return tags.map(tag=>messageArt(tag)).join(' · ');
  // This route restriction is part of the level description, not the event feed.
  if (S.scenario?.text?.includes('일부 구간은 걸어갈 수 없다')) return routePic('walk')+' 일부 구간 도보 불가';
  return '';
}
function missionSub() {
  const extra=S.errand && !S.goals?.errand ? `<div class="errand ${S.errand.done?'done':''}">${assignment()}</div>` : '';
  const goals=S.goals ? goalsHtml(S.goals) : '';
  return [conditions(),extra,goals].join('') || `${routePic('clock')} 제한 시간 ${S.limit}분`;
}
const goalTexts = g => [
  `${S.limit}분 내 도착`,
  g.errand && S.errand ? assignment() : `${g.time}분 내 도착`,
  g.kind === 'money' ? `교통비 ${won(g.max)} 이하` : `체력 소모 ${g.max} 이하`
];
function goalsHtml(g, hit) {
  const keys = ['arrive', 'time', 'res'];
  return `<ul class="goals">${goalTexts(g).map((t, i) => `<li class="${hit && hit[keys[i]] ? 'hit' : ''}">${routePic(!hit || hit[keys[i]]?'star':'empty',hit?(hit[keys[i]]?'달성':'미달성'):'')} ${t}</li>`).join('')}</ul>`;
}

// retry=true: 같은 지도(맵·조건 동일)에서 이동 상태만 초기화해 다시 시작
const requestId = () => window.crypto?.randomUUID?.();
const actionFields = version => Number.isInteger(version) ? {actionId:requestId(),expectedVersion:version} : {};
async function startRound(retry, startRequestId = requestId()) {
  if (busy) return;
  retry = retry === true && !!S;
  const token = ++roundToken;
  const requestedCtx = { ...ctx };
  busy = true; replayTok++; replaying = false;
  updateFooter();
  const controller = new AbortController();
  const cancel = () => {
    roundToken++;
    controller.abort();
    if (sessionCtx) ctx = { ...sessionCtx };
    busy = false;
    updateFooter();
    goHome();
  };
  modal('라운드 준비 중', '<p role="status">경로와 소요 시간 확인 중 · 게임 시간 정지</p>',
    [{ label: '홈으로', fn: cancel }], { onDismiss: cancel });
  try {
    const params = retry ? { sessionId: S.sessionId } : ctx.kind === 'campaign' ? { mode: 'campaign', scenarioId: ctx.scenarioId } : ctx.kind === 'level' ? { mode: 'level', levelId: ctx.levelId } : ctx.kind === 'week' ? { mode: 'week', weekId: ctx.weekId, choice: ctx.choice } : { mode: 'endless', round: ctx.round };
    if (!retry) params.hintPolicy = 'staged';
    const next = await api(retry ? '/api/simulate/retry' : '/api/simulate/start', {...params, startRequestId}, controller);
    if (token !== roundToken) return;
    closeModal(false);
    S = next; sessionCtx = { ...ctx }; weekBriefing = null; weekResultPending = false;
  } catch (e) {
    if (token !== roundToken) return;
    if (sessionCtx) ctx = { ...sessionCtx };
    busy = false; updateFooter();
    const expired = e.code === 'session_not_found';
    const startErrors = {
      round_preparation_timeout: '경로 준비 시간이 길어졌어요. 새 역 조합으로 다시 시도할 수 있어요.',
      segment_coverage_missing: '저장된 역 구간으로 이번 레벨의 완주 경로를 구성할 수 없어요.',
      verified_data_missing: '저장된 실제 이동 데이터가 아직 준비되지 않았어요.',
      verified_data_unreadable: '저장된 실제 이동 데이터 파일을 읽을 수 없어요.',
      verified_data_invalid: '저장된 이동 데이터의 형식이나 역·노선 연결을 확인해 주세요.',
      verified_lookup_incomplete: '일부 경로를 조회하지 못해 완주 가능한 지도를 확인할 수 없어요.',
      verified_level_weights_missing: '이 레벨 지도에 확인된 이동 시간이 아직 없어요.',
      verified_level_data_missing: '이 레벨에서 사용할 검증된 실제 지도 데이터가 아직 없어요.',
      kakao_key_missing: '카카오 길찾기 인증 설정이 필요해요.',
      kakao_upstream_error: Number.isInteger(e.upstreamStatus)
        ? `카카오 길찾기가 오류(HTTP ${e.upstreamStatus})를 반환해 이동 시간을 확인하지 못했어요.`
        : '카카오 길찾기에서 이동 시간을 확인하지 못했어요.',
      kakao_auth_failed: '카카오 길찾기 인증 또는 제휴 권한을 확인해 주세요.',
      kakao_rate_limited: '카카오 길찾기 호출 한도에 도달했어요. 잠시 뒤 다시 시도해 주세요.',
      no_verified_route: '검증된 이동 경로를 찾지 못했어요.',
      no_playable_verified_route: '검증된 경로 중 이번 레벨의 체력·요금·운행 조건으로 완주할 수 있는 경로가 없어요.',
      verified_map_generation_failed: '이번 레벨에 맞는 실제 노선 지도를 구성하지 못했어요.',
    };
    modal(expired ? '이 지도의 보관 시간이 끝났어요' : '여정을 시작하지 못했어요', `<p>${expired ? '같은 지도로 재도전할 수 없어요. 새 지도로 시작할 수 있어요.' : (Object.hasOwn(startErrors, e.code) ? startErrors[e.code] : '연결을 확인한 뒤 다시 시도해 주세요.')}</p>`, [
      { label: '홈으로', fn: goHome },
      { label: expired ? '새 지도로 시작' : '다시 시도', primary: true, fn: () => { ctx = { ...requestedCtx }; startRound(expired ? false : retry, expired ? undefined : startRequestId); } },
    ]);
    return;
  }
  records.roundId = null;
  displayRound(retry);
}

// 새 라운드와 같은 레이아웃을 사용하되 복구 시 플레이 횟수와 튜토리얼은 그대로 둔다.
function restoreRound({state, result: savedResult}) {
  replayTok++; anim++; replaying = false;
  S = state;
  ctx = {kind:S.mode, levelId:S.levelId, round:S.round, scenarioId:S.scenario?.id, weekId:S.week?.weekId};
  sessionCtx = {...ctx};
  weekBriefing = null;
  weekResultPending = false;
  records.roundId = null;
  closeModal(false);
  displayRound(false, true);
  if (savedResult) onRoundEnd(savedResult);
}
function displayRound(retry, restored = false) {
  result = null; sel = null; selMode = null;
  resetComparison();
  $('#review-note').replaceChildren();
  $('#panel-result').classList.add('hidden'); $('#panel-log').classList.remove('hidden');
  $('#tutorial').classList.add('hidden');
  markerPos = { x: S.nodes[S.cur].x, y: S.nodes[S.cur].y };
  const d = S.nodes[S.dest];
  $('#mission').innerHTML = routePic('flag','목적지')+' '+escapeHtml(d.name);
  $('#mission-sub').innerHTML = missionSub();
  show('game'); initPanels(); render(); updateHud();
  { const h = startView(); vb = { x: h.cx - 500 * h.s, y: h.cy - 300 * h.s, w: 1000 * h.s, h: 600 * h.s }; setVB(); }
  if (restored) { busy = false; updateFooter(); keepInView(S.nodes[S.cur]); return; }
  const play = Number(store.get('route.plays', 0)) + 1;
  store.set('route.plays', play); sess.set('plays', sess.get('plays', 0) + 1);
  busy = false; updateFooter();
  if (retry) { notify('같은 지도 재도전'); return; }
  // One briefing per new round. Closing it is equivalent to starting play.
  const ev=S.event;
  const alert=ev ? `<p class="msg warn">${routePic(eventArt(ev))} ${escapeHtml(ev.text)}<br><small>${ev.at != null ? `${ev.at}분 이후 출발하는 이동부터` : '발생 시점부터'} ${evEffect(ev)}</small></p>` : '';
  modal(S.scenario ? S.scenario.title : `라운드 ${S.round}`,
    `<p class="briefing-route">${routePic('home','출발')} ${escapeHtml(S.nodes[S.start].name)} <span>→</span> ${routePic('flag','목적지')} ${escapeHtml(d.name)}</p>
    <div class="chips"><span class="chip">${routePic('clock','제한 시간')} ${S.limit}분</span><span class="chip">${routePic('wallet','교통비')} ${won(S.resources)}</span>${S.stamina ? `<span class="chip">${routePic('heart','체력')} ${S.stamina.max}</span>` : ''}</div>
    ${alert}<div class="briefing-goals">${S.goals||S.errand?missionSub():conditions()}</div>`, [
    { label: '출발하기', primary: true, fn: maybeTutorial },
  ], { onDismiss: maybeTutorial });
}

/* ── 이동 ── */
map.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.target.closest('[data-id]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
// 역 선택 직후 이 시간(ms) 동안은 수단 카드 입력을 무시한다 (더블클릭·터치 겹침으로 인한 오이동 방지)
let MOVE_GUARD_MS = 250, selAt = 0;
map.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-id]');
  if (!t && !dragged && sel != null && !busy) { sel = null; selMode = null; render(); updateFooter(); return; }   // 빈 곳을 누르면 선택 해제
  if (dragged || !t || !S || S.status !== 'active' || busy) return;
  const id = Number(t.dataset.id);
  if (!availableDestinations().includes(id)) return;
  sel = id; selMode = null; selAt = Date.now(); render(); updateFooter();
  map.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
});
$$('.mode').forEach((b) => { b.onclick = () => moveBy(b.dataset.mode); });
// 역을 고른 상태에서 1·2·3 = 지하철·버스·도보로 바로 이동
window.addEventListener('keydown', (ev) => {
  const i = ['1', '2', '3'].indexOf(ev.key);
  if (i < 0 || ev.ctrlKey || ev.metaKey || ev.altKey || sel == null) return;
  if (!$('#game').classList.contains('active') || !$('#modal').classList.contains('hidden') || !$('#subway').classList.contains('hidden') || !$('#tutorial').classList.contains('hidden')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName || '')) return;
  ev.preventDefault(); moveBy(MODE_ORDER[i]);
});

// 수단 카드를 누르면 확인 단계 없이 바로 이동한다. 이동은 되돌릴 수 없다.
async function moveBy(mode) {
  if (busy || !S || S.status !== 'active' || sel == null || moveUnavailable(S.quotes[`${sel}:${mode}`])) return;
  if (Date.now() - selAt < MOVE_GUARD_MS) return;
  selMode = mode;
  busy = true; updateFooter();
  const from = S.nodes[S.cur], to = S.nodes[sel];
  try {
    const r = await api('/api/simulate/step', { sessionId: S.sessionId, to: sel, mode: selMode, ...actionFields(S.version) });
    document.dispatchEvent(new window.CustomEvent('route:depart', {detail:{mode,result:r.result?.status}}));
    await moveMarker(from, to, 600, false);
    S = r.state; sel = null; selMode = null;
    markerPos = { x: S.nodes[S.cur].x, y: S.nodes[S.cur].y };
    render(); updateHud();
    if (!r.result) keepInView(S.nodes[S.cur]);
    busy = false; updateFooter();
    if (r.result) onRoundEnd(r.result);
  } catch (e) {
    busy = false; selMode = null;
    if (e.code === 'stale_version' || e.code === 'round_over') return records.resume(S.sessionId);
    if (e.code === 'session_not_found') modal('세션 만료', '보관 시간이 끝났거나 서버가 재시작됐어요. 새 지도로 다시 시작해 주세요.', [{ label: '확인', primary: true, fn: startRound }]);
    else { render(); updateFooter(); notify('이동하지 못했어요. 연결과 남은 자원을 확인한 뒤 다시 시도해 주세요.'); }
  }
}
$('#btn-giveup').onclick = () => {
  if (!S || S.status !== 'active' || busy) return;
  modal('포기할까요?', '이번 라운드는 실패로 기록돼요. 같은 지도 재도전 가능', [
    { label: '취소' },
    { label: '포기', primary: true, fn: async () => { busy = true; updateFooter(); try { const r = await api('/api/simulate/giveup', { sessionId: S.sessionId, ...actionFields(S.version) }); S = r.state; busy = false; render(); updateHud(); updateFooter(); onRoundEnd(r.result); } catch (e) { busy = false; updateFooter(); if (e.status === 409) return records.resume(S.sessionId); notify('포기 요청을 완료하지 못했어요. 다시 시도해 주세요.'); } } },
  ]);
};

/* ── 결과 / 비교 / 재생 ── */
const coachLoading = 'AI가 플레이 결과를 분석하고 있어요...';
const coachContentMarkup = `<details><summary><span class="coach-heading"><strong>플레이 피드백</strong><small data-coach-source></small></span></summary>
  <p data-coach-state role="status"></p>
  <div data-coach-sections hidden>
    <section class="coach-section"><h3>플레이 평가</h3><p data-coach-field="evaluation"></p></section>
    <section class="coach-section"><h3>최적 경로와의 비교</h3><p data-coach-field="comparison"></p></section>
    <section class="coach-section"><h3>다음 플레이 TIP</h3><p data-coach-field="tip"></p></section>
  </div></details>`;
const coachMarkup = `<div class="route-coach" data-coach-feedback aria-live="polite">${coachContentMarkup}</div>`;
let coachRequestToken = 0;

async function loadRoundFeedback(sessionId) {
  const token = ++coachRequestToken;
  if (S?.guidance?.unlocked === false) return;
  const areas = [$('#panel-result [data-coach-feedback]'), $('#modal-body [data-coach-feedback]')].filter(Boolean);
  areas.forEach(area => {
    area.innerHTML = coachContentMarkup;
    area.setAttribute('aria-busy', 'true');
    area.querySelector('[data-coach-state]').textContent = coachLoading;
  });
  let data;
  try {
    data = await api('/api/feedback', { sessionId });
    if (!['gemini', 'fallback'].includes(data.source)
        || !['evaluation', 'comparison', 'tip'].every(key => typeof data.feedback?.[key] === 'string'
          && data.feedback[key].trim() && data.feedback[key].length <= 300)) data = null;
  } catch { /* Keep transport errors out of the coaching content. */ }
  if (token !== coachRequestToken || S?.sessionId !== sessionId || S.status === 'active') return;
  areas.forEach(area => {
    if (!area.isConnected) return;
    area.setAttribute('aria-busy', 'false');
    const state = area.querySelector('[data-coach-state]');
    if (!data) { state.textContent = '피드백을 불러오지 못했어요. 경로 비교에서 이번 이동을 돌아볼 수 있어요.'; return; }
    state.hidden = true;
    area.querySelector('[data-coach-source]').textContent = data.source === 'gemini' ? 'Gemini 생성' : '기본 피드백';
    for (const key of ['evaluation', 'comparison', 'tip']) {
      area.querySelector(`[data-coach-field="${key}"]`).textContent = data.feedback[key];
    }
    area.querySelector('[data-coach-sections]').hidden = false;
  });
}

// 공개 여부는 서버가 결정한다. 이전 저장본은 응답에 남아 있는 경로만 사용한다.
function reviewRoutes() {
  if (!result || S?.guidance?.unlocked === false) return [];
  const routes = [];
  for (const [key, label] of [['optimal', '최단 시간'], ['cheapest', '최저 비용']]) {
    const route = result[key];
    if (!Array.isArray(route?.steps) || !route.steps.length) continue;
    if (!route.steps.every(st => st && S.nodes[st.from] && S.nodes[st.to] && Object.hasOwn(MODES, st.mode))) continue;
    const first = routes[0];
    if (first && route.time === first.time && route.cost === first.cost) {
      first.label = '최단 시간 · 최저 비용';
    } else {
      routes.push({ ...route, key, label });
    }
  }
  return routes;
}

function hintMarkup(r) {
  const { failures, unlockAt } = S.guidance || {};
  const point = r.hintDetail;
  const station = S.nodes[point?.from];
  const mode = MODES[point?.mode];
  const step = point?.index ? point.index + '번 이동 후' : '출발 지점';
  return `<div class="review-hint">
    <strong>같은 지도에서 ${failures}회 실패</strong>
    ${station ? `<div class="hint-place">${step} · ${escapeHtml(station.name)}
      ${mode ? `<b>${mode.name}</b>` : ''}</div>` : ''}
    <p>${escapeHtml(r.hint || '')}</p>
    <small>경로 비교 · 성공 또는 같은 지도 ${unlockAt}회 실패 시 공개</small>
  </div>`;
}

function onRoundEnd(r) {
  clearTimeout(notify.timer);
  $('#ui-notice').classList.add('hidden');
  weekResultPending = S.mode === 'week';
  result = r; sel = null; selMode = null; updateFooter();
  $('#panel-result').classList.remove('hidden'); setCollapsed('panel-result', false);
  $('#result-list').innerHTML = `
    <li><span>소요 시간</span><b>${r.usedTime}분 / ${r.limit}분</b></li>
    <li><span>사용 교통비</span><b>${won(r.usedRes)} / ${won(S.resources)}</b></li>
    ${S.stamina ? `<li><span>남은 체력</span><b>${S.stamina.left} / ${S.stamina.max}</b></li>` : ''}
    ${r.status === 'success' ? `<li><span>최적 대비 효율</span><b>${r.efficiency}%</b></li>` : ''}`;
  $('#grade').textContent = r.grade;
  const ok = r.status === 'success';
  const routes = reviewRoutes();
  const locked = S.guidance?.unlocked === false;
  const allowCoach = routes.length > 0;
  const checks = r.checks ? `<ul class="checks"><li>${routePic(r.checks.arrived?'check':'close',r.checks.arrived?'달성':'미달성')} 목적지 도착</li><li>${routePic(r.checks.inTime?'check':'close',r.checks.inTime?'달성':'미달성')} 시간 내 도착</li><li>${routePic(r.checks.efficient?'check':'close',r.checks.efficient?'달성':'미달성')} 효율적인 경로</li></ul>` : '';
  const note = locked ? hintMarkup(r) : r.hint ? `<p>${escapeHtml(r.hint)}</p>` : '';
  const reason = !ok && r.reason ? `<p>${escapeHtml(r.reason)}</p>` : '';
  $('#review-note').innerHTML = reason + note;
  // 경로 비교가 잠긴 판에서도 원래의 재도전·다음 버튼은 사용할 수 있다.
  const actions = routes.length ? $('#panel-compare') : $('#panel-result');
  actions.appendChild($('#btn-retry'));
  actions.appendChild($('#btn-next'));
  $('#btn-next').textContent = ok || ['campaign','week'].includes(ctx.kind) ? nextLabel() : '새 지도로 도전 ›';
  $('#btn-next').classList.toggle('primary', ok);
  $('#btn-retry').classList.toggle('primary', !ok);
  const panelCoach = $('#panel-result [data-coach-feedback]');
  panelCoach.classList.toggle('hidden', !allowCoach);
  if (!allowCoach) panelCoach.replaceChildren();
  if (locked) render();
  if (ctx.kind === 'level' && r.stars > 0) {
    const p = progress(); p[ctx.levelId] = Math.max(p[ctx.levelId] || 0, r.stars); store.set('route.progress', p);
  }
  const isLv = ctx.kind === 'level' && S.goals;
  const starsHtml = isLv ? `<div class="stars-big">${starsArt(r.stars)}<span class="guide-sr">별 ${r.stars}개</span></div>${goalsHtml(S.goals, r.hit)}` : '';
  const story = r.story ? `<p class="msg">${escapeHtml(r.story)}</p>` : '';
  const retryBtn = { label: '같은 지도 재도전', fn: () => startRound(true) };
  const exitBtn = ctx.kind === 'level' ? { label: '레벨 선택', fn: openLevels } : { label: '홈으로', fn: goHome };
  const compare = routes.length ? [{ label: '경로 비교', fn: showCompare }] : [];
  const coach = allowCoach ? coachMarkup : '';
  const dismiss = { onDismiss: showReview };
  if (ok) {
    const fastest = routes.find(route => route.key === 'optimal');
    const summary = fastest ? `내 경로 ${r.usedTime}분 · 최단 ${fastest.time}분 · 효율 ${r.efficiency}%` : `소요 시간 ${r.usedTime}분`;
    modal('CLEAR', `<div class="finish-score"><div class="big-grade">${escapeHtml(r.grade)}</div>${starsHtml}</div>${story}${isLv ? '' : checks}<p class="finish-numbers">${summary}</p>${coach}`,
      [{ label: nextLabel(), primary: true, fn: nextRound }, retryBtn, ...compare, exitBtn], dismiss);
  } else {
    if (routes.length) compare.push({ label: routes[0].label + ' 재생', fn: () => { showCompare(); replay(); } });
    else if (r.hintDetail) compare.push({ label: '지도에서 힌트 보기', fn: showReview });
    modal('FAILED', reason + story + (locked ? '' : checks) + note + coach,
      [{ ...retryBtn, primary: true }, ...compare, ...(ctx.kind === 'week' ? [{ label: nextLabel(), fn: nextRound }] : []), exitBtn], dismiss);
  }
  if (allowCoach) void loadRoundFeedback(S.sessionId);
}

const nextLabel = () => (ctx.kind === 'week' ? (S && S.week && S.week.day >= 5 ? '일주일 결과 ›' : '다음 날 ›') : ctx.kind === 'campaign' ? '메인으로' : ctx.kind === 'level' ? (ctx.levelId < 15 ? '다음 레벨 ›' : '레벨 선택') : '다음 라운드 ›');
function nextRound() {
  if (ctx.kind === 'week') { weekNext(); return; }
  if (ctx.kind === 'campaign') { goHome(); return; }
  if (ctx.kind === 'level') {
    if (result && result.status === 'success' && ctx.levelId < 15) { openLevelCard(ctx.levelId + 1); return; }
    if (result && result.status === 'success') { openLevels(); return; }
    startRound(); return;   // 실패 → 같은 레벨 재도전
  }
  if (result && result.status === 'success') ctx.round += 1;
  startRound();
}

function routeStats({steps, time, cost}) {
  const stamina = steps.reduce((sum, step) => sum + (step.stamina ?? 0), 0);
  return `${time}분 · ${won(cost)}${S.stamina ? ' · 체력 ' + stamina : ''}`;
}

function routeRow(label, route, style) {
  const chain = [escapeHtml(S.nodes[S.start].name)];
  for (const st of route.steps) {
    const transport = MODES[st.mode];
    chain.push(`<span>${transport.name}${st.transfer ? ' 환승' : ''}</span> ${escapeHtml(S.nodes[st.to].name)}`);
  }
  return `<div class="review-route ${style}"><strong>${label}</strong>
    <span>${routeStats(route)}</span><p>${chain.join(' › ')}</p></div>`;
}

function resetComparison() {
  overlay = null;
  replayTok++;
  paused = replaying = false;
  $('#panel-compare').classList.add('hidden');
  $('#route-choices').replaceChildren();
  $('#compare-text').replaceChildren();
  setReplayBtn();
}

function showReview() {
  if (!result) return;
  if (reviewRoutes().length) return showCompare(overlay?.key);
  resetComparison();
  const point = S.nodes[result.hintDetail?.from];
  if (point) zoomTo(point.x, point.y, Math.min(homeView().s, 0.55), 350);
  render();
}

function showCompare(key) {
  const routes = reviewRoutes();
  const selected = routes.find(route => route.key === key) || routes[0];
  if (!selected) return;
  replayTok++;
  paused = replaying = false;
  markerPos = {x:S.nodes[S.cur].x, y:S.nodes[S.cur].y};
  overlay = { my: S.path, opt: selected.steps, key: selected.key, label: selected.label };
  $('#panel-compare').classList.remove('hidden');
  setCollapsed('panel-compare', false);
  const choices = $('#route-choices');
  if (!choices.childElementCount && routes.length > 1) {
    for (const route of routes) {
      const button = document.createElement('button');
      button.dataset.route = route.key;
      button.innerHTML = `${route.label}<small>${Number(route.time)}분 · ${won(route.cost)}</small>`;
      button.onclick = () => showCompare(route.key);
      choices.appendChild(button);
    }
  }
  for (const button of choices.children) button.setAttribute('aria-pressed', String(button.dataset.route === selected.key));
  const mine = {steps:S.path, time:S.used, cost:S.path.reduce((sum,p) => sum+p.cost,0)};
  $('#compare-text').innerHTML = routeRow(selected.label, selected, 'l-opt') + routeRow('내 경로', mine, 'l-my');
  setReplayBtn();
  zoomHome(500);
  render();
}
$('#btn-next').onclick = nextRound;
$('#btn-retry').onclick = () => startRound(true);

function setReplayBtn() {
  $('#btn-replay').disabled = !overlay;
  $('#btn-replay').textContent = replaying ? (paused ? '계속' : '일시정지') : (overlay ? overlay.label + ' 재생' : '경로 재생');
}
$('#btn-replay').onclick = () => { if (replaying) { paused = !paused; setReplayBtn(); } else replay(); };

async function replay() {
  const selected = reviewRoutes().find(route => route.key === overlay?.key);
  if (!selected || replaying || busy) return;
  const tok = ++replayTok; paused = false; replaying = true; setReplayBtn();
  overlay.opt = [];
  markerPos = { x: S.nodes[S.start].x, y: S.nodes[S.start].y };
  render();
  await zoomTo(markerPos.x, markerPos.y, 0.4, 700);
  for (const st of selected.steps) {
    while (paused && tok === replayTok) await sleep(100);
    if (tok !== replayTok) return;
    await moveMarker(S.nodes[st.from], S.nodes[st.to], 1100, true);
    if (tok !== replayTok) return;
    overlay.opt.push(st); render();
    await sleep(settings.reduce ? 0 : 250);
  }
  if (tok !== replayTok) return;
  replaying = false; setReplayBtn();
  await zoomHome(800);
}

/* ── 튜토리얼 ── */
const TUT = [
  ['reachable','역 선택','강조된 역이나 하단 목록에서 선택'],
  ['ticket','이동 수단','누르면 바로 이동 · 되돌리기 불가'],
  ['transfer','환승','하차 후 30분 이내 · 걷는 만큼 차감'],
  ['flag','도착 목표','시간 안에 도착하면 경로 비교 가능']
];
function routeExample(index) {
  if (index===2) return `<div class="trip-sample">${routePic('bus')} 하차 → ${routePic('walk')} 도보 10분 → 환승 20분 남음</div><small>기본요금 무료 · 환승 3분 추가 · 별도 운임 가능</small>`;
  if(!S?.nodes || S.status!=='active') return '';
  const dest = S.nodes[S.dest], here=S.nodes[S.cur], ids=availableDestinations();
  const count=id=>MODE_ORDER.filter(m=>S.quotes[`${id}:${m}`]).length;
  const target = ids.find(id=>count(id)===MODE_ORDER.length) ?? ids.find(id=>count(id)>1) ?? ids[0];
  if(index===3) return `<div class="trip-sample">${routePic('current')} ${escapeHtml(here.name)} → ${routePic('flag')} ${escapeHtml(dest.name)} · ${S.limit-S.used}분 남음</div>`;
  if(target==null) return '';
  const caption = `${escapeHtml(here.name)} → ${escapeHtml(S.nodes[target].name)}`;
  if(index===0) return `<div class="trip-sample">${routePic('current')} ${escapeHtml(here.name)} → ${routePic('reachable')} ${escapeHtml(S.nodes[target].name)}</div>`;
  const lines=MODE_ORDER.map((m,i)=>{
    const q=S.quotes[`${target}:${m}`];
    if(!q)return '';
    const problem=moveUnavailable(q);
    return `<div><b>${routePic(m)} <kbd>${i+1}</kbd> ${MODES[m].name}</b><span>${q.time}분 · ${won(q.cost)}</span><small>${problem || `이동 후 ${S.limit-S.used-q.time}분 · ${won(S.resLeft-q.cost)}${S.stamina?' · 체력 '+(S.stamina.left-q.stam):''}`}</small></div>`;
  }).join('');
  return `<div class="trip-compare"><b>${caption} · 단축키</b>${lines}</div>`;
}
function showRouteLesson() {
  const [key,title,body]=TUT[tutIdx];
  $('#tut-text').innerHTML=`<small>튜토리얼 ${tutIdx+1}/${TUT.length}</small><h3>${routePic(key)} ${title}</h3>${body}${routeExample(tutIdx)}`;
}
let tutIdx = 0;
function maybeTutorial() { if (settings.tut && !store.get('route.tutDone', false)) runTutorial(); }
function runTutorial() { if (busy) return; tutIdx = 0; $('#tutorial').classList.remove('hidden'); showRouteLesson(); $('#tut-next').textContent = '다음'; $('#tut-next').focus({preventScroll:true}); }
function endTutorial(outcome = 'skipped') {
  if ($('#tutorial').classList.contains('hidden')) return;
  $('#tutorial').classList.add('hidden'); store.set('route.tutDone', true);
  const eventId = requestId();
  if (records.profile && eventId) api('/api/profile/tutorial', {eventId, mode:'classic', outcome}).catch(()=>{});
}
$('#tut-next').onclick = () => {
  tutIdx += 1;
  if (tutIdx >= TUT.length) return endTutorial('completed');
  showRouteLesson();
  if (tutIdx === TUT.length - 1) $('#tut-next').textContent = '완료';
};
$('#tut-skip').onclick = () => endTutorial();
$('#tut-text').style.whiteSpace = 'pre-line';

/* ── 레벨 선택 ── */
async function loadLevels() {
  if (levels.length) return true;
  try { const d = await api('/api/routes'); levels = d.levels; personas = d.personas; return true; }
  catch { modal('서버 오류', '레벨 정보를 불러올 수 없어요.', [{ label: '확인' }]); return false; }
}
function renderLevelGrid() {
  const pr = progress();
  const recommended = nextLevel(pr)?.id;
  $('#level-grid').innerHTML = levels.map((l) => {
    const st = pr[l.id] || 0, ok = unlocked(l.id, pr), current = l.id === recommended;
    return `<button class="level-tile ${current ? 'recommended' : ''}" data-lv="${l.id}" ${ok ? '' : 'disabled'} aria-label="레벨 ${l.id} ${escapeHtml(l.title)}, ${ok ? `별 ${st}개` : `레벨 ${l.id - 1} 완료 후 해금`}"><span class="level-top"><b>${String(l.id).padStart(2, '0')}</b><span class="wx">${routePic(WX[l.weather] || 'sun',l.weather==='rain'?'비':'맑음')}${routePic(personaArt(l.persona),personas[l.persona].name)}</span></span><strong>${escapeHtml(l.title)}</strong><span class="stars">${ok ? starsArt(st) : '잠김'}</span><small>${!ok ? `레벨 ${l.id - 1} 완료 후 해금` : st ? '클리어' : '도전 가능'}</small></button>`;
  }).join('');
  $('#levels-total').innerHTML = `${routePic('star','모은 별')} ${Object.values(pr).reduce((a, b) => a + b, 0)} / ${levels.length * 3}`;
  $$('.level-tile').forEach((b) => { b.onclick = () => openLevelCard(Number(b.dataset.lv)); });
}
async function openLevels() {
  if (!(await loadLevels())) return;
  renderLevelGrid(); closeModal(); show('levels');
}
// 시작 전 "상황 카드": 날씨 · 이동 타입 · 스토리
async function openLevelCard(id) {
  if (!(await loadLevels())) return;
  const l = levels.find((x) => x.id === id), p = personas[l.persona];
  const chips = [routePic(WX[l.weather] || 'sun')+' '+(l.weather === 'rain' ? '비' : '맑음'),
    routePic(personaArt(l.persona))+' '+escapeHtml(p.name),routePic('heart')+' 체력 '+p.stamina]
    .concat(l.text?.includes('일부 구간은 걸어갈 수 없다') ? [routePic('walk')+' 일부 구간 도보 불가'] : [])
    .concat(p.walkMul > 1 ? [routePic('walk')+' 걷기 체력 ×' + p.walkMul] : [], l.subwayOff ? [routePic('rail-off')+' 지하철 중단'] : [], l.slack ? [routePic('clock')+' 시간 여유 적음'] : [], l.event ? [messageArt(l.event)] : [], l.errand ? [messageArt(l.errand)] : []);
  renderLevelGrid(); show('levels');
  modal(`Level ${l.id}. ${l.title}`,
    `<div class="sit-card"><div class="chips">${chips.map((c) => `<span class="chip">${c}</span>`).join('')}</div></div>`,
    [{ label: '‹ 레벨 선택', fn: openLevels }, { label: '시작하기', primary: true, fn: () => confirmNewGame(() => { ctx = { kind: 'level', levelId: id, round: 1, scenarioId: null }; startRound(); }) }]);
}
$('#btn-levels').onclick = openLevels;
$('#levels-back').onclick = goHome;

/* ── 일주일 등교 캠페인 ── */
const weekErr = () => modal('진행 초기화', '일주일 캠페인 진행 정보를 찾을 수 없어요. (서버 재시작 등) 처음부터 다시 시작해 주세요.', [{ label: '메인으로', primary: true, fn: () => { show('start'); refreshStats(); } }]);
function weekLogHtml(w) {
  return `<div class="week-log">${['월', '화', '수', '목', '금'].map((n, i) => { const l = w.log[i]; return `<span class="${l ? (l.ok ? 'ok' : 'late') : (i + 1 === w.day ? 'now' : '')}">${n}<br>${l ? (l.ok ? routePic('check','정시') : '지각') : '·'}</span>`; }).join('')}</div>`;
}
function showWeek(w) {
  if (records.profile) records.week = w.done ? null : w;
  weekBriefing = w.done ? null : w;
  show('start');
  if (w.done) {
    modal(w.ending.title, `${weekLogHtml(w)}<p>정시 ${w.log.filter(d=>d.ok).length}회 · 지각 ${w.late}회${w.helped?' · 민수 부탁 완료':''}</p>`, [{ label: '메인으로', primary: true, fn: refreshStats }]);
    return;
  }
  const t = w.today, go = (choice) => () => confirmNewGame(() => { ctx = { kind: 'week', weekId: w.weekId, choice, round: 1, scenarioId: null }; startRound(); }, w.weekId);
  const last = w.log[w.log.length - 1];
  modal(t.title,
    `${weekLogHtml(w)}<div class="sit-card">
      ${last && last.saved ? `<p class="msg">${routePic('wallet')} 어제 저금 +${won(last.saved)}</p>` : ''}
      ${t.errand ? `<p class="msg">${routePic('NOTE')} ${escapeHtml(t.errand)}</p>` : ''}${t.notes.map((n) => `<p class="msg">${messageArt(n)}</p>`).join('')}
      ${t.choice && !t.choice.ok ? `<p class="msg">${routePic('perk-RAINCOAT')} 우산 ${won(t.choice.price)} · 저금 부족</p>` : ''}
      <div class="chips"><span class="chip">${routePic('wallet')} 저금 ${won(w.savings)}</span><span class="chip">${routePic('clock')} 지각 ${w.late}회</span>${t.event ? `<span class="chip">${messageArt(t.event)}</span>` : ''}</div></div>`,
    [{ label: '그만두기', fn: refreshStats }].concat(t.choice && t.choice.ok ? [{ label: t.choice.label, fn: go(t.choice.id) }] : [], [{ label: t.choice && t.choice.ok ? '그냥 출발' : '출발하기', primary: true, fn: go() }]));
}
function weekNext() {
  if (weekResultPending) return advanceWeek();
}
async function advanceWeek(saved) {
  if (busy) return;
  busy = true;
  updateFooter();
  try {
    const weekId = saved?.weekId || ctx.weekId;
    const current = saved || (Number.isInteger(S?.version) && await api('/api/week/resume?weekId=' + encodeURIComponent(weekId)));
    if (current && !saved && current.sessionId !== S.sessionId) {
      weekResultPending = false;
      if (!current.sessionId) return showWeek(current);
      records.week = current; show('start'); notify('다른 탭에서 진행한 등교를 이어갈 수 있어요.');
      return;
    }
    const next = await api('/api/week/next', { weekId, ...actionFields(current?.version) });
    weekResultPending = false;
    showWeek(next);
  } catch (e) {
    if (e.code === 'week_not_found') { weekResultPending = false; weekErr(); }
    else { showReview(); notify('다음 날을 불러오지 못했어요. 다시 시도해 주세요.'); }
  } finally { busy = false; updateFooter(); }
}
$('#btn-week').onclick = async () => {
  if (weekResultPending || (S?.mode === 'week' && S.status === 'active')) { $('#btn-resume').click(); return; }
  if (weekBriefing) { showWeek(weekBriefing); return; }
  if (records.week) return records.resume(null, records.week);
  if (busy) return;
  busy = true; syncUI();
  try { showWeek(await api('/api/week/start', {startRequestId:requestId()})); }
  catch { modal('서버 오류', '게임 서버에 연결할 수 없어요.', [{ label: '확인' }]); }
  finally { busy = false; syncUI(); }
};

/* ── 버튼 연결 ── */
$('#btn-endless').onclick = () => confirmNewGame(() => { ctx = { kind: 'endless', round: 1, scenarioId: null }; startRound(); });
$('#btn-settings').onclick = openSettings;
$('#btn-campaign').onclick = async () => {
  try { scenarios = (await api('/api/routes')).scenarios; } catch { return modal('서버 오류', '캠페인 정보를 불러올 수 없어요.', [{ label: '확인' }]); }
  modal('상황별 캠페인', '', scenarios.map((s) => ({
    label: s.title, fn: () => confirmNewGame(() => { ctx = { kind: 'campaign', round: 1, scenarioId: s.id }; startRound(); }),
  })).concat([{ label: '닫기' }]));
  $('#modal-actions').style.flexDirection = 'column';
};
// 게임 메뉴 (설정 · 라운드 포기 포함)
function openMenu() {
  const playing = !!S && S.status === 'active' && !busy;
  modal('일시정지', '', [
    { label: '계속하기', primary: true },
    { label: '레벨 선택', fn: openLevels },
    { label: '도움말', fn: () => openHelp() },
    { label: '설정', fn: openSettings },
    ...(playing ? [{ label: '라운드 포기', danger: true, fn: () => $('#btn-giveup').click() }] : []),
    { label: '홈으로', fn: goHome },
  ]);
}
// 도움말: 게임 방법 · 지도 범례 · 데이터 출처
const HELP_TABS = { how: '게임 방법', legend: '지도 범례', source: '데이터 출처' };
function helpBody(tab) {
  if (tab === 'how') {
    return `<ol class="help-list">${TUT.map(([key,title,body],i)=>`<li><b>${routePic(key)} ${title}</b><br>${body}${i===1||i===2?routeExample(i):''}</li>`).join('')}</ol>
      <button type="button" class="btn small" id="help-tutorial">튜토리얼 다시 보기</button>`;
  }
  if (tab === 'legend') {
    return `<ul class="help-legend">
      <li><i class="lg-dot cur"></i>현재 위치</li><li><i class="lg-dot reach"></i>지금 이동할 수 있는 역</li><li>${routePic('home')} 출발 · ${routePic('flag')} 목적지</li>
      <li><i class="lg-line subway"></i>${routePic('subway')} 지하철 — 실제 지도 모드에서는 호선 색</li><li><i class="lg-line bus"></i>${routePic('bus')} 버스</li><li><i class="lg-line walk"></i>${routePic('walk')} 도보</li>
      <li>진한 노선 · 현재 이동 가능</li>
      <li>흐린 수단 · 시간·교통비·체력 부족 또는 운행 중단</li></ul>`;
  }
  const real = !!S?.usesSegmentTimes;
  return `<dl class="help-source">
    ${real ? `<dt>기준 시간</dt><dd>평일 08:00~09:00 등교</dd>
    <dt>지하철</dt><dd>표준 운행시간</dd>
    <dt>버스 · 도보</dt><dd>구간별 관측값<br><small>일부 버스 구간은 승차 전과 하차 후 도보 3분씩 적용</small></dd>
    <dt>도보 경로</dt><dd>일부 추정에 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> 자료 사용</dd>`
    : `<dt>지도</dt><dd>게임용으로 만든 지도와 이동 시간</dd>`}
  </dl>`;
}
function openHelp(tab = 'how') {
  const tabs = Object.entries(HELP_TABS).map(([key, label]) => `<button type="button" class="tab ${key === tab ? 'sel' : ''}" data-help="${key}" aria-pressed="${key === tab}">${label}</button>`).join('');
  modal('도움말', `<div class="help-tabs" role="group" aria-label="도움말 항목">${tabs}</div><div class="help-body">${helpBody(tab)}</div>`, [{ label: '닫기', primary: true }]);
  $$('[data-help]').forEach((b) => { b.onclick = () => openHelp(b.dataset.help); });
  const again = $('#help-tutorial');
  if (again) again.onclick = () => { closeModal(false); runTutorial(); };
}
$('#btn-pause').onclick = openMenu;
$('#btn-help').onclick = () => openHelp();

/* ── 지하철 노선도 (플레이 화면 버튼) ── */
const L1 = ['도봉산', '도봉', '방학', '창동', '녹천', '월계', '광운대', '석계', '신이문', '외대앞', '회기', '청량리', '제기동', '신설동', '동묘앞', '동대문', '종로5가', '종로3가', '종각', '시청', '서울역'];
const XFER = { 도봉산: '7', 창동: '4', 동대문: '4', 서울역: '4', 노원: '4', 석계: '6', 태릉입구: '6' };
const METRO = {
  lines: [
    { name: '1호선', color: '#0052A4', pts: [[330, 30], [330, 550]] },
    { name: '4호선', color: '#00A5DE', pts: [[330, 108], [500, 108], [560, 160], [560, 342], [330, 420], [390, 445], [390, 520], [330, 550]] },
    { name: '7호선', color: '#747F00', pts: [[330, 30], [700, 30], [700, 134]] },
  ],
  stations: [
    ...L1.map((n, i) => ({ n, x: 330, y: 30 + 26 * i, side: 'l' })),
    ...['쌍문', '수유', '미아', '미아사거리', '길음', '성신여대입구', '한성대입구', '혜화'].map((n, i) => ({ n, x: 560, y: 160 + 26 * i, side: 'r' })),
    ...['동대문역사문화공원', '충무로', '명동', '회현'].map((n, i) => ({ n, x: 390, y: 445 + 25 * i, side: 'r' })),
    ...['수락산', '마들', '노원'].map((n, i) => ({ n, x: 440 + 80 * i, y: 30, side: 't' })),
    ...['중계', '하계', '공릉', '태릉입구'].map((n, i) => ({ n, x: 700, y: 56 + 26 * i, side: 'r' })),
  ],
};
const bare = (s) => s.replace(/역$/, '');

function metroHTML() {
  const here = new Set(S ? S.nodes.map((n) => bare(n.name)) : []);
  const cur = S ? bare(S.nodes[S.cur].name) : '', dst = S ? bare(S.nodes[S.dest].name) : '';
  let h = `<div class="sub-legend">${METRO.lines.map((l) => `<span><i style="background:${l.color}"></i>${l.name}</span>`).join('')}
    <span>◉ 환승역</span><span style="color:var(--accent)">● 이번 라운드에 등장하는 역</span></div>
    <svg viewBox="0 0 860 580">`;
  METRO.lines.forEach((l) => { h += `<polyline class="sline" stroke="${l.color}" points="${l.pts.map((p) => p.join(',')).join(' ')}"/>`; });
  METRO.stations.forEach((s) => {
    const x = XFER[s.n], on = here.has(s.n), me = s.n === cur || s.n === dst;
    const tx = s.side === 'l' ? s.x - 14 : s.side === 'r' ? s.x + 14 : s.x, ty = s.side === 't' ? s.y - 14 : s.y + 4;
    const anchor = s.side === 'l' ? 'end' : s.side === 'r' ? 'start' : 'middle';
    h += `<circle class="sst ${x ? 'xf' : ''}" cx="${s.x}" cy="${s.y}" r="${x ? 8 : 6}" ${on ? 'style="fill:var(--accent)"' : ''}/>
      <text class="sname ${me ? 'me' : ''}" x="${tx}" y="${ty}" text-anchor="${anchor}">${s.n}${x ? ` <tspan fill="#888" font-size="10">(${x}호선)</tspan>` : ''}${s.n === dst ? ' (목적지)' : ''}${s.n === cur ? ' (현재)' : ''}</text>`;
  });
  h += '</svg><p class="sub-note">※ 참고용 간략 노선도입니다(광운대 인근 일부 구간, 실제 배치/거리와 다름). 게임 속 이동 시간은 [이번 라운드] 탭을 확인하세요.</p>';
  return h;
}

function roundSubwayHTML() {
  if (!S) return '<p>라운드를 시작하면 노선도가 표시돼요.</p>';
  const se = S.edges.filter((e) => e.opts.subway != null);
  const minutes = n => n == null ? '—' : n + '분';
  const edgeTime = (e, mode) => {
    if (!e.directionalOpts) return minutes(e.opts[mode]);
    const { forward, reverse } = e.directionalOpts;
    return forward[mode] === reverse[mode] ? minutes(forward[mode])
      : '→ ' + minutes(forward[mode]) + ' / ← ' + minutes(reverse[mode]);
  };
  const palette = ['#782F40', '#2e7d6b', '#c28a1e', '#3b6ea8', '#8a5fb3'];
  const adj = {}; se.forEach((e) => { (adj[e.a] = adj[e.a] || []).push(e.b); (adj[e.b] = adj[e.b] || []).push(e.a); });
  const comp = {}; let c = 0;
  Object.keys(adj).forEach((k) => { if (comp[k] !== undefined) return; const q = [Number(k)]; comp[k] = c; while (q.length) { const n = q.pop(); adj[n].forEach((m) => { if (comp[m] === undefined) { comp[m] = c; q.push(m); } }); } c += 1; });
  const col = (n) => palette[comp[n] % palette.length];
  let h = `<div class="sub-legend"><span><i style="background:var(--accent)"></i>지하철 구간 (기본요금 ${won(1550)}, 환승·별도운임은 이동 견적에 표시)</span><span>흐린 역: 지하철 없음</span><span>${routePic('home')} 출발 · ${routePic('flag')} 목적지 · 채워진 역: 현재 위치</span></div>
    <svg viewBox="${subwayViewBox()}">`;
  se.forEach((e) => {
    const A = S.nodes[e.a], B = S.nodes[e.b];
    h += `<line class="sline" stroke="${col(e.a)}" x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}"/>
      <text class="stime" x="${(A.x + B.x) / 2}" y="${(A.y + B.y) / 2 - 8}">${edgeTime(e, 'subway')}</text>`;
  });
  S.nodes.forEach((n) => {
    const on = adj[n.id], isCur = n.id === S.cur;
    h += `<circle class="sst ${on ? 'xf' : ''}" cx="${n.x}" cy="${n.y}" r="${on ? 9 : 5}" ${isCur ? 'style="fill:var(--accent)"' : on ? '' : 'style="opacity:.5"'}/>
      <text class="sname ${n.id === S.dest || isCur ? 'me' : ''}" x="${n.x}" y="${n.y + 26}" text-anchor="middle" ${on ? '' : 'style="opacity:.55"'}>${n.name}</text>${n.id===S.dest ? pinImage('flag',n,'목적지') : n.id===S.start ? pinImage('home',n,'출발') : ''}`;
  });
  h += '</svg>';
  const rows = se.map((e) => `<tr><td>${S.nodes[e.a].name} ↔ ${S.nodes[e.b].name}</td><td>${routePic('subway')} ${edgeTime(e, 'subway')}</td><td>${routePic('walk')} ${edgeTime(e, 'walk')}</td><td>${routePic('bus')} ${edgeTime(e, 'bus')}</td></tr>`).join('');
  h += se.length ? `<table class="sub-table"><tr><th>구간</th><th>지하철</th><th>도보</th><th>버스</th></tr>${rows}</table>` : '<p>이번 라운드에는 지하철 구간이 없어요 (버스/도보로 이동).</p>';
  return h;
}

let subTab = 'round';
function renderSubway() {
  $$('.tab').forEach((t) => t.classList.toggle('sel', t.dataset.tab === subTab));
  $('#subway-body').innerHTML = subTab === 'round' ? roundSubwayHTML() : metroHTML();
}
$('#btn-subway').onclick = () => { $('#subway').classList.remove('hidden'); renderSubway(); };
$('#subway-close').onclick = () => $('#subway').classList.add('hidden');
$('#subway').addEventListener('click', (e) => { if (e.target.id === 'subway') $('#subway').classList.add('hidden'); });
$$('.tab').forEach((t) => { t.onclick = () => { subTab = t.dataset.tab; renderSubway(); }; });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#subway').classList.add('hidden'); });

applySettings(false); refreshStats();
