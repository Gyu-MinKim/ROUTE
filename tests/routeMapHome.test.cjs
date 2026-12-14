'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

// Each test file runs in its own process. Never use the on-disk game store here.
process.env.ROUTE_DB = ':memory:';
process.env.ROUTE_INFINITY_ENABLED = '1';
process.env.ROUTE_GRAPH_MODE = 'subway';
process.env.KAKAO_MAP_JS_KEY = 'public-test-key';
process.env.KAKAO_REST_API_KEY = 'server-only-test-key';

test('ROUTE serves the Kakao browser SDK alongside the INFINITY entry', async t => {
  const app = require('../server.js');
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    app.locals.store.db.close();
  });
  await once(server, 'listening');
  for (const path of ['/', '/index.html']) {
    const res = await fetch('http://127.0.0.1:' + server.address().port + path);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /href="\/infinity\.html"/);
    assert.match(html, /id="btn-kakao-map"/);
    assert.match(html, /src="kakaoMap\.js"/);
    const sdk = [...html.matchAll(/<script[^>]+src="https:\/\/dapi\.kakao\.com\/v2\/maps\/sdk\.js\?([^"]+)"/g)];
    assert.equal(sdk.length, 1);
    const params = new URLSearchParams(sdk[0][1].replaceAll('&amp;', '&'));
    assert.equal(params.get('appkey'), process.env.KAKAO_MAP_JS_KEY);
    assert.equal(params.get('autoload'), 'false');
    assert.ok(!html.includes(process.env.KAKAO_REST_API_KEY));
  }
});
