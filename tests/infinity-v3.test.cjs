'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {start,advance,view}=require('../lib/infinity/run');
const {generate}=require('../lib/infinity/generator');
const {initial,quoteMove,applyMove,terminalStatus,lock}=require('../lib/infinity/rules');
const {solve,key,budget}=require('../lib/infinity/solver');
const {settle,checkOffers}=require('../lib/infinity/rewards');
const {progress,similarity}=require('../lib/infinity/expedition');

function fixture(kind='shop') {
  const r=start('services');
  const nodes=[0,1,2,3].map(id=>({id,name:'역'+id,x:100+200*id,y:200}));
  const edges=[{id:0,a:0,b:1,walk:5,kind:'road'},{id:1,a:1,b:2,walk:12,kind:'road'},
    {id:2,a:2,b:3,walk:8,kind:'secret'}];
  r.context={...r.context,city:{nodes,edges},limit:31,facilities:[
    {id:'A',kind,node:1},{id:'S',kind:'switch',node:2}]};
  r.state=initial(r.context,800,10);
  return r;
}
const a={edgeId:0,to:1,mode:'walk'};
test('v3 스위치와 일회성 거래를 포함한 경로만 남아도 조기 실패하지 않는다',()=>{
  for(const kind of ['shop','rest']) {
    const r=fixture(kind),c=r.context;
    const first=advance(r,'move',a);
    assert.equal(first.status,'PLAYING');
    assert.equal(view(first).moves.filter(m=>m.to===2).length,0);
    assert.equal(solve(c,first.state,{services:false}).reason,'NO_PATH');
    const proof=solve(c,first.state);
    assert.ok(proof.state);
    assert.equal(proof.path[0].offerId,kind==='shop'?'A/snack':'A/break');
    const offer=view(first).services[0];
    assert.equal(offer.disabled,null);
    assert.match(offer.text,kind==='shop'?/400원/:/4분/);
    const served=advance(first,'service',{offerId:offer.id});
    assert.equal(served.state.used,kind==='shop'?5:9);
    assert.deepEqual(view(served).services,[]);
    assert.throws(()=>advance(served,'service',{offerId:offer.id}),/INVALID_INPUT/);
    assert.deepEqual(first.state.usedServices,[]);
    assert.notEqual(key(first.state),key({...first.state,secretOpen:true}));
    assert.notEqual(key(first.state),key({...first.state,usedServices:['A']}));
    assert.ok(lock(c,first.state,2));
    const unlocked=advance(served,'move',proof.path[1]);
    assert.equal(unlocked.state.secretOpen,true);
    assert.equal(unlocked.secretUsed,false);
    assert.equal(lock(c,unlocked.state,2),undefined);
    const last=applyMove(c,unlocked.state,proof.path[2]);
    assert.equal(last.state.secretTaken,true);
    assert.equal(terminalStatus(c,last.state).status,'success');
    assert.equal(terminalStatus(c,{...first.state,usedServices:['A']}).status,'failed');
    assert.equal(terminalStatus(c,first.state,budget(0,0)).status,'playing');
  }
});
test('휴식은 환승 잔여와 사건 시각을 함께 넘기고 복귀 시 이용권을 복제하지 않는다',()=>{
  const r=fixture('rest');
  r.context.event={id:'RAIN',at:8};
  r.context.limit=38;
  r.state=initial(r.context,4200,70);
  r.rescue.available=true;
  r.checkpoint=r.state;
  const first=advance(r,'move',a);
  first.state.rem=8;
  const served=advance(first,'service',{offerId:'A/break'});
  assert.deepEqual(view(served).serviceLog,[{node:1,afterMove:1,name:'잠깐 휴식',cost:0,time:4,healed:30}]);
  assert.deepEqual(view(first).serviceLog,[]);
  assert.equal(served.state.rem,4);
  assert.equal(view(served).moves.find(m=>m.to===2).time,17);
  const reset=advance(served,'move',{...a,to:0});
  assert.equal(reset.rescue.used,true);
  assert.equal(reset.state.stamina,70);
  assert.deepEqual(reset.state.usedServices,['A']);
  assert.deepEqual(view(reset).serviceLog,[]);
  assert.equal(reset.serviceSpend,0);
  assert.deepEqual(view(advance(reset,'move',a)).services,[]);
  assert.equal(reset.checkpoint,null);
});
test('조합 효과의 예고, 견적과 정산, 완주 불가 조합의 지원 보상이 일치한다',()=>{
  const r=start('combo');
  const c={...r.context,traits:['TRANSFER','INTERCHANGE','SIDE_STREET','LIGHT_STEP','FIELD_WORK','CONTRACT']};
  const s={...initial(c),lastMode:'bus',rem:8};
  assert.equal(quoteMove(c,s,{...a,mode:'subway'}).time,3);
  assert.equal(quoteMove(c,s,a).stamina,5);
  assert.equal(quoteMove(c,s,a).time,7);
  const result=settle(c,{...s,usedModeMask:7,stamina:12,money:50});
  assert.equal(result.survey,400);
  assert.equal(result.gained,c.payout+400);
  assert.equal(result.healed,50);
  assert.deepEqual(view({...r,context:c}).synergies.map(x=>x.id),['FOOTWORK','CONNECTION','SURVEY']);
  r.context.traits=['TRANSFER'];
  const resources={stamina:1,money:0};
  r.status='REWARD';
  r.lastResult={resources};
  r.next=r.context;
  r.pendingReward=['INTERCHANGE','FIELD_WORK','SHORTCUT'].map(id=>({id,resources,trait:true}));
  r.pendingReward=checkOffers(r);
  assert.equal(r.pendingReward[0].synergies[0].id,'CONNECTION');
  assert.deepEqual(r.pendingReward[0].synergies[0].needs,['TRANSFER','INTERCHANGE']);
  assert.deepEqual(view({...r,context:c}).synergies[1].needs,['TRANSFER','INTERCHANGE']);
  assert.equal(r.pendingReward[0].warnings[0].missionOfferId,'STANDARD');
  assert.throws(()=>advance(r,'reward',{rewardId:'INTERCHANGE'}),/INVALID_INPUT/);
  assert.equal(r.pendingReward.at(-1).id,'SUPPORT');
  assert.equal(advance(r,'reward',{rewardId:'SUPPORT'}).status,'PLAYING');
});
test('첫 지구 길이와 다음 지구의 시드별 길이, 종료·엘리트 경계를 검사한다',()=>{
  const r=start('abc');
  assert.equal(r.rulesetVersion,3);
  assert.equal(r.context.length,5);
  assert.equal(r.context.limit,34);
  assert.deepEqual(progress('seed',r.context,'central'),{act:1,slot:2,length:5});
  const finale={...r.context,slot:5,stage:5,finale:true};
  const lengths=new Set();
  for(let i=0;i<50;i++) lengths.add(progress(String(i),finale,'canal').length);
  assert.deepEqual([...lengths].sort(),[3,4,5,6]);
  assert.deepEqual(progress('seed',finale,'underground'),{act:2,slot:1,length:3});
  assert.equal(similarity(r.context.pattern,r.context.pattern),13);
});

function finish(r,secret=false) {
  const preferred=secret && solve(r.context,r.state,{secret:true});
  const proof=preferred?.state?preferred:solve(r.context,r.state);
  assert.ok(proof.state,'완주 증명 '+r.context.stage);
  for(const step of proof.path) r=advance(r,step.offerId?'service':'move',step);
  assert.equal(r.status,'REWARD');
  return r;
}
function choose(r,id) {
  const districtId=id||r.next.district.id;
  const valid=r.pendingReward.filter(a=>!a.warnings.some(w=>w.districtId===districtId && w.missionOfferId==='STANDARD'));
  const item=valid.find(x=>!x.empty)||valid[0];
  return advance(r,'reward',{rewardId:item.id,districtId:id,missionOfferId:r.risk?'STANDARD':undefined});
}
test('v3 24구간을 진행하며 실제 비밀 노선 해금, 지구 선택, 귀환, 최근 10개 이력을 보존한다',()=>{
  let r=start('expedition-24',generate,'trial-1');
  const patterns=[],visited=[];
  for(let stage=1;stage<=24;stage++) {
    const c=r.context;
    assert.equal(c.stage,stage);
    assert.equal(c.finale,c.slot===c.length);
    assert.equal(c.elite,c.slot===c.length-1);
    assert.equal(c.mandatoryVia!=null,c.finale);
    if(c.slot===1) visited.push(c.district.id);
    patterns.push(c.pattern);
    assert.deepEqual(r.recent,patterns.slice(-10));
    const v=view(r);
    assert.equal(v.mission.pattern,undefined);
    assert.ok(v.mission.difficulty.name && v.mission.difficulty.text);
    assert.ok(v.map.width && v.map.height);
    r=finish(r,stage>1 && !r.secretUsed);
    const reward=view(r);
    assert.equal(!!reward.districtOffers,c.finale);
    let districtId;
    if(c.finale) {
      assert.equal(advance(r,'retire',{}).status,'RETIRED');
      const ids=reward.districtOffers.map(o=>o.id);
      assert.equal(ids.includes(c.district.id),false);
      assert.equal(ids.includes('underground'),r.secretUsed && c.district.id!=='underground');
      districtId=stage===5?'canal':ids.find(id=>!visited.includes(id) && id==='underground')||ids.find(id=>!visited.includes(id))||ids[0];
      assert.throws(()=>choose(r,c.district.id),/INVALID_INPUT/);
    } else assert.throws(()=>advance(r,'retire',{}),/INVALID_PHASE/);
    const preview=districtId?reward.districtOffers.find(x=>x.id===districtId).preview:reward.nextStagePreview;
    r=choose(JSON.parse(JSON.stringify(r)),districtId);
    assert.equal(r.status,'PLAYING');
    assert.deepEqual(JSON.parse(JSON.stringify(view(r).mission)),JSON.parse(JSON.stringify(preview)));
  }
  assert.equal(visited[1],'canal');
  assert.ok(visited.includes('underground'));
  assert.equal(r.completedStages,24);
});

test('시드 재현, 비밀 노선 없이 완주, 과거 10번째 지도 유사도 반영과 예산 소진을 확인한다',()=>{
  const opts={rulesetVersion:3,districtId:'central',slot:2,length:5,act:1};
  const item=generate('abc',2,opts);
  assert.deepEqual(item,generate('abc',2,opts));
  const recent=[item.context.pattern,...Array(9).fill({})],audit=[];
  const next=generate('abc',2,{...opts,recent,audit});
  assert.ok(audit.some(x=>x.similarity===13));
  assert.notDeepEqual(next.context.pattern,item.context.pattern);
  assert.throws(()=>generate('abc',2,{...opts,pool:budget(0)}),/GENERATION_UNAVAILABLE/);
  for(const districtId of ['central','waterfront','mountain','industrial','canal','underground']) {
    for(const slot of [1,2,3]) {
      const {context:c}=generate('ordinary',8+slot,{...opts,districtId,act:3,length:3,slot});
      assert.equal(c.pattern.fastestSecret,solve(c,initial(c),{services:false}).state.secretTaken);
      const ordinary={...c,city:{...c.city,edges:c.city.edges.map(e=>e.kind==='secret'?{...e,kind:'shortcut'}:e)}};
      assert.ok(solve(ordinary,initial(c),{services:false}).state,districtId+' '+slot);
      assert.equal(c.facilities.some(f=>f.kind==='switch'),c.city.edges.some(e=>e.kind==='secret'));
      if(c.optionalVia!=null) assert.ok(solve(c,initial(c),{optional:true}).state);
    }
  }
});

test('이전 최단 경로 이력에 따라 두 유형을 섞고 구버전 이력과 보상 예고를 보존한다',()=>{
  const build=recent=>generate('abc',7,{rulesetVersion:3,districtId:'central',slot:3,act:2,length:4,recent});
  const history=value=>Array.from({length:10},()=>({fastestSecret:value}));
  for(const value of [true,false]) {
    const recent=history(value);
    const item=build(recent);
    assert.equal(item.witness.state.secretTaken,!value);
    assert.equal(item.context.pattern.fastestSecret,!value);
    assert.deepEqual(build(JSON.parse(JSON.stringify(recent))),item);
    assert.deepEqual(build([{fastestSecret:!value},...recent]),item);
    assert.ok(solve(item.context,initial(item.context),{secret:true,services:false}).state);
  }
  assert.deepEqual(build([{},{}]),build([]));
  let checked=0;
  for(let i=0;i<16;i++) {
    const item=generate('contract-'+i,7,{rulesetVersion:3,slot:3,act:2,length:4});
    if(!item.risk) continue;
    assert.equal(item.risk.pattern.fastestSecret,item.riskWitness.state.secretTaken);
    checked++;
  }
  assert.ok(checked>0);
});

test('스위치 우회·무료 환승·거래를 포함한 짧은 지도에서 휴리스틱과 완전 탐색 결과가 같다',()=>{
  const {serviceOptions,legalMoves,won}=require('../lib/infinity/moves');
  for(const kind of ['shop','rest']) for(const stamina of [9,17,50]) {
    const c=fixture(kind).context;
    c.traits=['TRANSFER','INTERCHANGE','SWITCHBACK'];
    c.city.edges.push({id:3,a:0,b:2,kind:'road',bus:5,walk:13},{id:4,a:1,b:3,kind:'road',subway:10});
    c.event={id:'RAIL_OFF',at:8};
    c.limit=24;
    c.optionalVia=1;
    const origin=initial(c,1550,stamina);
    const winners=[];
    function search(s) {
      if(won(c,s)) {winners.push(s);return;}
      for(const m of legalMoves(c,s)) search(applyMove(c,s,m).state);
      for(const x of serviceOptions(c,s)) if(x.state) search(x.state);
    }
    search(origin);
    winners.sort((a,b)=>a.used-b.used || b.money-a.money || b.stamina-a.stamina);
    for(const secret of [true,false]) for(const optional of [true,false]) {
      const best=winners.find(s=>(!secret || s.secretTaken) && (!optional || s.optionalVisited));
      const proof=solve(c,origin,{optional,secret});
      assert.equal(proof.exact,true);
      const score=s=>s && [s.used,s.money,s.stamina];
      assert.deepEqual(score(proof.state),score(best));
    }
  }
});

test('구간 번호가 같은 v2·v3에서도 정산과 특성 설명이 각 버전의 수치를 지킨다',()=>{
  const {balance,rewards}=require('../lib/infinity/rewards');
  for(const v of [2,3]) {
    const run=start('reward',generate,'trial-1',v);
    const raw={...run.context,act:2,stage:8,slot:3,traits:['RECOVERY']};
    const c=balance(raw,'trial-1');
    const result=settle(c,{...initial(c),stamina:20});
    const trait=view({...run,context:c}).traits[0];
    if(v===2) {
      assert.match(trait.text,/15/);
      assert.equal(result.healed,25);
      assert.equal(c.payout,1100);
    } else {
      assert.match(trait.text,/ 5 /);
      assert.equal(result.healed,8);
      assert.equal(c.payout,950);
      assert.match(c.difficulty.text,/950원/);
      const finale=balance({...raw,length:3,finale:true},'trial-1');
      assert.equal(finale.payout,1750);
      assert.equal(rewards('abc',finale,result.resources).every(a=>a.trait),true);
      const ordinary=balance({...raw,length:6,slot:4},'trial-1');
      assert.equal(ordinary.payout,950);
      assert.equal(rewards('abc',ordinary,result.resources).filter(a=>a.trait).length,2);
    }
  }
});
