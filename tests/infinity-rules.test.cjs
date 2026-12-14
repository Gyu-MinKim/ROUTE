'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {generate}=require('../lib/infinity/generator');
const {initial,quoteMove,applyMove,terminalStatus,won}=require('../lib/infinity/rules');
const {solve,budget,key}=require('../lib/infinity/solver');
const {traits,modes}=require('../lib/infinity/catalog');
const {settle,rewards}=require('../lib/infinity/rewards');
const {start,advance}=require('../lib/infinity/run');
const seed='abc', c=generate(seed,1).context,s=initial(c);
const rail={edgeId:0,to:1,mode:'subway'},walk={...rail,mode:'walk'};
const q=(a,data={},ctx={})=>quoteMove({...c,...ctx},{...s,...data},a);
test('T01 deterministic map, rewards, snapshots and tie breaks',()=>{
  for (let i=1;i<=6;i++) {
    const one=generate(seed,i);
    assert.deepEqual(one,generate(seed,i));
    assert.deepEqual(rewards(seed,one.context,s),rewards(seed,one.context,s));
  }
  assert.equal(c.limit,34);
  assert.equal(solve(c).state.used,21);
});
test('T02–04 fares, stamina, transfer expiry',()=>{
  for (const [a,rem,expected] of [[rail,0,[5,1550,1,30]],[rail,30,[8,0,1,30]],[walk,5,[10,0,10,0]]]) {
    const x=q(a,{rem});
    assert.deepEqual([x.time,x.cost,x.stamina,x.rem],expected);
  }
});
const rain={id:'RAIN',at:10},b={edgeId:1,to:2,mode:'walk'};
test('T05–08 T19 event boundary, combined effects, outdoor equipment',()=>{
  const wet=q(b,{node:1,used:10},{event:rain,traits:['LIGHT_STEP']});
  assert.deepEqual([wet.time,wet.stamina],[16,11]);
  assert.equal(q(b,{node:1,used:9},{event:rain}).time,11);
  for (const event of [rain,null]) {
    const x=q(b,{node:1,used:10},{event,traits:['RAINCOAT']});
    assert.deepEqual([x.time,x.stamina],[10,11]);
  }
  const fast=q(rail,{rem:1,lastMode:'walk'},{traits:['EXPRESS','TRANSFER','SWITCHBACK']});
  assert.deepEqual([fast.time,fast.cost,fast.stamina],[2,0,1]);
  const off={...c,event:{id:'RAIL_OFF',at:0}};
  assert.equal(applyMove(off,s,rail).invalid,'철도 중단');
  assert.deepEqual(s,initial(c));
  assert.equal(q({...rail,mode:'bus'},{used:10},{event:{id:'JAM',at:10}}).time,13);
});
test('T09–11 locks, malformed actions, exact deadline, mandatory visit',()=>{
  const a={edgeId:20,to:5,mode:'walk'};
  for(const invalid of [a,{...a,edgeId:-1},{...rail,to:2},{...rail,mode:'car'}]) assert.ok(q(invalid).invalid);
  assert.equal(q(a,{},{traits:['SHORTCUT']}).time,7);
  const last={...c,dest:1,limit:5};
  const zero=applyMove(last,{...s,money:1550,stamina:1},rail).state;
  assert.deepEqual([zero.money,zero.stamina,terminalStatus(last,zero).status],[0,0,'success']);
  for(const data of [{used:1},{money:1549},{stamina:0}]) assert.ok(q(rail,data,last).invalid);
  assert.equal(terminalStatus({...c,dest:1,mandatoryVia:5},{...zero,stamina:10}).status,'playing');
});
test('T12–14 completion only once, caps, exhausted pool',()=>{
  const ctx={...c,optionalVia:1,bonus:600,limit:65};
  let r={...start(seed,generate,'base',2),context:ctx,state:{...s,money:7100,stamina:90}};
  for(const [edgeId,to] of [[0,1],[0,0],[0,1],[1,2],[2,3]]) r=advance(r,'move',{edgeId,to,mode:'subway'});
  assert.equal(r.optionalCount,1);
  assert.equal(r.lastResult.bonus,600);
  assert.deepEqual(r.lastResult.resources,{money:7500,stamina:100});
  assert.throws(()=>advance(r,'move',rail),/INVALID_PHASE/);
  assert.throws(()=>advance(r,'reward',{rewardId:'fake'}),/INVALID_INPUT/);
  const ids=rewards(seed,{...ctx,traits:Object.keys(traits)},s).map(x=>x.id);
  assert.deepEqual(ids.sort(),['CASH','PACK','REST']);
  assert.equal(settle(c,{...s,money:7100,stamina:90}).resources.money,7500);
});
test('T15 T18 v2 replay through stage 31, returning and continuing',()=>{
  let r=start(seed,generate,'base',2);
  for(let stage=1;stage<=30;stage++) {
    const sol=solve(r.context,r.state);
    for(const a of sol.path) r=advance(r,'move',a);
    assert.equal(r.status,'REWARD');
    if(stage%5===0) assert.equal(advance(r,'retire',{}).status,'RETIRED');
    r=advance(r,'reward',{rewardId:r.pendingReward[0].id,...(r.risk||r.missionOffers?{missionOfferId:"STANDARD"}:{})});
  }
  assert.equal(r.context.stage,31);
});
test('T16 budget is inconclusive, never a loss',()=>{
  assert.equal(solve(c,s,{max:0}).reason,'SEARCH_BUDGET_EXCEEDED');
  assert.equal(solve({...c,limit:1}).reason,'NO_PATH');
  assert.throws(()=>generate(seed,1,{pool:budget(0)}),/GENERATION_UNAVAILABLE/);
});
// Independent traversal without solver pruning or key deduplication.
function exhaustive(ctx,root,optional) {
  let best;
  function visit(state,path) {
    if (won(ctx,state)) {
      if(optional&&!state.optionalVisited) return;
      const b=best?.state;
      if (!b || state.used<b.used || (state.used===b.used && (state.money>b.money ||
          (state.money===b.money && state.stamina>b.stamina)))) best={state,path};
      return;
    }
    for(const e of ctx.city.edges) for(const mode of modes) {
      if(e.a!==state.node && e.b!==state.node) continue;
      const a={edgeId:e.id,to:e.a===state.node?e.b:e.a,mode};
      const next=applyMove(ctx,state,a).state;
      if(next) visit(next,[...path,a]);
    }
  }
  visit(root,[]);
  return best;
}
test('T17 T20 V01 full traversal vs solver vs replay and settlement',()=>{
  for (const at of [5,6]) for(const id of ['RAIN','JAM','RAIL_OFF'])
    for(const build of [[],['EXPRESS','TRANSFER','SWITCHBACK']]) for(const optional of [false,true]) {
      const ctx={...c,event:{id,at},traits:build,dest:2,optionalVia:5,limit:21};
      const exact=solve(ctx,s,{optional}),oracle=exhaustive(ctx,s,optional);
      assert.equal(exact.exact,true);
      assert.deepEqual(exact.path,oracle?.path);
      if (!oracle) continue;
      let r={...start(seed,generate,'base',2),context:ctx};
      for (const a of exact.path) r=advance(r,'move',a);
      assert.equal(key(oracle.state),key(exact.state));
      assert.deepEqual(r.lastResult.resources,settle(ctx,oracle.state).resources);
    }
});
test('T21 risk offer has same space, forecast and deadline, both proofs required',()=>{
  const {context,risk,riskWitness,witness}=generate('2',4);
  assert.equal(risk.mandatoryVia,context.optionalVia);
  assert.equal(risk.optionalVia,null);
  for (const k of ['start','dest','event','limit','city','closed']) assert.deepEqual(risk[k],context[k]);
  assert.ok(riskWitness.state.used>=witness.state.used+2 && riskWitness.state.used<=risk.limit);
  assert.equal(generate('0',4).risk,undefined);
});
test('T23 INTERCHANGE offline ablation, requires different transit mode and rem',()=>{
  const ctx={traits:['INTERCHANGE','TRANSFER','EXPRESS','SWITCHBACK']};
  assert.equal(q(rail,{rem:1,lastMode:'bus'},ctx).time,3);
  assert.equal(q(rail,{rem:0,lastMode:'bus'},ctx).time,4);
  assert.equal(q(rail,{rem:1,lastMode:'subway'},ctx).time,5);
  assert.equal(q(rail,{rem:1,lastMode:'walk'},ctx).time,2);
  assert.equal(q({...rail,mode:'bus'},{rem:1,lastMode:'subway'},ctx).time,7);
});
test('T26 deterministic signatures, descriptions and archive, no unknown candidates',()=>{
  const {describe,archive}=require('../tools/infinity-archive.cjs');
  const {hash}=require('../lib/infinity/catalog');
  function sample() {
    const rows=['2','3','4','5'].map(seed=>{
      const {context,witness}=generate(seed,4);
      return {...describe(context,witness),...witness,mapHash:hash(context),signature:hash(context)};
    });
    return archive([...rows,{exact:false,path:[],bucket:'invalid'}]);
  }
  const a=sample();
  assert.deepEqual(a,sample());
  assert.ok(!a.invalid && Object.values(a).length && Object.values(a).every(v=>v.length<=3));
});
test('T23 SIDE_STREET applies once after transit, before equipment and floor',()=>{
  const ctx={traits:['SIDE_STREET','RAINCOAT','LIGHT_STEP']};
  for (const lastMode of ['bus','subway']) {
    const x=q(walk,{lastMode},ctx);
    assert.deepEqual([x.time,x.stamina],[6,7]);
  }
  assert.equal(q(walk,{lastMode:'walk'},ctx).time,9);
  const edge={...c.city.edges[0],walk:2};
  assert.equal(q(walk,{lastMode:'bus'},{...ctx,city:{edges:[edge]}}).time,1);
});
test('T24 LOCAL_GUIDE requires an actual goal and unlocks a replayable optimal edge',()=>{
  const ctx=require('../tools/infinity-parts.cjs').fixture({...c,dest:10},['LOCAL_GUIDE']);
  const a={edgeId:22,to:10,mode:'walk'};
  const at={...s,node:1,viaVisited:true,optionalVisited:true};
  assert.ok(quoteMove(ctx,at,a).invalid);
  for(const target of [{optionalVia:1},{mandatoryVia:1}]) {
    const m={...ctx,...target};
    assert.ok(quoteMove(m,{...s,node:1},a).invalid);
    assert.equal(quoteMove(m,at,a).time,7);
    assert.deepEqual(solve(m).path,[rail,a]);
  }
});
test('T25 FIELD_WORK bit mask, replay, cap and no failure settlement',()=>{
  const context={...c,traits:['FIELD_WORK']};
  let r={...start(seed,generate,'base',2),context,state:{...s,stamina:50}};
  for (const [i,mode] of modes.entries()) r=advance(r,'move',{edgeId:i,to:i+1,mode});
  assert.equal(r.state.usedModeMask,7);
  assert.equal(r.lastResult.recovery,50);
  assert.equal(settle(context,r.state).resources.stamina,100);
  assert.equal(settle(context,{...r.state,usedModeMask:3}).recovery,30);
  assert.throws(()=>advance(r,'move',rail),/INVALID_PHASE/);
  const failed=advance({...start(seed,generate,'base',2),context:{...context,limit:5},state:{...s,usedModeMask:3}},'move',rail);
  assert.equal(failed.status,'FAILED');
  assert.equal(failed.lastResult,null);
  assert.equal(failed.state.stamina,99);
  assert.equal(key(solve(context).state),key(solve(context).path.reduce((st,a)=>applyMove(context,st,a).state,s)));
});
test('trial-1 keeps map and limits fixed, filters wasted supply and persists',()=>{
  let r=start(seed,generate,'trial-1',2);
  for(const a of solve(r.context).path) r=advance(r,'move',a);
  assert.equal(r.lastResult.payout,1100);
  assert.equal(r.lastResult.recovery,10);
  assert.equal(r.pendingReward[2].id,'CASH');
  assert.equal(r.next.limit,generate(seed,2).context.limit);
  assert.equal(r.next.profile,'trial-1');
});

test('경로 없음이 확정되면 조기 종료하고 탐색 예산 소진은 패배로 처리하지 않는다', () => {
  const {legalMoves}=require('../lib/infinity/rules');
  const first=advance(start(seed,generate,'base',2),'move',walk);
  assert.equal(first.status,'PLAYING');
  const back={...walk,to:0};
  const stranded=applyMove(c,first.state,back).state;
  assert.equal(c.limit-stranded.used,14);
  assert.equal(legalMoves(c,stranded).length,4);
  assert.equal(terminalStatus(c,stranded,budget(0)).status,'playing');
  const end=advance(first,'move',back);
  assert.equal(end.status,'FAILED');
  assert.equal(end.endCode,'NO_PATH');
  assert.equal(end.lastResult,null);
  assert.equal(end.completedStages,0);
  assert.equal(end.pendingReward,null);
  assert.deepEqual(end.state,stranded);
  assert.equal(terminalStatus(c,{...stranded,stamina:0},budget(0)).code,'NO_MOVES');
});

test('필수 경유, 선택 의뢰, 시간과 자원 한도, 환승을 구분해 완주 가능성을 판단한다', () => {
  const {legalMoves}=require('../lib/infinity/rules');
  const last={...c,dest:1,mandatoryVia:5,limit:5};
  const here=applyMove(last,s,rail).state;
  assert.equal(terminalStatus(last,{...here,viaVisited:true}).status,'success');
  assert.equal(terminalStatus(last,here).code,'NO_MOVES');
  const limited={...last,limit:13};
  assert.ok(legalMoves(limited,here).length);
  assert.equal(terminalStatus(limited,here).code,'NO_PATH');
  assert.match(terminalStatus(limited,here).reason,/필수 경유/);
  assert.equal(terminalStatus({...last,limit:34},here).status,'playing');
  const tight={...c,optionalVia:11,limit:21};
  assert.equal(terminalStatus(tight,{...here,money:0,stamina:2}).status,'playing');
  assert.equal(terminalStatus(tight,{...here,money:0,stamina:2,rem:0}).code,'NO_MOVES');
  assert.equal(terminalStatus(tight,{...here,money:0,stamina:11,rem:0}).code,'NO_PATH');
  assert.equal(terminalStatus(tight,{...here,money:0,stamina:1}).code,'NO_PATH');
  assert.equal(terminalStatus({...tight,event:{id:'RAIL_OFF',at:5}},here).code,'NO_PATH');
});

test('보상 확정 직후 이월 자원으로 다음 구간을 완주할 수 없으면 이전 점수를 유지하고 종료한다', () => {
  let r=start(seed,generate,'base',2);
  for (const move of solve(r.context,r.state).path) r=advance(r,'move',move);
  const rewardId='CASH';
  const pending={...r,next:{...c,stage:2,slot:2,limit:21},
    pendingReward:[{id:rewardId,resources:{money:1550,stamina:2}}]};
  const ended=advance(pending,'reward',{rewardId});
  assert.equal(ended.status,'FAILED');
  assert.equal(ended.endCode,'NO_PATH');
  assert.equal(ended.completedStages,1);
  assert.deepEqual(ended.lastResult,r.lastResult);
  assert.deepEqual(ended.path,[]);
  assert.equal(ended.pendingReward,null);
  assert.throws(()=>advance(ended,'reward',{rewardId}),/INVALID_PHASE/);
});
