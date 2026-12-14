'use strict';
// Isolate sample scores, discoveries and active runs from ordinary and daily
// sessions. Even when the main store uses a file, samples live only in memory.
const {randomUUID}=require('node:crypto');
const {open}=require('./store');
const {reject,advance,start:newRun}=require('./run');
const {record}=require('./journal');
const samples=require('./design-samples.json');

const centralCity=require('./central-demo.json');

function centralDemo() {
  const context={
    city:structuredClone(centralCity),district:{id:'central',name:'중앙지구',hint:'시청'},
    stage:1,act:1,slot:1,length:1,elite:false,finale:false,
    start:0,dest:4,limit:26,missionTemplateId:'ARRIVE',
    mandatoryVia:null,optionalVia:null,exploration:null,facilities:[],
    traits:[],event:null,closed:null,payout:1100,bonus:0
  };
  const run=newRun('central-demo',()=>({context}),'trial-1',3);
  run.singleStage=true;
  run.recent=[];
  run.rescue=null;
  run.context.difficulty={name:'중앙지구',text:'시청 도착'};
  return run;
}

function designStore() {
  const store=open(':memory:');
  const {db}=store;
  // Only this private, empty database uses the narrower active-run index.
  // A central finish stays readable, while ordinary rewards still occupy the slot.
  const activeFilter="status='PLAYING' OR (status='REWARD' AND snapshot_json->>'singleStage' IS NOT 1)";
  db.exec(`DROP INDEX one_active_by_day;
    CREATE UNIQUE INDEX one_active_by_day ON infinity_runs(guest_id,challenge_day) WHERE ${activeFilter}`);
  const active=db.prepare(`SELECT id FROM infinity_runs WHERE guest_id=? AND (${activeFilter})`);
  const owns=db.prepare('SELECT 1 FROM infinity_runs WHERE guest_id=? AND id=?');
  const guest=db.prepare('INSERT OR IGNORE INTO guest_slots(id,token_hash) VALUES (?,?)');
  const finish=db.prepare("UPDATE infinity_runs SET status='ABANDONED',version=?,snapshot_json=? WHERE guest_id=? AND id=?");
  const save=db.prepare(`INSERT INTO infinity_runs(id,guest_id,status,version,snapshot_json,completed,orders,minutes)
    VALUES (?,?,'PLAYING',0,?,?,?,?)`);
  function start(g,body) {
    if(!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).length!==1 ||
      typeof body.sample!=='string' || (body.sample!=='central-demo' && !Object.hasOwn(samples,body.sample))) reject('INVALID_INPUT');
    const run=body.sample==='central-demo'?centralDemo():
      {...structuredClone(samples[body.sample]),runId:randomUUID(),createdAt:new Date().toISOString()};
    return store.transaction(()=>{
      guest.run(g,randomUUID());
      const prev=active.get(g)?.id;
      if(prev) {
        const ended=advance(store.get(g,prev),'abandon',{});
        finish.run(ended.version,JSON.stringify(ended),g,prev);
      }
      save.run(run.runId,g,JSON.stringify(run),run.completedStages,run.optionalCount,run.totalUsedTime);
      record(db,g,run);
      return run;
    });
  }
  return {start,store,owns:(g,id)=>!!owns.get(g,id)};
}
module.exports={designStore};
