'use strict';
const {hash}=require('../lib/infinity/catalog');
const {initial,legalMoves,applyMove}=require('../lib/infinity/rules');
const {solve}=require('../lib/infinity/solver');
// G04–06: offline descriptive buckets. No live sampling from this archive.
function describe(c,witness) {
  const s=initial(c),moves=legalMoves(c,s);
  const first=moves.map(a=>solve(c,applyMove(c,s,a).state));
  const count=first.filter(r=>r.state).length;
  const ratio=first.every(r=>r.exact)?count/moves.length:null;
  const agency=ratio===null?'UNKNOWN':ratio<1/3?'LOW':ratio<2/3?'MID':'HIGH';
  const modeMix=new Set(witness.path.map(a=>a.mode)).size;
  const probes={TIME:solve({...c,limit:Math.floor(c.limit*0.9)}),
    MONEY:solve(c,initial(c,3750)),STAMINA:solve(c,initial(c,4200,90))};
  const changed=Object.keys(probes).filter(k=>hash(probes[k].path||[])!==hash(witness.path));
  const pressure=Object.values(probes).some(x=>!x.exact)?'UNKNOWN':
    changed.length>1?'MIXED':changed[0]||'NONE';
  const bucket=[c.missionTemplateId,modeMix,agency,pressure].join('/');
  const outcomes=first.filter(r=>r.state).map(r=>r.state);
  const frontier=outcomes.filter(x=>!outcomes.some(y=>y.used<=x.used && y.money>=x.money &&
    y.stamina>=x.stamina && (y.used<x.used || y.money>x.money || y.stamina>x.stamina)));
  const conflict=new Set(frontier.map(x=>[x.used,x.money,x.stamina].join('/'))).size;
  return {bucket,agency,ratio,count,modeMix,pressure,first:first.map(x=>x.state||x.reason),conflict,
    probes:Object.fromEntries(Object.entries(probes).map(([k,r])=>[k,r.state?.used??r.reason]))};
}
function archive(items) {
  const bins={};
  for(const x of items) {
    if (!x.exact || !x.path || x.bucket.includes('UNKNOWN')) continue;
    const bin=bins[x.bucket]??=[];
    if (bin.some(y=>y.signature===x.signature)) continue;
    bin.push(x);
    bin.sort((a,b)=>b.conflict-a.conflict || b.count-a.count || a.mapHash.localeCompare(b.mapHash));
    if (bin.length>3) bin.pop();
  }
  return Object.fromEntries(Object.entries(bins).map(([k,v])=>[k,v.map(x=>x.mapHash)]));
}
module.exports={describe,archive};
