'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOME = os.homedir();
const CLAUDE_DIR = path.resolve(process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude'));
const CLAUDE_JSON = path.resolve(path.join(HOME, '.claude.json'));
const SETTINGS = path.join(CLAUDE_DIR, 'settings.json');
const PLUGINS_DIR = path.join(CLAUDE_DIR, 'plugins');
const INSTALLED_PLUGINS = path.join(PLUGINS_DIR, 'installed_plugins.json');
const SKILLS_DIR = path.join(CLAUDE_DIR, 'skills');
const AGENTS_SKILLS = (() => {
  const dir = path.join(HOME, '.agents', 'skills');
  try { return fs.realpathSync(dir); } catch (e) { return dir; }
})();
const MAX_JSON = 8 * 1024 * 1024;
const MAX_DESC = 400;

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isFile = p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };

function allowed(file) {
  const target = path.resolve(file);
  const roots = [CLAUDE_DIR, CLAUDE_JSON];
  return roots.some(root => target === root || target.startsWith(root + path.sep));
}

function allowedReal(file, extras = []) {
  let real;
  try { real = fs.realpathSync(file); } catch (e) { return false; }
  const roots = [CLAUDE_DIR, CLAUDE_JSON, ...extras];
  return roots.some(root => real === root || real.startsWith(root + path.sep));
}

function readJson(file) {
  if (!allowed(file)) return { ok: false, error: 'path-blocked' };
  if (!isFile(file)) return { ok: false, error: 'ENOENT' };
  if (!allowedReal(file)) return { ok: false, error: 'path-blocked' };
  try {
    if (fs.statSync(file).size > MAX_JSON) return { ok: false, error: 'too-large' };
    return { ok: true, value: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) };
  } catch (e) {
    return { ok: false, error: e && e.code ? String(e.code) : 'invalid-json' };
  }
}

function readHead(file, bytes = 16384) {
  if (!allowed(file) || !allowedReal(file, [AGENTS_SKILLS])) return null;
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(bytes);
    const read = fs.readSync(fd, buf, 0, bytes, 0);
    return buf.slice(0, read).toString('utf8');
  } catch (e) {
    return null;
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch (e) {} }
  }
}

function cleanVersion(value) {
  if (typeof value !== 'string') return null;
  const m = value.match(/\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?/);
  return m ? m[0] : null;
}

const REDACTORS = [
  /sk-ant-[A-Za-z0-9_-]+/gi,
  /sk-[A-Za-z0-9_-]{16,}/gi,
  /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|nvapi-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16})\b/g,
  /(?:api[_-]?key|secret|password|passwd|auth[_-]?token|access[_-]?token)\s*[:=]\s*["']?[^\s"',}]+/gi,
  /\b[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|APIKEY|API_KEY)[A-Z0-9_]*\s*=\s*["']?[^\s"',}]+/gi,
  /\b(?:token|tokens|bearer)\b/gi,
];

function sanitize(value) {
  let text = String(value);
  for (const re of REDACTORS) text = text.replace(re, '[hidden]');
  return text;
}

function sanitizeDeep(value) {
  if (typeof value === 'string') return sanitize(value);
  if (Array.isArray(value)) return value.map(sanitizeDeep);
  if (isObject(value)) {
    const out = {};
    for (const [key, child] of Object.entries(value)) out[key] = sanitizeDeep(child);
    return out;
  }
  return value;
}

function block(items, source, at, error) {
  const result = { items, source, at };
  if (error) result.error = String(error);
  return result;
}

// ---------- MCP
function transportOf(cfg) {
  const type = typeof cfg.type === 'string' ? cfg.type.trim().toLowerCase() : '';
  if (type === 'stdio') return 'stdio';
  if (type === 'http' || type === 'streamable-http' || type === 'streamable_http') return 'http';
  if (type === 'sse') return 'sse';
  if (type === 'ws' || type === 'websocket') return 'ws';
  if (typeof cfg.url === 'string' && cfg.url) return 'http';
  if (typeof cfg.command === 'string' && cfg.command) return 'stdio';
  return 'unknown';
}

function execName(command) {
  if (typeof command !== 'string') return null;
  const line = command.replace(/\r?\n/g, ' ').trim();
  if (!line) return null;
  const match = line.match(/^"([^"]+)"/) || line.match(/^([^\s]+)/);
  const name = match ? match[1] : '';
  return name ? sanitize(name).slice(0, 240) : null;
}

function onPath(command) {
  if (!command || /[$%]/.test(command)) return null;
  if (/[\\/]/.test(command)) return isFile(command);
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', '.com'] : [''];
  const dirs = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const ext of exts) {
      if (isFile(path.join(dir, command + ext))) return true;
    }
  }
  return false;
}

function hostOf(url) {
  if (typeof url !== 'string' || !url) return null;
  try {
    const parsed = new URL(url);
    return parsed.host || null;
  } catch (e) {
    return null;
  }
}

function addServers(target, servers, sourceFile) {
  if (!isObject(servers)) return;
  for (const [name, raw] of Object.entries(servers)) {
    if (target.has(name)) continue;
    const cfg = isObject(raw) ? raw : {};
    const transport = transportOf(cfg);
    const command = transport === 'stdio' ? execName(cfg.command) : null;
    const endpointHost = transport === 'stdio' ? null : hostOf(cfg.url);
    let status = 'unknown';
    if (transport === 'stdio') {
      const found = command ? onPath(command) : null;
      status = found === true ? 'ready' : found === false ? 'missing' : 'unknown';
    } else if (endpointHost) {
      status = 'ready';
    }
    target.set(name, {
      name: sanitize(name).slice(0, 200),
      transport,
      command,
      endpointHost,
      status,
      source: `${sourceFile}#mcpServers.${name}`,
    });
  }
}

function mcpBlock(at) {
  const main = readJson(CLAUDE_JSON);
  const settings = readJson(SETTINGS);
  const errors = [];
  if (!main.ok) errors.push(`.claude.json:${main.error}`);
  if (!settings.ok) errors.push(`settings.json:${settings.error}`);
  const servers = new Map();
  if (main.ok) addServers(servers, main.value && main.value.mcpServers, CLAUDE_JSON);
  if (settings.ok) addServers(servers, settings.value && settings.value.mcpServers, SETTINGS);
  const items = [...servers.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  if (!main.ok && !settings.ok) return block([], 'unavailable', at, errors.join('; '));
  return block(items, 'live', at, errors.length ? errors.join('; ') : null);
}

// ---------- hooks
function scriptName(command) {
  const line = String(command == null ? '' : command).replace(/\r?\n/g, ' ').trim();
  if (!line) return null;
  const raw = line.match(/"[^"]*"|'[^']*'|\S+/g) || [];
  const tokens = raw.map(t => t.replace(/^["']|["']$/g, '')).filter(Boolean);
  const files = tokens.filter(t => /[\\/]/.test(t) || /\.(?:js|mjs|cjs|ts|py|sh|ps1|cmd|bat|exe)$/i.test(t));
  const pick = files.length ? files[files.length - 1] : tokens.find(t => !/^[|[\]{}();&<>]+$/.test(t)) || '';
  const base = pick.split(/[\\/]/).filter(Boolean).pop() || '';
  return base ? sanitize(base).slice(0, 200) : null;
}

function hooksBlock(at) {
  const settings = readJson(SETTINGS);
  if (!settings.ok) return block([], 'unavailable', at, `settings.json:${settings.error}`);
  const hooks = settings.value && settings.value.hooks;
  if (!isObject(hooks)) return block([], 'live', at);
  const items = [];
  for (const [event, bindings] of Object.entries(hooks)) {
    if (!Array.isArray(bindings)) continue;
    bindings.forEach((binding, bi) => {
      if (!isObject(binding)) return;
      const matcher = typeof binding.matcher === 'string' ? sanitize(binding.matcher).slice(0, 300) : null;
      const list = Array.isArray(binding.hooks) ? binding.hooks : (binding.command ? [binding] : []);
      list.forEach((hook, hi) => {
        if (!isObject(hook)) return;
        items.push({
          event: sanitize(event).slice(0, 80),
          matcher,
          type: typeof hook.type === 'string' ? sanitize(hook.type).slice(0, 40) : 'unknown',
          command: scriptName(hook.command),
          source: `${SETTINGS}#hooks.${event}[${bi}].hooks[${hi}]`,
        });
      });
    });
  }
  return block(items, 'live', at);
}

// ---------- plugins
function pluginCacheItems() {
  const items = [];
  let marketplaces = [];
  try {
    marketplaces = fs.readdirSync(path.join(PLUGINS_DIR, 'cache'), { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name);
  } catch (e) {
    return items;
  }
  for (const marketplace of marketplaces) {
    const marketDir = path.join(PLUGINS_DIR, 'cache', marketplace);
    let plugins = [];
    try {
      plugins = fs.readdirSync(marketDir, { withFileTypes: true })
        .filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name);
    } catch (e) {
      continue;
    }
    for (const name of plugins) {
      const pluginDir = path.join(marketDir, name);
      let versions = [];
      try {
        versions = fs.readdirSync(pluginDir, { withFileTypes: true })
          .filter(e => e.isDirectory() && /^\d+\.\d+\.\d+/.test(e.name)).map(e => e.name);
      } catch (e) {
        continue;
      }
      for (const version of versions) {
        items.push({
          name: sanitize(name).slice(0, 200),
          marketplace: sanitize(marketplace).slice(0, 200),
          version: cleanVersion(version),
          path: path.join(pluginDir, version),
          scope: null,
          status: 'ready',
          source: path.join(pluginDir, version),
        });
      }
    }
  }
  return items;
}

function pluginsBlock(at) {
  if (!isDir(PLUGINS_DIR)) return block([], 'unavailable', at, 'plugins-dir-missing');
  const installed = readJson(INSTALLED_PLUGINS);
  const items = [];
  if (installed.ok && isObject(installed.value && installed.value.plugins)) {
    for (const [key, records] of Object.entries(installed.value.plugins)) {
      const [name, marketplace = null] = key.split('@');
      const list = Array.isArray(records) ? records : [records];
      for (const record of list) {
        if (!isObject(record)) continue;
        const installPath = typeof record.installPath === 'string' ? record.installPath : null;
        items.push({
          name: sanitize(name).slice(0, 200),
          marketplace: marketplace ? sanitize(marketplace).slice(0, 200) : null,
          version: cleanVersion(record.version),
          path: installPath,
          scope: typeof record.scope === 'string' ? sanitize(record.scope).slice(0, 40) : null,
          status: installPath && isDir(installPath) ? 'ready' : 'missing',
          source: `${INSTALLED_PLUGINS}#plugins.${key}`,
        });
      }
    }
  }
  if (!items.length) items.push(...pluginCacheItems());
  items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  if (installed.ok || items.length) {
    return block(items, 'live', at, installed.ok ? null : `installed_plugins.json:${installed.error}`);
  }
  return block([], 'unavailable', at, `installed_plugins.json:${installed.error}`);
}

// ---------- skills
function stripQuotes(value) {
  const text = String(value == null ? '' : value).trim();
  if (text.length >= 2 && ((text[0] === '"' && text[text.length - 1] === '"') || (text[0] === "'" && text[text.length - 1] === "'"))) {
    return text.slice(1, -1).trim();
  }
  return text;
}

function frontmatter(text) {
  const source = String(text || '').replace(/^\uFEFF/, '');
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return {};
  const out = {};
  const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    let value = kv[2].trim();
    if (/^[>|][+-]?$/.test(value)) {
      const parts = [];
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1] === '')) {
        parts.push(lines[++i].trim());
      }
      value = parts.join(' ').trim();
    } else {
      value = stripQuotes(value);
    }
    if (value) out[key] = value;
  }
  return out;
}

function capDescription(value) {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  if (!text) return { text: null, truncated: false };
  if (text.length <= MAX_DESC) return { text, truncated: false };
  return { text: text.slice(0, MAX_DESC - 1).trimEnd() + '…', truncated: true };
}

function skillsBlock(at) {
  if (!isDir(SKILLS_DIR)) return block([], 'unavailable', at, 'skills-dir-missing');
  let entries = [];
  try {
    entries = fs.readdirSync(SKILLS_DIR, { withFileTypes: true });
  } catch (e) {
    return block([], 'unavailable', at, e && e.code ? String(e.code) : 'read-error');
  }
  const items = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || !(entry.isDirectory() || entry.isSymbolicLink())) continue;
    const dir = path.join(SKILLS_DIR, entry.name);
    if (!isDir(dir)) continue;
    const skillFile = path.join(dir, 'SKILL.md');
    if (!isFile(skillFile)) continue;
    const head = readHead(skillFile);
    const meta = frontmatter(head);
    const name = sanitize(meta.name || entry.name).slice(0, 200);
    const description = capDescription(meta.description);
    const item = {
      name,
      description: description.text,
      path: dir,
      source: skillFile,
    };
    if (description.truncated) item.descriptionTruncated = true;
    items.push(item);
  }
  items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return block(items, 'live', at);
}

// {items, source:'live'|'unavailable', at, error?}.
function inspect() {
  const at = new Date().toISOString();
  return sanitizeDeep({
    at,
    mcp: mcpBlock(at),
    hooks: hooksBlock(at),
    plugins: pluginsBlock(at),
    skills: skillsBlock(at),
  });
}

function humanizer(skills) {
  const NAMES = ['humanizer', 'no-ai-slop'];
  const hit = (skills || []).find(s => NAMES.includes(String(s.name).toLowerCase()));
  if (hit) return { found: true, name: hit.name };
  const stack = [[PLUGINS_DIR, 0]];
  while (stack.length) {
    const [dir, depth] = stack.pop();
    if (depth > 6) continue;
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of ents) {
      if (!e.isDirectory()) continue;
      if (NAMES.includes(e.name.toLowerCase()) && isFile(path.join(dir, e.name, 'SKILL.md'))) return { found: true, name: e.name };
      stack.push([path.join(dir, e.name), depth + 1]);
    }
  }
  return { found: false, name: null };
}

function view() {
  const r = inspect();
  const hooks = {};
  for (const h of r.hooks.items || []) hooks[h.event] = (hooks[h.event] || 0) + 1;
  return {
    at: r.at,
    mcp: (r.mcp.items || []).map(m => ({ name: m.name, status: m.status || 'unknown', tools: null })),
    hooks: Object.keys(hooks).sort().map(event => ({ event, count: hooks[event] })),
    plugins: (r.plugins.items || []).map(p => ({ name: p.name, enabled: p.status === 'ready' })),
    skills: (r.skills.items || []).map(s => ({ name: s.name, source: 'user' })),
    humanizer: humanizer(r.skills.items),
  };
}

module.exports = { inspect, view, humanizer };
