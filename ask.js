'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const L = require('./lib.js');
const { VAULT, CACHE, AGENT, writeAtomic, appendJsonl } = L;

const SYSTEM = 'You are the “second brain” of the person who owns these notes. Answer ONLY from the note fragments in the message. Reply in the language of the question, briefly (up to 8 lines), answer first. After every statement put the fragment number in square brackets, for example [2]. If the fragments do not contain the answer, say so and do not make anything up. You have no tools, so do not offer any actions.';
const DENY = 'Bash,Edit,Write,Read,Glob,Grep,WebFetch,WebSearch,NotebookEdit,Task,Agent';
const CACHE_FILE = path.join(CACHE, 'claude-path.json');

const isFile = p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } };
const FAKE = /[\\/]test[\\/]fake-/i;
function candidates() {
  const H = os.homedir(), win = process.platform === 'win32', exe = win ? 'claude.exe' : 'claude', c = [];
  for (const k of ['CLAUDE_BIN', 'CLAUDE_EXE']) if (process.env[k]) c.push(process.env[k]);
  try { const j = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); if (j.path && !FAKE.test(j.path)) c.push(j.path); } catch (e) {}
  for (const base of [path.join(process.env.APPDATA || path.join(H, 'AppData', 'Roaming'), 'Claude', 'claude-code'), path.join(H, 'Library', 'Application Support', 'Claude', 'claude-code')]) {
    try {
      for (const v of fs.readdirSync(base).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))) {
        const d = path.join(base, v); c.push(path.join(d, exe));
        try { for (const h of fs.readdirSync(d)) c.push(path.join(d, h, exe), path.join(d, h, 'claude.app', 'Contents', 'MacOS', 'claude')); } catch (e) {}
      }
    } catch (e) {}
  }
  c.push(path.join(H, '.local', 'bin', exe), path.join(H, '.claude', 'local', exe), path.join(H, '.claude', 'local', 'node_modules', '.bin', 'claude'),
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'),
    '/opt/homebrew/bin/claude', '/usr/local/bin/claude', path.join(H, '.npm-global', 'bin', 'claude'));
  for (const d of String(process.env.PATH || '').split(path.delimiter)) if (d) c.push(path.join(d, exe));
  return c;
}
function findClaude(fresh) {
  for (const k of ['CLAUDE_BIN', 'CLAUDE_EXE']) if (process.env[k]) return isFile(process.env[k]) ? process.env[k] : null;
  if (!fresh) { try { const j = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); if (j.path && isFile(j.path) && !FAKE.test(j.path)) return j.path; } catch (e) {} }
  for (const p of candidates()) if (p && isFile(p)) { try { writeAtomic(CACHE_FILE, JSON.stringify({ path: p, at: Date.now() })); } catch (e) {} return p; }
  return null;
}
const isJs = exe => /\.m?js$/i.test(exe);
const spawnClaude = (exe, args, opt = {}) => isJs(exe)
  ? cp.spawn(process.execPath, [exe, ...args], { windowsHide: true, ...opt, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } })
  : cp.spawn(exe, args, { windowsHide: true, ...opt });

function status() {
  return new Promise(ok => {
    const exe = findClaude(true);
    if (!exe) return ok({ found: false, hint: process.platform === 'win32' ? 'winget install Anthropic.ClaudeCode  or  npm i -g @anthropic-ai/claude-code' : 'brew install --cask claude-code  or  npm i -g @anthropic-ai/claude-code' });
    let out = '', done = false; const fin = r => { if (!done) { done = true; ok({ found: true, path: exe, ...r }); } };
    const p = spawnClaude(exe, ['--version'], { cwd: os.tmpdir() });
    const to = setTimeout(() => { p.kill(); fin({ version: null, error: 'does not respond' }); }, 15000);
    p.stdin.on('error', () => {}); p.stdin.end(); p.stdout.on('data', d => out += d); p.on('error', e => { clearTimeout(to); fin({ error: e.message }); });
    p.on('close', () => { clearTimeout(to); fin({ version: out.trim().split(/\s+/)[0] || null }); });
  });
}

function stream({ q, ctx, history }, onEv) {
  const exe = findClaude();
  const t0 = Date.now(), rec = { ts: new Date().toISOString(), q, used: ctx.map(x => x.id), ok: false };
  if (!exe) { onEv({ type: 'error', code: 'nocli', error: 'Claude CLI not found — open “Claude” in the answer settings and press “Install”, or press “Copy context” and paste it into claude.ai' }); return { stop() {} }; }
  const hist = (history || []).slice(-6).map(h => `${h.role === 'user' ? 'Question' : 'Answer'}: ${String(h.text || '').slice(0, 1200)}`).join('\n');
  const prompt = (hist ? `Earlier dialogue:\n${hist}\n\n` : '') + `Question: ${q}\n\nFragments:\n` + ctx.map(c => `[${c.k}] ${c.t}${c.h ? ' — ' + c.h : ''} (${c.p})\n${c.text}`).join('\n\n');
  const args = ['-p', '--model', 'sonnet', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--tools', '', '--strict-mcp-config', '--system-prompt', SYSTEM, '--disallowedTools', DENY];
  const p = spawnClaude(exe, args, { cwd: os.tmpdir() });
  let buf = '', text = '', err = '', stopped = false, finished = false, first = 0, final = null;
  const end = (ev) => { if (finished) return; finished = true; clearTimeout(to); rec.ms = Date.now() - t0; rec.first = first; appendJsonl('asks.jsonl', rec); onEv(ev); };
  const to = setTimeout(() => { p.kill(); end({ type: 'error', code: 'timeout', error: 'Claude did not answer in 90 s — try again or press “Copy context”' }); }, 90000);
  const line = s => {
    let j; try { j = JSON.parse(s); } catch (e) { return; }
    const d = j.type === 'stream_event' && j.event && j.event.type === 'content_block_delta' && j.event.delta && j.event.delta.type === 'text_delta' ? j.event.delta.text : null;
    if (d) { if (!first) first = Date.now() - t0; text += d; onEv({ type: 'delta', text: d }); }
    else if (j.type === 'assistant' && j.message && Array.isArray(j.message.content) && !text) { const t = j.message.content.filter(x => x.type === 'text').map(x => x.text).join(''); if (t) final = t; }
    else if (j.type === 'result') { if (typeof j.result === 'string') final = j.result; if (j.is_error) err = err || String(j.result || ''); }
  };
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } });
  p.stderr.on('data', d => err += d);
  p.on('error', e => end({ type: 'error', code: 'spawn', error: 'none CLI Claude: ' + e.message }));
  p.on('close', c => {
    if (buf.trim()) line(buf);
    if (stopped) return end({ type: 'done', text, stopped: true, ms: Date.now() - t0 });
    const all = text || final || '';
    if (/not logged in|please run \/login|invalid api key|authentication/i.test(all + err) && !text) return end({ type: 'error', code: 'login', error: 'CLI Claude not signed in — press “Sign in” in the answer settings' });
    if (!all.trim()) return end({ type: 'error', code: 'empty', error: 'claude: ' + (err.trim().slice(0, 200) || 'code ' + c) });
    if (!text) { first = Date.now() - t0; onEv({ type: 'delta', text: all }); }
    rec.ok = true; rec.a = all.trim().slice(0, 4000);
    end({ type: 'done', text: all.trim(), ms: Date.now() - t0, first });
  });
  p.stdin.on('error', () => {}); p.stdin.end(prompt);
  return { stop() { stopped = true; try { p.kill(); } catch (e) {} } };
}

function login() {
  const exe = findClaude(); if (!exe) return { ok: false, error: 'claude not found' };
  try {
    if (process.platform === 'win32') cp.spawn('cmd.exe', ['/c', 'start', '', 'cmd.exe', '/k', `"${exe}" auth login`], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    else if (process.platform === 'darwin') cp.spawn('osascript', ['-e', `tell application "Terminal" to do script "${exe.replace(/"/g, '')} auth login"`], { detached: true, stdio: 'ignore' }).unref();
    else cp.spawn('x-terminal-emulator', ['-e', exe, 'auth', 'login'], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
}

const PRESETS = {
  ...L.CFG.presets,
  all: { name: 'All', pre: null },
};

const TH = path.join(AGENT, 'threads.json');
const loadThreads = () => { const a = L.readJson(TH, []); return Array.isArray(a) ? a : []; };
function listThreads() { return loadThreads().map(t => ({ id: t.id, title: t.title, ts: t.ts, n: (t.turns || []).length })).sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 60); }
function getThread(id) { return loadThreads().find(t => t.id === id) || null; }
function saveThread(t) {
  if (!t || !/^[\w-]{4,40}$/.test(String(t.id))) throw new Error('bad thread id');
  const turns = (Array.isArray(t.turns) ? t.turns : []).slice(-40).map(x => ({ role: x.role === 'user' ? 'user' : 'ai', text: String(x.text || '').slice(0, 8000), ctx: Array.isArray(x.ctx) ? x.ctx.slice(0, 16).map(c => ({ k: c.k, id: String(c.id), p: String(c.p), t: String(c.t), h: c.h ? String(c.h) : '' })) : undefined }));
  const all = loadThreads().filter(x => x.id !== t.id);
  all.push({ id: t.id, title: String(t.title || turns.find(x => x.role === 'user')?.text || 'Thread').slice(0, 80), ts: new Date().toISOString(), preset: String(t.preset || 'all'), turns });
  writeAtomic(TH, JSON.stringify(all.slice(-60)));
  return { ok: 1 };
}
function deleteThread(id) { writeAtomic(TH, JSON.stringify(loadThreads().filter(t => t.id !== id))); return { ok: 1 }; }

const slug = s => String(s).replace(/[\\/:*?"<>|#^\[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Answer';
function saveAnswer({ q, text, ctx, confidence }) {
  L.assertWritable();
  q = String(q || '').trim(); text = String(text || '').trim();
  if (!q || !text) throw new Error('no question or answer');
  const date = L.isoDay(), dir = path.join(VAULT, ...L.CFG.answers.split('/'));
  fs.mkdirSync(dir, { recursive: true });
  let name = `${date} ${slug(q)}`, full = path.join(dir, name + '.md'), i = 2;
  while (fs.existsSync(full)) full = path.join(dir, `${name} ${i++}.md`);
  const src = (Array.isArray(ctx) ? ctx : []).slice(0, 16).map(c => `- [${c.k}] [[${String(c.p).replace(/\.md$/i, '')}]]${c.h ? ' — ' + String(c.h).replace(/\n/g, ' ') : ''}`).join('\n');
  const summary = text.replace(/\[\d+\]/g, '').replace(/\s+/g, ' ').slice(0, 160).replace(/"/g, "'");
  const conf = ['high', 'medium', 'low'].includes(confidence) ? confidence : 'medium';
  const md = `---\nauthor: agent\ncreated: ${date}\ntype: answer\nstatus: draft\nconfidence: ${conf}\nsummary: "${summary}"\n---\n# ${slug(q)}\n\n**Question:** ${q.replace(/\r?\n/g, ' ')}\n\n${text}\n\n## Sources\n${src || '—'}\n`;
  writeAtomic(full, md);
  L.appendJsonl('asks.jsonl', { ts: new Date().toISOString(), saved: path.relative(VAULT, full).split(path.sep).join('/') });
  return { ok: 1, path: path.relative(VAULT, full).split(path.sep).join('/') };
}

module.exports = { spawnClaude, findClaude, status, stream, login, PRESETS, listThreads, getThread, saveThread, deleteThread, saveAnswer, SYSTEM };
