'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {layout,districts}=require('../lib/infinity/atlas');
const {districts:original}=require('../lib/infinity/catalog');
const {generateV3}=require('../lib/infinity/expedition');
const {solve,budget}=require('../lib/infinity/solver');
const {initial,lock,applyMove,won,serviceOptions}=require('../lib/infinity/moves');

const boundaries={
  central:['express','road'],waterfront:['bridge','ferry'],mountain:['pass','tunnel'],
  industrial:['bypass','gate'],canal:['bridge','gate','ferry'],underground:['road','tunnel']
};

// Every station remains reachable on foot, without traits, even when the
// scheduled closure and the elite roadblock are both active.
function checkNetwork(c) {
  const {nodes,edges}=c.city;
  const pairs=new Set(),adjacent=nodes.map(()=>[]);
  for(const [i,e] of edges.entries()) {
    assert.equal(e.id,i);
    assert.ok(nodes[e.a] && nodes[e.b] && e.a!==e.b);
    assert.ok(e.walk || e.bus || e.subway);
    pairs.add([e.a,e.b].sort().join('/'));
    if(!e.walk || e.id===c.closed || c.event.edgeIds?.includes(i) || ['secret','shortcut'].includes(e.kind)) continue;
    adjacent[e.a].push(e.b);
    adjacent[e.b].push(e.a);
  }
  assert.equal(pairs.size,edges.length);
  const reached=new Set([c.start]);
  for(const node of reached) for(const other of adjacent[node]) reached.add(other);
  assert.equal(reached.size,nodes.length);
}

test('v3 지구별 역 수·축·횡단 구조를 바꾸고, 모든 통제 이후에도 기본 도보망을 유지한다',()=>{
  assert.deepEqual(Object.keys(districts).sort(),Object.keys(boundaries).sort());
  assert.equal(Object.keys(original).length,4);
  for(const [id,expected] of Object.entries(boundaries)) {
    const shapes=new Set(),counts=new Set(),axes=new Set(),kinds=new Set(),services=new Set();
    for(let i=0;i<48;i++) {
      const length=3+i%4,slot=1+Math.floor(i/4)%length;
      const args=['atlas-'+i,i+6,id,i%3,{slot,length,act:2}];
      const c=layout(...args);
      assert.deepEqual(c,layout(...args));
      const {nodes,edges,width,height}=c.city,{axis,split}=c.district;
      assert.equal(c.district.id,id);
      assert.equal(c.closed!=null,slot===length-1);
      assert.equal(c.mandatoryVia!=null,slot===length);
      assert.equal(new Set(nodes.map(n=>n.name)).size,nodes.length);
      for(const [i,n] of nodes.entries()) {
        assert.equal(n.id,i);
        assert.ok(n.x>=96 && n.x<=width-96 && n.y>=84 && n.y<=height-84);
        for(const other of nodes.slice(i+1)) assert.ok(Math.abs(n.x-other.x)>=160 || Math.abs(n.y-other.y)>=136);
      }
      const side=i=>nodes[i][axis]<split;
      assert.notEqual(side(c.start),side(c.dest));
      const crossings=edges.filter(e=>side(e.a)!==side(e.b));
      for(const e of crossings) {
        assert.ok(e.kind==='secret' || expected.includes(e.kind));
        kinds.add(e.kind);
      }
      assert.equal(edges.filter(e=>e.kind==='shortcut').length,2);
      assert.equal(crossings.filter(e=>e.kind==='secret').length,1);
      const secret=crossings.find(e=>e.kind==='secret');
      assert.equal(c.facilities.find(f=>f.kind==='switch').node,secret.a);
      assert.equal(side(secret.a),side(c.start));
      const reserved=[c.start,c.dest,c.mandatoryVia].filter(n=>n!=null);
      for(const f of c.facilities) {
        assert.ok(nodes[f.node] && !reserved.includes(f.node));
        assert.ok(typeof f.id==='string' && f.name && f.hint);
        reserved.push(f.node);
        services.add(f.kind);
      }
      assert.equal(new Set(c.facilities.map(f=>f.id)).size,c.facilities.length);
      if(nodes.length<16) assert.equal(c.facilities.length,2);
      checkNetwork(c);
      shapes.add(JSON.stringify(edges.map(e=>[e.a,e.b])));
      counts.add(nodes.length);
      axes.add(axis);
    }
    assert.ok(shapes.size>30 && axes.size===2 && counts.size>=5,id);
    assert.ok(Math.min(...counts)<=10 && Math.max(...counts)>=20,id);
    assert.deepEqual([...kinds].sort(),[...expected,'secret'].sort());
    assert.deepEqual([...services].sort(),['rest','shop','switch']);
  }
});

test('여섯 지구의 실제 제한 시간 안에서 비밀 노선, 상점 구매, 휴식 경로를 재생한다',()=>{
  const used=new Set();
  for(const districtId of Object.keys(boundaries)) for(const slot of [1,3]) {
    const pool=budget(120000,10000);
    const {context:c}=generateV3('atlas-play',5+slot,{districtId,slot,length:3,act:2,pool});
    const secret=c.city.edges.find(e=>e.kind==='secret');
    const start=initial(c);
    assert.ok(lock(c,start,secret.id));
    function proof(ctx,state,options={}) {
      const route=solve(ctx,state,{services:false,max:6000,pool,...options});
      assert.ok(route.state,ctx.district.id+' '+route.reason);
      return route.path;
    }
    let state=start;
    for(const action of proof(c,start,{secret:true})) {
      if(action.edgeId===secret.id) assert.equal(state.secretOpen,true);
      state=applyMove(c,state,action).state;
    }
    assert.ok(won(c,state) && state.secretTaken && state.used<=c.limit);
    for(const f of c.facilities) {
      if(f.kind==='switch') continue;
      state=start;
      for(const action of proof({...c,optionalVia:f.node},start,{optional:true})) {
        state=applyMove(c,state,action).state;
        if(state.node===f.node) break;
      }
      const offer=serviceOptions(c,state).find(o=>o.id.startsWith(f.id+'/') && o.state);
      assert.ok(offer);
      state=offer.state;
      for(const action of proof(c,state)) state=applyMove(c,state,action).state;
      assert.ok(won(c,state) && state.used<=c.limit);
      used.add(f.kind);
    }
  }
  assert.deepEqual([...used].sort(),['rest','shop']);
});
