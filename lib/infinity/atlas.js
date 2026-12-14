'use strict';
const {districts:original,events}=require('./catalog');
const {stream}=require('./rng');

function extend(id,names) {
  return {...original[id],stations:original[id].stations+' '+names};
}
const districts={
  central:extend('central','박물관 공회당 시계탑 구청 학원가 도서관 대학로 체육관 미술관 버스역 성당 대극장'),
  waterfront:extend('waterfront','부표섬 수족관 백사장 조선소 도선장 돛대섬 유람선 바닷길 고래곶 모랫길 해녀촌 포구'),
  mountain:extend('mountain','오솔길 동굴 절벽길 구름재 야영장 숲길 사찰 대피소 매봉 솔밭 정상 샘터'),
  industrial:extend('industrial','발전소 보일러 급수탑 철길 정비소 공장길 공단역 자재동 연료고 방직동 부품동 하역장'),
  canal:{name:'운하지구',hint:'수문이 닫히기 전에 건너거나 화물교로 돌아가세요.',site:'옛 수문실',
    stations:'물길 갑문 운하역 강철교 제방길 예인선 북수로 수문탑 부교 수위계 도크 선로 수리창 창고길 해운관 인양장 준설장 흰등대 배수장 수상가 석탄항 남수로 풍차둑 수문촌'},
  underground:{name:'지하지구',hint:'급행 터널과 걸어서 통과할 수 있는 지하 통로가 있어요.',site:'폐쇄 승강장',
    stations:'지하문 지하상가 암반길 중앙홀 환기탑 승강장 집수정 지하역 대합실 배전실 광차역 지하광장 개찰구 비상구 승강기 역무실 방공호 지하도 굴착장 통신실 수직갱 대피실 보관소 분기점'}
};

const facilities={
  switch:['스위치','이곳을 지나면 이번 구간의 비밀 노선이 열려요.'],
  shop:['상점','교통비로 간식을 사서 체력을 회복할 수 있어요.'],
  rest:['휴게소','잠시 쉬어 가면 체력을 회복할 수 있어요.']
};

function layout(seed,stage,id,attempt=0,{slot,length,act}) {
  if(!Object.hasOwn(districts,id)) throw Error('INVALID_DISTRICT');
  const random=key=>stream(seed,stage,'atlas:'+id+':'+key,attempt);
  const pick=random('roads'), position=random('stations'), weather=random('event');
  const cycle=stream(seed,act,'atlas:'+id+':cycle');
  const pattern=(cycle([0,1,2])+slot+attempt)%3;
  const axis=(cycle([0,1])+slot+attempt)%2?'y':'x';
  const reverse=pick([true,false]);
  const [rows,left,right]=pick([[2,2,2],[3,2,2],[4,2,2],[3,2,3],[4,3,2],[3,3,3],[4,3,3]]);
  const cols=left+right, width=Math.max(720,(axis==='x'?cols:rows)*232), height=(axis==='x'?rows:cols)*200;
  const {name,hint,stations}=districts[id];
  const district={id,name,hint,axis,split:(axis==='x'?width:height)*left/cols};
  const nodes=[], edges=[], names=stations.split(' ');
  const indices=Array.from({length:rows},(_,i)=>i);
  const take=(list,choose=pick)=>list.splice(list.indexOf(choose(list)),1)[0];
  function station(col,row) {
    const x=(axis==='x'?col:row),y=(axis==='x'?row:col);
    const id=nodes.length;
    nodes.push({id,name:take(names,position),
      x:Math.round((x+.5)*width/(axis==='x'?cols:rows))+position([-16,-8,0,8,16]),
      y:y*200+100+position([-12,-6,0,6,12])});
    return id;
  }
  function add(a,b,kind,walk,bus=null,subway=null) {
    const edge={id:edges.length,a,b,kind,walk,bus,subway};
    edges.push(edge);
    return edge;
  }

  // Build two independent banks, numbered outwards from the crossing. The row
  // lengths may taper. Keep one level connection per row pair outside all locks.
  const loops=[];
  function bank(direction,depth) {
    const longRow=pick(indices);
    const grid=indices.map(row=>{
      const count=depth===3 && (row===longRow || pick([true,true,false]))?3:2;
      return Array.from({length:count},(_,i)=>station(direction===1?left+i:left-i-1,row));
    });
    const railRow=pick(indices);
    for(const [row,line] of grid.entries()) {
      for(let i=1;i<line.length;i++) {
        const rail=row===railRow || (id==='underground' && pattern===1) || (id==='central' && i===1 && pattern===2);
        if(rail) add(line[i],line[i-1],'express',pick([7,9,11]),null,pick([3,4,5]));
        else add(line[i],line[i-1],'road',pick([6,8,10]),pick([4,5,6]));
      }
    }
    const shortcuts=[],extras=[];
    for(let row=1;row<rows;row++) {
      const prev=grid[row-1],line=grid[row],n=Math.min(prev.length,line.length);
      // Quays follow the water. Freight lines run outside the factories.
      const spine=id==='waterfront'?0:id==='industrial'?n-1:id==='mountain'?row%n:pick([0,n-1]);
      for(let i=0;i<n;i++) {
        const pair=[prev[i],line[i]];
        if(i===spine) add(...pair,'road',pick([5,6,7]),pick([4,5,null]));
        else extras.push(pair);
        if(i>0) shortcuts.push(pick([[prev[i-1],line[i]],[prev[i],line[i-1]]]));
      }
    }
    add(...take(shortcuts),'shortcut',pick([4,5,6]));
    // One diagonal per cell at most. Only redundant links can close on elite stages.
    const extra=[...extras,...shortcuts];
    const count=Math.min(extra.length,rows-1+pick([0,1]));
    for(let i=0;i<count;i++) loops.push(add(...take(extra),'road',pick([7,9,10]),pick([5,6,null])));
    return grid;
  }
  const west=bank(-1,left),east=bank(1,right);
  const from=reverse?east:west, to=reverse?west:east;
  const closed=slot===length-1 && slot>1?pick(loops).id:null;
  const entry=pick(indices),exit=pick(indices.filter(row=>Math.abs(entry-row)===1));
  const first=pick([entry,exit]), others=indices.filter(i=>i!==first), second=take(others);
  const crossing=(row,...args)=>add(west[row][0],east[row][0],...args);
  function disruption(key) {
    const [name,effect]=events[key];
    return {id:key,name,effect,at:weather([6,9,12])};
  }
  function closure(edge,key,name) {
    const pair=nodes[edge.a].name+'–'+nodes[edge.b].name;
    return {id:key,name,effect:pair+' 구간 통행 중단',edgeIds:[edge.id],at:weather([10,13,16])};
  }
  let event;
  if(id==='waterfront') {
    crossing(first,'bridge',pick([9,10,12]),6);
    if(pattern===1) crossing(second,'bridge',10,null,5);
    if(pattern===2) event=closure(crossing(second,'ferry',null,4),'FERRY_OFF','연락선 운항 종료');
    else event=disruption(pattern===0?'RAIN':'JAM');
    district.hint=['다리가 한 곳뿐이에요. 강을 건널 위치를 확인하세요.','두 다리의 버스와 급행을 비교하세요.',
      '연락선이 끊기면 다리를 이용할 수 있어요.'][pattern];
  } else if(id==='mountain') {
    crossing(first,'pass',pick([10,12,14]));
    crossing(second,'tunnel',null,6,4);
    if(pattern===2 && others.length) event=closure(crossing(pick(others),'pass',8),'PASS_OFF','고갯길 통제');
    else event=disruption(pattern===1?'RAIL_OFF':'RAIN');
  } else if(id==='industrial') {
    crossing(first,'bypass',13,null,7);
    event=closure(crossing(second,'gate',6,3),'GATE_OFF','공단 출입 통제');
    if(others.length && pattern===1) crossing(pick(others),'bypass',12,8);
  } else if(id==='canal') {
    crossing(first,'bridge',12,null,6);
    event=closure(crossing(second,'gate',7,4),'GATE_OFF','수문 폐쇄');
    if(others.length && pattern!==0) {
      crossing(pick(others),'ferry',null,5);
      district.hint='수문이 닫혀도 화물교와 연락선을 이용할 수 있어요.';
    }
  } else if(id==='underground') {
    crossing(first,'tunnel',pick([8,10]),null,4);
    crossing(second,'road',6);
    if(others.length && pattern===2) crossing(pick(others),'tunnel',null,null,3);
    event=disruption('RAIL_OFF');
    district.hint='막차가 끊기면 터널이나 지하 통로를 걸어서 건너세요.';
  } else {
    crossing(first,'express',9,null,4);
    crossing(second,'road',9,5);
    if(others.length && pattern!==0) crossing(pick(others),'road',8,6);
    event=disruption(['JAM','RAIL_OFF','RAIN'][pattern]);
  }

  // The switch sits at the near mouth of a diagonal passage. The opposite
  // endpoint is on a different row so it never duplicates an ordinary crossing.
  const secret=add(from[entry][0],to[exit][0],'secret',pick([3,4,5]));
  const [startRow,destRow]=pick([[entry,exit],[entry,entry],[exit,exit]]);
  const start=from[startRow].at(-1),dest=to[destRow].at(-1);
  const stops=[];
  function place(kind,node) {
    const [name,hint]=facilities[kind];
    stops.push({id:kind,node,kind,name,hint});
  }
  place('switch',secret.a);
  const services=['shop','rest'];
  const nearby=[secret.b,...from[startRow].slice(1,-1),...to[destRow].slice(1,-1)];
  if(startRow!==entry) nearby.push(from[startRow][0]);
  if(destRow!==exit) nearby.push(to[destRow][0]);
  const mandatoryVia=slot===length?take(nearby):null;
  place(take(services),nearby.length?take(nearby):pick([from[exit][0],to[entry][0]]));
  if(nodes.length>=16 && nearby.length && pick([false,true])) place(services[0],take(nearby));
  return {city:{width,height,nodes,edges},district,event,closed,variationId:pattern,
    start,dest,cityTemplateId:id,mandatoryVia,facilities:stops};
}
module.exports={layout,districts};
