'use strict';
// Presentation and navigation only. Game rules and session data remain in game.js/server.js.
(() => {
  let focusOrigin = null;
  let dialog = null;
  let stationOptionsKey = null;
  const modalEl = document.getElementById('modal');
  const subwayEl = document.getElementById('subway');
  const focusables = (root) => [...root.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]')].filter((el) => !el.closest('.hidden'));
  const setBackgroundInert = (on) => {
    document.querySelectorAll('.screen').forEach((screen) => { screen.inert = on; });
    if (on && dialog && subwayEl.contains(dialog)) document.getElementById('game').inert = false;
  };
  function focusDialog(target) {
    if (!dialog) focusOrigin = document.activeElement;
    dialog = target;
    setBackgroundInert(true);
    // Keep the close control available, but focus the primary action first.
    (target.querySelector('#recent') || target.querySelector('.primary:not(:disabled)') || focusables(target)[0] || target).focus();
    if (target.querySelector('#recent')) target.scrollTop = 0;
  }
  function releaseDialog() {
    dialog = null;
    setBackgroundInert(false);
    if (focusOrigin?.isConnected && !focusOrigin.closest('.screen:not(.active)')) focusOrigin.focus({ preventScroll: true });
    focusOrigin = null;
  }
  function closeSubway() {
    subwayEl.classList.add('hidden');
    releaseDialog();
  }
  document.addEventListener('route:modal', () => focusDialog(modalEl.querySelector('.modal-box')));
  document.addEventListener('route:modal-closed', releaseDialog);
  document.getElementById('modal-close').onclick = () => closeModal();
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl && !document.getElementById('modal-close').classList.contains('hidden')) closeModal(); });
  document.getElementById('btn-subway').addEventListener('click', () => focusDialog(subwayEl.querySelector('.overlay-box')));
  document.getElementById('subway-close').addEventListener('click', closeSubway);
  subwayEl.addEventListener('click', (e) => { if (e.target === subwayEl) closeSubway(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modalEl.classList.contains('hidden')) {
        e.preventDefault();
        if (!document.getElementById('modal-close').classList.contains('hidden')) closeModal();
      } else if (dialog && subwayEl.contains(dialog)) {
        e.preventDefault(); closeSubway();
      } else if (!document.getElementById('tutorial').classList.contains('hidden')) {
        endTutorial();
      } else if (sel != null && !busy) {
        sel = null; selMode = null; render(); updateFooter();
      }
    }
    if (e.key === 'Tab' && dialog) {
      const list = focusables(dialog);
      if (!list.length) { e.preventDefault(); dialog.focus(); return; }
      const first = list[0], last = list[list.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });

  // 서버가 링크를 삽입한 경우에만 익명 도전 기록을 확인한다.
  const infinityLink = document.querySelector('a[href="/infinity.html"]');
  if (infinityLink) {
    // 서버에서 삽입한 링크를 기존 무한 모드 자리에 둔다. 기존 버튼의 클릭 핸들러는 옮기지 않는다.
    const slot = $('#btn-endless');
    infinityLink.className = 'mode-entry infinity-link';
    infinityLink.replaceChildren(...slot.children);
    slot.replaceWith(infinityLink);
    infinityLink.id = 'btn-endless';
  }
  $('#btn-records').onclick = records.open;

  function sync() {
    document.querySelectorAll('#start button').forEach((button) => { button.disabled = busy || records.loading; });
    const inGame = document.getElementById('game').classList.contains('active');
    const local = S?.status === 'active' || !!weekBriefing || weekResultPending;
    const resumable = local || !!records.roundId || !!records.week;
    const separateTab = local && (!records.profile || !Number.isInteger((weekBriefing || S)?.version));
    $('#resume-note').textContent = !separateTab ? '이 브라우저에 자동 저장돼요. 쿠키를 지우면 복구할 수 없어요.' :
      '이 탭에서만 이어갈 수 있어요. 새로고침하면 진행 중인 판은 사라져요.';
    $('#btn-week small').textContent = records.week ? records.week.today.title + ' · 이어하기' : '월요일부터 금요일까지 등교하기';
    if (infinityLink) {
      for (const link of [infinityLink, ...$$('#challenges a')]) {
        link.target = separateTab ? '_blank' : '_self';
        link.rel = 'noopener';
        link.inert = busy || records.loading;
      }
      const title = records.infinity?.currentRunId ? 'INFINITY 이어하기' : 'INFINITY';
      infinityLink.querySelector('small').textContent = separateTab ? title + ' (새 탭)' : title;
      $('#challenges').classList.toggle('hidden', !records.profile?.infinity.enabled);
      $('#challenges a').textContent = records.profile?.infinity.dailyRunId ? '일일 도전 이어하기' : '일일 도전';
    }
    document.getElementById('btn-resume').classList.toggle('hidden', !resumable);
    document.getElementById('resume-note').classList.toggle('hidden', !resumable);
    document.getElementById('btn-play').classList.toggle('primary', !resumable);
    document.getElementById('btn-resume').classList.toggle('primary', resumable);
    if ($('#start').classList.contains('active')) {
      const next = nextLevel();
      $('#btn-play').textContent = next?.id > 1 ? '레벨 ' + next.id + ' 시작하기' : '첫 등교 시작하기';
      $('#btn-play').classList.toggle('hidden', levels.length > 0 && !next);
      $('#btn-levels').classList.toggle('primary', levels.length > 0 && !next && !resumable);
      $('#btn-levels').classList.toggle('quiet', !!next || levels.length === 0 || resumable);
    }
    if (!local && resumable) $('#btn-resume').textContent = records.roundId ? '저장한 게임 이어하기' :
      (records.week.pending ? '일주일 등교 · 결과 이어보기' : '일주일 등교 이어하기');
    else if (weekResultPending) $('#btn-resume').textContent = S.week.name + '요일 결과 이어보기';
    else if (weekBriefing && (!S || S.status !== 'active')) document.getElementById('btn-resume').textContent = '일주일 등교 · 다음 날 준비하기';
    else if (resumable) document.getElementById('btn-resume').textContent = `${S.mode === 'level' ? `레벨 ${S.levelId}` : S.mode === 'campaign' ? '캠페인' : S.mode === 'week' ? `${S.week.name}요일 등교` : `라운드 ${S.round}`} 이어서 하기`;
    if (!S) return;
    document.getElementById('game-context').textContent = S.mode === 'level' ? `레벨 ${S.levelId} · ${S.scenario?.title || ''}` : S.mode === 'campaign' ? S.scenario?.title || '캠페인' : S.mode === 'week' ? `일주일 등교 · ${S.week?.name || ''}` : `무한 모드 · 라운드 ${S.round}`;
    if (S.subwayPreview) document.getElementById('game-context').textContent += ' · 노선 미리보기 (게임용 시간)';
    document.getElementById('current-station').textContent = S.nodes[S.cur].name;
    document.getElementById('destination-station').textContent = S.nodes[S.dest].name;
    const footer = $('#game footer');
    const choosing = S.status === 'active' && sel != null;
    footer.classList.toggle('choosing', choosing);
    footer.classList.toggle('finished', S.status !== 'active');
    const route = $('#selection-route');
    const caption = busy ? '이동 중…' : S.status !== 'active' ? '라운드 종료' :
      S.nodes[S.cur].name + ' → ' + (choosing ? S.nodes[sel].name : '역 선택');
    if (route.textContent !== caption) route.textContent = caption;
    $('#selection-step').textContent = choosing ? '누르면 바로 이동 · 되돌리기 불가' : '';
    document.getElementById('btn-clear-selection').classList.toggle('hidden', sel == null || busy);
    const available = availableDestinations();
    const optionsKey = `${S.sessionId}:${S.cur}:${sel}:${S.status}:${busy}:${available.join(",")}`;
    if (stationOptionsKey !== optionsKey) {
      const options = document.getElementById('station-options');
      options.replaceChildren();
      available.forEach((id) => {
        const button = document.createElement('button');
        button.className = 'btn small station-option' + (id === sel ? ' selected' : '');
        button.textContent = S.nodes[id].name;
        button.disabled = busy;
        button.setAttribute('aria-pressed', String(id === sel));
        button.onclick = () => map.querySelector(`[data-id="${id}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        options.appendChild(button);
      });
      stationOptionsKey = optionsKey;
    }
    const playing = S.status === 'active' && !busy;
    const noMoves = playing && available.length === 0;
    const selectedBlocked = playing && sel != null && !available.includes(sel);
    footer.classList.toggle('blocked', selectedBlocked);
    const giveup = document.getElementById('btn-giveup');
    const warning = document.getElementById('move-warning');
    const alternative = selectedBlocked && !noMoves ? S.nodes[available[0]].name : '';
    let message = '';
    if (noMoves) message = '남은 시간·교통비·체력으로 이동할 수 있는 역이 없어요. 포기 후 같은 지도 재도전 가능';
    else if (selectedBlocked) message = '선택한 역으로 갈 수 없어요. ' + alternative + ' 방면은 이동 가능해요.';
    warning.textContent = message;
    warning.classList.toggle('hidden', !message);
    // 포기 버튼은 메뉴에 있고, 더 갈 곳이 없을 때만 지도 위에 안내와 함께 띄운다.
    document.getElementById('round-options').classList.toggle('show', !!message);
    giveup.classList.toggle('primary', noMoves || selectedBlocked);
    document.getElementById('hud-time').classList.toggle('low-resource', S.limit - S.used <= Math.max(10, S.limit * 0.15));
    if (!inGame) document.getElementById('tutorial').classList.add('hidden');
  }
  // 오른쪽 영역 탭: 미션 / 정보 / 기록 / 결과(라운드가 끝난 뒤)
  const TAB_PANELS = { mission: ['panel-mission'], info: ['panel-info'], log: ['panel-log'], result: ['panel-result', 'panel-compare'] };
  let asideTab = 'mission', resultShown = false;
  function setAsideTab(tab) {
    asideTab = tab;
    Object.entries(TAB_PANELS).forEach(([key, ids]) => {
      const button = document.getElementById('tab-' + key);
      button.setAttribute('aria-selected', String(key === tab));
      button.tabIndex = key === tab ? 0 : -1;
      ids.forEach((id) => document.getElementById(id).classList.toggle('tab-off', key !== tab));
    });
  }
  document.querySelectorAll('.aside-tabs [data-tab]').forEach((button) => { button.addEventListener('click', () => setAsideTab(button.dataset.tab)); });
  $('.aside-tabs').addEventListener('keydown', e => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
    const tabs = $$('.aside-tabs [data-tab]').filter(el => !el.classList.contains('hidden'));
    const index = tabs.indexOf(e.target);
    if (index < 0) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length-1 :
      (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    setAsideTab(tabs[next].dataset.tab);
    tabs[next].focus({preventScroll:true});
  });
  function syncAsideTabs() {
    const hasResult = ['panel-result', 'panel-compare'].some((id) => !document.getElementById(id).classList.contains('hidden'));
    document.getElementById('tab-result').classList.toggle('hidden', !hasResult);
    if (hasResult && !resultShown) setAsideTab('result');          // 라운드가 끝나면 결과 탭을 연다
    else if (!hasResult && asideTab === 'result') setAsideTab('mission');   // 새 라운드는 미션 탭부터
    resultShown = hasResult;
  }
  setAsideTab('mission');
  document.addEventListener('route:ui', sync);
  // 결과 패널은 updateFooter 이후에 열리므로 결과 창이 뜰 때·닫힐 때도 맞춘다.
  ['route:ui', 'route:modal', 'route:modal-closed'].forEach((type) => document.addEventListener(type, syncAsideTabs));
  document.getElementById('btn-home').onclick = goHome;
  document.getElementById('btn-resume').onclick = () => {
    if (busy) return;
    if (S?.status !== 'active' && !weekBriefing && !weekResultPending) return records.resume();
    if (weekBriefing && (!S || S.status !== 'active')) { showWeek(weekBriefing); return; }
    if (!S || (S.status !== 'active' && !weekResultPending)) return;
    if (sessionCtx) ctx = { ...sessionCtx };
    closeModal(false); show('game'); render(); updateHud(); updateFooter(); setVB();
    if (weekResultPending) { showReview(); setAsideTab('result'); }
  };
  document.getElementById('btn-play').onclick = async () => {
    if (!await loadLevels()) return;
    const next = nextLevel();
    if (next) openLevelCard(next.id); else openLevels();
  };
  document.getElementById('btn-clear-selection').onclick = () => { sel = null; selMode = null; render(); updateFooter(); };
  document.getElementById('btn-locate').onclick = () => { if (S) zoomTo(S.nodes[S.cur].x, S.nodes[S.cur].y, 0.65, 250); };
  document.getElementById('btn-destination').onclick = () => { if (S) zoomTo(S.nodes[S.dest].x, S.nodes[S.dest].y, 0.65, 250); };
  // Preserve one app entry in browser history; Back returns to home before leaving the page.
  const entry = window.history.state;
  if (!entry?.routeApp) {
    window.history.replaceState({ routeApp: true, screen: 'start' }, '', window.location.href);
    window.history.pushState({ routeApp: true, screen: 'app' }, '', window.location.href);
  }
  window.addEventListener('popstate', () => {
    if (busy) { window.history.pushState({ routeApp: true, screen: 'app' }, '', window.location.href); notify('처리가 끝나면 홈으로 이동할 수 있어요.'); return; }
    if (!document.getElementById('start').classList.contains('active') || !modalEl.classList.contains('hidden')) {
      goHome();
      window.history.pushState({ routeApp: true, screen: 'app' }, '', window.location.href);
    }
  });
  records.refresh();
  sync();
  api('/api/routes').then((data) => { levels = data.levels; personas = data.personas; sync(); }).catch(() => {});
})();
