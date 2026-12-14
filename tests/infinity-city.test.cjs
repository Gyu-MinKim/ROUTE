'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {advance}=require('../lib/infinity/run');
const {root,verify,hash,digest,sceneInput,introHash,fresh,publicView,replay}=require('../tools/infinity-city-fixtures.cjs');
const {evaluate}=require('../tools/infinity-city-boundaries.cjs');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const load=name=>JSON.parse(read('server/'+name+'.json'));
const inputs=load('inputs'),expected=load('expected'),probes=load('boundary-inputs'),answers=load('boundary-expected');
const sample=name=>JSON.parse(read('public/'+name+'.json'));

test('city-v1 기본 검사는 대표 18개만 재생성하고 원본 파일과 경로·자원 해시를 대조한다',()=>{
  const {cases}=verify();
  assert.equal(cases.size,18);
  assert.equal(load('summary').representativeFiles,cases.size);
  for(const [name,{run,source}] of Object.entries(inputs)) {
    const bytes=read('public/'+name+'.json');
    const result=expected[name];
    assert.equal(digest(bytes),result.publicSha256,name);
    assert.deepEqual(publicView(run),JSON.parse(bytes),name);
    assert.equal(hash(sceneInput(JSON.parse(bytes))),result.sceneSeed,name);
    assert.deepEqual(replay(run.context,run.state,result.path),result.resources,name);
    if(source.kind==='play') {
      const replayed=source.actions.reduce((r,[type,input])=>advance(r,type,input),fresh());
      assert.deepEqual(publicView(replayed),JSON.parse(bytes),name+' action replay');
    } else {
      assert.equal(source.kind,'generated');
      assert.ok(!result.ordinary.resources.secretTaken && result.secret.resources.secretTaken);
    }
  }
});

test('공개 시험 입력은 재실행 정보, 비공개 보상과 도전 시드를 포함하지 않는다',()=>{
  for(const [name,{run}] of Object.entries(inputs)) {
    const r=sample(name);
    assert.equal(r.status,'PLAYING');
    assert.equal(r.pendingReward,null);
    assert.equal(JSON.stringify(r).includes(run.seed),false);
    for(const hidden of ['seed','next','alternatives','risk','catalogHash','checkpoint','witness','createdAt','recent','context'])
      assert.equal(Object.hasOwn(r,hidden),false,name+' '+hidden);
  }
  assert.throws(()=>publicView({...fresh(),status:'FAILED'}));
  const leaking=fresh();
  leaking.context.city={...leaking.context.city,nodes:[{id:0,seed:'hidden'}]};
  assert.throws(()=>publicView(leaking),/private field/);
});

test('도시 입력은 사건·시설·스위치·이동·재개·구조 뒤에도 같은 지도에서 일정하다',()=>{
  assert.equal(hash(sceneInput(sample('intro'))),introHash);
  assert.equal(introHash,'5e6df83fcc01c1c6bd98dc99ac028522d61ec4f195878f99c9f95bfd58e1e006');
  for(const group of [['intro','moved'],['central-before','central-after','central-shop-before','central-shop-after'],
    ['central-rescue-before','central-rescue-after','central-rest-before','central-rest-after']]) {
    const first=sceneInput(sample(group[0]));
    for(const name of group) assert.deepEqual(sceneInput(sample(name)),first,name);
  }
  assert.equal(sample('central-before').resources.secretOpen,false);
  assert.equal(sample('central-after').resources.secretOpen,true);
  assert.equal(sample('central-shop-before').secretUsed,true);
  assert.equal(sample('central-shop-after').serviceLog.at(-1).cost,400);
  assert.equal(sample('central-rest-after').serviceLog.at(-1).time,4);
  assert.equal(sample('central-rescue-after').lastRescue.stage,3);
  const r=sample('central-before'),staticInput=sceneInput(r);
  r.map.nodes.reverse();
  r.map.edges.reverse();
  r.map.edges[0].lock='다른 현재 상태';
  r.mission.facilities.reverse();
  r.resources.money=0;
  r.version++;
  r.runId='unrelated';
  assert.deepEqual(sceneInput(r),staticInput);
  r.map.nodes[0].x++;
  assert.notEqual(hash(sceneInput(r)),hash(staticInput));
});

test('고정 지구 표본이 두 축, 작은 지도와 큰 지도, 수변 병목·수문·여러 교통수단을 포함한다',()=>{
  const boards=Object.keys(inputs).map(sample);
  const ids=new Set(boards.map(r=>r.mission.district.id));
  assert.deepEqual([...ids].sort(),['canal','central','industrial','mountain','underground','waterfront']);
  assert.equal(new Set(boards.map(r=>r.mission.district.axis)).size,2);
  assert.equal(sample('canal-006').map.nodes.length,8);
  assert.equal(sample('central-039').map.nodes.length,24);
  assert.equal(sample('canal-000').mission.event.id,'GATE_OFF');
  const coast=sample('waterfront-000').map;
  assert.ok(coast.nodes.some(n=>n.name.includes('섬')) && coast.nodes.some(n=>/해안|백사장|바닷길/.test(n.name)));
  assert.equal(sample('waterfront-001').map.edges.filter(e=>e.kind==='bridge').length,1);
  assert.ok(boards.some(r=>r.map.nodes.some(n=>n.name.length>=4)));
  assert.ok(boards.some(r=>r.map.edges.some(e=>e.walk && e.bus && e.subway)));
});

test('서버 전용 경계 입력 21건을 독립 재실행하고 마감·자원·환승·경유를 확인한다',()=>{
  assert.equal(probes.length,21);
  assert.equal(Object.keys(answers).length,21);
  for(const item of probes)
    assert.deepEqual(evaluate(inputs[item.base].run,item),answers[item.id],item.id);
  const end=answers['deadline-equal'];
  assert.deepEqual([end.terminal.status,end.state.used,end.state.money,end.state.stamina],['success',5,0,0]);
  assert.equal(answers['deadline-late'].quote.invalid,'시간 부족');
  assert.equal(answers['money-short'].quote.invalid,'자금 부족');
  assert.equal(answers['stamina-short'].quote.invalid,'체력 부족');
  assert.equal(answers['transfer-last-minute'].quote.cost,0);
  assert.equal(answers['transfer-expired'].quote.invalid,'자금 부족');
  assert.equal(answers['transfer-walk-expiry'].state.rem,0);
  assert.equal(answers['missed-via'].terminal.code,'NO_MOVES');
  assert.equal(answers['visited-via'].terminal.status,'success');
});

test('스위치·시설 재사용·구조권 소진·사건 경계 및 솔버 예산 소진 판정이 맞다',()=>{
  assert.equal(answers['secret-locked'].quote.invalid,'스위치 경유 필요');
  assert.equal(answers['secret-crossing'].secretUsed,true);
  for(const key of ['shop-reuse','rest-reuse']) assert.deepEqual(answers[key],{error:'INVALID_INPUT',status:400});
  assert.equal(answers.rescue.lastRescue.stage,3);
  assert.equal(answers['rescue-spent'].status,'FAILED');
  assert.equal(answers['gate-before'].lock,null);
  assert.equal(answers['gate-closed'].lock,'수문 폐쇄');
  const limited=answers['solver-exhausted'];
  assert.equal(limited.proof.exact,false);
  assert.equal(limited.proof.reason,'SEARCH_BUDGET_EXCEEDED');
  assert.equal(limited.terminal.status,'playing');
  assert.equal(answers['solver-impossible'].terminal.code,'NO_PATH');
});
