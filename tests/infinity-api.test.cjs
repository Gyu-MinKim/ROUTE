'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {randomUUID:id}=require('node:crypto');
const {mkdtempSync}=require('node:fs');
const {join}=require('node:path');
const express=require('express');
const {generate}=require('../lib/infinity/generator');
const {solve}=require('../lib/infinity/solver');
const supported=process.getBuiltinModule?.('node:sqlite');
const dbTest=supported?test:test.skip;
async function setup(t,build,defaultVersion,fixedSeed) {
  const file=join(mkdtempSync(join(require('os').tmpdir(),'route-')),'test.sqlite');
  let server,url,store;
  async function close() {
    await new Promise(resolve=>server.close(resolve));
    store.db.close();
  }
  async function boot() {
    store=require('../lib/infinity/store').open(file,build,undefined,(seed,make,profile,v)=>
      require('../lib/infinity/run').start(seed??fixedSeed,make,profile,v??defaultVersion));
    const app=express().use('/api/infinity',require('../lib/infinity/router').router(store));
    server=app.listen(0,'127.0.0.1');
    await new Promise((resolve,reject)=>server.once('listening',resolve).once('error',reject));
    url='http://127.0.0.1:'+server.address().port;
  }
  await boot();
  t.after(close);
  async function request(path,body,status=200,cookie='',origin=url) {
    const res=await fetch(url+'/api/infinity/'+path,{method:body?'POST':'GET',
      headers:{cookie,origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const data=await res.json();
    assert.equal(res.status,status,JSON.stringify(data.error));
    assert.equal(res.headers.get('cache-control'),'no-store');
    return {data,header:res.headers.get('set-cookie')};
  }
  const {header}=await request('bootstrap');
  assert.match(header,/HttpOnly.*SameSite=Strict/);
  const cookie=header.split(';')[0];
  const api=async(path,body,status,token=cookie,origin)=>(await request(path,body,status,token,origin)).data;
  return {api,request,get db(){return store.db;},restart:async()=>{await close();await boot();}};
}
const action=(expectedVersion,data={})=>({expectedVersion,actionId:id(),...data});
const openingStep=i=>[
  {edgeId:5,to:4,mode:'subway'},
  {edgeId:11,to:0,mode:'bus'},
  {edgeId:0,to:1,mode:'subway'}
][i];
const rail=i=>({edgeId:i,to:i+1,mode:'subway'});
dbTest('ownership, strict schema, origin, phase, race and idempotency',async t=>{
  const {api,request}=await setup(t);
  const body={startRequestId:id()};
  await api('runs',{...body,seed:'spoof'},400);
  await api('runs',body,400,undefined,'https://wrong.invalid');
  const r=await api('runs',body),p='runs/'+r.runId;
  assert.equal(r.seed,undefined);
  assert.equal(r.witness,undefined);
  assert.equal((await api('runs',body)).duplicate,true);
  assert.equal((await api('runs',{startRequestId:id()})).runId,r.runId);
  const other=(await request('bootstrap')).header.split(';')[0];
  await api(p,null,404,other);
  await api(p+'/move',action(0,openingStep(0)),404,other);
  await api(p+'/retire',action(0),409);
  for (const extra of [{money:1},{stamina:1},{traits:[]},{stage:5}]) await api(p+'/move',action(0,{...openingStep(0),...extra}),400);
  await api(p+'/move',action(0,openingStep(1)),400);
  const first=action(0,openingStep(0));
  const moved=await api(p+'/move',first);
  assert.equal(moved.resources.money,2650);
  assert.equal((await api(p+'/move',first)).duplicate,true);
  assert.equal((await api(p+'/move',{...first,mode:'walk'},409)).error,'ACTION_ID_CONFLICT');
  const race=await Promise.allSettled([1,2].map(()=>api(p+'/move',action(1,openingStep(1)))));
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  assert.match(race.find(x=>x.reason).reason.message,/STALE_VERSION/);
  assert.equal((await api(p)).version,2);
  await api(p+'/abandon',action(2));
  await api(p+'/move',action(3,openingStep(2)),409);
  assert.equal((await api('history')).history[0].status,'ABANDONED');
  assert.equal((await api('runs',body)).status,'ABANDONED');
});
dbTest('T15 V01 API witness replay, write and generation failures, WAL reopen, reward race, retirement',async t=>{
  let fail=false;
  const h=await setup(t,(seed,stage)=>{
    if(fail) throw Object.assign(Error('GENERATION_UNAVAILABLE'),{status:503});
    return generate(seed,stage);
  },2,'2');
  const {api}=h;
  let r=await api('runs',{startRequestId:id()});
  const p='runs/'+r.runId;
  for(let stage=1;stage<=5;stage++){
    const saved=JSON.parse(h.db.prepare('SELECT snapshot_json FROM infinity_runs').get().snapshot_json);
    const sol=solve(saved.context,saved.state);
    for(const a of sol.path) {
      const body=action(r.version,a);
      if (stage===1 && a.to===3) {
        fail=true;
        assert.equal((await api(p+'/move',body,503)).error,'GENERATION_UNAVAILABLE');
        fail=false;
        h.db.exec("CREATE TRIGGER fail BEFORE INSERT ON infinity_stage_results BEGIN SELECT RAISE(ABORT,'test'); END");
        await api(p+'/move',body,503);
        h.db.exec('DROP TRIGGER fail');
        assert.deepEqual(await api(p),withoutDuplicate(r));
      }
      const quote=r.moves.find(x=>x.to===a.to && x.mode===a.mode);
      const before=r.resources;
      r=await api(p+'/move',body);
      assert.equal(r.resources.used,before.used+quote.time);
      assert.equal(r.resources.money,before.money-quote.cost+(r.status==='REWARD'?r.lastResult.gained:0));
      assert.equal(r.resources.stamina,before.stamina-quote.stamina+(r.status==='REWARD'?r.lastResult.healed:0));
      if (stage===1 && a.to===1) {await h.restart();assert.equal((await api('bootstrap')).currentRunId,r.runId);}
    }
    assert.equal(r.status,'REWARD');
    assert.equal(r.lastResult.used,sol.state.used);
    await h.restart();
    assert.deepEqual(await api(p),withoutDuplicate(r));
    if(stage===5) {r=await api(p+'/retire',action(r.version));break;}
    await api(p+'/reward',action(r.version,{rewardId:'FAKE'}),400);
    const body=action(r.version,{rewardId:r.pendingReward[0].id,...(r.risk||r.missionOffers?{missionOfferId:"STANDARD"}:{})});
    r=await api(p+'/reward',body);
    assert.equal((await api(p+'/reward',body)).duplicate,true);
    await api(p+'/reward',{...body,actionId:id()},409);
    assert.equal(r.stage,stage+1);
  }
  await h.restart();
  assert.equal((await api(p)).status,'RETIRED');
  assert.equal((await api('history')).best.completedStages,5);
  assert.equal(h.db.prepare('SELECT count(*) AS n FROM infinity_stage_results').get().n,5);
});
function withoutDuplicate({duplicate,...r}) {return r;}
dbTest('T22 identical contract on restart, conflicts and one payout',async t=>{
  const h=await setup(t,generate,2,'2');
  const {api}=h;
  let r=await api('runs',{startRequestId:id()});
  const p='runs/'+r.runId;
  for (let i=1;i<=4;i++) {
    const {context,state}=JSON.parse(h.db.prepare('SELECT snapshot_json FROM infinity_runs').get().snapshot_json);
    for (const a of solve(context,state).path) r=await api(p+'/move',action(r.version,a));
    const body=action(r.version,{rewardId:r.pendingReward[0].id});
    if (i===4) {
      assert.equal(r.lastResult.payout,2800);
      assert.equal(r.lastResult.order,true);
      assert.equal(r.lastResult.bonus,900+(context.traits.includes('CONTRACT')?600:0));
      break;
    }
    if (i===3) {
      await h.restart();
      assert.equal(r.missionOffers.length,2);
      assert.deepEqual(await api(p),withoutDuplicate(r));
      await api(p+'/reward',body,400);
      await api(p+'/reward',{...body,missionOfferId:'FAKE'},400);
      body.missionOfferId='RISK';
    }
    r=await api(p+'/reward',body);
    if (i===3) {
      const other={...body,missionOfferId:'STANDARD'};
      assert.equal((await api(p+'/reward',other,409)).error,'ACTION_ID_CONFLICT');
      assert.equal((await api(p+'/reward',{...other,actionId:id()},409)).error,'STALE_VERSION');
      assert.equal((await api(p+'/reward',body)).duplicate,true);
      assert.equal(r.mission.missionTemplateId,'RISK');
    }
  }
});
dbTest('T24 LOCAL_GUIDE offline fixture reaches API only via test server injection',async t=>{
  const {fixture}=require('../tools/infinity-parts.cjs');
  const {api}=await setup(t,(_,stage)=>({context:fixture({...generate('2',stage).context,optionalVia:1,dest:10},['LOCAL_GUIDE'])}),2,'2');
  const r=await api('runs',{startRequestId:id()});
  const p='runs/'+r.runId+'/move';
  const at=await api(p,action(0,rail(0)));
  assert.equal(at.moves.find(x=>x.edgeId===22).time,7);
  const end=await api(p,action(1,{edgeId:22,to:10,mode:'walk'}));
  assert.equal(end.lastResult.used,12);
});
dbTest('isolated practice D2 / D4, same map and deadline, no save or cookie overlap',async()=>{
  const {practice}=require('../tools/infinity-practice.cjs');
  let map;
  for(const name of ['control','money','stamina','build1','build2']) {
    const {app,store}=practice(name);
    const server=app.listen(0,'127.0.0.1');
    await new Promise((resolve,reject)=>server.once('listening',resolve).once('error',reject));
    try {
      const origin='http://127.0.0.1:'+server.address().port;
      assert.match(await (await fetch(origin)).text(),/연습 전용/);
      const base=origin+'/api/infinity';
      const cookie=(await fetch(base+'/bootstrap')).headers.get('set-cookie').split(';')[0];
      assert.ok(cookie.startsWith('ri_practice_'+name+'='));
      const res=await fetch(base+'/runs',{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},
        body:JSON.stringify({startRequestId:id()})});
      const r=await res.json();
      map??=r.mission;
      assert.deepEqual(r.mission,map);
      if (name==='money') assert.ok(r.moves.every(m=>m.mode==='walk'));
      if (name==='stamina') assert.ok(r.moves.every(m=>m.mode!=='walk'));
      if (name==='build2') assert.ok(r.moves.some(m=>m.edgeId===20));
    } finally {
      await new Promise(resolve=>server.close(resolve));
      store.db.close();
    }
  }
});
dbTest('per guest rate limiting, bounded JSON, no token in public view',async t=>{
  const {api}=await setup(t);
  await api('runs',{startRequestId:'a'.repeat(2500)},400);
  const startRequestId=id();
  for(let n=0;n<20;n++) {
    const r=await api('runs',{startRequestId});
    assert.equal(r.token_hash,undefined);
    assert.equal(r.guest_id,undefined);
    assert.equal(r.duplicate,n!==0);
  }
  assert.equal((await api('runs',{startRequestId},429)).error,'RATE_LIMITED');
});
dbTest('20 concurrent independent guest saves, repeated actions and closeout',async t=>{
  const {request,db}=await setup(t);
  const begin=performance.now();
  const saves=await Promise.all(Array.from({length:20},async()=>{
    const cookie=(await request('bootstrap')).header.split(';')[0];
    const {data}=await request('runs',{startRequestId:id()},200,cookie);
    const path='runs/'+data.runId;
    for(let i=0;i<3;i++) {
      const body=action(i,openingStep(i));
      const results=await Promise.all([1,2].map(()=>request(path+'/move',body,200,cookie)));
      assert.equal(results.filter(x=>x.data.duplicate).length,1);
    }
    assert.equal((await request(path+'/abandon',action(3),200,cookie)).data.completedStages,1);
    return data.runId;
  }));
  assert.equal(new Set(saves).size,20);
  assert.equal(db.prepare('SELECT count(*) AS n FROM infinity_stage_results').get().n,20);
  console.log('20 guests wall ms',performance.now()-begin,'process peak KiB',process.resourceUsage().maxRSS);
});

dbTest('완주 불가능한 이동은 한 번만 실패 처리되고 재시작 뒤에도 종료 상태를 유지한다',async t=>{
  const h=await setup(t);
  const {api}=h;
  const opened=await api('runs',{startRequestId:id()});
  const path='runs/'+opened.runId;
  const walk=to=>({edgeId:5,to,mode:'walk'});
  const out=await api(path+'/move',action(0,walk(4)));
  assert.equal(out.status,'PLAYING');
  const back=action(out.version,walk(5));
  const end=await api(path+'/move',back);
  assert.equal(end.status,'FAILED');
  assert.equal(end.endCode,'NO_PATH');
  assert.equal(end.resources.used,22);
  assert.equal(end.path.length,2);
  assert.equal(end.completedStages,0);
  assert.deepEqual(end.moves,[]);
  await h.restart();
  assert.deepEqual(await api(path),withoutDuplicate(end));
  assert.equal((await api('bootstrap')).currentRunId,null);
  const record=(await api('history')).history[0];
  assert.equal(record.status,'FAILED');
  assert.equal(record.endCode,'NO_PATH');
  const duplicate=await api(path+'/move',back);
  assert.deepEqual(duplicate,{...end,duplicate:true});
  for (const [type,fields] of [['move',walk(4)],['reward',{rewardId:'CASH'}],['abandon',{}],['retire',{}]]) {
    assert.equal((await api(path+'/'+type,action(end.version,fields),409)).error,'INVALID_PHASE');
  }
  assert.equal(h.db.prepare('SELECT count(*) AS n FROM infinity_actions').get().n,2);
  assert.equal(h.db.prepare('SELECT count(*) AS n FROM infinity_stage_results').get().n,0);
  assert.notEqual((await api('runs',{startRequestId:id()})).runId,opened.runId);
});

function storedRun(h,runId) {
  return JSON.parse(h.db.prepare('SELECT snapshot_json FROM infinity_runs WHERE id=?').get(runId).snapshot_json);
}
async function clearStage(h,run,optional=false,cookie) {
  const saved=storedRun(h,run.runId);
  const proof=solve(saved.context,saved.state,{optional});
  assert.ok(proof.state);
  for(const a of proof.path) run=await h.api('runs/'+run.runId+(a.offerId?'/service':'/move'),action(run.version,a),200,cookie);
  assert.equal(run.status,'REWARD');
  return run;
}
const pickReward=r=>({rewardId:r.pendingReward[0].id,...(r.missionOffers?{missionOfferId:'STANDARD'}:{})});

dbTest('탐험 경유 후 완주로 얻은 구조권은 DB 복원과 중복 요청에도 한 번만 작동한다',async t=>{
  // Fix both board and reward stream. A random SHORTCUT can make this detour survivable.
  const h=await setup(t,generate,2,'abc');
  const {api}=h;
  let r=await api('runs',{startRequestId:id()});
  const path='runs/'+r.runId;
  r=await clearStage(h,r);
  await api(path+'/reward',action(r.version,{...pickReward(r),districtId:'mountain'}),400);
  r=await api(path+'/reward',action(r.version,pickReward(r)));
  assert.equal(r.mission.exploration.node,r.mission.optionalVia);
  const saved=storedRun(h,r.runId);
  const proof=solve(saved.context,saved.state,{optional:true});
  let visited=false;
  for(const a of proof.path) {
    r=await api(path+'/move',action(r.version,a));
    if(r.status==='PLAYING' && r.resources.explored) {
      assert.equal(r.rescue.available,false);
      visited=true;
    }
  }
  assert.equal(visited,true);
  assert.equal(r.lastResult.rescueEarned,true);
  assert.equal(r.rescue.earnedAt,2);
  assert.equal(r.nextStagePreview.exploration,null);
  r=await api(path+'/reward',action(r.version,pickReward(r)));
  const before=r;
  assert.equal(r.rescue.available,true);
  await h.restart();
  const walk=r.moves.find(m=>m.mode==='walk');
  const pair=[{edgeId:walk.edgeId,mode:walk.mode,to:walk.to},{edgeId:walk.edgeId,mode:walk.mode,to:r.resources.node}];
  let last;
  for (const move of pair) {
    last=action(r.version,move);
    r=await api(path+'/move',last);
  }
  assert.equal(r.status,'PLAYING');
  assert.equal(r.lastRescue.stage,3);
  assert.match(r.lastRescue.message,/구조권/);
  assert.deepEqual(r.rescue,{available:false,used:true,earnedAt:2,usedAt:3});
  for(const field of ['path','resources','mission','map','traits','completedStages','totalUsedTime','lastResult'])
    assert.deepEqual(r[field],before[field],field);
  await h.restart();
  assert.deepEqual(await api(path),withoutDuplicate(r));
  assert.deepEqual(await api(path+'/move',last),{...r,duplicate:true});
  for(const move of pair) r=await api(path+'/move',action(r.version,move));
  assert.equal(r.status,'FAILED');
  assert.equal(r.lastRescue,null);
  assert.equal(r.completedStages,2);
  assert.equal(h.db.prepare('SELECT count(*) n FROM infinity_stage_results').get().n,2);
  const fresh=await api('runs',{startRequestId:id()});
  assert.equal(fresh.stage,1);
  assert.equal(fresh.rescue.earnedAt,null);
});

dbTest('일일 도전의 지구 예고는 공통이고 선택과 생략·중복·충돌·만료가 저장 규칙을 따른다',async t=>{
  const h=await setup(t);
  const {api}=h;
  const cookies=await Promise.all([1,2].map(async()=> (await h.request('bootstrap')).header.split(';')[0]));
  const offers=[];
  for(const token of cookies) {
    let r=await api('daily/runs',{startRequestId:id()},200,token);
    for(let stage=1;stage<=5;stage++) {
      r=await clearStage(h,r,false,token);
      if(stage<5) r=await api('runs/'+r.runId+'/reward',action(r.version,pickReward(r)),200,token);
    }
    offers.push(r);
  }
  const [r,s]=offers;
  assert.deepEqual(r.districtOffers,s.districtOffers);
  assert.equal(r.districtOffers.length,r.secretUsed?5:4);
  assert.equal(r.districtOffers.some(d=>d.id==='canal'),true);
  assert.equal(r.districtOffers.some(d=>d.id==='underground'),r.secretUsed);
  const path='runs/'+r.runId;
  await h.restart();
  assert.deepEqual(await api(path,null,200,cookies[0]),withoutDuplicate(r));
  const other=r.districtOffers[1];
  const body=action(r.version,{...pickReward(r),districtId:other.id});
  for (const districtId of ['central','bogus',null,42]) {
    assert.equal((await api(path+'/reward',{...body,districtId},400,cookies[0])).error,'INVALID_INPUT');
  }
  const chosen=await api(path+'/reward',body,200,cookies[0]);
  assert.deepEqual(chosen.mission,other.preview);
  assert.equal(chosen.districtOffers,null);
  assert.equal((await api(path+'/reward',body,200,cookies[0])).duplicate,true);
  assert.equal((await api(path+'/reward',{...body,districtId:r.districtOffers[0].id},409,cookies[0])).error,'ACTION_ID_CONFLICT');
  const next=await api('runs/'+s.runId+'/reward',action(s.version,pickReward(s)),200,cookies[1]);
  assert.deepEqual(next.mission,s.districtOffers[0].preview);
  assert.equal(h.db.prepare('SELECT district_id FROM reward_choices WHERE run_id=? AND stage=5').get(r.runId).district_id,other.id);
  await h.restart();
  assert.deepEqual(await api(path,null,200,cookies[0]),withoutDuplicate(chosen));
  const now=Date.now();
  t.mock.method(Date,'now',()=>now+86400000);
  assert.equal((await api(path,null,200,cookies[0])).status,'EXPIRED');
  assert.equal((await api(path+'/reward',{...body,actionId:id()},409,cookies[0])).error,'CHALLENGE_EXPIRED');
});

dbTest('v1 일일 도전과 구버전 보상 선택 테이블을 보존하며 v3 일반 도전을 별도로 시작한다',async t=>{
  const h=await setup(t);
  const {legacyHash}=require('../lib/infinity/catalog');
  const day=require('../lib/db/challenges').koreaDay();
  h.db.prepare('INSERT INTO daily_challenges VALUES(?,?,?,?,?)').run(day,'legacy','base',1,legacyHash);
  h.db.exec('ALTER TABLE reward_choices DROP COLUMN district_id');
  await h.restart();
  const {api}=h;
  let r=await api('daily/runs',{startRequestId:id()});
  assert.equal(r.rulesetVersion,1);
  assert.equal(r.serviceLog,undefined);
  assert.equal(r.rescue,null);
  r=await clearStage(h,r);
  const snapshot=storedRun(h,r.runId);
  delete snapshot.rescue;
  delete snapshot.lastRescue;
  delete snapshot.alternatives;
  h.db.prepare('UPDATE infinity_runs SET snapshot_json=? WHERE id=?').run(JSON.stringify(snapshot),r.runId);
  await h.restart();
  const next=await api('runs/'+r.runId+'/reward',action(r.version,pickReward(r)));
  assert.equal(next.mission.cityTemplateId,'A');
  assert.equal(next.rulesetVersion,1);
  assert.equal(next.rescue,null);
  const fresh=await api('runs',{startRequestId:id()});
  assert.equal(fresh.rulesetVersion,3);
  assert.equal(fresh.mission.district.id,'central');
  assert.equal(h.db.prepare('PRAGMA foreign_key_check').all().length,0);
});

dbTest('v2 일일 및 재개는 기존 카탈로그·보상·지구 규칙을 유지하고 도감은 저장 근거만 이관한다',async t=>{
  const h=await setup(t);
  const digest='6b4d2367fe5e3d1eef50fb31c6d3ec69f2d0c2d122bc553f02a2c75f23fda6f1';
  h.db.prepare('INSERT INTO daily_challenges VALUES(?,?,?,?,?)').run(require('../lib/db/challenges').koreaDay(),'abc','base',2,digest);
  let r=await h.api('daily/runs',{startRequestId:id()});
  const path='runs/'+r.runId;
  assert.equal(r.rulesetVersion,2);
  assert.equal(r.serviceLog,undefined);
  assert.equal(r.mission.length,undefined);
  for(let stage=1;stage<=5;stage++) {
    r=await clearStage(h,r);
    if(stage===5) break;
    r=await h.api(path+'/reward',action(r.version,pickReward(r)));
  }
  assert.equal(r.districtOffers.length,3);
  const snapshot=storedRun(h,r.runId);
  assert.equal(snapshot.catalogHash,digest);
  h.db.exec('DROP TABLE infinity_journal');
  await h.restart();
  assert.deepEqual(await h.api(path),withoutDuplicate(r));
  assert.deepEqual(snapshot,storedRun(h,r.runId));
  const {groups}=await h.api('journal');
  assert.equal(groups.find(x=>x.id==='trait').entries.filter(e=>e.found).length,r.traits.length);
  const next=await h.api(path+'/reward',action(r.version,pickReward(r)));
  assert.equal(next.rulesetVersion,2);
  assert.equal(next.mission.slot,1);
  assert.equal(next.mission.facilities,undefined);
});

dbTest('v3 상점·휴식·스위치·비밀 노선과 도감을 소유자별로 저장하며 충돌과 쓰기 실패를 되돌린다',async t=>{
  // Isolate the HTTP contract from generation by putting facilities on the tutorial route.
  const h=await setup(t,(seed,stage,opts)=>{
    const item=generate('shops',stage,opts);
    if(stage!==1) return item;
    const c=item.context;
    c.facilities=[{id:'shop',kind:'shop',node:1},{id:'rest',kind:'rest',node:2},{id:'s',kind:'switch',node:1}];
    c.city.edges[2].kind='secret';
    return item;
  });
  const {api}=h;
  const second=(await h.request('bootstrap')).header.split(';')[0];
  assert.equal((await api('bootstrap')).journalEnabled,true);
  const found=async cookie=>(await api('journal',null,200,cookie)).groups.flatMap(g=>g.entries).filter(e=>e.found).map(e=>e.name);
  assert.deepEqual(await found(),[]);
  assert.ok((await api('journal')).groups.every(g=>g.entries.every(e=>e.name==='???' && e.text && !('needs' in e))));
  let r=await api('runs',{startRequestId:id()});
  const path='runs/'+r.runId;
  assert.ok(r.map.edges[2].lock);
  assert.deepEqual(r.serviceLog,[]);
  h.db.prepare("UPDATE infinity_runs SET snapshot_json=json_remove(snapshot_json,'$.serviceLog') WHERE id=?").run(r.runId);
  assert.deepEqual((await api(path)).serviceLog,[]);
  assert.equal(r.secretUsed,false);
  assert.equal(r.resources.secretOpen,false);
  for(const input of [{offerId:'shop/snack'},{offerId:1},{offerId:''},{offerId:'x',cost:0}])
    await api(path+'/service',action(0,input),400);
  r=await api(path+'/move',action(0,rail(0)));
  assert.equal(r.resources.secretOpen,true);
  assert.equal(r.map.edges[2].lock,undefined);
  assert.equal(r.secretUsed,false);
  const body=action(r.version,{offerId:r.services[0].id});
  await api(path+'/service',body,404,second);
  await api(path+'/service',{...body,expectedVersion:0},409);
  h.db.exec("CREATE TRIGGER stop_service BEFORE INSERT ON infinity_actions WHEN NEW.type='service' BEGIN SELECT RAISE(ABORT,'stop'); END");
  await api(path+'/service',body,503);
  h.db.exec('DROP TRIGGER stop_service');
  assert.deepEqual(await api(path),withoutDuplicate(r));
  assert.deepEqual(await found(),['중앙지구','스위치']);
  const shop=await api(path+'/service',body);
  const log=[{node:1,afterMove:1,name:'간식',cost:400,time:0,healed:1}];
  assert.deepEqual(shop.serviceLog,log);
  assert.deepEqual(storedRun(h,shop.runId).serviceLog,log);
  assert.equal(shop.resources.money,r.resources.money-400);
  assert.equal(shop.resources.stamina,100);
  assert.equal(shop.services.length,0);
  await h.restart();
  assert.deepEqual(await api(path+'/service',body),{...shop,duplicate:true});
  await api(path+'/service',{...body,offerId:r.services[1].id},409);
  await api(path+'/service',action(shop.version,{offerId:r.services[1].id}),400);
  r=await api(path+'/move',action(shop.version,rail(1)));
  const rest=await api(path+'/service',action(r.version,{offerId:r.services[0].id}));
  log.push({node:2,afterMove:2,name:'잠깐 휴식',cost:0,time:4,healed:1});
  assert.deepEqual(rest.serviceLog,log);
  await h.restart();
  assert.deepEqual((await api(path)).serviceLog,log);
  assert.equal(rest.resources.used,r.resources.used+4);
  assert.equal(rest.resources.rem,r.resources.rem-4);
  r=await api(path+'/move',action(rest.version,rail(2)));
  assert.equal(r.secretUsed,true);
  assert.equal(r.lastResult.spent,1950);
  assert.equal(r.lastResult.used,25);
  assert.deepEqual(r.serviceLog,log);
  assert.equal(r.totalUsedTime,25);
  assert.equal(r.resources.stamina,100-r.lastResult.fatigue+r.lastResult.healed+
    r.serviceLog.reduce((sum,entry)=>sum+entry.healed,0));
  assert.equal(r.resources.money,4200-r.lastResult.spent+r.lastResult.gained);
  assert.equal(r.status,'REWARD');
  await api(path+'/service',action(r.version,{offerId:'rest/break'}),409);
  const reward=r.pendingReward.find(x=>x.trait);
  const next=await api(path+'/reward',action(r.version,{rewardId:reward.id}));
  assert.equal(next.resources.secretOpen,false);
  assert.deepEqual(next.serviceLog,[]);
  assert.deepEqual(storedRun(h,next.runId).serviceLog,[]);
  assert.equal(next.secretUsed,true);
  await api(path+'/abandon',action(next.version));
  await h.restart();
  const fresh=await api('runs',{startRequestId:id()});
  assert.equal(fresh.secretUsed,false);
  assert.equal(fresh.traits.length,0);
  assert.deepEqual(await found(),['중앙지구','상점','휴식처','스위치','비밀 노선',reward.name]);
  assert.deepEqual(await found(second),[]);
});

dbTest('실제 v3 일일 지도의 스위치·비밀 노선·시설과 지하 선택은 재개 후에도 일치한다',async t=>{
  const h=await setup(t);
  const {api}=h;
  const {catalogHash}=require('../lib/infinity/catalog');
  h.db.prepare('INSERT INTO daily_challenges VALUES(?,?,?,?,?)').run(require('../lib/db/challenges').koreaDay(),'expedition-24','trial-1',3,catalogHash);
  let r=await api('daily/runs',{startRequestId:id()});
  const p='runs/'+r.runId;
  let usedService=false;
  for(let stage=1;stage<=5;stage++) {
    if(stage===2) {
      let usedSwitch=false;
      for(let i=0;r.status==='PLAYING' && i<24;i++) {
        const saved=storedRun(h,r.runId);
        const proof=solve(saved.context,saved.state,{secret:true});
        assert.ok(proof.state);
        const offer=r.services.find(x=>!x.disabled);
        if(r.resources.secretTaken && !usedService && offer) {
          r=await api(p+'/service',action(r.version,{offerId:offer.id}));
          usedService=true;
          await h.restart();
          assert.deepEqual(await api(p),withoutDuplicate(r));
          continue;
        }
        const step=proof.path[0];
        r=await api(p+(step.offerId?'/service':'/move'),action(r.version,step));
        if(r.resources.secretOpen && !r.secretUsed) usedSwitch=true;
      }
      assert.equal(usedSwitch,true);
      assert.equal(r.secretUsed,true);
      assert.equal(r.status,'REWARD');
    } else r=await clearStage(h,r);
    if(stage<5) r=await api(p+'/reward',action(r.version,pickReward(r)));
  }
  assert.equal(usedService,true);
  assert.equal(r.districtOffers.length,5);
  const target=r.districtOffers.find(x=>x.id==='underground');
  assert.equal(target.preview.length,3);
  r=await api(p+'/reward',action(r.version,{...pickReward(r),districtId:target.id}));
  assert.deepEqual(r.mission,target.preview);
  assert.equal(r.resources.secretOpen,false);
  await h.restart();
  assert.deepEqual(await api(p),withoutDuplicate(r));
  const journal=(await api('journal')).groups.flatMap(g=>g.entries).filter(x=>x.found).map(x=>x.name);
  assert.ok(journal.includes('지하지구') && journal.includes('비밀 노선') && journal.includes('스위치'));
  assert.ok(journal.includes('상점') || journal.includes('휴식처'));
});

dbTest('체력 100에서 11 회복·24 소모·완주 회복 10을 각각 한 번 기록하고 재개 후 97이 된다',async t=>{
  const h=await setup(t,(seed,stage,opts)=>{
    const item=generate(seed,stage,opts);
    if(stage===1) {
      const c=item.context;
      c.recovery=10;
      c.facilities=[{id:'rest',node:1,kind:'rest'}];
      c.city={...c.city,edges:[{id:0,a:0,b:1,kind:'road',walk:11},{id:1,a:1,b:3,kind:'road',walk:13}]};
    }
    return item;
  },3,'rest-replay');
  const {api}=h;
  const r=await api('runs',{startRequestId:id()});
  const path='runs/'+r.runId;
  const first=await api(path+'/move',action(0,{edgeId:0,to:1,mode:'walk'}));
  const purchase=action(first.version,{offerId:first.services[0].id});
  const rest=await api(path+'/service',purchase);
  assert.equal(rest.resources.stamina,100);
  await h.restart();
  assert.deepEqual(await api(path+'/service',purchase),{...rest,duplicate:true});
  const result=await api(path+'/move',action(rest.version,{edgeId:1,to:3,mode:'walk'}));
  assert.equal(result.status,'REWARD');
  assert.deepEqual(result.serviceLog,[{node:1,afterMove:1,name:'잠깐 휴식',cost:0,time:4,healed:11}]);
  assert.equal(result.lastResult.fatigue,24);
  assert.equal(result.lastResult.healed,10);
  assert.equal(result.lastResult.used,28);
  assert.equal(result.resources.stamina,97);
  await h.restart();
  assert.deepEqual(await api(path),withoutDuplicate(result));
});
