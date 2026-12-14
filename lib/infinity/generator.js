'use strict';
const {city,events,hash}=require('./catalog');
const {stream}=require('./rng');
const {solve,budget}=require('./solver');
const {initial,applyMove,legalMoves}=require('./rules');
const {districts,district,layout}=require('./districts');

function candidate(seed,stage,attempt) {
  const slot=(stage-1)%5+1,act=Math.ceil(stage/5);
  const map=stream(seed,stage,'map',attempt), event=stream(seed,stage,'event',attempt);
  const fixed=attempt===-1 || stage===1;
  const start=fixed?0:map([0,4,8]),dest=fixed?3:map([3,7,11]);
  const mandatoryVia=slot===5?(fixed?5:map([5,6,9,10])):null;
  const optionalVia=slot>=2 && slot<=4?(fixed?1:map(city.nodes.map(n=>n.id).filter(i=>i!==start && i!==dest))):null;
  const closed=slot===4?(fixed?17:map([17,18,19])):null;
  const id=slot===5?'RAIL_OFF':stage===1?null:fixed?'JAM':
    event(slot<=2?['JAM','RAIL_OFF','RAIN',null]:['JAM','RAIL_OFF','RAIN']);
  const at=id?(fixed?events[id][2][0]:event(events[id][2])):null;
  return {city,cityTemplateId:'A',missionTemplateId:mandatoryVia!=null?'VIA':optionalVia!=null?'ORDER':'ARRIVE',
    variationId:closed,stage,slot,act,start,dest,mandatoryVia,optionalVia,closed,
    event:id?{id,at,name:events[id][0],effect:events[id][1]}:null,limit:65,traits:[],
    payout:[1600,1600,1600,1900,2200][slot-1],bonus:optionalVia==null?0:slot===4?900:600};
}

function unavailable() {
  throw Object.assign(Error('GENERATION_UNAVAILABLE'),{status:503});
}
function generateLegacy(seed,stage,{pool=budget(),audit=[]}={}) {
  let backup, standard;
  for (const attempt of [0,1,2,3,4,5,6,7,-1]) {
    if (pool.remaining<=0 || performance.now()>pool.until) unavailable();
    const c=candidate(seed,stage,attempt);
    const result=solve(c,initial(c),{pool});
    const record={attempt,expanded:result.expanded,reason:result.reason,hash:hash(c)};
    audit.push(record);
    if (!result.state) continue;
    const percent=Math.max(115,[160,145,135,125,130][c.slot-1]-Math.min(15,3*(c.act-1)));
    c.limit=Math.ceil(result.state.used*percent/100);
    if (c.limit>65) {record.reason='LIMIT';continue;}
    const start=initial(c);
    const item={context:c,witness:result,attempt};
    // Prefer attainable orders and at least two distinct starts in normal slots.
    if (c.optionalVia!=null) {
      const order=solve(c,start,{pool,optional:true});
      record.expanded+=order.expanded;
      if (!order.state) {record.reason=order.reason;continue;}
    }
    if (c.slot===4) {
      standard??=item;
      const risk={...c,mandatoryVia:c.optionalVia,optionalVia:null,payout:2800,missionTemplateId:'RISK'};
      const proof=solve(risk,start,{pool});
      record.expanded+=proof.expanded;
      if (!proof.state || proof.state.used-result.state.used<2) {
        record.reason=proof.reason || 'LOW_RISK';
        continue;
      }
      return {...item,risk,riskWitness:proof};
    }
    backup??=item;
    if (c.slot<=3) {
      const first=result.path[0];
      const varied=legalMoves(c,start).some(a=>{
        if (a.edgeId===first.edgeId && a.mode===first.mode) return false;
        const alt=solve(c,applyMove(c,start,a).state,{pool});
        record.expanded+=alt.expanded;
        return !!alt.state;
      });
      if (!varied) {record.reason='NARROW';continue;}
    }
    return item;
  }
  if (standard && pool.remaining>0 && performance.now()<=pool.until) return standard;
  if (backup && pool.remaining>0 && performance.now()<=pool.until) return backup;
  unavailable();
}

// Check optional destinations with the same solver and deadline as actual play.
// Prefer a real detour. An intermediate stop on the witness is a safe fallback.
function orderFor(c,route,pick,pool,record) {
  const visited=new Set([c.start,...route.path.map(a=>a.to)]);
  const side=c.city.nodes.map(n=>n.id).filter(i=>!visited.has(i));
  for(let i=0;i<5 && side.length;i++) {
    const via=side.splice(side.indexOf(pick(side)),1)[0];
    const risk={...c,mandatoryVia:via,optionalVia:null,payout:2800,missionTemplateId:'RISK'};
    const proof=solve(risk,initial(risk),{pool});
    record.expanded+=proof.expanded;
    if(!proof.state || proof.state.used<route.state.used+2) continue;
    // A mandatory mission can pass the destination first. An optional order cannot.
    const order=solve({...c,optionalVia:via},initial(c),{pool,optional:true});
    record.expanded+=order.expanded;
    if(order.state) return {via,risk,proof};
  }
  return {via:pick(route.path.slice(0,-1)).to};
}

function generate(seed,stage,options={}) {
  const {pool=budget(),audit=[],districtId='central',previous,legacy=false,rulesetVersion}=options;
  if(legacy || rulesetVersion===1) return generateLegacy(seed,stage,{pool,audit});
  if(rulesetVersion===3) {
    const {intro,generateV3}=require('./expedition');
    return stage===1?intro(generate(seed,1,{pool,audit})):generateV3(seed,stage,{...options,pool,audit});
  }
  if(!Object.hasOwn(districts,districtId)) throw Error('INVALID_DISTRICT');
  // The opening commute remains the common 34-minute tutorial board.
  if(stage===1 && districtId==='central') {
    const intro=generateLegacy(seed,stage,{pool,audit});
    intro.context.district=district('central');
    intro.context.city={...city,edges:city.edges.map(e=>({...e,
      kind:e.id>=20?'shortcut':e.subway?'express':'road'}))};
    return intro;
  }
  let backup;
  const wantRisk=stage%5===4 && stream(seed,stage,'district:'+districtId+':contract')([false,true,true,true]);
  for(let attempt=0;attempt<9;attempt++) {
    if(pool.remaining<=0 || performance.now()>pool.until) unavailable();
    const c={...candidate(seed,stage,attempt),...layout(seed,stage,districtId,attempt),optionalVia:null};
    const route=solve(c,initial(c),{pool});
    const record={attempt,expanded:route.expanded,reason:route.reason,hash:hash(c.city)};
    audit.push(record);
    if(!route.state) continue;
    const percent=Math.max(115,[160,145,135,125,130][c.slot-1]-Math.min(15,3*(c.act-1)));
    c.limit=Math.ceil(route.state.used*percent/100);
    if(c.limit>65) {record.reason='LIMIT';continue;}
    const item={context:c,witness:route,attempt};
    const modes=route.path.map(a=>a.mode).join('/');
    const {axis,split}=c.district;
    const crossings=c.city.edges.filter(e=>(c.city.nodes[e.a][axis]<split)!==(c.city.nodes[e.b][axis]<split));
    const boundary=crossings.map(e=>e.kind+e.a).sort().join('/');
    c.pattern={modes,boundary};
    const repeated=previous && (previous.modes===modes || previous.boundary===boundary);
    let detour=false;
    if(c.slot>=2 && c.slot<=4) {
      const pick=stream(seed,stage,'district:'+districtId+':order',attempt);
      const order=orderFor(c,route,pick,pool,record);
      c.optionalVia=order.via;
      if(order.proof) {
        detour=true;
        c.exploration={node:order.via,name:districts[districtId].site,hint:'이곳을 경유해 완주하면 구조권을 얻어요.'};
        if(wantRisk) {
          item.risk={...order.risk,exploration:c.exploration};
          item.riskWitness=order.proof;
        }
      }
    }
    const first=route.path[0],start=initial(c);
    const varied=c.slot>=4 || legalMoves(c,start).some(a=>{
      if(a.edgeId===first.edgeId && a.mode===first.mode) return false;
      const alt=solve(c,applyMove(c,start,a).state,{pool});
      record.expanded+=alt.expanded;
      return !!alt.state;
    });
    const score=(detour?4:0)+(varied?1:0)+(repeated?0:2);
    if(!backup || score>backup.score) backup={score,item};
    if(!repeated && varied && (detour || c.optionalVia==null)) return item;
    record.reason=repeated?'REPEATED':!varied?'NARROW':'NO_DETOUR';
  }
  if(!backup || pool.remaining<=0 || performance.now()>pool.until) unavailable();
  return backup.item;
}
module.exports={generate,candidate};
