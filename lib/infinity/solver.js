'use strict';
const {initial,legalMoves,applyMove,won,serviceOptions}=require('./moves');
const {modes}=require('./catalog');

const key=s=>[s.node,s.used,s.money,s.stamina,s.rem,s.usedModeMask,s.lastMode,+s.viaVisited,+s.optionalVisited,
  +!!s.secretOpen,+!!s.secretTaken,JSON.stringify(s.usedServices)].join('/');
const budget=(remaining=120000,ms=1000)=>({remaining,until:performance.now()+ms});
const rank=a=>a.offerId?'~'+a.offerId:String.fromCharCode(65+3*a.edgeId+modes.indexOf(a.mode));

// Relax events, resource limits and history. Each edge independently gets its
// best possible predecessor. All remaining paths cost at least this distance.
const distances=new WeakMap();
function relaxedDistances(c) {
  const signature=JSON.stringify([c.closed,c.traits]);
  const prior=c.length && distances.get(c.city);
  if(prior && prior.signature===signature) return prior.d;
  const relaxed={...c,event:null,limit:65,dest:-1};
  const d=c.city.nodes.map(({id})=>c.city.nodes.map(n=>n.id===id?0:Infinity));
  for (const {id:node} of c.city.nodes) {
    for (const lastMode of ['walk','bus','subway']) {
      const s={...initial(c),node,lastMode,secretOpen:true,viaVisited:true,optionalVisited:true,rem:lastMode==='walk'?0:30};
      for (const a of legalMoves(relaxed,s)) d[node][a.to]=Math.min(d[node][a.to],a.quote.time);
    }
  }
  for (const k of d.keys()) for (const i of d.keys()) for (const j of d.keys())
    d[i][j]=Math.min(d[i][j],d[i][k]+d[k][j]);
  if(c.length) distances.set(c.city,{signature,d});
  return d;
}
function lowerBound(c,optional,secret) {
  const d=relaxedDistances(c);
  const v=c.mandatoryVia,o=c.optionalVia;
  const gates=secret?c.facilities.filter(f=>f.kind==='switch').map(f=>f.node):[];
  const shortcuts=secret?c.city.edges.filter(e=>e.kind==='secret'): [];
  function through(node) {
    return Math.min(...shortcuts.map(({a,b})=>d[a][b]+Math.min(
      d[node][a]+d[b][c.dest],d[node][b]+d[a][c.dest])));
  }
  const open=secret && d.map((_,i)=>through(i));
  const locked=secret && d.map((row)=>Math.min(...gates.map(g=>row[g]+open[g])));
  return s=>Math.max(v!=null && !s.viaVisited?d[s.node][v]+d[v][c.dest]:d[s.node][c.dest],
    optional && o!=null && !s.optionalVisited?d[s.node][o]+d[o][c.dest]:0,
    secret && !s.secretTaken?(s.secretOpen?open:locked)[s.node]:0);
}

function solve(c,start=initial(c),{pool=budget(),optional=false,max=30000,secret=false,services=true}={}) {
  let expanded=0,best=null,cutoff=c.limit;
  const lower=lowerBound(c,optional,secret);
  const goal=s=>won(c,s) && (!optional || s.optionalVisited) && (!secret || s.secretTaken);
  const queue=Array.from({length:c.limit+1},()=>new Map());
  const priority=s=>s.used+(c.length?lower(s):0);
  if(priority(start)>cutoff) return {exact:true,reason:'NO_PATH',expanded};
  queue[priority(start)].set(key(start),{s:start,order:''});
  const exceeded=()=>({exact:false,reason:'SEARCH_BUDGET_EXCEEDED',expanded});
  for (let t=start.used;t<=cutoff;t++) {
    for (const item of queue[t].values()) {
      if (expanded>=max || pool.remaining<=0 || performance.now()>pool.until) return exceeded();
      expanded++;
      pool.remaining--;
      const {s,order}=item;
      if (won(c,s)) {
        if (!goal(s)) continue;
        if (!best || s.money>best.s.money || (s.money===best.s.money &&
            (s.stamina>best.s.stamina || (s.stamina===best.s.stamina && order<best.order)))) best=item;
        cutoff=s.used;
        continue;
      }
      if (s.used+lower(s)>cutoff) continue;
      function enqueue(action,next) {
        if (next.used+lower(next)>cutoff) return;
        if (goal(next)) cutoff=next.used;
        const k=key(next), bucket=queue[priority(next)], sequence=order+rank(action);
        if (bucket.has(k) && bucket.get(k).order<=sequence) return;
        // An equal A* priority may improve a label already visited in this bucket.
        bucket.delete(k);
        bucket.set(k,{s:next,order:sequence,parent:item,action});
      }
      for (const {edgeId,to,mode} of legalMoves(c,s)) {
        const action={edgeId,to,mode};
        enqueue(action,applyMove(c,s,action).state);
      }
      if(services && c.facilities) for(const offer of serviceOptions(c,s)) {
        if(offer.state) enqueue({offerId:offer.id},offer.state);
      }
    }
    queue[t]=null;
  }
  if (!best) return {exact:true,reason:'NO_PATH',expanded};
  const path=[];
  for (let i=best;i.parent;i=i.parent) path.unshift(i.action);
  const state=path.reduce((s,a)=>a.offerId?serviceOptions(c,s).find(x=>x.id===a.offerId).state:applyMove(c,s,a).state,start);
  if (!goal(state) || key(state)!==key(best.s)) throw Error('REPLAY_MISMATCH');
  return {exact:true,state,path,expanded};
}
// Existence checks do not need an optimal path. Try a few legal continuations
// first, charging the same pool as solve(). A miss never proves failure.
// Only a complete search can return false. null preserves an exhausted budget.
function canFinish(c,start,{pool,max=30000}) {
  let expanded=0;
  if(c.length && max>=128 && pool.remaining>=128) {
    const lower=lowerBound(c,false,false);
    const open=[{s:start,rank:0}],seen=new Set([key(start)]);
    while(open.length && expanded<48 && performance.now()<=pool.until) {
      const {s}=open.pop();
      expanded++;
      pool.remaining--;
      if(won(c,s)) return true;
      function add(next) {
        if(!next) return;
        const id=key(next);
        if(seen.has(id)) return;
        seen.add(id);
        open.push({s:next,rank:lower(next)});
      }
      for(const a of legalMoves(c,s)) add(applyMove(c,s,a).state);
      for(const offer of serviceOptions(c,s)) add(offer.state);
      // Favor progress to the destination over optimizing elapsed minutes.
      // This also lets a useful stop compete with cheap transfer cycles.
      open.sort((a,b)=>b.rank-a.rank || b.s.used-a.s.used || a.s.stamina-b.s.stamina);
    }
  }
  const proof=solve(c,start,{pool,max:max-expanded});
  return proof.exact?!!proof.state:null;
}
module.exports={solve,budget,key,canFinish};
