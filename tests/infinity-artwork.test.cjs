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
