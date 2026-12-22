'use strict';
const fs = require('fs'), path = require('path');

const CFG = require('./config.js');
const HERE = __dirname;
const ROOT = HERE;
const RUNTIME = process.env.NERVE_RUNTIME || path.join(ROOT, '.runtime');
const VAULT = CFG.vault;
const AGENT = path.resolve(process.env.NERVE_AGENT || path.join(RUNTIME, 'agent'));
const CACHE = path.resolve(process.env.NERVE_CACHE || path.join(RUNTIME, 'cache'));
const DATA = path.resolve(process.env.NERVE_DATA || path.join(RUNTIME, 'data'));
const READONLY = process.env.NERVE_READONLY !== '0';
const PROTECTED = CFG.protect.map(p => path.resolve(p));
const DAY = 86400000;
const SKIP_NAMES = new Set(['.git', '.obsidian', '.claude', '.trash', 'node_modules']);
const SKIP_PATHS = CFG.skip.map(s => s.toLowerCase());
const under = (p, pre) => p === pre || p.startsWith(pre + '/') || p.startsWith(pre + '.');
const inside = (p, root) => { const a = path.resolve(String(p)), b = path.resolve(root); return a === b || a.startsWith(b + path.sep); };
function guardWrite(full) {
  const f = path.resolve(String(full));
  for (const root of PROTECTED) if (inside(f, root) && !inside(f, AGENT) && !inside(f, CACHE) && !inside(f, DATA)) {
    throw new Error('read-only: writing to ' + path.basename(root) + ' is not allowed');
  }
  return f;
}
const assertWritable = () => { if (READONLY) throw new Error('read-only: the app does not change your notes'); };
const skipped = p => { const l = String(p).normalize('NFC').toLowerCase(); return l.split('/').some(s => SKIP_NAMES.has(s)) || SKIP_PATHS.some(s => under(l, s)); };
const posix = p => String(p).split(path.sep).join('/').replace(/\\/g, '/');
const dayOf = ms => { const d = new Date(ms); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
const today = () => dayOf(Date.now());
const isoDay = (ms = Date.now()) => new Date(dayOf(ms) * DAY).toISOString().slice(0, 10);
for (const d of [RUNTIME, AGENT, CACHE, DATA]) fs.mkdirSync(d, { recursive: true });

function safeRel(p, { md = true } = {}) {
  const raw = String(p == null ? '' : p);
  if (!raw || raw.includes('\0') || path.isAbsolute(raw) || /^[a-z]:/i.test(raw) || /^[\\/]/.test(raw)) throw new Error('path outside the notes folder');
  const r = posix(path.posix.normalize(posix(raw)));
  if (!r || r === '.' || r.startsWith('../') || r === '..' || r.split('/').includes('..')) throw new Error('path outside the notes folder');
  if (md && !/\.md$/i.test(r)) throw new Error('path outside the notes folder');
  if (skipped(r)) throw new Error('path outside the notes folder');
  const full = path.resolve(VAULT, r);
  if (full !== VAULT && !full.startsWith(VAULT + path.sep)) throw new Error('path outside the notes folder');
  return r;
}
const COMMIT = /^[0-9a-f]{7,40}\^?$/i;
function safeCommit(c) { const s = String(c == null ? '' : c); if (!COMMIT.test(s)) throw new Error('bad commit'); return s; }

function authorOf(fm) { const a = String(fm.author || '').toLowerCase().replace(/["'\[\]]/g, '').trim(); return a === 'agent' ? 'agent' : a === 'coach' ? 'coach' : 'me'; }
function frontmatter(src) {
  src = String(src).replace(/^﻿/, '');
  const fm = {}, m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (m) for (const l of m[1].split(/\r?\n/)) { const k = l.match(/^([\wа-яё-]+):\s*(.*)$/i); if (k) fm[k[1].toLowerCase()] = k[2].trim(); }
  return [fm, m ? src.slice(m[0].length) : src];
}

function writeAtomic(full, text) {
  guardWrite(full);
  const tmp = full + '.' + process.pid + '.' + Date.now() + '.tmp';
  fs.writeFileSync(tmp, text);
  try { fs.renameSync(tmp, full); } catch (e) { try { fs.unlinkSync(tmp); } catch (x) {} throw e; }
}
function readJson(full, fallback) {
  let s; try { s = fs.readFileSync(full, 'utf8'); } catch (e) { return fallback; }
  try { return JSON.parse(s.replace(/^﻿/, '')); }
  catch (e) { try { fs.copyFileSync(full, full + '.bad-' + Date.now()); } catch (x) {} log('broken JSON', path.basename(full), e.message); return fallback; }
}
const appendJsonl = (f, o) => fs.appendFileSync(path.join(AGENT, f), JSON.stringify(o) + '\n');
const readJsonl = f => { try { return fs.readFileSync(path.join(AGENT, f), 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) { return []; } };
function log(...a) { try { fs.appendFileSync(path.join(AGENT, 'server.log'), new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch (e) {} }

const DATEISH = /\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{2,4}|\d{1,2}:\d{2}/;
function redact(s) {
  let n = 0; const hit = r => { n++; return r; };
  s = String(s)
    .replace(/\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abpr]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|gsk_[A-Za-z0-9]{20,}|nvapi-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b/g, () => hit('[hidden: key]'))
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, () => hit('[hidden: e-mail]'))
    .replace(/((?:парол\p{L}*|password|passwd|token|токен\p{L}*|api[ _-]?key|ключ api|secret)\s*[:=]\s*)(\S+)/giu, (m, a) => hit(a + '[hidden]'))
    .replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/g, () => hit('[hidden: account]'))
    .replace(/\+?\d[\d\s()\-]{7,}\d/g, m => { const d = m.replace(/\D/g, ''); if (d.length < 9 || DATEISH.test(m)) return m; return hit('[hidden: number]'); });
  return [s, n];
}

const SOURCES = CFG.sources || [...CFG.folders().slice(0, 8).map((f, i) => ({ id: 'f' + (i + 1), name: f.name, pre: [f.name] })), { id: 'other', name: 'Other', pre: [] }];
const srcOf = p => (SOURCES.find(s => s.pre.some(pre => under(p, pre))) || SOURCES[SOURCES.length - 1]).id;

module.exports = { CFG, HERE, ROOT, RUNTIME, VAULT, AGENT, CACHE, DATA, READONLY, PROTECTED, DAY, SKIP_NAMES, under, inside, guardWrite, assertWritable, skipped, posix, dayOf, today, isoDay, safeRel, safeCommit, authorOf, frontmatter, writeAtomic, readJson, appendJsonl, readJsonl, log, redact, SOURCES, srcOf };
