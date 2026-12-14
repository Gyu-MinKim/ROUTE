'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const sqlite = process.getBuiltinModule?.('node:sqlite');
const dbTest = sqlite ? test : test.skip;

async function setup(t, beforeOpen) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'route-integrated-'));
  const file = path.join(dir,'game.sqlite');
  const env = { ...process.env };
  Object.assign(process.env, { ROUTE_INFINITY_ENABLED:'1', ROUTE_DB:file,
    ROUTE_ADMIN_TOKEN:randomUUID(), ROUTE_GRAPH_MODE:'classic' });
  delete process.env.ROUTE_INFINITY_ORIGIN;
  let app, server, base;
  async function boot() {
    delete require.cache[require.resolve('../server')];
    app = require('../server');
    server = app.listen(0,'127.0.0.1');
    await once(server,'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  }
  async function close() {
    await new Promise(resolve => server.close(resolve));
    app.locals.store.db.close();
  }
  t.after(async () => {
    if (server?.listening) await close();
    process.env = env;
    fs.rmSync(dir,{recursive:true,force:true});
  });
  if (beforeOpen) beforeOpen(file);
  await boot();
  async function request(url, cookie = '', body, status = 200, options = {}) {
    const headers = { origin:base, cookie, 'content-type':'application/json', ...options.headers };
    const response = await fetch(base + '/api/' + url, {
      method:options.method || (body ? 'POST' : 'GET'),headers,body:JSON.stringify(body)
    });
    const raw = await response.text();
    assert.equal(response.status,status,url + ' ' + raw.slice(0,200));
    const data = response.headers.get('content-type')?.includes('application/json') ? JSON.parse(raw) : raw;
    return { data, cookie:response.headers.get('set-cookie')?.split(';')[0] };
  }
  return { file, dir, get db() { return app.locals.store.db; }, request,
    restart:async () => { await close(); await boot(); } };
}

dbTest('classic, week and INFINITY share ownership, resume and retry safely across restarts',async t => {
  const h = await setup(t);
  const { request } = h;
  const { cookie, data:user } = await request('profile');
  const second = (await request('profile')).cookie;
  assert.match(user.nickname,/-[A-F0-9]{8}$/);
  const start = {startRequestId:randomUUID()};
  const { data:w } = await request('week/start',cookie,start);
  assert.equal((await request('week/start',cookie,start)).data.weekId,w.weekId);
  const body = {mode:'week',weekId:w.weekId,startRequestId:randomUUID()};
  const { data:r } = await request('simulate/start',cookie,body);
  assert.equal((await request('simulate/start',cookie,body)).data.sessionId,r.sessionId);
  await request('simulate/start',cookie,{...body,mode:'endless'},409);
  const [to,mode] = Object.keys(r.quotes)[0].split(':');
  const move = {sessionId:r.sessionId,to:Number(to),mode,actionId:randomUUID(),expectedVersion:r.version};
  const stepped = (await request('simulate/step',cookie,move)).data;
  await request('simulate/step',second,move,404);
  await request('simulate/step','',move,404);
  await request('simulate/step',cookie,{...move,actionId:randomUUID()},409);
  await request('simulate/step',cookie,{...move,to:999},409);
  await h.restart();
  assert.equal((await request('simulate/step',cookie,move)).data.duplicate,true);
  assert.deepEqual((await request('simulate/resume',cookie)).data.state,stepped.state);
  await request('week/resume?weekId='+w.weekId,second,undefined,404);
  const abandon = {sessionId:r.sessionId,actionId:randomUUID(),expectedVersion:1};
  h.db.exec("CREATE TRIGGER stop BEFORE INSERT ON route_results BEGIN SELECT RAISE(ABORT,'fail'); END");
  await request('simulate/giveup',cookie,abandon,503);
  assert.equal((await request('week/resume',cookie)).data.pending,false);
  assert.equal((await request('simulate/resume',cookie)).data.state.version,1);
  h.db.exec('DROP TRIGGER stop');
  await request('simulate/giveup',cookie,abandon);
  assert.equal((await request('simulate/giveup',cookie,abandon)).data.duplicate,true);
  const next = {weekId:w.weekId,actionId:randomUUID()};
  await h.restart();
  assert.equal((await request('week/resume',cookie)).data.pending,true);
  assert.equal((await request('week/next',cookie,next)).data.day,2);
  assert.equal((await request('week/next',cookie,next)).data.day,2);
  assert.equal((await request('profile/history',cookie)).data.rounds.length,1);
  assert.equal((await request('profile',second)).data.classic.modes.length,0);
  const before = await request('infinity/bootstrap',cookie);
  assert.equal(before.cookie,undefined);
  await request('profile/import',cookie,{levelStars:{1:3,2:2}});
  await request('profile/import',cookie,{levelStars:{1:1}});
  await request('profile/import',cookie,{levelStars:{1:12}},400);
  assert.deepEqual((await request('profile',cookie)).data.classic.levelStars,{1:3,2:2});
  const tutorial = {eventId:randomUUID(),mode:'infinity',outcome:'completed'};
  await request('profile/tutorial',cookie,tutorial);
  assert.equal((await request('profile/tutorial',cookie,tutorial)).data.duplicate,true);
  await request('admin/stats',cookie,undefined,404);
  const auth = {headers:{authorization:'Bearer '+process.env.ROUTE_ADMIN_TOKEN}};
  const stats = (await request('admin/stats','',undefined,200,auth)).data;
  assert.equal(stats.tutorial[0].events,1);
  assert.match((await request('admin/export/tutorial.csv','',undefined,200,auth)).data,/completed/);
  await request('admin/export/guests.csv','',undefined,404,auth);
  await request('profile',cookie,{confirm:'DELETE'},204,{method:'DELETE'});
  assert.equal((await request('profile',cookie)).data.classic.weekId,null);
  assert.equal(h.db.prepare('SELECT count(*) AS n FROM route_sessions').get().n,0);
});

dbTest('KST daily runs use one seed, coexist with normal saves and rank one score per guest',async t => {
  const h = await setup(t);
  const {request} = h;
  const {koreaDay} = require('../lib/db/challenges');
  assert.equal(koreaDay(Date.parse('2026-06-01T14:59:59Z')),'2026-06-01');
  assert.equal(koreaDay(Date.parse('2026-06-01T15:00:00Z')),'2026-06-02');
  const a = (await request('infinity/bootstrap')).cookie;
  const b = (await request('profile')).cookie;
  const start = async cookie => (await request('infinity/daily/runs',cookie,{startRequestId:randomUUID()})).data;
  const normal = (await request('infinity/runs',a,{startRequestId:randomUUID()})).data;
  const first = await start(a), second = await start(b);
  assert.equal(first.challengeDay,koreaDay());
  assert.notEqual(normal.runId,first.runId);
  assert.equal((await start(a)).runId,first.runId);
  assert.equal((await request('infinity/bootstrap',a)).data.currentRunId,normal.runId);
  assert.equal((await request('infinity/daily',a)).data.currentRunId,first.runId);
  assert.equal(h.db.prepare("SELECT count(DISTINCT snapshot_json->>'seed') AS n FROM infinity_runs WHERE challenge_day!=''").get().n,1);
  await request('infinity/daily/runs',b,{startRequestId:randomUUID(),seed:'fake'},400);
  await request('infinity/leaderboard?day=2026-02-30',a,undefined,400);
  const act = async (run,cookie,verb,extra={}) => (await request('infinity/runs/'+run.runId+'/'+verb,cookie,
    {actionId:randomUUID(),expectedVersion:run.version,...extra})).data;
  async function play(run,cookie) {
    for (let edgeId=0;edgeId<3;edgeId++) {
      run = await act(run,cookie,'move',{edgeId,to:edgeId+1,mode:'subway'});
    }
    return run;
  }
  const reward = await play(first,a);
  const otherReward = await play(second,b);
  assert.deepEqual(reward.pendingReward,otherReward.pendingReward);
  const moved = await act(reward,a,'reward',{rewardId:reward.pendingReward[0].id});
  await act(moved,a,'abandon');
  await play(await start(a),a);
  await h.restart();
  const board = (await request('infinity/leaderboard?day=today',a)).data;
  assert.equal(board.total,2);
  assert.equal(board.me.rank,1);
  assert.equal(board.entries[1].rank,1);
  assert.equal(board.me.completedStages,1);
  assert.equal((await request('infinity/leaderboard',a)).data.total,0);
  assert.equal(JSON.stringify(board).includes(first.runId),false);
  const stats = require('../lib/db/analytics').statistics(h.db);
  assert.equal(stats.rewards.reduce((sum,r) => sum + r.selected,0),1);
  assert.equal(stats.stages[0].clears,3);
  const now=Date.now();
  t.mock.method(Date,'now',()=>now+86400000);
  await request('infinity/runs/'+otherReward.runId+'/abandon',b,
    {actionId:randomUUID(),expectedVersion:otherReward.version},409);
  assert.notEqual((await start(b)).challengeDay,first.challengeDay);
  assert.equal(h.db.prepare('SELECT count(DISTINCT guest_id) AS n FROM infinity_journal').get().n,2);
  await request('profile',a,{confirm:'DELETE'},204,{method:'DELETE'});
  assert.equal(h.db.prepare('SELECT count(DISTINCT guest_id) AS n FROM infinity_journal').get().n,1);
  assert.ok((await request('infinity/journal',b)).data.groups[0].entries[0].found);
  assert.equal(h.db.prepare('PRAGMA foreign_key_check').all().length,0);
});

dbTest('old INFINITY cookie and single-run index migrate without losing a save', async t => {
  const token = 'a'.repeat(64);
  let id;
  const h = await setup(t,file => {
    const store = require('../lib/infinity/store').open(file);
    id = store.create(store.guest(token,true),randomUUID()).run.runId;
    store.db.exec(`DROP INDEX one_active_by_day; DROP INDEX scores;
      ALTER TABLE infinity_runs DROP COLUMN challenge_day;
      CREATE UNIQUE INDEX one_active ON infinity_runs(guest_id) WHERE status IN ('PLAYING','REWARD');`);
    store.db.close();
  });
  const fresh = (await h.request('profile')).cookie;
  const {data:round} = await h.request('simulate/start',fresh,{mode:'level',levelId:1});
  const linked = await h.request('infinity/bootstrap',fresh+'; ri='+token);
  assert.equal(linked.data.currentRunId,id);
  assert.equal((await h.request('simulate/resume',linked.cookie)).data.state.sessionId,round.sessionId);
  await h.request('infinity/daily/runs',linked.cookie,{startRequestId:randomUUID()});
  assert.equal(h.db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
});

dbTest('legacy history imports once, finished rounds keep stars and a live WAL can be restored', async t => {
  const h = await setup(t);
  const {request} = h;
  const {cookie} = await request('profile');
  const {data:round} = await request('simulate/start',cookie,{mode:'level',levelId:1});
  const session = h.db.prepare('SELECT snapshot FROM route_sessions WHERE id=?').get(round.sessionId);
  const {init} = JSON.parse(session.snapshot);
  let last;
  for (const {to,mode} of init.opt.steps) {
    last = (await request('simulate/step',cookie,{sessionId:round.sessionId,to,mode})).data;
  }
  assert.equal(last.result.status,'success');
  const profile = (await request('profile',cookie)).data;
  assert.ok(profile.achievements.includes('FIRST_ARRIVAL'));
  assert.equal(profile.classic.levelStars[1],last.result.stars);
  const backup = path.join(h.dir,'backup.sqlite');
  const restored = path.join(h.dir,'restored.sqlite');
  const tool = path.resolve(__dirname,'../tools/route-db.cjs');
  const command = (...args) => execFileSync(process.execPath,[tool,...args],{stdio:'pipe'});
  command('backup',h.file,backup);
  command('restore',backup,restored);
  assert.throws(() => command('restore',backup,restored));
  const copy = new sqlite.DatabaseSync(restored);
  try {
    assert.equal(copy.prepare('SELECT count(*) AS n FROM route_results WHERE guest_id IS NOT NULL').get().n,1);
    assert.equal(JSON.parse(copy.prepare('SELECT snapshot FROM route_sessions').get().snapshot).status,'success');
  } finally { copy.close(); }
  const retry = (await request('simulate/retry',cookie,{sessionId:round.sessionId})).data;
  assert.deepEqual(retry.edges,round.edges);
  assert.equal(retry.version,0);
  assert.equal((await request('profile/history',cookie)).data.rounds.length,1);

  const store = require('../lib/infinity/store').open(':memory:');
  try {
    const {classicStore} = require('../lib/db/classic');
    const legacy = () => [{mode:'endless',round:3,status:'success'}];
    classicStore(store,legacy,5);
    const classic = classicStore(store,legacy,5);
    assert.deepEqual(classic.history(),legacy());
    assert.equal(store.db.prepare('SELECT guest_id FROM route_results').get().guest_id,null);
  } finally { store.db.close(); }
});

dbTest('단계별 힌트는 완주 가능했던 마지막 지점을 찾고 재시작·중복 요청에도 한 번씩만 열린다', async t => {
  const E = require('../lib/engine');
  const nodes = ['출발역', '갈림역', '막다른역', '도착역'].map((name,id) => ({ name,id }));
  const adj = nodes.map(() => []);
  const edges = [[0,3,{subway:2}], [0,1,{walk:3}], [1,3,{bus:2,walk:4}], [1,2,{walk:7}]]
    .map(([a,b,opts],id) => {
      const edge = { id, a, b, opts };
      adj[a].push(edge);
      adj[b].push(edge);
      return edge;
    });
  const graph = { nodes, adj, edges };
  const opt = E.solveOptimal(graph,0,3,1550);
  t.mock.method(E,'newRound', () => ({
    graph, start:0, dest:3, limit:8, resources:1550, opt, persona:null, maxStamina:0,
  }));
  const generate = t.mock.method(require('../lib/llm'),'generateFeedback',async () => {
    throw Error('unexpected generation');
  });
  const h = await setup(t);
  const { request } = h;
  const { cookie } = await request('profile');
  const start = { hintPolicy:'staged', startRequestId:randomUUID() };
  await request('simulate/start',cookie,{hintPolicy:'invalid'},400);
  let { data:state } = await request('simulate/start',cookie,start);
  await request('simulate/start',cookie,{startRequestId:start.startRequestId},409);
  const post = async (url,body = {}) => (await request(url,cookie,{sessionId:state.sessionId,...body})).data;
  const retry = async () => {
    const body = {startRequestId:randomUUID(),hintPolicy:'immediate',failures:99};
    const next = await post('simulate/retry',body);
    assert.equal((await post('simulate/retry',body)).sessionId,next.sessionId);
    return next;
  };
  for (let count = 1; count <= 3; count++) {
    assert.equal(state.guidance.failures,count - 1);
    assert.equal(state.guidance.unlocked,false);
    const move = await post('simulate/step',{to:1,mode:'walk'});
    assert.equal(move.result,null);
    const action = {to:2,mode:'walk',expectedVersion:1,actionId:randomUUID()};
    const failed = await post('simulate/step',action);
    assert.equal(failed.state.guidance.failures,count);
    assert.equal(failed.state.guidance.unlocked,count === 3);
    const duplicate = await post('simulate/step',action);
    assert.deepEqual(duplicate,{...failed,duplicate:true});
    if (count === 1) await h.restart();
    const restored = await request('simulate/resume?sessionId=' + state.sessionId,cookie);
    assert.deepEqual(restored.data,failed);
    const r = failed.result;
    assert.equal(r.status,'fail');
    if (count < 3) {
      assert.equal(r.optimal,null);
      assert.equal(r.cheapest,null);
      assert.deepEqual(r.hintDetail,{index:1,from:1,...(count === 2 ? {mode:'bus'} : {})});
      assert.match(r.hint,/갈림역/);
      assert.match(r.reason,/제한 시간/);
      const coach = await post('feedback');
      assert.equal(coach.source,'fallback');
      assert.equal(coach.feedback.tip,r.hint);
      assert.doesNotMatch(JSON.stringify(coach),/도착역|지하철/);
      if (count === 1) {
        assert.match(r.hint,/시간 5분/);
        assert.doesNotMatch(r.hint,/버스/);
      }
      else assert.match(r.hint,/버스/);
      assert.equal(generate.mock.callCount(),0);
    } else {
      assert.deepEqual(r.optimal,opt);
      assert.deepEqual([r.cheapest.time,r.cheapest.cost],[7,0]);
    }
    state = await retry();
  }
  assert.equal(state.guidance.unlocked,true);
  const saved = (await request('profile/history',cookie)).data.rounds;
  assert.deepEqual(saved.map(r => r.guidance.failures),[3,2,1]);

  state = (await request('simulate/start',cookie,{hintPolicy:'staged'})).data;
  assert.equal(state.guidance.failures,0);
  const success = await post('simulate/step',{mode:'subway',to:3});
  assert.equal(success.state.guidance.unlocked,true);
  assert.equal(success.result.grade,'A+');
  assert.deepEqual(success.result.optimal,opt);
  state = await retry();
  const replay = await post('simulate/giveup');
  assert.deepEqual(replay.result.cheapest,success.result.cheapest);
  state = await retry();
  let completed;
  for (const {to,mode} of replay.result.cheapest.steps)
    completed = await post('simulate/step',{to,mode});
  assert.equal(completed.result.status,'success');
  assert.equal(completed.result.usedRes,0);
  assert.equal(completed.result.usedTime,7);
  assert.equal(completed.result.efficiency,29);
  state = (await request('simulate/start',cookie,{hintPolicy:'staged'})).data;
  const given = await post('simulate/giveup');
  assert.equal(given.state.guidance.failures,1);
  assert.equal(given.result.optimal,null);
  assert.deepEqual(given.result.hintDetail,{index:0,from:0});
  state = (await request('simulate/start',cookie,{})).data;
  assert.deepEqual((await post('simulate/giveup')).result.optimal,opt);
});

dbTest('기존 무한 모드는 30 이후에도 연속 완주하고 라운드 번호를 그대로 저장한다', async t => {
  const h = await setup(t);
  const {request} = h;
  const {cookie} = await request('profile');
  const start = (round, status = 200) => request('simulate/start',cookie,{mode:'endless',round},status);
  for (const value of [0,-1,1.5,null,false,[],{},'3x',Number.MAX_SAFE_INTEGER+1]) {
    assert.equal((await start(value,400)).data.error,'invalid_round');
  }
  for (const round of [30,31,32]) {
    let {data:state} = await start(round);
    assert.equal(state.round,round);
    const row = h.db.prepare('SELECT snapshot FROM route_sessions WHERE id=?').get(state.sessionId);
    let result;
    for (const {to,mode} of JSON.parse(row.snapshot).init.opt.steps) {
      ({state,result} = (await request('simulate/step',cookie,{
        sessionId:state.sessionId,to,mode,expectedVersion:state.version,actionId:randomUUID()
      })).data);
    }
    assert.equal(result.status,'success');
    assert.equal(state.round,round);
  }
  await h.restart();
  assert.equal((await request('profile',cookie)).data.classic.modes[0].bestRound,32);
  assert.deepEqual((await request('profile/history',cookie)).data.rounds.map(r=>r.round),[32,31,30]);
  assert.equal((await start('1000')).data.round,1000);
});

dbTest('한국 자정에 진행 및 보상 대기 일일 도전만 만료하고 확정 점수와 일반 도전을 보존한다', async t => {
  const h = await setup(t);
  const {request} = h;
  const midnight = Date.parse('2026-12-14T00:00:00+09:00');
  let now = midnight - 1;
  t.mock.method(Date,'now',()=>now);
  const a = (await request('profile')).cookie;
  const b = (await request('profile')).cookie;
  const start = async (cookie,daily=true) =>
    (await request('infinity/'+(daily?'daily/':'')+'runs',cookie,{startRequestId:randomUUID()})).data;
  const path = run => 'infinity/runs/'+run.runId;
  const normal = await start(a,false);
  const quit = await start(a);
  await request(path(quit)+'/abandon',a,{expectedVersion:0,actionId:randomUUID()});
  const active = await start(a);
  let pending = await start(b), lastAction;
  for (let edgeId=0;edgeId<3;edgeId++) {
    lastAction = {expectedVersion:pending.version,actionId:randomUUID(),edgeId,to:edgeId+1,mode:'subway'};
    pending = (await request(path(pending)+'/move',b,lastAction)).data;
  }
  const history = async (cookie,run) =>
    (await request('profile/history',cookie)).data.runs.find(row=>row.runId===run.runId);
  assert.equal((await history(a,active)).status,'PLAYING');
  assert.equal((await history(b,pending)).status,'REWARD');
  assert.equal((await history(b,pending)).expired,false);
  const before = (await request('infinity/leaderboard?day=today',b)).data;
  assert.equal(before.me.completedStages,1);
  now = midnight;
  await h.restart();
  for (const [cookie,run] of [[a,active],[b,pending]]) {
    const detail = (await request(path(run),cookie)).data;
    for (const entry of [detail,await history(cookie,run)]) {
      assert.equal(entry.status,'EXPIRED');
      assert.equal(entry.expired,true);
      assert.equal(entry.endCode,'CHALLENGE_EXPIRED');
      assert.equal(entry.completedStages,run.completedStages);
    }
    assert.equal(detail.version,run.version);
    assert.deepEqual(detail.moves,[]);
    assert.equal(detail.pendingReward,null);
    assert.equal(detail.nextStagePreview,null);
    assert.equal((await request('infinity/daily',cookie)).data.currentRunId,null);
    assert.equal((await request('profile',cookie)).data.infinity.dailyRunId,null);
    const failure = await request(path(run)+'/abandon',cookie,{expectedVersion:run.version,actionId:randomUUID()},409);
    assert.equal(failure.data.error,'CHALLENGE_EXPIRED');
  }
  const duplicate = (await request(path(pending)+'/move',b,lastAction)).data;
  assert.equal(duplicate.duplicate,true);
  assert.equal(duplicate.status,'EXPIRED');
  assert.equal((await history(a,normal)).status,'PLAYING');
  assert.equal((await history(a,quit)).status,'ABANDONED');
  assert.equal((await request(path(quit),a)).data.expired,false);
  assert.deepEqual((await request('infinity/leaderboard?day=2026-12-13',b)).data,before);
  assert.equal((await request('infinity/leaderboard?day=today',b)).data.total,0);
  assert.equal((await start(b)).challengeDay,'2026-12-14');
});
