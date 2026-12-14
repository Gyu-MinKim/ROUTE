'use strict';
const { nickname, koreaDay, challengeStatus } = require('./challenges');

function profile(store, classic, guest, infinityEnabled) {
  const { db } = store;
  const modes = db.prepare(`SELECT record->>'mode' AS mode, count(*) AS plays,
      sum(record->>'status'='success') AS clears, max(CASE WHEN record->>'status'='success'
      THEN record->>'round' END) AS bestRound
    FROM route_results WHERE guest_id=? GROUP BY mode ORDER BY mode`).all(guest);
  const stars = db.prepare(`SELECT level,max(stars) AS stars FROM (
      SELECT record->>'level' AS level,record->>'stars' AS stars FROM route_results
      WHERE guest_id=? AND record->>'mode'='level' AND record->>'stars'>0
      UNION ALL SELECT level,stars FROM route_imports WHERE guest_id=?
    ) GROUP BY level`).all(guest,guest);
  const best = store.best(guest);
  const totals = db.prepare(`SELECT count(*) AS attempts,coalesce(sum(completed),0) AS stages,
    coalesce(sum(orders),0) AS orders,coalesce(max(completed),0) AS longest
    FROM infinity_runs WHERE guest_id=?`).get(guest);
  const movements = db.prepare(`SELECT mode,count(*) AS moves FROM (
      SELECT value AS mode FROM route_results,json_each(record,'$.moves') WHERE guest_id=?
      UNION ALL
      SELECT payload_json->>'mode' FROM infinity_actions a JOIN infinity_runs r ON r.id=a.run_id
        WHERE r.guest_id=? AND a.type='move'
    ) GROUP BY mode ORDER BY moves DESC,mode`).all(guest,guest);
  const achievements = [];
  if (modes.some(m => m.clears)) achievements.push('FIRST_ARRIVAL');
  if (stars.some(level => level.stars === 3)) achievements.push('THREE_STARS');
  if (totals.stages) achievements.push('FIRST_STAGE');
  if (totals.orders) achievements.push('FIRST_ORDER');
  if (totals.longest >= 5) achievements.push('DISTRICT_CLEAR');
  if (db.prepare("SELECT 1 FROM infinity_runs WHERE guest_id=? AND challenge_day!='' AND completed>0").get(guest)) achievements.push('DAILY_CLEAR');
  return {
    nickname: nickname(guest), achievements, movements,
    classic: { modes, levelStars: Object.fromEntries(stars.map(s => [s.level,s.stars])),
      sessionId: classic.latestSession(guest), weekId: classic.latestWeek(guest) },
    infinity: { enabled: infinityEnabled, currentRunId: store.current(guest) || null,
      best, totals, dailyRunId: store.current(guest,koreaDay()) || null }
  };
}

function history(db, guest, limit) {
  const today = koreaDay();
  const rounds = db.prepare(`SELECT record FROM route_results WHERE guest_id=?
    ORDER BY rowid DESC LIMIT ?`).all(guest,limit).map(row => JSON.parse(row.record));
  const runs = db.prepare(`SELECT id AS runId, status, completed AS completedStages, orders AS optionalCount,
    minutes AS totalUsedTime, nullif(challenge_day,'') AS challengeDay, strftime('%Y-%m-%dT%H:%M:%SZ',updated_at) AS updatedAt,
    snapshot_json->>'endReason' AS endReason, snapshot_json->>'endCode' AS endCode
    FROM infinity_runs WHERE guest_id=? ORDER BY updated_at DESC,rowid DESC LIMIT ?`).all(guest,limit)
    .map(row => ({ ...row, ...challengeStatus(row, today) }));
  return { rounds, runs };
}

function eraseGuest(store, guest) {
  store.transaction(() => {
    for (const table of ['reward_choices','infinity_actions','infinity_stage_results']) {
      store.db.prepare(`DELETE FROM ${table} WHERE run_id IN
        (SELECT id FROM infinity_runs WHERE guest_id=?)`).run(guest);
    }
    for (const table of ['requests','infinity_runs','route_sessions','route_weeks','route_results',
      'route_imports','route_starts','tutorial_events']) {
      store.db.prepare('DELETE FROM ' + table + ' WHERE guest_id=?').run(guest);
    }
    store.db.prepare('DELETE FROM guest_slots WHERE id=?').run(guest);
  });
}

module.exports = { profile, history, eraseGuest };
