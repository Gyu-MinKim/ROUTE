'use strict';

const { timingSafeEqual, createHash } = require('node:crypto');
const { clearGuestCookies, identify, sameSite, originFor } = require('./guest');
const { profile, history, eraseGuest } = require('./profile');
const { statistics, csv } = require('./analytics');

const digest = value => createHash('sha256').update(value).digest();

function install(app, { store, classic, infinityEnabled, publicState, weekView, levels }) {
  const { db } = store;
  const levelIds = new Set(levels.map(level => String(level.id)));
  const invalid = res => res.status(400).json({ error: 'invalid_input' });

  app.use('/api/admin', (req,res,next) => {
    const key = process.env.ROUTE_ADMIN_TOKEN;
    if (!key || !timingSafeEqual(digest(req.get('authorization') || ''),digest('Bearer ' + key)))
      return res.sendStatus(404);
    res.set('Cache-Control','no-store');
    next();
  });
  app.get('/api/admin/stats', (req,res) => res.json(statistics(db)));
  app.get('/api/admin/export/:report.csv', (req,res) => {
    const data = csv(db,req.params.report);
    if (!data) return res.sendStatus(404);
    res.attachment(req.params.report + '.csv').type('text/csv').send(data);
  });

  app.use('/api', (req,res,next) => {
    const personal = req.path === '/profile' || req.path.startsWith('/profile/');
    const game = /^\/(simulate|week)\//.test(req.path) || ['/feedback','/kakao/weights'].includes(req.path);
    if (!game && !personal) return next();
    res.set('Cache-Control','no-store');
    if (!sameSite(req)) return res.status(403).json({ error: 'invalid_origin' });
    const start = req.method === 'POST' && ['/simulate/start','/week/start'].includes(req.path);
    const bootstrap = req.path === '/profile' && req.method === 'GET';
    // Older API clients without a browser cookie can continue using their in-memory session IDs.
    const create = bootstrap || (start && Boolean(req.get('origin') || req.get('sec-fetch-site')));
    req.guest = identify(store,req,res,{create});
    if (personal && !req.guest) return res.status(404).json({ error:'guest_not_found' });
    next();
  });

  app.post(['/api/simulate/start','/api/simulate/retry','/api/week/start'], (req,res,next) => {
    if (!req.guest) return next();
    req.startRequest = classic.startRequest(req.guest,req.path,req.body);
    const id = req.startRequest?.resultId;
    if (!id) return next();
    const week = req.path === '/api/week/start';
    const saved = week ? classic.week(req.guest,id) : classic.session(req.guest,id);
    if (!saved) return res.status(409).json({error:'stale_version'});
    res.json({ ...(week ? weekView(saved) : publicState(saved)), duplicate:true });
  });

  app.get('/api/profile', (req,res) => res.json(profile(store,classic,req.guest,infinityEnabled)));
  app.get('/api/profile/history', (req,res) => {
    const limit = Number(req.query.limit ?? 20);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) return invalid(res);
    res.json(history(db,req.guest,limit));
  });
  app.post('/api/profile/import', (req,res) => {
    const stars = req.body?.levelStars;
    if (!stars || typeof stars !== 'object' || Array.isArray(stars) ||
        Object.entries(stars).some(([id,n]) => !levelIds.has(id) || !Number.isInteger(n) || n < 0 || n > 3))
      return invalid(res);
    classic.importStars(req.guest,stars);
    res.json(profile(store,classic,req.guest,infinityEnabled).classic);
  });
  app.post('/api/profile/tutorial', (req,res) => {
    const { eventId, mode, outcome } = req.body || {};
    if (typeof eventId !== 'string' || !/^[a-f0-9-]{36}$/i.test(eventId) ||
        !['classic','infinity'].includes(mode) || !['completed','skipped'].includes(outcome)) return invalid(res);
    const saved = db.prepare('INSERT OR IGNORE INTO tutorial_events(guest_id,event_id,mode,outcome) VALUES (?,?,?,?)')
      .run(req.guest,eventId,mode,outcome);
    res.json({ duplicate: !saved.changes });
  });
  app.delete('/api/profile', (req,res) => {
    if (req.get('origin') !== originFor(req) || req.body?.confirm !== 'DELETE') return invalid(res);
    eraseGuest(store,req.guest);
    clearGuestCookies(res);
    res.sendStatus(204);
  });
  app.get('/api/simulate/resume', (req,res) => {
    const guest = req.guest;
    const session = guest && classic.session(guest,req.query.sessionId ?? classic.latestSession(guest));
    if (!session) return res.status(404).json({ error:'session_not_found' });
    res.json({ state:publicState(session), result:session.result || null });
  });
  app.get('/api/week/resume', (req,res) => {
    const guest = req.guest;
    const week = guest && classic.week(guest,req.query.weekId ?? classic.latestWeek(guest));
    if (!week) return res.status(404).json({ error:'week_not_found' });
    res.json({ ...weekView(week), sessionId:week.roundId || null });
  });
}

module.exports = { install };
