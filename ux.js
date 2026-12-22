(function () {
'use strict';
function boot() {
const NV = window.__nerve, UI = window.__nerveUI; if (!NV || !UI) return;
const { api, toast, h, store, openAsk, openTrading, openMiss, openTab } = UI;
const { nodes, O, D, esc } = NV;
const $ = s => document.querySelector(s);
const obs = p => `obsidian://open?vault=${encodeURIComponent(D.vault)}&file=${encodeURIComponent(String(p).replace(/\.md$/i, ''))}`;
const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 15 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };

const css = document.createElement('style'); css.textContent = `
@keyframes uxIn{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
@keyframes uxSide{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}
#ask.show,#trd.show,#card.show{animation:uxSide 200ms cubic-bezier(.2,.9,.3,1.05)}
#left.show{animation:uxIn 200ms cubic-bezier(.2,.9,.3,1.05)}
.uxm{position:fixed;inset:0;z-index:22;background:rgba(0,0,0,.62);display:none;justify-content:center;padding:16px;overflow:auto}
.uxm.show{display:flex}
.uxm>.box{background:var(--surface);border-radius:var(--r-card);width:100%;max-width:640px;align-self:flex-start;margin-top:12vh;animation:uxIn 200ms cubic-bezier(.2,.9,.3,1.05);overflow:hidden}
#tdy>.box{max-width:760px;margin-top:6vh;padding:0 0 18px}
#pal input{width:100%;background:transparent;border:0;border-bottom:1px solid var(--raised);padding:16px 18px;font-size:16px;color:var(--text);outline:none}
#pal ul{list-style:none;margin:0;padding:6px;max-height:52vh;overflow:auto}
#pal li{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:12px;cursor:pointer;min-height:40px}
#pal li b{font-weight:500;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pal li small{color:var(--faint);font-size:12px;flex:none;max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#pal li[aria-selected=true]{background:var(--raised)}
#pal .ft{display:flex;gap:14px;padding:8px 16px;color:var(--faint);font-size:12px;border-top:1px solid var(--raised)}
#pal .em{padding:18px;color:var(--muted)}
.tdh{display:flex;align-items:flex-start;gap:12px;padding:18px 20px 6px}
.tdh h2{margin:0;font-size:20px;line-height:26px;font-weight:600;flex:1}.tdh small{color:var(--faint);display:block;font-size:13px;line-height:19px;font-weight:400;margin-top:2px}
.tdx{width:32px;height:32px;border-radius:50%;background:var(--raised);color:var(--muted);font-size:18px;line-height:32px;text-align:center;flex:none}.tdx:hover{background:var(--active);color:var(--text)}
.tds{padding:6px 20px}.tds h4{font-size:12px;font-weight:500;color:var(--faint);margin:18px 0 6px}
.tdr{display:flex;gap:10px;padding:8px 10px;border-radius:12px;cursor:pointer;align-items:baseline}
.tdr:hover,.tdr:focus-visible{background:var(--raised)}
.tdr .k{flex:none;width:112px;color:var(--muted);font-size:13px}.tdr .v{flex:1;min-width:0;overflow-wrap:anywhere}
.tdr .d{flex:none;color:var(--faint);font-size:12px}.tdr .d.late{color:var(--negative)}.tdr .d.soon{color:var(--warning)}
.tdmain{margin:8px 20px 0;padding:14px 16px;background:var(--raised);border-radius:16px}
.tdmain small{display:block;color:var(--faint);margin-bottom:4px}
.tdsk{height:14px;border-radius:7px;background:var(--raised);margin:10px 0;opacity:.7;animation:uxPulse 1.2s ease-in-out infinite}
@keyframes uxPulse{50%{opacity:.35}}
.tdout{white-space:pre-wrap;background:var(--raised);border-radius:12px;padding:12px;margin:6px 10px;font-size:13px;line-height:1.5}
.rem{margin-left:auto;flex:none;font-size:12px;color:var(--muted);background:var(--raised);border-radius:999px;padding:3px 10px;text-decoration:none;opacity:0;transition:opacity .15s}
.row:hover .rem,.row:focus-within .rem,.rem:focus-visible{opacity:1}
.rem:hover,.rem:focus-visible{background:var(--active);color:#fff}
.pain{align-items:center}
.row:focus-visible,.lk:focus-visible,.hq:focus-visible,.tdr:focus-visible,#pal li:focus-visible{outline:2px solid var(--text);outline-offset:-2px}
/* header levels fitTop) */
#top.f1 .brand .sub{display:none}
#top.f2 #searchBox{width:220px}#top.f2 #searchBox .key{display:none}#top.f2 #q{padding-right:14px}
#top.f3 #stats .w{display:none}
#top.f4 #bRec,#top.f4 #bGarden{display:none}
#top.f5 .views{display:none}
#top.f6 #bView{display:none}
#top.f7 #searchBox{width:40px}#top.f7 #q{padding:0 0 0 38px}#top.f7 #q::placeholder{color:transparent}
#top.f7 #searchBox:focus-within{position:fixed;left:10px;right:10px;top:10px;width:auto;z-index:8}#top.f7 #searchBox:focus-within #q::placeholder{color:var(--faint)}
#top.f8 .brand b{display:none}
#top.f9 #bToday{display:none}
#top.f10{gap:4px}#top.f10 .lnk{padding:0 7px}
@media (max-width:1180px){#left{width:320px}#ask,#trd{width:min(440px,calc(100vw - 372px))}}
@media (prefers-reduced-motion:reduce){.uxm>.box,#ask.show,#trd.show,#card.show,#left.show{animation:none}}`;
document.head.appendChild(css);

const te = $('#toast'); if (te) { te.setAttribute('role', 'status'); te.setAttribute('aria-live', 'polite'); }
const ACT = '.row,.lk,.hq,[data-pk],[data-org],[data-z],.tdr';
let aq = 0;
const mark = () => { aq = 0; document.querySelectorAll(ACT).forEach(e => { if (!e.hasAttribute('tabindex')) { e.setAttribute('tabindex', '0'); if (!e.getAttribute('role')) e.setAttribute('role', 'button'); } }); };
new MutationObserver(() => { if (!aq) aq = requestAnimationFrame(mark); }).observe(document.body, { childList: true, subtree: true });
mark();
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches(ACT) && !e.target.matches('input,textarea,button,a')) { e.preventDefault(); e.target.click(); }
});

const mods = [];
function modal(id, label) {
  const m = h('div', 'uxm', '<div class="box" role="dialog" aria-modal="true"></div>'); m.id = id; m.firstChild.setAttribute('aria-label', label);
  document.body.appendChild(m); m.addEventListener('pointerdown', e => { if (e.target === m) close(m); });
  mods.push(m); return m;
}
let lastFocus = null;
function open(m) { lastFocus = document.activeElement; m.classList.add('show'); }
function close(m) { if (!m.classList.contains('show')) return; m.classList.remove('show'); if (m.onclose) m.onclose(); if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {} }
document.addEventListener('keydown', e => {
  const m = mods.find(x => x.classList.contains('show'));
  if (!m) return;
  if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(m); return; }
  if (e.key === 'Tab') {
    const f = [...m.querySelectorAll('a[href],button:not([disabled]),input,[tabindex="0"]')].filter(x => x.offsetParent);
    if (!f.length) return; const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
}, true);

const pal = modal('pal', 'Command palette');
pal.firstChild.innerHTML = '<input id="palq" placeholder="A note, a topic, a command — or a question to your notes" aria-label="Palette" autocomplete="off" spellcheck="false"><ul role="listbox" id="pall"></ul><div class="ft"><span>↑↓ Select</span><span>Enter — open</span><span>Esc — close</span></div>';
const palq = $('#palq'), pall = $('#pall');
const CMDS = [
  { id: 'c:today', k: 'today', t: 'Today', sub: 'What is burning', fn: () => openToday() },
  { id: 'c:vault', k: 'open folder vault', t: 'Open notes folder', sub: 'Choose another folder', fn: () => window.nerve && window.nerve.pickVault && window.nerve.pickVault() },
  { id: 'c:ask', k: 'ask', t: 'Ask', sub: 'A', fn: () => openAsk(true) },
  { id: 'c:rec', k: 'record history', t: 'History', sub: 'H', fn: () => openTab('record', true) },
  { id: 'c:gar', k: 'garden', t: 'Garden', sub: 'G', fn: () => openTab('garden', true) },
  { id: 'c:rebuild', k: 'rebuild', t: 'Rebuild', sub: 'Refresh the brain from the folder', fn: async () => { toast('Rebuilding', null, null, 0); try { await api('/api/rebuild', {}); } catch (e) { toast('Failed: ' + e.message, 'Try again', () => CMDS.find(c => c.id === 'c:rebuild').fn(), 6000); } } },
  { id: 'c:set', k: 'settings view', t: 'Settings', sub: 'View and modes', fn: () => $('#bView') && $('#bView').click() },
  { id: 'c:help', k: 'help keys', t: 'Keys', sub: '?', fn: () => openHelp() },
];
const fuzzy = (q, s) => {
  s = s.toLowerCase(); const i = s.indexOf(q); if (i >= 0) return 100 - Math.min(60, i) - s.length * 0.02;
  let p = 0, gaps = 0, last = -1; for (const ch of q) { const k = s.indexOf(ch, p); if (k < 0) return -1; if (last >= 0 && k > last + 1) gaps++; last = k; p = k + 1; } return 40 - gaps * 3;
};
let items = [], pi = 0;
const recent = () => store.get('palRecent', []);
function build(qs) {
  const q = qs.trim().toLowerCase(), out = [];
  const rec = recent();
  if (!q) {
    rec.map(id => id.startsWith('c:') ? CMDS.find(c => c.id === id) : (() => { const i = nodes.findIndex(n => 'n:' + n.p === id); return i < 0 ? null : { id, t: nodes[i].t, sub: 'Recent', fn: () => NV.select(i, true) }; })()).filter(Boolean).slice(0, 5).forEach(x => out.push({ ...x, sub: 'Recent' }));
    CMDS.forEach(c => { if (!out.some(x => x.id === c.id)) out.push(c); });
    return out;
  }
  const sc = [];
  CMDS.forEach(c => { const s = Math.max(fuzzy(q, c.t), c.k ? fuzzy(q, c.k) : -1); if (s >= 0) sc.push([s + 20, c]); });
  O.forEach((g, k) => { const s = fuzzy(q, g.name); if (s >= 0) sc.push([s + 10, { id: 'o:' + k, t: g.name, sub: 'Topic', fn: () => NV.selectOrgan(k) }]); });
  for (let i = 0; i < nodes.length; i++) { const s = fuzzy(q, nodes[i].t); if (s >= 0) sc.push([s, { id: 'n:' + nodes[i].p, t: nodes[i].t, sub: nodes[i].p.split('/')[0], fn: () => NV.select(i, true) }]); }
  sc.sort((a, b) => b[0] - a[0]); sc.slice(0, 40).forEach(x => out.push(x[1]));
  out.push({ id: 'ask', t: 'ASK: ' + qs.trim(), sub: 'Question to the brain', fn: () => { openAsk(true); const ai = $('#askq'); if (ai) { ai.value = qs.trim(); $('#askf').requestSubmit ? $('#askf').requestSubmit() : $('#askf').dispatchEvent(new Event('submit', { cancelable: true })); } } });
  return out;
}
function render() {
  pall.innerHTML = items.length ? items.map((x, k) => `<li role="option" id="po${k}" data-k="${k}" aria-selected="${k === pi}"><b>${esc(x.t)}</b><small>${esc(x.sub || '')}</small></li>`).join('') : '<div class="em">Nothing found</div>';
  const cur = $('#po' + pi); if (cur) cur.scrollIntoView({ block: 'nearest' });
  palq.setAttribute('aria-activedescendant', 'po' + pi);
}
function run(x) {
  if (!x) return; close(pal);
  if (x.id !== 'ask') { const r = recent().filter(i => i !== x.id); r.unshift(x.id); store.set('palRecent', r.slice(0, 8)); }
  try { const r = x.fn(); if (r && r.catch) r.catch(e => toast('Failed: ' + e.message, null, null, 4000)); } catch (e) { toast('Failed: ' + e.message, null, null, 4000); }
}
function openPal() { palq.value = ''; items = build(''); pi = 0; render(); open(pal); palq.focus(); }
palq.addEventListener('input', () => { items = build(palq.value); pi = 0; render(); });
palq.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown') { e.preventDefault(); pi = Math.min(items.length - 1, pi + 1); render(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); pi = Math.max(0, pi - 1); render(); }
  else if (e.key === 'Enter') { e.preventDefault(); run(items[pi]); }
});
pall.addEventListener('click', e => { const li = e.target.closest('li'); if (li) run(items[+li.dataset.k]); });
window.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyK') { e.preventDefault(); e.stopImmediatePropagation(); pal.classList.contains('show') ? close(pal) : openPal(); }
}, true);

const help = modal('hlp', 'Keys');
const HK = [['1 – 9', 'Shape of the scene'], ['Space', 'Universe or brain']];
function openHelp() {
  help.firstChild.innerHTML = '<div class="tds"><h4>Keys</h4>' + [['Ctrl K', 'Palette'], ['/', 'Search notes'], ['A', 'Ask'], ['H', 'History'], ['G', 'Garden'], ...HK, ['T', 'Full view'], ['Esc', 'Close / reset'], ['?', 'This help']].map(r => `<div class="tdr"><span class="k">${/Mac/.test(navigator.platform) ? r[0].replace('Ctrl', '⌘') : r[0]}</span><span class="v">${r[1]}</span></div>`).join('') + '</div>';
  open(help); help.firstChild.querySelector('.tdr').focus();
}
document.addEventListener('keydown', e => {
  if (e.key === '?' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !mods.some(m => m.classList.contains('show'))) { e.preventDefault(); openHelp(); }
});

const tdy = modal('tdy', 'Today');
const money = n => '$' + Math.round(n).toLocaleString('en-US');
async function openToday() {
  const b = tdy.firstChild; open(tdy); store.set('lastOpen', Date.now());
  b.innerHTML = '<div class="tdh"><h2>Today</h2></div><div class="tds"><div class="tdsk" style="width:70%"></div><div class="tdsk"></div><div class="tdsk" style="width:85%"></div><div class="tdsk" style="width:55%"></div></div>';
  let d; try { d = await api('/api/today'); } catch (e) {
    b.innerHTML = '<div class="tdh"><h2>Today</h2></div><div class="tds"><div class="em" style="color:var(--muted)">Could not read: ' + esc(e.message) + '</div></div>';
    const r = h('button', 'btn pri', 'Try again'); r.onclick = openToday; b.querySelector('.tds').appendChild(r); r.focus(); return;
  }
  const po = d.payout, late = d.threads.filter(t => t.days < 0).length;
  const rows = (arr, f) => arr.length ? arr.map(f).join('') : '<div class="tdr" tabindex="-1" style="cursor:default"><span class="v" style="color:var(--faint)">Empty.</span></div>';
  const dd = new Date((d.date || '') + 'T12:00:00'), dTxt = isNaN(dd) ? esc(d.date || '') : dd.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' });
  const ymd = x => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(x || ''); return m ? `${m[3]}.${m[2]}` : (x || ''); };
  b.innerHTML = `<div class="tdh"><h2>Today <small>${dTxt}${po ? (po.stale ? ` · account data of ${esc(po.updated || '?')} is outdated”` : ` · to payout: balance ${money(po.balance)}, cushion ${po.cushionR != null ? po.cushionR + ' R' : '—'}${po.danger ? ' · close to the limit' : ''}`) : ''}</small></h2><button class="tdx" id="tdx" aria-label="Close" title="Close (Esc)">×</button></div>
  ${d.focus && window.__nerveFocus ? '<div class="tdmain" id="tdFocus"></div>' : d.main ? `<div class="tdmain"><small>Main · ${esc(d.main.from)}</small>${esc(d.main.text)}</div>` : ''}
  <div class="tds"><h4>${esc(d.label || 'Facts')}</h4>${rows(d.facts, f => `<div class="tdr" data-o="${esc(f.p || '')}"><span class="k">${esc(f.key)}</span><span class="v">${esc(String(f.text || '').replace(/\s+—\s+\d{4}-\d{2}-\d{2}(\s+—.*)?$/, ''))}</span><span class="d">${esc(ymd(f.date))}</span></div>`)}</div>`;
  b.querySelector('#tdx').onclick = () => close(tdy);
  const tf = b.querySelector('#tdFocus'); if (tf) window.__nerveFocus.mount(tf, d.focus);
  b.onclick = e => {
    const r = e.target.closest('[data-o]'); if (r) { const i = nodes.findIndex(n => n.p === r.dataset.o); if (i >= 0) { close(tdy); NV.select(i, true); } else location.href = obs(r.dataset.o); return; }
    if (e.target.id === 'tdc') {
      const btn = e.target, out = b.querySelector('#tdo'); btn.disabled = true; btn.textContent = 'Checking the sources (up to 3 min)…';
      api('/api/conflict/close', { n: d.conflicts[0].n }, { timeout: 200000 }).then(j => {
        out.innerHTML = `<div class="tdout">${esc(j.text)}</div><div style="padding:0 10px"><small style="color:var(--faint)">Nothing was written — make the edit yourself or ask your agent.</small></div>`; btn.textContent = 'Done';
      }).catch(err => { btn.disabled = false; btn.textContent = 'Try again: ' + err.message.slice(0, 60); });
    }
  };
  b.querySelector('.tdr, .btn').focus();
}
const bT = h('button', 'lnk', 'Today'); bT.id = 'bToday'; bT.onclick = openToday; const mb = $('#menuBtn'); if (mb) mb.parentNode.insertBefore(bT, mb);
if (UI.online() && !window.__J4) { const lo = store.get('lastOpen', 0); if (lo && Date.now() - lo > 6 * 3600000) setTimeout(openToday, 700); else if (!lo) store.set('lastOpen', Date.now()); }
window.addEventListener('beforeunload', () => store.set('lastOpen', Date.now()));

function remedies() {
  document.querySelectorAll('#pains .pain[data-pk]').forEach(r => {
    if (!r.dataset.pk || r.querySelector('.rem')) return;
    const p = D.pains[+r.dataset.pk]; if (!p) return; let a;
    if (p.node >= 0) { a = h('a', 'rem', p.text.includes('Broken') ? 'Open and fix' : 'Open in Obsidian'); a.href = obs(nodes[p.node].p); }
    else if (p.set === 'orphans') { a = h('button', 'rem', 'Ask where to link'); a.type = 'button'; a.onclick = e => { e.stopPropagation(); openAsk(true); const ai = $('#askq'); if (ai) { ai.value = 'Which notes should the orphan notes be linked to?'; ai.focus(); } }; }
    if (a) { a.addEventListener('click', e => e.stopPropagation()); r.appendChild(a); }
  });
}
const pn = $('#pains'); if (pn) { new MutationObserver(remedies).observe(pn, { childList: true }); remedies(); }

const stackSel = ['#ask', '#trd'];
stackSel.forEach(s => { const el = $(s); if (!el) return;
  new MutationObserver(() => { if (!el.classList.contains('show')) return; if (s === '#ask') { const t = $('#trd'); if (t && t.classList.contains('show')) openTrading(false); } else { if ($('#ask').classList.contains('show')) openAsk(false); } }).observe(el, { attributes: true, attributeFilter: ['class'] });
});
const topBar = $('#top'), FIT = 10;
let fitQ = 0;
function fitTop() {
  fitQ = 0; if (!topBar) return;
  let k = 0; const set = n => { for (let i = 1; i <= FIT; i++) topBar.classList.toggle('f' + i, i <= n); };
  const over = () => { const r = topBar.getBoundingClientRect(), edge = r.right - parseFloat(getComputedStyle(topBar).paddingRight); let mx = 0; for (const c of topBar.children) { const b = c.getBoundingClientRect(); if (b.width) mx = Math.max(mx, b.right); } return mx > edge + 1; };
  set(0); while (k < FIT && over()) set(++k);
}
const fitLater = () => { if (!fitQ) fitQ = requestAnimationFrame(fitTop); };
if (topBar) { new ResizeObserver(fitLater).observe(topBar); new MutationObserver(fitLater).observe(topBar, { childList: true, subtree: true, characterData: true }); }
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLater);
fitTop();
window.__nerveUX = { openPal, openToday, openHelp, fitTop };
}
if (window.__nerveUI) boot(); else addEventListener('nerve-ui', boot);
})();
