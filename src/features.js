(() => {
'use strict';
function boot() {
const NV = window.__nerve; if (!NV || boot.done) return; boot.done = true;
const { D, O, nodes, esc, hex, fmtShort } = NV;
const $ = s => document.querySelector(s), DAYMS = 86400000, today = D.today;
const byP = new Map(nodes.map((n, i) => [n.p, i]));
const online = location.protocol.startsWith('http');
const store = { get(k, d) { try { const v = localStorage.getItem('nerve2.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('nerve2.' + k, JSON.stringify(v)); } catch (e) {} } };
const TOKEN = '__NERVE_TOKEN__';
const setOffline = off => { document.body.classList.toggle('srv-off', !!off); const b = document.getElementById('srvOff'); if (b) b.hidden = !off; };
const api = async (url, body, { signal, timeout = 30000 } = {}) => {
  if (!online) throw new Error('the server is needed — open the app or run app.cmd');
  const ac = new AbortController(), kill = () => ac.abort(); signal && signal.addEventListener('abort', kill);
  const tm = setTimeout(() => { ac.timedOut = 1; ac.abort(); }, timeout);
  let r;
  try {
    r = await fetch(url, { cache: 'no-store', signal: ac.signal, ...(body === undefined ? { headers: { 'x-nerve-token': TOKEN } } : { method: 'POST', headers: { 'content-type': 'application/json', 'x-nerve-token': TOKEN }, body: JSON.stringify(body) }) });
  } catch (e) {
    if (signal && signal.aborted) throw Object.assign(new Error('cancelled'), { aborted: 1 });
    if (ac.timedOut) throw new Error(`the server did not answer in ${Math.round(timeout / 1000)} s — try again`);
    setOffline(true); throw Object.assign(new Error('the server does not respond — the app is closed or restarting. Press “Try again” in a few seconds'), { offline: 1 });
  } finally { clearTimeout(tm); signal && signal.removeEventListener('abort', kill); }
  setOffline(false);
  const j = await r.json().catch(() => ({ error: 'the server is an older version — restart the app' }));
  if (r.status === 403 && /token/.test(j.error || '')) tokenGone();
  if (!r.ok || j.error) throw new Error(j.error || 'code ' + r.status); return j;
};
const retryBtn = fn => { const b = h('button', 'btn', 'Try again'); b.onclick = fn; return b; };
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const dt = ms => { const d = new Date(ms); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const plural = (n, a, b, c) => { const m = n % 10, mm = n % 100; return m === 1 && mm !== 11 ? a : m >= 2 && m <= 4 && (mm < 10 || mm >= 20) ? b : c; };
const stem = w => { w = w.toLowerCase().replace(/ё/g, 'е'); if (/^[a-z]/.test(w)) { w = w.replace(/(ing|ed|es|s|e)$/, ''); return w.length > 6 ? w.slice(0, 6) : w; } return w.length > 5 ? w.slice(0, 5) : w; };
const folder = p => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : 'root';
const noteName = p => p.split('/').pop().replace(/\.md$/i, '');

document.head.appendChild(h('style', null, `
body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:2;/* taste-skill-ignore: 3D scene vignette, neutral scrim */background:radial-gradient(120% 90% at 50% 46%,transparent 58%,rgba(0,0,0,.5) 100%)}
.answer,.psg p,.vw pre,.vw .diff,#card p,.hist{-webkit-user-select:text;user-select:text}
.ansbar{margin-top:10px;white-space:normal;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.ansbar small{color:var(--dim,#8a8f98);font-size:12px}
.cl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}.cl span{font-size:12px;color:var(--dim,#8a8f98)}
.thr{padding:0 14px}.throw{display:flex;align-items:center;gap:4px}.throw .hq{flex:1}.throw .hq.on{outline:1px solid var(--line,#333)}.thx{opacity:.5}.thx:hover{opacity:1}
.srvoff{margin-left:10px;font-size:12px;color:#e5484d;letter-spacing:.02em}
#live{width:7px;height:7px;border-radius:50%;background:#3a3d41;flex:none;margin-left:2px;position:relative}
#live.on{background:var(--accent)}
#live.on::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:1px solid var(--accent);opacity:0}
/* pulse only while rebuilding */
#live.busy::after{animation:livep 1s ease-out infinite}
@keyframes livep{0%{transform:scale(.4);opacity:.8}100%{transform:scale(1.6);opacity:0}}
.bdg{font-style:normal;font-size:12px;line-height:18px;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:999px;background:var(--raised);color:var(--text);display:inline-block;text-align:center;vertical-align:1px}
.bdg:empty{display:none}
#left{width:380px}
.tabs{display:flex;gap:2px;padding:10px 10px 2px;flex:none}
.tabs button{height:32px;padding:0 12px;border-radius:999px;color:var(--muted);font-weight:500;font-size:13px;transition:background .15s,color .15s}
.tabs button:hover{color:#fff;background:var(--raised)}.tabs button.on{color:#fff;background:var(--active)}
#panel.pane{display:none}#panel.pane.on{display:block}
.pane{flex:1;min-height:0;overflow:auto;padding:6px 16px 16px;display:none}.pane.on{display:block}
.lead{color:var(--faint);font-size:12px;line-height:18px;margin:8px 0 4px}
.lead b{color:var(--muted);font-weight:500}
.sub{display:flex;gap:4px;flex-wrap:wrap;margin:12px 0 4px}
.kp{display:flex;margin:14px 0 4px}.kp div{flex:1;padding-left:14px;border-left:1px solid var(--raised)}.kp div:first-child{padding-left:0;border-left:0}
.kp b{display:block;font-size:24px;line-height:30px;font-weight:500}.kp small{color:var(--faint);font-size:12px}
.wv{display:block;width:100%;height:210px;margin-top:10px;cursor:crosshair}
.ins{font-size:13px;line-height:19px;color:#d9d9d9;margin-top:12px}
.ins i{font-style:normal;color:var(--faint)}
.lg{display:flex;align-items:center;gap:10px;min-height:34px;padding:5px 8px;margin:0 -8px;border-radius:10px;cursor:pointer;font-size:13px;transition:background .15s,opacity .15s}
.lg:hover{background:var(--raised)}.lg.off{opacity:.38}
.lg span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lg small{color:var(--faint);font-size:12px;min-width:34px;text-align:right}
.lg em{font-style:normal;font-size:12px;min-width:44px;text-align:right}
.up{color:#8fd1a6}.dn{color:var(--faint)}
.dh{font-size:12px;font-weight:500;color:var(--faint);margin:16px 0 4px;display:flex;justify-content:space-between}
.ev{display:flex;align-items:center;gap:10px;min-height:34px;padding:6px 8px;margin:0 -8px;border-radius:10px;cursor:pointer}
.ev:hover{background:var(--raised)}
.ev .nm{flex:1;min-width:0}.ev .nm div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}
.ev .nm small{display:block;color:var(--faint);font-size:12px;line-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st{font-size:12px;line-height:18px;height:18px;padding:0 7px;border-radius:999px;background:var(--raised);color:var(--muted);flex:none;min-width:52px;text-align:center}
.st.A{background:#16261d;color:#8fd1a6}.st.D{background:var(--pill-negative-bg);color:var(--pill-negative-ink)}.st.R{background:#1b2230;color:#9ab8e6}
.fi{width:100%;height:36px;background:var(--raised);border:0;border-radius:999px;padding:0 14px;outline:0;margin:10px 0 2px}
.fi::placeholder{color:var(--faint)}
.gp{background:var(--raised);border-radius:var(--r-in);padding:12px 14px;margin:10px 0;transition:opacity .25s,transform .25s}
.gp.out{opacity:0;transform:translateX(-12px)}
.gp .pr{display:flex;flex-direction:column;gap:2px}
.gp .pr a{color:var(--text);font-weight:500;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gp .pr a:hover{text-decoration:underline;text-underline-offset:3px}
.gp .pr i{font-style:normal;color:var(--faint);font-size:12px}
.gp .sh{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}
.gp .sh span{font-size:12px;line-height:20px;padding:0 8px;border-radius:999px;background:var(--active);color:#d9d9d9}
.gp .ga{display:flex;gap:6px;margin-top:10px;align-items:center}
.gp .ga .btn{height:30px;padding:0 12px;font-size:13px}
.gp .ga small{margin-left:auto;color:var(--faint);font-size:12px}
.gp .tag{font-size:12px;color:var(--pill-warning-ink);margin-left:6px}
.btn.sm{height:30px;padding:0 12px;font-size:13px}
.btn.ghost{background:transparent;color:var(--muted)}.btn.ghost:hover{background:var(--active);color:#fff}
#ask{position:fixed;top:68px;right:16px;bottom:96px;width:440px;z-index:6;display:none;flex-direction:column;background:var(--surface);border-radius:var(--r-card);padding:0;box-shadow:none}
#ask.show{display:flex}
body.asking #card{right:472px}
.ph{display:flex;align-items:center;gap:10px;padding:16px 16px 0 20px;flex:none}
.ph h2{font-size:16px;font-weight:600;flex:1;letter-spacing:-.01em}
.xb{width:32px;height:32px;border-radius:50%;background:var(--raised);color:var(--muted);font-size:18px;line-height:32px;text-align:center;flex:none}
.xb:hover{background:var(--active);color:#fff}
.qf{display:flex;gap:8px;padding:14px 16px 0;flex:none}
.qf input{flex:1;min-width:0;height:40px;background:var(--raised);border:0;border-radius:999px;padding:0 16px;outline:0}
.qf input::placeholder{color:var(--faint)}.qf .btn{height:40px}
.scope{margin:8px 16px 0;flex:none}
.scope summary{list-style:none;cursor:pointer;color:var(--faint);font-size:12px;display:flex;gap:4px;align-items:center;min-height:30px;flex-wrap:wrap}
.scope summary::-webkit-details-marker{display:none}
.scope summary b{color:var(--muted);font-weight:500}
.scope summary::after{content:"adjust";margin-left:auto;color:var(--muted);text-decoration:underline;text-decoration-color:var(--active);text-underline-offset:3px}
.scope[open] summary::after{content:"hide"}
.scope .seg{margin-top:8px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 4px}
.chip{height:28px;padding:0 11px;border-radius:999px;background:var(--raised);color:var(--muted);font-size:12px;display:inline-flex;gap:6px;align-items:center;transition:background .15s,color .15s}
.chip small{color:var(--faint)}.chip:hover{color:#fff}
.chip.on{background:#fff;color:#000}.chip.on small{color:#666}
.scope .chk{min-height:32px}.scope .chk:first-of-type{margin-top:4px}
.ab{flex:1;min-height:0;overflow:auto;padding:6px 16px 12px}
.foot{flex:none;padding:12px 16px 16px;display:none;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid var(--rule)}
.foot.show{display:flex}.foot .meta{flex-basis:100%;margin-bottom:2px}.foot .meta b{color:var(--text);font-weight:500}
.rs{color:var(--faint);font-size:12px;line-height:18px;margin:10px 0 2px}.rs b{color:var(--muted);font-weight:500}
.psg{display:flex;gap:10px;padding:10px;margin:0 -10px;border-radius:var(--r-in);transition:background .15s,opacity .15s}
.psg:hover{background:var(--raised)}.psg.off{opacity:.42}.psg.flash{background:var(--active)}
.psg input{appearance:none;-webkit-appearance:none;width:18px;height:18px;border-radius:6px;background:var(--active);flex:none;margin-top:1px;cursor:pointer;position:relative}
.psg input:checked{background:#fff}
.psg input:checked::after{content:"";position:absolute;left:6px;top:2px;width:4px;height:9px;border:solid #000;border-width:0 2px 2px 0;transform:rotate(45deg)}
.psg .bd{flex:1;min-width:0}
.psg .tt{display:flex;gap:8px;align-items:baseline}
.psg .tt b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
.psg .tt b:hover{text-decoration:underline;text-underline-offset:3px}
.nb{font-size:12px;color:var(--faint);flex:none}
.psg .hh{color:var(--faint);font-size:12px;line-height:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.psg p{font-size:13px;line-height:19px;color:#cfcfcf;margin-top:5px;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer;white-space:pre-line;overflow-wrap:anywhere}
.psg.open p{-webkit-line-clamp:unset;display:block}
.psg mark{background:none;color:#fff;font-weight:600}
.psg .red{color:var(--pill-warning-ink);font-size:12px;margin-top:4px}
.rel{height:2px;border-radius:2px;background:var(--raised);margin-top:8px;overflow:hidden}.rel i{display:block;height:100%;background:var(--accent);opacity:.8}
.answer{background:var(--raised);border-radius:var(--r-in);padding:14px 16px;margin:10px 0 6px;font-size:14px;line-height:22px;white-space:pre-wrap;color:#ececec}
.answer.err{background:var(--pill-negative-bg);color:var(--pill-negative-ink)}
.answer.wait{color:var(--muted)}
.answer.wait::after{content:"";display:inline-block;width:6px;height:6px;margin-left:8px;border-radius:50%;background:var(--accent);animation:livep 1.2s ease-out infinite}
.cite{display:inline-block;min-width:20px;height:18px;padding:0 5px;margin:0 1px;border-radius:6px;background:var(--active);color:#fff;font-size:12px;line-height:18px;text-align:center;cursor:pointer;vertical-align:1px;white-space:nowrap}
.cite:hover{background:#fff;color:#000}
.empty{color:var(--faint);font-size:13px;line-height:20px;padding:14px 0 6px}
.empty b{color:var(--muted);font-weight:500}
.hq{display:block;width:calc(100% + 20px);text-align:left;padding:8px 10px;margin:0 -10px;border-radius:10px;color:#d9d9d9;font-size:13px;line-height:18px}
.hq:hover{background:var(--raised)}.hq small{color:var(--faint);margin-left:6px}
#vw{position:fixed;inset:0;z-index:20;background:rgba(0,0,0,.62);display:none;align-items:center;justify-content:center;padding:16px}
#vw.show{display:flex}
.vbox{width:min(780px,100%);max-height:84vh;background:var(--surface);border-radius:var(--r-card);display:flex;flex-direction:column;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.vbox .ph{padding:18px 18px 0 22px}.vbox .ph div{flex:1;min-width:0}
.vbox .ph small{display:block;color:var(--faint);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vbox .sub{padding:0 22px;margin-top:12px}
.vtext{flex:1;min-height:0;overflow:auto;white-space:pre-wrap;font-size:13px;line-height:20px;color:#d6d6d6;padding:14px 22px;margin:0;overflow-wrap:anywhere}
.vtext .a{color:#8fd1a6;background:rgba(143,209,166,.06);display:block}.vtext .d{color:#f07b7f;background:rgba(240,123,127,.06);display:block}.vtext .hdr{color:var(--faint);display:block}
.vfoot{display:flex;gap:8px;align-items:center;padding:12px 18px 18px 22px;border-top:1px solid var(--rule);flex-wrap:wrap}
.vfoot small{color:var(--faint);font-size:12px;flex:1;min-width:200px}
#toast{position:fixed;left:50%;bottom:96px;z-index:60;transform:translate(-50%,8px);opacity:0;pointer-events:none;background:var(--raised);color:var(--text);border-radius:999px;padding:6px 6px 6px 16px;display:flex;gap:12px;align-items:center;font-size:13px;transition:opacity .2s,transform .2s;max-width:calc(100vw - 32px);box-shadow:0 14px 34px rgba(0,0,0,.5)}
#toast.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
#toast span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#toast .btn{height:30px;padding:0 12px;font-size:13px}
#toast:not(:has(.btn)){padding-right:16px}
.hist .lk small{min-width:62px;text-align:right}
@media (max-width:860px){#ask{left:12px;right:12px;width:auto;bottom:88px}body.asking #card{display:none}}
`));

const live = h('span', '', ''); live.id = 'live'; live.title = 'Auto-rebuild: watching the folder'; $('.brand').appendChild(live);
if (online) { const off = h('span', 'srvoff', 'The server does not respond'); off.id = 'srvOff'; off.hidden = true; off.title = 'The server does not respond: 3D, search and cards work; Ask, History and Garden do not'; $('.brand').appendChild(off); }
const bRec = h('button', 'lnk', 'History'); bRec.id = 'bRec'; bRec.title = 'Waves, edits, archive (H)';
const bGarden = h('button', 'lnk', 'Garden<i class="bdg" id="gBadge"></i>'); bGarden.id = 'bGarden'; bGarden.title = 'Gardener: links and duplicates (G)';
$('#menuBtn').after(bRec, bGarden);

const left = $('#left'), panel = $('#panel');
panel.classList.add('pane');
const tabs = h('div', 'tabs', '<button data-tab="overview">Overview</button><button data-tab="record">History</button><button data-tab="garden">Garden<i class="bdg" id="gBadge2"></i></button>');
left.prepend(tabs);
const recPane = h('div', 'pane'), gardenPane = h('div', 'pane'); left.append(recPane, gardenPane);
let tab = null;
function openTab(t, force) {
  if (!force && tab === t && left.classList.contains('show')) { left.classList.remove('show'); tab = null; }
  else {
    tab = t; left.classList.add('show');
    panel.classList.toggle('on', t === 'overview'); recPane.classList.toggle('on', t === 'record'); gardenPane.classList.toggle('on', t === 'garden');
    if (t === 'record') renderRecord(); if (t === 'garden') renderGarden();
  }
  const open = left.classList.contains('show');
  tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', open && b.dataset.tab === tab));
  $('#menuBtn').classList.toggle('on', open && tab === 'overview'); bRec.classList.toggle('on', open && tab === 'record'); bGarden.classList.toggle('on', open && tab === 'garden');
  store.set('tab', open ? tab : null);
}
$('#menuBtn').onclick = () => openTab('overview');
bRec.onclick = () => openTab('record'); bGarden.onclick = () => openTab('garden');
tabs.onclick = e => { const b = e.target.closest('[data-tab]'); if (b) openTab(b.dataset.tab, true); };

const toastEl = h('div'); toastEl.id = 'toast'; document.body.appendChild(toastEl);
let toastT = 0;
function toast(text, btn, fn, ms = 5000) {
  toastEl.innerHTML = `<span>${esc(text)}</span>${btn ? `<button class="btn pri">${esc(btn)}</button>` : ''}`;
  if (btn) toastEl.querySelector('.btn').onclick = () => { toastEl.classList.remove('show'); fn(); };
  toastEl.classList.add('show'); clearTimeout(toastT); if (ms) toastT = setTimeout(() => toastEl.classList.remove('show'), ms);
}
const vw = h('div', '', '<div class="vbox"></div>'); vw.id = 'vw'; document.body.appendChild(vw);
vw.addEventListener('pointerdown', e => { if (e.target === vw) closeViewer(); });
function closeViewer() { vw.classList.remove('show'); }
function diffHtml(diff) {
  return diff.split('\n').filter(l => !/^(diff --git|index |--- |\+\+\+ )/.test(l)).map(l =>
    l.startsWith('@@') ? `<span class="hdr">${esc(l)}</span>` : l.startsWith('+') ? `<span class="a">${esc(l)}</span>` : l.startsWith('-') ? `<span class="d">${esc(l)}</span>` : esc(l)).join('\n');
}
function openViewer({ title, sub, text, diff, note, actions = [] }) {
  const box = vw.firstChild;
  box.innerHTML = `<div class="ph"><div><h2>${esc(title)}</h2><small>${esc(sub || '')}</small></div><button class="xb" title="Close (Esc)">×</button></div>
    ${diff != null ? `<div class="sub seg"><button data-m="text" class="on">Text of that version</button><button data-m="diff">What changed since then</button></div>` : ''}
    <pre class="vtext"></pre><div class="vfoot"><small>${esc(note || '')}</small></div>`;
  const pre = box.querySelector('.vtext'), foot = box.querySelector('.vfoot');
  const show = m => { pre.innerHTML = m === 'diff' ? (diff ? diffHtml(diff) : '<span class="hdr">The text has not changed since then.</span>') : esc(text); box.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m)); pre.scrollTop = 0; };
  show('text');
  box.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => show(b.dataset.m); });
  box.querySelector('.xb').onclick = closeViewer;
  actions.forEach(a => {
    const b = h('button', 'btn sm' + (a.pri ? ' pri' : ''), esc(a.label)); let armed = false;
    b.onclick = async () => {
      if (a.confirm && !armed) { armed = true; b.textContent = a.confirm; return; }
      b.disabled = true; try { await a.fn(); closeViewer(); } catch (e) { b.disabled = false; b.textContent = 'Failed: ' + e.message; }
    };
    foot.appendChild(b);
  });
  vw.classList.add('show');
}

const openTrading = () => {}, openMiss = () => {};
const ask = $('#ask');
const A = { meta: null, res: null, chosen: new Set(), src: store.get('src', null), author: store.get('author', 'all'), k: store.get('k', 8), range: store.get('range', false), ans: null, busy: false, preset: store.get('preset','all'), turns: [], tid: null };
const PRESET_SEG = '';
ask.innerHTML = `<div class="ph"><h2>Ask your notes</h2><button class="xb" title="Close (Esc)">×</button></div>
  <form class="qf" id="askf"><input id="askq" placeholder="A question about your notes" aria-label="A question about your notes" autocomplete="off" spellcheck="false"><button class="btn" type="submit">Search</button></form>
  <details class="scope" id="scope"><summary id="scopeSum"></summary>
    <div class="chips" id="srcChips"></div>
    <div class="seg" data-ak="author"><button data-v="all">All authors</button><button data-v="me">Mine</button><button data-v="agent">By agents</button></div>
    ${PRESET_SEG}
    <div class="seg" data-ak="k"><button data-v="4">4 Fragments</button><button data-v="8">8</button><button data-v="12">12</button></div>
    <label class="chk"><input type="checkbox" id="askRange"> Only the period on the timeline</label>
    <div class="cl" id="clBox"><button class="btn sm" id="clCheck">Check Claude</button><button class="btn sm" id="clLogin" hidden>Sign in</button><span id="clOut"></span></div>
  </details>
  <div class="thr" id="thr"></div>
  <div class="ab" id="askBody"></div><div class="foot" id="askFoot"></div>`;
const askBody = $('#askBody'), askFoot = $('#askFoot');
function scopeSummary() {
  const srcs = A.meta ? A.meta.sources : [], on = srcs.filter(s => A.src.includes(s.id));
  const [lo, hi, mn, mx] = NV.range(), ranged = A.range && (lo > mn || hi < mx);
  $('#scopeSum').innerHTML = `Searching <b>${on.length === srcs.length ? 'all sources' : on.length + ' of ' + srcs.length + ' sources'}</b> · <b>${{ all: 'all authors', me: 'only mine', agent: 'only agents' }[A.author]}</b> · <b>${ranged ? fmtShort(Math.round(lo)) + '–' + fmtShort(Math.round(hi)) : 'all time'}</b> · <b>${A.k}</b>`;
  $('#srcChips').innerHTML = srcs.map(s => `<button class="chip${A.src.includes(s.id) ? ' on' : ''}" data-src="${s.id}">${esc(s.name)}<small>${num(s.n)}</small></button>`).join('');
  ask.querySelectorAll('[data-ak]').forEach(g => g.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(A[g.dataset.ak]) === b.dataset.v)));
  $('#askRange').checked = A.range;
}
async function loadMeta() {
  try { A.meta = await api('/api/meta'); } catch (e) { A.meta = { sources: [], asks: [], err: e.message }; }
  if (!A.src) A.src = A.meta.sources.filter(s => s.on).map(s => s.id);
  scopeSummary(); if (!A.res) renderAskEmpty();
}
function renderAskEmpty() {
  askFoot.classList.remove('show');
  const seen = new Set(), asks = ((A.meta && A.meta.asks) || []).filter(a => { const k = String(a.q || '').trim().toLowerCase(); return k && !seen.has(k) && seen.add(k); });
  askBody.innerHTML = `<div class="empty">You first see, <b>which note fragments will go to the model</b>, and decide which ones to keep. Sources, author and period are under “adjust”. E-mails, phone numbers, accounts and passwords are hidden before sending.${A.meta && A.meta.err ? `<br><br>${esc(A.meta.err)}` : ''}</div>` +
    (asks.length ? '<div class="dh">Earlier questions</div>' + asks.map(a => `<button class="hq" data-q="${esc(a.q)}">${esc(a.q)}<small>${fmtShort(NV.dayOf(Date.parse(a.ts)))}${a.ok ? '' : ' · no answer'}</small></button>`).join('') : '');
}
const cleanMd = s => String(s).replace(/^>\s*\[![\w-]+\][+-]?\s*/gm, '').replace(/^>\s?/gm, '').replace(/\[\[([^\]|]+?)(?:\\?\|([^\]]+))?\]\]/g, (m, a, b) => b || a.split('/').pop())
  .replace(/\*\*|__|`/g, '').replace(/^\s*[-*]\s+/gm, '• ').replace(/^#{1,6}\s+/gm, '').replace(/\n{3,}/g, '\n\n').trim();
const markTerms = (text, stems) => cleanMd(text).split(/([\p{L}\p{N}]{3,})/u).map((s, k) => k % 2 && stems.has(stem(s)) ? `<mark>${esc(s)}</mark>` : esc(s)).join('');
const SRC_NAME = id => ((A.meta && A.meta.sources.find(s => s.id === id)) || { name: id }).name;
const ansHtml = a => esc(a.text).replace(/\[(\d+)\]/g, (m, k) => { const c = a.ctx && a.ctx[+k - 1]; return c ? '<span class="cite" data-cid="' + esc(c.id) + '" title="' + esc(c.t) + '">' + k + '</span>' : m; });
function renderPassages() {
  const r = A.res; if (!r) return renderAskEmpty();
  const stems = new Set((r.q.match(/[\p{L}\p{N}]{2,}/gu) || []).map(stem));
  const ps = Object.entries(r.perSrc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(SRC_NAME(k))} ${v}`).join(' · ');
  let html = '';
  if (A.ans) html += A.ans.err ? `<div class="answer err">${esc(A.ans.err)}</div>` : A.ans.wait ? '<div class="answer wait">Claude reading ' + A.chosen.size + ' ' + plural(A.chosen.size, 'fragment', 'fragments', 'fragments') + '<div class="ansbar"><button class="btn" id="ansStop">Stop</button></div></div>' :
    '<div class="answer sel"><div class="at" id="ansText">' + ansHtml(A.ans) + '</div><div class="ansbar">' + (A.ans.streaming ? '<button class="btn" id="ansStop">Stop</button>' : '<button class="btn" id="ansCopy">Copy answer</button><button class="btn" id="ansSave">ANSWER → Note</button>' + (A.ans.stopped ? '<small>stopped</small>' : '') + (A.ans.saved ? '<small>saved: ' + esc(A.ans.saved) + '</small>' : '')) + '</div></div>';
  html += r.passages.length ? `<div class="rs">Found <b>${num(r.found)}</b> ${plural(r.found, 'fragment', 'fragments', 'fragments')}${ps ? ' · ' + ps : ''}. Showing the best ${r.passages.length} — untick the ones you do not need.</div>`
    : `<div class="empty">Nothing found. Try other words or turn on more sources Notion”).</div>`;
  const nums = new Map(); let k = 0; r.passages.forEach(p => { if (A.chosen.has(p.id)) nums.set(p.id, ++k); });
  html += r.passages.map(p => {
    const i = byP.get(p.p), on = A.chosen.has(p.id);
    return `<div class="psg${on ? '' : ' off'}" data-id="${esc(p.id)}"><input type="checkbox"${on ? ' checked' : ''} aria-label="Send to the model">
      <div class="bd"><div class="tt"><span class="nb">${on ? '[' + nums.get(p.id) + ']' : '—'}</span><b data-i="${i ?? -1}" title="${esc(p.p)}">${esc(p.t)}</b></div>
      <div class="hh">${p.h ? esc(p.h) + ' · ' : ''}${esc(SRC_NAME(p.src))} · ${fmtShort(p.u)}${p.a ? ' · Agent' : ''}</div>
      <p>${markTerms(p.text, stems)}</p>${p.red ? `<div class="red">private items hidden: ${p.red}</div>` : ''}
      <div class="rel"><i style="width:${Math.round(p.r * 100)}%"></i></div></div></div>`;
  }).join('');
  askBody.innerHTML = html;
  const sel = r.passages.filter(p => A.chosen.has(p.id)), chars = sel.reduce((s, p) => s + p.text.length + p.t.length + 20, r.q.length + 300), red = sel.reduce((s, p) => s + p.red, 0);
  askFoot.innerHTML = r.passages.length ? `<div class="meta">Will be sent: <b>${sel.length}</b> ${plural(sel.length, 'fragment', 'fragments', 'fragments')} · ≈ <b>${num(Math.round(chars / 3.2 / 10) * 10)}</b> tokens${red ? ` · private items hidden: ${red}` : ''}</div>
    <button class="btn pri" id="askGo"${sel.length && !A.busy ? '' : ' disabled'}>Answer from the selection</button><button class="btn" id="askCopy"${sel.length ? '' : ' disabled'}>Copy context</button>` : '';
  askFoot.classList.toggle('show', !!r.passages.length);
}
function lightUp() {
  if (!A.res) return;
  const ids = [...new Set(A.res.passages.filter(p => A.chosen.has(p.id)).map(p => byP.get(p.p)).filter(i => i != null))];
  NV.highlight(ids, 'Ask', true); NV.pulseTo(ids);
}
async function doRetrieve(q) {
  q = (q ?? $('#askq').value).trim(); if (!q) return; $('#askq').value = q;
  const body = { q, src: A.src, author: A.author, k: A.k, preset: A.preset };
  const [lo, hi, mn, mx] = NV.range(); if (A.range && (lo > mn || hi < mx)) { body.from = Math.floor(lo); body.to = Math.ceil(hi); }
  if (A.ctl) A.ctl.abort(); const ctl = A.ctl = new AbortController(), id = A.req = (A.req || 0) + 1; A.busy = false;
  askBody.innerHTML = '<div class="empty">Searching…</div>';
  try { const res = await api('/api/retrieve', body, { signal: ctl.signal }); if (id !== A.req) return; A.res = res; A.ans = null; A.chosen = new Set(A.res.passages.map(p => p.id)); renderPassages(); lightUp(); }
  catch (e) { if (id !== A.req) return; A.res = null; askBody.innerHTML = `<div class="answer err">${esc(e.message)}</div>`; askBody.firstChild.appendChild(retryBtn(() => doRetrieve(q))); askFoot.classList.remove('show'); }
}
async function readSse(r, onEv) {
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let k;
    while ((k = buf.indexOf('\n\n')) >= 0) { const ln = buf.slice(0, k); buf = buf.slice(k + 2); if (ln.startsWith('data: ')) { try { onEv(JSON.parse(ln.slice(6))); } catch (e) {} } }
  }
}
async function doAnswer() {
  const items = A.res.passages.filter(p => A.chosen.has(p.id)).map(p => ({ id: p.id, hash: p.hash })); if (!items.length) return;
  if (A.ctl) A.ctl.abort(); const ctl = A.ctl = new AbortController(), id = A.req = (A.req || 0) + 1, q = A.res.q;
  A.busy = true; A.ans = { wait: 1 }; renderPassages(); askBody.scrollTop = 0;
  const t0 = performance.now(); let raf = 0;
  const paint = () => { raf = 0; const el = $('#ansText'); if (el && A.ans && A.ans.streaming) el.innerHTML = ansHtml(A.ans); };
  try {
    const r = await fetch('/api/answer/stream', { method: 'POST', signal: ctl.signal, cache: 'no-store', headers: { 'content-type': 'application/json', 'x-nerve-token': TOKEN }, body: JSON.stringify({ q, items, history: A.turns.slice(-6) }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'code ' + r.status); }
    let ctx = [];
    await readSse(r, ev => {
      if (id !== A.req) return;
      if (ev.type === 'ctx') ctx = ev.ctx;
      else if (ev.type === 'delta') { if (!A.ans.streaming) { A.ans = { text: '', ctx, streaming: 1, first: Math.round(performance.now() - t0) }; renderPassages(); } A.ans.text += ev.text; if (!raf) raf = requestAnimationFrame(paint); }
      else if (ev.type === 'done') { A.ans = { text: ev.text || (A.ans.text || ''), ctx, stopped: !!ev.stopped, first: A.ans.first }; }
      else if (ev.type === 'error') { A.ans = { err: ev.error, code: ev.code }; }
    });
    if (id !== A.req) return;
    if (A.ans.streaming) A.ans = { text: A.ans.text, ctx, first: A.ans.first };
  } catch (e) {
    if (id !== A.req) return;
    if (e.name === 'AbortError') A.ans = A.ans && A.ans.text ? { text: A.ans.text, ctx: A.ans.ctx, stopped: true } : { err: 'Stopped' };
    else A.ans = { err: 'Failed: ' + e.message };
  }
  A.busy = false;
  if (A.ans.text) { A.turns.push({ role: 'user', text: q }, { role: 'ai', text: A.ans.text, ctx: A.ans.ctx }); saveThread(); }
  renderPassages(); askBody.scrollTop = 0; loadMeta(); loadThreads();
}
function saveThread() { if (!A.tid) A.tid = 't' + Date.now().toString(36); api('/api/thread', { id: A.tid, preset: A.preset, turns: A.turns }).catch(() => {}); }
async function loadThreads() { try { A.threads = await api('/api/threads'); } catch (e) { A.threads = []; } renderThreads(); }
function renderThreads() {
  const t = A.threads || [];
  $('#thr').innerHTML = (A.turns.length ? '<button class="btn sm" id="thNew">New thread</button>' : '') + (t.length ? '<div class="dh">Threads</div>' + t.slice(0, 12).map(x => '<div class="throw"><button class="hq th' + (x.id === A.tid ? ' on' : '') + '" data-th="' + esc(x.id) + '">' + esc(x.title) + '<small>' + Math.round(x.n / 2) + ' ' + plural(Math.round(x.n / 2), 'answer', 'answers', 'answers') + '</small></button><button class="xb thx" data-thx="' + esc(x.id) + '" title="Delete thread" aria-label="Delete thread">×</button></div>').join('') : '');
}
async function openThread(id) {
  try {
    const t = await api('/api/thread?id=' + encodeURIComponent(id)); if (!t) return;
    A.tid = t.id; A.turns = t.turns || [];
    if (t.preset && A.preset !== t.preset) { A.preset = t.preset; store.set('preset', A.preset); scopeSummary(); }
    const last = A.turns[A.turns.length - 1], lq = [...A.turns].reverse().find(x => x.role === 'user');
    A.res = null; A.ans = last && last.role === 'ai' ? { text: last.text, ctx: last.ctx || [] } : null;
    askBody.innerHTML = '<div class="empty">Thread “' + esc(t.title) + '”. Ask a follow-up — earlier answers go to the model as context.</div>' + (A.ans ? '<div class="answer sel"><div class="at">' + ansHtml(A.ans) + '</div></div>' : '');
    askFoot.classList.remove('show'); renderThreads(); $('#askq').focus(); if (lq) $('#askq').placeholder = 'Follow-up to: ' + lq.text.slice(0, 40);
  } catch (e) { toast('The thread did not open: ' + e.message, null, null, 3000); }
}
async function claudeCheck() {
  const out = $('#clOut'); out.textContent = 'checking…';
  try {
    const s = await api('/api/claude'); $('#clLogin').hidden = !s.found;
    out.textContent = s.found ? 'Claude CLI found' + (s.version ? ' · ' + s.version : '') + (s.error ? ' · ' + s.error : '') : 'Not found. Install: ' + s.hint;
  } catch (e) { out.textContent = 'Failed: ' + e.message; }
}
function copyText(txt, msg) { try { navigator.clipboard.writeText(txt).then(() => toast(msg, null, null, 3000), () => toast('The clipboard is unavailable', null, null, 3000)); } catch (e) { toast('The clipboard is unavailable', null, null, 3000); } }
function copyContext() {
  const sel = A.res.passages.filter(p => A.chosen.has(p.id));
  const txt = `Answer only from the fragments of my notes below and cite the numbers [n]. Question: ${A.res.q}\n\n` + sel.map((p, k) => `[${k + 1}] ${p.t}${p.h ? ' — ' + p.h : ''} (${p.p})\n${p.text}`).join('\n\n');
  copyText(txt, 'Context copied — paste it into claude.ai');
}
function openAsk(on) {
  on = on ?? !ask.classList.contains('show');
  ask.classList.toggle('show', on); document.body.classList.toggle('asking', on); $('#bAsk').classList.toggle('on', on);
  if (on) { if (!A.meta) loadMeta(); if (!A.threads) loadThreads(); setTimeout(() => $('#askq').focus(), 30); if (A.res) lightUp(); }
  else NV.pulseTo([]);
}
$('#bAsk').onclick = e => { e.stopPropagation(); openAsk(); };
new MutationObserver(() => { if (!ask.classList.contains('show') && document.body.classList.contains('asking')) { document.body.classList.remove('asking'); NV.pulseTo([]); } }).observe(ask, { attributes: true, attributeFilter: ['class'] });
ask.querySelector('.ph .xb').onclick = () => openAsk(false);
$('#askf').onsubmit = e => { e.preventDefault(); doRetrieve(); };
ask.addEventListener('click', e => {
  const t = e.target;
  const chip = t.closest('[data-src]'); if (chip) { const id = chip.dataset.src; A.src = A.src.includes(id) ? A.src.filter(x => x !== id) : A.src.concat(id); if (!A.src.length) A.src = [id]; store.set('src', A.src); scopeSummary(); if (A.res) doRetrieve(A.res.q); return; }
  const sg = t.closest('[data-ak] button'); if (sg) { const k = sg.parentNode.dataset.ak; A[k] = k === 'k' ? +sg.dataset.v : sg.dataset.v; store.set(k, A[k]); scopeSummary(); if (A.res) doRetrieve(A.res.q); return; }
  const hq = t.closest('.hq'); if (hq) { doRetrieve(hq.dataset.q); return; }
  const cite = t.closest('.cite'); if (cite) { const el = ask.querySelector(`.psg[data-id="${CSS.escape(cite.dataset.cid)}"]`); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 900); const i = +el.querySelector('b').dataset.i; if (i >= 0) NV.select(i, true); } return; }
  if (t.id === 'askGo') { doAnswer(); return; }
  if (t.id === 'ansStop') { if (A.ctl) A.ctl.abort(); return; }
  if (t.id === 'ansSave') { if (A.ans && A.ans.text) api('/api/answer/save', { q: A.res ? A.res.q : (A.turns.slice().reverse().find(x => x.role === 'user') || {}).text, text: A.ans.text, ctx: A.ans.ctx }).then(r => { A.ans.saved = r.path; renderPassages(); toast('Saved: ' + r.path, null, null, 3500); }, e => toast('Not saved: ' + e.message, null, null, 3500)); return; }
  if (t.id === 'clCheck') { claudeCheck(); return; }
  if (t.id === 'clLogin') { api('/api/claude/login', {}).then(r => { $('#clOut').textContent = r.ok ? 'The sign-in window is open — sign in and press “Check”' : r.error; }, e => { $('#clOut').textContent = e.message; }); return; }
  if (t.id === 'thNew') { A.tid = null; A.turns = []; A.res = null; A.ans = null; $('#askq').placeholder = 'A question about your notes'; renderAskEmpty(); renderThreads(); return; }
  const thx = t.closest('[data-thx]'); if (thx) { api('/api/thread/delete', { id: thx.dataset.thx }).then(() => { if (A.tid === thx.dataset.thx) { A.tid = null; A.turns = []; } loadThreads(); }); return; }
  const th = t.closest('[data-th]'); if (th) { openThread(th.dataset.th); return; }
  if (t.id === 'askCopy') { copyContext(); return; }
  if (t.id === 'ansCopy') { copyText(A.ans.text, 'Answer copied'); return; }
  const psg = t.closest('.psg'); if (!psg) return;
  if (t.matches('input')) { const id = psg.dataset.id; t.checked ? A.chosen.add(id) : A.chosen.delete(id); renderPassages(); lightUp(); return; }
  if (t.matches('b[data-i]')) { const i = +t.dataset.i; if (i >= 0) NV.select(i, true); return; }
  if (t.closest('p')) psg.classList.toggle('open');
});
$('#askRange').onchange = e => { A.range = e.target.checked; store.set('range', A.range); scopeSummary(); if (A.res) doRetrieve(A.res.q); };
$('#scope').addEventListener('toggle', scopeSummary);

const R = { mode: store.get('recMode', 'waves'), metric: store.get('wvMetric', 'd'), win: store.get('wvWin', 26), hidden: new Set(store.get('wvHidden', [])), changes: null, arch: null, archQ: '', moved: false };
function renderRecord() {
  recPane.innerHTML = `<div class="sub seg" id="recSeg"><button data-v="waves">Waves</button><button data-v="changes">Edits</button><button data-v="archive">Archive</button></div><div id="recBody"></div>`;
  recPane.querySelectorAll('#recSeg button').forEach(b => { b.classList.toggle('on', b.dataset.v === R.mode); b.onclick = () => { R.mode = b.dataset.v; store.set('recMode', R.mode); renderRecord(); }; });
  ({ waves: renderWaves, changes: renderChanges, archive: renderArchive })[R.mode]();
}
function renderWaves() {
  const body = $('#recBody');
  body.innerHTML = `<div class="lead">Each line is a topic: how many notes ${R.metric === 'd' ? 'created' : 'updated'} per week. The grey area is all notes. Click a week to show it in the brain.</div>
    <div class="sub seg" data-w="metric"><button data-v="d">New</button><button data-v="u">Updated</button></div>
    <div class="sub seg" data-w="win"><button data-v="13">3 Mo</button><button data-v="26">6 Mo</button><button data-v="52">Year</button><button data-v="0">All</button></div>
    <canvas class="wv" id="wv"></canvas><div class="ins" id="wvIns"></div><div class="dh"><span>Topics</span><span>in the period · 4 wk</span></div><div id="wvLg"></div>`;
  body.querySelectorAll('[data-w]').forEach(g => g.querySelectorAll('button').forEach(b => {
    b.classList.toggle('on', String(R[g.dataset.w]) === b.dataset.v);
    b.onclick = () => { R[g.dataset.w] = g.dataset.w === 'win' ? +b.dataset.v : b.dataset.v; store.set(g.dataset.w === 'win' ? 'wvWin' : 'wvMetric', R[g.dataset.w]); renderWaves(); };
  }));
  const [, , mn] = NV.range(), end = today + 1, start = R.win ? end - R.win * 7 : Math.floor(mn), NB = Math.max(4, Math.ceil((end - start) / 7));
  const day = i => R.metric === 'd' ? nodes[i].d : (nodes[i].u || nodes[i].d), bin = d => Math.floor((d - start) / 7);
  const all = new Float32Array(NB), per = O.map(() => new Float32Array(NB));
  nodes.forEach((n, i) => { const b = bin(day(i)); if (b < 0 || b >= NB) return; all[b]++; (n.o || []).forEach(k => per[k][b]++); });
  const sm = a => Float32Array.from(a, (_, b) => { let s = 0, w = 0; for (let k = -1; k <= 1; k++) { const q = b + k; if (q < 0 || q >= NB) continue; const ww = k ? 1 : 2; s += a[q] * ww; w += ww; } return s / w; });
  const lines = per.map(sm), allS = sm(all);
  const sum = (a, f, t) => { let s = 0; for (let b = Math.max(0, f); b < Math.min(NB, t); b++) s += a[b]; return s; };
  const stats = O.map((g, k) => { const l4 = sum(per[k], NB - 4, NB), p4 = sum(per[k], NB - 8, NB - 4); return { k, tot: sum(per[k], 0, NB), l4, p4, gr: (l4 - p4) / Math.max(1, p4) }; });
  const cv = $('#wv'), dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext('2d'), pad = { l: 4, r: 4, t: 8, b: 18 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const X = b => pad.l + (NB === 1 ? iw / 2 : b / (NB - 1) * iw);
  let hov = -1;
  function draw() {
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const mA = Math.max(1, ...allS), mL = Math.max(1, ...lines.filter((_, k) => !R.hidden.has(k)).flatMap(l => [...l]));
    c.beginPath(); c.moveTo(X(0), pad.t + ih); allS.forEach((v, b) => c.lineTo(X(b), pad.t + ih - v / mA * ih)); c.lineTo(X(NB - 1), pad.t + ih); c.closePath(); c.fillStyle = '#17191b'; c.fill();
    c.strokeStyle = '#1c1e20'; c.lineWidth = 1; for (let g = 1; g <= 3; g++) { const y = Math.round(pad.t + ih * g / 4) + .5; c.beginPath(); c.moveTo(pad.l, y); c.lineTo(W - pad.r, y); c.stroke(); }
    const order = stats.slice().sort((a, b) => a.tot - b.tot);
    for (const { k } of order) {
      if (R.hidden.has(k)) continue; const l = lines[k];
      c.beginPath(); l.forEach((v, b) => { const x = X(b), y = pad.t + ih - v / mL * ih; b ? c.lineTo(x, y) : c.moveTo(x, y); });
      c.strokeStyle = O[k].color; c.globalAlpha = hov >= 0 ? .9 : .85; c.lineWidth = 1.6; c.lineJoin = 'round'; c.stroke(); c.globalAlpha = 1;
    }
    c.fillStyle = '#949494'; c.font = '11px Inter,Segoe UI,system-ui,sans-serif'; c.textBaseline = 'bottom';
    let lastX = -99; for (let b = 0; b < NB; b++) { const d = new Date((start + b * 7) * DAYMS); if (d.getUTCDate() > 7) continue; const x = X(b); if (x - lastX < 40) continue; c.fillText(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][d.getUTCMonth()], x, H); lastX = x; }
    if (hov >= 0) {
      const x = X(hov); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(Math.round(x), pad.t, 1, ih);
      const top = stats.filter(s => !R.hidden.has(s.k) && per[s.k][hov]).sort((a, b) => per[b.k][hov] - per[a.k][hov]).slice(0, 4);
      const ws = new Date((start + hov * 7) * DAYMS), lab = [`${ws.getUTCDate()}.${ws.getUTCMonth() + 1} · ${all[hov]} ${plural(all[hov], 'note', 'notes', 'notes')}`].concat(top.map(s => `${O[s.k].name} ${per[s.k][hov]}`));
      c.font = '11px Inter,Segoe UI,system-ui,sans-serif'; const tw = Math.max(...lab.map(s => c.measureText(s).width)) + 16, th = lab.length * 15 + 8, tx = Math.min(W - tw - 2, Math.max(2, x + 8)), ty = pad.t + 2;
      c.fillStyle = 'rgba(32,34,36,.96)'; c.beginPath(); c.roundRect ? c.roundRect(tx, ty, tw, th, 8) : c.rect(tx, ty, tw, th); c.fill();
      lab.forEach((s, j) => { c.fillStyle = j ? (O[top[j - 1].k].color) : '#fff'; c.textBaseline = 'top'; c.fillText(s, tx + 8, ty + 5 + j * 15); });
    }
  }
  draw();
  const bAt = e => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(NB - 1, Math.round((e.clientX - r.left - pad.l) / iw * (NB - 1)))); };
  cv.onpointermove = e => { const b = bAt(e); if (b !== hov) { hov = b; draw(); } };
  cv.onpointerleave = () => { hov = -1; draw(); };
  cv.onclick = e => { const b = bAt(e), d0 = start + b * 7; NV.setRange(d0, d0 + 7); toast(`Showing the week of ${fmtShort(d0)} — double-click the timeline below to reset`, null, null, 3500); };
  const vis = stats.filter(s => s.tot), up = vis.filter(s => s.l4 >= 3).sort((a, b) => b.gr - a.gr)[0], quiet = vis.filter(s => s.p4 >= 3).sort((a, b) => a.gr - b.gr)[0];
  const chg = s => `<i>${s.p4} → ${s.l4} in 4 weeks</i>`;
  $('#wvIns').innerHTML = vis.length ? [up && up.gr > 0.15 ? `Growing: <b style="color:${O[up.k].color}">${esc(O[up.k].name)}</b> ${chg(up)}` : '',
    quiet && quiet.gr < -0.3 && (!up || quiet.k !== up.k) ? `slowing down: <b style="color:${O[quiet.k].color}">${esc(O[quiet.k].name)}</b> ${chg(quiet)}` : ''].filter(Boolean).join(' · ') || '<i>Steady: no sharp changes in 4 weeks.</i>' : '<i>Nothing in this period.</i>';
  $('#wvLg').innerHTML = stats.slice().sort((a, b) => b.tot - a.tot).map(s => `<div class="lg${R.hidden.has(s.k) ? ' off' : ''}" data-k="${s.k}" title="Click — hide or show the line · double click — open the topic"><i class="dot" style="background:${O[s.k].color}"></i><span>${esc(O[s.k].name)}</span><small>${s.tot}</small><em class="${s.gr > 0.15 ? 'up' : 'dn'}">${s.l4}${s.gr > 0.15 ? ' ↑' : s.gr < -0.3 ? ' ↓' : ''}</em></div>`).join('');
  $('#wvLg').onclick = e => { const r = e.target.closest('[data-k]'); if (!r) return; const k = +r.dataset.k; R.hidden.has(k) ? R.hidden.delete(k) : R.hidden.add(k); store.set('wvHidden', [...R.hidden]); r.classList.toggle('off'); draw(); };
  $('#wvLg').ondblclick = e => { const r = e.target.closest('[data-k]'); if (r) NV.selectOrgan(+r.dataset.k); };
}
let wvT = 0;
addEventListener('resize', () => { clearTimeout(wvT); wvT = setTimeout(() => { if ($('#wv') && left.classList.contains('show')) renderWaves(); }, 150); });
const ST = { A: ['A', 'new'], M: ['M', 'edit'], D: ['D', 'deleted'], R: ['R', 'moved'] };
async function renderChanges() {
  const body = $('#recBody');
  body.innerHTML = '<div class="lead">If the folder is a git repository, every commit is kept in git — <b>any version of any note</b> can be restored; deleted notes go to the archive instead of disappearing.</div><div class="empty">Reading history…</div>';
  try { R.changes = await api('/api/changes?n=150'); } catch (e) { body.querySelector('.empty').textContent = e.message; return; }
  const days = new Map(), rank = { A: 4, D: 3, R: 2, M: 1 };
  for (const ev of R.changes) {
    const d = new Date(ev.t), key = d.toDateString(); if (!days.has(key)) days.set(key, { d, m: new Map() });
    const m = days.get(key).m, prev = m.get(ev.p); if (!prev || rank[ev.st] > rank[prev.st]) m.set(ev.p, ev);
  }
  const tday = new Date().toDateString(), yday = new Date(Date.now() - DAYMS).toDateString();
  let html = '';
  for (const [key, { d, m }] of days) {
    html += `<div class="dh"><span>${key === tday ? 'Today' : key === yday ? 'Yesterday' : d.toLocaleDateString('en-US', { day: 'numeric', month: 'long' })}</span><span>${m.size}</span></div>`;
    html += [...m.values()].map(ev => `<div class="ev" data-p="${esc(ev.p)}" data-c="${esc(ev.c)}" data-st="${esc(ev.st)}"><span class="st ${esc(ev.st)}">${(ST[ev.st] || ['', ev.st])[1]}</span><div class="nm"><div>${esc(noteName(ev.p))}</div><small>${esc(folder(ev.p))} · ${new Date(ev.t).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</small></div></div>`).join('');
  }
  body.innerHTML = body.querySelector('.lead').outerHTML + (html || '<div class="empty">No edits.</div>');
  body.onclick = e => {
    const r = e.target.closest('.ev'); if (!r) return;
    const i = byP.get(r.dataset.p); if (i != null && r.dataset.st !== 'D') { NV.select(i, true); return; }
    if (r.dataset.st === 'D') openArchived({ p: r.dataset.p, t: noteName(r.dataset.p), c: r.dataset.c }); else toast('This note is no longer in place — see “Archive”', null, null, 3000);
  };
}
async function openArchived(x) {
  try {
    const v = await api(`/api/version?p=${encodeURIComponent(x.p)}&c=${encodeURIComponent(x.c + '^')}`);
    openViewer({ title: x.t, sub: `${x.p} · deleted ${x.at ? dt(x.at) : ''}`, text: v.text, note: 'Deleted notes do not disappear: the last version stays in git. Restore puts the note back in its place.',
      actions: [{ label: 'Restore to the folder', pri: 1, fn: async () => { const r = await api('/api/restore', { p: x.p, c: x.c }); toast(`Restored: ${noteName(r.p)} — the brain will rebuild itself`, null, null, 4000); R.arch = null; } }] });
  } catch (e) { toast('Do not open: ' + e.message, null, null, 4000); }
}
let archT = 0;
async function renderArchive() {
  const body = $('#recBody');
  body.innerHTML = `<input class="fi" id="archQ" placeholder="Search the archive" value="${esc(R.archQ)}" autocomplete="off" spellcheck="false"><label class="chk"><input type="checkbox" id="archMoved"${R.moved ? ' checked' : ''}> Show moved notes (the name lives elsewhere)</label><div id="archList"><div class="empty">Reading the archive…</div></div>`;
  const load = async () => {
    try {
      const j = await api(`/api/archive?limit=150&moved=${R.moved ? 1 : 0}&q=${encodeURIComponent(R.archQ)}`); R.arch = j;
      $('#archList').innerHTML = `<div class="lead">The archive holds <b>${num(j.total - j.hidden)}</b> deleted ${plural(j.total - j.hidden, 'note', 'notes', 'notes')} and ${num(j.hidden)} moved notes — none are lost.${j.n > j.items.length ? ` Showing ${j.items.length} latest of ${num(j.n)}.` : ''}</div>` +
        (j.items.map((x, k) => `<div class="ev" data-k="${k}"><span class="st D">${x.moved ? 'moved' : 'archive'}</span><div class="nm"><div>${esc(x.t)}</div><small>${esc(folder(x.p))} · ${dt(x.at)}</small></div></div>`).join('') || '<div class="empty">Nothing.</div>');
    } catch (e) { $('#archList').innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
  };
  $('#archQ').oninput = e => { R.archQ = e.target.value; clearTimeout(archT); archT = setTimeout(load, 250); };
  $('#archMoved').onchange = e => { R.moved = e.target.checked; load(); };
  $('#archList').onclick = e => { const r = e.target.closest('[data-k]'); if (r && R.arch) openArchived(R.arch.items[+r.dataset.k]); };
  load();
}

const histCache = new Map(), HIST_MAX = 50;
const histPut = (k, v) => { histCache.delete(k); histCache.set(k, v); while (histCache.size > HIST_MAX) histCache.delete(histCache.keys().next().value); };
window.__nerveCard = async (i, el) => {
  if (!online) return;
  const n = nodes[i], box = h('div', 'hist', `<h4>History <span class="meta" style="font-weight:400"></span></h4><div class="meta">reading history…</div>`); el.appendChild(box);
  let list = histCache.get(n.p);
  if (!list) { try { list = await api('/api/history?p=' + encodeURIComponent(n.p)); histPut(n.p, list); } catch (e) { box.lastChild.textContent = e.message; return; } }
  if (NV.sel() !== i) return;
  box.querySelector('h4 span').textContent = list.length ? `· ${list.length} ${plural(list.length, 'version', 'versions', 'versions')}` : '';
  box.lastChild.outerHTML = list.length ? list.slice(0, 8).map((v, k) => `<div class="lk" data-v="${k}"><span>${dt(v.t)}${k === 0 ? ' · latest' : ''}</span><small>+${v.add} −${v.del}</small></div>`).join('') + (list.length > 8 ? `<div class="meta">first — ${dt(list[list.length - 1].t)}</div>` : '')
    : '<div class="meta">No git history for this note yet (git is optional).</div>';
  box.onclick = async e => {
    const r = e.target.closest('[data-v]'); if (!r) return; e.stopPropagation();
    const v = list[+r.dataset.v];
    try {
      const j = await api(`/api/version?p=${encodeURIComponent(n.p)}&c=${encodeURIComponent(v.c)}&at=${encodeURIComponent(v.at)}`);
      openViewer({ title: n.t, sub: `version of ${dt(v.t)} · +${v.add} −${v.del}${v.at !== n.p ? ' · then: ' + v.at : ''}`, text: j.text, diff: j.diff, note: 'Restore — the current text is first saved as a snapshot, nothing is lost.',
        actions: +r.dataset.v === 0 && !j.diff ? [] : [{ label: 'Restore this version', confirm: 'Restore for sure? Press again', fn: async () => {
          let r = await api('/api/revert', { p: n.p, c: v.c, at: v.at });
          if (r.ask) { if (!confirm(`“${n.t}” — your own note. Restore the version of ${dt(v.t)}? The current text will be saved as a snapshot.`)) return; r = await api('/api/revert', { p: n.p, c: v.c, at: v.at, confirm: 'me' }); }
          histCache.delete(n.p); toast('Version restored — the brain will rebuild itself', null, null, 4000); } }] });
    } catch (err) { toast('Do not open: ' + err.message, null, null, 4000); }
  };
};

const Gd = { data: null, mode: 'link' };
function setBadge(n) { $('#gBadge').textContent = n || ''; $('#gBadge2').textContent = n || ''; }
async function loadGarden(run) {
  try { Gd.data = await api(run ? '/api/garden/run' : '/api/garden', run ? {} : undefined); setBadge(Gd.data.proposals.length); } catch (e) { Gd.err = e.message; }
}
async function renderGarden(run) {
  if (!Gd.data || run) { gardenPane.innerHTML = '<div class="empty">The gardener is looking at your notes…</div>'; await loadGarden(run); }
  if (!Gd.data) { gardenPane.innerHTML = `<div class="empty">${esc(Gd.err || 'no data')}</div>`; return; }
  const g = Gd.data, links = g.proposals.filter(p => p.kind === 'link'), dups = g.proposals.filter(p => p.kind === 'dup'), list = Gd.mode === 'dup' ? dups : links;
  gardenPane.innerHTML = `<div class="lead">The gardener finds notes that talk about the same thing but are not linked, and possible duplicates. <b>It changes nothing until you press “Accept”</b>; an accepted link goes into a separate block <b>&gt; [!agent] Links</b> at the end of the note — your own text is not touched.</div>
    <div class="kp"><div><b>${g.proposals.length}</b><small>suggested</small></div><div><b>${g.decided.accept}</b><small>accepted</small></div><div><b>${g.decided.reject}</b><small>rejected</small></div></div>
    <div class="lead">Run №${g.run.run} · scheme ${esc(g.run.schema)} · reviewed ${num(g.run.scanned)} live notes of ${num(g.run.total)} · ${g.run.ms} ms</div>
    <div class="sub" style="align-items:center"><div class="seg" id="gSeg"><button data-v="link">Links · ${links.length}</button><button data-v="dup">Duplicates · ${dups.length}</button></div><span class="sp"></span><button class="btn sm ghost" id="gRun">Run again</button></div>
    <div id="gList">${list.length ? list.map(p => `<div class="gp" data-id="${esc(p.id)}">
      <div class="pr"><a data-p="${esc(p.a)}">${esc(p.at)}</a><i>${p.kind === 'dup' ? 'almost identical to' : 'is not linked to'}${p.orphan ? '<span class="tag">orphan</span>' : ''}</i><a data-p="${esc(p.b)}">${esc(p.bt)}</a></div>
      <div class="sh">${p.shared.map(s => `<span>${esc(s)}</span>`).join('')}</div>
      <div class="ga">${p.kind === 'link' ? `<button class="btn sm pri" data-v="accept" title="Will add [[${esc(p.bt)}]] to the “Links” block of the note “${esc(p.at)}”">Link</button><button class="btn sm" data-v="reject">Not related</button>`
        : `<button class="btn sm" data-v="reject">Different</button><button class="btn sm" data-v="accept" title="Mark as reviewed — you merge them yourself">Reviewed</button>`}<button class="btn sm ghost" data-show="1">Show</button><small>${Math.round(p.cos * 100)}%</small></div></div>`).join('')
      : `<div class="empty">${Gd.mode === 'dup' ? 'No duplicates in sight.' : 'No missing links in sight — the garden is tidy.'}</div>`}</div>`;
  gardenPane.querySelectorAll('#gSeg button').forEach(b => { b.classList.toggle('on', b.dataset.v === Gd.mode); b.onclick = () => { Gd.mode = b.dataset.v; renderGarden(); }; });
  $('#gRun').onclick = () => renderGarden(true);
}
gardenPane.addEventListener('click', async e => {
  const a = e.target.closest('a[data-p]'); if (a) { const i = byP.get(a.dataset.p); if (i != null) NV.select(i, true); return; }
  const card = e.target.closest('.gp'); if (!card) return;
  const p = Gd.data.proposals.find(x => x.id === card.dataset.id); if (!p) return;
  if (e.target.closest('[data-show]')) { const ids = [byP.get(p.a), byP.get(p.b)].filter(i => i != null); NV.highlight(ids, 'Garden', true); NV.pulseTo(ids); clearTimeout(Gd.showT); Gd.showT = setTimeout(() => { if (!ask.classList.contains('show')) NV.pulseTo([]); }, 6000); return; }
  const b = e.target.closest('[data-v]'); if (!b) return;
  card.querySelectorAll('button').forEach(x => { x.disabled = true; });
  try {
    const r = await api('/api/garden/decide', { id: p.id, verdict: b.dataset.v, into: b.dataset.into });
    if (r.ask) {
      card.querySelector('.ga').innerHTML = `<small>Both notes are yours. Where should the block go? “Links”?</small><button class="btn sm pri" data-v="accept" data-into="${esc(p.a)}">To “${esc(p.at)}”</button><button class="btn sm" data-v="accept" data-into="${esc(p.b)}">To “${esc(p.bt)}”</button><button class="btn sm ghost" data-v="reject">Cancel</button>`;
      return;
    }
    Gd.data.proposals = Gd.data.proposals.filter(x => x.id !== p.id); Gd.data.decided[b.dataset.v]++; setBadge(Gd.data.proposals.length);
    if (r.wrote) toast(`Link added to “${noteName(r.wrote)}” — the brain will rebuild itself`, null, null, 3500);
    card.classList.add('out'); setTimeout(() => renderGarden(), 260);
  } catch (err) { card.querySelectorAll('button').forEach(x => { x.disabled = false; }); toast(err.message, null, null, 4000); }
});

let reloadPending = false;
function reloadKeep() {
  try { const [lo, hi, mn, mx] = NV.range(), c = NV.cam;
    sessionStorage.setItem('nerve2.keep', JSON.stringify({ sel: NV.sel() >= 0 ? nodes[NV.sel()].p : null, ask: ask.classList.contains('show') ? $('#askq').value : null, tab: left.classList.contains('show') ? tab : null,
      cam: { tx: c.tx, ty: c.ty, tz: c.tz, r: c.r, th: c.th, ph: c.ph }, range: lo > mn || hi < mx ? [lo, hi] : null, q: $('#q') ? $('#q').value : '' })); } catch (e) {}
  location.reload();
}
function tokenGone() {
  try { const t = +sessionStorage.getItem('nerve2.tokReload') || 0; if (Date.now() - t < 15000) return; sessionStorage.setItem('nerve2.tokReload', String(Date.now())); } catch (e) {}
  reloadKeep();
}
let srvPid = null, pidWatch = 0;
if (online) fetch('/api/ping', { cache: 'no-store' }).then(r => r.json()).then(j => { srvPid = j.pid; }).catch(() => {});
function watchPid() {
  if (pidWatch) return;
  pidWatch = setInterval(async () => {
    try { const j = await (await fetch('/api/ping', { cache: 'no-store' })).json(); clearInterval(pidWatch); pidWatch = 0; if (srvPid && j.pid !== srvPid) tokenGone(); } catch (e) {}
  }, 2000);
}
if (online && window.EventSource) {
  let es = null, esBlur = false;
  const openEs = () => {
    if (es || document.hidden || esBlur) return;
    es = new EventSource('/api/events?t=' + encodeURIComponent(TOKEN));
    es.onopen = () => { setOffline(false); live.className = 'on'; live.title = 'Auto-rebuild is on: the brain rebuilds itself when notes change'; };
    es.onerror = () => { watchPid(); setOffline(true); live.className = ''; live.title = 'No connection to the rebuild server'; };
    es.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.type === 'todoist') { window.__nerveHUD && window.__nerveHUD.todoist && window.__nerveHUD.todoist(); return; }
      if (m.type === 'rebuilt') {
        live.classList.add('busy'); setTimeout(() => live.classList.remove('busy'), 3000);
        histCache.clear(); Gd.data = null; loadGarden().then(() => { if (tab === 'garden' && left.classList.contains('show')) renderGarden(); });
        if (tab === 'record' && left.classList.contains('show') && R.mode !== 'waves') renderRecord();
        if (!m.ok) { toast('Rebuild failed: ' + (m.err || 'see nerve/agent/server.log'), null, null, 8000); return; }
        const what = `${m.n} ${plural(m.n, 'change', 'changes', 'changes')}${m.delta > 0 ? ` · +${m.delta} ${plural(m.delta, 'new', 'new', 'new')}` : m.delta < 0 ? ` · ${-m.delta} ${plural(-m.delta, 'note removed', 'notes removed', 'notes removed')}` : ''}`;
        void what;
      }
    };
  };
  const closeEs = () => { if (es) { try { es.close(); } catch (e) {} es = null; } };
  const syncEs = () => { if (document.hidden || esBlur) closeEs(); else openEs(); };
  document.addEventListener('visibilitychange', syncEs);
  addEventListener('blur', () => { esBlur = true; syncEs(); });
  addEventListener('focus', () => { esBlur = false; syncEs(); });
  openEs();
}
loadGarden();

addEventListener('keydown', e => {
  if (e.key === 'Escape' && vw.classList.contains('show')) { closeViewer(); e.stopImmediatePropagation(); return; }
  if (e.target.matches && e.target.matches('input,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'ф') { e.preventDefault(); openAsk(); } else if (k === 'h' || k === 'р') openTab('record'); else if (k === 'g' || k === 'п') openTab('garden');
}, true);
try {
  const keep = JSON.parse(sessionStorage.getItem('nerve2.keep') || 'null'); sessionStorage.removeItem('nerve2.keep');
  if (keep) {
    if (keep.tab) openTab(keep.tab, true);
    if (keep.cam) for (const k in keep.cam) if (Number.isFinite(keep.cam[k])) NV.cam[k] = keep.cam[k];
    if (keep.range) NV.setRange(keep.range[0], keep.range[1]);
    if (keep.q && $('#q')) { $('#q').value = keep.q; $('#q').dispatchEvent(new Event('input')); }
    if (keep.sel && byP.has(keep.sel)) setTimeout(() => NV.select(byP.get(keep.sel), true), 300);
    if (keep.ask != null) { openAsk(true); if (keep.ask) doRetrieve(keep.ask); }
  } else { const t = store.get('tab', null); if (t && t !== 'overview') openTab(t, true); }
} catch (e) {}
window.__nerveUI = { api, toast, h, store, openAsk, openTrading, openMiss, openTab, retryBtn, reloadKeep, online: () => online };
window.dispatchEvent(new Event('nerve-ui'));
}
if (window.__nerve) boot(); else addEventListener('nerve-ready', boot);
})();
