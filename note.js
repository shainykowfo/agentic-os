'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib.js');

const MAX = 2 * 1024 * 1024, FROM = 40, CUT = 220;

function load(p) {
  const rel = L.safeRel(p), full = path.join(L.VAULT, rel);
  let st; try { st = fs.statSync(full); } catch (e) { const x = new Error('note not found'); x.code = 404; throw x; }
  if (st.size > MAX) { const x = new Error('the note is larger than 2 MB, open it in your editor'); x.code = 413; throw x; }
  return { rel, st, src: fs.readFileSync(full, 'utf8') };
}

function read(p) {
  const { rel, st, src } = load(p), [fm, text] = L.frontmatter(src);
  return { p: rel, text, props: fm, mtime: st.mtimeMs, size: st.size };
}

function lineOf(text, name) {
  const want = name.toLowerCase();
  for (const raw of text.split(/\r?\n/)) {
    let hit = false;
    for (const m of raw.matchAll(/\[\[([^\]|#]+)[^\]]*\]\]/g)) if (m[1].trim().split('/').pop().toLowerCase() === want) hit = true;
    for (const m of raw.matchAll(/\]\(([^)]+?)\.md(?:#[^)]*)?\)/g)) { let q = m[1]; try { q = decodeURIComponent(q); } catch (e) {} if (q.split('/').pop().toLowerCase() === want) hit = true; }
    if (!hit) continue;
    const line = raw.replace(/^[\s>#*+-]+(\[[ xX]\]\s*)?/, '').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (m, a) => a.split('/').pop()).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]{1,3}/g, '').trim();
    return line.length > CUT ? line.slice(0, CUT - 1).replace(/\s+\S*$/, '') + '…' : line;
  }
  return '';
}

function mentions({ p, from } = {}) {
  const name = path.posix.basename(L.safeRel(p)).replace(/\.md$/i, ''), out = {};
  for (const f of (Array.isArray(from) ? from : []).slice(0, FROM)) {
    try { const n = load(f); out[n.rel] = lineOf(n.src, name); } catch (e) {}
  }
  return out;
}

module.exports = { read, mentions, lineOf };
