'use strict';
const {allTraits,synergies}=require('./catalog');

function migrateJournal(db) {
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='infinity_journal'").get()) return;
  // Only infer discoveries for which there is stored evidence. Older saves do
  // not contain a complete traversal history and must never be rewritten.
  db.exec(`
    CREATE TABLE infinity_journal(
      guest_id TEXT NOT NULL REFERENCES guest_slots(id) ON DELETE CASCADE,
      entry TEXT NOT NULL, PRIMARY KEY(guest_id,entry));
    INSERT OR IGNORE INTO infinity_journal
      SELECT guest_id,'district:' || coalesce(snapshot_json->>'$.context.district.id','central') FROM infinity_runs;
    INSERT OR IGNORE INTO infinity_journal
      SELECT guest_id,'trait:' || value FROM infinity_runs,json_each(snapshot_json,'$.context.traits');
    INSERT OR IGNORE INTO infinity_journal
      SELECT guest_id,'district:' || district_id FROM reward_choices JOIN infinity_runs ON run_id=id WHERE district_id IS NOT NULL;
    INSERT OR IGNORE INTO infinity_journal
      SELECT guest_id,'site:exploration' FROM infinity_runs WHERE snapshot_json->>'$.rescue.earnedAt' IS NOT NULL;
  `);
}

// These writes share the run transaction, including failures and rewinds.
function record(db,guest,r,old,type,input) {
  const add=entry=>db.prepare('INSERT OR IGNORE INTO infinity_journal VALUES (?,?)').run(guest,entry);
  if(!old || type==='reward') {
    add('district:'+(r.context.district?.id||'central'));
    if(type==='reward' && r.context.traits.includes(input.rewardId)) {
      add('trait:'+input.rewardId);
      if(r.context.length) for(const effect of synergies(r.context.traits)) add('synergy:'+effect.id);
    }
  }
  if(type==='move') {
    const c=old.context;
    if(c.exploration?.node===input.to) add('site:exploration');
    if(c.facilities?.some(f=>f.node===input.to && f.kind==='switch')) add('site:switch');
    if(c.city.edges[input.edgeId].kind==='secret') add('site:secret');
  }
  if(type==='service') {
    const used=r.state.usedServices.at(-1);
    add('site:'+r.context.facilities.find(f=>f.id===used).kind);
  }
}
function journal(db,guest) {
  const {districts}=require('./atlas');
  const entries=new Set(db.prepare('SELECT entry FROM infinity_journal WHERE guest_id=?').all(guest).map(row=>row.entry));
  const groups=[];
  function group(id,name,items) {
    groups.push({id,name,entries:items.map(([key,title,text,hint],index)=>{
      const found=entries.has(id+':'+key);
      // Hidden entries have opaque IDs and no unrevealed name or passive effect.
      return {id:id+'-'+index,name:found?title:'???',text:found?text:hint,found};
    })});
  }
  group('district','지구',Object.entries(districts).map(([id,d])=>[id,d.name,d.hint,
    id==='underground'?'비밀 노선을 이용한 뒤 지구를 돌파하세요.':'지구 돌파 후 새로운 지구로 출발하세요.']));
  group('site','탐험과 시설',[
    ['exploration','탐험지','경유 후 구간을 완주하면 도전당 한 번 구조권 획득','목적지 밖에 표시된 탐험지를 찾아보세요.'],
    ['shop','상점','자금을 써서 체력 회복','이동 중 간식이나 도시락을 구매하세요.'],
    ['rest','휴식처','시간을 써서 체력 회복','시간이 남을 때 쉬었다 가세요.'],
    ['switch','스위치','이 지도에서 비밀 노선 개방','잠긴 노선이 있는 지도의 스위치를 방문하세요.'],
    ['secret','비밀 노선','지구 돌파 후 지하지구 선택 가능','스위치를 방문하고 열린 노선을 지나세요.']
  ]);
  group('trait','특성',Object.entries(allTraits).map(([id,[name,text]])=>[id,name,text,'완주 보상으로 새로운 특성을 선택하세요.']));
  group('synergy','조합 효과',synergies(Object.keys(allTraits)).map(({id,name,text})=>[id,name,text,'함께 효과를 내는 특성을 한 도전에서 모으세요.']));
  return {groups};
}
module.exports={migrateJournal,record,journal};
