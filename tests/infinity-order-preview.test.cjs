'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {start,advance,view}=require('../lib/infinity/run');
const {generate}=require('../lib/infinity/generator');
const {solve}=require('../lib/infinity/solver');
const {initial}=require('../lib/infinity/rules');
const {experiment,pinPreview,advancePreview}=require('../lib/infinity/order-preview');
const seed='0'.repeat(32);
const fresh=(version=3,profile='trial-1')=>start(seed,generate,profile,version);
const move=(edgeId,to)=>({edgeId,to,mode:'walk'});

test('실험명과 trial-1 일반 신규 v3를 모두 요구하며 1구간 공개 상태와 정산을 보존한다',()=>{
  const current=fresh();
  for(const flag of [undefined,'','1','trial-order-1']) assert.equal(pinPreview(current,flag),current);
  for(const r of [fresh(1),fresh(2),fresh(3,'base'),{...current,challengeDay:'2026-01-01'},{...current,version:1}]) {
    assert.equal(pinPreview(r,experiment),r);
    const first=solve(r.context,r.state).path[0];
    assert.deepEqual(advancePreview(r,'move',first),advance(r,'move',first));
  }
  let a=current,b=pinPreview(current,experiment);
  assert.equal(b.orderPreview,experiment);
  assert.equal(a.orderPreview,undefined);
  for(const step of solve(a.context,a.state).path) {
    assert.deepEqual(view(a),view(b));
    a=advance(a,'move',step);
    b=advancePreview(b,'move',step);
  }
  assert.equal(a.status,'REWARD');
  assert.deepEqual(b.lastResult,a.lastResult);
  assert.deepEqual(b.context,a.context);
  assert.deepEqual(b.next.city,a.next.city);
  assert.equal(b.next.limit,Math.min(a.next.limit+1,65));
  assert.match(b.next.difficulty.text,/선택 의뢰 완료 시 체력 \+1/);
  assert.ok(!JSON.stringify(view(b)).includes(experiment));
  const input={rewardId:b.pendingReward.find(o=>!o.warnings.length).id};
  const next=advancePreview(JSON.parse(JSON.stringify(b)),'reward',input);
  assert.deepEqual(JSON.parse(JSON.stringify(view(next).mission)),JSON.parse(JSON.stringify(view(b).nextStagePreview)));
});

function fixture() {
  const r=pinPreview(fresh(),experiment);
  const nodes=[0,1,2,3].map(id=>({id,name:String(id)}));
  const edges=[[0,1,4],[1,2,5],[0,2,5],[0,3,8]].map(([a,b,walk],id)=>({a,b,walk,id,kind:'road'}));
  r.context={...r.context,city:{nodes,edges},stage:2,slot:2,start:0,dest:2,limit:9,optionalVia:1,missionTemplateId:'ORDER',bonus:600};
  r.state=initial(r.context,3100,60);
  return r;
}
test('의뢰를 경유하고 완주한 정산만 +1을 받으며 상한·보상과 경로 판정이 일치한다',()=>{
  for(const hp of [60,100]) {
    const r=fixture();
    r.state.stamina=hp;
    const mid=advancePreview(r,'move',move(0,1));
    assert.equal(mid.state.stamina,hp-4);
    const end=advancePreview(mid,'move',move(1,2));
    assert.equal(end.lastResult.used,9);
    assert.equal(end.lastResult.recovery,11);
    assert.equal(end.context.recovery,10);
    assert.equal(end.lastResult.healed,Math.min(11,100-hp+9));
    assert.equal(end.state.stamina,Math.min(100,hp+2));
    assert.equal(end.state.money,4800);
    for(const item of end.pendingReward.filter(o=>o.trait)) assert.deepEqual(item.resources,end.lastResult.resources);
    const direct=advancePreview(r,'move',move(2,2));
    assert.equal(direct.lastResult.order,false);
    assert.equal(direct.lastResult.recovery,10);
    assert.equal(direct.state.money,4200);
  }
});
test('65분 상한, 위험 의뢰·필수 경유와 후속 일반 구간은 중복 보정을 받지 않는다',()=>{
  const r=fixture();
  for(const missionTemplateId of ['ORDER','ARRIVE','VIA']) for(const limit of [15,65]) {
    const c={...r.context,stage:3,slot:3,limit,missionTemplateId,
      optionalVia:missionTemplateId==='ORDER'?1:null,mandatoryVia:missionTemplateId==='VIA'?1:null};
    const risk={...c,missionTemplateId:'RISK',mandatoryVia:1,optionalVia:null};
    const result=advancePreview(r,'move',move(2,2),()=>({context:c,risk}));
    assert.equal(c.limit,limit);
    assert.equal(result.next.limit,missionTemplateId==='ORDER'?Math.min(65,limit+1):limit);
    assert.equal(result.risk.limit,limit);
    assert.equal(result.next.difficulty.text.includes('시간 1분 연장'),missionTemplateId==='ORDER' && limit<65);
    assert.doesNotMatch(result.risk.difficulty.text,/선택 의뢰/);
    const item=result.pendingReward.find(a=>!a.warnings.length && a.id!=='RECOVERY');
    const chosen=advancePreview(result,'reward',{rewardId:item.id,missionOfferId:'RISK'});
    const through=advancePreview(chosen,'move',move(0,1));
    assert.equal(advancePreview(through,'move',move(1,2)).lastResult.recovery,10);
  }
});
test('구조는 한 번만 출발점으로 되돌리며 시간 초과 실패나 포기 뒤에는 정산할 수 없다',()=>{
  const r=fixture();
  r.rescue={earnedAt:1,available:true,used:false,usedAt:null};
  r.checkpoint=r.state;
  const reset=advancePreview(r,'move',move(3,3));
  assert.equal(reset.rescue.usedAt,2);
  assert.deepEqual(reset.state,r.state);
  assert.deepEqual(reset.path,[]);
  assert.equal(reset.rescue.available,false);
  assert.equal(advancePreview(reset,'move',move(2,2)).lastResult.recovery,10);
  const failed=advancePreview(reset,'move',move(3,3));
  assert.equal(failed.status,'FAILED');
  assert.equal(failed.lastResult,null);
  assert.equal(failed.optionalCount,0);
  assert.throws(()=>advancePreview(failed,'move',move(2,2)),/INVALID_PHASE/);
  const stopped=advancePreview(reset,'abandon',{});
  assert.throws(()=>advancePreview(stopped,'move',move(2,2)),/INVALID_PHASE/);
});

test('지구 전환은 모두 첫 구간이며 가상 선택 의뢰가 대안에 있어도 시간·설명·실제 정산을 보존한다',()=>{
  const r=fixture();
  Object.assign(r.context,{stage:5,slot:5,finale:true,optionalVia:null,missionTemplateId:'VIA'});
  r.secretUsed=true;
  const real=advancePreview(r,'move',move(2,2));
  assert.equal(real.alternatives.length,4);
  for(const ctx of [real.next,...real.alternatives]) {
    assert.equal(ctx.slot,1);
    assert.equal(ctx.missionTemplateId,'ARRIVE');
    assert.equal(ctx.optionalVia,null);
    assert.doesNotMatch(ctx.difficulty.text,/선택 의뢰/);
  }
  // Future-proof the contract even if a district ever starts with an order.
  const build=(_,stage,{districtId,act,length,slot})=>({context:{...r.context,stage,act,length,slot,
    district:{id:districtId},limit:8,finale:false,optionalVia:1,missionTemplateId:'ORDER'}});
  const offered=advancePreview(r,'move',move(2,2),build);
  const item=offered.pendingReward.find(a=>!a.warnings.length && a.id!=='RECOVERY');
  for(const {id,preview} of view(offered).districtOffers) {
    assert.equal(preview.limit,9);
    assert.match(preview.difficulty.text,/시간 1분 연장.*선택 의뢰 완료 시 체력 \+1/);
    const next=advancePreview(offered,'reward',{districtId:id,rewardId:item.id});
    assert.deepEqual(view(next).mission,preview);
    const through=advancePreview(next,'move',move(0,1));
    const end=advancePreview(through,'move',move(1,2),build);
    assert.equal(end.lastResult.used,9);
    assert.equal(end.lastResult.recovery,4);
    assert.equal(end.lastResult.healed,4);
  }
});

function withStore(t) {
  const {open}=require('../lib/infinity/store');
  const dir=mkdtempSync(join(tmpdir(),'order-'));
  const file=join(dir,'study.sqlite');
  let store;
  t.after(()=>{
    store?.db.close();
    rmSync(dir,{recursive:true,force:true});
  });
  return (flag,balance='trial-1',version=3)=>{
    store?.db.close();
    const settings={ROUTE_INFINITY_BALANCE:balance,ROUTE_INFINITY_EXPERIMENT:flag};
    const old={};
    function set(k,v) {
      if(v===undefined) delete process.env[k];
      else process.env[k]=v;
    }
    for(const [k,v] of Object.entries(settings)) {old[k]=process.env[k];set(k,v);}
    try {
      store=open(file,generate,undefined,(s,build,profile,v)=>start(s??seed,build,profile,v??version));
      return store;
    } finally {
      for(const [k,v] of Object.entries(old)) set(k,v);
    }
  };
}
const dbTest=process.getBuiltinModule?.('node:sqlite')?test:test.skip;
dbTest('기본값·과거 저장·일일 도전은 실험을 켜도 원본 스냅숏과 첫 정산을 유지한다',t=>{
  const reopen=withStore(t);
  let store=reopen(experiment,'base');
  const g=store.guest('base',true);
  assert.equal(store.create(g,randomUUID()).run.orderPreview,undefined);
  for(const version of [1,2,3]) {
    store=reopen(undefined,'trial-1',version);
    const guest=store.guest('old'+version,true);
    const saved=store.create(guest,randomUUID()).run;
    store=reopen(experiment);
    const resumed=store.create(guest,randomUUID()).run;
    assert.deepEqual(resumed,JSON.parse(JSON.stringify(saved)));
    assert.equal(resumed.orderPreview,undefined);
    checkOriginal(store,guest,resumed);
  }
  const shared=store.create(g,randomUUID(),true).run;
  const other=store.guest('other',true);
  const daily=store.create(other,randomUUID(),true).run;
  assert.equal(shared.seed,daily.seed);
  assert.equal(daily.orderPreview,undefined);
  assert.deepEqual(shared.context,daily.context);
  checkOriginal(store,g,shared);
  checkOriginal(store,other,daily);
  function checkOriginal(db,guest,run) {
    for(const move of solve(run.context,run.state).path) {
      const body={...move,actionId:randomUUID(),expectedVersion:run.version};
      const target=advance(run,'move',move);
      run=db.act(guest,run.runId,'move',body).run;
      assert.deepEqual(JSON.parse(JSON.stringify(run)),JSON.parse(JSON.stringify(target)));
    }
    assert.equal(run.status,'REWARD');
  }
});
dbTest('새 일반 실험은 재개·중복 요청에도 한 번만 정산하며 종료 후 다음 도전은 현재 설정을 따른다',t=>{
  const reopen=withStore(t);
  let store=reopen(experiment);
  const guest=store.guest('preview',true);
  const id=randomUUID();
  let r=store.create(guest,id).run;
  assert.equal(r.orderPreview,experiment);
  const act=(type,step)=>{
    const body={...step,expectedVersion:r.version,actionId:randomUUID()};
    r=store.act(guest,r.runId,type,body).run;
    assert.equal(store.act(guest,r.runId,type,body).duplicate,true);
    assert.deepEqual(store.get(guest,r.runId),JSON.parse(JSON.stringify(r)));
  };
  for(const step of solve(r.context,r.state).path) act('move',step);
  assert.equal(r.status,'REWARD');
  const preview=view(r).nextStagePreview;
  store=reopen(undefined);
  assert.equal(store.create(guest,id).duplicate,true);
  assert.equal(store.create(guest,randomUUID()).run.orderPreview,experiment);
  act('reward',{rewardId:r.pendingReward.find(o=>o.id!=='RECOVERY' && !o.warnings.length).id});
  assert.deepEqual(JSON.parse(JSON.stringify(view(r).mission)),JSON.parse(JSON.stringify(preview)));
  const proof=solve(r.context,r.state,{optional:true});
  assert.ok(proof.state);
  for(const step of proof.path) act(step.offerId?'service':'move',step);
  assert.equal(r.lastResult.recovery,11);
  assert.equal(r.optionalCount,1);
  assert.equal(store.db.prepare('SELECT COUNT(*) n FROM infinity_stage_results').get().n,2);
  act('abandon',{});
  const next=store.create(guest,randomUUID()).run;
  assert.equal(next.orderPreview,undefined);
  assert.equal(next.optionalCount,0);
  assert.equal(next.rescue.available,false);
});
