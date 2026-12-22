'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const L = require('./lib.js');
const MAX = 400, DUE = /(?:📅|⏳|\[?due::?|@)\s*(20\d\d-\d\d-\d\d(?:[T ]\d\d:\d\d)?)\]?/iu;
const memo = new Map();

function parse(text, p) {
  const out = []; let code = false;
  String(text).split(/\r?\n/).forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) { code = !code; return; }
    const m = !code && line.match(/^(\s*)[-*+]\s+\[ \]\s+(.+)$/); if (!m) return;
    const d = m[2].match(DUE);
    const content = m[2].replace(DUE, '').replace(/\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g, (x, a, b) => b || a).replace(/\s#[\p{L}\p{N}/_-]+/gu, '').replace(/[*`]/g, '').replace(/\s+/g, ' ').trim();
    if (!content) return;
    out.push({ id: crypto.createHash('sha1').update(p + '\n' + i + '\n' + content).digest('hex').slice(0, 16), content, due: d ? d[1].replace(' ', 'T') : null, recurring: false, priority: 'p4', section: null, parentId: null, labels: [], p, line: i + 1 });
  });
  return out;
}
function walk(dir, rel, out) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of list) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (L.skipped(r)) continue;
    if (e.isDirectory()) walk(path.join(dir, e.name), r, out); else if (/\.md$/i.test(e.name)) out.push(r);
  }
  return out;
}
function read() {
  const all = [], seen = new Set();
  for (const r of walk(L.VAULT, '', [])) {
    seen.add(r);
    try {
      const full = path.join(L.VAULT, r), mt = fs.statSync(full).mtimeMs; let c = memo.get(r);
      if (!c || c.mt !== mt) memo.set(r, c = { mt, tasks: parse(fs.readFileSync(full, 'utf8'), r) });
      all.push(...c.tasks);
    } catch (e) {}
  }
  for (const k of memo.keys()) if (!seen.has(k)) memo.delete(k);
  return all.slice(0, MAX);
}
const view = () => { const tasks = read(); return { status: { on: true, source: 'notes', n: tasks.length }, mode: 'read', tasks, upcoming: tasks.filter(t => t.due) }; };
module.exports = { parse, read, view };
