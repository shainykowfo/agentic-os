(function () {
'use strict';
const addr = new URLSearchParams(location.search);
if (addr.get('hud') === '3') return;
window.__J4 = true;
document.documentElement.classList.add('j4');
addEventListener('keydown', e => { if (e.key === 'Escape') window.__j4Esc = (window.__j4Esc || 0) + 1; }, true);

const ROOT = ['#top', '#j4kpi', '#j4left', '#j4right', '#j4stage', '#j4status', '#j4viewMod'];
const G = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  today: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="m9 15 2 2 4-4"/>',
  next: '<path d="M5 12h12M13 7l5 5-5 5"/>',
  areas: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  agents: '<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.6L12 15l-1.8-4.4L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  view: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  goal: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  saved: '<path d="M4 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 8V7a2 2 0 0 1 2-2h10"/><circle cx="16" cy="14" r="1.2"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="m12 16 4-5"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  spark: '<path d="M12 3l2 6.5L20.5 12 14 14.5 12 21l-2-6.5L3.5 12 10 9.5z"/>',
  free: '<path d="M4 15c3-6 13-6 16 0"/><path d="M12 5v2M6 7l1 1.5M18 7l-1 1.5"/><path d="M3 19h18"/>'
};
const gi = (g, cls = '') => '<i class="gi ' + cls + '" aria-hidden="true"><svg viewBox="0 0 24 24">' + (G[g] || '') + '</svg></i>';
const APP = {
  claude: ['a-claude', '<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" stroke-width="2.4"/>'],
  codex: ['a-open', '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 10l3 2-3 2M13 15h3"/>'],
  opencode: ['a-open', '<path d="m9 7-5 5 5 5M15 7l5 5-5 5"/>'],
  freecode: ['a-free', '<path d="M9 4c-2 0-3 1-3 3v2c0 1.5-1 3-2.5 3C5 12 6 13.5 6 15v2c0 2 1 3 3 3M15 4c2 0 3 1 3 3v2c0 1.5 1 3 2.5 3-1.5 0-2.5 1.5-2.5 3v2c0 2-1 3-3 3"/>'],
  antigravity: ['a-anti', '<ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)"/><circle cx="12" cy="12" r="2.2" fill="#fff"/>'],
  freebuff: ['a-buff', '<path d="M13 3 5 13.5h6L10 21l9-11h-6z"/>'],
  deepai: ['a-deep', '<circle cx="12" cy="12" r="8"/><path d="M8 12h8M12 8v8"/>']
};
const appOf = a => { const k = String(a.id || a.name || '').toLowerCase().replace(/[^a-z]/g, ''); for (const x in APP) if (k.startsWith(x) || k.includes(x)) return APP[x]; return ['a-def', '<circle cx="12" cy="12" r="5"/>']; };
const TOOL = ['read', 'edit', 'bash', 'search', 'web', 'mcp', 'task'];
const VERB = { read: 'Reading', edit: 'Editing', write: 'Writing', bash: 'Running', search: 'Searching', web: 'Browsing', mcp: 'MCP', task: 'Task', msg: 'Message' };
const MAP = { read: 'read', edit: 'edit', write: 'edit', bash: 'bash', search: 'search', web: 'web', mcp: 'mcp', task: 'task', msg: 'task' };

const EN = {};
const LANG = () => 'en';
const T = s => LANG() !== 'en' ? s : EN[s] != null ? EN[s] : (window.__t ? window.__t(s) : s);

function boot() {
  const NV = window.__nerve, UI = window.__nerveUI;
  if (!NV || !UI) return;
  if (window.__J4B) return; window.__J4B = true;
  const esc = NV.esc, api = UI.api, openAsk = UI.openAsk;
  if (window.__nervePalette) window.__nervePalette.mount();
  const $ = s => document.querySelector(s);
  const DAY = 864e5;
  const WD = { ru: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
  const S = { TD: null, GOAL: null, PROBE: null, AG: null, ACT: { err: '', items: [] }, CTX: null, RT: null, PING: null };
  const pad = n => String(n).padStart(2, '0');
  const d0 = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const endDay = () => d0() + DAY;
  const hhmmss = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
  const hhmm = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const wd = ts => WD[LANG()][new Date(ts).getDay()];
  const dm = ts => { const d = new Date(ts); if (LANG() === 'en') return `${wd(ts)} ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`; return `${wd(ts)} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}`; };
  const ru = (n, a, b, c) => { const m = n % 10, k = n % 100; return m === 1 && k !== 11 ? a : m >= 2 && m <= 4 && (k < 12 || k > 14) ? b : c; };
  const pl = (n, a, b, c, e1, e2) => LANG() === 'en' ? (n === 1 ? e1 : e2) : ru(n, a, b, c);
  const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
  const num = n => Number(n).toLocaleString(LANG() === 'en' ? 'en-US' : 'en-US');
  const kk = n => { const v = Number(n); return v >= 1e6 ? Math.round(v / 1e6 * 10) / 10 + 'M' : v >= 1000 ? Math.round(v / 1000) + 'k' : String(v); };
  const base = p => String(p || '').split(/[\\/]/).pop();
  const ago = t => {
    const ms = Date.now() - (typeof t === 'number' ? t : Date.parse(t)), en = LANG() === 'en';
    if (!Number.isFinite(ms) || ms < 0) return T('now');
    const s = Math.round(ms / 1000);
    if (s < 60) return s + (en ? 's ago' : ' s ago');
    const m = Math.round(s / 60);
    if (m < 60) return m + (en ? 'm' : ' min');
    const h = Math.round(m / 60);
    if (h < 24) return h + (en ? 'h' : ' h');
    return Math.round(h / 24) + (en ? 'd' : ' d');
  };
  const ring = (pct, cls = '') => '<span class="l-ring ' + cls + '" style="--p:' + Math.max(0, Math.min(100, pct)).toFixed(1) + '"><b>' + Math.round(pct) + '</b></span>';
  const pill = (pct, cls = '') => '<span class="l-pill ' + cls + '"><i style="width:' + Math.max(3, Math.min(100, pct)).toFixed(1) + '%"></i></span>';
  const tag = (t, cls, title) => '<span class="l-tag ' + cls + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(t) + '</span>';
  const h = (ic, cls, key, metaId) => `<div class="l-h">${gi(ic, cls)}<b data-i="${key}">${T(key)}</b><span class="meta" id="${metaId}"></span></div>`;

  const brand = document.querySelector('.brand'), brandB = document.querySelector('.brand b'), brandS = document.querySelector('.brand .sub');
  const APPN = NV.D.app || { brand: 'Agentic OS', short: '' };
  if (brandB) brandB.textContent = APPN.brand;
  if (brandS) brandS.textContent = '';
  if (brand && !brand.querySelector('.l-logo')) { const lg = document.createElement('i'); lg.className = 'l-logo'; lg.setAttribute('aria-hidden', 'true'); brand.insertBefore(lg, brand.firstChild); }

  const nav = $('#navPill');
  if (nav) {
    if (!$('#j4hud')) {
      const b = document.createElement('button'); b.className = 'lnk'; b.id = 'j4hud'; b.textContent = NV.D.app && !NV.D.app.personal && NV.D.app.home || 'HUD'; b.title = T('Home');
      nav.insertBefore(b, nav.firstChild);
      b.onclick = () => {
        for (const s of ['#left', '#card', '#ask', '#trd']) { const e = $(s); if (e) e.classList.remove('show'); }
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        try { NV.clearAll(); } catch (e) {}
      };
    }
    const nums = { j4hud: '01', bToday: '02' };
    const number = () => { for (const id in nums) { const b = document.getElementById(id); if (b) b.dataset.n = nums[id]; } const bt = document.getElementById('bToday'); if (bt && !bt.dataset.i) { bt.dataset.i = 'Today'; bt.textContent = T('Today'); } };
    number(); setTimeout(number, 200); setTimeout(number, 1200);
    const syncTab = () => {
      const t = document.getElementById('tdy'), on = !!(t && t.classList.contains('show'));
      const bt = document.getElementById('bToday'), bh = document.getElementById('j4hud');
      if (bt) bt.classList.toggle('on', on); if (bh) bh.classList.toggle('on', !on);
    };
    const watchTdy = (n) => {
      const t = document.getElementById('tdy'); syncTab();
      if (t) new MutationObserver(syncTab).observe(t, { attributes: true, attributeFilter: ['class'] });
      else if (n < 20) setTimeout(() => watchTdy(n + 1), 300);
    };
    watchTdy(0);
  }

  const clock = document.createElement('span'); clock.id = 'j4topclock'; clock.textContent = hhmmss(Date.now());
  const live = document.createElement('span'); live.id = 'j4live'; live.innerHTML = '<b class="l-live"></b>LIVE'; live.title = T('Data updates by itself');
  const langSw = document.createElement('span'); langSw.id = 'j4lang'; langSw.setAttribute('role', 'group'); langSw.setAttribute('aria-label', 'Language');
  langSw.innerHTML = '<button data-l="ru">RU</button><button data-l="en">EN</button>';
  if (nav && nav.parentNode) { nav.parentNode.insertBefore(clock, nav.nextSibling); nav.parentNode.appendChild(langSw); nav.parentNode.appendChild(live); }
langSw.style.display = 'none';
  const search = $('#searchBox'); const qi = $('#q');
  if (search && langSw.parentNode) langSw.parentNode.insertBefore(search, langSw);

  const kpi = document.createElement('div'); kpi.id = 'j4kpi';
const KPIS = [['notes', 'Notes', 'k-saved', 'areas', 'g-saved'], ['week', 'Changed · 7 days', 'k-claude', 'today', 'g-claude'], ['links', 'Links', 'k-reset', 'spark', 'g-reset'], ['loose', 'Unlinked notes', 'k-due', 'next', 'g-today'], ['tasks', 'Open tasks', 'k-ny', 'bell', 'g-ny']];
  kpi.innerHTML = KPIS.map(([k, l, c, ic, gc]) => '<div class="l-kpi ' + c + (k === 'saved' || k === 'due' ? ' head' : '') + '" data-k="' + k + '"' + (k === 'saved' || k === 'due' ? ' tabindex="0" role="button"' : '') + ' aria-label="' + T(l) + '">'
    + '<div class="l-kpi-txt"><div class="l-kpi-lab" data-i="' + l + '">' + T(l) + '</div>' + (k === 'due' ? '<button class="l-kpi-add" type="button" data-addhours hidden>' + T('+ hours') + '</button>' : '') + '<div class="l-kpi-main"><span class="l-kpi-val">—</span><span class="l-kpi-sub"></span></div></div><span class="l-kpi-side"></span></div>').join('');
  document.body.appendChild(kpi);
  for (const c of kpi.querySelectorAll('.head')) c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.click(); } };

const P_HRS = 'Activity · 14 days', P_FLY = 'Recent notes';
  const left = document.createElement('section'); left.id = 'j4left'; left.setAttribute('aria-label', T('Now, today, next'));
  left.innerHTML = `
    <div class="l-mod" id="j4now">${h('sun', 'g-now', 'Now', 'j4nowMeta')}
      <div class="l-body"><div class="l-phrase" id="j4phrase">${T('Loading…')}</div></div>
    </div>
    <div class="l-mod" id="j4todayMod">${h('today', 'g-today', 'Today', 'j4todayMeta')}
      <div class="l-body" id="j4today"></div>
    </div>
    <div class="l-mod" id="j4nextMod">${h('next', 'g-next', 'Upcoming', 'j4nextMeta')}
      <div class="l-body" id="j4next"></div>
    </div>
    <div class="l-mod" id="j4hrsMod">${h('today', 'g-today', P_HRS, 'j4hrsMeta')}
      <div class="l-body" id="j4hrs"></div>
    </div>
    <div class="l-mod" id="j4areaMod">${h('areas', 'g-areas', 'Areas', 'j4areaMeta')}
      <div class="l-body" id="j4areas"></div>
    </div>`;
  document.body.appendChild(left);
  const sideTxt = () => (APPN.short ? APPN.short + ' · ' : '') + num(NV.nodes.length) + ' ' + pl(NV.nodes.length, 'note', 'notes', 'notes', 'note', 'notes');
  {
    const head = document.createElement('div'); head.className = 'l-side-head';
    head.innerHTML = `<b>${esc(APPN.brand.toLowerCase())}</b><span id="j4sideCount">${esc(sideTxt())}</span>`;
    left.insertBefore(head, left.firstChild);
  }

  const right = document.createElement('section'); right.id = 'j4right'; right.setAttribute('aria-label', T('Agents and view'));
  right.innerHTML = `
    <div class="l-mod" id="j4agMod">${h('agents', 'g-agents', 'Agents', 'j4agMeta')}
      <div class="l-body" id="j4agents"></div>
    </div>
    <div class="l-mod" id="j4flyMod">${h('goal', 'g-goal', P_FLY, 'j4flyMeta')}
      <div class="l-body" id="j4fly"></div>
    </div>
    <div class="l-mod" id="j4viewMod" role="dialog" aria-label="${T('View')}">${h('view', 'g-view', 'View', 'j4viewMeta')}
      <div class="l-body" id="j4view">
        <div class="l-sub-h" data-i="Theme">${T('Theme')}</div><div class="l-sw" id="j4themes"></div>
        <div class="l-sub-h" data-i="Shape">${T('Shape')}</div><div class="l-fgrid" id="j4forms" role="group" aria-label="${T('Shape')}"></div>
        <label class="l-tg"><input type="checkbox" id="j4labels"><i></i><span data-i="Area labels">${T('Area labels')}</span></label>
        <label class="l-tg" title="${T('Webcam: pinch — rotate, two hands — zoom, pinch ↔ palm — closer/farther, fist — reset, ✌ — shape')}"><input type="checkbox" id="j4gest"><i></i><span data-i="Gestures">${T('Gestures')}</span></label>
        <label class="l-tg" title="${T('Small camera window with the hand skeleton. When off, it shows for the first 10 seconds')}"><input type="checkbox" id="j4gestCam"><i></i><span data-i="Camera preview">${T('Camera preview')}</span></label>
        <div class="l-gh" id="j4gestHelp" aria-label="${T('Gestures')}">${['Index finger — point at a star', 'Pinch while pointing — open the note', 'Palm up 1.2 s — chat and dictation', 'Fist 1 s — stop the answer / reset the view', 'Double ✌ — surprise me', '✌ 1 s — next form', 'Pinch — rotate · two hands — zoom'].map(s => `<span data-i="${s}">${T(s)}</span>`).join('')}</div>
        <button class="l-open" type="button" id="j4briefBtn">${T('Briefing')}</button>
      </div>
    </div>`;
  document.body.appendChild(right);
  const viewMod = right.querySelector('#j4viewMod');   document.body.appendChild(viewMod);
  const briefBtn = $('#j4briefBtn'); if (briefBtn) briefBtn.onclick = () => { setView(false); showBrief(true); };
  const viewBtn = document.createElement('button'); viewBtn.id = 'j4viewBtn'; viewBtn.type = 'button'; viewBtn.dataset.i = 'View'; viewBtn.textContent = T('View'); viewBtn.setAttribute('aria-expanded', 'false');
  const setView = on => { viewMod.classList.toggle('open', on); viewBtn.setAttribute('aria-expanded', String(on)); viewBtn.classList.toggle('on', on); };
  if (langSw.parentNode) langSw.parentNode.insertBefore(viewBtn, langSw); else document.body.appendChild(viewBtn);
  viewBtn.onclick = e => { e.stopPropagation(); setView(!viewMod.classList.contains('open')); };
  document.addEventListener('pointerdown', e => { if (viewMod.classList.contains('open') && !viewMod.contains(e.target) && e.target !== viewBtn) setView(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && viewMod.classList.contains('open')) setView(false); });

  const THEMES = [['astro', 'Astro', 'radial-gradient(circle at 35% 30%,#f4f2ff,#a9a4ff 38%,#3b2f7a 68%,#080810 88%)'], ['ember', 'Ember', 'radial-gradient(circle at 35% 30%,#ffd9b8,#e8915a 45%,#7a3a1c 80%)'], ['ice', 'Ice', 'radial-gradient(circle at 35% 30%,#e6f7ff,#7cc6df 45%,#1f5a78 80%)'], ['aurora', 'Aurora', 'radial-gradient(circle at 30% 30%,#ffd166,#3ee6a0 35%,#4fc3ff 60%,#a98bff 85%)'], ['synthwave', 'Synthwave', 'radial-gradient(circle at 35% 30%,#7de8ff,#ff4fa3 45%,#4a1070 82%)'], ['forest', 'Forest', 'radial-gradient(circle at 35% 30%,#e6f2c8,#7fbf6a 45%,#1f4a2a 82%)'], ['mono', 'Mono', 'radial-gradient(circle at 35% 30%,#ffffff,#b9b4ae 45%,#3a3835 82%)']];
  const FORMS = [['universe', 'Universe'], ['cortex', 'Brain'], ['brain', 'Anatomy'], ['body', 'Body'], ['galaxy', 'Galaxy'], ['clusters', 'Topics'], ['timeline', 'Time'], ['mosaic', 'Mosaic'], ['wheel', 'Wheel'], ['globe', 'Globe'], ['helix', 'Helix'], ['vortex', 'Vortex'], ['cube', 'Cube'], ['wave', 'Wave'], ['atom', 'Atom'], ['torus', 'Torus']];
  const KEYS = ['', '', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', '', ''];
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  if (store('j4astro') !== '1') { store('j4astro', '1'); store('j4theme', 'astro'); store('j4form', 'universe'); store('j4labels', '1'); }
  $('#j4themes').innerHTML = THEMES.map(([k, n, c]) => `<button data-t="${k}" title="${n}"><i class="orb" style="background:${c}"></i><span>${n}</span></button>`).join('');

  const stage = document.createElement('section'); stage.id = 'j4stage'; stage.setAttribute('aria-label', T('Brain scene'));
  stage.innerHTML = `    <form id="j4ask" autocomplete="off">${gi('spark', 'g-ask')}<input id="j4askq" placeholder="${T('Message your agent…')}" aria-label="${T('Message your agent')}" spellcheck="false"><button type="button" id="j4mic" aria-label="${T('Dictate')}" title="${T('Dictate')} · Ctrl+Alt+J"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button><kbd>${/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd></form>`;
  document.body.appendChild(stage);

  const briefBox = document.createElement('section'); briefBox.id = 'j4brief'; briefBox.hidden = true; briefBox.setAttribute('role', 'dialog'); briefBox.setAttribute('aria-label', T('Good morning'));
  briefBox.innerHTML = `<div class="br-top"><b>${T('Good morning')}</b><span class="sp"></span><button type="button" class="j4c-btn" id="brClose">Esc</button></div><div class="br-lines" id="brLines"></div>`;
  document.body.appendChild(briefBox);
  let briefTimer = 0;
  const hello = (hr = new Date().getHours()) => T(hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening');
  const nyDay = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  function paintBrief() {
    const lines = [['Notes', num(NV.nodes.length)]];
    if (S.TD) { const list = todayTasks(); lines.push([T('Tasks'), list.length ? list.length + ' · ' + list[0].content : T('Nothing due today')]); }
    const box = $('#brLines'); if (box) box.innerHTML = lines.map(([k, v]) => `<div class="br-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    return lines.map(([k, v]) => k + ': ' + v).join('. ');
  }
  function hideBrief() {
    briefBox.hidden = true; clearTimeout(briefTimer);
    if (typeof speakStop === 'function') { try { speakStop(); } catch (e) {} }
  }
  function showBrief(force) {
    if (!force && (window.__j4Esc || store('j4brief') === nyDay() || new Date().getHours() < 5)) return;
    briefBox.querySelector('.br-top b').textContent = hello();
    store('j4brief', nyDay());
    briefBox.hidden = false;
    const text = paintBrief();
    clearTimeout(briefTimer); briefTimer = setTimeout(hideBrief, 12000);
    if (force) { if (voiceOn) speak(text); return; }
    setTimeout(() => { if (!briefBox.hidden) { const t = paintBrief(); if (voiceOn) speak(t); } }, 1200);
  }
  briefBox.addEventListener('click', hideBrief);
  const underScreen = () => !!document.querySelector('#goal.show, #income.show, #j4space:not([hidden]), .uxm.show, #card.show');
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || briefBox.hidden) return;
    e.preventDefault();
    if (underScreen()) { hideBrief(); return; }
    e.stopImmediatePropagation(); hideBrief();
  }, true);
  function nyTick() {}
  let blurred = false, lastResume = 0;
  const isPaused = () => document.hidden || blurred;
  setInterval(() => { if (!isPaused()) nyTick(); }, 10000);

  $('#j4forms').innerHTML = FORMS.map(([k, n], i) => `<button data-f="${k}" title="${T(n)}${KEYS[i] ? ' · ' + KEYS[i] : ''}"><canvas width="88" height="88"></canvas><span data-i="${n}">${T(n)}</span></button>`).join('');

  const dock = $('#j4forms');
  const PROJ = {};
  function projOf(name) {
    if (PROJ[name]) return PROJ[name];
    if (typeof NV.formPreview !== 'function') return null;
    let d; try { d = NV.formPreview(name); } catch (e) { return null; }
    if (!d || !d.P) return null;
    const P = d.P, n = P.length / 3, flat = /^(brain|body|timeline|mosaic|helix|wheel)$/.test(name);
    const a = flat ? 0 : 0.62, b = flat ? 0 : (name === 'vortex' ? 1.05 : 0.38), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const X = new Float32Array(n), Y = new Float32Array(n), Zd = new Float32Array(n);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      const xr = x * ca + z * sa, zr = -x * sa + z * ca, yr = y * cb - zr * sb, zz = y * sb + zr * cb;
      X[i] = xr; Y[i] = -yr; Zd[i] = zz;
      if (xr < x0) x0 = xr; if (xr > x1) x1 = xr; if (-yr < y0) y0 = -yr; if (-yr > y1) y1 = -yr;
    }
    const s = 70 / Math.max(x1 - x0, y1 - y0, 1e-6), ox = 44 - (x0 + x1) / 2 * s, oy = 44 - (y0 + y1) / 2 * s;
    const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => Zd[i] - Zd[j]);
    PROJ[name] = { X: X.map(v => v * s + ox), Y: Y.map(v => v * s + oy), zn: d.zn, order };
    return PROJ[name];
  }
  function paintDock() {
    let cols = null; try { cols = typeof NV.zoneHex === 'function' ? NV.zoneHex() : null; } catch (e) { cols = null; }
    for (const b of dock.querySelectorAll('[data-f]')) {
      const c = b.querySelector('canvas'), g = c.getContext('2d'), p = projOf(b.dataset.f);
      g.clearRect(0, 0, 88, 88);
      if (!p) continue;
      g.globalCompositeOperation = 'lighter';
      for (const i of p.order) { g.fillStyle = cols && p.zn ? cols[p.zn[i]] || '#e8915a' : '#e8915a'; g.globalAlpha = 0.55; g.fillRect(p.X[i] - 0.7, p.Y[i] - 0.7, 1.4, 1.4); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
  }
  function setTheme(name) {
    if (!THEMES.some(t => t[0] === name)) name = 'ember';
    document.documentElement.dataset.theme = name; store('j4theme', name);
    for (const b of document.querySelectorAll('#j4themes [data-t]')) b.classList.toggle('on', b.dataset.t === name);
    if (typeof NV.theme === 'function') { try { NV.theme(name); } catch (e) {} }
    paintAreas(); paintDock();
  }
  function setForm(name) {
    if (!FORMS.some(t => t[0] === name)) name = 'brain';
    store('j4form', name);
    for (const b of document.querySelectorAll('#j4forms [data-f]')) b.classList.toggle('on', b.dataset.f === name);
    const m = $('#j4viewMeta'), nm = (FORMS.find(t => t[0] === name) || [])[1] || ''; if (m) { m.textContent = T(nm); m.dataset.i = nm; }
    if (typeof NV.form === 'function') { try { NV.form(name); } catch (e) {} }
  }
  $('#j4themes').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) setTheme(b.dataset.t); });
  dock.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) setForm(b.dataset.f); });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key ? KEYS.indexOf(e.key) : -1; if (k < 0 || !FORMS[k]) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    setForm(FORMS[k][0]);
  });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName) || t.closest('[role=button],[data-ag],.head'))) return;
    const ap = document.getElementById('j4agent'); if ((ap && !ap.hidden) || viewMod.classList.contains('open')) return;
    const k = (e.key || '').toLowerCase();
    if (e.key === ' ') { e.preventDefault(); const f = store('j4form'); setForm(f === 'universe' ? 'cortex' : 'universe'); }
    else if ((k === 'g' || k === 'п') && typeof NV.grow === 'function') NV.grow();
    else if ((k === 's' || k === 'ы') && typeof NV.surprise === 'function') NV.surprise();
  });
  const lab = $('#j4labels'); lab.checked = store('j4labels') !== '0';
  lab.onchange = () => { store('j4labels', lab.checked ? '1' : '0'); if (typeof NV.labels === 'function') NV.labels(lab.checked); };

  let areaOn = '';
  function paintAreas() {
    const box = $('#j4areas'), meta = $('#j4areaMeta'); if (!box) return;
    const list = typeof NV.areas === 'function' ? NV.areas() : [];
    if (!list.length) { box.innerHTML = '<div class="l-na">N/A · ' + T('scene not ready') + '</div>'; if (meta) meta.textContent = 'N/A'; return; }
    if (meta) meta.textContent = String(list.length);
    const mx = Math.max(...list.map(x => x.count), 1);
    box.innerHTML = list.map(x => `<button class="l-area${x.name === areaOn ? ' on' : ''}" data-a="${esc(x.name)}" title="${esc(x.name)} · ${x.count}" style="--c:${x.color};--w:${(x.count / mx * 100).toFixed(1)}%"><i></i><span class="n">${esc(x.name)}</span><span class="c">${num(x.count)}</span></button>`).join('');
  }
  $('#j4areas').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    areaOn = areaOn === b.dataset.a ? '' : b.dataset.a;
    if (typeof NV.area === 'function') NV.area(areaOn || null);
    paintAreas();
  });

  const status = document.createElement('footer'); status.id = 'j4status'; status.setAttribute('aria-label', T('State'));
  status.innerHTML = `<span class="sq"></span><span id="j4stat"></span><span class="sp"></span>`;
  document.body.appendChild(status);
  const paintStat = () => { const n = NV.nodes.length, e = NV.D.edges.length / 2, el = $('#j4stat'); if (el) el.innerHTML = `<b>${num(n)}</b> ${pl(n, 'note', 'notes', 'notes', 'note', 'notes')} · <b>${num(e)}</b> ${pl(e, 'link', 'links', 'links', 'link', 'links')}`; };

{
  const b = document.createElement('button'); b.type = 'button'; b.id = 'j4vault'; b.className = 'l-open';
  b.textContent = 'Change notes folder';
  b.onclick = () => window.nerve.pickVault();
  if (window.nerve && window.nerve.pickVault) status.insertBefore(b, status.querySelector('.sp').nextSibling);
}
  for (const s of ROOT) { const e = $(s); if (e) e.classList.add('j4root'); }

  const err = e => T(String(e && e.message || e || 'no answer'));
  const srcNo = t => /404|no such/i.test(t) ? T('source not connected') : t;

  async function ping() {
    try { S.PING = await api('/api/ping'); }
    catch (e) { S.PING = null; }
    if (S.TD) paintToday();
    paintDueKpi();
  }
  function goal() { paintSaved(); paintDueKpi(); paintFly(); paintHrs(); }
  function probe() {}
  async function agents() {
    if (!S.ICONS) { try { S.ICONS = await api('/api/agent/icons'); } catch (e) { S.ICONS = {}; } }
    try { S.AG = await api('/api/agents'); } catch (e) { S.AG = { err: srcNo(err(e)) }; }
    try { paintClaude(); } catch (e) {}
    try { paintReset(); } catch (e) {}
    paintAgents();
  }
  async function context() {
    try { S.CTX = await api('/api/context'); } catch (e) { S.CTX = { src: 'UNAVAILABLE', reason: srcNo(err(e)) }; }
    paintAgents();
  }
  async function todoist() {
    try { S.TD = await api('/api/todoist'); } catch (e) { S.TD = S.TD || null; } S.tdTried = true;
    paintToday(); paintDueKpi(); paintDue(); paintPhrase();
  }
  async function activity(first) {
    if (S.ACT.no) return;
    const last = S.ACT.items.reduce((m, x) => Math.max(m, x.t || 0), 0);
    const url = '/api/activity' + (first || !last ? '' : '?since=' + last);
    try {
      const r = await api(url);
      S.ACT.err = '';
      merge((r && r.items) || [], false);
    } catch (e) {
      S.ACT.err = srcNo(err(e));
      if (/source not connected/.test(S.ACT.err)) S.ACT.no = true;
      paintAgents();
    }
  }
  function merge(items, live) {
    const have = new Set(S.ACT.items.map(x => x.key));
    for (const it of items) {
      if (!it) continue;
      const t = typeof it.t === 'number' ? it.t : Date.parse(it.t);
      if (!Number.isFinite(t)) continue;
      const key = t + '|' + (it.agent || '') + '|' + (it.kind || '') + '|' + (it.target || '') + '|' + (it.label || '');
      if (have.has(key)) continue;
      have.add(key);
      S.ACT.items.push({ ...it, t, key });
    }
    S.ACT.items.sort((a, b) => b.t - a.t);
    if (S.ACT.items.length > 100) S.ACT.items.length = 100;
    paintAgents();
    if (live) for (const it of items) { const t = typeof it.t === 'number' ? it.t : Date.parse(it.t); hitStage({ ...it, t }); }
  }
  function reload() { ping(); goal(); probe(); agents(); context(); todoist(); activity(true); }

  function cell(k, val, sub, side, label) {
    const c = kpi.querySelector('[data-k="' + k + '"]'); if (!c) return;
    c.querySelector('.l-kpi-val').textContent = val;
    c.classList.toggle('void', val === '—' || val === 'N/A');
    c.querySelector('.l-kpi-sub').textContent = sub || '';
    c.querySelector('.l-kpi-side').innerHTML = side;
    if (label) c.title = label; else c.removeAttribute('title');
  }
  const loc = () => LANG() === 'en' ? 'en-GB' : 'en-US';
  const f1 = v => (Math.round(v * 10) / 10).toLocaleString(loc(), { maximumFractionDigits: 1 });
  const hrs = v => { const t = Math.round((+v || 0) * 60), H = Math.floor(t / 60), mm = t % 60; return LANG() === 'en' ? (mm ? H + 'h ' + mm + 'm' : H + 'h') : (mm ? H + ' h ' + mm + ' min' : H + ' h'); };
  const MON = { ru: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
  const monName = ym => MON[LANG()][+ym.slice(5, 7) - 1];
  const bar = (pct, cls = '') => '<span class="l-bar ' + cls + '"><i style="width:' + Math.max(0, Math.min(100, pct)).toFixed(1) + '%"></i></span>';
  function paintReset() {
    const ag = S.AG && Array.isArray(S.AG.agents) && S.AG.agents.find(x => /claude/i.test(x.id || x.name || ''));
    const q = ag && ag.quota && ag.quota.sevenDay, ts = q && q.resetAt ? Date.parse(q.resetAt) : NaN;
    if (!Number.isFinite(ts)) { cell('reset', '—', T('no data'), bar(0), T('Claude: /api/agents quota sevenDay gave no reset time (source usage-live)')); return; }
    const left = ts - Date.now();
    if (!(left > 0)) { cell('reset', '—', T('reset passed'), bar(0), T('Claude: window reset, a new snapshot appears after the next poll usage-live')); return; }
    const mins = Math.round(left / 60000), D = Math.floor(mins / 1440), Hh = Math.floor(mins % 1440 / 60), mm = mins % 60;
    const val = D ? D + (LANG() === 'en' ? ' d ' : ' d ') + Hh + (LANG() === 'en' ? ' h' : ' h') : Hh + ':' + pad(mm);
    const pct = Math.round(Number(q.pct) || 0);
    cell('reset', val, T('7-day limit'), bar(pct, pct >= 85 ? 'b-hot' : ''), T('Claude 7d: reset') + ' ' + new Date(ts).toLocaleString(loc()) + ' · ' + (q.src || 'quota sevenDay'));
  }
  // numbers come straight from the note graph
  const today0 = NV.D.today, changed = n => n.u || n.d;
  function paintSaved() {
    const N = NV.nodes, E = NV.D.edges.length / 2, wk = N.filter(n => today0 - changed(n) < 7).length, fresh = N.filter(n => today0 - n.d < 7).length, loose = NV.D.orphans.length;
    cell('notes', num(N.length), fresh ? '+' + fresh + ' this week' : 'no new this week', bar(100, 'b-acc'), 'Markdown notes in the folder');
    cell('week', num(wk), 'of ' + num(N.length), bar(wk / Math.max(1, N.length) * 100, 'b-acc'), 'Notes created or updated in the last 7 days');
    cell('links', num(E), (E / Math.max(1, N.length)).toFixed(1) + ' per note', bar(Math.min(100, E / Math.max(1, N.length) * 20), 'b-acc'), 'Wiki links between notes');
    cell('loose', num(loose), loose ? 'worth connecting' : 'all connected', bar(loose / Math.max(1, N.length) * 100, loose ? 'b-hot' : 'b-ok'), 'Notes without a single link');
  }
  function paintDueKpi() {
    const t = S.TD ? (S.TD.tasks || []).filter(x => !x.parentId) : [], late = t.filter(x => x.due && tsOf(x) < d0()).length;
    cell('tasks', S.TD ? num(t.length) : '—', S.TD ? (late ? late + ' overdue' : 'none overdue') : 'no data', bar(t.length ? late / t.length * 100 : 0, late ? 'b-hot' : 'b-ok'), 'Tasks from your notes or Todoist');
  }
  function paintHrs() {
    const box = $('#j4hrs'), meta = $('#j4hrsMeta'); if (!box) return;
    const days = Array.from({ length: 14 }, (_, i) => ({ d: today0 - 13 + i, n: 0 }));
    for (const n of NV.nodes) { const k = changed(n) - today0 + 13; if (k >= 0 && k < 14) days[k].n++; }
    const mx = Math.max(1, ...days.map(x => x.n)) * 1.08, W = 280, Hh = 100, bw = W / 14, tot = days.reduce((a, x) => a + x.n, 0);
    if (meta) meta.textContent = '∑ ' + tot;
    const at = d => new Date(d * DAY + 432e5).getTime();
    const bars = days.map((x, i) => { const hh = Math.max(x.n / mx * Hh, x.n ? 2 : 1); return `<rect x="${(i * bw + 3).toFixed(1)}" y="${(Hh - hh).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${hh.toFixed(1)}" rx="2" class="${x.n ? 'on' : ''}"><title>${dm(at(x.d))}: ${x.n}</title></rect>`; }).join('');
    box.innerHTML = `<div class="l-hrs"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-hidden="true">${bars}</svg></div><div class="l-hrs-x">${days.map((x, i) => `<span${i === 13 ? ' class="now"' : ''}>${wd(at(x.d)).slice(0, 2)}</span>`).join('')}</div><div class="l-hrs-s">Notes written or changed per day</div>`;
  }
  function paintFly() {
    const box = $('#j4fly'), meta = $('#j4flyMeta'); if (!box) return;
    const list = NV.nodes.map((n, i) => [changed(n), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 7);
    if (meta) meta.textContent = '';
    const when = d => { const k = today0 - d; return k <= 0 ? 'today' : k === 1 ? 'yesterday' : k + 'd ago'; };
    box.innerHTML = list.map(([d, i]) => `<button type="button" class="l-area" data-n="${i}" title="${esc(NV.nodes[i].p)}"><i></i><span class="n">${esc(NV.nodes[i].t)}</span><span class="c">${when(d)}</span></button>`).join('');
    box.onclick = e => { const b = e.target.closest('[data-n]'); if (b) NV.select(+b.dataset.n, true); };
  }
  function tsOf(t) { return t.ts || new Date(t.due && t.due.length <= 10 ? t.due + 'T00:00:00' : t.due).getTime(); }
  function todayTasks() { return S.TD ? (S.TD.tasks || []).filter(t => t.due && !t.parentId && tsOf(t) < endDay()).sort((a, b) => tsOf(a) - tsOf(b)) : []; }
  function dueList() {
    if (!S.TD) return [];
    const all = [...(S.TD.tasks || []), ...(S.TD.upcoming || [])], seen = new Set(), out = [];
    for (const t of all) {
      if (!t || !t.due || t.parentId || seen.has(t.id)) continue;
      seen.add(t.id); const ts = tsOf(t);
      if (!Number.isFinite(ts) || ts < d0()) continue;
      out.push({ ...t, ts });
    }
    return out.sort((a, b) => a.ts - b.ts);
  }
  const inDays = days => days <= 0 ? T('today') : days === 1 ? T('tomorrow') : T('in') + ' ' + days + ' ' + pl(days, 'day', 'days', 'days', 'day', 'days');
  const ageLbl = t => { const h = (Date.now() - (+t || 0)) / 36e5; return !(+t) || h < 1 ? T('week') : T('snapshot') + ' ' + (h < 48 ? Math.round(h) + ' ' + T('h ago') : Math.round(h / 24) + ' ' + T('d ago')); };
  function paintClaude() {
    const ag = S.AG && Array.isArray(S.AG.agents) && S.AG.agents.find(x => /claude/i.test(x.id || x.name || ''));
    const q7 = ag && ag.quota && ag.quota.sevenDay;
    if (q7 && Number(q7.pct) >= 0) {
      const pr = S.PROBE && (S.PROBE.limits || []).find(x => x.agent === 'claude' && x.window === 'seven_day');
      const tA = Date.parse(q7.at || 0) || 0, tP = pr ? Date.parse(pr.fetchedAt || S.PROBE.at || 0) || 0 : 0;
      if (tA >= tP) { if (tA && Date.now() - tA > 1728e5) { cell('claude', '—', '', '', T('Claude 7d: snapshot is older than two days')); return; } const pct = Math.round(Number(q7.pct)); cell('claude', pct + '%', ageLbl(tA), bar(pct, pct >= 85 ? 'b-hot' : ''), T('Claude 7d') + ' ≈' + pct + '% · ' + (q7.src || '') + (tA ? ' · ' + new Date(tA).toLocaleString(loc()) : '')); return; }
    }
    const P = S.PROBE;
    if (!P || !P.available) { cell('claude', 'N/A', '', tag('N/A', 'na', P && (P.error ? T(P.error) : T('probe snapshot not found'))), T('Claude 7d: no snapshot probe')); return; }
    const l = (P.limits || []).find(x => x.agent === 'claude' && x.window === 'seven_day');
    if (!l || l.reset || !(Number(l.percent) >= 0)) {
      cell('claude', 'N/A', '', tag('N/A', 'na', T('Claude 7d: quota not read or the window was reset')), T('Claude 7d: no live quota snapshot'));
      return;
    }
    const pct = Math.round(Number(l.percent));
    const at = Date.parse(l.fetchedAt || P.at);
    cell('claude', pct + '%', ageLbl(at), bar(pct, pct >= 85 ? 'b-hot' : ''), T('Claude 7d') + ' ≈' + pct + '% · ' + T('snapshot') + ' ' + (Number.isFinite(at) ? new Date(at).toLocaleString(loc()) : '—'));
  }
  function paintPhrase() {
    const el = $('#j4phrase'); if (!el) return;
    const hr = new Date().getHours();
    const ic = document.querySelector('#j4now .gi'); if (ic) { const night = hr < 6 || hr >= 20; ic.classList.toggle('night', night); ic.querySelector('svg').innerHTML = night ? G.moon : G.sun; }
    const hi = hello(hr);
    if (!S.TD) { el.textContent = S.tdTried ? cut(hi + '. ' + T('No answer from Todoist.'), 90) : hi; el.title = S.tdTried ? T('The source /api/todoist did not answer') : ''; return; }
    const list = todayTasks(), n = list.length, first = dueList()[0];
    let s = hi + '. ';
    s += n ? n + ' ' + pl(n, 'task', 'tasks', 'tasks', 'task', 'tasks') : T('Nothing due today');
    if (first) s += ', ' + T('next due') + '\u00a0' + dm(first.ts).replace(/ /g, '\u00a0');
    else s += ', ' + T('nothing due ahead');
    el.textContent = cut(s, 90);
    el.title = s;
    const meta = $('#j4nowMeta'); if (meta) meta.textContent = '';
  }
  function paintToday() {
    const box = $('#j4today'), meta = $('#j4todayMeta'), mod = $('#j4todayMod'); if (!box) return;
    if (!S.TD) {
      if (mod) mod.classList.remove('empty');
      box.innerHTML = S.tdTried ? '<div class="l-na" title="/api/todoist ' + T('did not answer') + '">N/A · ' + T('no answer from Todoist') + '</div>' : '<div class="l-na">' + T('Loading') + '…</div>';
      if (meta) meta.textContent = 'N/A';
      return;
    }
    const mode = S.TD.mode || (S.TD.status && S.TD.status.mode) || 'read';
    const ro = !(mode === 'live' && S.PING && !S.PING.ro);
    const list = todayTasks();
    if (meta) { meta.textContent = String(list.length); meta.title = 'Todoist: ' + mode + (ro ? ' · ' + T('read-only') : ''); }
    if (!list.length) { if (mod) mod.classList.add('empty'); box.innerHTML = '<div class="l-free">' + gi('free', 'g-free') + '<div><b>' + T('Free day') + '</b><span>' + T('no tasks due today') + '</span></div></div>'; return; }
    if (mod) mod.classList.remove('empty');
    box.innerHTML = list.slice(0, 5).map(t => {
      const ts = tsOf(t), late = Math.round((d0() - d0(ts)) / DAY);
      const tm = late > 0 ? T('overdue') + ' ' + late + ' ' + pl(late, 'day', 'days', 'days', 'day', 'days') : (t.due.length > 10 ? hhmm(ts) : T('today'));
      return `<div class="l-task"><button class="l-ck" data-id="${esc(t.id)}"${ro ? ' disabled' : ''} title="${ro ? 'Todoist: ' + esc(mode) + ' — ' + T('writing is off here') : T('Done')}"></button><span class="l-tt" title="${esc(t.content)}">${esc(t.content)}</span><span class="l-tm${late > 0 ? ' late' : ''}">${esc(tm)}</span></div>`;
    }).join('') + (list.length > 5 ? '<div class="l-more">' + T('more') + ' ' + (list.length - 5) + '</div>' : '');
    if (!ro) for (const b of box.querySelectorAll('.l-ck[data-id]')) b.onclick = () => closeTask(b);
  }
  async function closeTask(b) {
    const id = b.dataset.id; b.disabled = true;
    try {
      await api('/api/todoist/close', { id });
      if (S.TD) { S.TD.tasks = (S.TD.tasks || []).filter(x => x.id !== id); S.TD.upcoming = (S.TD.upcoming || []).filter(x => x.id !== id); }
      paintToday(); paintDueKpi(); paintDue(); paintPhrase();
    } catch (e) { b.disabled = false; UI.toast(T('Todoist refused') + ': ' + err(e), null, null, 5000); }
  }

  function paintDue() {
    const box = $('#j4next'); if (!box) return;
    if (!S.TD) { box.innerHTML = S.tdTried ? '<div class="l-na" title="/api/todoist ' + T('did not answer') + '">N/A · ' + T('no answer from Todoist') + '</div>' : '<div class="l-na">' + T('Loading') + '…</div>'; return; }
    const list = dueList().filter(t => t.ts >= endDay()).slice(0, 4);
    const nmeta = $('#j4nextMeta'); if (nmeta) nmeta.textContent = String(list.length);
    if (!list.length) { box.innerHTML = '<div class="l-na">' + T('No tasks with a due date.') + '</div>'; return; }
    box.innerHTML = list.map(t => { const days = Math.round((d0(t.ts) - d0()) / DAY);
      return `<div class="l-due"><span class="l-cal${days <= 1 ? ' hot' : ''}"><b>${esc(wd(t.ts))}</b><i>${new Date(t.ts).getDate()}</i></span><span class="l-due-t"><span class="l-tt" title="${esc(t.content)}">${esc(t.content)}</span><span class="l-dt">${esc(inDays(days))}</span></span></div>`; }).join('');
  }

  const RAW = /^\s*(cd|cat|sleep|ls|dir|echo|pwd|head|tail|type|true|clear|set|export|which|where|timeout|start-sleep|get-content|get-childitem)\b/i;
  const human = it => !(it.kind === 'bash' && RAW.test(String(it.target || it.label || '')));
  function lastOf(a) {
    const id = String(a.id || a.name || '').toLowerCase(), nm = String(a.name || '').toLowerCase();
    return S.ACT.items.find(it => { const g = String(it.agent || '').toLowerCase(); return g && (g === id || nm.startsWith(g) || id.startsWith(g)) && human(it); });
  }
  const ST = { busy: 'Working', ready: 'Ready', offline: 'Offline', 'rate-limited': 'Rate-limited', error: 'Error' };
  function paintAgents() {
    const box = $('#j4agents'), meta = $('#j4agMeta'); if (!box) return;
    const A = S.AG;
    if (!A || !A.agents || !A.agents.length) {
      if (meta) meta.textContent = A ? 'N/A' : '';
      if (!A) { box.innerHTML = '<div class="l-na">' + T('Loading') + '…</div>'; return; }
      box.innerHTML = '<div class="l-na" title="' + esc(T(A && A.err || 'no data /api/agents')) + '">N/A · ' + esc(T(A && A.err || 'source not connected')) + '</div>';
      return;
    }
    const busy = A.agents.filter(a => a.status === 'busy').length;
    if (meta) { meta.innerHTML = busy ? '<b class="l-dot busy"></b>' + busy + ' ' + T('working') : '<b class="l-dot"></b>' + T('all idle'); }
    const C = S.CTX, ctxOk = C && C.src !== 'UNAVAILABLE' && Number(C.used) >= 0 && Number(C.limit) > 0;
    box.innerHTML = A.agents.slice(0, 6).map(a => {
      const q = a.quota || {}, [acls, glyph] = appOf(a);
      const one = (qq, lab) => {
        if (!qq || !(Number(qq.pct) >= 0) || (qq.at && Date.now() - Date.parse(qq.at) > 1728e5)) return '';
        const p = Math.max(0, Math.min(100, Math.round(Number(qq.pct))));
        return `<span class="l-q" title="${lab} ${p}% · ${qq.src || ''} ${qq.at ? hhmm(Date.parse(qq.at)) : ''}"><em>${lab}</em>${pill(p, p >= 85 ? 'hot' : '')}<span>${p}%</span></span>`;
      };
      const isClaude = /claude/i.test(a.id || a.name || '');
      const ctx = isClaude && ctxOk ? `<span class="l-q" title="${T('Session context')} ${esc(C.session || '')}"><em>ctx</em><span>${esc(kk(C.used))}/${esc(kk(C.limit))}</span></span>` : '';
      const status = a.status || 'unknown', stTitle = T('Status') + ': ' + status + ' · ' + T('source') + ' ' + (a.statusSrc || '—');
      const qs = one(q.fiveHour, '5h') + one(q.sevenDay, '7d') + ctx;
      const it = lastOf(a);
      const act = it ? `<div class="l-ag-l3" title="${esc([T(VERB[it.kind] || it.kind || ''), it.notePath || it.target || it.label || ''].filter(Boolean).join(' · '))}"><span class="t">${esc(T(VERB[it.kind] || it.kind || '') + (it.notePath || it.target ? ' ' + base(it.notePath || it.target) : ''))}</span><span class="tm">${esc(ago(it.t))}</span></div>` : '';
      const ico = S.ICONS && S.ICONS.agents && S.ICONS.agents[a.id];
      return `<div class="l-ag" role="button" tabindex="0" data-ag="${esc(a.id)}" title="${esc(T('Open') + ' ' + a.name)}"><span class="l-app ${acls}${ico ? ' img' : ''}" title="${esc(stTitle)}">${ico ? `<img src="${ico}" alt="">` : `<svg viewBox="0 0 24 24">${glyph}</svg>`}<i class="l-st ${esc(status)}"></i></span>
        <div class="l-ag-b"><div class="l-ag-l1"><span class="l-ag-name" title="${esc(a.name + (a.version ? ' · ' + a.version : ''))}">${esc(a.name)}</span><span class="l-ag-model" title="${esc(a.model || T('Model unknown'))}">${esc(a.model || '')}</span><span class="l-stx ${esc(status)}" title="${esc(stTitle)}">${T(ST[status] || 'No status')}</span></div>
        <div class="l-ag-l2">${qs}</div>${act}</div></div>`;
    }).join('') + (A.agents.length > 6 ? '<div class="l-more">' + T('more') + ' ' + (A.agents.length - 6) + '</div>' : '');
  }
  const AP = document.createElement('section'); AP.id = 'j4agent'; AP.setAttribute('aria-label', T('Agent')); AP.hidden = true;
  document.body.appendChild(AP);
  let apId = null, apD = null, apRun = null, apQ = '';
  const chatKey = id => 'j4chat:' + id;
  const chatGet = id => { try { return JSON.parse(store(chatKey(id)) || 'null') || { session: null, turns: [] }; } catch (e) { return { session: null, turns: [] }; } };
  const chatPut = (id, c) => { c.turns = c.turns.slice(-40); store(chatKey(id), JSON.stringify(c)); };
  const kb = n => n >= 1024 ? (n / 1024).toFixed(1) + ' KB' : n + ' B';
  const sw = (kind, it) => `<label class="ap-sw${it.editable ? '' : ' ro'}" title="${it.editable ? '' : esc(T('can only be changed in the agent itself'))}"><input type="checkbox" data-kind="${kind}" data-name="${esc(it.name)}"${it.enabled ? ' checked' : ''}${it.editable ? '' : ' disabled'}><i></i></label>`;
  function apSide() {
    const d = apD; if (!d) return '';
    const C = S.CTX, ctxOk = d.id === 'claude' && C && C.src !== 'UNAVAILABLE' && Number(C.limit) > 0;
    const pct = ctxOk ? Math.round(Number(C.used) / Number(C.limit) * 100) : 0;
    const mcp = (d.mcp && d.mcp.items) || [];
    const sk = (d.skills || []).filter(x => !apQ || x.name.toLowerCase().includes(apQ) || String(x.desc || '').toLowerCase().includes(apQ));
    const on = (d.skills || []).filter(x => x.enabled).length;
    const row = (icon, name, sub, right) => `<div class="ap-row">${icon}<div class="ap-row-t"><b>${esc(name)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>${right}</div>`;
    const dot = h => `<i class="ap-h ${esc(h || 'unknown')}"></i>`;
    const mIcon = it => it.icon ? `<img class="ap-ic" src="${it.icon}" alt="">` : `<span class="ap-ic ph">${esc((it.label || it.name).slice(0, 1).toUpperCase())}</span>`;
    return `
      <div class="ap-sec"><div class="ap-sh">${T('Context')}</div>
        ${ctxOk ? `<div class="ap-ctx"><div class="ap-bar"><i style="width:${Math.min(100, pct)}%"></i></div><span>${esc(kk(C.used))} / ${esc(kk(C.limit))} · ${pct}%</span></div>` : ''}
        <dl class="ap-kv">${d.model ? `<dt>${T('Model')}</dt><dd>${esc(d.model)}</dd>` : ''}${d.mode ? `<dt>${T('Mode')}</dt><dd>${esc(d.mode)}</dd>` : ''}${d.style ? `<dt>${T('Style')}</dt><dd>${esc(d.style)}</dd>` : ''}${(d.facts || []).map(([k, v]) => `<dt>${esc(T(k))}</dt><dd>${esc(T(v))}</dd>`).join('')}</dl></div>
      <div class="ap-sec"><div class="ap-sh">${T('Connectors')}<span>${mcp.filter(x => x.enabled).length}/${mcp.length}${d.mcp && d.mcp.pending ? ' · ' + T('checking…') : ''}</span></div>
        ${mcp.length ? mcp.map(it => row(mIcon(it), it.label || it.name, [it.src, it.healthText].filter(Boolean).join(' · '), dot(it.enabled ? it.health : 'off') + sw('mcp', it))).join('') : `<div class="ap-empty">${T('no connectors')}</div>`}</div>
      ${(d.plugins || []).length ? `<div class="ap-sec"><div class="ap-sh">${T('Plugins')}<span>${d.plugins.filter(x => x.enabled).length}/${d.plugins.length}</span></div>${d.plugins.map(it => row('<span class="ap-ic ph">P</span>', it.name.split('@')[0], it.name.split('@')[1] || '', sw('plugin', it))).join('')}</div>` : ''}
      ${(d.skills || []).length ? `<div class="ap-sec"><div class="ap-sh">${T('Skills')}<span>${on}/${d.skills.length}</span></div>
        <input class="ap-find" id="apFind" placeholder="${T('Find a skill')}" value="${esc(apQ)}" spellcheck="false">
        <div class="ap-list">${sk.map(it => row('', it.name, it.desc || '', sw('skill', it))).join('') || `<div class="ap-empty">${T('nothing found')}</div>`}</div></div>` : ''}
      ${(d.files || []).length ? `<div class="ap-sec"><div class="ap-sh">${T('Memory and instructions')}</div>${d.files.map(f => row('', base(f.path), T(f.kind) + ' · ' + kb(f.bytes), '')).join('')}</div>` : ''}
      <div class="ap-sec"><div class="ap-sh">${T('Working folder')}</div><div class="ap-path" data-user title="${esc(d.cwd)}">${esc(d.cwd)}</div></div>`;
  }
  function apLog() {
    const c = chatGet(apId), box = AP.querySelector('.ap-log'); if (!box) return;
    if (!apD || !apD.chat) { box.innerHTML = `<div class="ap-hint">${T('Chat with this agent works only in its own app.')}<br><button class="ap-btn" data-act="open">${T('Open app')}</button></div>`; return; }
    box.innerHTML = c.turns.length ? c.turns.map(t => `<div class="ap-msg ${t.role}${t.err ? ' err' : ''}">${t.tools && t.tools.length ? `<div class="ap-tools">${t.tools.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}<div class="ap-tx">${esc(t.text || (t.role === 'agent' && apRun ? '…' : ''))}</div></div>`).join('')
      : `<div class="ap-hint">${esc(apD.name)} · ${esc(T('writes in the folder'))} ${esc(base(apD.cwd))}</div>`;
    box.scrollTop = box.scrollHeight;
  }
  function apPaint() {
    const d = apD, a = (S.AG && S.AG.agents || []).find(x => x.id === apId) || {};
    const ico = d && d.icon || (S.ICONS && S.ICONS.agents && S.ICONS.agents[apId]);
    AP.innerHTML = `<header class="ap-top">${ico ? `<img class="ap-logo" src="${ico}" alt="">` : ''}<div class="ap-ttl"><b>${esc(d ? d.name : a.name || apId)}</b><span>${esc([d && d.version, d && d.model].filter(Boolean).join(' · '))}</span></div>
      <span class="ap-st ${esc(a.status || '')}">${T(ST[a.status] || '')}</span><span class="sp"></span>
      ${d && d.chat ? `<button class="ap-btn" data-act="new">${T('New chat')}</button>` : ''}${d && d.gui ? `<button class="ap-btn" data-act="open">${T('Open app')}</button>` : ''}
      <button class="ap-x" data-act="close" aria-label="${T('Close')}">×</button></header>
      <div class="ap-body"><div class="ap-chat"><div class="ap-log"></div>
        ${d && d.chat ? `<form class="ap-in" autocomplete="off"><textarea rows="1" placeholder="${T('Message…')}" spellcheck="false"></textarea><button type="submit" class="ap-send" aria-label="${T('Send')}">${apRun ? '■' : '↑'}</button></form>` : ''}</div>
        <aside class="ap-side">${d ? apSide() : `<div class="ap-empty">${T('Loading…')}</div>`}</aside></div>
      <div class="ap-toast" aria-live="polite"></div>`;
    apLog();
  }
  const apSideOnly = () => { const s2 = AP.querySelector('.ap-side'); if (!s2) return; const st = s2.scrollTop, f = document.activeElement && document.activeElement.id === 'apFind', pos = f ? document.activeElement.selectionStart : 0; s2.innerHTML = apSide(); s2.scrollTop = st; if (f) { const i = $('#apFind'); i.focus(); i.setSelectionRange(pos, pos); } };
  const toast = t => { const el = AP.querySelector('.ap-toast'); if (!el) return; el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); };
  async function openAgent(id) {
    apId = id; apD = null; apQ = ''; AP.hidden = false; document.documentElement.classList.add('j4ap'); apPaint();
    try { apD = await api('/api/agent?id=' + encodeURIComponent(id)); } catch (e) { apD = null; toast(err(e)); }
    if (apId !== id) return; apPaint();
    if (apD && apD.mcp && apD.mcp.pending) setTimeout(async () => { if (apId !== id) return; try { apD = await api('/api/agent?id=' + encodeURIComponent(id)); apSideOnly(); } catch (e) {} }, 12000);
  }
  function closeAgent() { AP.hidden = true; apId = null; document.documentElement.classList.remove('j4ap'); }
  async function send(text) {
    const id = apId, c = chatGet(id);
    c.turns.push({ role: 'user', text }); const at = { role: 'agent', text: '', tools: [] }; c.turns.push(at); chatPut(id, c);
    const ctl = new AbortController(); apRun = ctl; apPaint();
    try {
      const r = await fetch('/api/agent/chat', { method: 'POST', signal: ctl.signal, cache: 'no-store', headers: { 'content-type': 'application/json', 'x-nerve-token': tokenOf() }, body: JSON.stringify({ id, text, session: c.session }) });
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); let k;
        while ((k = buf.indexOf('\n\n')) >= 0) {
          const ln = buf.slice(0, k).replace(/^data: /, ''); buf = buf.slice(k + 2);
          let ev; try { ev = JSON.parse(ln); } catch (e) { continue; }
          if (ev.type === 'delta') at.text += ev.text;
          else if (ev.type === 'tool') at.tools.push(ev.name);
          else if (ev.type === 'session' && ev.session) c.session = ev.session;
          else if (ev.type === 'error') { at.text += (at.text ? '\n\n' : '') + ev.error; at.err = true; }
          if (ev.session) c.session = ev.session;
          chatPut(id, c); if (apId === id) apLog();
        }
      }
    } catch (e) { if (e.name !== 'AbortError') { at.text += (at.text ? '\n\n' : '') + err(e); at.err = true; } }
    apRun = null; chatPut(id, c); if (apId === id) apPaint();
  }
  AP.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') closeAgent();
    else if (act === 'new') { if (apRun) apRun.abort(); store(chatKey(apId), JSON.stringify({ session: null, turns: [] })); apPaint(); }
    else if (act === 'open') { try { await api('/api/agent/open', { id: apId }); toast(T('Opening…')); } catch (x) { toast(err(x)); } }
  });
  AP.addEventListener('change', async e => {
    const i = e.target.closest('input[data-kind]'); if (!i) return;
    const on = i.checked; i.disabled = true;
    try { const r = await api('/api/agent/toggle', { id: apId, kind: i.dataset.kind, name: i.dataset.name, on }); toast(T(r.note || 'Done'));
      const list = i.dataset.kind === 'mcp' ? apD.mcp.items : i.dataset.kind === 'skill' ? apD.skills : apD.plugins; const it = list.find(x => x.name === i.dataset.name); if (it) it.enabled = on; apSideOnly();
    } catch (x) { i.checked = !on; toast(err(x)); }
    i.disabled = false;
  });
  AP.addEventListener('input', e => { if (e.target.id === 'apFind') { apQ = e.target.value.trim().toLowerCase(); apSideOnly(); } else if (e.target.tagName === 'TEXTAREA') { e.target.style.height = 'auto'; e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px'; } });
  AP.addEventListener('keydown', e => { if (e.target.tagName === 'TEXTAREA' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.form.requestSubmit(); } });
  AP.addEventListener('submit', e => { e.preventDefault(); if (apRun) { apRun.abort(); return; } const t = AP.querySelector('.ap-in textarea'); const v = t && t.value.trim(); if (v) { t.value = ''; send(v); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !AP.hidden && !e.defaultPrevented) closeAgent(); });
  $('#j4agents').addEventListener('click', e => { const r = e.target.closest('[data-ag]'); if (r) openAgent(r.dataset.ag); });
  $('#j4agents').addEventListener('keydown', e => { const r = e.target.closest('[data-ag]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openAgent(r.dataset.ag); } });

  function paintNy() {}
  function hitStage(it) {
    if (!it.notePath || typeof NV.callout !== 'function') return;
    const label = it.label || (T(VERB[it.kind] || it.kind || '') + (it.target ? ' · ' + base(it.target) : ''));
    try { NV.callout({ path: it.notePath, label: cut(label, 46), kind: it.kind, ttl: 6000 }); } catch (e) {}
  }
  let fitQ = 0;
  function fitScene() {
    if (fitQ) return; fitQ = requestAnimationFrame(() => {
      fitQ = 0;
      if (typeof NV.fitTo === 'function') { try { NV.fitTo(stage); } catch (e) {} }
    });
  }
  fitScene(); setTimeout(fitScene, 400); setTimeout(fitScene, 1500);

  function tick() {
    const c = hhmmss(Date.now());
    if (clock) clock.textContent = c;
  }
  tick();

  function setLang(l) {
    l = l === 'en' || (NV.D.app && !NV.D.app.personal) ? 'en' : 'ru'; store('j4lang', l);
    document.documentElement.lang = l;
    for (const b of langSw.querySelectorAll('[data-l]')) b.classList.toggle('on', b.dataset.l === l);
    for (const e of document.querySelectorAll('.j4root [data-i], #bToday[data-i]')) e.textContent = T(e.dataset.i);
    const sc = $('#j4sideCount'); if (sc) sc.textContent = sideTxt();
    if (qi) qi.placeholder = '/ ' + T('search');
    const ai = $('#j4askq'); if (ai) ai.placeholder = T('Message your agent…');
    const mc = $('#j4mic');     if (mc) { mc.setAttribute('aria-label', T('Dictate')); mc.title = T('Dictate') + ' · Ctrl+Alt+J'; }
    chatLang();
    const bh = $('#j4hud'); if (bh) bh.title = T('Home');
    const vb = $('#j4viewBtn'); if (vb) vb.textContent = T('View');
    for (const e of document.querySelectorAll('#j4viewMod [data-i]')) e.textContent = T(e.dataset.i);
    live.title = T('Data updates by itself');
    for (const b of dock.querySelectorAll('[data-f]')) { const f = FORMS.find(x => x[0] === b.dataset.f); if (f) b.setAttribute('aria-label', T(f[1])); }
    paintStat(); paintPhrase(); paintToday(); paintDue(); paintDueKpi(); paintAgents(); paintReset(); paintSaved(); paintClaude(); paintNy(); paintAreas(); paintFly();
    if (typeof NV.relabel === 'function') { try { NV.relabel(); } catch (e) {} }
  }
  langSw.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (!b) return; const was = document.documentElement.lang; setLang(b.dataset.l); if (was === 'en' && document.documentElement.lang === 'ru') location.reload(); });

  const CHAT_AGENTS = [['claude', 'Claude Code'], ['opencode', 'OpenCode']];
  const CHAT_FALLBACK = {
    claude: { models: [{ id: 'sonnet', name: 'Sonnet' }, { id: 'opus', name: 'Opus' }, { id: 'haiku', name: 'Haiku' }], efforts: ['low', 'medium', 'high', 'xhigh', 'max'], styles: ['default', 'Explanatory', 'Learning'], note: '' },
    opencode: { models: [], efforts: [], styles: [], note: 'OpenCode does not support thinking levels or output styles' },
  };
  const chatPanel = document.createElement('section'); chatPanel.id = 'j4chat'; chatPanel.hidden = true;
  chatPanel.setAttribute('aria-label', T('Chat with the agent'));
  chatPanel.innerHTML = `<header class="j4c-top">
      <select id="j4chatAgent" aria-label="${T('Agent')}" title="${T('Agent')}">${CHAT_AGENTS.map(([id, n]) => `<option value="${id}">${n}</option>`).join('')}</select>
      <select id="j4chatModel" aria-label="${T('Model')}" title="${T('Model')}"></select>
      <select id="j4chatEffort" aria-label="${T('Thinking level')}" title="${T('Thinking level')}"></select>
      <select id="j4chatStyle" aria-label="${T('Output style')}" title="${T('Output style')}"></select>
      <span class="sp"></span>
      <button type="button" class="j4c-btn" id="j4chatVoice" aria-pressed="false">${T('Voice')}</button>
      <button type="button" class="j4c-btn" id="j4chatStop" hidden>${T('Stop')}</button>
      <button type="button" class="j4c-btn" id="j4chatNew">${T('New conversation')}</button>
      <button type="button" class="j4c-btn" id="j4chatCol">${T('Collapse')}</button>
    </header><div class="j4c-log" id="j4chatLog" role="log" aria-live="polite"></div>`;
  stage.appendChild(chatPanel);
  const chatLog = chatPanel.querySelector('#j4chatLog');
  const agentSel = chatPanel.querySelector('#j4chatAgent');
  const modelSel = chatPanel.querySelector('#j4chatModel');
  const effortSel = chatPanel.querySelector('#j4chatEffort');
  const styleSel = chatPanel.querySelector('#j4chatStyle');
  const stopBtn = chatPanel.querySelector('#j4chatStop');
  const voiceBtn = chatPanel.querySelector('#j4chatVoice');
  let voiceOn = store('j4voice') === '1';
  const speakStop = () => { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {} };
  function speak(text) {
    if (!voiceOn || !text) return;
    const prep = typeof window.__nerveSpeechText === 'function' ? window.__nerveSpeechText : s => String(s || '');
    const t = prep(text, 600, { code: T('code in chat'), rest: T('the rest is in the chat') });
    if (!t) return;
    try {
      const ss = window.speechSynthesis; if (!ss) return;
      ss.cancel();
      const u = new SpeechSynthesisUtterance(t);
      let v = null; try { const vs = ss.getVoices() || []; v = vs.find(x => /^ru([-_]|$)/i.test(x.lang)) || vs[0] || null; } catch (e) { v = null; }
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
      u.rate = 1.05; ss.speak(u);
    } catch (e) {}
  }
  function paintVoice() {
    if (!voiceBtn) return;
    voiceBtn.setAttribute('aria-pressed', String(voiceOn)); voiceBtn.classList.toggle('on', voiceOn);
    voiceBtn.title = voiceOn ? T('Voice on') : T('Read answers aloud');
  }
  paintVoice();
  if (voiceBtn) voiceBtn.onclick = () => { voiceOn = !voiceOn; store('j4voice', voiceOn ? '1' : '0'); if (!voiceOn) speakStop(); paintVoice(); };
  let chatId = CHAT_AGENTS.some(a => a[0] === store('j4chat.agent')) ? store('j4chat.agent') : 'claude';
  let chatModel = '', chatEffort = '', chatStyle = '', chatOpts = null;
  let chatRun = null;
  const chatLogGet = id => { try { const v = JSON.parse(store('j4chat.log.' + id) || '[]'); return Array.isArray(v) ? v.slice(-40) : []; } catch (e) { return []; } };
  let chat = { id: chatId, session: store('j4chat.session.' + chatId) || null, log: chatLogGet(chatId) };
  agentSel.value = chatId;
  function chatModels() {
    const o = chatOpts || CHAT_FALLBACK[chatId] || { models: [], efforts: [], styles: [], note: '' };
    const ms = Array.isArray(o.models) ? o.models : [];
    const savedM = store('j4chat.model.' + chatId) || '';
    chatModel = ms.some(m => m.id === savedM) ? savedM : '';
    modelSel.innerHTML = `<option value="">${T('Model')}</option>` + ms.map(m => `<option value="${esc(m.id)}">${esc(m.name || m.id)}</option>`).join('');
    modelSel.value = chatModel;
    modelSel.disabled = !ms.length;
    modelSel.title = ms.length ? T('Model') + ' — ' + T('default') : (o.note || T('not supported'));
    const es = Array.isArray(o.efforts) ? o.efforts : [];
    const savedE = store('j4chat.effort.' + chatId) || '';
    chatEffort = es.includes(savedE) ? savedE : '';
    effortSel.innerHTML = es.length ? `<option value="">${T('Thinking')}</option>` + es.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('') : `<option value="">${T('not supported')}</option>`;
    effortSel.value = chatEffort;
    effortSel.disabled = !es.length;
    effortSel.title = es.length ? T('Thinking level') + ' — ' + T('default') : (o.note || T('not supported'));
    const ss = (Array.isArray(o.styles) ? o.styles : []).map(s => typeof s === 'string' ? { id: s, name: s } : s);
    const savedS = store('j4chat.style.' + chatId) || '';
    chatStyle = ss.some(s => s.id === savedS) ? savedS : '';
    styleSel.innerHTML = ss.length ? `<option value="">${T('Style')}</option>` + ss.map(s => `<option value="${esc(s.id)}">${esc(s.name || s.id)}</option>`).join('') : `<option value="">${T('not supported')}</option>`;
    styleSel.value = chatStyle;
    styleSel.disabled = !ss.length;
    styleSel.title = ss.length ? T('Output style') + ' — ' + T('default') : (o.note || T('not supported'));
  }
  async function chatOptions(id) {
    try { const o = await api('/api/agent/options?id=' + encodeURIComponent(id)); if (o && chatId === id) { chatOpts = o; chatModels(); } } catch (e) {}
  }
  chatModels();
  chatOptions(chatId);
  function chatLang() {
    const nb = chatPanel.querySelector('#j4chatNew'); if (nb) nb.textContent = T('New conversation');
    const cb = chatPanel.querySelector('#j4chatCol'); if (cb) cb.textContent = T('Collapse');
    stopBtn.textContent = T('Stop');
    if (voiceBtn) { voiceBtn.textContent = T('Voice'); paintVoice(); }
    agentSel.setAttribute('aria-label', T('Agent')); agentSel.title = T('Agent');
    modelSel.setAttribute('aria-label', T('Model')); effortSel.setAttribute('aria-label', T('Thinking level')); styleSel.setAttribute('aria-label', T('Output style'));
    chatModels(); chatRender();
  }
  function mdHtml(src) {
    const inline = t => { let h = '', last = 0, m; const re = /`([^`]+)`|\*\*([^*]+)\*\*/g; while ((m = re.exec(t))) { h += esc(t.slice(last, m.index)); h += m[1] != null ? '<code>' + esc(m[1]) + '</code>' : '<strong>' + esc(m[2]) + '</strong>'; last = re.lastIndex; } return h + esc(t.slice(last)); };
    const s = String(src || '').replace(/\r\n/g, '\n');
    const out = [];
    s.split(/```/).forEach((chunk, i) => {
      if (i % 2) { out.push('<pre class="j4c-code"><code>' + esc(chunk.replace(/^\n+|\n+$/g, '')) + '</code></pre>'); return; }
      for (const block of chunk.split(/\n{2,}/)) {
        if (!block.trim()) continue;
        const lines = block.split('\n').filter(l => l.trim());
        if (lines.every(l => /^\s*-\s+/.test(l))) out.push('<ul>' + lines.map(l => '<li>' + inline(l.replace(/^\s*-\s+/, '')) + '</li>').join('') + '</ul>');
        else out.push('<p>' + lines.map(l => inline(l)).join('<br>') + '</p>');
      }
    });
    return out.join('');
  }
  function chatRender() {
    if (!chatLog) return;
    const near = chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 48;
    chatLog.innerHTML = chat.log.length ? chat.log.map(m => `<div class="j4c-msg ${m.role === 'user' ? 'user' : 'agent'}${m.err ? ' err' : ''}">${(m.tools || []).map(n => `<div class="j4c-tool">${T('tool')}: ${esc(n)}</div>`).join('')}<div class="j4c-tx">${mdHtml(m.text)}</div></div>`).join('')
      : `<div class="j4c-hint">${T('Ask the agent…')}</div>`;
    if (near) chatLog.scrollTop = chatLog.scrollHeight;
  }
  const chatStorePut = () => { try { chat.log = chat.log.slice(-40); store('j4chat.log.' + chat.id, JSON.stringify(chat.log.map(m => m.err ? { role: m.role, text: m.text, err: true } : { role: m.role, text: m.text }))); if (chat.session) store('j4chat.session.' + chat.id, chat.session); } catch (e) {} };
  const openChat = () => { chatPanel.hidden = false; chatRender(); };
  async function chatSend(text) {
    if (chatRun) return;
    speakStop();
    const c = chat, at = { role: 'agent', text: '', tools: [] };
    c.log.push({ role: 'user', text }, at);
    chatRender(); chatStorePut();
    const ctl = new AbortController(); chatRun = ctl; stopBtn.hidden = false;
    try {
      const r = await fetch('/api/agent/chat', { method: 'POST', signal: ctl.signal, cache: 'no-store', headers: { 'content-type': 'application/json', 'x-nerve-token': tokenOf() }, body: JSON.stringify({ id: c.id, text, session: c.session, model: chatModel, effort: chatEffort, style: chatStyle }) });
      if (!r.ok) { let m = ''; try { const j = await r.json(); m = j && j.error; } catch (e) {} throw new Error(m || T('no answer from the server')); }
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); let k;
        while ((k = buf.indexOf('\n\n')) >= 0) {
          const ln = buf.slice(0, k).replace(/^data: /, ''); buf = buf.slice(k + 2);
          let ev; try { ev = JSON.parse(ln); } catch (e) { continue; }
          if (ev.type === 'delta') at.text += ev.text;
          else if (ev.type === 'tool') at.tools.push(ev.name || 'tool');
          else if (ev.type === 'error') { at.text += (at.text ? '\n\n' : '') + String(ev.error || T('Error')); at.err = true; }
          if (ev.session) c.session = ev.session;
          chatRender(); chatStorePut();
        }
      }
    } catch (e) {
      if (e.name !== 'AbortError') { at.text += (at.text ? '\n\n' : '') + T('could not send') + ': ' + String(e.message || e).slice(0, 200); at.err = true; }
    }
    chatRun = null; stopBtn.hidden = true;
    if (!at.text && !(at.tools || []).length) c.log = c.log.filter(x => x !== at);
    chatStorePut(); chatRender();
    if (voiceOn && at.text && !at.err) speak(at.text);
  }
  const form = $('#j4ask'), input = $('#j4askq');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = input.value.trim();
    openChat();
    if (!v) { input.focus(); return; }
    if (chatRun) { input.value = v; return; }
    input.value = '';
    chatSend(v);
  });
  stopBtn.onclick = () => { speakStop(); if (chatRun) { try { chatRun.abort(); } catch (e) {} } };
  chatPanel.querySelector('#j4chatNew').onclick = () => {
    speakStop();
    if (chatRun) { try { chatRun.abort(); } catch (e) {} }
    chat.log = []; chat.session = null;
    try { localStorage.removeItem('j4chat.log.' + chat.id); localStorage.removeItem('j4chat.session.' + chat.id); } catch (e) {}
    chatRender(); input.focus();
  };
  chatPanel.querySelector('#j4chatCol').onclick = () => { chatPanel.hidden = true; };
  agentSel.onchange = () => {
    const id = CHAT_AGENTS.some(a => a[0] === agentSel.value) ? agentSel.value : 'claude';
    if (chatRun) { try { chatRun.abort(); } catch (e) {} }
    chatStorePut();
    chatId = id; store('j4chat.agent', id); chatOpts = null; chatModel = ''; chatEffort = ''; chatStyle = ''; chatModels(); chatOptions(id);
    chat = { id, session: store('j4chat.session.' + id) || null, log: chatLogGet(id) };
    chatRender();
  };
  modelSel.onchange = () => { chatModel = modelSel.value; store('j4chat.model.' + chatId, chatModel); };
  effortSel.onchange = () => { chatEffort = effortSel.value; store('j4chat.effort.' + chatId, chatEffort); };
  styleSel.onchange = () => { chatStyle = styleSel.value; store('j4chat.style.' + chatId, chatStyle); };
  const openForDictate = () => { openChat(); input.focus(); };
  const dictate = async () => {
    openForDictate();
    if (window.nerve && window.nerve.platform === 'darwin') { await window.nerve.dictate(); return; }
    try { await api('/api/voice/winh', {}); }
    catch (e) { UI.toast(T('Windows voice typing is unavailable: Win+H'), null, null, 5000); }
  };
  const mic = $('#j4mic'); if (mic) { mic.title = T('Dictate') + ' · Ctrl+Alt+J'; mic.onclick = e => { e.preventDefault(); dictate(); }; }
  window.__nerveVoice = { say: speak, stop: speakStop, on: () => voiceOn };
  window.__nerveChatUi = { open: openChat, focusAsk: openForDictate, openForDictate, dictate };
  window.__nerveChat = { running: () => !!chatRun, stop: () => { if (chatRun) { try { chatRun.abort(); } catch (e) {} } speakStop(); }, open: openForDictate, state: () => ({ running: !!chatRun }) };
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !chatPanel.hidden) { e.preventDefault(); e.stopImmediatePropagation(); chatPanel.hidden = true; return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyK' && !chatPanel.hidden) { e.preventDefault(); e.stopImmediatePropagation(); input.focus(); input.select(); }
  }, true);

  function tokenOf() {
    for (const s of document.scripts) {
      const m = /TOKEN\s*=\s*'([^']{8,})'/.exec(s.textContent || '');
      if (m) return m[1];
    }
    return '';
  }
  let es = null;
  function connect() {
    if (es || !window.EventSource || isPaused()) return;
    const tok = tokenOf(); if (!tok) return;
    try {
      es = new EventSource('/api/events?t=' + encodeURIComponent(tok));
      es.onmessage = e => {
        let m; try { m = JSON.parse(e.data); } catch (x) { return; }
        if (m.type === 'activity' && m.item) merge([m.item], true);
        else if (m.type === 'todoist') todoist();
      };
      es.onerror = () => {};
    } catch (e) { es = null; }
  }
  function disconnect() { if (es) { try { es.close(); } catch (e) {} es = null; } }
  function syncPause() {
    const p = isPaused();
    document.documentElement.classList.toggle('j4hid', p);
    if (p) { speakStop(); disconnect(); return; }
    connect(); tick(); nyTick();
    const now = Date.now();
    if (now - lastResume > 1000) { lastResume = now; reload(); }
  }

  addEventListener('resize', () => fitScene());
  document.addEventListener('visibilitychange', syncPause);
  addEventListener('blur', () => { blurred = true; syncPause(); });
  addEventListener('focus', () => { blurred = false; syncPause(); });

  for (const s of ['#left', '#card', '#ask', '#trd', '#tdy', '#goal']) { const e = $(s); if (e) e.classList.remove('show'); }
  document.body.classList.remove('asking');
  setLang(store('j4lang') || 'ru');
  setTheme(store('j4theme') || 'astro'); setForm(store('j4form') || 'universe');
  if (lab.checked && typeof NV.labels === 'function') NV.labels(true);
  connect();
  reload();
  showBrief(false);
  setInterval(() => { if (!isPaused()) tick(); }, 1000);
  setTimeout(nyTick, 0);
  setInterval(() => { if (!isPaused()) { paintNy(); paintPhrase(); } }, 30000);
  setInterval(() => { if (!isPaused()) activity(false); }, 30000);
  setInterval(() => { if (!isPaused()) { agents(); context(); } }, 60000);
  setInterval(() => { if (!isPaused()) { todoist(); goal(); probe(); } }, 120000);
  window.__nerveHUD4 = { reload, activity: () => activity(true), lang: setLang, paused: isPaused };
}
if (window.__nerveUI) boot(); else addEventListener('nerve-ui', boot);
})();
