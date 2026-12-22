'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULT_FILE = path.join(__dirname, '.runtime', 'quota-ledger.jsonl');
const STALE_MS = 6 * 3600 * 1000;
const KEYS = { five_hour: 'fiveHour', seven_day: 'sevenDay' };

function fileOf(opts) { return (opts && opts.file) || DEFAULT_FILE; }

function readAll(file) {
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return []; }
  const out = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { const o = JSON.parse(line); if (o && o.agent && o.window) out.push(o); } catch (e) {}
  }
  return out;
}

function record(snapshot, opts) {
  const file = fileOf(opts);
  if (!snapshot || snapshot.source === 'unavailable' || !Array.isArray(snapshot.windows)) return 0;
  const have = new Set(readAll(file).map(r => `${r.agent}|${r.window}|${r.at}`));
  const rows = [];
  for (const w of snapshot.windows) {
    if (!w || typeof w.percent !== 'number' || !w.at) continue;
    const key = `${snapshot.agent}|${w.window}|${w.at}`;
    if (have.has(key)) continue;
    have.add(key);
    rows.push({ agent: snapshot.agent, window: w.window, pct: w.percent, resetAt: w.resetsAt || null, at: w.at });
  }
  if (!rows.length) return 0;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  return rows.length;
}

function read({ since, agent, file } = {}) {
  const s = Number.isFinite(Number(since)) ? Number(since) : null;
  return readAll(fileOf({ file })).filter(r =>
    (!agent || r.agent === agent) && (s === null || Date.parse(r.at) > s));
}

// summary(agent) -> {fiveHour:Q|null, sevenDay:Q|null}, Q = {pct, resetAt, src, at, stale}
function summary(agent, opts) {
  const now = (opts && opts.now) || Date.now();
  const out = { fiveHour: null, sevenDay: null };
  const rows = read({ agent, file: opts && opts.file });
  for (const r of rows) {
    const k = KEYS[r.window];
    if (!k) continue;
    if (out[k] && Date.parse(out[k].at) >= Date.parse(r.at)) continue;
    const resetMs = r.resetAt ? Date.parse(r.resetAt) : null;
    const age = now - Date.parse(r.at);
    const resetPassed = resetMs !== null && resetMs <= now;
    out[k] = { pct: r.pct, resetAt: r.resetAt, src: resetPassed ? 'ESTIMATE' : 'LIVE', at: r.at, stale: age > STALE_MS };
  }
  return out;
}

module.exports = { record, read, summary, DEFAULT_FILE };
