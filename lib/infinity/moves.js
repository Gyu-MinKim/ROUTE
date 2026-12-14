'use strict';
const {modes,services} = require('./catalog');
const switchAt=(c,node)=>c.facilities?.some(f=>f.kind==='switch' && f.node===node);
const initial = (c,money=4200,stamina=100) => ({
  node:c.start,used:0,money,stamina,rem:0,usedModeMask:0,lastMode:null,viaVisited:false,optionalVisited:false,
  ...(c.facilities?{secretOpen:switchAt(c,c.start),secretTaken:false,usedServices:[]}: {})
});
const won = (c,s) => s.node===c.dest && (c.mandatoryVia==null || s.viaVisited);
function lock(c,s,id) {
  if (id===c.closed) return '폐쇄';
  if (c.event?.edgeIds?.includes(id) && s.used>=c.event.at) return c.event.name;
  const kind=c.city.edges[id]?.kind;
  if (kind==='secret' && !s.secretOpen) return '스위치 경유 필요';
  if (kind) return kind==='shortcut' && !c.traits.includes('SHORTCUT') ? '도시 개척 필요' : undefined;
  if (id===22) {
    const visited=(c.mandatoryVia!=null && s.viaVisited) || (c.optionalVia!=null && s.optionalVisited);
    return c.traits.includes('LOCAL_GUIDE') && visited ? undefined : '경유 후 개방';
  }
  if (id>=20 && !c.traits.includes('SHORTCUT')) return '도시 개척 필요';
}
function quoteMove(c,s,{edgeId,to,mode}) {
  const e=c.city.edges[edgeId];
  if (!e || edgeId!==e.id || !modes.includes(mode) || !e[mode] ||
      !((s.node===e.a && to===e.b)||(s.node===e.b && to===e.a)) || won(c,s))
    return {invalid:'이동 불가'};
  const locked=lock(c,s,edgeId);
  if (locked) return {invalid:locked};
  const ev=c.event && s.used>=c.event.at ? c.event.id : null;
  const walk=mode==='walk', rail=mode==='subway';
  if (rail && ev==='RAIL_OFF') return {invalid:'철도 중단'};
  const has=id=>c.traits.includes(id);
  const rain=walk && ev==='RAIN' && !has('RAINCOAT');
  const jam=mode==='bus' && ev==='JAM';
  const raw=e[mode], base=Math.ceil(raw*(rain?140:jam?160:100)/100);
  const transfer=!walk && s.rem>0;
  const cost=walk || transfer ? 0 : rail ? 1550 : 1500;
  let stamina=Math.ceil(base*(walk?(has('LIGHT_STEP')?65:100):rail?15:30)/100);
  let time=base;
  const effects=[];
  if (rain || jam) effects.push((rain?'폭우 +':'정체 +')+(base-raw));
  if (rail && has('EXPRESS')) {
    time=Math.ceil(base*70/100);
    effects.push('급행 −'+(base-time));
  }
  if (transfer) {
    const extra=has('TRANSFER')?(c.length && has('INTERCHANGE')?0:1):3;
    if (!extra) effects.push('바로 환승');
    time+=extra;
    effects.push('환승 +'+extra);
  }
  if (!walk && s.lastMode==='walk' && has('SWITCHBACK')) {
    time-=3;
    effects.push('복합 동선 −3');
  }
  if (transfer && has('INTERCHANGE') && ((rail && s.lastMode==='bus') || (mode==='bus' && s.lastMode==='subway'))) {
    time-=2;
    effects.push('연결 운행 −2');
  }
  if (walk && has('SIDE_STREET') && ['bus','subway'].includes(s.lastMode)) {
    time-=3;
    effects.push('골목 동선 −3');
  }
  if (walk && has('RAINCOAT')) {
    time--;
    effects.push(ev==='RAIN'?'야외 장비 −1·폭우 무효':'야외 장비 −1');
  }
  if (walk && has('LIGHT_STEP')) effects.push('경량 보행 체력 ×0.65');
  if (walk && c.length && has('LIGHT_STEP') && has('SIDE_STREET')) {
    stamina=Math.max(1,stamina-2);
    effects.push('가벼운 발걸음');
  }
  if(c.extraFatigue) {
    stamina+=c.extraFatigue;
    effects.push('장거리 이동 체력 '+c.extraFatigue+' 추가 소모');
  }
  if (e.kind==='secret') effects.push('비밀 노선');
  if (!e.kind && edgeId===22) effects.push('지역 기록');
  else if (e.kind==='shortcut' || (!e.kind && edgeId>=20)) effects.push('도시 개척');
  if (time<1) effects.push('최소 1분');
  time=Math.max(1,time);
  const invalid=s.used+time>c.limit?'시간 부족':cost>s.money?'자금 부족':stamina>s.stamina?'체력 부족':null;
  return {raw,time,cost,stamina,transfer,rem:walk?Math.max(0,s.rem-time):30,effects,invalid};
}
function applyMove(c,s,a) {
  const q=quoteMove(c,s,a);
  if (q.invalid) return {invalid:q.invalid};
  return {quote:q,state:{node:a.to,used:s.used+q.time,money:s.money-q.cost,stamina:s.stamina-q.stamina,
    usedModeMask:s.usedModeMask | (1<<modes.indexOf(a.mode)),rem:q.rem,lastMode:a.mode,viaVisited:s.viaVisited || a.to===c.mandatoryVia,
    optionalVisited:s.optionalVisited || a.to===c.optionalVia,
    ...(c.facilities?{secretOpen:s.secretOpen || switchAt(c,a.to),
      secretTaken:s.secretTaken || c.city.edges[a.edgeId].kind==='secret',usedServices:s.usedServices}: {})}};
}
// A purchase spends the whole shop visit. Rest advances the event and transfer clocks.
function serviceOptions(c,s) {
  if(!c.facilities || won(c,s)) return [];
  const options=[];
  for(const f of c.facilities) {
    if(f.node!==s.node || s.usedServices.includes(f.id)) continue;
    for(const {id,name,cost,time,hp} of services[f.kind] || []) {
      const healed=Math.min(hp,100-s.stamina);
      const disabled=!healed?'체력이 가득 찼어요.':s.money<cost?'자금 부족':s.used+time>=c.limit?'시간 부족':null;
      const state=disabled?null:{...s,used:s.used+time,money:s.money-cost,stamina:s.stamina+healed,
        rem:Math.max(0,s.rem-time),usedServices:[...s.usedServices,f.id]};
      options.push({id:f.id+'/'+id,name,cost,time,healed,disabled,state});
    }
  }
  return options;
}
function options(c,s) {
  const out=[];
  for (const e of c.city.edges) {
    if (e.a!==s.node && e.b!==s.node) continue;
    for (const mode of modes) if (e[mode]) {
      const a={edgeId:e.id,to:s.node===e.a?e.b:e.a,mode};
      out.push({...a,quote:quoteMove(c,s,a)});
    }
  }
  return out;
}
const legalMoves=(c,s)=>options(c,s).filter(a=>!a.quote.invalid);
module.exports={initial,won,lock,quoteMove,applyMove,options,legalMoves,serviceOptions};
