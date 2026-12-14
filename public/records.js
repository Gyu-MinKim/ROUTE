'use strict';
// 서버에 저장된 판과 이 탭에서 플레이 중인 판은 사용자가 이어하기를 누를 때만 교체한다.
const records = (() => {
  const link = $('a[href="/infinity.html"]');
  const state = { profile:null, infinity:null, roundId:null, week:null, loading:false, refresh, resume, open, confirmErase };
  const badges = {
    FIRST_ARRIVAL:'첫 등교 성공', THREE_STARS:'별 3개 달성', FIRST_STAGE:'첫 구간 완주',
    FIRST_ORDER:'첫 의뢰 완료', DISTRICT_CLEAR:'중앙지구 돌파', DAILY_CLEAR:'일일 도전 첫 구간 완주'
  };
  const modes = { level:'레벨', week:'일주일 등교', campaign:'캠페인', endless:'무한 모드' };
  const statuses = { PLAYING:'진행 중', REWARD:'보상 선택', ABANDONED:'포기', FAILED:'실패', RETIRED:'귀환', EXPIRED:'기간 만료' };
  const row = (name, value) => `<div><dt>${escapeHtml(name)}</dt><dd>${escapeHtml(value)}</dd></div>`;
  let problem = '', pending;
  function refresh() {
    if (pending) return pending;
    state.loading = true;
    syncUI();
    pending = load().finally(() => {
      pending = null;
      state.loading = false;
      syncUI();
    });
    return pending;
  }

  async function load() {
    problem = '';
    try {
      // 최초 쿠키 발급과 기존 INFINITY 쿠키 이전이 끝난 뒤에만 프로필을 요청한다.
      if (link) state.infinity = await api('/api/infinity/bootstrap');
      const profile = await api('/api/profile');
      if (!profile.classic) return;
      state.profile = profile;
      state.infinity = profile.infinity;
      state.roundId = profile.classic.sessionId === S?.sessionId ? null : profile.classic.sessionId;
      const weekId = profile.classic.weekId;
      state.week = null;
      if (weekId) {
        const week = await api('/api/week/resume?weekId=' + encodeURIComponent(weekId));
        if (!week.done) state.week = week;
        if (state.roundId === week.sessionId) state.roundId = null;
      }
      const local = Object.entries(progress()).filter(([id,n]) =>
        /^[1-9]\d*$/.test(id) && Number(id) <= (levels.length || 15) && Number.isInteger(n) && n > 0 && n <= 3);
      if (local.some(([id,n]) => n > (profile.classic.levelStars[id] || 0))) {
        profile.classic = await api('/api/profile/import', {levelStars:Object.fromEntries(local)});
      }
      store.set('route.progress', profile.classic.levelStars);
    } catch (error) {
      if (error?.code === 'SAVE_CONFLICT') {
        problem = '두 저장 기록이 충돌해 자동 연결을 중단했어요. 쿠키를 유지하고 관리자에게 문의해 주세요.';
        state.profile = state.week = state.roundId = null;
        notify(problem);
      } else if (error?.status !== 404 && error) {
        problem = error.status === 429 ? '잠시 후 기록을 다시 확인해 주세요.' : '서버 기록을 모두 확인하지 못했어요.';
      }
    }
  }

  async function resume(id = state.roundId, week = state.week) {
    if (busy) return;
    busy = true;
    syncUI();
    try {
      if (!id && week) {
        week = await api('/api/week/resume?weekId=' + encodeURIComponent(week.weekId));
        state.week = week.done ? null : week;
        if (week.done || (!week.sessionId && !week.pending)) return showWeek(week);
        if (!week.sessionId) {
          return modal('오늘의 등교를 마쳤어요', weekLogHtml(week), [
            {label:'홈으로'}, {label:'결과 확정하기',primary:true,fn:()=>advanceWeek(week)}
          ]);
        }
        id = week.sessionId;
      }
      if (!id) return;
      const saved = await api('/api/simulate/resume?sessionId=' + encodeURIComponent(id));
      restoreRound(saved);
    } catch (e) {
      notify(e.status === 404 ? '저장된 여정을 찾을 수 없어요.' : '진행 상태를 확인하지 못했어요. 다시 시도해 주세요.');
      await refresh();
    } finally {
      busy = false;
      updateFooter();
    }
  }

  function recent({rounds, runs}) {
    const date = value => new Date(value).toLocaleDateString('ko-KR',{month:'numeric',day:'numeric',timeZone:'Asia/Seoul'});
    const list = (title, items) => `<h3>${title}</h3>${items.length ? '<dl class="record-list">' + items.join('') + '</dl>' :
      '<p class="muted">기록 없음</p>'}`;
    return list('ROUTE', rounds.map(r => row(date(r.at) + ' · ' + modes[r.mode] + (r.level ? ' ' + r.level : ''),
      (r.status === 'success' ? '성공' : '실패') + ' · ' + r.time + '분 · ' + won(r.res)))) +
      (link ? list('INFINITY', runs.map(r => row(r.challengeDay ? r.challengeDay.slice(5) + ' · 일일' : date(r.updatedAt) + ' · 일반',
        (statuses[r.status] || '상태 확인 불가') + ' · ' + r.completedStages + '구간 · ' + r.totalUsedTime + '분'))) : '');
  }

  async function open() {
    if (state.profile || problem) await refresh();
    const p = state.profile, best = state.infinity?.best, total = levels.length || 15;
    const stars = Object.values(progress()).filter(n => Number.isInteger(n) && n > 0 && n <= 3);
    const base = `<dl class="record-list">
      ${row('완료한 레벨', stars.length + ' / ' + total)}
      ${row('모은 별', stars.reduce((a,b)=>a+b,0) + ' / ' + total*3)}
      ${link ? '<div><dt>INFINITY 일반 최고</dt><dd id="infinity-best"></dd></div>' : ''}
      </dl>`;
    const details = p ? `<h3>성공 / 플레이</h3>
      <dl class="record-list mode-counts">${Object.entries(modes).map(([key,label])=>{
        const m=p.classic.modes.find(v=>v.mode===key);
        return row(label,(m?.clears || 0)+' / '+(m?.plays || 0));
      }).join('')}
      ${link ? row('INFINITY 누적',p.infinity.totals.stages+'구간 · 의뢰 '+p.infinity.totals.orders+'건') : ''}</dl>
      <h3>이동 수단</h3><p class="muted">${p.movements.map(m=>`<span class="move-count">${routePic(Object.hasOwn(MODES,m.mode)?m.mode:'map')} ${escapeHtml(MODES[m.mode]?.name||m.mode)} ${Number(m.moves)}회</span>`).join(' ') || '이동 기록 없음'}</p>
      <h3>업적</h3><div class="badges">${p.achievements.filter(key=>Object.hasOwn(badges,key)).map(key=>'<span>'+badges[key]+'</span>').join('') || '달성한 업적 없음'}</div>` : '';
    modal('플레이 기록', `${problem ? '<p role="alert">'+problem+'</p>' : ''}
      ${p ? '<div class="profile-name">'+escapeHtml(p.nickname)+'<button class="btn small" id="recent" aria-expanded="false" aria-controls="record-history">최근 기록</button></div>' : ''}
      <section id="record-summary">${base}${details}<p class="muted stats-line">ROUTE · <span id="route-stats"></span></p></section>
      <section id="record-history" class="hidden" aria-live="polite"></section>`, [{label:'닫기',primary:true}]);
    $('#route-stats').textContent = $('#stats').textContent;
    if (link) $('#infinity-best').textContent = !state.infinity ? '조회할 수 없어요' :
      best ? best.completedStages + '구간 · 의뢰 ' + best.optionalCount + '건' : '아직 기록이 없어요';
    if (!p) return;
    const history = $('#record-history'), button = $('#recent');
    button.onclick = async () => {
      const visible = $('#record-summary').classList.toggle('hidden');
      history.classList.toggle('hidden', !visible);
      button.textContent = visible ? '요약 보기' : '최근 기록';
      button.setAttribute('aria-expanded', String(visible));
      if (!visible) return;
      history.textContent = '기록 조회 중…';
      try { history.innerHTML = recent(await api('/api/profile/history?limit=20')); }
      catch { history.textContent = '기록을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.'; }
    };
  }

  function confirmErase() {
    modal('모든 개인 기록을 삭제할까요?', '<p>이 브라우저에 연결된 ROUTE와 INFINITY의 진행 중인 게임, 별점, 업적, 일일 도전과 랭킹 기록을 서버에서 모두 삭제해요. 복구할 수 없어요.</p>', [
      {label:'취소',fn:openSettings}, {label:'모두 삭제',danger:true,fn:erase}
    ], {onDismiss:openSettings});
  }
  async function erase() {
    busy = true;
    syncUI();
    modal('기록 삭제 중', '서버 응답을 기다리고 있어요.', [], {dismissible:false});
    try {
      const response = await fetch('/api/profile',{method:'DELETE',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({confirm:'DELETE'}),signal:AbortSignal.timeout(15000)});
      if (response.status !== 204) throw new Error();
      ['route.progress','route.plays'].forEach(store.del);
      sess.set('plays',0);
      store.set('route.erased', Date.now());
      window.location.replace('/');
    } catch {
      busy = false;
      syncUI();
      modal('삭제를 확인하지 못했어요', '기기 기록은 유지했어요. 서버 연결을 확인한 뒤 다시 시도해 주세요.', [{label:'닫기'}]);
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && $('#start').classList.contains('active') && !busy) refresh();
  });
  window.addEventListener('storage', e => {
    if (e.key === 'route.erased') { sess.set('plays',0); window.location.replace('/'); }
  });
  return state;
})();
