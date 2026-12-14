'use strict';

const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { statistics, csv } = require('../lib/db/analytics');

function verify(db) {
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' ||
      db.prepare('PRAGMA foreign_key_check').get()) throw Error('Database integrity check failed');
  db.prepare('SELECT id FROM infinity_runs LIMIT 1').get();
}

function copySnapshot(db, destination) {
  const target = path.resolve(destination);
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    if (fs.existsSync(target + suffix)) throw Error('Choose a new destination file');
  }
  const temp = fs.mkdtempSync(path.join(path.dirname(target),'.route-snapshot-'));
  const snapshot = path.join(temp,'snapshot.sqlite');
  try {
    // VACUUM INTO also includes committed pages that still live in the WAL.
    db.prepare('VACUUM INTO ?').run(snapshot);
    fs.chmodSync(snapshot,0o600);
    const copy = new DatabaseSync(snapshot,{ readOnly:true });
    try { verify(copy); } finally { copy.close(); }
    fs.linkSync(snapshot,target);
  } finally {
    fs.rmSync(temp,{recursive:true,force:true});
  }
}

function main([operation, source, argument]) {
  if (!source || !['check','backup','restore','stats','csv'].includes(operation)) {
    throw Error('Usage: node tools/route-db.cjs check|backup|restore|stats|csv SOURCE [NEW_FILE|REPORT]');
  }
  const db = new DatabaseSync(source,{ readOnly:true });
  try {
    verify(db);
    switch (operation) {
      case 'backup':
      case 'restore':
        if (!argument) throw Error('A new destination file is required');
        copySnapshot(db,argument);
        console.log('Verified snapshot:',argument);
        break;
      case 'stats':
        console.log(JSON.stringify(statistics(db),null,2));
        break;
      case 'csv': {
        const result = csv(db,argument);
        if (!result) throw Error('Unknown report');
        process.stdout.write(result);
        break;
      }
      case 'check':
        console.log('Integrity and foreign keys OK');
        break;
    }
  } finally {
    db.close();
  }
}
try { main(process.argv.slice(2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
