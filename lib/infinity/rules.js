'use strict';
const moves = require('./moves');
const { solve, budget } = require('./solver');

// 출발 시각, 환승, 사건과 특성까지 실제 이동과 같은 조건으로 검사한다.
// 탐색 한도에 도달한 경우에는 실패를 확정하지 않는다.
function terminalStatus(c, s, pool = budget(4096, 50)) {
  if (moves.won(c, s)) return { status: 'success' };
  const options = moves.options(c, s);
  const via = c.mandatoryVia != null && !s.viaVisited;
  if (!options.some(a => !a.quote.invalid) && !moves.serviceOptions(c,s).some(a=>a.state)) {
    const reasons = new Set(options.map(a => a.quote.invalid)
      .filter(reason => reason.includes('부족') || reason === '철도 중단'));
    if (!reasons.size) reasons.add('이동 가능한 구간이 없어요.');
    if (via) reasons.add('필수 경유 미완료');
    return { status: 'failed', code: 'NO_MOVES', reason: [...reasons].join(' · ') };
  }
  const result = solve(c, s, { pool });
  if (result.exact && result.reason === 'NO_PATH') {
    const goal = via ? '필수 경유지를 거쳐 목적지에' : '목적지에';
    return { status: 'failed', code: 'NO_PATH',
      reason: `남은 시간과 자원으로는 ${goal} 도착할 수 없어요.` };
  }
  return { status: 'playing' };
}

module.exports = { ...moves, terminalStatus };
