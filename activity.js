'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const L = require('./lib.js');

let sqlite = null;
try { sqlite = require('node:sqlite'); } catch (e) { sqlite = null; }

const DEFAULT_MAX_AGE_MS = 30 * 60 * 1000;
const DEFAULT_TAIL_LINES = 300;
const MAX_TAIL_BYTES = 2 * 1024 * 1024;
const MAX_ITEMS = 100;

const LABELS = {
  read: 'Reading',
  edit: 'Editing',
  write: 'Writing',
  bash: 'Running',
  search: 'Searching',
  web: 'Web',
  mcp: 'MCP',
  task: 'Agent',
  msg: 'Message',
};

const REDACTORS = [
  /sk-ant-[A-Za-z0-9_-]+/gi,
  /sk-[A-Za-z0-9_-]{16,}/gi,
  /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|nvapi-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16})\b/g,
  /(?:api[_-]?key|secret|password|passwd|auth[_-]?token|access[_-]?token)\s*[:=]\s*["']?[^\s"',}]+/gi,
  /\b[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|APIKEY|API_KEY)[A-Z0-9_]*\s*=\s*["']?[^\s"',}]+/gi,
];

function sanitize(value) {
  let s = String(value == null ? '' : value);
  for (const re of REDACTORS) s = s.replace(re, '[hidden]');
  return s;
}

function statSafe(p) {
  try { return fs.statSync(p); } catch (e) { return null; }
}

function readdirSafe(p) {
  try { return fs.readdirSync(p, { withFileTypes: true }); } catch (e) { return []; }
}

function readTailLines(filePath, maxLines = DEFAULT_TAIL_LINES, maxBytes = MAX_TAIL_BYTES) {
  const st = statSafe(filePath);
  if (!st || !st.isFile() || st.size <= 0) return [];
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const chunkSize = 65536;
    let pos = st.size;
    let totalRead = 0;
    let nlCount = 0;
    const chunks = [];
    while (pos > 0 && totalRead < maxBytes && nlCount <= maxLines) {
      const readLen = Math.min(chunkSize, pos, maxBytes - totalRead);
      pos -= readLen;
      const buf = Buffer.allocUnsafe(readLen);
      const n = fs.readSync(fd, buf, 0, readLen, pos);
      if (n <= 0) break;
      const slice = n === readLen ? buf : buf.subarray(0, n);
      chunks.unshift(slice);
      totalRead += n;
      for (let i = 0; i < slice.length; i++) {
        if (slice[i] === 10) nlCount++;
      }
    }
    let text = Buffer.concat(chunks).toString('utf8');
    if (pos > 0) {
      const firstNl = text.indexOf('\n');
      text = firstNl >= 0 ? text.slice(firstNl + 1) : '';
    }
    const lines = text.split(/\r?\n/).filter(Boolean);
    return lines.length > maxLines ? lines.slice(-maxLines) : lines;
  } catch (e) {
    return [];
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch (e) {}
    }
  }
}

function isSecretPath(rawPath) {
  const norm = String(rawPath || '').replace(/\\/g, '/').toLowerCase();
  const base = norm.split('/').filter(Boolean).pop() || '';
  if (base === '.env' || /^\.env\./.test(base)) return true;
  if (/(?:^|\/)secrets(?:\/|$)/i.test(norm)) return true;
  return false;
}

function resolveVaultNote(rawPath, vaultRoot) {
  if (!rawPath || typeof rawPath !== 'string') return { notePath: null, secret: false };
  if (isSecretPath(rawPath)) return { notePath: null, secret: true };
  const root = path.resolve(vaultRoot || L.VAULT);
  const full = path.resolve(rawPath);
  const cmpRoot = process.platform === 'win32' ? root.toLowerCase() : root;
  const cmpFull = process.platform === 'win32' ? full.toLowerCase() : full;
  if (cmpFull !== cmpRoot && !cmpFull.startsWith(cmpRoot + path.sep)) {
    return { notePath: null, secret: false };
  }
  const rel = path.relative(root, full).split(path.sep).join('/');
  if (!rel || rel === '.' || rel.startsWith('..') || L.skipped(rel)) {
    return { notePath: null, secret: false };
  }
  return { notePath: rel, secret: false };
}

function extractProgramName(cmd) {
  if (typeof cmd !== 'string') return null;
  let line = cmd.replace(/\r?\n/g, ' ').trim();
  if (!line) return null;
  for (let i = 0; i < 8; i++) {
    const psEnv = line.match(/^\$env:[A-Za-z_][A-Za-z0-9_]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s;]+)\s*;?\s*/i);
    if (psEnv) { line = line.slice(psEnv[0].length).trim(); continue; }
    const posixEnv = line.match(/^[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S+)\s+/);
    if (posixEnv) { line = line.slice(posixEnv[0].length).trim(); continue; }
    break;
  }
  if (!line) return null;
  const m = line.match(/^"([^"]+)"/) || line.match(/^'([^']+)'/) || line.match(/^([^\s;|&<>]+)/);
  let tok = m ? m[1] : '';
  if (!tok) return null;
  tok = tok.split(/[\\/]/).filter(Boolean).pop() || '';
  tok = tok.replace(/\.(?:exe|cmd|bat|com|ps1)$/i, '');
  if (!tok || /[=?:]/.test(tok)) return null;
  const clean = sanitize(tok).slice(0, 64);
  return clean.includes('[hidden]') ? null : clean;
}

function extractHost(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const u = new URL(rawUrl.trim());
    const host = u.host || u.hostname || '';
    if (!host || host.includes('@')) return null;
    const clean = sanitize(host).slice(0, 120);
    return clean.includes('[hidden]') ? null : clean;
  } catch (e) {
    return null;
  }
}

function mapToolKind(name) {
  if (typeof name !== 'string' || !name) return null;
  const low = name.trim().toLowerCase();
  if (low.startsWith('mcp__')) return 'mcp';
  if (low === 'read' || low === 'read_file' || low === 'view_file') return 'read';
  if (low === 'edit' || low === 'multiedit' || low === 'edit_file' || low === 'notebookedit' || low === 'replace_file_content' || low === 'multi_replace_file_content') return 'edit';
  if (low === 'write' || low === 'write_file' || low === 'write_to_file') return 'write';
  if (low === 'bash' || low === 'powershell' || low === 'shell' || low === 'execute' || low === 'run_command') return 'bash';
  if (low === 'grep' || low === 'glob' || low === 'grep_search' || low === 'find_by_name' || low === 'list_dir') return 'search';
  if (low === 'webfetch' || low === 'websearch' || low === 'search_web' || low === 'read_url_content') return 'web';
  if (low === 'agent' || low === 'task' || low === 'invoke_subagent') return 'task';
  return null;
}

function normalizeToolCall(toolName, input, vaultRoot) {
  const kind = mapToolKind(toolName);
  if (!kind) return null;
  const inp = input && typeof input === 'object' ? input : {};
  let target = null;
  let notePath = null;

  if (kind === 'read' || kind === 'edit' || kind === 'write' || kind === 'search') {
    const rawPath = inp.file_path || inp.path || inp.Path || inp.TargetFile || inp.notebook_path || inp.SearchPath || inp.SearchDirectory || inp.DirectoryPath || null;
    if (typeof rawPath === 'string' && rawPath.trim()) {
      const resolved = resolveVaultNote(rawPath.trim(), vaultRoot);
      notePath = resolved.notePath;
      if (!resolved.secret) {
        const cleanPath = sanitize(rawPath.trim().replace(/\\/g, '/')).slice(0, 240);
        target = cleanPath.includes('[hidden]') ? null : cleanPath;
      }
    }
  } else if (kind === 'bash') {
    target = extractProgramName(inp.command || inp.CommandLine || inp.cmd || '');
  } else if (kind === 'web') {
    target = extractHost(inp.url || inp.Url || '');
  } else if (kind === 'mcp') {
    const parts = String(toolName).split('__');
    const server = parts[1] || String(toolName);
    target = sanitize(server).slice(0, 80);
  } else if (kind === 'task') {
    const sub = inp.subagent_type || inp.TypeName || inp.Role || null;
    target = sub ? sanitize(String(sub)).slice(0, 80) : null;
  }

  return {
    kind,
    label: LABELS[kind] || kind,
    target: target || null,
    notePath: notePath || null,
  };
}

function parseTimestamp(val, fallbackMs) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val) {
    const ms = Date.parse(val);
    if (Number.isFinite(ms)) return ms;
  }
  return fallbackMs;
}

// ---------- Claude Code (.claude/projects/*/*.jsonl)
function listClaudeFiles(projectsDir, cutoffMs) {
  const files = [];
  for (const proj of readdirSafe(projectsDir)) {
    if (!proj.isDirectory()) continue;
    const dirPath = path.join(projectsDir, proj.name);
    for (const ent of readdirSafe(dirPath)) {
      if (!ent.isFile() || !ent.name.endsWith('.jsonl')) continue;
      const fp = path.join(dirPath, ent.name);
      const st = statSafe(fp);
      if (st && st.mtimeMs >= cutoffMs) {
        files.push({ path: fp, mtimeMs: st.mtimeMs });
      }
    }
  }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return files;
}

function parseClaudeLines(lines, defaultSession, defaultMs, vaultRoot) {
  const parsed = [];
  const toolResults = new Map();
  for (const line of lines) {
    let entry;
    try { entry = JSON.parse(line); } catch (e) { continue; }
    if (!entry || typeof entry !== 'object') continue;
    parsed.push(entry);
    if (entry.type === 'user' && entry.message && Array.isArray(entry.message.content)) {
      for (const block of entry.message.content) {
        if (block && block.type === 'tool_result' && block.tool_use_id) {
          toolResults.set(block.tool_use_id, block.is_error === true ? false : true);
        }
      }
    }
  }

  const items = [];
  for (const entry of parsed) {
    if (entry.type !== 'assistant' || !entry.message || !Array.isArray(entry.message.content)) continue;
    const t = parseTimestamp(entry.timestamp, defaultMs);
    if (!Number.isFinite(t)) continue;
    const session = String(entry.sessionId || defaultSession || '').slice(0, 8) || 'unknown';
    for (const block of entry.message.content) {
      if (!block || block.type !== 'tool_use') continue;
      const norm = normalizeToolCall(block.name, block.input, vaultRoot);
      if (!norm) continue;
      const ok = block.id && toolResults.has(block.id) ? toolResults.get(block.id) : null;
      items.push({
        t,
        agent: 'claude',
        session,
        kind: norm.kind,
        label: norm.label,
        target: norm.target,
        notePath: norm.notePath,
        ok,
      });
    }
  }
  return items;
}

function readClaudeActivity({ claudeProjectsDir, claudeFiles, cutoffMs, tailLines, vaultRoot }) {
  const files = Array.isArray(claudeFiles)
    ? claudeFiles.map(fp => {
      const st = statSafe(fp);
      return st ? { path: fp, mtimeMs: st.mtimeMs } : null;
    }).filter(x => x && x.mtimeMs >= cutoffMs)
    : listClaudeFiles(claudeProjectsDir, cutoffMs);

  const items = [];
  for (const f of files) {
    const lines = readTailLines(f.path, tailLines);
    const session = path.basename(f.path, '.jsonl').slice(0, 8);
    items.push(...parseClaudeLines(lines, session, f.mtimeMs, vaultRoot));
  }
  return items;
}

// ---------- OpenCode / FreeCode (SQLite opencode.db)
function dbMtimeMs(dbPath) {
  const main = statSafe(dbPath);
  if (!main) return 0;
  const wal = statSafe(dbPath + '-wal');
  return Math.max(main.mtimeMs, wal ? wal.mtimeMs : 0);
}

function readSqliteAgentActivity(agentId, dbPath, cutoffMs, vaultRoot, includeAssistantContent) {
  if (!sqlite || !dbPath) return [];
  const mtime = dbMtimeMs(dbPath);
  if (!mtime || mtime < cutoffMs) return [];

  let db;
  try {
    db = new sqlite.DatabaseSync(dbPath, { readOnly: true });
    const items = [];
    const seenIds = new Set();

    try {
      const rows = db.prepare(
        "SELECT session_id, call_id, time_created, data FROM session_part WHERE type = 'tool' AND time_created >= ? ORDER BY time_created DESC LIMIT 200"
      ).all(cutoffMs);
      for (const r of rows) {
        let d;
        try { d = JSON.parse(r.data); } catch (e) { continue; }
        const callKey = d.id || r.call_id;
        if (callKey) seenIds.add(callKey);
        const norm = normalizeToolCall(d.name || d.tool, d.state && d.state.input, vaultRoot);
        if (!norm) continue;
        const st = d.state && d.state.status;
        const ok = st === 'error' || Boolean(d.state && d.state.error) ? false : st === 'completed' ? true : null;
        const t = parseTimestamp(d.time && (d.time.end || d.time.start), r.time_created);
        if (!Number.isFinite(t)) continue;
        items.push({
          t,
          agent: agentId,
          session: String(r.session_id || '').slice(0, 8) || 'unknown',
          kind: norm.kind,
          label: norm.label,
          target: norm.target,
          notePath: norm.notePath,
          ok,
        });
      }
    } catch (e) {}

    if (includeAssistantContent) {
      try {
        const msgs = db.prepare(
          "SELECT session_id, time_created, data FROM session_message WHERE type = 'assistant' AND time_created >= ? ORDER BY time_created DESC LIMIT 120"
        ).all(cutoffMs);
        for (const m of msgs) {
          let d;
          try { d = JSON.parse(m.data); } catch (e) { continue; }
          if (!Array.isArray(d.content)) continue;
          const session = String(m.session_id || '').slice(0, 8) || 'unknown';
          for (const part of d.content) {
            if (!part || part.type !== 'tool') continue;
            if (part.id && seenIds.has(part.id)) continue;
            if (part.id) seenIds.add(part.id);
            const norm = normalizeToolCall(part.name || part.tool, part.state && part.state.input, vaultRoot);
            if (!norm) continue;
            const st = part.state && part.state.status;
            const ok = st === 'error' || Boolean(part.state && part.state.error) ? false : st === 'completed' ? true : null;
            const t = parseTimestamp(part.time && (part.time.end || part.time.start), m.time_created);
            if (!Number.isFinite(t)) continue;
            items.push({
              t,
              agent: agentId,
              session,
              kind: norm.kind,
              label: norm.label,
              target: norm.target,
              notePath: norm.notePath,
              ok,
            });
          }
        }
      } catch (e) {}
    }
    return items;
  } catch (e) {
    return [];
  } finally {
    if (db) {
      try { db.close(); } catch (e) {}
    }
  }
}

// ---------- Antigravity (brain/*/.system_generated/logs/transcript.jsonl)
function readAntigravityActivity(brainDir, cutoffMs, tailLines, vaultRoot) {
  if (!brainDir) return [];
  const items = [];
  for (const dir of readdirSafe(brainDir)) {
    if (!dir.isDirectory()) continue;
    const tp = path.join(brainDir, dir.name, '.system_generated', 'logs', 'transcript.jsonl');
    const st = statSafe(tp);
    if (!st || !st.isFile() || st.mtimeMs < cutoffMs) continue;
    const session = dir.name.slice(0, 8);
    const lines = readTailLines(tp, tailLines);
    for (const line of lines) {
      let entry;
      try { entry = JSON.parse(line); } catch (e) { continue; }
      if (!entry || entry.type !== 'PLANNER_RESPONSE' || !Array.isArray(entry.tool_calls)) continue;
      const t = parseTimestamp(entry.created_at, st.mtimeMs);
      if (!Number.isFinite(t)) continue;
      const ok = entry.status === 'ERROR' ? false : entry.status === 'DONE' ? true : null;
      for (const tc of entry.tool_calls) {
        if (!tc || typeof tc !== 'object') continue;
        const norm = normalizeToolCall(tc.name, tc.args, vaultRoot);
        if (!norm) continue;
        items.push({
          t,
          agent: 'antigravity',
          session,
          kind: norm.kind,
          label: norm.label,
          target: norm.target,
          notePath: norm.notePath,
          ok,
        });
      }
    }
  }
  return items;
}

function defaultSources() {
  const home = os.homedir();
  const claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
  return {
    claudeProjectsDir: path.join(claudeDir, 'projects'),
    opencodeDb: path.join(home, '.local', 'share', 'opencode', 'opencode.db'),
    freecodeDb: path.join(home, '.freecode', 'native', 'data', 'opencode', 'opencode.db'),
    antigravityBrainDir: path.join(home, '.gemini', 'antigravity', 'brain'),
  };
}

function readActivity(opts = {}) {
  const now = typeof opts.now === 'number' && Number.isFinite(opts.now) ? opts.now : Date.now();
  const maxAgeMs = typeof opts.maxAgeMs === 'number' && opts.maxAgeMs > 0 ? opts.maxAgeMs : DEFAULT_MAX_AGE_MS;
  const tailLines = typeof opts.tailLines === 'number' && opts.tailLines > 0 ? opts.tailLines : DEFAULT_TAIL_LINES;
  const limit = Math.min(MAX_ITEMS, Math.max(1, Number(opts.limit) || MAX_ITEMS));
  const vaultRoot = opts.vaultRoot || L.VAULT;
  const cutoffMs = now - maxAgeMs;
  const sinceRaw = opts.since;
  const since = sinceRaw !== undefined && sinceRaw !== null && sinceRaw !== '' && Number.isFinite(Number(sinceRaw))
    ? Number(sinceRaw)
    : null;

  const defs = defaultSources();
  const claudeProjectsDir = opts.claudeProjectsDir !== undefined ? opts.claudeProjectsDir : defs.claudeProjectsDir;
  const opencodeDb = opts.opencodeDb !== undefined ? opts.opencodeDb : defs.opencodeDb;
  const freecodeDb = opts.freecodeDb !== undefined ? opts.freecodeDb : defs.freecodeDb;
  const antigravityBrainDir = opts.antigravityBrainDir !== undefined ? opts.antigravityBrainDir : defs.antigravityBrainDir;

  let items = [];
  if (claudeProjectsDir || Array.isArray(opts.claudeFiles)) {
    items.push(...readClaudeActivity({ claudeProjectsDir, claudeFiles: opts.claudeFiles, cutoffMs, tailLines, vaultRoot }));
  }
  if (opencodeDb) {
    items.push(...readSqliteAgentActivity('opencode', opencodeDb, cutoffMs, vaultRoot, false));
  }
  if (freecodeDb) {
    items.push(...readSqliteAgentActivity('freecode', freecodeDb, cutoffMs, vaultRoot, true));
  }
  if (antigravityBrainDir) {
    items.push(...readAntigravityActivity(antigravityBrainDir, cutoffMs, tailLines, vaultRoot));
  }

  if (since !== null) {
    items = items.filter(it => it.t > since);
  }
  items.sort((a, b) => b.t - a.t);
  if (items.length > limit) items.length = limit;

  return {
    at: new Date(now).toISOString(),
    items,
  };
}

function collectMtimes(opts = {}) {
  const now = Date.now();
  const maxAgeMs = typeof opts.maxAgeMs === 'number' && opts.maxAgeMs > 0 ? opts.maxAgeMs : DEFAULT_MAX_AGE_MS;
  const cutoffMs = now - maxAgeMs;
  const defs = defaultSources();
  const claudeProjectsDir = opts.claudeProjectsDir !== undefined ? opts.claudeProjectsDir : defs.claudeProjectsDir;
  const opencodeDb = opts.opencodeDb !== undefined ? opts.opencodeDb : defs.opencodeDb;
  const freecodeDb = opts.freecodeDb !== undefined ? opts.freecodeDb : defs.freecodeDb;
  const antigravityBrainDir = opts.antigravityBrainDir !== undefined ? opts.antigravityBrainDir : defs.antigravityBrainDir;

  const map = new Map();
  if (Array.isArray(opts.claudeFiles)) {
    for (const fp of opts.claudeFiles) {
      const st = statSafe(fp);
      if (st) map.set('c:' + fp, st.mtimeMs);
    }
  } else if (claudeProjectsDir) {
    for (const f of listClaudeFiles(claudeProjectsDir, cutoffMs)) {
      map.set('c:' + f.path, f.mtimeMs);
    }
  }
  if (opencodeDb) {
    const m = dbMtimeMs(opencodeDb);
    if (m) map.set('oc:' + opencodeDb, m);
  }
  if (freecodeDb) {
    const m = dbMtimeMs(freecodeDb);
    if (m) map.set('fc:' + freecodeDb, m);
  }
  if (antigravityBrainDir) {
    for (const dir of readdirSafe(antigravityBrainDir)) {
      if (!dir.isDirectory()) continue;
      const tp = path.join(antigravityBrainDir, dir.name, '.system_generated', 'logs', 'transcript.jsonl');
      const st = statSafe(tp);
      if (st && st.mtimeMs >= cutoffMs) map.set('ag:' + tp, st.mtimeMs);
    }
  }
  return map;
}

function itemKey(it) {
  return `${it.t}|${it.agent}|${it.session}|${it.kind}|${it.target || ''}|${it.notePath || ''}|${it.ok}`;
}

function createWatcher(emit, opts = {}) {
  const intervalMs = typeof opts.intervalMs === 'number' && opts.intervalMs > 0 ? opts.intervalMs : 2000;
  let timer = null;
  let seedTimer = null;
  let lastMtimes = null;
  let seen = new Set();
  let highWaterMs = 0;

  function seed() {
    seedTimer = null;
    lastMtimes = collectMtimes(opts);
    const snap = readActivity({ ...opts, maxAgeMs: opts.maxAgeMs || DEFAULT_MAX_AGE_MS });
    seen = new Set();
    highWaterMs = 0;
    for (const it of snap.items) {
      seen.add(itemKey(it));
      if (it.t > highWaterMs) highWaterMs = it.t;
    }
  }

  function poll() {
    if (!lastMtimes) { seed(); return; }
    const next = collectMtimes(opts);
    let changed = false;
    for (const [k, m] of next) {
      if ((lastMtimes.get(k) || 0) < m) { changed = true; break; }
    }
    lastMtimes = next;
    if (!changed) return;

    const since = highWaterMs ? highWaterMs - 5000 : undefined;
    const fresh = readActivity({ ...opts, since }).items;
    if (!fresh.length) return;
    const ordered = [...fresh].reverse();
    for (const it of ordered) {
      const key = itemKey(it);
      if (seen.has(key)) continue;
      seen.add(key);
      if (it.t > highWaterMs) highWaterMs = it.t;
      if (emit) emit({ type: 'activity', item: it });
    }
    if (seen.size > 600) {
      seen = new Set([...seen].slice(-300));
    }
  }

  function start() {
    if (timer) return;
    seedTimer = setImmediate(() => { if (timer) seed(); });
    if (seedTimer.unref) seedTimer.unref();
    timer = setInterval(poll, intervalMs);
    if (timer.unref) timer.unref();
  }

  function stop() {
    if (seedTimer) { clearImmediate(seedTimer); seedTimer = null; }
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  return {
    start,
    stop,
    poll,
    isRunning: () => timer !== null,
  };
}

module.exports = {
  LABELS,
  readTailLines,
  extractProgramName,
  extractHost,
  mapToolKind,
  normalizeToolCall,
  parseClaudeLines,
  readActivity,
  createWatcher,
};
