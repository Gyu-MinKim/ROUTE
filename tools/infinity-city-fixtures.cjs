'use strict';
// Offline only. Fixtures are serialized run.view values, never DB records.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {start,advance,view}=require('../lib/infinity/run');
const {solve,budget}=require('../lib/infinity/solver');
const {generate}=require('../lib/infinity/generator');
const {initial,quoteMove,applyMove,serviceOptions,terminalStatus,won}=require('../lib/infinity/rules');
const {districts}=require('../lib/infinity/atlas');
const {balance}=require('../lib/infinity/rewards');
const backend=path.resolve(__dirname,'..');
const root=path.join(backend,'tests/fixtures/infinity-city-v1');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const hash=value=>digest(JSON.stringify(value));
const wire=value=>JSON.parse(JSON.stringify(value));
const json=value=>JSON.stringify(value,null,2)+'\n';
const introHash='5e6df83fcc01c1c6bd98dc99ac028522d61ec4f195878f99c9f95bfd58e1e006';
const profile='trial-1';
const rulesetVersion=3;
const sampleCount=100;

function fresh() {
  const run=start('0'.repeat(32),generate,profile,rulesetVersion);
  run.runId='11111111-1111-4111-8111-111111111111';
  run.createdAt='2026-01-01T00:00:00.000Z';
  return run;
}

// Keep a trace for every public state of the tutorial, including alternate branches.
// Only PLAYING states are exported, so draws and the end-of-run seed stay server-side.
function opening(save) {
  function walk(name,initialRun,steps,trace=[]) {
    let r=initialRun;
    for(const [type,input] of steps) r=advance(r,type,input);
    const actions=trace.concat(steps);
    save(name,r,{kind:'play',actions});
    return {r,actions};
  }
  const first=fresh();
  walk('intro',first,[]);
  walk('moved',first,[['move',{edgeId:0,to:1,mode:'walk'}]]);
  const moves=path=>path.map(a=>['move',a]);
  const before=walk('central-before',first,[...moves(solve(first.context,first.state).path),
    ['reward',{rewardId:'INTERCHANGE'}]]);
  const second=before.r;
  const route=solve(second.context,second.state,{secret:true});
  const after=walk('central-after',second,moves(route.path.slice(0,1)),before.actions);
  const shop=walk('central-shop-before',after.r,moves(route.path.slice(1,2)),after.actions);
  walk('central-shop-after',shop.r,[['service',{offerId:'shop/snack'}]],shop.actions);
  const order=solve(second.context,second.state,{optional:true});
  const third=walk('central-rescue-before',second,[...moves(order.path),
    ['reward',{rewardId:'LIGHT_STEP'}]],before.actions);
  walk('central-rescue-after',third.r,[['move',{edgeId:20,to:16,mode:'walk'}]],third.actions);
  const restPath=solve(third.r.context,third.r.state).path;
  const rest=walk('central-rest-before',third.r,moves(restPath.slice(0,-1)),third.actions);
  walk('central-rest-after',rest.r,[['service',{offerId:'rest/break'}]],rest.actions);
}

// Match the engine team's corpus index. Each case is an isolated generated
// board with baseline resources, not a claimed playthrough of previous stages.
function generated(base,districtId,i) {
  const length=districtId==='underground'?3:3+i%4;
  const stage=i+6,seed='city-v1-'+i;
  const options={districtId,length,slot:1+Math.floor(i/4)%length,act:2+Math.floor(i/5),rulesetVersion};
  const {context,attempt}=generate(seed,stage,options);
  const c=balance(context,profile);
  const name=districtId+'-'+String(i).padStart(3,'0');
  const runId='22222222-2222-4222-8222-'+digest(name).slice(0,12);
  const r={...base,runId,seed,context:c,state:initial(c),completedStages:stage-1,recent:[c.pattern]};
  return {name,r,source:{kind:'generated',seed,stage,options,attempt}};
}

function snapshots(save) {
  opening(save);
  const base=fresh();
  for(const district of Object.keys(districts)) for(let i=0;i<sampleCount;i++) {
    const {name,r,source}=generated(base,district,i);
    save(name,r,source);
  }
}

function publicView(run) {
  assert.equal(run.status,'PLAYING');
  const result=wire(view(run));
  const forbidden=new Set(['seed','catalogHash','checkpoint','witness','risk','next','alternatives',
    'recent','context','pattern','serviceSpend','createdAt','guest_id','token_hash','requestId']);
  function inspect(value) {
    if(!value || typeof value!=='object') return;
    for(const [key,child] of Object.entries(value)) {
      assert.ok(!forbidden.has(key),'private field: '+key);
      inspect(child);
    }
  }
  inspect(result);
  assert.equal(result.pendingReward,null);
  assert.equal(result.districtOffers,null);
  assert.equal(result.missionOffers,null);
  assert.equal(result.nextStagePreview,null);
  return result;
}

function sceneInput({map,mission:m,stage,rulesetVersion:v}) {
  const d=m.district;
  const byId=(a,b)=>a.id-b.id;
  const nodes=map.nodes.slice().sort(byId).map(n=>[n.id,n.name,n.x,n.y]);
  const edges=map.edges.slice().sort(byId).map(e=>[e.id,e.a,e.b,e.kind??null,e.walk>0,e.bus>0,e.subway>0]);
  const facilities=[...(m.facilities??[])].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(f=>[f.id,f.node,f.kind]);
  return ['city-v1',v,stage,d.id,d.axis,d.split,map.width,map.height,nodes,edges,m.start,m.dest,
    m.mandatoryVia??null,m.optionalVia??null,m.exploration?.node??null,facilities,m.closed??null,
    [...(m.event?.edgeIds??[])].sort((a,b)=>a-b)];
}

const boundary=require('./infinity-city-boundaries.cjs');
const keep=new Set(['central-039','canal-000','canal-006','waterfront-000','waterfront-001',
  'mountain-000','industrial-000','underground-000']);
const numbered=/^([a-z]+)-(\d{3})$/;
const representative=name=>!numbered.test(name) || keep.has(name);
const encode=(name,publicRun)=>numbered.test(name)?JSON.stringify(publicRun)+'\n':json(publicRun);
const normalized=({runId,seed,...publicRun})=>publicRun;

function replay(c,start,path) {
  let state=start;
  for(const step of path) {
    if(step.offerId) state=serviceOptions(c,state).find(o=>o.id===step.offerId)?.state;
    else state=applyMove(c,state,step).state;
    assert.ok(state,'invalid proof action '+JSON.stringify(step));
  }
  assert.ok(won(c,state),'proof did not reach destination');
  return state;
}

function expected(name,r,publicRun) {
  const c=r.context;
  const proof=solve(c,r.state,{pool:budget(120000,10000)});
  assert.ok(proof.exact && proof.state,name+' '+proof.reason);
  assert.deepEqual(replay(c,r.state,proof.path),proof.state);
  const result={
    publicSha256:digest(encode(name,publicRun)),normalizedSha256:hash(normalized(publicRun)),
    sceneSeed:hash(sceneInput(publicRun)),mapSha256:hash(publicRun.map),
    proofSha256:hash(proof),path:proof.path,resources:proof.state,expanded:proof.expanded
  };
  if(numbered.test(name)) {
    const ordinary={...c,city:{...c.city,edges:c.city.edges.map(e=>
      e.kind==='secret'?{...e,walk:null,bus:null,subway:null}:e)}};
    for(const [kind,board] of [['ordinary',ordinary],['secret',c]]) {
      const alt=solve(board,r.state,{services:false,secret:kind==='secret',pool:budget(120000,10000)});
      assert.ok(alt.exact && alt.state,name+' '+kind+' '+alt.reason);
      assert.equal(alt.state.secretTaken,kind==='secret');
      assert.deepEqual(replay(board,r.state,alt.path),alt.state);
      result[kind]={path:alt.path,resources:alt.state};
    }
  }
  return result;
}

function compile(full=false) {
  const cases=new Map();
  const add=(name,r,source)=>{
    assert.ok(!cases.has(name));
    const value=publicView(r);
    cases.set(name,{value,input:{source,run:r},result:expected(name,r,value)});
  };
  if(full) snapshots(add);
  else {
    opening(add);
    const base=fresh();
    for(const name of keep) {
      const [,district,index]=name.match(numbered);
      const row=generated(base,district,Number(index));
      add(row.name,row.r,row.source);
    }
  }
  const boundaryResults=Object.fromEntries(boundary.inputs.map(test=>[
    test.id,boundary.evaluate(cases.get(test.base).input.run,test)
  ]));
  assert.equal(cases.get('intro').result.sceneSeed,introHash);
  return {cases,boundaryResults};
}

function sourceHashes() {
  const sources=['catalog','rng','districts','atlas','expedition','generator','moves','rules','solver','rewards','run']
    .map(name=>'lib/infinity/'+name+'.js');
  sources.push('tools/infinity-city-fixtures.cjs','tools/infinity-city-boundaries.cjs');
  return Object.fromEntries(sources.map(file=>[file,digest(fs.readFileSync(path.join(backend,file)))]));
}

function summarize({cases,boundaryResults}) {
  const inputs=[],counts={},hashes=[],sizes=new Set(),axes=new Set();
  const intro=cases.get('intro').result;
  // Mirror the JS baseline protocol (30 identical opening runs, then 6 x 100).
  for(let i=0;i<30;i++) inputs.push(['intro',i,intro.normalizedSha256,intro.proofSha256,'OK']);
  for(const [name,{value,result}] of cases) {
    hashes.push([name,result.publicSha256,result.sceneSeed,result.proofSha256]);
    if(!numbered.test(name)) continue;
    const [,id,index]=name.match(numbered);
    counts[id]=(counts[id]||0)+1;
    sizes.add(value.map.nodes.length);
    axes.add(value.mission.district.axis);
    inputs.push([id,Number(index),result.normalizedSha256,result.proofSha256,'OK']);
  }
  return {
    publicFiles:cases.size,representativeFiles:[...cases.keys()].filter(representative).length,
    generated:counts,axes:[...axes].sort(),stationCounts:[...sizes].sort((a,b)=>a-b),
    boundaryProbes:Object.keys(boundaryResults).length,sceneSeed:intro.sceneSeed,
    orderedInputAndProofHash:hash(inputs),orderedCorpusSha256:hash(hashes)
  };
}

const read=file=>fs.readFileSync(path.join(root,file),'utf8');
function provenance(write) {
  const meta=write?{
    sourceCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:backend,encoding:'utf8'}).trim(),
    node:process.version
  }:JSON.parse(read('server/source.json'));
  const files=sourceHashes();
  return {sourceCommit:meta.sourceCommit,node:meta.node,files,workingSourceSha256:hash(files),
    rulesetVersion,catalogHash:fresh().catalogHash,profile,generatorVersion:'city-v1',
    settings:{assetVersion:null,build:'Node CommonJS, no browser assets or WASM',encoding:'UTF-8 LF',sampleCount}};
}

// Only explicitly named fixture outputs are written, and unchanged shared
// files are left untouched. A normal checkout needs just the representative set.
function verify({full=false,write=false}={}) {
  const corpus=compile(full);
  const trackedInputs={},trackedResults={},localInputs=[],localResults=[];
  const present=fs.readdirSync(path.join(root,'public'));
  const hasBulk=present.some(file=>file.endsWith('.json') && !representative(file.slice(0,-5)));
  function output(file,bytes) {
    const target=path.join(root,file);
    if(write) {
      if(fs.existsSync(target) && read(file)===bytes) return;
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.writeFileSync(target,bytes);
    } else assert.equal(digest(read(file)),digest(bytes),file+' is stale');
  }
  const sorted=[...corpus.cases.keys()].sort();
  for(const name of sorted) {
    const {value,input,result}=corpus.cases.get(name);
    if(representative(name) || write || hasBulk) output('public/'+name+'.json',encode(name,value));
    if(representative(name)) {
      trackedInputs[name]=input;
      trackedResults[name]=result;
    } else {
      localInputs.push(JSON.stringify({name,...input}));
      localResults.push(JSON.stringify({name,...result}));
    }
  }
  for(const [file,value] of Object.entries({
    'inputs':trackedInputs,'expected':trackedResults,'boundary-inputs':boundary.inputs,
    'boundary-expected':corpus.boundaryResults,'source':provenance(write)
  })) output('server/'+file+'.json',json(value));
  if(full) {
    output('server/summary.json',json(summarize(corpus)));
    if(write || hasBulk) {
      output('server/local/inputs.jsonl',localInputs.join('\n')+'\n');
      output('server/local/expected.jsonl',localResults.join('\n')+'\n');
      assert.deepEqual(fs.readdirSync(path.join(root,'public')).sort(),sorted.map(n=>n+'.json'));
    }
  }
  return corpus;
}

async function compareEngine(dir,corpus) {
  const {makeRequest}=await import(pathToFileURL(path.resolve(dir,'scene.mjs')).href);
  const refs={intro:'intro',moved:'moved',large:'central-039'};
  for(const [file,name] of Object.entries(refs)) {
    const external=JSON.parse(fs.readFileSync(path.join(dir,'fixtures',file+'.json'),'utf8'));
    const {value}=corpus.cases.get(name);
    assert.deepEqual(value.map,external.map,file+' map');
    assert.deepEqual(normalized(value),normalized(external),file+' view');
  }
  let id=0;
  for(const [name,{value,result}] of corpus.cases) {
    const request=await makeRequest(value,++id);
    assert.deepEqual(request.input,sceneInput(value),name+' normalized input');
    assert.equal(request.sceneSeed,result.sceneSeed,name+' sceneSeed');
  }
  if(corpus.cases.size===610) {
    const baseline=JSON.parse(fs.readFileSync(path.join(dir,'reports/baseline.json'),'utf8'));
    assert.equal(summarize(corpus).orderedInputAndProofHash,baseline.orderedInputAndProofHash);
  }
  console.log('Engine references matched: intro, moved, large. Scene inputs matched:',id);
}

async function main(args) {
  const engine=args.indexOf('--engine');
  const dir=engine>=0?args.splice(engine,2)[1]:null;
  assert.ok(engine<0 || dir,'--engine requires the local engine/infinity path');
  assert.ok(args.every(a=>['--check','--write','--full'].includes(a)) &&
    !(args.includes('--check') && args.includes('--write')),'use [--check | --write] [--full] [--engine DIR]');
  const full=args.includes('--full');
  const corpus=verify({full,write:args.includes('--write')});
  console.log('Public views:',corpus.cases.size,'Boundary probes:',Object.keys(corpus.boundaryResults).length);
  if(full) console.log(summarize(corpus));
  if(dir) await compareEngine(dir,corpus);
}
if(require.main===module) main(process.argv.slice(2)).catch(err=>{console.error(err);process.exitCode=1;});
module.exports={root,hash,digest,publicView,sceneInput,introHash,verify,replay,fresh,representative};
