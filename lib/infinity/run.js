'use strict';
const {randomUUID,randomBytes}=require('node:crypto');
const {hashes,version,allTraits,traits:oldTraits,synergies}=require('./catalog');
const {choices:districtChoices}=require('./districts');
const {nextDistricts,progress}=require('./expedition');
const {canFinish,budget}=require('./solver');
const {initial,applyMove,terminalStatus,options,lock,serviceOptions}=require('./rules');
const {generate}=require('./generator');
const {settle,rewards,balance,checkOffers}=require('./rewards');

function reject(message,status=400) {throw Object.assign(Error(message),{status});}
function start(seed=randomBytes(16).toString('hex'),build=generate,profile='base',rulesetVersion=version) {
  const legacy=rulesetVersion===1;
  const context=balance(build(seed,1,{legacy,rulesetVersion}).context,profile);
  return {runId:randomUUID(),seed,profile,rulesetVersion,catalogHash:hashes[rulesetVersion],status:'PLAYING',version:0,
    ...(context.length?{recent:[context.pattern],secretUsed:false,serviceSpend:0,serviceLog:[]}:{}),
    rescue:legacy?null:{available:false,used:false,earnedAt:null,usedAt:null},lastRescue:null,
    completedStages:0,optionalCount:0,totalUsedTime:0,context,state:initial(context),path:[],
    pendingReward:null,next:null,lastResult:null,createdAt:new Date().toISOString()};
}

function explored(r) {
  const site=r.context.exploration;
  return !!site && r.path.some(a=>a.to===site.node);
}
const finale=c=>c.finale ?? c.slot===5;

// Store exactly the missions shown on the reward screen. Never reroll a preview.
function prepareNext(r,build) {
  const c=r.context, legacy=r.rulesetVersion===1;
  const stage=c.stage+1;
  let targets=[c.district?.id];
  if(!legacy && finale(c)) targets=c.length?nextDistricts(r):districtChoices(r.seed,stage,c.district.id);
  const generated=targets.map(districtId=>build(r.seed,stage,{
    districtId,legacy,previous:c.pattern,rulesetVersion:r.rulesetVersion,
    ...(c.length?{recent:r.recent,...progress(r.seed,c,districtId)}:{})
  }));
  const mission=ctx=> {
    const next=balance(ctx,r.profile);
    if(!next.exploration || !r.rescue?.earnedAt) return next;
    return {...next,exploration:null};
  };
  r.next=mission(generated[0].context);
  r.alternatives=targets.length>1?generated.slice(1).map(item=>mission(item.context)):null;
  r.risk=generated[0].risk?mission(generated[0].risk):null;
  // Pass verified routes directly to checkOffers. Never persist or expose them.
  if(c.length) {
    const routes=new Map([[r.next,generated[0].witness?.path]]);
    if(r.risk) routes.set(r.risk,generated[0].riskWitness?.path);
    r.alternatives?.forEach((ctx,i)=>routes.set(ctx,generated[i+1].witness?.path));
    return routes;
  }
}

function rescue(r,end) {
  if(!r.rescue?.available || !r.checkpoint) return false;
  // A rewind may only return the player to a verified, playable start.
  const checkpoint=r.context.length?{...r.checkpoint,usedServices:r.state.usedServices}:r.checkpoint;
  const playable=canFinish(r.context,checkpoint,{pool:budget(12000,120)});
  if(playable===null) reject('GENERATION_UNAVAILABLE',503);
  if(!playable) return false;
  const stage=r.context.stage;
  r.rescue={...r.rescue,available:false,used:true,usedAt:stage};
  r.lastRescue={stage,reason:end.reason,message:`구조권을 사용해 ${stage}구간 출발 시점으로 돌아왔어요.`};
  r.state=checkpoint;
  if(r.context.length) {
    r.serviceSpend=0;
    r.serviceLog=[];
  }
  r.checkpoint=null;
  r.path=[];
  return true;
}

function advance(old,type,input,build=generate) {
  const r={...old,version:old.version+1,lastRescue:null}, c=r.context;
  const reward=r.status==='REWARD';
  if(r.singleStage && reward) reject('INVALID_PHASE',409);
  if (r.status!=='PLAYING' && !reward) reject('INVALID_PHASE',409);
  if (type==='abandon' || (type==='retire' && reward && finale(c))) {
    r.status=type==='retire'?'RETIRED':'ABANDONED';
    r.alternatives=r.risk=r.next=r.pendingReward=r.checkpoint=null;
    return r;
  }
  if (type==='reward' && reward) {
    const item=r.pendingReward.find(x=>x.id===input.rewardId);
    if (!item) reject('INVALID_INPUT');
    const contract=input.missionOfferId;
    if (r.risk ? !['STANDARD','RISK'].includes(contract) : contract!==undefined) reject('INVALID_INPUT');
    let target=contract==='RISK'?r.risk:r.next;
    if(input.districtId!==undefined) {
      target=r.alternatives && [r.next,...r.alternatives].find(x=>x.district.id===input.districtId);
      if(!target) reject('INVALID_INPUT');
    }
    if(item.warnings?.some(w=>w.districtId===target.district.id && w.missionOfferId===(contract||'STANDARD')))
      reject('INVALID_INPUT');
    r.context={...target,traits:item.trait?[...c.traits,item.id]:c.traits};
    if(target.length) {
      r.recent=[...(r.recent||[]),target.pattern].slice(-10);
      r.serviceSpend=0;
      r.serviceLog=[];
    }
    r.state=initial(r.context,item.resources.money,item.resources.stamina);
    r.checkpoint=r.rescue?.available?r.state:null;
    r.path=[];
    r.status='PLAYING';
    r.alternatives=r.risk=r.next=r.pendingReward=null;
  } else if (type==='move' && !reward) {
    const {edgeId,to,mode}=input;
    const {state,quote,invalid}=applyMove(c,r.state,{edgeId,to,mode});
    if (invalid) reject(invalid.includes('부족')?'NOT_ENOUGH_RESOURCE':'ILLEGAL_MOVE');
    r.path=[...r.path,{from:r.state.node,edgeId,to,mode,...quote}];
    r.state=state;
    if(state.secretTaken) r.secretUsed=true;
  } else if (type==='service' && !reward) {
    const offer=serviceOptions(c,r.state).find(x=>x.id===input.offerId);
    if(!offer?.state) reject('INVALID_INPUT');
    // Display history only. State and serviceSpend already include this transaction.
    const {name,cost,time,healed}=offer;
    r.serviceLog=[...(r.serviceLog??[]),{node:r.state.node,afterMove:r.path.length,name,cost,time,healed}];
    r.state=offer.state;
    r.serviceSpend=(r.serviceSpend??0)+cost;
  } else reject('INVALID_PHASE',409);
  const end=terminalStatus(r.context,r.state);
  if (end.status==='failed') {
    if(type==='service') reject('INVALID_INPUT');
    if(type==='move' && rescue(r,end)) return r;
    r.checkpoint=null;
    r.status='FAILED';
    r.endCode=end.code;
    r.endReason=end.reason;
  }
  if (end.status==='success') {
    const result=settle(c,r.state);
    r.checkpoint=null;
    const rescueEarned=!!r.rescue && !r.rescue.earnedAt && explored(r);
    if(rescueEarned) r.rescue={...r.rescue,available:true,earnedAt:c.stage};
    r.completedStages++;
    r.totalUsedTime+=r.state.used;
    r.optionalCount+=Number(result.order);
    r.lastResult={stage:c.stage,...result,rescueEarned,used:r.state.used,
      spent:r.path.reduce((n,a)=>n+a.cost,r.serviceSpend||0),fatigue:r.path.reduce((n,a)=>n+a.stamina,0)};
    r.state={...r.state,...result.resources};
    r.status='REWARD';
    if(r.singleStage) return r; // The central demo ends after normal settlement.
    const routes=prepareNext(r,build);
    r.pendingReward=rewards(r.seed,c,result.resources);
    if(c.length) r.pendingReward=checkOffers(r,routes);
  }
  return r;
}
function preview(c) {
  if (!c) return null;
  const {city,traits,pattern,...mission}=c;
  return {...mission,stationNames:city.nodes.map(n=>n.name),exploration:c.exploration??null};
}
function view(r) {
  const {runId,status,version,rulesetVersion,completedStages,totalUsedTime,optionalCount,
    pendingReward,lastResult,endReason,path,state:s,context:c}=r;
  const traits=c.length?allTraits:oldTraits;
  const choices=status==='PLAYING'?options(c,s).map(({quote,...a})=>({...a,...quote})):[];
  const services=status==='PLAYING'?serviceOptions(c,s).map(({id,name,cost,time,healed,disabled,state})=>{
    const price=cost?cost+'원':time+'분';
    const risk=cost?'교통비가 줄어요.':'환승 시간과 사건 시각도 흘러가요.';
    if(state && terminalStatus(c,state).status==='failed') disabled='이용 후 목적지에 도착할 수 없어요.';
    return {id,name,text:price+' 사용 · 체력 +'+healed+' · 한 곳당 1회. '+risk,disabled};
  }):[];
  return {profile:r.profile||'base',challengeDay:r.challengeDay||null,runId,status,version,rulesetVersion,completedStages,totalUsedTime,optionalCount,
    pendingReward,lastResult,endCode:r.endCode,endReason,path,stage:c.stage,act:c.act,mission:preview(c),
    rescue:r.rescue??null,lastRescue:r.lastRescue??null,
    ...(c.length?{services,serviceLog:r.serviceLog??[],secretUsed:r.secretUsed,synergies:synergies(c.traits)}:{}),
    districtOffers:status==='REWARD' && r.alternatives?[r.next,...r.alternatives].map(ctx=>({
      ...ctx.district,preview:preview(ctx)
    })):null,
    missionOffers:r.risk?[r.next,r.risk].map((ctx,i)=>({
      id:i?'RISK':'STANDARD',kind:i?'RISK':'STANDARD',preview:preview(ctx),
      successPayout:ctx.payout,optionalPayout:ctx.bonus
    })):null,
    nextStagePreview:preview(r.next),traits:c.traits.map(id=>({id,name:traits[id]?.[0]??id,text:traits[id]?.[1]??''})),
    resources:{...s,limit:c.limit,explored:explored(r)},map:{width:c.city.width,height:c.city.height,
      nodes:c.city.nodes,edges:c.city.edges.map(e=>({...e,lock:lock(c,s,e.id)}))},
    moves:choices.filter(a=>!a.invalid),blockedMoves:choices.filter(a=>a.invalid),
    seed:['RETIRED','FAILED','ABANDONED'].includes(status)?r.seed:undefined};
}
module.exports={start,advance,view,reject};
