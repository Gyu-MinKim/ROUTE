'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {view} = require('../lib/infinity/run');
const samples = require('../lib/infinity/design-samples.json');
const root = path.join(__dirname, '../public/assets/whole-map');
const catalog = require(path.join(root, 'registry.json'));

test('registered INFINITY artwork has matching files, stations and road endpoints', async () => {
  const {layout} = await import('../public/scenic-layout.mjs');
  const {streetPlan, wholeMapFingerprint} = await import('../public/whole-map.mjs');
  const seen = new Set();
  const selected = {};
  for (const item of catalog) {
    const {fixtureId, file, district, signature, plan} = item;
    assert(!seen.has(fixtureId));
    seen.add(fixtureId);
    if (item.edition === 1) selected[district] = (selected[district] || 0) + 1;
    const raw = fs.readFileSync(path.join(root, file));
    assert.equal(createHash('sha256').update(raw).digest('hex'), item.sha256, file);
    const g = layout(view(samples[fixtureId]),390,844);
    assert.equal(g.district,district);
    assert.equal(await streetPlan(g),plan,fixtureId);
    assert.equal(await wholeMapFingerprint(g),signature,fixtureId);
    const trace = require(path.join(root,'traces',fixtureId+'.json'));
    assert.equal(Object.keys(trace.nodes).length,g.nodes.length);
    const roads = g.edges.filter(e => e.kind !== 'secret');
    assert.equal(Object.keys(trace.edges).length,roads.length);
    for (const edge of roads) {
      const line = trace.edges[edge.id];
      assert(line.length >= 2 && line.length <= 80);
      assert(line.every(([x,y]) => x>=0 && y>=0 && x<=trace.width && y<=trace.height));
      for (const [id, point] of [[edge.a,line[0]],[edge.b,line.at(-1)]]) {
        const [x,y] = trace.nodes[id];
        assert(Math.hypot(point[0]-x,point[1]-y) <= .1,fixtureId);
      }
    }
  }
  assert.deepEqual(selected,{central:30,waterfront:30,mountain:30,industrial:30,canal:30,underground:30});
});

test('only the same district, stations and directed street network can reuse a painting', async () => {
  const {layout} = await import('../public/scenic-layout.mjs');
  const {streetPlan} = await import('../public/whole-map.mjs');
  const run = view(samples['canal-012']);
  const g = layout(run,390,844);
  const key = await streetPlan(g);
  assert.equal(await streetPlan(layout(run,1360,900)),key);
  for (const edit of [
    a => {a.district='central';},
    a => {a.nodes[0].side *= -1;},
    a => {a.edges[0].b = a.edges[0].a;},
    a => {a.edges[0].kind = 'secret';},
    a => {a.edges.pop();}
  ]) {
    const changed = {district:g.district,nodes:structuredClone(g.nodes),edges:structuredClone(g.edges)};
    edit(changed);
    assert.notEqual(await streetPlan(changed),key);
  }
});

test('a normal run can reach a registered map through a reward without the sample endpoint', async () => {
  const {start, advance} = require('../lib/infinity/run');
  const {layout} = await import('../public/scenic-layout.mjs');
  const {streetPlan} = await import('../public/whole-map.mjs');
  let run = start('b0'.padStart(32,'0'),undefined,'trial-1');
  for (let i=0; i<3; i++) {
    run = advance(run,'move',{edgeId:i,to:i+1,mode:'subway'});
  }
  run = advance(run,'reward',{rewardId:'SIDE_STREET'});
  const before = view(run);
  assert.equal(before.stage,2);
  const plan = await streetPlan(layout(before,390,844));
  assert.equal(catalog.find(e=>e.plan===plan)?.fixtureId,'central-087');
  run = advance(run,'move',before.moves[0]);
  assert.equal(await streetPlan(layout(view(run),320,568)),plan);
});

test('the painted surface and every station match after road renumbering and a global reflection', async () => {
  const {layout} = await import('../public/scenic-layout.mjs');
  const {surfacePlan, selectPlate, alignTrace} = await import('../public/whole-map.mjs');
  for (const original of catalog.filter(x=>x.edition===1)) {
    const raw = layout(view(samples[original.fixtureId]),390,844);
    assert.deepEqual(await surfacePlan(raw),original.surface);
    assert.equal((await selectPlate(catalog,raw)).item.fixtureId,original.fixtureId);
    const g = {...raw,
      nodes:raw.nodes.map(n=>({...n,side:-n.side})).reverse(),
      edges:raw.edges.map(e=>({...e,id:1000+e.id,a:e.b,b:e.a})).reverse()
    };
    const {item,surface} = await selectPlate(catalog,g);
    assert.equal(item.edition,1);
    const source = require(path.join(root,'traces',item.fixtureId+'.json'));
    const trace = alignTrace(source,item,surface,g);
    assert.equal(Object.keys(trace.nodes).length,g.nodes.length);
    for (const e of g.edges) {
      if(e.kind==='secret') {
        assert.equal(trace.edges[e.id],undefined);
        continue;
      }
      for (const [node,p] of [[e.a,trace.edges[e.id][0]],[e.b,trace.edges[e.id].at(-1)]]) {
        const [x,y] = trace.nodes[node];
        assert(Math.hypot(x-p[0],y-p[1])<=.1,item.fixtureId);
      }
    }
  }
});

test('different station positions, missing streets and incompatible road types cannot use the same art', async () => {
  const {layout} = await import('../public/scenic-layout.mjs');
  const {selectPlate} = await import('../public/whole-map.mjs');
  const item = catalog.find(x=>x.fixtureId==='canal-012');
  for(const change of [
    g=>g.nodes[0].row+=3,
    g=>g.edges[0].kind='ferry',
    g=>g.edges[0].b=g.edges[0].a,
    g=>g.edges.shift(),
    g=>g.district='industrial'
  ]) {
    const g = layout(view(samples[item.fixtureId]),390,844);
    change(g);
    assert.equal(await selectPlate([item],g),null);
  }
});

test('ordinary openings pin central-024 and leave daily, saved runs and stage 2 independent', async t => {
  const {randomUUID} = require('node:crypto');
  const {open} = require('../lib/infinity/store');
  const {generate} = require('../lib/infinity/generator');
  const {layout} = await import('../public/scenic-layout.mjs');
  const {selectPlate,alignTrace} = await import('../public/whole-map.mjs');
  const {nextDistricts} = require('../lib/infinity/expedition');
  const file = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(),'route-opening-')), 'runs.sqlite');
  const prior = open(file,generate);
  const oldGuest = prior.guest('existing',true);
  const old = prior.create(oldGuest,randomUUID()).run;
  prior.db.close();
  const store = open(file,undefined,'trial-1');
  t.after(()=>{store.db.close();fs.rmSync(path.dirname(file),{recursive:true,force:true});});
  assert.deepEqual(store.create(oldGuest,randomUUID()).run,JSON.parse(JSON.stringify(old)));
  const guest = store.guest('new',true);
  const daily = store.create(guest,randomUUID(),true).run;
  assert.equal(daily.context.artworkId,undefined);
  assert.equal(daily.context.city.nodes[daily.context.start].name,'서문');
  let r = store.create(guest,randomUUID()).run;
  const another = store.create(store.guest('other',true),randomUUID()).run;
  assert.notEqual(r.seed,another.seed);
  assert.deepEqual(view(r).map,view(another).map);
  const id='central-024', reference=samples[id].context;
  assert.equal(r.context.artworkId,id);
  assert.deepEqual(r.context.city,reference.city);
  assert.deepEqual([r.context.start,r.context.dest],[reference.start,reference.dest]);
  assert.deepEqual([r.context.stage,r.context.slot,r.context.length,r.context.limit],[1,1,5,34]);
  assert.equal(r.context.event,null);
  assert(!nextDistricts(r).includes('underground'));
  const trace = require(path.join(root,'traces',id+'.json'));
  async function registered(run) {
    const g=layout(view(run),390,844);
    const {item,surface}=await selectPlate(catalog,g);
    assert.equal(item.fixtureId,id);
    assert.deepEqual(alignTrace(trace,item,surface,g),trace);
  }
  await registered(r);
  function act(type,input) {
    r=store.act(guest,r.runId,type,{...input,expectedVersion:r.version,actionId:randomUUID()}).run;
  }
  act('move',{edgeId:5,to:4,mode:'walk'});
  act('move',{edgeId:11,to:0,mode:'walk'});
  r=store.create(guest,randomUUID()).run;
  await registered(r);
  assert.deepEqual([r.state.node,r.context.limit-r.state.used,r.state.money,r.state.stamina],[0,14,4200,80]);
  assert.deepEqual(view(r).moves.filter(a=>a.to===1).map(a=>[a.mode,a.time,a.cost,a.stamina]),
    [['walk',9,0,9],['subway',5,1550,1]]);
  act('move',{edgeId:0,to:1,mode:'subway'});
  assert.equal(r.status,'REWARD');
  assert.equal(r.state.used,25);
  assert.equal(r.secretUsed,false);
  assert.equal(r.alternatives,null);
  const next=structuredClone(r.next);
  act('reward',{rewardId:r.pendingReward.find(a=>!a.empty&&!a.warnings?.length).id});
  assert.deepEqual([r.context.stage,r.context.slot,r.context.district.id],[2,2,'central']);
  assert.equal(r.context.artworkId,undefined);
  assert.deepEqual(r.context.city,next.city);

  // Reaching the switch alone does not unlock the underground district.
  const {advance}=require('../lib/infinity/run');
  const switched=advance(another,'move',{edgeId:5,to:4,mode:'subway'});
  assert.equal(switched.state.secretOpen,true);
  assert(!nextDistricts(switched).includes('underground'));
  const crossed=advance(switched,'move',{edgeId:12,to:2,mode:'walk'});
  assert(nextDistricts(crossed).includes('underground'));
  assert.equal(crossed.context.stage,1);
});
