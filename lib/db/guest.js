'use strict';
const { randomBytes } = require('node:crypto');

// Browsers share cookies across localhost ports. Keep ZIP previews separate.
const preview = process.env.ROUTE_PREVIEW === '1';
const cookieName = preview ? 'route_preview_guest' : 'route_guest';
const lifetime = 90 * 24 * 3600 * 1000;

let registrations = 0;
let windowEnds = 0;
function issueGuest(store, value) {
  const now = Date.now();
  if (now >= windowEnds) {
    registrations = 0;
    windowEnds = now + 60000;
  }
  if (++registrations > 120) throw Object.assign(Error('RATE_LIMITED'), { status: 429 });
  return store.guest(value, true);
}

function token(req, name) {
  const pair = req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(name + '='));
  const value = pair?.slice(name.length + 1);
  return /^[a-f0-9]{64}$/.test(value) ? value : null;
}

function originFor(req) {
  return process.env.ROUTE_INFINITY_ORIGIN || req.protocol + '://' + req.get('host');
}

function sameSite(req) {
  const source = req.get('origin');
  const site = req.get('sec-fetch-site');
  return (!source || source === originFor(req)) && (!site || ['same-origin', 'none'].includes(site));
}

function identify(store, req, res, { create = false, name = cookieName, migrate = false } = {}) {
  const shared = name === cookieName;
  const secret = token(req, name);
  const guest = secret && store.guest(secret);
  // The old cookie is only visible on /api/infinity. Upgrade it on bootstrap.
  const legacy = !preview && shared && migrate && token(req, 'ri');
  const oldGuest = legacy && store.guest(legacy);
  if (oldGuest && oldGuest !== guest && guest) {
    // A first visit to the classic game may already have created a new slot.
    // Only transfer that slot's classic records while it has no INFINITY saves.
    store.transaction(() => {
      if (store.db.prepare('SELECT 1 FROM infinity_runs WHERE guest_id=?').get(guest)) {
        throw Object.assign(Error('SAVE_CONFLICT'), { status: 409 });
      }
      store.db.prepare(`INSERT INTO route_imports SELECT ?,level,stars FROM route_imports WHERE guest_id=?
        ON CONFLICT(guest_id,level) DO UPDATE SET stars=max(stars,excluded.stars)`).run(oldGuest,guest);
      store.db.prepare('DELETE FROM route_imports WHERE guest_id=?').run(guest);
      for (const table of ['route_sessions', 'route_weeks', 'route_results', 'route_starts', 'tutorial_events']) {
        store.db.prepare('UPDATE ' + table + ' SET guest_id=? WHERE guest_id=?').run(oldGuest, guest);
      }
      store.db.prepare('DELETE FROM guest_slots WHERE id=?').run(guest);
    });
  }
  if (!oldGuest && guest) return guest;
  if (!oldGuest && !create) return null;
  const value = oldGuest ? legacy : randomBytes(32).toString('hex');
  const id = oldGuest || issueGuest(store, value);
  const options = { path: shared ? '/api' : '/api/infinity', httpOnly: true, sameSite: 'strict',
    secure: originFor(req).startsWith('https://') };
  res.cookie(name, value, { ...options, maxAge: lifetime });
  if (oldGuest) res.clearCookie('ri', { ...options, path: '/api/infinity' });
  return id;
}

function clearGuestCookies(res) {
  res.clearCookie(cookieName, { path: '/api' });
  if (!preview) res.clearCookie('ri', { path: '/api/infinity' });
}

module.exports = { cookieName, sameSite, originFor, identify, clearGuestCookies };
