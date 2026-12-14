'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {generate}=require('../lib/infinity/generator');
const {layout,districts}=require('../lib/infinity/districts');
const {hash,legacyHash}=require('../lib/infinity/catalog');
const {start,advance,view}=require('../lib/infinity/run');
const {initial,applyMove,won,lock,legalMoves}=require('../lib/infinity/rules');
const {solve}=require('../lib/infinity/solver');

function complete(run,order=false) {
  const proof=solve(run.context,run.state,{optional:order});
  assert.ok(proof.state);
  for(const move of proof.path) run=advance(run,'move',move);
  assert.equal(run.status,'REWARD');
  return run;
}
function take(r,districtId) {
  return advance(r,'reward',{rewardId:r.pendingReward[0].id,missionOfferId:r.risk?'STANDARD':undefined,districtId});
}

test('지구별 연결망, 두 방향 지형, 시드 재현, 실제 견적 및 선택 의뢰의 완주를 검증한다',()=>{
  for(const id of Object.keys(districts)) {
    const shapes=new Set(),axes=new Set(),kinds=new Set(),sizes=new Set();
    let previous;
    for(const stage of [6,7,8,9,10,11,12,13,14,15]) {
      const options={districtId:id,previous};
      const item=generate('district-coverage',stage,options);
      assert.deepEqual(item,generate('district-coverage',stage,options));
      const {context:c,witness}=item;
      const {nodes,edges}=c.city;
      assert.equal(c.district.id,id);
      previous=c.pattern;
      axes.add(c.district.axis);
      sizes.add(nodes.length);
      shapes.add(hash(edges.map(e=>[e.a,e.b])));
      const pairs=new Set();
      for(const [index,e] of edges.entries()) {
        assert.equal(e.id,index);
        assert.ok(nodes[e.a] && nodes[e.b] && e.a!==e.b);
        pairs.add([e.a,e.b].sort().join('-'));
        kinds.add(e.kind);
        if(e.kind==='shortcut') {
          assert.ok(lock(c,initial(c),e.id));
          assert.equal(lock({...c,traits:['SHORTCUT']},initial(c),e.id),undefined);
        }
      }
      assert.equal(pairs.size,edges.length);
      if(id==='waterfront') assert.equal(c.district.hint.includes('연락선'),edges.some(e=>e.kind==='ferry'));
      if(c.event.edgeIds) for(const n of c.event.edgeIds) {
        const e=edges[n],s={...initial(c),node:e.a,used:c.event.at-1};
        assert.ok(legalMoves(c,s).some(m=>m.edgeId===n));
        assert.equal(lock(c,{...s,used:c.event.at},n),c.event.name);
        assert.ok(!legalMoves(c,{...s,used:c.event.at}).some(m=>m.edgeId===n));
      }
      const replay=witness.path.reduce((s,a)=>applyMove(c,s,a).state,initial(c));
      assert.ok(won(c,replay));
      assert.ok(replay.used<=c.limit);
      if(c.optionalVia!=null) {
        const delivery=solve(c,initial(c),{optional:true});
        assert.equal(delivery.state?.optionalVisited,true);
        if(c.exploration) assert.ok(delivery.state.used>=replay.used+2);
      }
      if(item.risk) assert.ok(won(item.risk,item.riskWitness.state));
    }
    assert.equal(axes.size,2);
    assert.ok(shapes.size>=8);
    if(id==='central') assert.deepEqual([...sizes].sort(),[12,13]);
    for(const kind of {central:['express'],waterfront:['bridge','ferry'],mountain:['tunnel','pass'],industrial:['gate','bypass']}[id])
      assert.ok(kinds.has(kind),kind);
  }
});

test('1000×600 지도 안에 역과 144×136 터치 영역을 겹치지 않게 배치한다',()=>{
  for(const id of Object.keys(districts)) for(let seed=0;seed<20;seed++) for(let stage=6;stage<=10;stage++) {
    const {city:{nodes},district}=layout(String(seed),stage,id,0);
    for(const a of nodes) {
      assert.ok(a.x>=72 && a.x<=928 && a.y>=52 && a.y<=516);
      for(const b of nodes.slice(a.id+1))
        assert.ok(Math.abs(a.x-b.x)>=144 || Math.abs(a.y-b.y)>=136);
      if(id!=='central') assert.equal(a[district.axis]<district.split,a.id%4<2);
    }
  }
});

test('돌파 후 귀환 또는 세 지구 중 하나를 선택하고 이후 다섯 구간과 예고가 일치한다',()=>{
  let r=start('abc',generate,'base',2);
  assert.equal(r.rulesetVersion,2);
  for(let i=1;i<=5;i++) {
    r=complete(r);
    if(i<5) {
      assert.equal(view(r).districtOffers,null);
      assert.throws(()=>take(r,'mountain'),/INVALID_INPUT/);
      r=take(r);
    }
  }
  const screen=view(r);
  assert.equal(screen.rescue.available,false);
  assert.deepEqual(screen.districtOffers.map(o=>o.id).sort(),['industrial','mountain','waterfront']);
  assert.deepEqual(screen.nextStagePreview,screen.districtOffers[0].preview);
  assert.equal(take(r).context.district.id,screen.districtOffers[0].id);
  assert.equal(view(advance(r,'retire',{})).districtOffers,null);
  assert.throws(()=>take(r,'central'),/INVALID_INPUT/);
  for(const o of screen.districtOffers) {
    let next=take(r,o.id);
    assert.deepEqual(view(next).mission,o.preview);
    assert.deepEqual(o.preview.stationNames,next.context.city.nodes.map(n=>n.name));
    for(let i=6;i<=10;i++) {
      assert.equal(next.context.district.id,o.id);
      next=complete(next);
      if(i<10) next=take(next);
    }
    const offers=view(next).districtOffers;
    assert.equal(offers.length,3);
    assert.ok(!offers.some(x=>x.id===o.id));
    assert.ok(offers.some(x=>x.id==='central'));
  }
});

test('v1 시드와 예전 카탈로그는 고정 지도를 유지하고 지구·구조권을 부여하지 않는다',()=>{
  assert.equal(legacyHash,'96380217f5db9fdf46996a22a0877524628146d03febd355a6b4c2fafa9924ae');
  let r=start('abc',generate,'base',1);
  for(let stage=1;stage<=5;stage++) {
    r=complete(r);
    assert.equal(view(r).districtOffers,null);
    assert.equal(view(r).rescue,null);
    r=take(r);
  }
  assert.equal(r.context.cityTemplateId,'A');
  assert.equal(r.context.stage,6);
});
