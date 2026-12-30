(function () {
'use strict';
const root = typeof document !== 'undefined' ? document.documentElement : { lang: 'en' };
const L = (ru, en) => root.lang !== 'en' ? ru : (typeof window !== 'undefined' && window.__t && window.__t.has(ru) ? window.__t(ru) : en);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function inline(s, link) {
  const keep = [], hold = h => { keep.push(h); return '\u0000' + (keep.length - 1) + '\u0000'; };
  s = s.replace(/\u0000/g, '').replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (m, t, c) => hold('<code>' + esc(c.trim()) + '</code>'));
  s = s.replace(/!\[\[([^\]]+)\]\]/g, (m, a) => hold('<span class="att">' + esc(a.split('|')[0].split('/').pop()) + '</span>'));
  s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, a, b) => { const i = link(a.split('#')[0].trim()), t = esc((b || a.split('/').pop().replace('#', ' › ')).trim()); return hold(i >= 0 ? `<a href="#" data-i="${i}">${t}</a>` : `<span class="dead" title="${esc(a)}">${t}</span>`); });
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, (m, a) => hold('<span class="att">' + esc(a || L('image', 'image')) + '</span>'));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (m, t, u) => {
    if (/^https?:\/\//i.test(u)) return hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`);
    if (/\.md(#.*)?$/i.test(u)) { let q = u.replace(/#.*$/, '').replace(/\.md$/i, ''); try { q = decodeURIComponent(q); } catch (e) {} const i = link(q); if (i >= 0) return hold(`<a href="#" data-i="${i}">${esc(t)}</a>`); }
    return hold(esc(t));
  });
  s = s.replace(/https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g, u => hold(`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))}</a>`));
  s = esc(s).replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>').replace(/(^|[^\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?!\w)/g, '$1<em>$2</em>').replace(/(^|[^\w])_(?=[^\s_])([^_]*[^\s_])_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<s>$1</s>').replace(/==(?=\S)([\s\S]*?\S)==/g, '<mark>$1</mark>').replace(/%%[\s\S]*?%%/g, '');
  for (let k = 0; k < 3 && s.includes('\u0000'); k++) s = s.replace(/\u0000(\d+)\u0000/g, (m, n) => keep[+n]);
  return s;
}
function render(src, link, depth = 0) {
  const ls = String(src).replace(/\r/g, '').split('\n'), out = [], il = s => inline(s, link);
  let i = 0;
  const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim());
  while (i < ls.length) {
    const l = ls[i]; let m;
    if (!l.trim()) { i++; continue; }
    if ((m = l.match(/^\s*(```+|~~~+)\s*(\S*)/))) { const b = []; i++; while (i < ls.length && !ls[i].trim().startsWith(m[1])) b.push(ls[i++]); i++; out.push('<pre><code>' + esc(b.join('\n')) + '</code></pre>'); continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*?)\s*#*$/))) { const n = Math.min(4, m[1].length); out.push(`<h${n + 1}>${il(m[2])}</h${n + 1}>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^\s*>/.test(l)) {
      const b = []; while (i < ls.length && /^\s*>/.test(ls[i])) b.push(ls[i++].replace(/^\s*>\s?/, ''));
      const c = b[0] && b[0].match(/^\[!([\w-]+)\][+-]?\s*(.*)$/);
      out.push(c ? `<div class="call">${c[2] ? '<b>' + il(c[2]) + '</b>' : ''}${depth < 4 ? render(b.slice(1).join('\n'), link, depth + 1) : ''}</div>` : `<blockquote>${depth < 4 ? render(b.join('\n'), link, depth + 1) : esc(b.join(' '))}</blockquote>`); continue;
    }
    if (l.includes('|') && i + 1 < ls.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(ls[i + 1])) {
      const head = cells(l); i += 2; const rows = []; while (i < ls.length && ls[i].includes('|') && ls[i].trim()) rows.push(cells(ls[i++]));
      out.push(`<div class="tw"><table><thead><tr>${head.map(c => `<th>${il(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((_, k) => `<td>${il(r[k] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
    }
    const LI = /^(\s*)([-*+]|\d{1,4}[.)])\s+(.*)$/;
    if (LI.test(l)) {
      const st = [];
      while (i < ls.length) {
        m = ls[i].match(LI);
        if (!m) { if (ls[i].trim() && /^\s{2,}/.test(ls[i]) && st.length) { out.push(' ' + il(ls[i].trim())); i++; continue; } break; }
        const ind = m[1].replace(/\t/g, '    ').length, tag = /\d/.test(m[2]) ? 'ol' : 'ul', x = m[3].match(/^\[([ xX])\]\s+(.*)$/);
        while (st.length && ind < st[st.length - 1].ind) out.push('</li></' + st.pop().tag + '>');
        if (!st.length || ind > st[st.length - 1].ind + 1) { out.push(`<${tag}${tag === 'ol' ? ` start="${parseInt(m[2], 10)}"` : ''}>`); st.push({ ind, tag }); } else out.push('</li>');
        out.push(x ? `<li class="task${x[1] !== ' ' ? ' done' : ''}"><i aria-label="${x[1] !== ' ' ? L('done', 'done') : L('open', 'open')}"></i>${il(x[2])}` : `<li>${il(m[3])}`); i++;
      }
      while (st.length) out.push('</li></' + st.pop().tag + '>');
      continue;
    }
    const p = []; while (i < ls.length && ls[i].trim() && !/^\s*(#{1,6}\s|>|```|~~~)/.test(ls[i]) && !LI.test(ls[i])) { p.push(ls[i++]); if (i + 1 < ls.length && ls[i].includes('|') && /^\s*\|?\s*:?-{2,}/.test(ls[i + 1])) break; }
    if (p.length) out.push('<p>' + p.map(il).join('<br>') + '</p>'); else { out.push('<p>' + il(ls[i]) + '</p>'); i++; }
  }
  return out.join('');
}
if (typeof module !== 'undefined' && module.exports) { module.exports = { render, inline }; return; }

function boot() {
  const NV = window.__nerve, UI = window.__nerveUI; if (!NV || !UI || window.__nerveNotes) return;
  const { nodes, D } = NV, api = UI.api, norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е');
  const upd = n => n.u || n.d, zone = NV.areas ? NV.areas() : [], zName = {}, zHex = {}; for (const a of zone) { zName[a.zone] = a.name; zHex[a.zone] = a.color; }
  const byName = new Map(), byPath = new Map(); nodes.forEach((n, i) => { byPath.set(norm(n.p.replace(/\.md$/i, '')), i); const k = norm(n.p.split('/').pop().replace(/\.md$/i, '')); if (!byName.has(k)) byName.set(k, i); });
  const linkOf = t => { const k = norm(t).replace(/\\/g, '/').replace(/\.md$/, ''); return byPath.get(k) ?? byName.get(k.split('/').pop()) ?? -1; };
  const bare = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, '');
  const hay = nodes.map(n => norm(n.t + '\n' + n.p + '\n' + (n.g || []).join(' ') + '\n' + (n.e || '')));
  const pins = { get() { try { return JSON.parse(localStorage.getItem('j5pins') || '[]'); } catch (e) { return []; } }, flip(p) { const a = this.get(), k = a.indexOf(p); k < 0 ? a.unshift(p) : a.splice(k, 1); try { localStorage.setItem('j5pins', JSON.stringify(a.slice(0, 40))); } catch (e) {} return k < 0; } };

  const el = document.createElement('section'); el.id = 'j5view'; el.hidden = true;
  el.innerHTML = `<div class="nl"><div class="nq"><input id="j5q" type="text" autocomplete="off" spellcheck="false" role="combobox" aria-controls="j5list" aria-expanded="true"><button type="button" id="j5area" hidden></button></div><div id="j5list" role="listbox" tabindex="-1"></div></div>
    <article class="nr" tabindex="-1"></article><aside class="nb"></aside>`;
  document.body.appendChild(el);
  const q = el.querySelector('#j5q'), list = el.querySelector('#j5list'), read = el.querySelector('.nr'), back = el.querySelector('.nb'), areaBtn = el.querySelector('#j5area');
  const file = D.app && D.app.obsidian === false && window.nerve && window.nerve.openNote;
  let cur = -1, rows = [], area = null, seq = 0, shown = 0, trail = [];
  const PAGE = 120;

  const dayName = d => { const k = D.today - d; if (k <= 0) return L('Today', 'Today'); if (k === 1) return L('Yesterday', 'Yesterday'); if (k < 7) return L('This week', 'This week'); if (k < 31) return L('This month', 'This month');
    return new Date(d * 864e5).toLocaleDateString(L('en-US', 'en-US'), { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/\s+$/, ''); };
  function find() {
    const toks = norm(q.value).split(/\s+/).filter(Boolean), out = [];
    for (let i = 0; i < nodes.length; i++) {
      if (area != null && nodes[i].zn !== area) continue;
      if (!toks.length) { out.push([upd(nodes[i]), i]); continue; }
      const t = norm(nodes[i].t); let s = 0;
      for (const k of toks) { if (t.startsWith(k)) s += 6; else if (t.includes(k)) s += 4; else if (hay[i].includes(k)) s += 1; else { s = -1; break; } }
      if (s > 0) out.push([s * 1e6 + upd(nodes[i]), i]);
    }
    rows = out.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[1]);
    if (!toks.length && area == null) { const p = pins.get().map(x => nodes.findIndex(n => n.p === x)).filter(i => i >= 0); if (p.length) { rows = p.concat(rows.filter(i => !p.includes(i))); rows.pinned = p.length; } }
  }
  const row = i => { const n = nodes[i]; return `<button type="button" class="ni${i === cur ? ' on' : ''}" role="option" aria-selected="${i === cur}" id="j5n${i}" data-i="${i}" tabindex="-1"><i style="background:${zHex[n.zn] || '#888'}"></i><span><b>${esc(n.t)}</b><small>${esc((n.e || '').slice(0, 110) || zName[n.zn] || '')}</small></span></button>`; };
  function chunk() {
    let html = '', last = chunk.last; const pinned = rows.pinned || 0, flat = !!q.value.trim();
    for (const end = Math.min(rows.length, shown + PAGE); shown < end; shown++) {
      const g = flat ? '' : shown < pinned ? L('Pinned', 'Pinned') : dayName(upd(nodes[rows[shown]]));
      if (g && g !== last) { html += `<h3>${esc(g)}</h3>`; last = g; }
      html += row(rows[shown]);
    }
    chunk.last = last; list.insertAdjacentHTML('beforeend', html);
  }
  function paintList() {
    find(); shown = 0; chunk.last = ''; list.innerHTML = '';
    if (!rows.length) list.innerHTML = `<p class="em">${esc(L('Nothing found. Check the word or clear the area filter.', 'Nothing found. Check the word or clear the area filter.'))}</p>`; else chunk();
    list.scrollTop = 0; areaBtn.hidden = area == null; if (area != null) { areaBtn.innerHTML = `${esc(zName[area] || '')}<span aria-hidden="true">×</span>`; areaBtn.title = L('Clear filter', 'Clear filter'); }
    q.placeholder = L(`Search ${nodes.length} notes`, `Search ${nodes.length.toLocaleString('en-US')} notes`); q.setAttribute('aria-label', q.placeholder);
  }
  list.addEventListener('scroll', () => { if (shown < rows.length && list.scrollTop + list.clientHeight > list.scrollHeight - 600) chunk(); }, { passive: true });
  function mark() {
    for (const b of list.querySelectorAll('.ni.on')) { b.classList.remove('on'); b.setAttribute('aria-selected', 'false'); }
    const k = rows.indexOf(cur); while (k >= shown && shown < rows.length) chunk();
    const b = document.getElementById('j5n' + cur); if (b) { b.classList.add('on'); b.setAttribute('aria-selected', 'true'); b.scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', b.id); }
  }

  const when = ms => new Date(ms).toLocaleDateString(L('en-US', 'en-US'), { day: 'numeric', month: 'long', year: 'numeric' });
  async function open(i, noTrail) {
    if (!(i >= 0 && i < nodes.length)) return;
    if (!noTrail && cur >= 0 && cur !== i) trail.push(cur);
    cur = i; const my = ++seq, n = nodes[i]; mark();
    const inn = NV.ins ? [...new Set(NV.ins[i])].filter(j => j !== i) : [], out = NV.outs ? [...new Set(NV.outs[i])].filter(j => j !== i) : [];
    const refs = inn.slice().sort((a, b) => upd(nodes[b]) - upd(nodes[a]));
    const item = (j, line) => `<button type="button" class="bl" data-i="${j}"><b>${esc(nodes[j].t)}</b>${line ? `<small>${esc(line)}</small>` : ''}</button>`;
    const side = m => { back.innerHTML = (refs.length ? `<h3>${L('Linked from', 'Linked from')}<span>${refs.length}</span></h3>` + refs.slice(0, 40).map(j => item(j, m[nodes[j].p])).join('') : `<h3>${L('Linked from', 'Linked from')}</h3><p class="em">${L('Nothing yet. Add a [[link]] in another note.', 'Nothing yet. Add a [[link]] in another note.')}</p>`)
      + (out.length ? `<h3>${L('Links to', 'Links to')}<span>${out.length}</span></h3>` + out.slice(0, 40).map(j => item(j, '')).join('') : ''); };
    side({});
    const pin = pins.get().includes(n.p), act = (id, t) => `<button type="button" data-act="${id}">${t}</button>`;
    const head = ms => `<div class="na">${trail.length ? act('back', L('Back', 'Back')) : ''}<span class="sp"></span>${act('map', L('Show on map', 'Show on map'))}${act('copy', L('Copy link', 'Copy link'))}${act('pin', pin ? L('Unpin', 'Unpin') : L('Pin', 'Pin'))}<a class="pri" href="obsidian://open?vault=${encodeURIComponent(D.vault)}&file=${encodeURIComponent(n.p.replace(/\.md$/i, ''))}" data-p="${esc(n.p)}">${file ? L('Open file', 'Open file') : L('Open in Obsidian', 'Open in Obsidian')}</a></div>
      <header><h1>${esc(n.t)}</h1><p><i style="background:${zHex[n.zn] || '#888'}"></i>${esc(zName[n.zn] || '')}<span>${esc(ms ? L('edited ', 'edited ') + when(ms) : when(upd(n) * 864e5))}</span><span>${(n.w || 0).toLocaleString(L('en-US', 'en-US'))} ${L('words', 'words')}</span></p>${(n.g || []).length ? `<div class="tg">${n.g.map(t => `<button type="button" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>` : ''}</header>`;
    read.innerHTML = head(0) + `<div class="md wait"><p>${esc(n.e || '')}</p></div>`; read.scrollTop = 0;
    let r; try { r = await api('/api/note?p=' + encodeURIComponent(n.p)); } catch (e) { if (my === seq) read.querySelector('.md').innerHTML = `<p class="em">${esc(L('Could not read the file: ', 'Could not read the file: ') + e.message)}</p>`; return; }
    if (my !== seq) return;
    const same = r.text.replace(/^\s*#\s+(.*)\n?/, (m, t) => bare(t) === bare(n.t) ? '' : m);
    const big = same.length > 300000; read.innerHTML = head(r.mtime) + `<div class="md">${render(big ? same.slice(0, 300000) : same, linkOf) || `<p class="em">${L('This note is empty.', 'This note is empty.')}</p>`}${big ? `<p class="em">${L('Only the beginning is shown. Open the full note in your editor.', 'Only the beginning is shown. Open the full note in your editor.')}</p>` : ''}</div>`;
    if (refs.length) { try { const m = await api('/api/note/mentions', { p: n.p, from: refs.slice(0, 40).map(j => nodes[j].p) }); if (my === seq) side(m); } catch (e) {} }
  }
  const goBack = () => { const i = trail.pop(); if (i != null) open(i, true); };
  async function act(k, b) {
    const n = nodes[cur]; if (!n) return;
    if (k === 'back') goBack();
    else if (k === 'map') { const i = cur; window.__nerveShell.view('map'); setTimeout(() => NV.select(i, true), 60); }
    else if (k === 'copy') { try { await navigator.clipboard.writeText('[[' + n.p.split('/').pop().replace(/\.md$/i, '') + ']]'); UI.toast(L('Link copied', 'Link copied'), null, null, 2000); } catch (e) { UI.toast(L('The clipboard is unavailable', 'Clipboard is not available'), null, null, 3000); } }
    else if (k === 'pin') { const on = pins.flip(n.p); b.textContent = on ? L('Unpin', 'Unpin') : L('Pin', 'Pin'); paintList(); mark(); }
  }
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (a) { act(a.dataset.act, a); return; }
    const t = e.target.closest('[data-tag]'); if (t) { q.value = t.dataset.tag; paintList(); mark(); q.focus(); return; }
    const l = e.target.closest('[data-i]'); if (l) { e.preventDefault(); open(+l.dataset.i); }
  });
  areaBtn.onclick = () => { area = null; paintList(); mark(); q.focus(); };
  q.addEventListener('input', () => { paintList(); mark(); });
  el.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (e.target.closest('.nr,.nb') && !e.target.closest('button')) return;
      e.preventDefault(); if (!rows.length) return; const k = rows.indexOf(cur), n = k < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, k + (e.key === 'ArrowDown' ? 1 : -1))); open(rows[n], true);
    } else if (e.key === 'Enter' && e.target === q) { e.preventDefault(); if (rows.indexOf(cur) < 0 && rows.length) open(rows[0]); read.focus(); }
    else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goBack(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (q.value) { q.value = ''; paintList(); mark(); q.focus(); } else window.__nerveShell.view('map'); }
  });
  new MutationObserver(() => { if (!el.hidden) { paintList(); if (cur >= 0) open(cur, true); } }).observe(root, { attributes: true, attributeFilter: ['lang'] });

  function search(text, n) {
    const toks = norm(text).split(/\s+/).filter(Boolean), out = []; if (!toks.length) return out;
    for (let i = 0; i < nodes.length; i++) { const t = norm(nodes[i].t); let s = 0; for (const k of toks) { const p = t.indexOf(k); if (p === 0) s += 6; else if (p > 0) s += /[^\p{L}\p{N}]/u.test(t[p - 1]) ? 5 : 3; else if (hay[i].includes(k)) s += 1; else { s = -1; break; } } if (s > 0) out.push([s * 1e6 + upd(nodes[i]), i]); }
    return out.sort((a, b) => b[0] - a[0]).slice(0, n).map(([, i]) => ({ i, title: nodes[i].t, sub: zName[nodes[i].zn] || '', color: zHex[nodes[i].zn] || '#888' }));
  }
  function ask(text) { window.__nerveShell.view('map'); UI.openAsk(true); const i = document.getElementById('askq'), f = document.getElementById('askf'); if (i && f) { i.value = text; f.requestSubmit(); } }

  window.__nerveNotes = { search, ask,
    show(i) { el.hidden = false; paintList(); if (i != null && i >= 0) open(i); else if (NV.sel && NV.sel() >= 0) open(NV.sel()); else if (cur < 0 && rows.length) open(rows[rows.pinned ? rows.pinned : 0] ?? rows[0]); else mark(); if (!matchMedia('(pointer:coarse)').matches) q.focus(); },
    hide() { el.hidden = true; }, open, area(name) { const z = zone.find(a => a.name === name); area = z && area !== z.zone ? z.zone : null; paintList(); mark(); }, current: () => cur, render,
  };
}
if (window.__nerveUI) boot(); else addEventListener('nerve-ui', boot);
})();
