'use strict';

// Local preview only. The existing server entry point keeps its own settings.
const path = require('node:path');
const { spawn } = require('node:child_process');
if (Number(process.versions.node.split('.')[0]) < 24 || !process.getBuiltinModule('node:sqlite')) {
  console.error('ROUTE INFINITY requires Node.js 24 or later with SQLite.');
  process.exit(1);
}
const port = Number(process.env.ROUTE_PREVIEW_PORT ?? 43761);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('ROUTE_PREVIEW_PORT must be an integer between 0 and 65535.');
  process.exit(1);
}
Object.assign(process.env, {
  ROUTE_PREVIEW: '1',
  ROUTE_INFINITY_ENABLED: '1',
  ROUTE_INFINITY_SAMPLES: '1',
  ROUTE_INFINITY_BALANCE: 'trial-1',
  ROUTE_GRAPH_MODE: 'classic',
  ROUTE_DB: path.resolve(__dirname, '../data/preview.sqlite'),
  ROUTE_INFINITY_ORIGIN: '',
  ROUTE_INFINITY_EXPERIMENT: '',
  ROUTE_ADMIN_TOKEN: '',
  GEMINI_API_KEY: ''
});

const app = require('../server.js');
const server = app.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  console.log('ROUTE                 ' + url);
  console.log('INFINITY              ' + url + 'infinity.html');
  console.log('Districts             ' + url + 'scenic.html');
  console.log('Keep this window open while playing. Press Ctrl+C to stop.');
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    const child = spawn('explorer.exe', [url], { stdio: 'ignore', windowsHide: true });
    child.on('error', () => console.log('Open ' + url + ' in a browser.'));
    child.unref();
  }
});
server.on('error', err => {
  console.error(err.code === 'EADDRINUSE'
    ? 'Port ' + port + ' is busy. Close the previous game window or set ROUTE_PREVIEW_PORT.'
    : err.message);
  process.exitCode = 1;
});
function stop() {
  server.close(() => app.locals.store.db.close());
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
