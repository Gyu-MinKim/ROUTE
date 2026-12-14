'use strict';
// Input deltas are private solver probes. They never feed the public city corpus.
const {advance}=require('../lib/infinity/run');
const {quoteMove,applyMove,lock,terminalStatus}=require('../lib/infinity/rules');
const {budget,solve}=require('../lib/infinity/solver');

const rail={edgeId:0,to:1,mode:'subway'};
const secret={edgeId:29,to:16,mode:'walk'};
const detour={edgeId:20,to:16,mode:'walk'};
const quote=(id,context,state,action=rail)=>({id,base:'intro',kind:'quote',context,state,action});
const play=(id,base,kind,action)=>({id,base,kind,action});
const inputs=[
  quote('deadline-equal',{dest:1,limit:5},{money:1550,stamina:1}),
  quote('deadline-late',{dest:1,limit:4},{}),
  quote('money-short',{},{money:1549}),
  quote('stamina-short',{},{stamina:0}),
  quote('transfer-last-minute',{},{money:0,rem:1,lastMode:'bus'}),
  quote('transfer-expired',{},{money:0,rem:0,lastMode:'bus'}),
  quote('transfer-walk-expiry',{},{rem:10,lastMode:'bus'},{...rail,mode:'walk'}),
  quote('missed-via',{dest:1,limit:5,mandatoryVia:5},{}),
  quote('visited-via',{dest:1,limit:5,mandatoryVia:5},{viaVisited:true}),
  {id:'secret-locked',base:'central-after',kind:'quote',state:{secretOpen:false},action:secret},
  play('secret-crossing','central-after','move',secret),
  play('shop-buy','central-shop-before','service',{offerId:'shop/snack'}),
  play('shop-reuse','central-shop-after','service',{offerId:'shop/meal'}),
  play('rest-use','central-rest-before','service',{offerId:'rest/break'}),
  play('rest-reuse','central-rest-after','service',{offerId:'rest/break'}),
  play('rescue','central-rescue-before','move',detour),
  play('rescue-spent','central-rescue-after','move',detour),
  {id:'gate-before',base:'canal-000',kind:'lock',state:{used:12},edgeId:24},
  {id:'gate-closed',base:'canal-000',kind:'lock',state:{used:13},edgeId:24},
  {id:'solver-exhausted',base:'intro',kind:'solve',maxStates:0},
  {id:'solver-impossible',base:'intro',kind:'solve',context:{limit:6},maxStates:4096}
];

function evaluate(r,test) {
  const c={...r.context,...test.context},s={...r.state,...test.state};
  const {kind,action}=test;
  if(kind==='solve') {
    const pool=()=>budget(test.maxStates,10000);
    return {proof:solve(c,s,{pool:pool()}),terminal:terminalStatus(c,s,pool())};
  }
  if(kind==='lock') return {lock:lock(c,s,test.edgeId)??null};
  if(kind==='quote') {
    const quote=quoteMove(c,s,action);
    const {state}=applyMove(c,s,action);
    return {quote,state:state??null,terminal:state?terminalStatus(c,state,budget(4096,10000)):null};
  }
  try {
    const next=advance(r,kind,action);
    return {status:next.status,version:next.version,state:next.state,secretUsed:next.secretUsed,
      serviceLog:next.serviceLog,rescue:next.rescue,lastRescue:next.lastRescue,endCode:next.endCode??null};
  } catch(error) {
    if(error.status!==400 || error.message!=='INVALID_INPUT') throw error;
    return {error:error.message,status:error.status};
  }
}
module.exports={inputs,evaluate};
