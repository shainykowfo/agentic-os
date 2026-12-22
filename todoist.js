'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib.js');
const API = 'https://api.todoist.com/api/v1';
const FILE = path.join(L.AGENT, 'todoist.json');
const EVERY = 5 * 60000;
const st = { on: false, last: null, n: null, err: null };
let timer = null;
const MODES = ['read', 'dry', 'live'];
const mode = () => MODES.includes(process.env.NERVE_TODOIST_MODE) ? process.env.NERVE_TODOIST_MODE : 'read';

async function all(url, token, fetchImpl) {
  const out = []; let cursor = null;
  for (let i = 0; i < 20; i++) {
    const u = url + (cursor ? (url.includes('?') ? '&' : '?') + 'cursor=' + encodeURIComponent(cursor) : '');
    const r = await fetchImpl(u, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('todoist ' + r.status);
    const j = await r.json();
    const rows = Array.isArray(j) ? j : (j.results || []);
    out.push(...rows);
    cursor = Array.isArray(j) ? null : j.next_cursor;
    if (!cursor) break;
  }
  return out;
}

function toTask(t, sec) {
  const due = t.due ? (t.due.datetime || t.due.date || null) : null;
  return {
    id: t.id, content: t.content, description: t.description || '',
    due: due ? String(due).replace(/Z$/, '') : null, recurring: !!(t.due && t.due.is_recurring),
    priority: 'p' + (5 - (t.priority || 1)),
    section: sec[t.section_id] || null, parentId: t.parent_id || null, labels: t.labels || [],
  };
}

async function pull(token = process.env.TODOIST_TOKEN, fetchImpl = globalThis.fetch) {
  const [tasks, sections] = await Promise.all([all(API + '/tasks?limit=200', token, fetchImpl), all(API + '/sections?limit=200', token, fetchImpl)]);
  const sec = Object.fromEntries(sections.map(s => [s.id, s.name]));
  return { at: new Date().toISOString(), source: 'api', tasks: tasks.filter(t => !t.checked && !t.is_deleted).map(t => toTask(t, sec)) };
}

async function sync(emit) {
  try {
    const d = await pull();
    L.writeAtomic(FILE, JSON.stringify(d, null, 1));
    Object.assign(st, { on: true, last: d.at, n: d.tasks.length, err: null });
    emit && emit({ type: 'todoist', n: d.tasks.length });
  } catch (e) { st.err = String(e.message || e); L.log('todoist', st.err); }
}

function read() { const d = L.readJson(FILE, null); return d && Array.isArray(d.tasks) ? d : { at: null, source: null, tasks: [] }; }

function upcoming(days = 45, now = new Date()) {
  const end = now.getTime() + days * 864e5, from = new Date(now.toDateString()).getTime();
  return read().tasks.filter(t => t.due && !t.parentId)
    .map(t => ({ ...t, ts: new Date(t.due.length <= 10 ? t.due + 'T00:00:00' : t.due).getTime() }))
    .filter(t => t.ts <= end && t.ts >= from - 30 * 864e5).sort((a, b) => a.ts - b.ts);
}

let lastEmit = null;
async function setDone(id, done, token = process.env.TODOIST_TOKEN, fetchImpl = globalThis.fetch) {
  id = String(id || ''); if (!/^[\w-]{1,40}$/.test(id)) throw new Error('no such task');
  const m = mode();
  if (m === 'read') throw new Error('Todoist: read-only mode — changes are not allowed');
  if (m === 'dry') return { ok: true, dry: true, mode: m, id, done: !!done };
  if (!token) throw new Error('Todoist not connected');
  const r = await fetchImpl(`${API}/tasks/${id}/${done ? 'close' : 'reopen'}`, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('Todoist answered ' + r.status);
  if (done) { const d = read(); d.tasks = d.tasks.filter(t => t.id !== id); try { L.writeAtomic(FILE, JSON.stringify(d, null, 1)); } catch (e) {} }
  else await sync(lastEmit);
  return { ok: true };
}

function start(emit) { lastEmit = emit || null; if (timer || !process.env.TODOIST_TOKEN) return; sync(emit); timer = setInterval(() => sync(emit), EVERY); timer.unref && timer.unref(); }
const status = () => ({ ...st, token: !!process.env.TODOIST_TOKEN, mode: mode() });
module.exports = { start, sync, setDone, pull, toTask, read, upcoming, status, mode, FILE };
