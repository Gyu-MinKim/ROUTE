'use strict';
const {DatabaseSync}=require('node:sqlite');
const {randomUUID}=require('node:crypto');
const {hash,compatible}=require('./catalog');
const {start,reject}=require('./run');
const {pinPreview,advancePreview}=require('./order-preview');
const {migrateJournal,record,journal}=require('./journal');
const {koreaDay,migrateChallenges,dailyChallenge}=require('../db/challenges');

function open(file,build,profile=process.env.ROUTE_INFINITY_BALANCE==='trial-1'?'trial-1':'base',newRun=start) {
  const experiment=process.env.ROUTE_INFINITY_EXPERIMENT;
  const opening = !build && process.env.ROUTE_INFINITY_OPENING === 'edition-1'
    ? require('./opening').opening : build;
  const db=new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=1000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS guest_slots(
      id TEXT PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS infinity_runs(
      id TEXT PRIMARY KEY, guest_id TEXT NOT NULL REFERENCES guest_slots(id),
      status TEXT NOT NULL, version INTEGER NOT NULL, snapshot_json TEXT NOT NULL,
      completed INTEGER NOT NULL, orders INTEGER NOT NULL, minutes INTEGER NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE INDEX IF NOT EXISTS history ON infinity_runs(guest_id,updated_at);
    CREATE TABLE IF NOT EXISTS requests(
      guest_id TEXT REFERENCES guest_slots(id), request_id TEXT, run_id TEXT REFERENCES infinity_runs(id),
      PRIMARY KEY(guest_id,request_id));
    CREATE TABLE IF NOT EXISTS infinity_actions(
      run_id TEXT REFERENCES infinity_runs(id), action_id TEXT, request_hash TEXT NOT NULL,
      type TEXT, stage INTEGER, version_after INTEGER, payload_json TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(run_id,action_id));
    CREATE TABLE IF NOT EXISTS infinity_stage_results(
      run_id TEXT REFERENCES infinity_runs(id), stage INTEGER, result_json TEXT,
      PRIMARY KEY(run_id,stage));
  `);
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result=fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  transaction(() => {
    migrateChallenges(db);
    migrateJournal(db);
  });
  const sql=query=>db.prepare(query);
  function guest(token,create=false) {
    const id=sql('SELECT id FROM guest_slots WHERE token_hash=?').get(hash(token))?.id;
    if (id || !create) return id;
    const fresh=randomUUID();
    sql('INSERT INTO guest_slots(id,token_hash) VALUES (?,?)').run(fresh,hash(token));
    return fresh;
  }
  const current=(g,day='')=>sql("SELECT id FROM infinity_runs WHERE guest_id=? AND challenge_day=? AND status IN ('PLAYING','REWARD')").get(g,day)?.id;
  function get(g,id) {
    const row=sql('SELECT snapshot_json FROM infinity_runs WHERE guest_id=? AND id=?').get(g,id);
    if (!row) reject('RUN_NOT_FOUND',404);
    const r=JSON.parse(row.snapshot_json);
    if (!compatible(r.rulesetVersion,r.catalogHash) || r.runId!==id)
      reject('STORAGE_UNAVAILABLE',503);
    return r;
  }
  function create(g,request,daily=false) {
    const day = daily ? koreaDay() : '';
    const requestKey = daily ? 'daily:' + request : request;
    const previous=()=>sql('SELECT run_id FROM requests WHERE guest_id=? AND request_id=?').get(g,requestKey)?.run_id;
    let fresh;
    if (!previous() && !current(g,day)) {
      const challenge = daily ? dailyChallenge(db,day,profile) : null;
      fresh = newRun(challenge?.seed,daily ? build : opening,challenge?.profile || profile,challenge?.rules_version);
      if (daily) fresh.challengeDay = day;
      else fresh=pinPreview(fresh,experiment);
    }
    return transaction(()=>{
      if (daily && day !== koreaDay()) reject('CHALLENGE_EXPIRED',409);
      const prior=previous(),id=prior || current(g,day);
      if (!id) {
        if (!fresh) reject('STALE_VERSION',409);
        sql("INSERT INTO infinity_runs(id,guest_id,status,version,snapshot_json,completed,orders,minutes,challenge_day) VALUES (?,?,'PLAYING',0,?,0,0,0,?)")
          .run(fresh.runId,g,JSON.stringify(fresh),day);
        record(db,g,fresh);
      }
      if (!prior) sql('INSERT INTO requests VALUES (?,?,?)').run(g,requestKey,id||fresh.runId);
      const run = id ? get(g,id) : fresh;
      if (daily && run.challengeDay !== day) reject('CHALLENGE_EXPIRED',409);
      return {run,duplicate:!!prior};
    });
  }
  function act(g,id,type,input) {
    const {actionId,expectedVersion}=input;
    const payload=JSON.stringify(input,Object.keys(input).sort());
    const signature=hash([type,payload]);
    function check(r) {
      const row=sql('SELECT request_hash FROM infinity_actions WHERE run_id=? AND action_id=?').get(id,actionId);
      if (row) {
        if (row.request_hash!==signature) reject('ACTION_ID_CONFLICT',409);
        return true;
      }
      if (r.challengeDay && r.challengeDay !== koreaDay()) reject('CHALLENGE_EXPIRED',409);
      if (expectedVersion!==r.version) reject('STALE_VERSION',409);
      return false;
    }
    const old=get(g,id);
    if (check(old)) return {run:old,duplicate:true};
    const r=advancePreview(old,type,input,build); // generation outside the write lock
    return transaction(()=>{
      const latest=get(g,id);
      if (check(latest)) return {run:latest,duplicate:true};
      const update=sql(`UPDATE infinity_runs SET status=?,version=?,snapshot_json=?,completed=?,orders=?,
        minutes=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND guest_id=? AND version=?`)
        .run(r.status,r.version,JSON.stringify(r),r.completedStages,r.optionalCount,r.totalUsedTime,id,g,expectedVersion);
      if (!update.changes) reject('STALE_VERSION',409);
      record(db,g,r,old,type,input);
      sql('INSERT INTO infinity_actions(run_id,action_id,request_hash,type,stage,version_after,payload_json) VALUES (?,?,?,?,?,?,?)')
        .run(id,actionId,signature,type,old.context.stage,r.version,payload);
      if (type==='reward') {
        sql('INSERT INTO reward_choices(run_id,stage,offered,selected,contract,district_id) VALUES (?,?,?,?,?,?)').run(id,old.context.stage,
          JSON.stringify(old.pendingReward.filter(item=>!item.empty).map(item=>item.id)),
          input.rewardId,input.missionOfferId || null,old.alternatives?r.context.district.id:null);
      }
      if (r.status==='REWARD') sql('INSERT INTO infinity_stage_results VALUES (?,?,?)')
        .run(id,r.context.stage,JSON.stringify(r.lastResult));
      return {run:r,duplicate:false};
    });
  }
  const summary=`SELECT id AS runId,status,completed AS completedStages,orders AS optionalCount,
    minutes AS totalUsedTime,snapshot_json->>'endCode' AS endCode
    FROM infinity_runs WHERE guest_id=?`;
  const best=(g,day='')=>sql(summary+' AND challenge_day=? ORDER BY completed DESC,orders DESC,minutes LIMIT 1').get(g,day)||null;
  const history=(g,n)=>sql(summary+" AND challenge_day='' AND status NOT IN ('PLAYING','REWARD') ORDER BY updated_at DESC,rowid DESC LIMIT ?").all(g,n);
  return {db,memoryOnly:file===':memory:',guest,current,get,create,act,best,history,transaction,journal:g=>journal(db,g)};
}
module.exports={open};
