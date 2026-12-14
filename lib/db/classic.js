'use strict';
const { createHash } = require('node:crypto');

const isId = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

function conflict() {
  throw Object.assign(Error('stale_version'), { status: 409 });
}

function classicStore(store, readHistory, weekLength) {
  const { db, transaction } = store;
  const sql = query => db.prepare(query);
  const insertResult = (id, guest, result) => sql(
    'INSERT INTO route_results(id,guest_id,record) VALUES (?,?,?)'
  ).run(id, guest, JSON.stringify(result));

  transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS route_sessions(
        id TEXT PRIMARY KEY, guest_id TEXT NOT NULL REFERENCES guest_slots(id),
        version INTEGER NOT NULL, status TEXT NOT NULL, snapshot TEXT NOT NULL,
        touched INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS route_recent ON route_sessions(guest_id,status,touched);
      CREATE TABLE IF NOT EXISTS route_weeks(
        id TEXT PRIMARY KEY, guest_id TEXT NOT NULL REFERENCES guest_slots(id),
        version INTEGER NOT NULL, status TEXT NOT NULL, snapshot TEXT NOT NULL,
        touched INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS week_recent ON route_weeks(guest_id,status,touched);
      CREATE TABLE IF NOT EXISTS route_results(
        id TEXT PRIMARY KEY, guest_id TEXT REFERENCES guest_slots(id), record TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS result_owner ON route_results(guest_id);
      CREATE TABLE IF NOT EXISTS route_imports(
        guest_id TEXT NOT NULL REFERENCES guest_slots(id), level INTEGER NOT NULL, stars INTEGER NOT NULL,
        PRIMARY KEY(guest_id,level));
      CREATE TABLE IF NOT EXISTS route_starts(
        guest_id TEXT NOT NULL REFERENCES guest_slots(id), request_id TEXT NOT NULL,
        signature TEXT NOT NULL, result_id TEXT NOT NULL, PRIMARY KEY(guest_id,request_id));
      CREATE TABLE IF NOT EXISTS route_migrations(name TEXT PRIMARY KEY);
    `);
    if (!sql("SELECT 1 FROM route_migrations WHERE name='history-v1'").get()) {
      let records;
      try { records = readHistory(true); }
      catch {
        console.warn('Legacy history unreadable. Import will retry at the next startup.');
        return;
      }
      records.forEach((record, index) => {
        if (record && typeof record === 'object' && typeof record.mode === 'string') {
          insertResult('legacy-' + index, null, record);
        }
      });
      sql("INSERT INTO route_migrations VALUES ('history-v1')").run();
    }
  });

  function load(table, guest, id) {
    if (typeof id !== 'string') return null;
    const row = sql("SELECT snapshot FROM " + table + " WHERE guest_id=? AND id=? AND status!='replaced'").get(guest,id);
    if (!row) return null;
    const state = JSON.parse(row.snapshot);
    if (table === 'route_sessions') {
      Object.assign(state, state.init);
    }
    return state;
  }

  function save(table, guest, state, status) {
    const previous = state.version;
    const version = (previous ?? -1) + 1;
    const payload = { ...state, version };
    // Immutable map, weights and goals are already present in init. Promises are process-local.
    if (state.init) {
      for (const key of Object.keys(state.init)) delete payload[key];
      delete payload.feedback;
    }
    const snapshot = JSON.stringify(payload);
    if (previous == null) {
      sql('INSERT INTO ' + table + ' VALUES (?,?,?,?,?,?)')
        .run(state.id, guest, version, status, snapshot, state.touched);
    } else {
      const updated = sql(`UPDATE ${table} SET version=?,status=?,snapshot=?,touched=?
        WHERE id=? AND guest_id=? AND version=?`)
        .run(version,status,snapshot,state.touched,state.id,guest,previous);
      if (!updated.changes) conflict();
    }
    state.version = version;
  }

  function startRequest(guest, action, body) {
    if (body?.startRequestId == null) return null;
    if (!isId(body.startRequestId)) throw Object.assign(Error('invalid_action_id'), {status:400});
    const {startRequestId,mode,round,levelId,scenarioId,weekId,choice,sessionId} = body;
    const fields = [action,mode,round,levelId,scenarioId,weekId,choice,sessionId];
    // 기존 즉시 공개 요청의 서명은 유지하고 단계별 공개 요청은 구분한다.
    if (action === '/api/simulate/start' && body.hintPolicy !== undefined && body.hintPolicy !== 'immediate')
      fields.push(body.hintPolicy);
    const signature = createHash('sha256').update(JSON.stringify(fields)).digest('hex');
    const existing = sql('SELECT signature,result_id FROM route_starts WHERE guest_id=? AND request_id=?')
      .get(guest,startRequestId);
    if (existing && existing.signature !== signature) conflict();
    return { id:startRequestId, signature, resultId:existing?.result_id };
  }

  function rememberStart(guest, request, id) {
    if (request && !sql('INSERT OR IGNORE INTO route_starts VALUES (?,?,?,?)')
      .run(guest,request.id,request.signature,id).changes) conflict();
  }

  function saveWeek(guest, week) {
    save('route_weeks',guest,week,week.day > weekLength ? 'done' : 'active');
  }

  function startWeek(guest, week, request) {
    transaction(() => {
      rememberStart(guest,request,week.id);
      saveWeek(guest,week);
    });
  }

  function saveRound(guest, round, { week, result, retryId, request } = {}) {
    transaction(() => {
      rememberStart(guest,request,round.id);
      if (retryId && !sql("DELETE FROM route_sessions WHERE guest_id=? AND id=? AND status!='active'")
        .run(guest,retryId).changes) conflict();
      if (round.version == null && week) {
        sql(`UPDATE route_sessions SET status='replaced',version=version+1
          WHERE guest_id=? AND status='active' AND snapshot->>'init'->>'weekId'=?`).run(guest,week.id);
      }
      if (week) saveWeek(guest,week);
      save('route_sessions',guest,round,round.status);
      if (result) insertResult(round.id,guest,result);
    });
  }

  function latest(table,guest) {
    const latest = sql(`SELECT id,status FROM ${table} WHERE guest_id=?
      ORDER BY touched DESC,rowid DESC LIMIT 1`).get(guest);
    return latest?.status === 'active' ? latest.id : null;
  }

  function importStars(guest, progress) {
    transaction(() => {
      const put = sql(`INSERT INTO route_imports VALUES (?,?,?)
        ON CONFLICT(guest_id,level) DO UPDATE SET stars=max(stars,excluded.stars)`);
      for (const [level,stars] of Object.entries(progress)) put.run(guest,Number(level),stars);
    });
  }

  function history() {
    return sql('SELECT record FROM route_results ORDER BY rowid DESC LIMIT 500').all()
      .map(row => JSON.parse(row.record));
  }

  function checkAction(state, body, action) {
    const { actionId, expectedVersion } = body;
    if (actionId != null && !isId(actionId))
      throw Object.assign(Error('invalid_action_id'), { status: 400 });
    if (actionId) {
      const signature = createHash('sha256').update(JSON.stringify([action,body.to,body.mode,expectedVersion])).digest('hex');
      if (state.actions?.[actionId]) {
        if (state.actions[actionId] !== signature) conflict();
        return true;
      }
      state.actions ??= {};
      state.actions[actionId] = signature;
    }
    if (expectedVersion != null && expectedVersion !== state.version) conflict();
    return false;
  }

  return { history, insertResult, importStars, checkAction,
    session: (guest,id) => load('route_sessions',guest,id),
    week: (guest,id) => load('route_weeks',guest,id),
    latestSession: guest => latest('route_sessions',guest),
    latestWeek: guest => latest('route_weeks',guest),
    startRequest, startWeek, saveWeek, saveRound };
}

module.exports = { classicStore };
