#!/usr/bin/env node
'use strict';
const fs = require('fs'), path = require('path');
const A = require('./anatomy.js');
const { dayOf, authorOf, writeAtomic } = require('./lib.js');

const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const HERE = __dirname;
const VAULT = path.resolve(arg('--vault', require('./lib.js').VAULT));
const VAULT_NAME = arg('--name', path.basename(VAULT));
const OUT = path.resolve(arg('--out', process.env.NERVE_HTML || path.join(HERE, 'nerve.html')));
const DAY = 86400000, TODAY = dayOf(Date.now()), t0 = Date.now();

const SKIP_NAMES = new Set(['.git', '.obsidian', '.claude', '.trash', 'node_modules']);
const CFG = require('./config.js');
const SKIP_PATHS = CFG.skip, HOT = new Set(CFG.hot);
const AUTO = !CFG.rules.length;
function autoZones() {
  const rules = [], zones = { stem: ['Root and pinned', 'Pinned'] }, top = arg('--vault') ? [] : CFG.folders();
  const dated = f => { let n = 0, d = 0; const go = (dir, k) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.isDirectory()) { if (k < 3) go(path.join(dir, e.name), k + 1); } else if (/\.md$/i.test(e.name)) { n++; if (/^20\d\d-\d\d/.test(e.name)) d++; } } }; try { go(path.join(VAULT, f), 0); } catch (e) {} return n > 4 && d / n > 0.6; };
  const put = (id, f) => { rules.push([f, id]); zones[id] = zones[id] ? ['Other folders', 'Other'] : [f, f.length > 14 ? f.slice(0, 13) + '…' : f]; };
  const day = top.find(f => dated(f.name)); if (day) put('spine', day.name);
  const ids = ['temporal', 'frontal', 'parietal', 'occipital', 'cerebellum', 'armR', 'armL'];
  top.filter(f => f !== day).forEach((f, i) => put(ids[i] || 'legs', f.name));
  return { rules, zones };
}
const auto = AUTO ? autoZones() : null, RULES = AUTO ? auto.rules : CFG.rules, ZNAMES = (AUTO ? auto.zones : CFG.zones) || {};
const ZI = {}; A.ZONES.forEach((z, i) => { ZI[z.id] = i; });
const under = (p, pre) => p === pre || p.startsWith(pre + '/') || p.startsWith(pre + '.');

function walk(dir, rel, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) { if (!SKIP_NAMES.has(e.name) && !SKIP_PATHS.some(s => under(r, s))) walk(path.join(dir, e.name), r, out); }
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) out.push(r);
  }
  return out;
}
function parseFM(src) {
  src = src.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  if (!src.startsWith('---\n')) return [{}, src];
  const end = src.indexOf('\n---', 4); if (end < 0) return [{}, src];
  const fm = {}; let last = null;
  for (const line of src.slice(4, end).split('\n')) {
    const m = line.match(/^([\wА-Яа-яЁё-]+):\s*(.*)$/);
    if (m) { last = m[1].toLowerCase(); fm[last] = m[2].trim(); continue; }
    const li = line.match(/^\s*-\s+(.*)$/);
    if (li && last) { if (!Array.isArray(fm[last])) fm[last] = fm[last] ? [fm[last]] : []; fm[last].push(li[1].trim()); }
  }
  const nl = src.indexOf('\n', end + 1);
  return [fm, nl < 0 ? '' : src.slice(nl + 1)];
}
const stripCode = s => s.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
function tagsOf(fm, body) {
  let t = fm.tags ?? fm.tag ?? [];
  if (typeof t === 'string') t = t.replace(/^\[|\]$/g, '').split(/[,\s]+/);
  const set = new Set(t.map(x => String(x).replace(/^["'#]+|["']+$/g, '').trim()).filter(Boolean));
  for (const m of stripCode(body).matchAll(/(?:^|\s)#([A-Za-zА-Яа-яЁё][\w\/А-Яа-яЁё-]{1,40})/g)) set.add(m[1]);
  return [...set].slice(0, 12);
}
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);
function excerpt(body, title) {
  let s = stripCode(body)
    .replace(/^>\s*\[![^\]]*\][+-]?\s*/gm, '').replace(/^>\s?/gm, '')
    .replace(/!\[\[[^\]]*\]\]/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]|]+)\\?\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (m, a) => a.split('#')[0])
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s+/gm, '').replace(/^\s*[-*+]\s+(\[.\]\s*)?/gm, '• ')
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, ' ').replace(/\|/g, ' · ')
    .replace(/\*\*|__|~~|==/g, '').replace(/\s+/g, ' ').trim();
  if (s.toLowerCase().startsWith(title.toLowerCase())) s = s.slice(title.length).replace(/^[\s·:—-]+/, '');
  return cut(s, 380);
}
const toDay = v => {
  const m = String(v ?? '').match(/(20\d\d)-(\d\d)-(\d\d)/); if (!m || +m[2] < 1 || +m[2] > 12) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); return Number.isFinite(t) ? Math.floor(t / DAY) : null;
};
const monthOf = p => { const m = p.match(/(?:^|\/)(20\d\d)-(\d\d)(?:\/|\s|$)/); return m ? `${m[1]}-${m[2]}` : null; };
const dayMonth = d => new Date(d * DAY).toISOString().slice(0, 7);

const files = walk(VAULT, '', []).sort();
const nodes = [], texts = [];
for (const rel of files) {
  const full = path.join(VAULT, rel); let src, st;
  try { src = fs.readFileSync(full, 'utf8'); st = fs.statSync(full); } catch (e) { continue; }
  const [fm, body] = parseFM(src);
  const base = path.posix.basename(rel).replace(/\.md$/i, '');
  const tags = tagsOf(fm, body);
  let zone = HOT.has(base) || tags.includes('hot') ? 'stem' : null;
  if (!zone) { const r = RULES.find(([pre]) => under(rel, pre)); zone = r ? r[1] : AUTO && !rel.includes('/') ? 'stem' : 'temporal'; }
  const mo = monthOf(rel), upd = toDay(fm.updated);
  const d = Math.min(TODAY, toDay(fm.created) ?? toDay(fm.date) ?? toDay(fm['date_created']) ?? toDay(base) ?? (mo ? toDay(mo + '-15') : null) ?? upd ?? dayOf(st.mtimeMs));
  nodes.push({
    t: base, p: rel, zn: ZI[zone], d, u: Math.max(d, upd ?? d), upd, mt: dayOf(st.mtimeMs),
    w: stripCode(body).split(/\s+/).filter(Boolean).length, a: { me: 0, agent: 1, coach: 2 }[authorOf(fm)],
    g: tags, e: excerpt(body, base), mo: zone === 'spine' ? (mo || dayMonth(d)) : null,
  });
  texts.push(body);
}
const N = nodes.length;

const byPath = new Map(), byName = new Map();
nodes.forEach((n, i) => {
  byPath.set(n.p, i); byPath.set(n.p.replace(/\.md$/i, ''), i);
  const k = n.t.toLowerCase(); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(i);
});
for (const list of byName.values()) list.sort((a, b) => nodes[a].p.length - nodes[b].p.length);
function resolve(target) {
  const t = target.split('|')[0].split('#')[0].split('^')[0].replace(/\\$/, '').trim().replace(/\\/g, '/').replace(/\.md$/i, '');
  if (!t) return -1;
  if (byPath.has(t)) return byPath.get(t);
  const c = byName.get(t.split('/').pop().toLowerCase());
  if (!c) return -1;
  return t.includes('/') ? (c.find(i => nodes[i].p.replace(/\.md$/i, '').endsWith(t)) ?? c[0]) : c[0];
}
const edgeSet = new Set(), edges = [];
nodes.forEach((n, i) => {
  let broken = 0;
  for (const m of stripCode(texts[i]).matchAll(/\[\[([^\]\n]+?)\]\]/g)) {
    const j = resolve(m[1]);
    if (j < 0) { const tt = m[1].split('|')[0].split('#')[0].trim(); if (tt && !/\.(?!md$)[a-z0-9]{2,5}$/i.test(tt)) broken++; continue; }
    if (j === i) continue;
    const key = i * 65536 + j; if (edgeSet.has(key)) continue;
    edgeSet.add(key); edges.push(i, j);
  }
  n.b = broken;
});
const deg = new Array(N).fill(0);
for (let k = 0; k < edges.length; k++) deg[edges[k]]++;

if (CFG.organs) A.ORGANS.forEach(g => Object.assign(g, CFG.organs[g.id] || { pre: [], re: /$^/ }));
else {
  const cnt = new Map(); nodes.forEach(n => n.g.forEach(t => { const k = t.split('/')[0].toLowerCase(); cnt.set(k, (cnt.get(k) || 0) + 1); }));
  const top = [...cnt].filter(x => x[1] > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, A.ORGANS.length);
  A.ORGANS.splice(top.length);
  A.ORGANS.forEach((g, k) => { const tag = top[k][0]; Object.assign(g, { name: '#' + tag, sub: 'tag', pre: [], re: /$^/, tag }); });
}
nodes.forEach(n => {
  const hay = n.p.replace(/\.md$/i, ''), o = [];
  A.ORGANS.forEach((g, k) => { if (g.pre.some(pre => under(n.p, pre)) || g.re.test(hay) || (g.tag && n.g.some(t => t.split('/')[0].toLowerCase() === g.tag))) o.push(k); });
  if (o.length) n.o = o;
});

const P = new Float64Array(N * 3), home = [];
const kindOf = i => A.ZONES[nodes[i].zn].kind;
const lobeIdx = [], spineIdx = [], nerveIdx = [];
nodes.forEach((n, i) => { const k = kindOf(i); (k === 'lobe' ? lobeIdx : k === 'spine' ? spineIdx : nerveIdx).push(i); });

function constrain(i) {
  const h = home[i]; let x = P[i * 3] - h.c[0], y = P[i * 3 + 1] - h.c[1], z = P[i * 3 + 2] - h.c[2];
  const q = Math.sqrt((x / h.R[0]) ** 2 + (y / h.R[1]) ** 2 + (z / h.R[2]) ** 2), lim = 0.93;
  if (q > lim) { const f = lim / q; x *= f; y *= f; z *= f; }
  P[i * 3] = h.c[0] + x; P[i * 3 + 1] = h.c[1] + y; P[i * 3 + 2] = h.c[2] + z;
  if (h.side && P[i * 3] * h.side < 0.07) P[i * 3] = 0.07 * h.side;
}
const clusters = new Map();
for (const i of lobeIdx) {
  const n = nodes[i], key = A.ZONES[n.zn].id + '|' + (n.p.split('/').slice(0, -1).slice(0, 3).join('/') || '.');
  if (!clusters.has(key)) clusters.set(key, []); clusters.get(key).push(i);
}
for (const [key, list] of clusters) {
  const lobe = A.LOBES[key.split('|')[0]], r = A.rng(A.hash(key));
  const part = lobe.parts[Math.floor(r() * lobe.parts.length)], cside = r() < 0.5 ? -1 : 1, b = A.inBall(r), big = list.length > 90;
  const k = big ? 0.35 : 0.6, sp = Math.min(0.6, 0.16 + 0.02 * Math.sqrt(list.length));
  for (const i of list) {
    const rr = A.rng(A.hash(nodes[i].p)), side = lobe.mirror ? (big ? (rr() < 0.5 ? -1 : 1) : cside) : 1;
    const c = [part[0] * side, part[1], part[2]], R = [part[3], part[4], part[5]];
    const cc = [side * (part[0] + b[0] * R[0] * k), c[1] + b[1] * R[1] * k, c[2] + b[2] * R[2] * k];
    home[i] = { c, R, cc, side: lobe.mirror ? side : 0 };
    P[i * 3] = cc[0] + A.gauss(rr) * sp * R[0]; P[i * 3 + 1] = cc[1] + A.gauss(rr) * sp * R[1]; P[i * 3 + 2] = cc[2] + A.gauss(rr) * sp * R[2];
    constrain(i);
  }
}
{
  const lobeSet = new Set(lobeIdx), bE = [], F = new Float64Array(N * 3), REP = 0.15, ITER = 160;
  for (let k = 0; k < edges.length; k += 2) if (lobeSet.has(edges[k]) && lobeSet.has(edges[k + 1])) bE.push(edges[k], edges[k + 1]);
  const key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (let it = 0; it < ITER; it++) {
    const cool = 1 - it / ITER; F.fill(0);
    for (let k = 0; k < bE.length; k += 2) {
      const a = bE[k], b = bE[k + 1], same = nodes[a].zn === nodes[b].zn, ks = same ? 0.03 : 0.004, L0 = same ? 0.1 : 0.7;
      const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2], L = Math.hypot(dx, dy, dz) || 1e-6, f = ks * (L - L0) / L;
      F[a * 3] += dx * f; F[a * 3 + 1] += dy * f; F[a * 3 + 2] += dz * f; F[b * 3] -= dx * f; F[b * 3 + 1] -= dy * f; F[b * 3 + 2] -= dz * f;
    }
    const grid = new Map();
    for (const i of lobeIdx) {
      const cc = home[i].cc; F[i * 3] += (cc[0] - P[i * 3]) * 0.01; F[i * 3 + 1] += (cc[1] - P[i * 3 + 1]) * 0.01; F[i * 3 + 2] += (cc[2] - P[i * 3 + 2]) * 0.01;
      const g = key(Math.floor(P[i * 3] / REP), Math.floor(P[i * 3 + 1] / REP), Math.floor(P[i * 3 + 2] / REP));
      let c = grid.get(g); if (!c) grid.set(g, c = []); c.push(i);
    }
    for (const i of lobeIdx) {
      const gx = Math.floor(P[i * 3] / REP), gy = Math.floor(P[i * 3 + 1] / REP), gz = Math.floor(P[i * 3 + 2] / REP);
      for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) for (let az = -1; az <= 1; az++) {
        const c = grid.get(key(gx + ax, gy + ay, gz + az)); if (!c) continue;
        for (const j of c) {
          if (j <= i) continue;
          const dx = P[i * 3] - P[j * 3], dy = P[i * 3 + 1] - P[j * 3 + 1], dz = P[i * 3 + 2] - P[j * 3 + 2], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= REP * REP || d2 === 0) continue;
          const d = Math.sqrt(d2), f = (REP - d) / REP * 0.012 / d;
          F[i * 3] += dx * f; F[i * 3 + 1] += dy * f; F[i * 3 + 2] += dz * f; F[j * 3] -= dx * f; F[j * 3 + 1] -= dy * f; F[j * 3 + 2] -= dz * f;
        }
      }
    }
    const s = 0.45 + 0.55 * cool;
    for (const i of lobeIdx) {
      let fx = F[i * 3], fy = F[i * 3 + 1], fz = F[i * 3 + 2]; const m = Math.hypot(fx, fy, fz);
      if (m > 0.05) { fx *= 0.05 / m; fy *= 0.05 / m; fz *= 0.05 / m; }
      P[i * 3] += fx * s; P[i * 3 + 1] += fy * s; P[i * 3 + 2] += fz * s; constrain(i);
    }
  }
}
const months = [...new Set(spineIdx.map(i => nodes[i].mo))].sort();
const T0 = 0.07, T1 = 0.95, M = Math.max(1, months.length), seg = (T1 - T0) / M;
const spine = months.map((mo, k) => { const top = T0 + (M - 1 - k) * seg; return { key: mo, t0: +top.toFixed(4), t1: +(top + seg).toFixed(4), n: 0 }; });
{
  const mi = new Map(months.map((m, k) => [m, k])), groups = months.map(() => []);
  spineIdx.forEach(i => groups[mi.get(nodes[i].mo)].push(i));
  groups.forEach((g, k) => {
    g.sort((a, b) => nodes[a].d - nodes[b].d || nodes[a].p.localeCompare(nodes[b].p)); spine[k].n = g.length;
    g.forEach((i, j) => {
      const rr = A.rng(A.hash(nodes[i].p)), f = (j + 0.5) / g.length, t = spine[k].t1 - seg * (0.04 + 0.92 * f);
      P.set(A.PATHS.cord.around(t, 0.03 + 0.09 * Math.sqrt(rr()), j * 2.39996 + rr() * 0.6), i * 3);
    });
  });
}
{
  const byPathName = new Map();
  for (const i of nerveIdx) {
    const z = A.ZONES[nodes[i].zn], pn = z.paths[(A.hash(nodes[i].p) >>> 3) % z.paths.length];
    if (!byPathName.has(pn)) byPathName.set(pn, []); byPathName.get(pn).push(i);
  }
  for (const [pn, list] of byPathName) {
    list.sort((a, b) => nodes[a].p.localeCompare(nodes[b].p));
    list.forEach((i, j) => {
      const rr = A.rng(A.hash(nodes[i].p)), t = 0.3 + 0.66 * (j + 0.5) / list.length + (rr() - 0.5) * 0.02;
      P.set(A.PATHS[pn].around(t, 0.1 + 0.32 * Math.sqrt(rr()), rr() * 6.283), i * 3);
    });
  }
}

const plain = s => String(s || '').replace(/\[\[([^\]|]+?)(?:\\?\|([^\]]+))?\]\]/g, (m, a, b) => b || a).replace(/\*\*|`|__/g, '').replace(/\s+/g, ' ').trim();
const firstLink = s => { const m = String(s || '').match(/\[\[([^\]]+)\]\]/); return m ? resolve(m[1]) : -1; };
const fmtDay = d => { const x = new Date(d * DAY); return `${String(x.getUTCDate()).padStart(2, '0')}.${String(x.getUTCMonth() + 1).padStart(2, '0')}`; };
function tableRows(md) {
  const rows = []; let head = null;
  for (const line of md.replace(/\r\n/g, '\n').split('\n')) {
    if (!/^\s*\|/.test(line)) { head = null; continue; }
    const cells = line.trim().replace(/\\\|/g, '\u0001').replace(/^\||\|$/g, '').split('|').map(s => s.replace(/\u0001/g, '|').trim());
    if (!head) { head = cells; continue; }
    if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue;
    const o = {}; head.forEach((h, k) => { o[h] = cells[k] ?? ''; }); rows.push(o);
  }
  return rows;
}
const pains = [];
const thr = byPath.get(CFG.threads);
if (thr != null) for (const r of tableRows(texts[thr])) {
  const due = toDay(r['Due']); if (due == null || !r['Thread']) continue;
  const left = due - TODAY, name = cut(plain(r['Thread']), 70), tg = firstLink(r['Details']), node = tg >= 0 ? tg : thr;
  const nx = r['Next step'] ? cut(plain(r['Next step']), 200) : undefined, tail = nx ? ' · next: ' + cut(nx, 90) : '';
  if (left < 0) pains.push({ sev: 3, node, text: `Overdue: ${name}`, sub: `due ${fmtDay(due)}, ${-left} d ago · ${cut(plain(r['Who']), 24)}${tail}`, next: nx });
  else if (left <= 3) pains.push({ sev: 2, node, text: `Due soon: ${name}`, sub: (left ? `in ${left} d. (${fmtDay(due)})` : 'today') + tail, next: nx });
}
const cf = byPath.get(CFG.conflicts);
if (cf != null) for (const r of tableRows(texts[cf])) {
  const st = plain(r['Status']).toLowerCase(); if (!/open/.test(st) || /closed/.test(st)) continue;
  pains.push({ sev: 2, node: cf, text: `Conflicting facts №${plain(r['№'])}: ${cut(plain(r['What']), 60)}`, sub: cut('check: ' + plain(r['How to check']), 90) });
}
if (HOT.size) nodes.forEach((n, i) => {
  if (A.ZONES[n.zn].id !== 'stem') return;
  const age = TODAY - Math.max(n.upd ?? -1e9, n.mt);
  if (age > 7) pains.push({ sev: age > 14 ? 2 : 1, node: i, text: `“${n.t}” was not updated for ${age} d.`, sub: 'pinned notes are going stale' });
});
lobeIdx.filter(i => nodes[i].b >= 2).sort((a, b) => nodes[b].b - nodes[a].b).slice(0, 3)
  .forEach(i => pains.push({ sev: 1, node: i, text: `Broken links: ${nodes[i].b} in “${cut(nodes[i].t, 40)}”`, sub: 'point to notes that do not exist' }));
const orphans = lobeIdx.filter(i => deg[i] === 0);
if (orphans.length) pains.push({ sev: 1, node: -1, set: 'orphans', text: `Orphans: ${orphans.length} notes without links`, sub: 'click to highlight them in the brain' });
pains.forEach(p => {
  const o = new Set(p.node >= 0 ? nodes[p.node].o || [] : []);
  A.ORGANS.forEach((g, k) => { if (g.re.test(p.text)) o.add(k); });
  if (o.size) p.o = [...o];
});
pains.sort((a, b) => b.sev - a.sev);

const feed = [], jr = byPath.get(CFG.journal);
if (jr != null) {
  let hd = null;
  texts[jr].split('\n').forEach((line, k) => {
    const hh = line.match(/^#{2,3}\s+(20\d\d-\d\d-\d\d)/); if (hh) { hd = toDay(hh[1]); return; }
    if (/^#/.test(line)) { hd = null; return; }
    const m = line.match(/^[-*]\s+(?:(20\d\d-\d\d-\d\d)\s+[—–-]\s+)?(.*)$/); if (!m || !m[2].trim()) return;
    const d = m[1] ? toDay(m[1]) : hd; if (d == null) return;
    feed.push({ d, k, text: cut(plain(m[2]), 160), node: firstLink(m[2]) });
  });
  feed.sort((a, b) => b.d - a.d || b.k - a.k); feed.length = Math.min(feed.length, 8); feed.forEach(f => delete f.k);
}

const r3 = v => Math.round(v * 1000) / 1000;
const data = {
  v: 1, vault: VAULT_NAME, built: new Date().toISOString(), today: TODAY,
  nodes: nodes.map((n, i) => {
    const o = { t: n.t, p: n.p, zn: n.zn, d: n.d, w: n.w, x: r3(P[i * 3]), y: r3(P[i * 3 + 1]), z: r3(P[i * 3 + 2]) };
    if (n.u !== n.d) o.u = n.u; if (n.a) o.a = 1; if (n.g.length) o.g = n.g; if (n.e) o.e = n.e; if (n.b) o.b = n.b; if (n.o) o.o = n.o;
    return o;
  }),
  edges, spine, pains, feed, orphans,
  app: { name: CFG.name, short: CFG.short, brand: CFG.brand, demo: CFG.demo, personal: CFG.personal, obsidian: fs.existsSync(path.join(VAULT, '.obsidian')), home: 'Overview' },
  zones: A.ZONES.map(z => ZNAMES[z.id] || null), organs: A.ORGANS.map(({ id, name, sub, pos, color }) => ({ id, name, sub, pos, color })),
};
const css4 = ['hud4.css', 'panels4.css', 'candy.css', 'calm.css', 'astro.css', 'shell.css'].filter(f => fs.existsSync(path.join(HERE, f)))
  .map(f => fs.readFileSync(path.join(HERE, f), 'utf8')).join(String.fromCharCode(10)).replace(/<\/style/gi, '<\\/style');
const cssPal = fs.existsSync(path.join(HERE, 'palette.css')) ? String.fromCharCode(10) + fs.readFileSync(path.join(HERE, 'palette.css'), 'utf8').replace(/<\/style/gi, '<\\/style') : '';
const tpl = fs.readFileSync(path.join(HERE, 'viewer.html'), 'utf8').split('</head>')
  .join((css4 || cssPal ? '<style id="j4css">' + css4 + cssPal + '</style>' : '') + '</head>');
const three = fs.readFileSync(path.join(HERE, 'vendor', 'three.r170.bundle.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const anat = fs.readFileSync(path.join(HERE, 'anatomy.js'), 'utf8');
const UX = ['voice.js', 'palette.js', 'hud4.js', 'notes.js', 'shell.js', 'ux.js', 'gest.js'];
const i18nDict = (() => { try { const d = JSON.parse(fs.readFileSync(path.join(HERE, 'tools', 'en.json'), 'utf8')), o = {}; for (const k of Object.keys(d)) if (k.indexOf('|') < 0) o[k] = d[k]; return o; } catch (e) { return {}; } })();
const uxjs = UX.filter(f => fs.existsSync(path.join(HERE, f))).map(f => {
  let src = fs.readFileSync(path.join(HERE, f), 'utf8');
  if (f === 'i18n.js') src = src.replace('/*__I18N_DICT__*/{}', () => JSON.stringify(i18nDict).replace(/</g, '\\u003c'));
  return src;
}).join(String.fromCharCode(10)).replace(/<\/script/gi, '<\\/script');
const feats = fs.readFileSync(path.join(HERE, 'features.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const json = JSON.stringify(data).replace(/</g, '\\u003c');
const fontFace = [['latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'], ['cyrillic', 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116']]
  .map(([k, r]) => `@font-face{font-family:"Inter";font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(HERE, 'vendor', 'inter-' + k + '.woff2')).toString('base64')}) format("woff2");unicode-range:${r}}`).join('');
const html = tpl.split('/*__FONT__*/').join(fontFace).split('/*__THREE__*/').join(three).split('/*__ANATOMY__*/').join(anat).split('/*__DATA__*/null').join(json).split('/*__UX__*/').join(uxjs).split('/*__FEATURES__*/').join(feats);
writeAtomic(OUT, html);

const zc = A.ZONES.map((z, k) => `${(ZNAMES[z.id] || [z.role])[0]} ${nodes.filter(n => n.zn === k).length}`).join(' · ');
const oc = A.ORGANS.map((g, k) => `${g.name} ${nodes.filter(n => n.o && n.o.includes(k)).length}`).join(' · ');
console.log(`Note graph: ${N} notes, ${edges.length / 2} links, ${spine.length} months in the spine, ${pains.length} signals, ${(html.length / 1048576).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('Zones:  ' + zc);
console.log('Topics: ' + oc);
pains.forEach(p => console.log(`  [${'!'.repeat(p.sev)}] ${p.text}`));
console.log('→ ' + OUT);
if (argv.includes('--open')) {
  const cmd = process.platform === 'win32' ? `start "" "${OUT}"` : process.platform === 'darwin' ? `open "${OUT}"` : `xdg-open "${OUT}"`;
  require('child_process').exec(cmd);
}
