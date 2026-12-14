'use strict';

const { randomBytes, createHash } = require('node:crypto');
const { version, catalogHash, compatible } = require('../infinity/catalog');
const { reject } = require('../infinity/run');

function koreaDay(now = Date.now()) {
  return new Date(now + 9 * 3600000).toISOString().slice(0, 10);
}

// 자정에 일괄 쓰기 없이 현재 날짜로 판정한다. 확정된 결과와 점수는 바꾸지 않는다.
function challengeStatus({ status, challengeDay }, today = koreaDay()) {
  if (challengeDay && challengeDay < today && (status === 'PLAYING' || status === 'REWARD')) {
    return { status: 'EXPIRED', expired: true, endCode: 'CHALLENGE_EXPIRED',
      endReason: '한국 시간 자정에 일일 도전이 끝났어요.' };
  }
  return { status, expired: false };
}

function nickname(guestId) {
  const digest = createHash('sha256').update('route-name:' + guestId).digest('hex');
  const names = ['급행', '도보', '환승', '막차', '첫차', '개찰구', '승강장', '정류장'];
  return names[parseInt(digest[0], 16) % names.length] + '-' + digest.slice(1, 9).toUpperCase();
}

function migrateChallenges(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS daily_challenges(
      day TEXT PRIMARY KEY, seed TEXT NOT NULL, profile TEXT NOT NULL,
      rules_version INTEGER NOT NULL, catalog_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reward_choices(
      run_id TEXT NOT NULL REFERENCES infinity_runs(id), stage INTEGER NOT NULL,
      offered TEXT NOT NULL, selected TEXT NOT NULL, contract TEXT,
      PRIMARY KEY(run_id,stage));
    CREATE TABLE IF NOT EXISTS tutorial_events(
      guest_id TEXT NOT NULL REFERENCES guest_slots(id), event_id TEXT NOT NULL,
      mode TEXT NOT NULL, outcome TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(guest_id,event_id));
  `);
  if (!db.prepare("PRAGMA table_info(infinity_runs)").all().some(col => col.name === 'challenge_day')) {
    db.exec(`ALTER TABLE infinity_runs ADD COLUMN challenge_day TEXT NOT NULL DEFAULT '';
      DROP INDEX IF EXISTS one_active;`);
  }
  if (!db.prepare("PRAGMA table_info(reward_choices)").all().some(col => col.name === 'district_id'))
    db.exec('ALTER TABLE reward_choices ADD COLUMN district_id TEXT');
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS one_active_by_day ON infinity_runs(guest_id,challenge_day)
    WHERE status IN ('PLAYING','REWARD');
    CREATE INDEX IF NOT EXISTS scores ON infinity_runs(challenge_day,guest_id,completed DESC,orders DESC,minutes);`);
}

function dailyChallenge(db, day, profile) {
  db.prepare(`INSERT OR IGNORE INTO daily_challenges VALUES (?,?,?,?,?)`)
    .run(day, randomBytes(16).toString('hex'), profile, version, catalogHash);
  const row = db.prepare('SELECT * FROM daily_challenges WHERE day=?').get(day);
  if (!compatible(row.rules_version,row.catalog_hash)) reject('CHALLENGE_VERSION_CHANGED', 409);
  return row;
}

// A run's score only changes when a stage is settled. Incomplete stages add no points.
function leaderboard(db, guest, day, limit = 20) {
  const order = 'completed DESC, orders DESC, minutes ASC';
  const rows = db.prepare(`
    WITH attempts AS (
      SELECT guest_id,completed,orders,minutes,
        row_number() OVER (PARTITION BY guest_id ORDER BY ${order},id) AS attempt
      FROM infinity_runs WHERE challenge_day=? AND completed>0
    ), ranked AS (
      SELECT guest_id,completed,orders,minutes,
        rank() OVER (ORDER BY ${order}) AS place,
        row_number() OVER (ORDER BY ${order},guest_id) AS position,
        count(*) OVER () AS total FROM attempts WHERE attempt=1
    )
    SELECT * FROM ranked WHERE position<=? OR guest_id=? ORDER BY position
  `).all(day, limit, guest);
  const score = row => ({
    rank: row.place, nickname: nickname(row.guest_id), isMe: row.guest_id === guest,
    completedStages: row.completed, optionalCount: row.orders, totalUsedTime: row.minutes
  });
  const mine = rows.find(row => row.guest_id === guest);
  return { day: day || null, total: rows[0]?.total || 0, entries: rows.slice(0, limit).map(score),
    me: mine ? score(mine) : null };
}

module.exports = { koreaDay, challengeStatus, nickname, migrateChallenges, dailyChallenge, leaderboard };
