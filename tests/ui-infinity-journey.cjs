// Requires playwright-core and Chromium. Run node tests/ui-infinity-journey.cjs.
// ALLOW_SKETCH=1 allows unfinished landscape modules for gameplay debugging only.
// The browser uses the real UI and API. Only the new run seed is fixed.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {once} = require('node:events');

// Drive only real moves. The solver plans the route, while the browser issues
// every command and the test reads back the server's committed snapshot.
function plan(solve, current) {
  const c = current.context;
  if (!current.rescue.earnedAt && c.exploration) {
    const detour = solve(c,current.state,{optional:true});
    if (detour.state) return detour.path;
  }
  if (c.length && !current.secretUsed && c.facilities.some(f=>f.kind==='switch')) {
    const secret = solve(c,current.state,{secret:true});
    if (secret.state) return secret.path;
  }
  return solve(c,current.state).path;
}
function pickReward(r,district) {
  const valid = r.pendingReward.filter(x=>!x.empty && !x.warnings?.some(w=>
    w.districtId===district && w.missionOfferId==='STANDARD'));
  const preferred = ['LIGHT_STEP','SIDE_STREET','FIELD_WORK','CONTRACT','RECOVERY','TRANSFER','INTERCHANGE','CASH'];
  return valid.find(x=>x.synergies?.length) || preferred.map(id=>valid.find(x=>x.id===id)).find(Boolean) || valid[0];
}

async function check() {
  const backend = path.resolve(__dirname,'..');
  const ui = path.join(backend,'public');
  const sketch = process.env.ALLOW_SKETCH==='1';
  const out = fs.mkdtempSync(path.join(require('node:os').tmpdir(),sketch?'journey-sketch-':'journey-strict-'));
  const dir = fs.mkdtempSync(path.join(out,'tmp-'));
  process.env.TMPDIR = dir;
  console.log('Results',out);
  const errors = [], warnings = [];
  const summary = {mode:sketch?'sketch':'strict',pass:false,stages:[],moves:0,services:[],reloads:0,
    completed:0,rescues:0,restarted:false,errors,warnings};
  const save = ()=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(summary,null,2)+'\n');
  let browser,server,app,page;
  try {
    for (const file of ['server.js','lib','routes.json','data/subwayNetwork.json','data/seoulMetroTimes.json']) {
      fs.cpSync(path.join(backend,file),path.join(dir,file),{recursive:true});
    }
    fs.symlinkSync(ui,path.join(dir,'public'),'dir');
    fs.symlinkSync(path.join(backend,'node_modules'),path.join(dir,'node_modules'),'dir');
    Object.assign(process.env,{ROUTE_DB:':memory:',ROUTE_INFINITY_DB:':memory:',ROUTE_GRAPH_MODE:'classic',
      ROUTE_INFINITY_ENABLED:'1',ROUTE_INFINITY_BALANCE:'trial-1'});
    for (const k of ['GEMINI_API_KEY','KAKAO_REST_API_KEY','ROUTE_INFINITY_ORIGIN','ROUTE_INFINITY_EXPERIMENT']) delete process.env[k];
    const game = require(path.join(dir,'lib/infinity/run'));
    const {solve} = require(path.join(dir,'lib/infinity/solver'));
    const start = game.start;
    game.start = (seed,...args)=>start(seed ?? '0'.repeat(32),...args);
    app = require(path.join(dir,'server'));
    server = app.listen(0,'127.0.0.1');
    await once(server,'listening');
    const base = 'http://127.0.0.1:'+server.address().port;
    const {chromium} = require('playwright-core');
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-dev-shm-usage']});
    page = await browser.newPage({viewport:{width:1280,height:880}});
    page.setDefaultTimeout(18000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{
      if(m.type()==='warning' && m.text().includes('지도 그림')) warnings.push(m.text().replaceAll(base,''));
    });
    page.on('response',r=>{
      if(r.status()<400) return;
      const pathname=new URL(r.url()).pathname;
      const unfinished=sketch && r.status()===404 && /^\/scenic-(hill|water|works)\.mjs$/.test(pathname);
      (unfinished?warnings:errors).push([pathname,r.status()]);
    });
    await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    await page.addInitScript(()=>localStorage.setItem('route.infinity.tutorial','false'));
    const shot = async name=>{
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
      if (process.env.UI_SCREENSHOTS==='1') await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});
    };
    const wait = async v=>{
      await page.waitForFunction(version=>!busy && run && run.version===version,v);
      const status=await page.evaluate(()=>run.status);
      if(status!=='PLAYING')return;
      await page.waitForSelector('#scenic #map[data-ready="true"] .stop.current');
      await page.waitForSelector('#city[data-ready="true"], #city[data-ready="fallback"]');
      const scene=await page.evaluate(()=>{
        const one=s=>document.querySelector(s);
        const city=one('#city'), map=one('#map'), {node,money,stamina,limit,used}=run.resources;
        return {stage:run.stage, district:run.mission.district.id, ready:city.dataset.ready,
          artwork:city.dataset.district, variant:map.dataset.variant, paintedVariant:city.dataset.variant,
          region:map.dataset.district, size:[city.width,city.height], viewBox:one('#lines').getAttribute('viewBox'),
          viewport:[map.clientWidth,map.clientHeight], node,current:Number(one('.stop.current').dataset.node),
          hud:['#minutes','#money','#energy'].map(s=>one(s).textContent.trim()),
          expected:[(limit-used)+'분',money.toLocaleString('ko-KR')+'원',String(stamina)],
          enabled:[...document.querySelectorAll('.stop.available[data-node] .tap')].map(el=>Number(el.closest('.stop').dataset.node)).sort(),
          targets:[...new Set(run.moves.filter(a=>!a.invalid).map(a=>a.to))].sort()};
      });
      assert.equal(scene.region,scene.district);
      assert.equal(scene.node,scene.current);
      assert.deepEqual(scene.hud,scene.expected);
      assert.deepEqual(scene.enabled,scene.targets);
      assert.ok(scene.variant,'Missing scenic layout at stage '+scene.stage);
      if(!sketch || scene.ready==='true'){
        assert.equal(scene.ready,'true','Stage '+scene.stage+' '+scene.district+' #city is '+scene.ready+' '+JSON.stringify({errors,warnings}));
        assert.equal(scene.artwork,scene.region);
        assert.equal(scene.paintedVariant,scene.variant);
      }
      const [x,y,w,h]=scene.viewBox.split(' ').map(Number);
      assert.ok(x===0 && y===0 && w>0 && h>0 && scene.size.every(n=>n>0));
      assert.ok(Math.abs(w/h-scene.viewport[0]/scene.viewport[1])<0.001);
      assert.deepEqual(errors,[]);
      return scene;
    };
    const click = sel=>page.locator(sel).click();
    const menu=async item=>{
      await click('#menu');
      await click('#options[open] '+item);
    };
    const reload=async v=>{
      const before=await page.evaluate(()=>[run.runId,run.stage,run.status,run.resources,run.serviceLog,run.districtOffers]);
      await page.reload();
      await wait(v);
      assert.deepEqual(await page.evaluate(()=>[run.runId,run.stage,run.status,run.resources,run.serviceLog,run.districtOffers]),before);
      summary.reloads++;
    };
    await page.goto(base);
    await page.waitForSelector('a#btn-endless[href="/infinity.html"]');
    assert.equal(await page.locator('a[href="/infinity.html"]').count(),1);
    await click('#btn-endless');
    await click('#begin');
    let scene=await wait(0);
    const id = await page.evaluate(()=>run.runId);
    const statement = app.locals.store.db.prepare('SELECT snapshot_json FROM infinity_runs WHERE id=?');
    const saved = ()=>JSON.parse(statement.get(id).snapshot_json);
    const expedition = saved().rulesetVersion===3;
    assert.equal(expedition,true);
    assert.equal(saved().profile,'trial-1');
    assert.equal(await page.evaluate(()=>run.challengeDay),null);
    const districts = expedition ? ['central','canal','underground','mountain','waterfront','industrial'] :
      ['central','waterfront','mountain','industrial'];
    const services = new Set(), sizes = new Set(), lengths = new Set();
    let v = 0, index = 0;
    const move = async step => {
      const {moves,resources:s,mission}=game.view(saved());
      const quote=moves.find(m=>m.edgeId===step.edgeId && m.to===step.to && m.mode===step.mode);
      assert.ok(quote,'No server quote for the planned move');
      await click('.stop.available[data-node="'+step.to+'"] .tap');
      const mode='#transport[open] [data-mode="'+step.mode+'"]';
      assert.ok(await page.isDisabled('#transport #move'));
      await click(mode);
      assert.equal(await page.getAttribute(mode,'aria-pressed'),'true');
      const detail=await page.evaluate(()=>['from','to','estimate'].map(id=>document.getElementById(id).textContent));
      assert.equal(detail[0],mission.stationNames[s.node]);
      assert.equal(detail[1],mission.stationNames[step.to]);
      const money=(s.money-quote.cost).toLocaleString('ko-KR');
      for(const part of [(s.limit-s.used-quote.time)+'분',money+'원','체력 '+(s.stamina-quote.stamina)]){
        assert.ok(detail[2].includes(part),detail[2]+' missing '+part);
      }
      if(!summary.moves)await shot('journey-first-leg');
      await click('#transport #move');
      await wait(++v);
      summary.moves++;
      const after=saved();
      if(!after.lastRescue){
        assert.equal(after.state.node,step.to);
        const applied=after.path.at(-1);
        for(const key of ['edgeId','to','mode','time','cost','stamina'])assert.equal(applied[key],quote[key],key);
      }
      if(summary.moves===1)console.log('First move OK',step.mode,step.to);
    };
    const use = async offerId => {
      const kind = offerId.split('/')[0];
      const before = await page.evaluate(()=>run);
      await menu('#view-sites');
      await click('#scenic-details[open] [data-service="'+offerId+'"]');
      if (!services.has(kind)) await shot('journey-'+kind);
      await click('#use-service');
      await wait(++v);
      assert.ok(saved().state.usedServices.includes(kind));
      const after = await page.evaluate(()=>run);
      const entry = after.serviceLog.at(-1);
      assert.equal(entry.node,before.resources.node);
      assert.equal(entry.afterMove,before.path.length);
      assert.equal(entry.time,after.resources.used-before.resources.used);
      assert.equal(entry.cost,before.resources.money-after.resources.money);
      assert.equal(entry.healed,after.resources.stamina-before.resources.stamina);
      if (!services.has(kind)) {
        await reload(v);
        assert.deepEqual(await page.evaluate(()=>run.resources),after.resources);
        assert.deepEqual(await page.evaluate(()=>run.serviceLog),after.serviceLog);
      }
      services.add(kind);
      summary.services.push({stage:after.stage,kind,...entry});
    };
    for (let i=1;i<=1+6*(districts.length-1);i++) {
      const current = saved(), c = current.context;
      const district = districts[index];
      assert.equal(current.status,'PLAYING');
      assert.equal(c.stage,i);
      assert.equal(c.district.id,district);
      const map=await page.evaluate(()=>({
        nodes:[...document.querySelectorAll('#lines .stop')].map(el=>Number(el.dataset.node)).sort(),
        edges:[...document.querySelectorAll('#lines .route:not(.trim)')].map(el=>el.dataset.id).sort()
      }));
      assert.deepEqual(map.nodes,c.city.nodes.map(n=>n.id).sort());
      assert.deepEqual(map.edges,c.city.edges.map(e=>String(e.id)).sort());
      assert.equal(scene.stage,i);
      assert.equal(scene.district,district);
      assert.deepEqual(scene.viewport,i===6 || i===7?[390,844]:[1280,880]);
      summary.stages.push({stage:i,district,variant:scene.variant,art:scene.ready,viewport:scene.viewport,nodes:c.city.nodes.length});
      console.log('Stage',i,district,scene.variant,scene.ready,'moves',summary.moves);
      save();
      if (expedition) {
        assert.deepEqual(current.serviceLog,[]);
        const size = c.city.width+' '+c.city.height;
        sizes.add(size);
        lengths.add(c.length);
        assert.deepEqual(await page.evaluate(()=>[run.map.width,run.map.height]),[c.city.width,c.city.height]);
        assert.equal(c.finale,c.slot===c.length);
        assert.equal(current.recent.length,Math.min(10,i));
      }
      if (c.slot===1 || i===7) await shot('journey-'+i+'-'+district);
      if (index===districts.length-1) break;
      let route = plan(solve,current);
      assert.ok(route?.length,'No playable route for stage '+i);
      while (route.length) {
        const step = route.shift();
        if (step.offerId) await use(step.offerId);
        else await move(step);
        if (!expedition || services.size===2) continue;
        const offer = game.view(saved()).services.find(x=>!x.disabled && !services.has(x.id.split('/')[0]));
        if (offer) {
          await use(offer.id);
          route = plan(solve,saved());
        }
      }
      const r = saved();
      assert.equal(r.status,'REWARD');
      summary.completed++;
      if (r.serviceLog?.length) {
        const sum = (list,key)=>list.reduce((n,a)=>n+a[key],0);
        assert.equal(r.lastResult.spent,sum(r.path,'cost')+sum(r.serviceLog,'cost'));
        assert.equal(r.lastResult.used,sum(r.path,'time')+sum(r.serviceLog,'time'));
        assert.equal(r.state.stamina,current.state.stamina-r.lastResult.fatigue+
          sum(r.serviceLog,'healed')+r.lastResult.healed);
        const text = (await page.locator('.service-summary').allInnerTexts()).join(' ');
        for (const service of r.serviceLog) {
          assert.ok(text.includes(service.name),text);
          assert.ok(text.includes('+'+service.healed),text);
        }
        await shot('journey-service-summary-'+i);
      }
      if (i===5) {
        assert.ok(r.rescue.available);
        await reload(v);
        await page.setViewportSize({width:390,height:844});
        await shot('journey-5-choices');
      }
      if (i===7) await page.setViewportSize({width:1280,height:880});
      if (r.risk) await click('[data-contract="STANDARD"]');
      const reward = pickReward(r,districts[index+Number(!!r.alternatives)]);
      if (reward) await click('[data-reward="'+reward.id+'"]');
      if (r.alternatives) {
        assert.equal(await page.locator('[data-district]').count(),1+r.alternatives.length);
        if (expedition) {
          assert.equal(await page.locator('[data-district="underground"]').count(),
            Number(r.secretUsed && district!=='underground'));
        }
        assert.ok(await page.isDisabled('#take'));
        await click('[data-district="'+districts[++index]+'"]');
      }
      await click('#take');
      scene=await wait(++v);
    }
    const last = saved();
    assert.equal(last.context.stage,27);
    assert.equal(summary.completed,26);
    assert.equal(last.context.district.id,districts.at(-1));
    if (expedition) {
      assert.equal(last.secretUsed,true);
      assert.deepEqual(services,new Set(['rest','shop']));
      assert.ok(sizes.size>=3 && lengths.size>=2);
      assert.ok(game.view(last).synergies.length>0);
    }
    // Lose twice on the same map. The free return must survive a reload but cannot repeat.
    const checkpoint = saved().state;
    for (let attempt=0;attempt<2;attempt++) {
      for (let i=0;i<12;i++) {
        const screen = game.view(saved());
        const detour = screen.moves.filter(m=>m.to!==screen.mission.dest).sort((a,b)=>b.time-a.time)[0];
        assert.ok(detour);
        await move(detour);
        if (saved().lastRescue || saved().status==='FAILED') break;
      }
      if (attempt===0) {
        assert.equal(saved().lastRescue.stage,27);
        assert.deepEqual(saved().state,checkpoint);
        assert.deepEqual(saved().serviceLog,[]);
        assert.deepEqual(saved().path,[]);
        await reload(v);
        assert.equal(saved().rescue.used,true);
        await menu('#view-details');
        assert.match(await page.innerText('#scenic-details[open] .rescue'),/구조권/);
        await shot('journey-rescue');
        await click('#scenic-details .dismiss');
        summary.rescues++;
      }
    }
    assert.equal(saved().status,'FAILED');
    assert.equal(saved().rescue.available,false);
    assert.equal(saved().rescue.used,true);
    assert.equal(saved().completedStages,26);
    summary.end={stage:last.context.stage,status:saved().status,code:saved().endCode};
    await click('#again');
    await wait(0);
    const fresh = await page.evaluate(()=>run);
    assert.notEqual(fresh.runId,id);
    assert.equal(fresh.stage,1);
    assert.equal(fresh.rescue.available,false);
    if (expedition) {
      assert.equal(fresh.secretUsed,false);
      assert.equal(fresh.traits.length,0);
      assert.equal(fresh.synergies.length,0);
      await menu('[data-journal]');
      await page.waitForSelector('#journal-list details');
      const records = await page.locator('#journal-list details').allTextContents();
      assert.match(records[0],/6 \/ 6 발견/);
      assert.match(records[1],/5 \/ 5 발견/);
      for (const effect of game.view(last).synergies) assert.ok(records[3].includes(effect.name));
      await shot('journey-journal');
    }
    assert.deepEqual(errors,[]);
    summary.restarted=true;
    summary.pass=true;
    summary.synergies=game.view(last).synergies.map(s=>s.name);
    summary.journal={districts:6,sites:5};
    console.log(sketch?'PASS gameplay (sketch allowed) stage':'PASS strict stage',last.context.stage,'districts',districts,'services',[...services],
      'selection reload, mobile and desktop, one rescue, loss and restart');
  } catch(e) {
    summary.failure=e.stack;
    if(page && !page.isClosed()){
      summary.screen=await page.evaluate(()=>({
        error:document.querySelector('#error:not([hidden])')?.innerText,
        dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id),
        stage:typeof run==='object' && run?.stage, status:typeof run==='object' && run?.status,
        readiness:document.querySelector('#city')?.dataset.ready
      })).catch(()=>null);
      await page.screenshot({path:path.join(out,'failure.png'),timeout:4000}).catch(()=>{});
    }
    console.error(summary.screen,errors,warnings.slice(-3));
    throw e;
  } finally {
    save();
    await browser?.close();
    if (server) await new Promise(resolve=>server.close(resolve));
    app?.locals.store.db.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
check().catch(e=>{console.error(e);process.exitCode=1;});
