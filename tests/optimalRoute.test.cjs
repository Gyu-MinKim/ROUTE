'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../lib/engine');

function graph(count, links) {
  const nodes = Array.from({ length: count }, (_, id) => ({ id }));
  const adj = nodes.map(() => []);
  const edges = links.map(([a, b, opts], id) => {
    const edge = { id, a, b, opts };
    adj[a].push(edge);
    adj[b].push(edge);
    return edge;
  });
  return { nodes, adj, edges };
}

test('구간별 체력을 그대로 누적하고 한도에 정확히 맞는 경로를 허용한다', () => {
  const g = graph(3, [[0, 1, { walk: 3 }], [1, 2, { walk: 3 }], [0, 2, { bus: 8 }]]);
  const solve = max => E.solveOptimal(g, 0, 2, 1500, { max, persona: { walkMul: 1 } });
  assert.equal(solve(6).time, 6);
  assert.deepEqual(solve(6).steps.map(step => step.stamina), [3, 3]);
  assert.equal(solve(5).time, 8);
  assert.equal(solve(2), null);
});

test('도착 시간이 같으면 먼저 발견한 경로보다 싼 경로를 선택한다', () => {
  const g = graph(3, [[0, 2, { subway: 6 }], [0, 1, { walk: 2 }], [1, 2, { walk: 4 }]]);
  const result = E.solveOptimal(g, 0, 2, 1550);
  assert.equal(result.time, 6);
  assert.equal(result.cost, 0);
});

test('환승 잔여 시간이 같아도 더 늦게 도착한 저체력 소모 경로를 보존한다', () => {
  const g = graph(4, [
    [0, 1, { walk: 5 }], [1, 2, { bus: 1 }], [0, 2, { bus: 8 }], [2, 3, { walk: 5 }],
  ]);
  const sp = { max: 8, persona: { walkMul: 1 } };
  const result = E.solveOptimal(g, 0, 3, 1500, sp);
  assert.equal(result.time, 13);
  assert.deepEqual(result.steps.map(step => step.to), [2, 3]);
});

test('환승 만료 시점과 예고된 사건의 출발 시각을 반영한다', () => {
  const g = graph(4, [[0, 1, { bus: 5 }], [1, 2, { walk: 20 }], [2, 3, { bus: 4 }]]);
  const rain = { mode: 'walk', mul: 1.5, at: 5 };
  assert.equal(E.solveOptimal(g, 0, 3, 1500, null, { ev: rain }), null);
  const paid = E.solveOptimal(g, 0, 3, 3000, null, { ev: rain });
  assert.deepEqual([paid.time, paid.cost, paid.steps[2].transfer], [39, 3000, false]);
  const before = E.solveOptimal(g, 0, 3, 1500, null, { ev: { ...rain, at: 6 } });
  assert.deepEqual([before.time, before.cost, before.steps[2].transfer], [32, 1500, true]);
});

test('심부름으로 다시 들른 역을 허용하고 도착 뒤 경유는 막는다', () => {
  const g = graph(5, [
    [0, 1, { walk: 1 }], [1, 2, { walk: 2 }], [1, 3, { walk: 1 }], [3, 4, { walk: 1 }],
  ]);
  const solve = (via, maxTime) => E.solveOptimal(g, 0, 3, 0, null, { via, maxTime });
  assert.deepEqual(solve(2, 6).steps.map(step => step.to), [1, 2, 1, 3]);
  assert.equal(solve(2, 5), null);
  assert.equal(solve(4), null);
});

test('레벨 11의 106분 오판을 재현한 지도에서 100분 경로를 실제 견적으로 재생한다', t => {
  let seed = 4;
  t.mock.method(Math, 'random', () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296));
  const original = process.env.ROUTE_GRAPH_MODE;
  delete process.env.ROUTE_GRAPH_MODE;
  t.after(() => {
    if (original !== undefined) process.env.ROUTE_GRAPH_MODE = original;
  });
  const r = E.newRound({ scenario: E.cfg.levels.find(l => l.id === 11) });
  assert.deepEqual([r.opt.time, r.opt.cost], [100, 1550]);
  let cur = r.start, state = { used: 0, rem: 0 }, spent = 0, stamina = 0;
  for (const step of r.opt.steps) {
    const { q } = E.movesFrom(r.graph, cur, state, r.persona, r.event).get(step.to + ':' + step.mode);
    assert.deepEqual([step.from, step.time, step.cost, step.stamina], [cur, q.time, q.cost, q.stam]);
    cur = step.to;
    state = { used: state.used + q.time, rem: q.rem };
    spent += q.cost;
    stamina += q.stam;
  }
  assert.deepEqual([cur, state.used, spent, stamina], [r.dest, 100, 1550, 100]);
  const goals = E.levelGoals(r.opt, r.limit, r.resources, r.maxStamina, r.persona, r.errand);
  assert.equal(E.evalGoals(goals, 'success', state.used, spent, stamina, false).stars, 3);
});

test('최저 비용은 제한 시간·체력 안에서 선택하고 같은 금액이면 빠른 경로를 택한다', () => {
  const g = graph(3, [
    [0, 2, { subway: 2, bus: 5, walk: 9 }],
    [0, 1, { walk: 4 }], [1, 2, { walk: 3 }],
  ]);
  const solve = (maxTime, max = 12, ev) => E.solveOptimal(g, 0, 2, 1550, { max }, {
    objective: 'cost', maxTime, ev,
  });
  assert.deepEqual([solve(9).time, solve(9).cost], [7, 0]);
  assert.equal(solve(7, 7).cost, 0);
  assert.equal(solve(7, 6).cost, 1500);
  assert.equal(solve(6).cost, 1500);
  assert.equal(solve(4).cost, 1550);
  assert.equal(solve(1), null);
  assert.equal(solve(7, 12, { mode: 'walk', at: 4, off: true }).cost, 1500);
});

test('최저 비용 경로도 심부름을 경유하고 환승 할인을 적용한다', () => {
  const g = graph(3, [[0, 2, { walk: 9 }], [0, 1, { subway: 1, bus: 2 }], [1, 2, { bus: 3 }]]);
  const route = E.solveOptimal(g, 0, 2, 1550, null, { objective: 'cost', via: 1, maxTime: 10 });
  assert.equal(route.cost, 1500);
  assert.deepEqual(route.steps.map(step => step.to), [1, 2]);
  assert.equal(route.steps[1].transfer, true);
  const suffix = E.solveOptimal(g, 1, 2, 0, null, {
    initial: { used: 2, rem: E.cfg.transfer.window }, maxTime: route.time,
  });
  assert.equal(suffix.time, route.time - 2);
  assert.equal(suffix.cost, 0);
  assert.equal(E.solveOptimal(g, 1, 2, 0, null, {
    initial: { used: 2, rem: E.cfg.transfer.window }, maxTime: route.time, ev: { mode: 'bus', at: 2, off: true },
  }), null);
});
