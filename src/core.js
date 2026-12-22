'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { execFile, spawn } = require('child_process');
const { Worker } = require('worker_threads');
const L = require('./lib.js');
const { HERE, VAULT, AGENT, posix, skipped, safeRel, safeCommit, frontmatter, authorOf, writeAtomic, appendJsonl, srcOf, log } = L;

let W = null, seq = 0; const pending = new Map(); let ready;
function startWorker() {
  W = new Worker(path.join(HERE, 'ix-worker.js'));
  ready = new Promise(ok => pending.set(0, { ok, bad: ok }));
  W.on('message', m => { const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.err ? p.bad(new Error(m.err)) : p.ok(m.ok); });
  W.on('error', e => log('index thread crashed:', e.stack || e.message));
  W.on('exit', c => { for (const [id, p] of pending) { pending.delete(id); p.bad(new Error('index thread is restarting')); } if (!stopping) { log('index thread exited', c, '— restarting'); startWorker(); call('buildIndex'); } });
}
let stopping = false;
function call(fn, arg) { if (!W) startWorker(); const id = ++seq; return new Promise((ok, bad) => { pending.set(id, { ok, bad }); W.postMessage({ id, fn, arg }); }); }
function stop() { stopping = true; if (W) W.terminate(); }

function claudeExe() { return require('./ask.js').findClaude(); }
const SYSTEM = 'You are the “second brain” of the person who owns these notes. Answer ONLY from the note fragments in the message. Reply in the language of the question, briefly (up to 8 lines), answer first. After every statement put the fragment number in square brackets, for example [2]. If the fragments do not contain the answer, say so and do not make anything up. You have no tools, so do not offer any actions.';
async function answer({ q, items }) {
  q = String(q || '').slice(0, 2000);
  const ctx = await call('contextOf', items);
  if (!ctx.length) throw new Error('no fragment selected');
  const prompt = `Question: ${q}\n\nFragments:\n` + ctx.map(c => `[${c.k}] ${c.t}${c.h ? ' — ' + c.h : ''} (${c.p})\n${c.text}`).join('\n\n');
  const exe = claudeExe(); if (!exe) throw new Error('Claude CLI not found — install Claude Code or set CLAUDE_EXE. Meanwhile, press “Copy context” and paste it into claude.ai');
  const args = ['-p', '--model', 'sonnet', '--output-format', 'text', '--tools', '', '--strict-mcp-config', '--system-prompt', SYSTEM,
    '--disallowedTools', 'Bash,Edit,Write,Read,Glob,Grep,WebFetch,WebSearch,NotebookEdit,Task,Agent'];
  return new Promise((ok, bad) => {
    const js = /\.m?js$/i.test(exe);
    const p = spawn(js ? process.execPath : exe, js ? [exe, ...args] : args, { cwd: os.tmpdir(), windowsHide: true, env: js ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' } : process.env });
    let out = '', err = ''; const to = setTimeout(() => { p.kill(); bad(new Error('Claude did not answer in 90 s — try again or press “Copy context”')); }, 90000);
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    p.on('error', e => { clearTimeout(to); bad(new Error('none CLI Claude: ' + e.message)); });
    p.on('close', c => {
      clearTimeout(to);
      const rec = { ts: new Date().toISOString(), q, used: ctx.map(x => x.id), ok: false };
      if (/not logged in|please run \/login/i.test(out + err)) { appendJsonl('asks.jsonl', rec); return bad(new Error('CLI Claude not signed in — run “claude auth login” once. Meanwhile, press “Copy context” and paste it into claude.ai')); }
      if (!out.trim()) { appendJsonl('asks.jsonl', rec); return bad(new Error('claude: ' + (err.trim().slice(0, 200) || 'code ' + c))); }
      rec.ok = true; rec.a = out.trim().slice(0, 4000); appendJsonl('asks.jsonl', rec);
      ok({ answer: out.trim(), ctx: ctx.map(({ k, id, p, t, h }) => ({ k, id, p, t, h })) });
    });
    p.stdin.end(prompt);
  });
}

function git(args) {
  return new Promise((ok, bad) => execFile('git', ['-c', 'core.quotepath=false', ...args], { cwd: VAULT, encoding: 'utf8', maxBuffer: 64e6, windowsHide: true, timeout: 30000, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } },
    (e, out, err) => e && !out && args[0] === 'log' && /not a git repository|does not have any commits|bad revision/i.test(err) ? ok('') : e && !out ? bad(new Error((err || e.message).trim().slice(0, 300))) : ok(out)));
}
const newSide = p => p.replace(/\{([^{}]*) => ([^{}]*)\}/g, '$2').replace(/^.* => /, '').replace(/\/\//g, '/');
async function history(p) {
  const rel = safeRel(p);
  const out = await git(['log', '--follow', '-M', '--format=@%H|%ct|%s', '--numstat', '--end-of-options', 'HEAD', '--', rel]);
  const list = []; let cur = null;
  for (const l of out.split('\n')) {
    if (l.startsWith('@')) { const [c, t, ...s] = l.slice(1).split('|'); cur = { c, t: +t * 1000, s: s.join('|'), add: 0, del: 0, at: rel }; list.push(cur); continue; }
    const m = l.match(/^(\d+|-)\t(\d+|-)\t(.+)$/); if (m && cur) { cur.add += +m[1] || 0; cur.del += +m[2] || 0; cur.at = newSide(m[3]); }
  }
  return list;
}
async function version(p, c, at) {
  const rel = safeRel(p), cc = safeCommit(c), from = at ? safeRel(at) : rel;
  const text = await git(['show', '--end-of-options', `${cc}:${from}`]);
  let diff = ''; try { diff = await git(['diff', '--no-color', '-U2', '--end-of-options', cc, '--', rel]); } catch (e) {}
  return { text, diff: diff.slice(0, 60000) };
}
let archCache = null;
async function archive() {
  if (archCache && Date.now() - archCache.at < 60000) return archCache.v;
  const out = await git(['log', '--diff-filter=D', '-M', '--name-only', '--format=@%H|%ct', '--', '*.md']);
  const seen = new Set(), list = []; let cur = null;
  const live = new Set(await call('titles').catch(() => []));
  for (const l of out.split('\n')) {
    if (l.startsWith('@')) { const [c, t] = l.slice(1).split('|'); cur = { c, t: +t * 1000 }; continue; }
    const p = l.trim(); if (!p || !cur || seen.has(p) || skipped(p)) continue; seen.add(p);
    if (fs.existsSync(path.join(VAULT, p))) continue;
    const t = path.posix.basename(p).replace(/\.md$/i, '');
    list.push({ p, t, c: cur.c, at: cur.t, moved: live.has(t.toLowerCase()) ? 1 : 0, src: srcOf(p) });
  }
  archCache = { at: Date.now(), v: list }; return list;
}
async function changes(n = 80) {
  n = Math.max(1, Math.min(500, +n || 80));
  const out = await git(['log', '-n', String(n), '-M', '--name-status', '--format=@%H|%ct', '--', '*.md']);
  const ev = []; let cur = null;
  for (const l of out.split('\n')) {
    if (l.startsWith('@')) { const [c, t] = l.slice(1).split('|'); cur = { c, t: +t * 1000 }; continue; }
    const m = l.match(/^([AMDR])\d*\t([^\t]+)(?:\t([^\t]+))?$/); if (!m || !cur) continue;
    const p = m[3] || m[2]; if (skipped(p)) continue;
    ev.push({ t: cur.t, c: cur.c, st: m[1], p, from: m[3] ? m[2] : undefined });
  }
  return ev;
}
function snapshot(rel) {
  const full = path.join(VAULT, rel); if (!fs.existsSync(full)) return null;
  const dir = path.join(AGENT, 'snapshots'); fs.mkdirSync(dir, { recursive: true });
  const name = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23) + ' ' + path.basename(rel);
  fs.copyFileSync(full, path.join(dir, name)); return posix(path.relative(HERE, path.join(dir, name)));
}
function freeName(rel) {
  const base = rel.replace(/\.md$/i, ''); let k = 1, t;
  do { t = `${base} (from the archive${k > 1 ? ' ' + k : ''}).md`; k++; } while (fs.existsSync(path.join(VAULT, t)));
  return t;
}
async function restore({ p, c }) {
  L.assertWritable();
  const rel = safeRel(p), cc = safeCommit(String(c || '').replace(/\^$/, '')), text = await git(['show', '--end-of-options', `${cc}^:${rel}`]);
  const target = fs.existsSync(path.join(VAULT, rel)) ? freeName(rel) : rel;
  const full = L.guardWrite(path.join(VAULT, target));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text, { flag: 'wx' }); archCache = null;
  appendJsonl('record.jsonl', { ts: new Date().toISOString(), act: 'restore', p: rel, from: cc, to: target });
  return { p: target };
}
function noteAuthor(rel) { try { return authorOf(frontmatter(fs.readFileSync(path.join(VAULT, rel), 'utf8'))[0]); } catch (e) { return null; } }
async function revert({ p, c, at, confirm }) {
  const rel = safeRel(p), cc = safeCommit(c), from = at ? safeRel(at) : rel;
  const au = noteAuthor(rel);
  if (au && au !== 'agent' && confirm !== 'me') return { ask: 1, author: au };
  const text = await git(['show', '--end-of-options', `${cc}:${from}`]), snap = snapshot(rel);
  writeAtomic(path.join(VAULT, rel), text);
  appendJsonl('record.jsonl', { ts: new Date().toISOString(), act: 'revert', p: rel, to: cc, author: au, snapshot: snap });
  return { p: rel, snapshot: snap };
}

function rebuild() {
  return new Promise(ok => {
    const t0 = Date.now(), p = spawn(process.execPath, [path.join(HERE, 'build.js')], { cwd: HERE, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true });
    let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    p.on('close', c => { log(`build.js code ${c}, ${Date.now() - t0} ms:`, (out.split('\n')[0] || '').trim(), err.trim().slice(0, 500)); ok({ ok: c === 0, err: c === 0 ? '' : (err.trim().split('\n').pop() || 'code ' + c).slice(0, 200) }); });
    p.on('error', e => { log('build.js did not start:', e.message); ok({ ok: false, err: e.message }); });
  });
}
const gitBusy = () => ['rebase-merge', 'rebase-apply', 'index.lock', 'MERGE_HEAD'].some(f => fs.existsSync(path.join(VAULT, '.git', f)));
function watch(emit, { debounce = 10000, maxWait = 90000 } = {}) {
  let timer = null, first = 0, busy = false, again = false; const changed = new Set();
  const run = async () => {
    timer = null;
    if (gitBusy()) { timer = setTimeout(run, 2000); return; }
    if (busy) { again = true; return; } busy = true; first = 0;
    const list = [...changed]; changed.clear();
    try {
      const b = await rebuild(); const r = await call('buildIndex'); const g = await call('garden'); archCache = null;
      emit({ type: 'rebuilt', ok: b.ok, err: b.err, changed: list.slice(0, 20), n: list.length, notes: r.notes, garden: g.proposals.length });
    } catch (e) { log('auto-rebuild:', e.stack || e.message); emit({ type: 'rebuilt', ok: false, err: e.message, n: list.length }); }
    finally { busy = false; if (again) { again = false; run(); } }
  };
  const kick = () => { const now = Date.now(); if (!first) first = now; clearTimeout(timer); timer = setTimeout(run, Math.max(0, Math.min(debounce, first + maxWait - now))); };
  try {
    const w = fs.watch(VAULT, { recursive: true }, (ev, f) => {
      if (!f) return; f = posix(String(f)); if (!/\.md$/i.test(f) || skipped(f)) return;
      changed.add(f); kick();
    });
    w.on('error', e => log('watcher:', e.message));
    return { ok: true, close: () => w.close(), kick: f => { changed.add(f); kick(); } };
  } catch (e) { log('watcher unavailable:', e.message); return { ok: false }; }
}

module.exports = {
  VAULT, call, ready: () => ready, stop, startWorker,
  retrieve: b => call('retrieve', b), meta: () => call('meta'), garden: () => call('garden'), getGarden: () => call('getGarden'), decide: b => call('decide', b),
  buildIndex: () => call('buildIndex'), maxMtime: () => call('maxMtime'),
  contextFor: items => call('contextOf', items), answer, history, version, archive, changes, restore, revert, rebuild, watch, claudeExe, redact: L.redact,
};
