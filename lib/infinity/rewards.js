'use strict';
const {stream}=require('./rng');
const {traits,allTraits,synergies,supplies}=require('./catalog');
const {canFinish,budget}=require('./solver');
const {initial,applyMove,won}=require('./moves');

const replenish=(s,cash,hp)=>({money:Math.min(7500,s.money+cash),stamina:Math.min(100,s.stamina+hp)});
function settle(c,s) {
  const order=s.optionalVisited || (c.missionTemplateId==='RISK' && s.viaVisited);
  const bonus=order?c.bonus+(c.traits.includes('CONTRACT')?600:0):0;
  const field=c.traits.includes('FIELD_WORK') && s.usedModeMask===7?20:0;
  const recovery=field+(c.recovery??30)+(c.traits.includes('RECOVERY')?(c.length?5:15):0);
  const survey=c.length && field && c.traits.includes('CONTRACT')?400:0;
  const resources=replenish(s,c.payout+bonus+survey,recovery);
  return {order,bonus,payout:c.payout,recovery,resources,
    ...(c.length?{survey}:{}),
    gained:resources.money-s.money,healed:resources.stamina-s.stamina};
}
// Experimental profile, pinned per run. Keep the elite contract terms intact.
function balance(c,profile) {
  const normal=c.length?!c.elite && !c.finale:c.slot<=3;
  const board=profile==='trial-1'?{...c,profile,recovery:10,payout:normal?1100:c.payout}:{...c};
  if(!c.length) return board;
  // Keep introductory rewards. Later districts depend more on orders and stops.
  if(c.act>1) {
    const trial=profile==='trial-1';
    board.recovery=trial?3:6;
    if(c.missionTemplateId!=='RISK') board.payout=(normal?950:c.elite?1350:1750)+(trial?0:150);
  }
  const name=c.stage===1?'입문':c.finale?'지구 돌파':c.elite?'고난도':c.act===1?'기본':'탐험';
  const task=c.missionTemplateId==='RISK'?'의뢰 경유 필수':c.finale?'필수 경유 후 귀환 선택 가능':
    c.elite?'일부 구간 통행 제한':c.act>1?'완주 보급 감소 · 의뢰와 시설 활용':'일반 노선으로 완주 가능';
  const fatigue=c.extraFatigue?' · 매 이동 체력 '+c.extraFatigue+' 추가 소모':'';
  return {...board,difficulty:{name,text:task+fatigue+' · 완주 시 '+board.payout+'원, 체력 +'+(board.recovery??30)}};
}
function rewards(seed,c,resources) {
  const pick=stream(seed,c.stage,'reward');
  const deck=c.length?allTraits:traits;
  const elite=c.length?c.elite || c.finale:c.slot>=4;
  const pool=Object.keys(deck).sort().filter(id=>!c.traits.includes(id));
  const ids=[];
  while (pool.length && ids.length<(elite?3:2)) {
    const id=pick(pool);
    ids.push(id);
    pool.splice(pool.indexOf(id),1);
  }
  if (!elite) {
    const pool=['CASH','REST'];
    const useful=pool.filter(id=>id==='CASH'?resources.money<7500:resources.stamina<100);
    ids.push(pick((c.length || c.profile==='trial-1') && useful.length?useful:pool));
  }
  while (ids.length<3) ids.push(pick(Object.keys(supplies).sort().filter(id=>!ids.includes(id))));
  return ids.map(id=>{
    if (deck[id]) return {id,name:deck[id][0],text:deck[id][1],trait:true,resources};
    const [name,cash,hp]=supplies[id], after=replenish(resources,cash,hp);
    return {id,name,trait:false,text:[cash && '자금 +'+cash+'원',hp && '체력 +'+hp].filter(Boolean).join(' · '),
      resources:after,empty:after.money===resources.money && after.stamina===resources.stamina};
  });
}
// Check the inventory after each proposed reward, without rerolling the daily board.
function reaches(c,state,path) {
  if(!Array.isArray(path) || !path.length || path.length>c.limit) return false;
  for(const move of path) {
    if(!move || move.offerId) return false;
    const next=applyMove(c,state,move);
    if(!next.state) return false;
    state=next.state;
  }
  return won(c,state);
}
function checkOffers(r,routes) {
  const targets=[r.next,...(r.alternatives||[]),...(r.risk?[r.risk]:[])];
  const current=r.context.traits;
  const owned=synergies(current);
  const pool=budget(90000,900);
  function check(item) {
    const nextTraits=item.trait?[...current,item.id]:current;
    const effects=synergies(nextTraits).filter(x=>!owned.some(y=>y.id===x.id));
    const warnings=[];
    for(const target of targets) {
      const c={...target,traits:nextTraits};
      const s=initial(c,item.resources.money,item.resources.stamina);
      // Only a legal replay under this exact reward proves reachability.
      // A failed replay says nothing about other routes. Keep the full search.
      if(reaches(c,s,routes?.get(target))) continue;
      const playable=canFinish(c,s,{pool,max:15000});
      if(playable===null) throw Object.assign(Error('GENERATION_UNAVAILABLE'),{status:503});
      if(!playable) warnings.push({districtId:c.district.id,missionOfferId:target===r.risk?'RISK':'STANDARD',
        text:'이 보상으로는 다음 구간을 완주할 수 없어요. 다른 보상을 선택하세요.'});
    }
    return {...item,synergies:effects,warnings};
  }
  const offers=r.pendingReward.map(check);
  // Preserve every district choice when the carried resources cannot fund even
  // one way through. Generation proves all maps with this baseline inventory.
  if(targets.some(target=>offers.every(item=>item.warnings.some(w=>w.districtId===target.district.id &&
      w.missionOfferId===(target===r.risk?'RISK':'STANDARD'))))) {
    const {money,stamina}=r.lastResult.resources;
    offers[offers.length-1]=check({id:'SUPPORT',name:'출발 지원',trait:false,
      text:'자금 최소 4,200원 · 체력 100으로 출발',resources:{money:Math.max(4200,money),stamina:100}});
  }
  return offers;
}
module.exports={settle,rewards,balance,checkOffers};
