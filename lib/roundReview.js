'use strict';

const E = require('./engine');

const UNLOCK_AT = 3;

function newGuidance(policy = 'immediate') {
  return { policy, failures: 0, unlockAt: UNLOCK_AT, unlocked: policy === 'immediate' };
}

function stamina(s, spent = 0) {
  return s.persona ? { persona: s.persona, max: s.maxStamina - spent } : null;
}

function cheapestRoute(s) {
  // 최단 시간 경로는 동시간 최저가다. 더 저렴한 경로가 없으면 같은 경로를 재사용한다.
  if (s.opt.cost === 0) return s.opt;
  return E.solveOptimal(s.graph, s.start, s.dest, s.opt.cost - 1, stamina(s), {
    objective: 'cost', maxTime: s.limit, ev: s.event, via: s.errand?.node,
  }) ?? s.opt;
}

// 첫 분기와 실제로 완주할 수 없게 된 지점은 다를 수 있다.
// 견적으로 환승 상태를 복원하고, 완주 가능한 가장 긴 이동 기록을 이분 탐색한다.
function turningPoint(s) {
  const states = [{ node: s.start, used: 0, spent: 0, stamSpent: 0, rem: 0 }];
  for (const step of s.path) {
    const prev = states.at(-1);
    const move = E.movesFrom(s.graph, prev.node, prev, s.persona, s.event).get(step.to + ':' + step.mode);
    if (!move) break; // 규칙 변경 전 저장한 이동은 복원 가능한 구간까지만 사용한다.
    const q = move.q;
    states.push({ node: step.to, used: prev.used + q.time, spent: prev.spent + q.cost,
      stamSpent: prev.stamSpent + q.stam, rem: q.rem, line: q.line, paid: q.paid, premium: q.premium });
  }
  let lo = 0, hi = states.length;
  let next = s.opt.steps[0];
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    const p = states[mid];
    // 심부름은 별점 목표다. 실패 원인을 찾을 때는 도착 자체가 가능한지 판단한다.
    const route = E.solveOptimal(s.graph, p.node, s.dest, s.resources - p.spent,
      stamina(s, p.stamSpent), { initial: p, maxTime: s.limit, ev: s.event });
    if (route) {
      lo = mid;
      next = route.steps[0];
    } else hi = mid;
  }
  return { index: lo, point: states[lo], mode: next?.mode };
}

function review(s, status) {
  const guidance = s.guidance ??= newGuidance();
  if (status === 'fail') guidance.failures++;
  if (status === 'success' || guidance.failures >= UNLOCK_AT) guidance.unlocked = true;
  if (guidance.unlocked) {
    return {
      optimal: s.opt, cheapest: cheapestRoute(s),
      hint: E.divergenceHint(s.graph, s.path, s.opt),
    };
  }

  const { index, point, mode } = turningPoint(s);
  const name = s.graph.nodes[point.node].name;
  const detail = { index, from: point.node };
  const left = [`시간 ${s.limit - point.used}분`, `교통비 ${(s.resources - point.spent).toLocaleString('ko-KR')}원`];
  if (s.persona) left.push(`체력 ${s.maxStamina - point.stamSpent}`);
  let hint = name + '에서 다음 이동을 비교해 보세요. (' + left.join(' · ') + ' 남음)';
  if (guidance.failures === 2 && mode) {
    detail.mode = mode;
    const transport = E.cfg.modes[mode].name;
    hint = s.path[index]?.mode === mode
      ? `${name}에서 다른 방향으로 가는 ${transport} 경로를 살펴보세요.`
      : `${name}에서 ${transport} 경로를 확인해 보세요.`;
  }
  return { optimal: null, cheapest: null, hint, hintDetail: detail };
}

module.exports = { newGuidance, review };
