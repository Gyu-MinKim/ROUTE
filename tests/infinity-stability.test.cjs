'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {start,advance,view}=require('../lib/infinity/run');
const {generate}=require('../lib/infinity/generator');
const {initial}=require('../lib/infinity/moves');
const {solve,budget,canFinish}=require('../lib/infinity/solver');
const {checkOffers}=require('../lib/infinity/rewards');

function fixture() {
  const nodes=Array.from({length:4},(_,id)=>({id,name:String(id)}));
  const edges=[
    {id:0,a:0,b:1,walk:3,kind:'road'},
    {id:1,a:1,b:2,subway:3,kind:'road'},
    {id:2,a:0,b:2,walk:9,kind:'road'}
  ];
  return {city:{nodes,edges},district:{id:'central'},length:4,stage:3,slot:3,start:0,dest:2,traits:[],
    facilities:[],limit:6,optionalVia:null,mandatoryVia:null};
}
const route=[{edgeId:0,to:1,mode:'walk'},{edgeId:1,to:2,mode:'subway'}];
const item=(money,stamina,id='CASH',trait=false)=>({id,trait,resources:{money,stamina}});
function offers(c,witness,items) {
  const run={context:{traits:[]},next:c,pendingReward:items,lastResult:{resources:{money:0,stamina:1}}};
  return checkOffers(run,new Map([[c,witness]]));
}
test('생성 경로는 보상마다 실제 자금·체력·시간·특성으로 검증한다',()=>{
  const c=fixture();
  const items=[item(1550,4),item(1549,4),item(1550,3)];
  assert.deepEqual(offers(c,route,items).map(o=>o.warnings.length),[0,1,1]);
  const tight={...c,limit:5};
  assert.deepEqual(offers(tight,route,[item(1550,4),item(1550,4,'RAINCOAT',true)]).map(o=>o.warnings.length),[1,0]);
  for(const patch of [{mandatoryVia:3},{event:{id:'RAIL_OFF',at:3}},{closed:1},
    {city:{...c.city,edges:c.city.edges.map(e=>e.id===1?{...e,kind:'secret'}:e)}}]) {
    const [blocked]=offers({...c,...patch},route,[item(7500,100),item(7500,100)]);
    assert.equal(blocked.warnings.length,1);
  }
});
test('잘못된 경로나 다른 지구·위험 의뢰의 경로는 대체 경로 탐색과 지원 보상을 막지 않는다',()=>{
  const c={...fixture(),limit:9};
  for(const witness of [route,route.slice(0,1),[null],[{offerId:'site/rest'}],[{edgeId:99}],undefined]) {
    // The subway witness is unaffordable. A valid walking route still exists.
    const result=offers(c,witness,[item(0,9),item(0,8)]);
    assert.deepEqual(result.map(o=>o.warnings.length),[0,1]);
  }
  const alternate={...c,district:{id:'mountain'},limit:6};
  const risk={...c,mandatoryVia:1,missionTemplateId:'RISK'};
  const run={context:{traits:[]},next:c,alternatives:[alternate],risk,
    pendingReward:[item(0,9),item(0,1),item(0,5)],lastResult:{resources:{money:0,stamina:5}}};
  const maps=new Map([[alternate,route],[risk,[{edgeId:2,to:2,mode:'walk'}]]]);
  const withReplay=checkOffers(run,maps);
  assert.deepEqual(withReplay,checkOffers(run));
  assert.deepEqual(withReplay[0].warnings.map(w=>[w.districtId,w.missionOfferId]),[['mountain','STANDARD'],['central','RISK']]);
  assert.equal(withReplay.at(-1).id,'SUPPORT');
  assert.deepEqual(withReplay.at(-1).warnings,[]);
});
test('구조 재검사는 이미 쓴 시설과 필수 경유를 지키고, 예산 소진은 미확정으로 남긴다',()=>{
  const c={...fixture(),limit:10,mandatoryVia:1,facilities:[{node:1,id:'X',kind:'rest'}]};
  const s=initial(c,1550,3);
  assert.equal(canFinish(c,s,{pool:budget()}),true);
  assert.equal(canFinish(c,{...s,usedServices:['X']},{pool:budget()}),false);
  assert.equal(canFinish(c,s,{pool:budget(0)}),null);
  assert.equal(canFinish(c,s,{pool:budget(1)}),null);
  assert.equal(canFinish(c,s,{pool:budget(1000,-10)}),null);
  assert.equal(canFinish(c,s,{pool:budget(),max:1}),null);
});
test('빠른 검사가 놓친 50회 경로도 정식 탐색으로 판정하고 총 탐색량을 제한한다',()=>{
  const nodes=Array.from({length:51},(_,id)=>({id}));
  const edges=nodes.slice(1).map(({id})=>({id:id-1,a:id-1,b:id,walk:1,kind:'road'}));
  const c={...fixture(),city:{nodes,edges},dest:50,limit:50};
  const s=initial(c);
  const pool=budget(160,2000);
  assert.equal(canFinish(c,s,{pool,max:128}),true);
  assert.ok(160-pool.remaining>48 && 160-pool.remaining<=128);
  assert.equal(solve(c,s).path.length,50);
});
test('여섯 지구의 실제 완주 가능 여부가 정식 탐색과 일치한다',()=>{
  for(const districtId of ['central','waterfront','mountain','industrial','canal','underground']) {
    for(const slot of [2,3]) {
      const {context}=generate('compare-existence',10+slot,{rulesetVersion:3,act:3,length:3,slot,districtId});
      for(const [money,stamina] of [[0,1],[1500,19],[4200,100]]) {
        const c={...context,traits:['EXPRESS','LIGHT_STEP','SIDE_STREET']};
        const s=initial(c,money,stamina);
        const reference=solve(c,s,{pool:budget(30000,3000)});
        assert.ok(reference.exact);
        assert.equal(canFinish(c,s,{pool:budget(30000,3000)}),!!reference.state);
      }
    }
  }
});
test('생성기 증명과 경로 객체가 저장본과 공개 미리보기에 포함되지 않는다',()=>{
  const r=start('private-proof',generate,'trial-1');
  const first=solve(r.context,r.state);
  const build=(...args)=>{
    const generated=generate(...args);
    generated.witness.path[0].sentinel='temporary-proof';
    return generated;
  };
  const reward=first.path.reduce((run,m)=>advance(run,'move',m,build),r);
  assert.equal(reward.status,'REWARD');
  for(const record of [reward,view(reward)]) {
    assert.doesNotMatch(JSON.stringify(record),/temporary-proof|riskWitness|witness|"routes"/);
    assert.ok(!Object.values(record).some(v=>v instanceof Map));
  }
  assert.deepEqual(reward,first.path.reduce((run,m)=>advance(run,'move',m),r));
});

test('저체력 장기 플레이의 보상·구조 중단 두 표본은 적은 탐색으로 시설 경유를 확인한다',()=>{
  const {layout}=require('../lib/infinity/atlas');
  const specs=[
    {seed:152,stage:12,district:'underground',attempt:0,length:3,act:4,limit:56,money:4250,hp:33},
    {seed:234,stage:19,district:'central',attempt:2,length:4,act:5,limit:41,money:7500,hp:29}
  ];
  for(const spec of specs) {
    const {seed,stage,district,attempt,length,act,limit,money,hp}=spec;
    const board=layout(seed.toString(16).padStart(32,'0'),stage,district,attempt,{slot:1,length,act});
    const traits=['RECOVERY','SWITCHBACK','EXPRESS','TRANSFER','CONTRACT','INTERCHANGE','RAINCOAT','SIDE_STREET','SHORTCUT','FIELD_WORK'];
    if(seed===234) traits.push('LIGHT_STEP');
    const c={...board,stage,slot:1,length,act,traits,limit,extraFatigue:3,mandatoryVia:null,optionalVia:null};
    const initialState=initial(c,money,hp);
    const reference=solve(c,initialState,{pool:budget(30000,4000)});
    assert.ok(reference.exact && reference.path.some(a=>a.offerId));
    const pool=budget(128,2000);
    assert.equal(canFinish(c,initialState,{pool,max:128}),true);
    assert.ok(128-pool.remaining<=16);
    assert.deepEqual(initialState,initial(c,money,hp));
  }
});
