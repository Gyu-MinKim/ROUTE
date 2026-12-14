'use strict';
const {stream}=require('./rng');

const {districts}=require('./catalog');
function district(id) {
  const {name,hint}=districts[id];
  return {id,name,hint,axis:'x',split:500};
}
function choices(seed,stage,current) {
  const pick=stream(seed,stage,'district:offers');
  const remaining=Object.keys(districts).filter(id=>id!==current);
  const result=[];
  while(remaining.length) result.push(remaining.splice(remaining.indexOf(pick(remaining)),1)[0]);
  return result;
}

// Connect each side independently. Rotate the crossing axis between visits.
function layout(seed,stage,id,attempt) {
  const slot=(stage-1)%5;
  const pick=stream(seed,stage,'district:'+id+':roads',attempt);
  const weather=stream(seed,stage,'district:'+id+':event',attempt);
  const cycle=stream(seed,Math.ceil(stage/5),'district:'+id+':cycle');
  const pattern=(cycle([0,1,2])+slot)%3;
  const reverse=(cycle([0,1])+slot)%2;
  const hub=id==='central' && pattern===2;
  const horizontal=!hub && (cycle([0,1])+slot)%2===1;
  const jitter=()=>pick([-24,-12,0,12,24]);
  const nodes=districts[id].stations.split(' ').map((name,i)=>{
    const col=i%4,row=Math.floor(i/4);
    const x=horizontal?[140,500,860][row]:(hub?[105,310,690,895]:[110,365,635,890])[col];
    const y=horizontal?[72,218,364,510][col]:[115,300,485][row];
    return {id:i,name,x:x+jitter(),y:y+jitter()/(horizontal?6:1)};
  });
  const info=district(id);
  if(horizontal) Object.assign(info,{axis:'y',split:300});
  const edges=[];
  function add(a,b,kind,walk,bus=null,subway=null) {
    const e={id:edges.length,a,b,kind,walk,bus,subway};
    edges.push(e);
    return e;
  }
  const shortcuts=[];
  for(const start of [0,2]) {
    const cross=pick([0,1,2]);
    for(let row=0;row<3;row++) {
      const n=start+row*4;
      const rail=row===cross || (id==='central' && row===pattern);
      add(n,n+1,rail?'express':'road',pick([8,10,12]),rail?null:pick([4,5,7]),rail?pick([3,4,5]):null);
    }
    const gap=pick([0,1,2,3]);
    for(let i=0;i<4;i++) {
      const a=start+4*Math.floor(i/2)+i%2;
      if(i!==gap) add(a,a+4,'road',pick([6,7,8]),pick([null,4,5]));
    }
    const row=pick([0,4]), base=start+row;
    const direction=pick([0,1]);
    add(base+direction,base+5-direction,'road',pick([9,11,13]),pick([5,7]));
    const opposite=start+4-row;
    shortcuts.push([opposite+direction,opposite+5-direction]);
  }

  const rows=[0,1,2];
  const first=rows.splice(pick([0,1,2]),1)[0];
  const second=rows.splice(pick([0,1]),1)[0];
  const crossing=(row,...args)=>add(row*4+1,row*4+2,...args);
  const events={
    JAM:['버스 정체','버스 기본 시간 ×1.6'],RAIN:['폭우','도보 기본 시간 ×1.4'],
    RAIL_OFF:['철도 중단','지하철 탑승 불가']
  };
  function disruption(eventId) {
    const [name,effect]=events[eventId];
    return {id:eventId,name,effect,at:weather([6,9,12])};
  }
  function closure(edge,eventId,name) {
    const pair=nodes[edge.a].name+'–'+nodes[edge.b].name;
    return {id:eventId,name,effect:pair+' 구간 통행 중단',edgeIds:[edge.id],at:weather([10,13,16])};
  }
  let event;
  if(id==='waterfront') {
    crossing(first,'bridge',pick([9,12,13]),7);
    if(pattern===1) crossing(second,'bridge',10,null,5);
    if(pattern===2) event=closure(crossing(second,'ferry',null,4),'FERRY_OFF','연락선 운항 종료');
    else event=disruption(pattern===0?'RAIN':'JAM');
    info.hint=['다리 한 곳으로만 강을 건널 수 있어요.','두 다리의 버스와 철도 경로를 비교하세요.',
      '연락선이 끊기면 다리로 돌아가야 해요.'][pattern];
  } else if(id==='mountain') {
    crossing(first,'tunnel',null,6,5);
    const pass=crossing(second,'pass',pick([11,13,15]));
    if(pattern===1) crossing(rows[0],'pass',10);
    event=pattern===2?closure(pass,'PASS_OFF','고갯길 통제'):disruption(pattern===0?'RAIN':'RAIL_OFF');
  } else if(id==='industrial') {
    const gate=crossing(first,'gate',6,3);
    crossing(second,'bypass',14,null,8);
    if(pattern===1) crossing(rows[0],'bypass',13,9);
    event=closure(gate,'GATE_OFF','공단 출입 통제');
  } else if(hub) {
    nodes.push({id:12,name:'환승광장',x:500,y:300});
    for(const n of [1,2,5,6,9,10]) {
      if(n===5 || n===6) add(n,12,'express',6,null,3);
      else add(n,12,'road',9,5);
    }
    crossing(first===1?second:first,'road',11,7);
    event=disruption('RAIN');
    info.hint='환승광장에 급행이 모여요. 외곽에도 직통 버스가 있어요.';
  } else {
    crossing(first,'express',10,null,4);
    crossing(second,'road',10,5);
    if(pattern!==0) crossing(rows[0],'road',8,6);
    event=disruption(['JAM','RAIL_OFF','RAIN'][pattern]);
  }
  const closed=slot===3?pick(edges.filter(e=>[3,5].includes(Math.abs(e.a-e.b)))).id:null;
  for(const [a,b] of shortcuts) add(a,b,'shortcut',pick([4,5,6]));
  const start=pick([0,4,8]),dest=pick([3,7,11]);
  return {city:{nodes,edges},district:info,event,closed,variationId:pattern,
    start:reverse?dest:start,dest:reverse?start:dest,cityTemplateId:id,
    mandatoryVia:slot===4?pick([1,2,5,6,9,10]):null};
}
module.exports={districts,district,choices,layout};
