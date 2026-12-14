'use strict';

const reports = {
  classic: `SELECT record->>'mode' AS mode, record->>'level' AS level, record->>'round' AS round,
    count(*) AS plays, sum(record->>'status'='success') AS clears,
    round(avg(record->>'time'),1) AS avgMinutes, round(avg(record->>'res'),1) AS avgCost
    FROM route_results GROUP BY mode,level,round ORDER BY mode,level,round`,
  failures: `SELECT mode,reason,count(*) AS failures FROM (
    SELECT record->>'mode' AS mode,coalesce(record->>'reason','unknown') AS reason
      FROM route_results WHERE record->>'status'='fail'
    UNION ALL SELECT 'infinity',snapshot_json->>'endReason' FROM infinity_runs WHERE status='FAILED'
    ) GROUP BY mode,reason`,
  constraints: `SELECT reason.value AS constraintType,count(DISTINCT r.id) AS affectedRounds
    FROM route_results r,json_each(r.record,'$.blockedBy') move,json_each(move.value) reason
    WHERE r.record->>'status'='fail' GROUP BY reason.value`,
  moves: `SELECT game,transport,count(*) AS moves FROM (
    SELECT record->>'mode' AS game,value AS transport FROM route_results,json_each(record,'$.moves')
    UNION ALL SELECT 'infinity',payload_json->>'mode' FROM infinity_actions WHERE type='move'
    ) GROUP BY game,transport ORDER BY game,moves DESC`,
  stages: `SELECT profile,stage,sum(cleared) AS clears,sum(failed) AS failures,sum(abandoned) AS abandoned FROM (
    SELECT r.snapshot_json->>'profile' AS profile,s.stage,1 AS cleared,0 AS failed,0 AS abandoned
      FROM infinity_stage_results s JOIN infinity_runs r ON r.id=s.run_id
    UNION ALL
    SELECT snapshot_json->>'profile',snapshot_json->>'context'->>'stage',0,status='FAILED',status='ABANDONED'
      FROM infinity_runs WHERE status IN ('FAILED','ABANDONED')
      AND completed < snapshot_json->>'context'->>'stage'
    ) GROUP BY profile,stage ORDER BY profile,stage`,
  rewards: `SELECT r.snapshot_json->>'profile' AS profile,offer.value AS reward,
    count(*) AS offered,sum(offer.value=c.selected) AS selected
    FROM reward_choices c JOIN infinity_runs r ON r.id=c.run_id,json_each(c.offered) offer
    GROUP BY profile,reward ORDER BY profile,reward`,
  contracts: `SELECT c.contract, count(*) AS selected,count(s.stage) AS clears,
    sum(CASE WHEN c.contract='RISK' AND s.stage IS NOT NULL
      THEN max(0,s.result_json->>'gained'-1900-(s.result_json->>'bonus')) ELSE 0 END) AS extraPaid
    FROM reward_choices c LEFT JOIN infinity_stage_results s ON s.run_id=c.run_id AND s.stage=c.stage+1
    WHERE c.contract IS NOT NULL GROUP BY c.contract`,
  builds: `SELECT traits,count(*) AS attempts,round(avg(completed),2) AS avgStages FROM (
    SELECT completed,(SELECT group_concat(value, '+') FROM
      (SELECT value FROM json_each(snapshot_json,'$.context.traits') ORDER BY value)) AS traits
    FROM infinity_runs WHERE status IN ('FAILED','ABANDONED','RETIRED')
    ) GROUP BY traits ORDER BY attempts DESC LIMIT 100`,
  tutorial: `SELECT mode,outcome,count(*) AS events,count(DISTINCT guest_id) AS players,
    count(DISTINCT CASE WHEN mode='infinity' AND EXISTS (
      SELECT 1 FROM infinity_runs r WHERE r.guest_id=e.guest_id AND r.completed>0
    ) OR mode='classic' AND EXISTS (
      SELECT 1 FROM route_results r WHERE r.guest_id=e.guest_id AND r.record->>'status'='success'
    ) THEN guest_id END) AS playersWithClear
    FROM tutorial_events e GROUP BY mode,outcome`,
  repeat: `SELECT game,count(*) AS players,sum(plays>1) AS returningPlayers,round(avg(plays),2) AS avgPlays FROM (
    SELECT 'classic' AS game,guest_id,count(*) AS plays FROM route_results WHERE guest_id IS NOT NULL GROUP BY guest_id
    UNION ALL SELECT 'infinity',guest_id,count(*) FROM infinity_runs GROUP BY guest_id
    ) GROUP BY game`
};

function statistics(db) {
  return Object.fromEntries(Object.entries(reports).map(([name,query]) => [name,db.prepare(query).all()]));
}

function csv(db, name) {
  if (!Object.hasOwn(reports,name)) return null;
  const stmt = db.prepare(reports[name]);
  const columns = stmt.columns().map(column => column.name);
  function cell(value) {
    let text = String(value ?? '');
    if (/^\s*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"','""') + '"';
  }
  return '\uFEFF' + [columns,...stmt.all().map(row => columns.map(key => row[key]))]
    .map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

module.exports = { statistics, csv };
