'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), v8 = require('v8');
const L = require('./lib.js');
const { VAULT, CACHE, DAY, SKIP_NAMES, skipped, safeRel, authorOf, frontmatter, writeAtomic, appendJsonl, readJsonl, redact, SOURCES, srcOf, today, dayOf } = L;

const CACHE_V = 'ix-4', CACHE_FILE = path.join(CACHE, 'index.bin');
const { gardenSkip: GARDEN_SKIP, hotPaths: HOT, logPaths: LOGS } = require('./config.js');

const STOP = new Set('и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это the a an and or of to in on for is are was be with as at by it this that from not но лишь также если md agent author tags created updated'.split(' '));
function stem(w) {
  if (/^[a-z]/.test(w)) { w = w.replace(/(ing|ed|es|s|e)$/, ''); return w.length > 6 ? w.slice(0, 6) : w; }
  return w.length > 5 ? w.slice(0, 5) : w;
}
let surface = new Map();
function toks(s, keepSurface) {
  const out = [];
  for (const m of String(s).toLowerCase().replace(/ё/g, 'е').matchAll(/[\p{L}\p{N}]{2,}/gu)) {
    const w = m[0]; if (STOP.has(w) || /^\d+$/.test(w)) continue;
    const st = stem(w); out.push(st);
    if (keepSurface && w.length > 3) { let e = surface.get(st); if (!e) surface.set(st, e = new Map()); e.set(w, (e.get(w) || 0) + 1); }
  }
  return out;
}
const word = st => { const e = surface.get(st); if (!e) return st; let b = st, n = 0; for (const [w, c] of e) if (c > n) { b = w; n = c; } return b; };

function walk(dir, rel, out) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of list) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (SKIP_NAMES.has(e.name) || skipped(r)) continue;
    if (e.isDirectory()) walk(path.join(dir, e.name), r, out); else if (/\.md$/i.test(e.name)) out.push(r);
  }
  return out;
}
const toDay = v => { const m = String(v || '').match(/(20\d\d)-(\d\d)-(\d\d)/); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : null; };
function chunksOf(body) {
  const out = []; let head = '', buf = '';
  const push = () => { const t = buf.trim(); if (t.length > 30) out.push({ h: head, text: t }); buf = ''; };
  for (const para of body.replace(/```[\s\S]*?```/g, ' ').split(/\n\s*\n/)) {
    const hm = para.match(/^(#{1,4})\s+(.+)$/m);
    if (hm && para.trim().startsWith('#')) { push(); head = hm[2].trim(); const rest = para.replace(/^#{1,4}\s+.+$/m, '').trim(); if (rest) buf = rest; continue; }
    if (buf.length + para.length > 900) push();
    buf += (buf ? '\n\n' : '') + para.trim();
  }
  push(); return out;
}
const hashOf = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

let memo = new Map();
function fmWeight(fm) {
  let w = 1; const s = String(fm.status || '').toLowerCase(), c = String(fm.confidence || '').toLowerCase(), t = String(fm.type || '').toLowerCase();
  if (/^(archived|archive|obsolete|устарел|архив|deprecated)/.test(s)) w *= 0.4; else if (/^(draft|черновик|stale)/.test(s)) w *= 0.8;
  if (/^(low|низк)/.test(c)) w *= 0.8; else if (/^(high|высок)/.test(c)) w *= 1.1;
  if (/^(log|journal|лог|журнал)/.test(t)) w *= 0.8;
  return w;
}
function parseNote(rel, src, st) {
  const [fm, body] = frontmatter(src), t = path.posix.basename(rel).replace(/\.md$/i, '');
  const d = toDay(fm.created) ?? toDay(fm.date) ?? toDay(t) ?? dayOf(st.mtimeMs);
  const u = Math.max(d, toDay(fm.updated) ?? d, dayOf(st.mtimeMs)), au = authorOf(fm);
  const keep = !GARDEN_SKIP.test(rel), tt = toks(t, keep);
  const n = { p: rel, t, d: Math.min(d, today()), u: Math.min(u, today()), au, a: au === 'me' ? 0 : 1, src: srcOf(rel), tf: new Map(), w: fmWeight(fm), sm: String(fm.summary || '').slice(0, 300) };
  n.links = [...body.matchAll(/\[\[([^\]\n|#^]+)/g)].map(x => x[1].trim().toLowerCase().split('/').pop());
  n.words = (body.match(/[\p{L}\p{N}]+/gu) || []).length;
  n.ch = chunksOf(body).map((c, k) => {
    const ts = toks((c.h ? c.h + ' ' : '') + c.text, keep).concat(tt, tt), tf = new Map();
    for (const x of ts) { tf.set(x, (tf.get(x) || 0) + 1); n.tf.set(x, (n.tf.get(x) || 0) + 1); }
    return { id: rel + '#' + k, h: c.h, text: c.text, hash: hashOf(c.text), tf, len: ts.length };
  });
  return n;
}
function readNote(rel) {
  const full = path.join(VAULT, rel); let st; try { st = fs.statSync(full); } catch (e) { return null; }
  const m = memo.get(rel); if (m && m.mt === st.mtimeMs && m.sz === st.size) return m.n;
  let src; try { src = fs.readFileSync(full, 'utf8'); } catch (e) { return null; }
  const n = parseNote(rel, src, st); memo.set(rel, { mt: st.mtimeMs, sz: st.size, n }); return n;
}

function loadCache() {
  try {
    const o = v8.deserialize(fs.readFileSync(CACHE_FILE));
    if (o.v !== CACHE_V || o.vault !== VAULT) return false;
    memo = o.memo; surface = o.surface; return true;
  } catch (e) { return false; }
}
function saveCache() { try { writeAtomic(CACHE_FILE, v8.serialize({ v: CACHE_V, vault: VAULT, memo, surface })); } catch (e) { L.log('index cache not written:', e.message); } }

let IX = null;
function buildIndex() {
  const t0 = Date.now(), notes = [], chunks = [], post = new Map(), byId = new Map(), live = new Set();
  let reread = 0;
  for (const rel of walk(VAULT, '', [])) {
    const had = memo.get(rel), n = readNote(rel); if (!n) continue; live.add(rel);
    if (!had || had.n !== n) reread++;
    const ni = notes.length; notes.push(n);
    for (const c of n.ch) {
      const ci = chunks.length; c.ni = ni; chunks.push(c); byId.set(c.id, ci);
      for (const x of c.tf.keys()) { let a = post.get(x); if (!a) post.set(x, a = []); a.push(ci); }
    }
  }
  for (const k of memo.keys()) if (!live.has(k)) memo.delete(k);
  const avg = chunks.reduce((s, c) => s + c.len, 0) / Math.max(1, chunks.length);
  IX = { notes, chunks, post, byId, avg, byPath: new Map(notes.map((n, i) => [n.p, i])), at: Date.now() };
  if (reread) saveCache();
  return { notes: notes.length, chunks: chunks.length, reread, ms: Date.now() - t0 };
}

function retrieve({ q = '', src, author = 'all', from = null, to = null, k = 8, pre = null } = {}) {
  if (!IX) buildIndex();
  k = Math.max(1, Math.min(16, +k || 8));
  const qt = [...new Set(toks(q))].filter(x => IX.post.has(x));
  const allow = new Set(Array.isArray(src) && src.length ? src : SOURCES.filter(s => s.id !== 'archive').map(s => s.id));
  const N = IX.chunks.length, T = today(), sc = new Map(), perSrc = {};
  const okAuthor = n => author === 'all' || (author === 'me' ? n.au === 'me' : author === 'agent' ? n.au !== 'me' : n.au === author);
  const prefs = Array.isArray(pre) && pre.length ? pre.map(String) : null;
  const okNote = n => allow.has(n.src) && (!prefs || prefs.some(x => n.p.startsWith(x))) && okAuthor(n) && (from == null || n.u >= from) && (to == null || n.d <= to);
  for (const x of qt) {
    const list = IX.post.get(x), idf = Math.log(1 + (N - list.length + 0.5) / (list.length + 0.5));
    for (const ci of list) {
      const c = IX.chunks[ci], n = IX.notes[c.ni]; if (!okNote(n)) continue;
      const f = c.tf.get(x), v = idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * c.len / IX.avg));
      const e = sc.get(ci); if (e) { e.s += v; e.hit++; } else sc.set(ci, { s: v, hit: 1 });
    }
  }
  const scored = [];
  for (const [ci, e] of sc) {
    const c = IX.chunks[ci], n = IX.notes[c.ni];
    let w = e.s * (0.6 + 0.4 * e.hit / Math.max(1, qt.length)) * (1 + 0.25 * Math.exp(-(T - n.u) / 45));
    if (HOT.test(n.p)) w *= 1.5; if (n.src === 'archive') w *= 0.6; if (LOGS.test(n.p)) w *= 0.7; w *= n.w || 1;
    scored.push([w, ci]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const perNote = new Map(), out = [];
  for (const [w, ci] of scored) {
    const c = IX.chunks[ci], n = IX.notes[c.ni];
    perSrc[n.src] = (perSrc[n.src] || 0) + 1;
    if (out.length >= k || (perNote.get(c.ni) || 0) >= 2) continue;
    perNote.set(c.ni, (perNote.get(c.ni) || 0) + 1);
    const [text, red] = redact(c.text);
    out.push({ id: c.id, hash: c.hash, p: n.p, t: n.t, h: c.h, text, red, s: +w.toFixed(3), src: n.src, d: n.d, u: n.u, a: n.a, au: n.au });
  }
  const top = out.length ? out[0].s : 1; out.forEach(o => { o.r = +(o.s / top).toFixed(3); });
  return { q, terms: qt.map(word), found: scored.length, perSrc, passages: out };
}

function contextOf(items) {
  if (!IX) buildIndex();
  const out = [], stale = [];
  for (const it of (items || []).slice(0, 16)) {
    const id = typeof it === 'string' ? it : it && it.id, ci = IX.byId.get(id);
    if (ci == null || !it || typeof it !== 'object' || IX.chunks[ci].hash !== it.hash) { stale.push(id); continue; }
    const c = IX.chunks[ci], n = IX.notes[c.ni];
    out.push({ k: out.length + 1, id: c.id, p: n.p, t: n.t, h: c.h, text: redact(c.text)[0] });
  }
  if (stale.length) throw new Error('the fragments changed after a rebuild — press “Search” again');
  return out;
}

let GARDEN = null;
function pairId(kind, a, b) { return kind + ':' + crypto.createHash('sha1').update([a, b].sort().join('\n')).digest('hex').slice(0, 12); }
function garden() {
  if (!IX) buildIndex();
  const t0 = Date.now(), notes = IX.notes, decided = new Map(readJsonl('decisions.jsonl').map(d => [d.id, d.verdict]));
  const el = []; notes.forEach((n, i) => { if (!GARDEN_SKIP.test(n.p) && n.words >= 40) el.push(i); });
  const df = new Map(); for (const i of el) for (const x of notes[i].tf.keys()) df.set(x, (df.get(x) || 0) + 1);
  const NE = el.length, cap = Math.max(6, NE * 0.06), vec = new Map(), inv = new Map();
  for (const i of el) {
    const v = []; for (const [x, f] of notes[i].tf) { const d = df.get(x); if (d < 2 || d > cap || x.length < 3) continue; v.push([x, (1 + Math.log(f)) * Math.log(NE / d)]); }
    v.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); v.length = Math.min(v.length, 36);
    const nn = Math.hypot(...v.map(e => e[1])) || 1; const m = new Map(v.map(([x, w]) => [x, w / nn])); vec.set(i, m);
    for (const [x, w] of m) { let a = inv.get(x); if (!a) inv.set(x, a = []); a.push([i, w]); }
  }
  const nameIx = new Map(); notes.forEach((n, i) => { const k = n.t.toLowerCase(); if (!nameIx.has(k)) nameIx.set(k, i); });
  const linked = new Set(), degree = new Array(notes.length).fill(0);
  notes.forEach((n, i) => n.links.forEach(l => { const j = nameIx.get(l); if (j != null && j !== i) { linked.add(i + ':' + j); linked.add(j + ':' + i); degree[i]++; degree[j]++; } }));
  const props = [], perNote = new Map();
  for (const i of el) {
    const acc = new Map(), vi = vec.get(i);
    for (const [x, w] of vi) for (const [j, w2] of inv.get(x)) if (j > i) acc.set(j, (acc.get(j) || 0) + w * w2);
    for (const [j, cos] of acc) {
      if (cos < 0.3) continue;
      const A = notes[i], B = notes[j], dup = cos >= 0.8 || (A.t.toLowerCase() === B.t.toLowerCase() && cos >= 0.45);
      if (!dup && linked.has(i + ':' + j)) continue;
      const kind = dup ? 'dup' : 'link', id = pairId(kind, A.p, B.p); if (decided.has(id)) continue;
      const vj = vec.get(j), shared = [...vi].filter(([x]) => vj.has(x)).map(([x, w]) => [x, w * vj.get(x)]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => word(e[0]));
      const orphan = degree[i] === 0 || degree[j] === 0;
      const ja = A.au === 'agent', jb = B.au === 'agent';
      const into = ja !== jb ? (ja ? i : j) : (A.u >= B.u ? i : j), other = into === i ? j : i;
      props.push({ id, kind, s: +(cos + (orphan ? 0.08 : 0)).toFixed(3), cos: +cos.toFixed(3), a: notes[into].p, b: notes[other].p, at: notes[into].t, bt: notes[other].t, shared, orphan: orphan ? 1 : 0, me: !ja && !jb ? 1 : 0 });
    }
  }
  props.sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1));
  const out = [];
  for (const p of props) {
    const ka = perNote.get(p.a) || 0, kb = perNote.get(p.b) || 0; if (ka >= 2 || kb >= 2) continue;
    perNote.set(p.a, ka + 1); perNote.set(p.b, kb + 1); out.push(p);
    if (out.filter(x => x.kind === p.kind).length > (p.kind === 'dup' ? 30 : 80)) out.pop();
  }
  const runs = readJsonl('runs.jsonl'), run = { ts: new Date().toISOString(), run: (runs.length ? runs[runs.length - 1].run : 0) + 1, schema: 'links-v1', scanned: NE, total: notes.length, links: out.filter(x => x.kind === 'link').length, dups: out.filter(x => x.kind === 'dup').length, ms: Date.now() - t0 };
  const last = runs[runs.length - 1];
  if (!last || last.links !== run.links || last.dups !== run.dups || last.scanned !== run.scanned) appendJsonl('runs.jsonl', run); else run.run = last.run;
  const dec = [...decided.values()];
  GARDEN = { run, proposals: out, decided: { accept: dec.filter(v => v === 'accept').length, reject: dec.filter(v => v === 'reject').length } };
  try { writeAtomic(path.join(CACHE, 'garden.json'), JSON.stringify(GARDEN)); } catch (e) {}
  return GARDEN;
}
function linkText(rel) {
  const t = path.posix.basename(rel).replace(/\.md$/i, '');
  const same = IX ? IX.notes.filter(n => n.t.toLowerCase() === t.toLowerCase()).length : 1;
  return same > 1 ? rel.replace(/\.md$/i, '') : t;
}
function addLinkBlock(src, item) {
  const body = src.replace(/\s+$/, ''), eol = /\r\n/.test(src) ? '\r\n' : '\n';
  const lines = body.split('\n'), starts = []; let off = 0;
  for (const l of lines) { starts.push(off); off += l.length + 1; }
  const key = item.match(/\[\[[^\]]+\]\]/)[0], ln = k => lines[k].replace(/\r$/, '');
  let h = -1; for (let k = lines.length - 1; k >= 0; k--) if (/^>\s*\[!agent\]\s*Links/i.test(ln(k))) { h = k; break; }
  if (h >= 0) {
    let e = h + 1; while (e < lines.length && /^>/.test(ln(e))) { if (ln(e).includes(key)) return src; e++; }
    if (e === lines.length) return body + eol + item + eol;
    return src.slice(0, starts[e]) + item + eol + src.slice(starts[e]);
  }
  return body + eol + eol + '> [!agent] Links' + eol + item + eol;
}
function decide({ id, verdict, into }) {
  if (!GARDEN) garden();
  const p = GARDEN.proposals.find(x => x.id === id); if (!p) throw new Error('the suggestion is outdated — refresh the garden');
  if (!['accept', 'reject'].includes(verdict)) throw new Error('verdict?');
  let wrote = null;
  if (verdict === 'accept' && p.kind === 'link') {
    if (p.me && !into) return { ask: 1, a: p.a, b: p.b };
    const toA = !into || into === p.a, target = toA ? p.a : p.b, other = toA ? p.b : p.a;
    if (into && into !== p.a && into !== p.b) throw new Error('into?');
    const full = path.join(VAULT, safeRel(target)), src = fs.readFileSync(full, 'utf8');
    const out = addLinkBlock(src, `> - [[${linkText(other)}]] — shared: ${p.shared.slice(0, 4).join(', ')}`);
    if (out !== src) writeAtomic(full, out);
    wrote = target;
  }
  appendJsonl('decisions.jsonl', { ts: new Date().toISOString(), id, kind: p.kind, a: p.a, b: p.b, verdict, run: GARDEN.run.run, schema: GARDEN.run.schema, wrote });
  GARDEN.proposals = GARDEN.proposals.filter(x => x.id !== id); GARDEN.decided[verdict]++;
  return { ok: 1, wrote };
}

function meta() {
  if (!IX) buildIndex();
  const c = {}; IX.notes.forEach(n => { c[n.src] = (c[n.src] || 0) + 1; });
  return { v: 3, sources: SOURCES.map(s => ({ id: s.id, name: s.name, n: c[s.id] || 0, on: s.id !== 'archive' })), notes: IX.notes.length, chunks: IX.chunks.length, asks: readJsonl('asks.jsonl').slice(-8).reverse().map(a => ({ ts: a.ts, q: a.q, ok: a.ok })) };
}
const titles = () => (IX ? IX.notes.map(n => n.t.toLowerCase()) : []);
const authorOfPath = rel => { if (!IX) buildIndex(); const i = IX.byPath.get(rel); return i == null ? null : IX.notes[i].au; };
const maxMtime = () => { let m = 0; for (const v of memo.values()) if (v.mt > m) m = v.mt; return m; };

module.exports = { dumpChunks: () => { if (!IX) buildIndex(); return IX.chunks.map(c => ({ id: c.id, hash: c.hash, h: c.h, text: c.text, src: IX.notes[c.ni].src })); }, loadCache, buildIndex, retrieve, contextOf, garden, getGarden: () => GARDEN || garden(), decide, meta, titles, authorOfPath, maxMtime, addLinkBlock, toks };
