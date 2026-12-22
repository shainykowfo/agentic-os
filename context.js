'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const TAIL_BYTES = 512 * 1024;

function projectsDir() {
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  return path.join(dir, 'projects');
}

function latestFile(root) {
  let best = null;
  let dirs = [];
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()); } catch (e) { return null; }
  for (const d of dirs) {
    let files = [];
    try { files = fs.readdirSync(path.join(root, d.name)); } catch (e) { continue; }
    for (const f of files) {
      if (!f.endsWith('.jsonl')) continue;
      const p = path.join(root, d.name, f);
      try { const m = fs.statSync(p).mtimeMs; if (!best || m > best.m) best = { p, m }; } catch (e) {}
    }
  }
  return best;
}

function tail(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    return buf.toString('utf8');
  } finally { fs.closeSync(fd); }
}

function context(opts = {}) {
  const at = new Date().toISOString();
  const root = opts.projectsDir || projectsDir();
  const f = opts.file ? { p: opts.file } : latestFile(root);
  if (!f) return { at, src: 'UNAVAILABLE', reason: 'no Claude Code transcripts found' };
  let text;
  try { text = tail(f.p); } catch (e) { return { at, src: 'UNAVAILABLE', reason: 'transcript not read' }; }
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line.includes('"usage"')) continue;
    let o; try { o = JSON.parse(line); } catch (e) { continue; }
    const m = o && o.message;
    if (!o || o.type !== 'assistant' || !m || !m.usage) continue;
    const u = m.usage;
    const n = k => (typeof u[k] === 'number' ? u[k] : 0);
    const used = n('input_tokens') + n('cache_read_input_tokens') + n('cache_creation_input_tokens');
    const model = typeof m.model === 'string' ? m.model : '';
    const limit = /\[1m\]/i.test(model) || used > 200000 ? 1000000 : 200000;
    const session = String(o.sessionId || path.basename(f.p, '.jsonl')).slice(0, 8);
    return { at, agent: 'claude', session, used, limit, src: 'LIVE' };
  }
  return { at, src: 'UNAVAILABLE', reason: 'the last session has no assistant answer with usage' };
}

module.exports = { context };
