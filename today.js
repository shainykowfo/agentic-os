'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib.js');
const { VAULT } = L;
const CFG = L.CFG, NOW_REL = CFG.now, THR_REL = CFG.threads, CF_REL = CFG.conflicts;
const rd = rel => { try { return fs.readFileSync(path.join(VAULT, rel), 'utf8'); } catch (e) { return ''; } };
const plain = s => String(s || '').replace(/\[\[([^\]|]+?)(?:\\?\|([^\]]+))?\]\]/g, (m, a, b) => b || a).replace(/[*`]/g, '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
const day = ms => L.isoDay(ms);

function facts() {
  if (!NOW_REL) {
    const td = L.isoDay();
    return require('./tasks.js').read().filter(t => t.due).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 12).map(t => ({ key: t.due < td ? 'Overdue' : t.due === td ? 'Today' : 'Farther', text: cut(t.content, 150), date: t.due, p: t.p }));
  }
  const t = rd(NOW_REL), out = [];
  let mt = 0; try { mt = fs.statSync(path.join(VAULT, NOW_REL)).mtimeMs; } catch (e) {}
  t.split(/\r?\n/).forEach((l, i) => {
    const m = l.match(/^- \*\*([^*:]+):\*\*\s*(.*)$/); if (!m) return;
    const body = plain(m[2]), td = L.isoDay(), past = (body.match(/20\d\d-\d\d-\d\d/g) || []).filter(x => x <= td).sort(), dm = past.length ? [0, past.at(-1)] : null;
    const key = m[1].replace(/\s*\(.*$/, '').trim(); if (/^State/i.test(key)) return;
    out.push({ key, text: cut(body, 150), date: dm ? dm[1] : (mt ? day(mt) : null), line: i + 1, p: NOW_REL });
  });
  return out;
}

function tableRows(t) {
  const lines = t.split(/\r?\n/); const rows = []; let head = null;
  for (const l of lines) {
    if (!/^\s*\|/.test(l)) { head = null; continue; }
    const c = l.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    if (/^[-: ]+$/.test(c.join(''))) continue;
    if (!head) { head = c; continue; }
    const r = {}; head.forEach((k, i) => { r[k] = c[i] || ''; }); rows.push(r);
  }
  return rows;
}
const toDay = s => { const m = String(s || '').match(/(20\d\d)-(\d\d)-(\d\d)/); return m ? m[0] : null; };

function threads(today) {
  const out = [];
  if (!THR_REL) return require('./tasks.js').read().filter(t => t.due).map(t => ({ name: cut(t.content, 80), next: '', full: t.content, who: '', due: t.due, days: Math.round((Date.parse(t.due) - Date.parse(today)) / 86400000), ref: t.p })).sort((a, b) => a.due.localeCompare(b.due));
  for (const r of tableRows(rd(THR_REL))) {
    const due = toDay(r['Due']); if (!due || !r['Thread']) continue;
    const days = Math.round((Date.parse(due) - Date.parse(today)) / 86400000);
    const ref = (String(r['Details'] || '').match(/\[\[([^\]|#\\]+)/) || [])[1] || '';
    out.push({ name: cut(plain(r['Thread']), 80), next: cut(plain(r['Next step']), 160), full: plain(r['Next step']).slice(0, 1200), who: cut(plain(r['Who']), 24), due, days, ref: ref.trim() });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

function conflicts() {
  return tableRows(rd(CF_REL)).filter(r => /open/i.test(r['Status'] || '') && !/closed/i.test(r['Status'] || '')).map(r => ({ n: plain(r['№']), what: cut(plain(r['What']), 120), check: cut(plain(r['How to check']), 140) }));
}

async function today(core) {
  const td = day(Date.now()), th = threads(td), cf = conflicts();
  const tr = null;
  let ch = []; try { const since = Date.now() - 36 * 3600000; ch = (await core.changes(200)).filter(e => e.t >= since); } catch (e) {}
  const files = new Map(); for (const e of ch) { const f = files.get(e.p) || { p: e.p, st: e.st, t: e.t }; if (e.t > f.t) f.t = e.t; files.set(e.p, f); }
  const po = tr && tr.payout, pu = tr && tr.pult;
  const overdue = th.find(x => x.days < 0), soon = th.find(x => x.days >= 0 && x.days <= 3);
  const focus = null, fi = null;
  const main = fi ? { text: cut(fi.step, 240), from: fi.name + ' · ' + fi.why } : overdue ? { text: overdue.name + ' — ' + overdue.next, from: 'overdue' } : soon ? { text: soon.name + ' — ' + soon.next, from: 'due soon' } : null;
  return {
    date: td, label: NOW_REL ? 'Facts' : 'Tasks', facts: facts(), threads: th.slice(0, 12), conflicts: cf,
    payout: po ? { balance: po.balance, cushionR: po.cushionR, danger: po.danger, steps: po.steps, updated: po.updated, stale: po.stale, ageDays: po.ageDays } : null,
    changes: [...files.values()].sort((a, b) => b.t - a.t).slice(0, 14), changesN: files.size, main, focus,
  };
}
function closeOne(n) {
  const ask = require('./ask.js'), exe = ask.findClaude();
  if (!exe) return Promise.reject(new Error('not found Claude CLI'));
  const c = conflicts().find(x => !n || x.n === String(n)); if (!c) return Promise.resolve({ text: 'No open conflicts.' });
  const prompt = 'Check the sources for the conflicting facts №' + c.n + ' (“' + c.what + '”; how to check: ' + c.check + '). Do not write or edit anything — only read. Answer in 3–6 lines: what is confirmed, what is not, which edit to make in which file.';
  return new Promise((ok, bad) => {
    let out = '', err = ''; const p = ask.spawnClaude(exe, ['-p', prompt, '--allowedTools', 'Read,Grep,Glob'], { cwd: VAULT });
    const to = setTimeout(() => { p.kill(); bad(new Error('Claude did not answer in 3 minutes')); }, 180000);
    p.stdin.on('error', () => {}); p.stdin.end(); p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    p.on('error', e => { clearTimeout(to); bad(e); });
    p.on('close', () => { clearTimeout(to); out.trim() ? ok({ n: c.n, text: out.trim().slice(0, 4000) }) : bad(new Error(err.trim().slice(0, 200) || 'empty answer')); });
  });
}
module.exports = { closeOne, today, facts, threads, conflicts };
