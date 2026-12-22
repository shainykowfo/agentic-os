'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const L = require('./lib.js');
const core = require('./core.js');
const ask = require('./ask.js');
const PORT = +(process.env.PORT || 8797) || 8797, FILE = process.env.NERVE_HTML || path.join(__dirname, 'nerve.html'), V = 3;
let _sig = null;
const getSig = () => (_sig === null ? (_sig = (() => { try { return require('./notify.js').codeSig(); } catch (e) { return ''; } })()) : _sig);
let _htmlCache = null; // { mtime: number, buf: Buffer }
function readHtmlCached(cb) {
  fs.stat(FILE, (err, st) => {
    if (err) return cb(err);
    if (_htmlCache && _htmlCache.mtime === st.mtimeMs) return cb(null, _htmlCache.buf);
    fs.readFile(FILE, 'utf8', (e2, html) => {
      if (e2) return cb(e2);
      const buf = Buffer.from(html.split('__NERVE_TOKEN__').join(TOKEN), 'utf8');
      _htmlCache = { mtime: st.mtimeMs, buf };
      cb(null, buf);
    });
  });
}
const TOKEN = crypto.randomBytes(24).toString('hex'), TOKEN_FILE = path.join(L.CACHE, `token-${PORT}`);
const LIMIT = 256 * 1024;
const BLOCKED = L.READONLY ? new Set(['/api/restore', '/api/revert', '/api/answer/save',
  '/api/garden/decide']) : new Set();

const clients = new Set();
const emit = o => { const s = `data: ${JSON.stringify(o)}\n\n`; for (const r of clients) r.write(s); };
const MP_FILES = { 'vision_bundle.mjs': 'text/javascript; charset=utf-8', 'vision_wasm_internal.js': 'text/javascript; charset=utf-8', 'vision_wasm_internal.wasm': 'application/wasm', 'hand_landmarker.task': 'application/octet-stream' };
const SEC = {'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' };
const json = (res, code, o) => { if (res.headersSent) return; res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', ...SEC }); res.end(JSON.stringify(o)); };
const body = req => new Promise((ok, bad) => {
  let b = '', n = 0, dead = false;
  req.on('data', d => { if (dead) return; n += d.length; if (n > LIMIT) { dead = true; const e = new Error('request too large'); e.code = 413; bad(e); return; } b += d; });
  req.on('end', () => { if (dead) return; try { ok(b ? JSON.parse(b) : {}); } catch (e) { e.code = 400; e.message = 'bad JSON'; bad(e); } });
  req.on('error', bad);
});
function drain(req, send, big) { let done = false; const fin = () => { if (!done) { done = true; send(); } }; req.on('end', fin); req.on('error', fin); req.resume(); if (big) setTimeout(() => { fin(); req.destroy(); }, 2000); if (req.complete) fin(); }
const wrap = (res, p) => Promise.resolve().then(p).then(r => json(res, 200, r), e => {
  if (!/path outside|bad commit|verdict|into\?|no fragment|outdated|changed after|thread changed|no such|not connected|read-only/.test(e.message)) L.log('API:', e.stack || e.message);
  const known = /path outside|bad commit|verdict|into\?|thread changed|no such|not connected|read-only/.test(e.message);
  const code = Number.isInteger(e.code) && e.code >= 400 && e.code < 500 ? e.code : known ? 400 : 500;
  json(res, code, { error: e.message });
});
const hosts = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);
const origins = new Set([...hosts].map(h => 'http://' + h));
const same = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

const withPreset = b => { const p = ask.PRESETS[b && b.preset]; return p && p.pre ? { ...b, pre: p.pre } : b; };

async function streamAnswer(req, res, b) {
  const ctx = await core.contextFor(b.items);
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', ...SEC });
  const send = o => { if (!res.writableEnded) res.write('data: ' + JSON.stringify(o) + '\n\n'); };
  send({ type: 'ctx', ctx: ctx.map(({ k, id, p, t, h }) => ({ k, id, p, t, h })) });
  const h = ask.stream({ q: String(b.q || '').slice(0, 2000), ctx, history: Array.isArray(b.history) ? b.history : [] }, ev => { send(ev); if (ev.type === 'done' || ev.type === 'error') res.end(); });
  res.on('close', () => h.stop());
}

let _actW = null;
const actWatch = () => _actW || (_actW = require('./activity.js').createWatcher(emit));

const routes = {
  'GET /api/activity': q => require('./activity.js').readActivity({ since: q.get('since') }),
  'GET /api/agents': () => require('./agents/api.js').agents(),
  'GET /api/agent': async q => { const id = String(q.get('id') || ''); await require('./agents/capabilities.js').optionsLive(id); return require('./agents/console.js').detail(id); },
  'GET /api/agent/options': q => require('./agents/capabilities.js').optionsLive(String(q.get('id') || '')),
  'GET /api/agent/route': q => require('./agents/capabilities.js').routeTask(String(q.get('task') || '')),
  'GET /api/agent/icons': () => require('./agents/console.js').icons(),
  'GET /api/capabilities': () => require('./agents/capabilities.js').capabilities(),
  'POST /api/agent/toggle': (q, b) => require('./agents/console.js').toggle(b),
  'POST /api/agent/open': (q, b) => require('./agents/console.js').openApp(b),
  'POST /api/capture': (q, b) => require('./capture.js').save(b),
  'POST /api/capture/undo': (q, b) => require('./capture.js').undo(b),
  'GET /api/note': q => require('./note.js').read(q.get('p')),
  'POST /api/note/mentions': (q, b) => require('./note.js').mentions(b),
  'POST /api/voice/winh': () => require('./winvoice.js').winh().then(() => ({ ok: 1 }), e => { e.message = 'Windows voice typing is unavailable: Win+H'; throw e; }),
  'GET /api/context': () => require('./context.js').context(),
  'GET /api/runtime': () => require('./runtime.js').view(),
  'GET /api/ping': () => ({ v: V, pid: process.pid, sig: getSig(), ro: L.READONLY, agentsRo: L.READONLY && process.env.NERVE_AGENTS !== '1' }),
  'POST /api/quit': () => { setTimeout(() => { core.stop(); process.exit(0); }, 50); return { ok: 1 }; },
  'GET /api/meta': () => core.meta(),
  'POST /api/retrieve': (q, b) => core.retrieve(withPreset(b)),
  'GET /api/claude': () => ask.status(),
  'POST /api/claude/login': () => ask.login(),
  'POST /api/rebuild': async () => { await core.rebuild(); return { ok: 1 }; },
  'GET /api/today': () => require('./today.js').today(core),
  'POST /api/conflict/close': (q, b) => require('./today.js').closeOne(b && b.n),
  'GET /api/todoist': () => { const t = require('./todoist.js'); if (!L.CFG.personal && !process.env.TODOIST_TOKEN) return require('./tasks.js').view();
    return { status: t.status(), mode: t.mode(), upcoming: t.upcoming(), tasks: t.read().tasks }; },
  'POST /api/todoist/close': (q, b) => require('./todoist.js').setDone(b && b.id, true),
  'POST /api/todoist/reopen': (q, b) => require('./todoist.js').setDone(b && b.id, false),
  'GET /api/presets': () => Object.entries(ask.PRESETS).map(([id, p]) => ({ id, name: p.name })),
  'GET /api/threads': () => ask.listThreads(),
  'GET /api/thread': q => ask.getThread(q.get('id')),
  'POST /api/thread': (q, b) => ask.saveThread(b),
  'POST /api/thread/delete': (q, b) => ask.deleteThread(String(b.id || '')),
  'POST /api/answer/save': (q, b) => ask.saveAnswer(b),
  'POST /api/answer': (q, b) => core.answer(b),
  'GET /api/history': q => core.history(q.get('p')),
  'GET /api/version': q => core.version(q.get('p'), q.get('c'), q.get('at')),
  'GET /api/archive': async q => {
    const all = await core.archive(), s = (q.get('q') || '').toLowerCase(), moved = q.get('moved') === '1';
    const list = all.filter(x => (moved || !x.moved) && (!s || x.p.toLowerCase().includes(s)));
    return { total: all.length, hidden: all.filter(x => x.moved).length, n: list.length, items: list.slice(0, Math.min(1000, +q.get('limit') || 200)) };
  },
  'POST /api/restore': (q, b) => core.restore(b),
  'POST /api/revert': (q, b) => core.revert(b),
  'GET /api/changes': q => core.changes(+q.get('n') || 80),
  'GET /api/garden': () => core.getGarden(),
  'POST /api/garden/run': () => core.garden(),
  'POST /api/garden/decide': (q, b) => core.decide(b),
};

function handler(req, res) {
  if (!hosts.has(String(req.headers.host || '').toLowerCase())) { res.writeHead(421, SEC); res.end('bad host'); return; }
  const origin = req.headers.origin;
  if (origin && !origins.has(origin)) { res.writeHead(403, SEC); res.end('bad origin'); return; }
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname.startsWith('/api/')) {
    if (u.pathname !== '/api/ping') {
      const sseQ = u.pathname === '/api/events' || u.pathname === '/api/orchestra/events';
      const tok = req.headers['x-nerve-token'] || (sseQ ? u.searchParams.get('t') : '');
      if (!same(tok, TOKEN)) return json(res, 403, { error: 'no session token — reload the page' });
    }
    if (u.pathname === '/api/events' && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', ...SEC, connection: 'keep-alive' });
      res.write(': ok\n\n'); clients.add(res); actWatch().start();
      req.on('close', () => { clients.delete(res); if (!clients.size) actWatch().stop(); }); return;
    }
    if (u.pathname === '/api/agent/chat' && req.method === 'POST') {
      if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return drain(req, () => json(res, 415, { error: 'only application/json' }));
      body(req).then(b => {
        res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', ...SEC });
        const send = o => { if (!res.writableEnded) res.write('data: ' + JSON.stringify(o) + '\n\n'); };
        const h = require('./agents/console.js').chat({ id: String(b.id || ''), text: b.text, session: b.session, model: b.model, effort: b.effort, style: b.style }, ev => { send(ev); if (ev.type === 'done' || ev.type === 'error') res.end(); });
        res.on('close', () => { if (!res.writableEnded) h.stop(); });
      }, e => drain(req, () => json(res, e.code || 400, { error: e.message }), e.code === 413));
      return;
    }
    if (u.pathname === '/api/answer/stream' && req.method === 'POST') {
      if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return drain(req, () => json(res, 415, { error: 'only application/json' }));
      body(req).then(b => streamAnswer(req, res, b).catch(e => { if (res.headersSent) { res.write('data: ' + JSON.stringify({ type: 'error', error: e.message }) + '\n\n'); res.end(); } else json(res, 400, { error: e.message }); }), e => drain(req, () => json(res, e.code || 400, { error: e.message }), e.code === 413));
      return;
    }
    const r = routes[req.method + ' ' + u.pathname];
    if (!r) return json(res, 404, { error: 'no such API' });
    if (BLOCKED.has(u.pathname)) return json(res, 403, { error: 'read-only: the app does not change your notes' });
    if (req.method === 'POST') {
      if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return drain(req, () => json(res, 415, { error: 'only application/json' }));
      if (+req.headers['content-length'] > LIMIT) return drain(req, () => json(res, 413, { error: 'request too large' }), true);
      body(req).then(b => wrap(res, () => r(u.searchParams, b)), e => drain(req, () => json(res, e.code || 400, { error: e.message }), e.code === 413));
    } else wrap(res, () => r(u.searchParams));
    return;
  }
  if (u.pathname === '/favicon.ico') { res.writeHead(204, SEC); res.end(); return; }
  if (u.pathname.startsWith('/vendor/mp/')) {
    const f = u.pathname.slice(11), ty = req.method === 'GET' && Object.hasOwn(MP_FILES, f) ? MP_FILES[f] : null;
    if (!ty) { res.writeHead(404, SEC); res.end('none'); return; }
    fs.readFile(path.join(__dirname, 'vendor', 'mp', f), (err, buf) => {
      if (err) { res.writeHead(404, SEC); res.end('none'); return; }
      res.writeHead(200, { 'content-type': ty, ...SEC, 'cache-control': 'max-age=86400' }); res.end(buf);
    });
    return;
  }
  if (req.method !== 'GET' || (u.pathname !== '/' && u.pathname !== '/nerve.html')) { res.writeHead(404, SEC); res.end('none'); return; }
  readHtmlCached((err, buf) => {
    if (err) { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8', ...SEC }); res.end('No nerve.html — run build.js'); return; }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': buf.length, ...SEC, 'x-frame-options': 'DENY' });
    res.end(buf);
  });
}

function start() {
  const t0 = Date.now();
  core.startWorker();
  const srv = http.createServer(handler);
  srv.requestTimeout = 120000;
  let tries = 0;
  const listen = () => srv.listen(PORT, '127.0.0.1');
  srv.on('error', e => {
    if (e.code !== 'EADDRINUSE') throw e;
    if (++tries > 4) { console.log(`Port ${PORT} is busy and does not free up — close the old server`); process.exit(1); }
    http.get({ host: '127.0.0.1', port: PORT, path: '/api/ping', headers: { host: `localhost:${PORT}` } }, r => {
      let b = ''; r.on('data', d => b += d); r.on('end', () => {
        let v = 0, sig = ''; try { ({ v, sig } = JSON.parse(b)); } catch (x) {}
        if (v === V && sig === getSig()) { console.log(`Port ${PORT}: a server is already running, v${V}`); process.exit(0); }
        let old = ''; try { old = fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch (x) {}
        const q = http.request({ host: '127.0.0.1', port: PORT, path: '/api/quit', method: 'POST', headers: { host: `localhost:${PORT}`, 'content-type': 'application/json', 'x-nerve-token': old } }, rr => { rr.resume(); setTimeout(listen, 400); });
        q.on('error', () => setTimeout(listen, 400)); q.end('{}');
      });
    }).on('error', () => { console.log(`Port ${PORT} is used by another program`); process.exit(1); });
  });
  srv.listen(PORT, '127.0.0.1', async () => {
    try { fs.writeFileSync(TOKEN_FILE, TOKEN, { mode: 0o600 }); } catch (e) {}
    console.log(`Agentic OS: http://localhost:${PORT} (port ready in ${Date.now() - t0} ms)`);
    L.log(`server v${V} on ${PORT}, port ready in ${Date.now() - t0} ms`);
    readHtmlCached(() => {}); setImmediate(getSig);
    try {
      const c = await core.ready(); const r = await core.buildIndex(); await core.garden();
      console.log(`index: ${r.notes} notes, ${r.chunks} fragments, re-read ${r.reread}, ${r.ms} ms (cache ${c && c.cached ? 'yes' : 'none'})`);
      L.log(`index ${r.notes}/${r.chunks}, re-read ${r.reread}, ${r.ms} ms, cache ${c && c.cached}`);
      emit({ type: 'ready', notes: r.notes });
      require('./todoist.js').start(emit);
      if (process.env.NERVE_NOWATCH !== '1') {
        const w = core.watch(emit); console.log(w.ok ? 'watching the notes folder' : 'watcher unavailable');
        let built = 0; try { built = fs.statSync(FILE).mtimeMs; } catch (e) {}
        if (w.ok && (await core.maxMtime()) > built) w.kick('(on start)');
      }
    } catch (e) { L.log('index start:', e.stack || e.message); console.log('index not built: ' + e.message); }
  });
  const bye = () => { try { if (fs.readFileSync(TOKEN_FILE, 'utf8') === TOKEN) fs.unlinkSync(TOKEN_FILE); } catch (e) {} };
  process.on('exit', bye); process.on('SIGINT', () => process.exit(0)); process.on('SIGTERM', () => process.exit(0));
  process.on('uncaughtException', e => { L.log('uncaught:', e.stack || e.message); });
  return srv;
}
if (require.main === module) start();
module.exports = { start, TOKEN };
