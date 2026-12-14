'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {randomUUID}=require('node:crypto');
const {once}=require('node:events');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {mkdtempSync,rmSync}=require('node:fs');
const express=require('express');
const {solve}=require('../lib/infinity/solver');
const samples=require('../lib/infinity/design-samples.json');
const dbTest=process.getBuiltinModule?.('node:sqlite')?test:test.skip;
const demo={sample:'central-demo'};
const start=()=>({startRequestId:randomUUID()});
const action=(r,fields={})=>({actionId:randomUUID(),expectedVersion:r.version,...fields});
const saved=({duplicate,...r})=>r;

function temporaryFile(t){
  const dir=mkdtempSync(join(tmpdir(),'route-demo-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return join(dir,'main.sqlite');
}
async function setup(t,file=':memory:',flag){
  const store=require('../lib/infinity/store').open(file);
  const before=process.env.ROUTE_INFINITY_SAMPLES;
  let router;
  try{
    if(flag===undefined)delete process.env.ROUTE_INFINITY_SAMPLES;
    else process.env.ROUTE_INFINITY_SAMPLES=flag;
    router=require('../lib/infinity/router').router(store);
  }finally{
    if(before===undefined)delete process.env.ROUTE_INFINITY_SAMPLES;
    else process.env.ROUTE_INFINITY_SAMPLES=before;
  }
  const app=express().use('/api/infinity',router).use((req,res)=>res.status(404).json({error:'NO_ROUTE'}));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  let closed=false;
  async function close(){
    if(closed)return;
    closed=true;
    await new Promise(resolve=>server.close(resolve));
    router.closeDesign();
    store.db.close();
  }
  t.after(close);
  function visitor(cookie=''){
    async function api(path,body,status=200){
      const response=await fetch(url+'/api/infinity/'+path,{
        method:body===undefined?'GET':'POST',headers:{cookie,origin:process.env.ROUTE_INFINITY_ORIGIN||url,
          'Content-Type':'application/json'},body:JSON.stringify(body)});
      const data=await response.json();
      assert.equal(response.status,status,path+' '+(data.error||response.status));
      assert.equal(response.headers.get('cache-control'),'no-store');
      const header=response.headers.get('set-cookie');
      if(header)cookie=header.split(';')[0];
      return data;
    }
    api.cookie=()=>cookie;
    return api;
  }
  return {visitor,close,db:store.db};
}

async function finishCentral(api){
  const r=await api('design',demo);
  assert.equal(r.map.nodes.length,8);
  assert.equal(r.map.edges.length,9);
  assert.equal(r.resources.limit,26);
  assert.equal(r.resources.node,0);
  assert.equal(r.mission.stationNames[r.mission.dest],'시청');
  assert.equal(r.version,0);
  assert.equal(r.status,'PLAYING');
  assert.equal(r.seed,undefined);
  const path='runs/'+r.runId;
  const mid=await api(path+'/move',action(r,{edgeId:4,to:5,mode:'walk'}));
  assert.deepEqual(await api(path),saved(mid));
  const finalMove=action(mid,{edgeId:5,to:4,mode:'walk'});
  const finish=await api(path+'/move',finalMove);
  assert.equal(finish.status,'REWARD');
  assert.equal(finish.version,2);
  assert.equal(finish.completedStages,1);
  assert.equal(finish.lastResult.used,18);
  assert.equal(finish.seed,undefined);
  for(const key of ['pendingReward','nextStagePreview','districtOffers','missionOffers'])assert.equal(finish[key],null);
  assert.deepEqual(await api(path+'/move',finalMove),{...finish,duplicate:true});
  for(const type of ['move','reward','abandon','retire']){
    const fields=type==='move'?{edgeId:5,to:5,mode:'walk'}:type==='reward'?{rewardId:'CASH'}:{};
    assert.equal((await api(path+'/'+type,action(finish,fields),409)).error,'INVALID_PHASE');
  }
  assert.deepEqual(await api(path),saved(finish));
  return finish;
}

dbTest('central demo settles exactly once, can restart and keeps completed snapshots isolated by owner',async t=>{
  const {visitor}=await setup(t);
  const a=visitor(),b=visitor();
  assert.equal((await a('bootstrap')).samplesEnabled,true);
  await b('bootstrap');
  for(const body of [{sample:'__proto__'},{sample:'central-demo.json'},{sample:'canal-100'},{...demo,seed:'other'},{}])
    assert.equal((await a('design',body,400)).error,'INVALID_INPUT');
  const done=await finishCentral(a);
  const r=await a('design',demo);
  assert.notEqual(r.runId,done.runId);
  assert.deepEqual(r.path,[]);
  assert.deepEqual(r.map,done.map);
  assert.deepEqual(await a('runs/'+done.runId),saved(done));
  assert.equal((await b('runs/'+done.runId,undefined,404)).error,'RUN_NOT_FOUND');
  await b('runs/'+r.runId+'/move',action(r,{edgeId:4,to:5,mode:'walk'}),404);
  const other=await b('design',demo);
  assert.notEqual(r.runId,other.runId);
  assert.deepEqual(await a('runs/'+r.runId),saved(r));
  assert.equal((await a('bootstrap')).currentRunId,null);
});

dbTest('all 601 ordinary samples still open through design, including intro',async t=>{
  const {visitor}=await setup(t);
  const names=Object.keys(samples);
  assert.equal(names.length,601);
  assert.ok(names.includes('intro'));
  const ids=new Set();
  let api;
  for(const [i,sample] of names.entries()){
    if(i%200===0){api=visitor();await api('bootstrap');}
    const r=await api('design',{sample});
    assert.equal(r.status,'PLAYING',sample);
    assert.equal(r.resources.node,samples[sample].context.start);
    assert.equal(r.stage,samples[sample].context.stage);
    assert.equal(r.seed,undefined);
    ids.add(r.runId);
  }
  assert.equal(ids.size,names.length);
});

async function finishSample(api,sample){
  const snapshot=samples[sample];
  let r=await api('design',{sample});
  const route=solve(snapshot.context,snapshot.state,{services:false});
  assert.ok(route.state);
  for(const step of route.path)r=await api('runs/'+r.runId+'/move',action(r,step));
  assert.equal(r.status,'REWARD');
  assert.ok(r.pendingReward.length && r.nextStagePreview);
  assert.equal(r.seed,undefined);
  return r;
}
dbTest('ordinary samples still accept rewards, and switching cancels only the unfinished sample',async t=>{
  const {visitor}=await setup(t);
  const api=visitor();
  await api('bootstrap');
  const done=await finishCentral(api);
  const first=await finishSample(api,'waterfront-004');
  const item=first.pendingReward.find(x=>!x.empty && !x.warnings?.some(w=>w.missionOfferId==='STANDARD'));
  const chosen=await api('runs/'+first.runId+'/reward',action(first,{
    rewardId:item.id,...(first.missionOffers?{missionOfferId:'STANDARD'}:{})}));
  assert.equal(chosen.status,'PLAYING');
  assert.equal(chosen.stage,first.stage+1);
  const second=await finishSample(api,'canal-011');
  assert.equal((await api('runs/'+chosen.runId)).status,'ABANDONED');
  await api('design',demo);
  const abandoned=await api('runs/'+second.runId);
  assert.equal(abandoned.status,'ABANDONED');
  assert.equal(abandoned.seed,undefined);
  assert.deepEqual(await api('runs/'+done.runId),saved(done));
});

dbTest('file DB defaults to samples off and accepts only the explicit flag',async t=>{
  const file=temporaryFile(t);
  for(const flag of [undefined,'0','true']){
    const h=await setup(t,file,flag);
    const api=h.visitor();
    assert.equal((await api('bootstrap')).samplesEnabled,false);
    await api('design',demo,404);
    await api('design',{sample:'intro'},404);
    await h.close();
  }
});

dbTest('file DB keeps regular and daily runs across restart, samples never enter saves, scores, history or journal',async t=>{
  const file=temporaryFile(t);
  const h=await setup(t,file,'1');
  const api=h.visitor();
  assert.equal((await api('bootstrap')).samplesEnabled,true);
  const normal=await api('runs',start());
  const daily=await api('daily/runs',start());
  assert.notEqual(normal.runId,daily.runId);
  assert.ok(daily.challengeDay);
  const endpoints=['bootstrap','daily','history','journal','leaderboard','leaderboard?day=today',
    'runs/'+normal.runId,'runs/'+daily.runId];
  const read=client=>Promise.all(endpoints.map(path=>client(path)));
  const before=await read(api);
  const contents=()=>['infinity_runs','infinity_actions','infinity_stage_results','infinity_journal','reward_choices']
    .map(table=>h.db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all());
  const rows=contents();
  const central=await finishCentral(api);
  const other=await finishSample(api,'industrial-003');
  assert.deepEqual(await read(api),before);
  assert.deepEqual(contents(),rows);
  await h.close();
  const next=await setup(t,file,'1');
  const again=next.visitor(api.cookie());
  assert.deepEqual(await read(again),before);
  for(const id of [central.runId,other.runId])await again('runs/'+id,undefined,404);
  for(const r of [normal,daily]){
    const {edgeId,to,mode}=r.moves[0];
    const moved=await again('runs/'+r.runId+'/move',action(r,{edgeId,to,mode}));
    assert.equal(moved.version,1);
    assert.equal(moved.challengeDay,r.challengeDay);
  }
});

// guest.js selects its cookie at process startup. Load a fresh copy for each
// setting without changing the shared API modules or environment of other tests.
function guestModule(flag){
  const file=require.resolve('../lib/db/guest');
  const cached=require.cache[file],previous=process.env.ROUTE_PREVIEW;
  try{
    if(flag===undefined)delete process.env.ROUTE_PREVIEW;
    else process.env.ROUTE_PREVIEW=flag;
    delete require.cache[file];
    return require(file);
  }finally{
    if(cached)require.cache[file]=cached;
    else delete require.cache[file];
    if(previous===undefined)delete process.env.ROUTE_PREVIEW;
    else process.env.ROUTE_PREVIEW=previous;
  }
}

dbTest('only ROUTE_PREVIEW=1 separates the guest cookie and skips legacy ri migration',t=>{
  const store=require('../lib/infinity/store').open(':memory:');
  t.after(()=>store.db.close());
  const normal='a'.repeat(64),legacy='b'.repeat(64);
  const existing=store.guest(normal,true),old=store.guest(legacy,true);
  function identify(mod,cookie){
    const req={headers:{cookie},protocol:'http',get:()=> 'localhost'};
    const written=[],cleared=[];
    const res={cookie:(...args)=>written.push(args),clearCookie:name=>cleared.push(name)};
    const id=mod.identify(store,req,res,{create:true,migrate:true});
    return {id,written,cleared};
  }
  function clearCookies(mod){
    const removals=[];
    mod.clearGuestCookies({clearCookie:(name,options)=>removals.push([name,options.path])});
    return removals;
  }
  const preview=guestModule('1');
  assert.deepEqual(clearCookies(preview),[['route_preview_guest','/api']]);
  const prior='route_guest='+normal+'; ri='+legacy;
  const first=identify(preview,prior);
  assert.notEqual(first.id,existing);
  assert.notEqual(first.id,old);
  assert.deepEqual(first.cleared,[]);
  assert.equal(first.written.length,1);
  const [[name,value,options]]=first.written;
  assert.equal(name,'route_preview_guest');
  assert.equal(options.path,'/api');
  assert.equal(options.httpOnly,true);
  assert.equal(options.sameSite,'strict');
  assert.deepEqual(identify(preview,prior+'; '+name+'='+value),{id:first.id,written:[],cleared:[]});
  for(const flag of [undefined,'0','true']){
    const regular=guestModule(flag);
    assert.equal(regular.cookieName,'route_guest');
    assert.deepEqual(clearCookies(regular),[['route_guest','/api'],['ri','/api/infinity']]);
    assert.equal(identify(regular,'route_guest='+normal+'; '+name+'='+value).id,existing);
    const migrated=identify(regular,'ri='+legacy);
    assert.equal(migrated.id,old);
    assert.deepEqual(migrated.cleared,['ri']);
    assert.deepEqual(migrated.written[0].slice(0,2),['route_guest',legacy]);
  }
});

dbTest('profile deletion expires exactly the cookies owned by this launch mode',async t=>{
  const store=require('../lib/infinity/store').open(':memory:');
  const classic=require('../lib/db/classic').classicStore(store,()=>[],5);
  const app=express().use(express.json());
  require('../lib/db/api').install(app,{store,classic,infinityEnabled:true,levels:[]});
  const server=app.listen(0,'127.0.0.1');
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    store.db.close();
  });
  await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port;
  const preview=process.env.ROUTE_PREVIEW==='1';
  const active=preview?'route_preview_guest':'route_guest';
  const tokens={route_guest:'a'.repeat(64),route_preview_guest:'b'.repeat(64),ri:'c'.repeat(64)};
  const users=Object.entries(tokens).map(([name,value])=>[name,value,store.guest(value,true)]);
  const cookie=users.map(([name,value])=>name+'='+value).join('; ');
  const res=await fetch(base+'/api/profile',{method:'DELETE',
    headers:{cookie,origin:process.env.ROUTE_INFINITY_ORIGIN||base,'Content-Type':'application/json'},
    body:JSON.stringify({confirm:'DELETE'})});
  assert.equal(res.status,204);
  const headers=res.headers.getSetCookie();
  assert.deepEqual(headers.map(h=>h.split(';')[0]),preview?['route_preview_guest=']:['route_guest=','ri=']);
  assert.match(headers[0],/Path=\/api;/);
  if(!preview)assert.match(headers[1],/Path=\/api\/infinity;/);
  for(const [name,token,guest] of users)assert.equal(store.guest(token),name===active?undefined:guest);
});
