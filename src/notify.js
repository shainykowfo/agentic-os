'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const HERE = __dirname;
const AGENT = process.env.NERVE_AGENT || path.join(process.env.NERVE_RUNTIME || path.join(HERE, '.runtime'), 'agent');

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
function berlin(ms) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' });
  const p = {}; f.formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
  return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute, dow: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1 };
}

function due(ms, state, ctx) {
  const b = berlin(ms), out = [], fired = state.fired || (state.fired = {});
  const mins = b.h * 60 + b.m;
  const once = (id, n) => { const k = b.date + ':' + id; if (fired[k]) return; fired[k] = 1; out.push({ id, ...n }); };
  if (mins >= 540 && mins < 720) {
    const hot = (ctx.threads || []).filter(t => t.days <= 0);
    if (hot.length) once('morning', { title: hot.some(t => t.days < 0) ? 'Overdue' : 'Due today', body: hot.slice(0, 3).map(t => t.name + (t.days < 0 ? ` (−${-t.days} d.)` : '')).join('\n') });
  }
  const keep = new Set([b.date]); for (let i = 1; i <= 3; i++) keep.add(berlin(ms - i * 864e5).date);
  for (const k of Object.keys(fired)) if (!keep.has(k.split(':')[0])) delete fired[k];
  return out;
}

const STATE = () => path.join(AGENT, 'notify-state.json');
const loadState = () => { try { return JSON.parse(fs.readFileSync(STATE(), 'utf8')); } catch (e) { return { fired: {} }; } };
const saveState = s => { try { fs.mkdirSync(AGENT, { recursive: true }); const f = STATE(), t = f + '.' + process.pid + '.tmp'; fs.writeFileSync(t, JSON.stringify(s)); fs.renameSync(t, f); } catch (e) {} };

const BACKUP_FILES = ['threads.json', 'decisions.jsonl', 'asks.jsonl', 'runs.jsonl', 'eval.jsonl', 'notify-state.json', 'auto.json', 'focus.json', 'goal.jsonl', 'todoist.json'];
function backup(ms = Date.now(), dir = AGENT) {
  const day = berlin(ms).date, root = path.join(dir, 'backup'), dst = path.join(root, day);
  if (fs.existsSync(dst)) return { skipped: true, dir: dst };
  fs.mkdirSync(dst, { recursive: true }); const copied = [];
  for (const f of BACKUP_FILES) { const s = path.join(dir, f); try { if (fs.statSync(s).isFile()) { fs.copyFileSync(s, path.join(dst, f)); copied.push(f); } } catch (e) {} }
  const days = fs.readdirSync(root).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort();
  for (const d of days.slice(0, -7)) fs.rmSync(path.join(root, d), { recursive: true, force: true });
  return { skipped: false, dir: dst, copied };
}

const CODE = root => { let a = []; try { a = fs.readdirSync(root).filter(f => /\.(js|css)$/.test(f)).sort(); } catch (e) {} return [...a, 'viewer.html', 'desktop/main.js', 'desktop/preload.js']; };
function codeSig(root = HERE) {
  const h = crypto.createHash('sha1');
  for (const f of CODE(root)) { try { h.update(fs.readFileSync(path.join(root, f))); } catch (e) { h.update('-'); } }
  return h.digest('hex');
}
module.exports = { berlin, due, loadState, saveState, backup, codeSig };
