'use strict';
const {stream}=require('./rng');
const {solve,budget}=require('./solver');
const {initial,legalMoves,applyMove,serviceOptions}=require('./moves');
const {hash}=require('./catalog');

function progress(seed,c,id) {
  if(!c.finale) return {act:c.act,slot:c.slot+1,length:c.length};
  const pick=stream(seed,c.stage+1,'v3:length:'+id);
  return {act:c.act+1,slot:1,length:id==='underground'?3:pick([3,4,5,6])};
}
function nextDistricts(r) {
  const {districts}=require('./atlas');
  const pick=stream(r.seed,r.context.stage+1,'v3:districts');
  const options=Object.keys(districts).filter(id=>id!==r.context.district.id && id!=='underground');
  const result=[];
  while(options.length) result.push(options.splice(options.indexOf(pick(options)),1)[0]);
  if(r.secretUsed && r.context.district.id!=='underground') result.push('underground');
  return result;
}

// Ignore cosmetic jitter. Compare the actual journey, the boundary connections,
// and usable transport pairs rather than comparing seeds or identical names.
function pattern(c,route) {
  const {axis,split}=c.district;
  const {nodes,edges}=c.city;
  const pair=e=>[Math.min(e.a,e.b),Math.max(e.a,e.b),e.kind,!!e.bus,!!e.subway,!!e.walk].join('.');
  return {
    shape:hash(edges.map(pair).sort()),axis,
    boundary:edges.filter(e=>(nodes[e.a][axis]<split)!==(nodes[e.b][axis]<split)).map(pair).sort().join('/'),
    journey:[c.start,c.mandatoryVia,c.dest].join('/'),
    modes:route.path.map(a=>a.mode).join('/'),event:c.event?.id??null,
    fastestSecret:!!route.state.secretTaken
  };
}
function similarity(a,b) {
  return (a.shape===b.shape?4:0)+(a.axis===b.axis?1:0)+(a.boundary===b.boundary?3:0)+
    (a.journey===b.journey?2:0)+(a.modes===b.modes?2:0)+(a.event===b.event?1:0);
}
// Only the route proved fastest for the chosen board counts. Old snapshots
// have no such field. Do not infer it from the player's discovery history.
function routePreference(seed,stage,id,recent) {
  const history=recent.slice(-10).map(p=>p.fastestSecret).filter(x=>typeof x==='boolean');
  const last=history.at(-1);
  if(history.length>=2 && history.at(-2)===last) return !last;
  const surplus=history.reduce((n,secret)=>n+(secret?1:-1),0);
  // Most raw candidates already favor the secret. Leave room for a fallback
  // when the candidate budget has no verified ordinary favorite.
  const chance=4-surplus+(last===undefined?0:last?-1:1);
  return stream(seed,stage,'v3:route:'+id)([0,1,2,3,4,5,6,7,8,9])<chance;
}
function intro(item) {
  const c=item.context;
  Object.assign(c,{length:5,elite:false,finale:false,facilities:[],city:{...c.city,width:1000,height:600}});
  c.pattern=pattern(c,item.witness);
  item.witness.state={...initial(c),...item.witness.state};
  return item;
}

// Only used when creating a new ordinary adventure. Keep the 34-minute
// introduction and its rewards. Import the registered streets and stops,
// never the sample's seed, late-stage event, resources or progress.
function centralOpening(seed,stage,options) {
  const {generate}=require('./generator');
  const item=generate(seed,stage,options);
  if(stage!==1 || options.rulesetVersion!==3) return item;
  const artworkId='central-024';
  const plate=require('./design-samples.json')[artworkId].context;
  const {city,district,cityTemplateId,start,dest,facilities}=structuredClone(plate);
  // artworkStage reproduces the geometry signature only. Gameplay stays at 1.
  const context={...item.context,city,district,cityTemplateId,start,dest,facilities,
    artworkId,artworkStage:plate.stage};
  const witness=solve(context,initial(context),{services:false});
  if(!witness.state) throw Object.assign(Error('GENERATION_UNAVAILABLE'),{status:503});
  context.pattern=pattern(context,witness);
  return {context,witness};
}

function generateV3(seed,stage,{pool=budget(),audit=[],districtId='central',slot,length,act,recent=[]}) {
  const {layout,districts}=require('./atlas');
  if(!Object.hasOwn(districts,districtId)) throw Error('INVALID_DISTRICT');
  if(!Number.isInteger(slot) || slot<1 || slot>length || ![3,4,5,6].includes(length)) throw Error('INVALID_PROGRESS');
  const elite=slot===length-1,finale=slot===length;
  const wantRisk=elite && stream(seed,stage,'v3:contract:'+districtId)([true,true,true,false]);
  const preferSecret=routePreference(seed,stage,districtId,recent);
  let best;
  for(let attempt=0;attempt<24;attempt++) {
    if(pool.remaining<=0 || performance.now()>pool.until) break;
    const map=layout(seed,stage,districtId,attempt,{slot,length,act});
    const pick=stream(seed,stage,'v3:order:'+districtId,attempt);
    const c={...map,stage,slot,length,act,elite,finale,traits:[],limit:65,
      extraFatigue:act<3?0:Math.min(3,act-1),
      mandatoryVia:finale?map.mandatoryVia:null,optionalVia:null,
      missionTemplateId:finale?'VIA':'ARRIVE',payout:finale?2200:elite?1900:1600,bonus:0};
    if(finale && c.mandatoryVia==null) c.mandatoryVia=pick(c.city.nodes.filter(n=>n.id!==c.start && n.id!==c.dest)).id;
    const record={attempt,expanded:0,reason:null};
    audit.push(record);
    const prove=(ctx,options={},s=initial(ctx))=>{
      const result=solve(ctx,s,{pool,services:false,max:6000,...options});
      record.expanded+=result.expanded;
      return result;
    };
    const route=prove(c);
    if(!route.state) {record.reason=route.reason;continue;}
    const matches=!!route.state.secretTaken===preferSecret;
    if(!matches && best && (best.matches || attempt>=5)) {record.reason='ROUTE';continue;}
    const ordinaryRoute=(ctx,proof)=>proof.state?.secretTaken?prove({...ctx,city:{...ctx.city,
      edges:ctx.city.edges.map(e=>e.kind==='secret'?{...e,kind:'shortcut'}:e)}}):proof;
    const ordinary=ordinaryRoute(c,route);
    if(!ordinary.state) {record.reason='SECRET_REQUIRED';continue;}
    const percent=act===1?(finale?135:elite?130:145):
      Math.max(105,(finale?118:elite?115:slot===1?128:123)-Math.min(12,4*(act-2)));
    c.limit=Math.min(65,Math.max(ordinary.state.used+(act===1?2:0),route.state.used+(act===1?5:3),
      Math.ceil(route.state.used*percent/100)));
    c.pattern=pattern(c,route);
    const repeat=Math.max(0,...recent.slice(-10).map(p=>similarity(c.pattern,p)));
    record.similarity=repeat;
    const item={context:c,witness:route,attempt};
    const visited=new Set([c.start,...route.path.map(a=>a.to)]);
    // A destination encountered before an optional stop ends the journey.
    // Consequently these tests must use optional, not mandatory, waypoints.
    const stops=new Map();
    const viaProof=node=>{
      if(!stops.has(node)) stops.set(node,prove({...c,optionalVia:node},{optional:true}));
      return stops.get(node);
    };
    const secret=c.city.edges.some(e=>e.kind==='secret');
    const secretRoute=secret && (route.state.secretTaken?route:prove(c,{secret:true}));
    const usable=secretRoute?.state;
    const facilities=c.facilities.filter(f=>f.kind!=='switch');
    const accessible=facilities.filter(f=>{
      const proof=visited.has(f.node)?route:viaProof(f.node);
      if(!proof.state) return false;
      let state=initial(c);
      for(const move of proof.path) {
        state=applyMove(c,state,move).state;
        if(state.node===f.node) break;
      }
      const service=serviceOptions(c,state).find(x=>x.state && x.id.startsWith(f.id+'/'));
      return service && prove(c,{},service.state).state;
    });
    const detour=!finale && slot>1;
    let order;
    if(detour) {
      const side=c.city.nodes.map(n=>n.id).filter(id=>!visited.has(id));
      for(let n=0;n<4 && side.length;n++) {
        const via=side.splice(side.indexOf(pick(side)),1)[0];
        const proof=viaProof(via);
        if(proof.state && proof.state.used>=route.state.used+2) {order={via,proof};break;}
      }
      c.optionalVia=order?.via??route.path.at(-2)?.to??null;
      if(c.optionalVia!=null) {
        c.missionTemplateId='ORDER';
        c.bonus=act===1?(elite?900:600):(elite?650:400);
      }
      if(order) {
        c.exploration={node:order.via,name:districts[districtId].site,hint:'이곳을 경유해 완주하면 구조권을 얻어요.'};
        if(wantRisk) {
          item.risk={...c,mandatoryVia:order.via,optionalVia:null,payout:2800,missionTemplateId:'RISK'};
          item.riskWitness=prove(item.risk);
          if(!ordinaryRoute(item.risk,item.riskWitness).state) {
            delete item.risk;
            delete item.riskWitness;
          } else {
            item.risk.pattern=pattern(item.risk,item.riskWitness);
          }
        }
      }
    }
    const start=initial(c),first=route.path[0];
    const varied=legalMoves(c,start).some(a=>(a.edgeId!==first.edgeId || a.mode!==first.mode) &&
      prove(c,{},applyMove(c,start,a).state).state);
    record.secret=!!usable;
    record.services=accessible.map(f=>f.kind);
    if(secret && !usable) {record.reason='SECRET';continue;}
    if(accessible.length!==facilities.length) {record.reason='FACILITY';continue;}
    const score=accessible.length*2+(order?5:0)+(varied?2:0)-repeat;
    if(!best || (matches && !best.matches) || (matches===best.matches && score>best.score)) best={item,score,matches};
    if(best.matches && ((matches && repeat<=3 && (!detour || order) && varied) || attempt>=5)) break;
    record.reason=!matches?'ROUTE':repeat>3?'SIMILAR':!varied?'NARROW':'DETOUR';
  }
  // A wall-clock cutoff never selects a different map for another daily player.
  if(!best || pool.remaining<=0 || performance.now()>pool.until)
    throw Object.assign(Error('GENERATION_UNAVAILABLE'),{status:503});
  const {context,witness}=best.item;
  witness.state=witness.path.reduce((s,a)=>applyMove(context,s,a).state,initial(context));
  return best.item;
}
module.exports={progress,nextDistricts,similarity,intro,centralOpening,generateV3};
