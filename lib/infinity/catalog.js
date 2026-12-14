'use strict';
const { createHash } = require('node:crypto');
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const version = 3;
const modes = ['walk','bus','subway'];
const nodes = '서문 북광장 시청 동문 주거지 중앙역 시장 상업지 공원 창고 강변 항구'.split(' ')
  .map((name,id) => ({id,name,x:[120,370,630,880][id%4],y:125+175*Math.floor(id/4)}));
const edges = [
  [0,1,10,8,5],[1,2,11,8,5],[2,3,10,8,5],[4,5,9,5],[5,6,13,5,6],[6,7,9,6],
  [8,9,8],[9,10,11,7],[10,11,9,6],[0,4,6],[4,8,7],[1,5,7,5,4],[5,9,7],
  [2,6,8,5,4],[6,10,7],[3,7,6],[7,11,7],[4,9,8],[5,10,9],[6,11,10],
  [0,5,7],[4,10,8]
].map(([a,b,walk,bus=null,subway=null],id)=>({id,a,b,walk,bus,subway}));
const city = {nodes,edges};
const traits = {
  LIGHT_STEP:['경량 보행','도보 체력 소모 ×0.65'],
  TRANSFER:['환승 기술','환승 추가 시간 3분 → 1분'],
  EXPRESS:['급행 이용','지하철 기본 시간 ×0.7 (올림)'],
  SWITCHBACK:['복합 동선','도보 직후 버스·지하철 −3분'],
  SHORTCUT:['도시 개척','서문–중앙역, 주거지–강변 도보 연결'],
  CONTRACT:['의뢰 전문가','의뢰를 완수하면 600원 추가'],
  RAINCOAT:['야외 장비','도보 −1분, 폭우의 시간·체력 페널티 무효'],
  RECOVERY:['회복 루틴','완주 시 체력 15 추가 회복']
};
const supplies = {CASH:['교통비',800,0],REST:['휴식',0,20],PACK:['정비',400,10]};
const events = {
  JAM:['버스 정체','버스 기본 시간 ×1.6',[10,15]],
  RAIN:['폭우','도보 기본 시간 ×1.4',[0,10,15]],
  RAIL_OFF:['철도 중단','지하철 탑승 불가',[12,18,22]]
};
const districts={
  central:{name:'중앙지구',hint:'중앙의 급행과 외곽 버스 노선을 비교하세요.',
    stations:'서문 북광장 시청 동문 주거지 중앙역 시장 상업지 공원 창고 강변 항구',site:'폐역 안내소'},
  waterfront:{name:'수변지구',hint:'강을 건너는 다리의 위치를 확인하세요.',
    stations:'해안길 북부두 등대곶 어시장 갈대숲 선착장 섬마을 방파제 염전 남부두 수문 항구',site:'등대 관측소'},
  mountain:{name:'산악지구',hint:'도보 고갯길과 터널을 지나는 대중교통을 비교하세요.',
    stations:'산자락 북고개 소나무봉 전망대 산장 서터널 동터널 능선 계곡 약수터 옛고개 휴양림',site:'산악 대피소'},
  industrial:{name:'산업지구',hint:'출입문 통제 전 통과하거나 외곽 물류선을 이용하세요.',
    stations:'기숙사 북문 제철소 화물역 공구동 정문 조립동 물류창고 차고지 남문 유통단지 부두',site:'관제센터'}
};
const legacyHash=hash({version:1,city,traits,supplies,events});
const currentTraits={...traits,SHORTCUT:['도시 개척','각 구간의 잠긴 도보 지름길 두 곳을 열어요.']};
const v2Hash=hash({version:2,city,traits:currentTraits,supplies,events,districts});
const allTraits={
  ...currentTraits,
  RECOVERY:['회복 루틴','완주 시 체력 5 추가 회복'],
  INTERCHANGE:['연결 운행','버스와 지하철 사이 환승 시 2분 단축'],
  SIDE_STREET:['골목 동선','버스·지하철 직후 도보 3분 단축'],
  FIELD_WORK:['현장 조사','한 구간에서 세 이동 수단을 모두 쓰고 완주하면 체력 20 추가 회복']
};
const combinations=[
  {id:'FOOTWORK',needs:['LIGHT_STEP','SIDE_STREET'],name:'가벼운 발걸음',text:'걸을 때 체력 소모 2 추가 감소 (최소 1)'},
  {id:'CONNECTION',needs:['TRANSFER','INTERCHANGE'],name:'바로 환승',text:'모든 환승 추가 시간 1분 → 0분'},
  {id:'SURVEY',needs:['CONTRACT','FIELD_WORK'],name:'교통 조사',text:'세 이동 수단을 모두 쓰고 완주하면 400원 추가'}
];
function synergies(owned) {
  return combinations.filter(x=>x.needs.every(id=>owned.includes(id))).map(x=>({...x,needs:[...x.needs]}));
}
const services={
  shop:[{id:'snack',name:'간식',cost:400,time:0,hp:15},{id:'meal',name:'도시락',cost:800,time:0,hp:35}],
  rest:[{id:'break',name:'잠깐 휴식',cost:0,time:4,hp:30}]
};
const catalogHash=hash({version,v2Hash,allTraits,combinations,services,atlas:1});
const hashes={1:legacyHash,2:v2Hash,3:catalogHash};
function compatible(v,digest) {
  return Number.isInteger(v) && Object.hasOwn(hashes,v) && digest===hashes[v];
}
module.exports = {version,city,modes,traits:currentTraits,districts,supplies,events,hash,catalogHash,legacyHash,
  hashes,compatible,allTraits,synergies,services};
