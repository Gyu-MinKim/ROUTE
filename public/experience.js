// Presentation only. Never writes to game state, blocks input or changes a server reply.
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const infinity = document.body.classList.contains('infinity');
  const asset = '/assets/experience/';
  const soundKey = 'route.sound.v1';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const quiet = () => reduce.matches || document.hidden || document.body.matches('.quiet,.reduce');
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = '/experience.css';
  document.head.append(sheet);

  // No audio fetches or AudioContext until explicit opt-in plus user activation.
  function readSound() {
    try { return localStorage.getItem(soundKey) === '1'; } catch { return false; }
  }
  let enabled = readSound();
  let audio, resumed, epoch = 0, lastSelect = -Infinity;
  const buffers = new Map();
  const voices = new Set();
  function unlock() {
    if (!enabled || document.hidden) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state !== 'running') resumed = audio.resume().catch(() => {});
    } catch { /* Audio may be disabled in the browser. */ }
  }
  for (const name of ['pointerdown','keydown','click']) {
    document.addEventListener(name, unlock, {capture:true,passive:true});
  }
  function stopAudio() {
    epoch++;
    lastSelect = -Infinity;
    for (const source of voices) source.stop();
    voices.clear();
    if (audio?.state === 'running') audio.suspend().catch(() => {});
  }
  async function play(name) {
    if (!enabled || !audio || document.hidden) return;
    const stamp = epoch;
    const start = performance.now();
    if (name === 'select') {
      if (start-lastSelect < 80) return;
      lastSelect = start;
    }
    try {
      if (!buffers.has(name)) {
        const sample = fetch(asset + name + '.wav').then(r => {
          if (!r.ok) throw Error('audio unavailable');
          return r.arrayBuffer();
        }).then(buf => audio.decodeAudioData(buf));
        buffers.set(name, sample);
      }
      const buffer = await buffers.get(name);
      if (audio.state !== 'running' && resumed) await resumed;
      if (!enabled || stamp !== epoch || audio.state !== 'running' || document.hidden ||
          (name === 'select' && lastSelect !== start) ||
          performance.now()-start > 700) return;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      const level = audio.createGain();
      level.gain.value = name === 'select' ? .4 : .68;
      source.connect(level).connect(audio.destination);
      source.onended = () => { voices.delete(source); source.disconnect(); level.disconnect(); };
      while (voices.size >= 3) {
        const oldest = voices.values().next().value;
        oldest.stop();
        voices.delete(oldest);
      }
      source.start();
      voices.add(source);
    } catch { buffers.delete(name); }
  }
  function settingsRow() {
    const motion = $(infinity ? '#motion' : '#m-reduce')?.closest('label');
    if (!motion || $('#fx-sound')) return;
    const label = document.createElement('label');
    label.className = (infinity ? 'setting' : 'row') + ' fx-settings';
    label.innerHTML = '<span>효과음</span><input type="checkbox" id="fx-sound">';
    const checkbox = label.querySelector('input');
    checkbox.checked = enabled;
    checkbox.addEventListener('change', () => {
      enabled = checkbox.checked;
      try { localStorage.setItem(soundKey, enabled ? '1' : '0'); } catch { /* Tab only. */ }
      if (enabled) { unlock(); play('select'); }
      else stopAudio();
    });
    motion.after(label);
  }
  function syncSound() {
    enabled = readSound();
    if (!enabled) stopAudio();
    const box = $('#fx-sound');
    if (box) box.checked = enabled;
  }
  window.addEventListener('storage', e => {
    if (e.key === soundKey || e.key == null) syncSound();
  });
  window.addEventListener('pageshow', e => { if (e.persisted) syncSound(); });
  if (infinity) settingsRow();
  else document.addEventListener('route:modal', settingsRow);

  // Ephemeral graphics are in map world units and never take pointer or keyboard focus.
  function decorate(svg, tag, cls, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
    el.setAttribute('class',cls);
    el.setAttribute('pointer-events','none');
    el.setAttribute('aria-hidden','true');
    el.setAttribute('focusable','false');
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    svg.append(el);
    return el;
  }
  function ring(svg, pos, radius) {
    if (!pos || !svg || quiet()) return;
    svg.querySelector('.fx-ring')?.remove();
    const el = decorate(svg, 'circle','fx-ring',{cx:pos.x,cy:pos.y,r:radius});
    setTimeout(() => el.remove(),550);
  }
  function ride(svg, from, to, mode, duration) {
    if (!svg || !from || !to || quiet()) return;
    // The app's live map already moves its own HTML location overlay in lat/lng.
    const live = !infinity && $('.kakao-active .kakao-current');
    if (live) {
      const icon = document.createElement('img');
      icon.className = 'fx-traveler';
      icon.alt = '';
      icon.src = asset+mode+'.svg';
      icon.setAttribute('aria-hidden','true');
      if (to.lng < from.lng) icon.style.scale = '-1 1';
      live.append(icon);
      setTimeout(() => icon.remove(),duration);
      return;
    }
    svg.querySelector('.fx-traveler')?.remove();
    // Keep the mode recognizable on narrow maps without growing beyond the station spacing.
    const scale = svg.getScreenCTM?.()?.a || 1;
    const size = infinity ? Math.max(56, Math.min(78, 23/scale))
                          : Math.max(37, Math.min(54, 19/scale));
    const width = mode === 'subway' ? size*1.28 : size;
    const height = mode === 'walk' || mode === 'arrival' ? size*.7 : size*.57;
    const icon = decorate(svg,'image','fx-traveler',{
      href:asset+mode+'.svg', width,height,opacity:0
    });
    const start = performance.now();
    function tick(now) {
      if (!icon.isConnected) return;
      if (quiet() || now-start >= duration) {
        icon.remove();
        if (!quiet()) ring(svg,to,infinity ? 28 : 15);
        return;
      }
      const t = Math.max(0,(now-start)/duration);
      const x = from.x + (to.x-from.x)*t;
      const y = from.y + (to.y-from.y)*t;
      const dir = to.x < from.x ? -1 : 1;
      icon.setAttribute('transform','translate('+x+' '+y+') scale('+dir+' 1) translate('+(-width/2)+' '+(-height/2)+')');
      icon.setAttribute('opacity',Math.min(1, t*8, (1-t)*8));
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function light(el, cls = 'fx-notice') {
    if (!el || quiet()) return;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls),900);
  }
  function glow(panel, icon) {
    if (!panel || quiet()) return;
    light(panel);
    // Use the panel border, leaving all station names, totals and controls readable.
    if (!icon || panel.offsetWidth < 130) return;
    const el = document.createElement('img');
    el.className = 'fx-glint';
    el.alt = '';
    el.src = asset + icon + '.svg';
    el.setAttribute('aria-hidden','true');
    const box = panel.getBoundingClientRect();
    if (!infinity) {
      el.style.position = 'fixed';
      el.style.zIndex = '11';
    }
    el.style.top = ((infinity ? scrollY : 0) + box.top + 3)+'px';
    el.style.left = ((infinity ? scrollX : 0) + box.left + box.width*.67)+'px';
    document.body.append(el);
    setTimeout(() => el.remove(),900);
  }
  let timer;
  function later(fn,ms) {
    clearTimeout(timer);
    timer = setTimeout(() => { if (!document.hidden) fn(); },ms);
  }
  function halt() {
    clearTimeout(timer);
    before = trip = null;
    stopAudio();
    document.querySelectorAll('.fx-traveler,.fx-ring,.fx-glint').forEach(el => el.remove());
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });
  window.addEventListener('pagehide',halt);

  // Use the live run before the action and the committed version afterwards.
  let before;
  const intents = {move:'move',take:'reward',retire:'retire',abandon:'abandon','use-service':'service'};
  if (infinity) {
    document.addEventListener('click', event => {
      const type = intents[event.target.closest('button')?.id];
      if (type && typeof run !== 'undefined' && run && !busy) before = {type,run};
    },true);
    document.addEventListener('infinity:commit', event => {
      const type = event.detail?.type;
      const prior = before;
      before = null;
      if (!prior || prior.type !== type || !run || run.expired || run.runId !== prior.run.runId ||
          prior.run.version + 1 !== run.version || document.hidden) return;
      clearTimeout(timer);
      onInfinity(type,prior.run,run);
    });
  }
  function onInfinity(type,old,next) {
    const status = next.status;
    if (status === 'ABANDONED') return;
    if (status === 'RETIRED') { play('retire'); glow($('.finish'),'arrival'); return; }
    if (next.lastRescue) {
      play('unlock'); glow($('.rescue') || $('.board'),'RESCUE');
      ring($('.map'),next.map.nodes[next.resources.node],30);
      return;
    }
    if (type === 'reward') {
      const entered = old.mission.district?.id !== next.mission.district?.id;
      play(entered ? 'unlock' : 'reward');
      glow($('.board'),entered ? 'unlock' : 'reward');
      light($('.progress'));
      return;
    }
    if (type === 'service') {
      play('reward');
      light($('.movement-info'));
      light($('#resources .hud'));
      return;
    }
    const step = next.path.at(-1);
    if (!step || !['walk','bus','subway'].includes(step.mode)) return;
    const ferry = step.mode === 'bus' && next.map.edges.some(e => e.id === step.edgeId && e.kind === 'ferry');
    play(ferry ? 'transfer' : step.mode);
    const special = next.resources.secretTaken && !old.resources.secretTaken;
    const opened = next.resources.secretOpen && !old.resources.secretOpen;
    const explored = next.resources.explored && !old.resources.explored;
    const at = next.mission.event?.at;
    const incident = at != null && old.resources.used < at && next.resources.used >= at;
    if (status === 'PLAYING') {
      ride($('.map'),next.map.nodes[step.from],next.map.nodes[step.to],ferry?'arrival':step.mode,440);
    }
    later(() => {
      if (run !== next) return;
      if (status === 'FAILED') { play('fail'); glow($('.finish')); }
      else if (status === 'REWARD') {
        play(next.mission.finale || next.districtOffers?.length ? 'breakthrough' : 'reward');
        glow($('.result'),next.lastResult?.rescueEarned ? 'RESCUE' : 'reward');
      } else if (special || opened || explored) {
        play('unlock');
        if (opened) document.querySelectorAll('.map .secret').forEach(line => light(line,'fx-secret'));
        glow($(explored ? '.exploration' : '.secret-note') || $('.board'),'unlock');
      } else if (incident) { play('weather'); light($('.alert.on')); }
      else if (step.transfer) { play('transfer'); light($('.movement-info')); }
    },status === 'PLAYING' ? 415 : 275);
  }

  // ROUTE owns the animated marker and session lifecycle. Respond to successful moves only.
  let trip;
  if (!infinity) {
    document.addEventListener('route:modal-closed', () => $('.fx-glint')?.remove());
    document.addEventListener('route:depart', event => {
      const mode = event.detail?.mode;
      if (!S || !['walk','bus','subway'].includes(mode) || document.hidden) return;
      clearTimeout(timer);
      trip = {prior:S, outcome:event.detail.result};
      play(mode);
      ride($('#map'),S.nodes[S.cur],S.nodes[sel],mode,600);
    });
    document.addEventListener('route:ui', () => {
      if (!trip || S === trip.prior) return;
      const {prior,outcome} = trip;
      trip = null;
      if (!S || prior.sessionId !== S.sessionId || S.path.length !== prior.path.length + 1 || document.hidden) return;
      if (outcome) {
        play(outcome === 'success' ? 'breakthrough' : 'fail');
        queueMicrotask(() => {
          if (!$('#modal.hidden')) glow($('.modal-box'),outcome === 'success' ? 'reward' : null);
        });
      } else {
        ring($('#map'),S.nodes[S.cur],15);
        if (S.event?.active && !prior.event?.active) { play('weather'); light($('#event-banner')); }
        else if (S.errand?.done && !prior.errand?.done) { play('reward'); light($('#mission-sub')); }
        else if (S.path.at(-1)?.transfer) { play('transfer'); light($('#info-xfer')); }
      }
    });
  }

  // Selection feedback follows the game's accepted state, including keyboard selection.
  document.addEventListener('click',event => {
    const target = event.target.closest(infinity ? '[data-node],[data-station],[data-mode],[data-district],[data-reward],[data-contract]' : '.station-target');
    if (!target || target.disabled || document.hidden) return;
    if (infinity) {
      if (!run || busy) return;
      const id = target.dataset.node ?? target.dataset.station;
      if (id != null) {
        if (selected !== Number(id)) return;
        ring($('.map'),run.map.nodes[selected],23);
      } else if (!target.hasAttribute('data-mode') && target.getAttribute('aria-pressed') !== 'true') return;
    } else {
      if (!S || busy || sel !== Number(target.dataset.id)) return;
      ring($('#map'),S.nodes[sel],15);
      light($('.kakao-active .kakao-node-label.is-selected'));
    }
    play('select');
  });
})();
