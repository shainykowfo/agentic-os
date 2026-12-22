//                 ~/.claude/settings.json enabledPlugins / skillOverrides;
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const L = require('../lib.js');
const { registry } = require('./registry.js');
const CAP = require('./capabilities.js');

const HOME = os.homedir();
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
const CLAUDE_JSON = path.join(HOME, '.claude.json');
const CLAUDE_SETTINGS = path.join(CLAUDE_DIR, 'settings.json');
const OC_JSON = path.join(HOME, '.config', 'opencode', 'opencode.json');
const CWD = L.VAULT;
const CWD_KEY = CWD.replace(/\\/g, '/');
const ICONS = path.join(__dirname, '..', 'icons');

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch (e) { return null; } };
const size = f => { try { return fs.statSync(f).size; } catch (e) { return -1; } };

function backup(file) {
  try {
    const dir = path.join(L.AGENT, 'config-backup'); fs.mkdirSync(dir, { recursive: true });
    const dst = path.join(dir, path.basename(file) + '.' + new Date().toISOString().slice(0, 10));
    if (!fs.existsSync(dst)) fs.copyFileSync(file, dst);
  } catch (e) {}
}
function patchJson(file, fn) {
  const raw = fs.readFileSync(file, 'utf8');
  const j = JSON.parse(raw.replace(/^﻿/, ''));
  backup(file);
  fn(j);
  const tmp = file + '.' + process.pid + '.' + Date.now() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(j, null, 2));
  fs.renameSync(tmp, file);
}

const MCP_ICON = { notion: ['mcp-notion.svg', '#e8e8e8'], todoist: ['mcp-todoist.svg', '#E44332'], gmail: ['mcp-gmail.svg', '#EA4335'], pubmed: ['mcp-pubmed.svg', '#5b8fd6'], 'claude docs': ['mcp-claude.svg'] };
const AG_ICON = { codex: 'opencode.png', claude: 'claude.png', opencode: 'opencode.png', freecode: 'freecode.png', antigravity: 'antigravity.png', freebuff: 'freebuff.png', deepai: 'deepai.png' };
function iconUri(spec) {
  if (!spec) return null;
  const [file, fill] = Array.isArray(spec) ? spec : [spec];
  const full = path.join(ICONS, file);
  try {
    if (file.endsWith('.png')) return 'data:image/png;base64,' + fs.readFileSync(full).toString('base64');
    let s = fs.readFileSync(full, 'utf8').replace(/<title>[^<]*<\/title>/, '');
    if (fill) s = s.replace(/fill="currentColor"/g, '').replace('<svg ', `<svg fill="${fill}" `);
    return 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
  } catch (e) { return null; }
}
let _icons = null;
function icons() {
  if (_icons) return _icons;
  const ag = {}, mcp = {};
  for (const k in AG_ICON) ag[k] = iconUri(AG_ICON[k]);
  for (const k in MCP_ICON) mcp[k] = iconUri(MCP_ICON[k]);
  return (_icons = { agents: ag, mcp });
}
const mcpIcon = name => { const k = String(name).toLowerCase().replace(/^claude\.ai /, ''); return icons().mcp[k] || null; };

let _mcpList = { at: 0, items: null, busy: false };
function refreshClaudeMcp(exe) {
  if (_mcpList.busy || !exe) return;
  _mcpList.busy = true;
  let out = '';
  const p = cp.spawn(exe, ['mcp', 'list'], { cwd: CWD, windowsHide: true });
  const kill = setTimeout(() => { try { p.kill(); } catch (e) {} }, 60000);
  p.stdout.on('data', d => out += d); p.stderr.on('data', () => {});
  p.on('error', () => { clearTimeout(kill); _mcpList.busy = false; });
  p.on('close', () => {
    clearTimeout(kill); _mcpList.busy = false;
    const items = [];
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/^(.+?): (.+) - (.+)$/); if (!m) continue;
      const st = m[3].trim();
      items.push({ name: m[1].trim(), target: m[2].trim(), health: /connected/i.test(st) && !/fail|not/i.test(st) ? 'ok' : /auth/i.test(st) ? 'auth' : 'fail', healthText: st.replace(/^[^\w]+/, '') });
    }
    if (items.length) _mcpList = { at: Date.now(), items, busy: false };
  });
}
function claudeMcp(exe) {
  if (!_mcpList.items || Date.now() - _mcpList.at > 600000) refreshClaudeMcp(exe);
  const cj = readJson(CLAUDE_JSON) || {};
  const proj = (cj.projects || {})[CWD_KEY] || {};
  const off = new Set(proj.disabledMcpServers || []);
  let items = _mcpList.items;
  if (!items) items = Object.keys(cj.mcpServers || {}).map(n => ({ name: n, target: '', health: 'unknown', healthText: 'checking…' }));
  const names = new Set(items.map(x => x.name));
  for (const n of off) if (!names.has(n)) items = items.concat({ name: n, target: '', health: 'off', healthText: 'disabled' });
  return {
    pending: !_mcpList.items,
    items: items.map(x => ({ ...x, enabled: !off.has(x.name), src: /^claude\.ai /.test(x.name) ? 'claude.ai' : 'local', label: x.name.replace(/^claude\.ai /, ''), icon: mcpIcon(x.name), editable: true }))
  };
}

function frontmatter(file) {
  try {
    const t = fs.readFileSync(file, 'utf8').slice(0, 4000);
    const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---/); if (!m) return {};
    const o = {};
    for (const line of m[1].split(/\r?\n/)) { const k = line.match(/^(name|description):\s*(.*)$/); if (k) o[k[1]] = k[2].replace(/^["']|["']$/g, ''); }
    return o;
  } catch (e) { return {}; }
}
function skillsIn(dir, prefix) {
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name); } catch (e) {}
  return names.map(n => {
    const f = path.join(dir, n, 'SKILL.md'); if (!fs.existsSync(f)) return null;
    const fm = frontmatter(f);
    return { name: (prefix ? prefix + ':' : '') + (fm.name || n), desc: String(fm.description || '').slice(0, 220) };
  }).filter(Boolean);
}

function claudeDetail(a) {
  const st = readJson(CLAUDE_SETTINGS) || {}, cj = readJson(CLAUDE_JSON) || {};
  const overrides = st.skillOverrides || {};
  const inst = readJson(path.join(CLAUDE_DIR, 'plugins', 'installed_plugins.json')) || {};
  const installed = Object.keys(inst.plugins || {});
  const enabledP = st.enabledPlugins || {};
  const plugins = [...new Set([...installed, ...Object.keys(enabledP)])].map(n => ({ name: n, enabled: !!enabledP[n], editable: true }));
  let skills = skillsIn(path.join(CLAUDE_DIR, 'skills'));
  for (const p of installed) {
    const rec = [].concat((inst.plugins || {})[p] || [])[0];
    if (rec && rec.installPath) skills = skills.concat(skillsIn(path.join(rec.installPath, 'skills'), p.split('@')[0]));
  }
  const known = new Set(skills.map(s => s.name));
  for (const n of Object.keys(overrides)) if (!known.has(n)) skills.push({ name: n, desc: 'built in / from the cloud', builtin: true });
  skills = skills.map(s => ({ ...s, enabled: overrides[s.name] !== 'off', editable: true })).sort((x, y) => (y.enabled - x.enabled) || x.name.localeCompare(y.name));
  const mem = [path.join(CLAUDE_DIR, 'CLAUDE.md'), path.join(CWD, 'CLAUDE.md'), path.join(CLAUDE_DIR, 'projects', CWD_KEY.replace(/[:/.]/g, '-'), 'memory', 'MEMORY.md')];
  const hooks = Object.values(st.hooks || {}).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);
  return {
    cwd: CWD, model: st.model || null, mode: (st.permissions && st.permissions.defaultMode) || 'default', style: st.outputStyle || null,
    mcp: claudeMcp(a.path),
    skills, plugins,
    files: mem.map((f, i) => ({ kind: i === 2 ? 'Memory' : 'Instructions', path: f, bytes: size(f) })).filter(x => x.bytes >= 0),
    facts: [
      ['Remote Control', cj.remoteControlMachineId ? 'this machine is registered' : 'not configured'],
      ['Hooks', hooks ? String(hooks) : 'none'],
      ['Auto-compact', st.autoCompactEnabled === false ? 'off' : 'on'],
    ],
    chat: true,
  };
}

function openCodeDetail(a, id) {
  const j = id === 'opencode' ? readJson(OC_JSON) || {} : {};
  const mcp = [];
  const walk = (o, pre) => { for (const k in o || {}) { const v = o[k]; if (!v || typeof v !== 'object') continue; if (v.type || v.command || v.url) mcp.push({ name: pre + k, label: k, target: v.url || [].concat(v.command || []).join(' ').slice(0, 80), health: 'unknown', healthText: v.type || '', enabled: v.enabled !== false, src: 'opencode.json', editable: id === 'opencode', icon: mcpIcon(k) }); else walk(v, pre + k + '.'); } };
  walk(j.mcp, '');
  const files = [path.join(HOME, '.config', 'opencode', 'AGENTS.md')].map(f => ({ kind: 'Instructions', path: f, bytes: size(f) })).filter(x => x.bytes >= 0);
  const skills = skillsIn(path.join(HOME, '.agents', 'skills')).concat(skillsIn(path.join(HOME, '.config', 'opencode', 'skills'))).map(s => ({ ...s, enabled: true, editable: false }));
  return { cwd: CWD, model: j.model || null, mode: null, mcp: { items: id === 'opencode' ? mcp : [] }, skills: id === 'opencode' ? skills : [], plugins: [], files: id === 'opencode' ? files : [], facts: id === 'freecode' ? [['Engine', 'OpenCode inside FreeCode'], ['Chat', 'only in the app']] : [], chat: id === 'opencode' };
}

function otherDetail(a, id) {
  const files = [], facts = [];
  let mcpItems = [];
  if (id === 'antigravity') {
    const g = path.join(HOME, '.gemini', 'GEMINI.md'); if (size(g) >= 0) files.push({ kind: 'Instructions', path: g, bytes: size(g) });
    const m = readJson(path.join(HOME, '.gemini', 'config', 'mcp_config.json')) || {};
    mcpItems = Object.keys(m.mcpServers || {}).map(n => ({ name: n, label: n, target: '', health: 'unknown', healthText: '', enabled: !(m.mcpServers[n] || {}).disabled, src: 'mcp_config.json', editable: false, icon: mcpIcon(n) }));
    facts.push(['Chat', 'only in the app']);
  }
  if (id === 'freebuff') facts.push(['Chat', 'only in the app or a terminal']);
  if (id === 'deepai') facts.push(['Chat', 'only in the app or a terminal (deepai)']);
  return { cwd: CWD, model: null, mode: null, mcp: { items: mcpItems }, skills: [], plugins: [], files, facts, chat: false };
}

function detail(id) {
  const a = registry().find(x => x.id === id);
  if (!a) throw new Error('no such agent');
  const d = id === 'claude' ? claudeDetail(a) : (id === 'opencode' || id === 'freecode') ? openCodeDetail(a, id) : otherDetail(a, id);
  return { id, name: a.name, version: a.version, path: a.path, icon: icons().agents[id] || null, gui: (a.interfaces || []).some(i => i.type === 'GUI' && i.present), options: CAP.optionsFor(id), ...d };
}

function toggle(b) {
  const id = String(b && b.id || ''), kind = String(b && b.kind || ''), name = String(b && b.name || ''), on = !!(b && b.on);
  if (!name || name.length > 200) throw new Error('no name');
  const d = detail(id);
  const list = kind === 'mcp' ? d.mcp.items : kind === 'skill' ? d.skills : kind === 'plugin' ? d.plugins : null;
  const it = list && list.find(x => x.name === name);
  if (!it) throw new Error('no such item');
  if (!it.editable) throw new Error('this item can only be changed in the agent itself');
  if (id === 'claude' && kind === 'mcp') patchJson(CLAUDE_JSON, j => {
    j.projects = j.projects || {}; const p = j.projects[CWD_KEY] = j.projects[CWD_KEY] || {};
    const s = new Set(p.disabledMcpServers || []); on ? s.delete(name) : s.add(name); p.disabledMcpServers = [...s];
  });
  else if (id === 'claude' && kind === 'skill') patchJson(CLAUDE_SETTINGS, j => { j.skillOverrides = j.skillOverrides || {}; if (on) delete j.skillOverrides[name]; else j.skillOverrides[name] = 'off'; });
  else if (id === 'claude' && kind === 'plugin') patchJson(CLAUDE_SETTINGS, j => { j.enabledPlugins = j.enabledPlugins || {}; j.enabledPlugins[name] = on; });
  else if (id === 'opencode' && kind === 'mcp') patchJson(OC_JSON, j => {
    let o = j.mcp; const parts = name.split('.'); for (const k of parts.slice(0, -1)) o = o[k];
    const v = o[parts[parts.length - 1]]; if (on) delete v.enabled; else v.enabled = false;
  });
  else throw new Error('not supported');
  return { ok: 1, id, kind, name, on, note: 'Applies to new agent sessions' };
}

function toClipboard(text) {
  if (process.platform === 'darwin') { cp.spawnSync('pbcopy', [], { input: String(text || '').slice(0, 12000), env: { ...process.env, LANG: 'en_US.UTF-8' }, timeout: 5000 }); return; }
  const b64 = Buffer.from(String(text || '').slice(0, 12000), 'utf8').toString('base64');
  cp.spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `Set-Clipboard -Value ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')))`], { windowsHide: true, timeout: 15000 });
}

function openApp(b) {
  const a = registry().find(x => x.id === String(b && b.id || ''));
  if (!a) throw new Error('no such agent');
  if (b && typeof b.prompt === 'string' && b.prompt.trim()) toClipboard(b.prompt);
  const gui = (a.interfaces || []).find(i => i.type === 'GUI' && i.present);
  if (gui) { cp.spawn(gui.path, [], { detached: true, stdio: 'ignore' }).unref(); return { ok: 1 }; }
  if (process.platform === 'darwin') {
    const q = s => "'" + String(s).replace(/'/g, "'\\''") + "'", line = `cd ${q(CWD)} && ${q(a.path)}`;
    cp.spawn('osascript', ['-e', `tell application "Terminal" to do script ${JSON.stringify(line)}`, '-e', 'tell application "Terminal" to activate'], { detached: true, stdio: 'ignore' }).unref();
    return { ok: 1 };
  }
  cp.spawn('cmd.exe', ['/c', 'start', '', 'cmd.exe', '/k', `cd /d "${CWD}" && "${a.path}"`], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  return { ok: 1 };
}

const CLAUDE_MODELS = new Set(['sonnet', 'opus', 'haiku']);
const OC_MODEL = /^[\w.@~-]+\/[\w.@~:/-]{1,140}(?:#[A-Za-z0-9._-]{1,40})?$/;
function chatArgs(id, { session, model, effort, style } = {}) {
  const s = String(session || ''), m = String(model || ''), e = String(effort || ''), st = String(style || '');
  if (id === 'claude') {
    const a = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages'];
    if (/^[\w-]{8,80}$/.test(s)) a.push('--resume', s);
    if (CLAUDE_MODELS.has(m)) a.push('--model', m);
    if (CAP.CLAUDE_EFFORTS.includes(e)) a.push('--effort', e);
    if (st && st !== 'default' && CAP.styleIds().includes(st)) a.push('--settings', JSON.stringify({ outputStyle: st }));
    return a;
  }
  if (id === 'opencode') {
    const a = ['run', '--format', 'json'];
    if (/^ses_\w{6,80}$/.test(s)) a.push('--session', s);
    if (OC_MODEL.test(m)) a.push('--model', m);
    return a;
  }
  return [];
}
function chat({ id, text, session, model, effort, style }, onEv) {
  const a = registry().find(x => x.id === id);
  if (!a) { onEv({ type: 'error', error: 'no such agent' }); return { stop() {} }; }
  const msg = String(text || '').slice(0, 8000);
  let exe, args, parse;
  if (id === 'claude') {
    exe = a.path;
    args = chatArgs('claude', { session, model, effort, style });
    let streamed = false;
    parse = j => {
      if (j.type === 'system' && j.session_id) return { type: 'session', session: j.session_id };
      if (j.type === 'stream_event' && j.event && j.event.type === 'content_block_delta' && j.event.delta && j.event.delta.type === 'text_delta') { streamed = true; return { type: 'delta', text: j.event.delta.text }; }
      if (j.type === 'stream_event' && j.event && j.event.type === 'content_block_start' && j.event.content_block && j.event.content_block.type === 'tool_use') return { type: 'tool', name: j.event.content_block.name };
      if (j.type === 'result') return { type: 'result', text: streamed ? '' : String(j.result || ''), error: j.is_error ? String(j.result || 'error') : null, session: j.session_id };
      return null;
    };
  } else if (id === 'opencode') {
    const cli = (a.interfaces || []).find(i => i.type === 'CLI' && i.present);
    if (!cli) { onEv({ type: 'error', error: 'none CLI OpenCode' }); return { stop() {} }; }
    exe = cli.path; args = chatArgs('opencode', { session, model, effort, style });
    args.push(msg);
    parse = j => {
      const out = [];
      if (j.sessionID) out.push({ type: 'session', session: j.sessionID });
      if (j.type === 'text' && j.part && j.part.text) out.push({ type: 'delta', text: j.part.text });
      if (j.type === 'tool_use' && j.part) out.push({ type: 'tool', name: j.part.tool || 'tool' });
      if (j.type === 'error') out.push({ type: 'result', error: (j.error && j.error.message) || 'error' });
      return out;
    };
  } else { onEv({ type: 'error', error: 'chat with this agent works only in its own app' }); return { stop() {} }; }

  const p = cp.spawn(exe, args, { cwd: CWD, windowsHide: true });
  let buf = '', err = '', resErr = '', done = false, sess = session || null;
  const end = ev => { if (done) return; done = true; clearTimeout(to); onEv(ev); };
  const to = setTimeout(() => { try { p.kill(); } catch (e) {} end({ type: 'error', error: 'the agent did not answer within 5 minutes' }); }, 300000);
  const handle = s => {
    let j; try { j = JSON.parse(s); } catch (e) { return; }
    for (const ev of [].concat(parse(j) || [])) {
      if (ev.type === 'session') { if (ev.session && ev.session !== sess) { sess = ev.session; onEv(ev); } }
      else if (ev.type === 'result') { if (ev.text) onEv({ type: 'delta', text: ev.text }); if (ev.error) resErr = ev.error; if (ev.session) sess = ev.session; }
      else onEv(ev);
    }
  };
  p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 1); } });
  p.stderr.on('data', d => { if (err.length < 2000) err += d; });
  p.on('error', e => end({ type: 'error', error: 'did not start: ' + e.message }));
  p.on('close', c => { if (buf.trim()) handle(buf); const e = resErr || (c ? (err.trim() || 'code ' + c) : ''); end(e ? { type: 'error', error: String(e).trim().slice(0, 400), session: sess } : { type: 'done', session: sess }); });
  if (id === 'claude') { p.stdin.on('error', () => {}); p.stdin.end(msg); } else p.stdin.end();
  return { stop() { try { p.kill(); } catch (e) {} } };
}

module.exports = { toClipboard, detail, toggle, chat, chatArgs, openApp, icons };
