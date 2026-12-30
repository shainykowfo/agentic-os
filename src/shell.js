(function () {
'use strict';
const root = document.documentElement;
const EN = () => root.lang === 'en';
const L = (ru, en) => !EN() ? ru : (window.__t && window.__t.has(ru) ? window.__t(ru) : en);
const $ = s => document.querySelector(s);
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
const MOD = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl ';
const ICON = {
  map: '<ellipse cx="12" cy="12" rx="9.2" ry="4" transform="rotate(-28 12 12)"/><circle cx="12" cy="12" r="2.6"/>',
  notes: '<path d="M6.5 3.5h7.6l4.4 4.4v12.6h-12z"/><path d="M14 3.7V8h4.3M9.3 12.4h5.6M9.3 15.8h5.6"/>',
  ask: '<path d="M4 5.5h16v11h-8.6L7 20.2v-3.7H4z"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.7 4.7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  view: '<path d="M4 8h9M17.5 8H20M4 16h2.5M11 16h9"/><circle cx="15.2" cy="8" r="2.2"/><circle cx="8.8" cy="16" r="2.2"/>',
  side: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.5v15"/>',
  panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M14.5 4.5v15"/>',
  garden: '<path d="M12 20.5v-9M12 13c0-4-2.6-6-6.8-6 0 4.300 2.600 6 6.800 6zM12 11c0-3.700 2.300-5.700 6.500-5.700 0 4-2.300 5.700-6.500 5.700z"/>',
  update: '<path d="M12 4v11M7.5 10.500 12 15l4.500-4.500M5 19.500h14"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

function boot() {
  const NV = window.__nerve, UI = window.__nerveUI, left = $('#j4left'), right = $('#j4right'), nav = $('#navPill'), top = $('#top'), stage = $('#j4stage');
  if (!NV || !UI || !left || !right || !nav || window.__nerveShell) return;
  root.classList.add('j5');
  const esc = NV.esc, btn = (id, icon, html, cls) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; if (cls) b.className = cls; b.innerHTML = svg(icon) + html; return b; };

  const label = (ru, en) => `<span class="t" data-ru="${ru}" data-en="${en}">${L(ru, en)}</span>`;
  const bMap = $('#j4hud'), bNotes = btn('j5notes', 'notes', label('Notes', 'Notes'), 'lnk'), bAsk = btn('j5ask', 'ask', label('Ask your notes', 'Ask your notes'), 'lnk');
  const bFind = btn('j5find', 'search', label('Search', 'Search') + `<kbd>${MOD}K</kbd>`, 'lnk');
  bMap.innerHTML = svg('map') + label('Map', 'Map');
  nav.setAttribute('aria-label', L('Sections', 'Sections'));
  bMap.after(bNotes, bAsk, bFind);
  left.insertBefore(nav, left.querySelector('.l-side-head').nextSibling);
  const foot = document.createElement('div'); foot.id = 'j5foot';
  const bNew = btn('j5new', 'plus', label('New note', 'New note')), viewBtn = $('#j4viewBtn');
  viewBtn.removeAttribute('data-i'); viewBtn.innerHTML = svg('view') + label('Customize', 'Customize');
  const bUpd = btn('j5upd', 'update', '<span class="u"></span>'); bUpd.hidden = true;
  foot.append(bNew, viewBtn, bUpd); left.appendChild(foot);

  for (const id of ['#j4hrsMod', '#j4nextMod', '#j4todayMod', '#j4kpi', '#j4now']) { const e = $(id); if (e) right.insertBefore(e, right.firstChild); }
  { const ag = $('#j4agMod'); if (ag) $('#j4nextMod').after(ag); const h = $('#j4hrsMod'), f = $('#j4flyMod'); if (f && h) f.after(h); }
  right.setAttribute('aria-label', L('Today and agents', 'Today and agents'));

  const bSide = btn('j5side', 'side', ''), bPanel = btn('j5panel', 'panel', '');
  top.insertBefore(bSide, top.firstChild); top.appendChild(bPanel);
  const status = $('#j4status'); if (status && stage) stage.appendChild(status);
  const veil = document.createElement('div'); veil.id = 'j5veil'; veil.hidden = true; document.body.appendChild(veil);

  const wideSide = () => innerWidth >= 900, widePanel = () => innerWidth >= 1200;
  let sideOn = store('j5side') !== '0', panelOn = store('j5panel') !== '0', drawer = '';
  function layout() {
    const s = wideSide() ? sideOn : drawer === 'side', p = view === 'map' && (widePanel() ? panelOn : drawer === 'panel');
    root.classList.toggle('j5-side', s); root.classList.toggle('j5-panel', p);
    left.classList.toggle('open', !wideSide() && s); right.classList.toggle('open', !widePanel() && p);
    left.inert = !s; right.inert = !p;
    veil.hidden = !drawer;
    bSide.setAttribute('aria-expanded', String(s)); bPanel.setAttribute('aria-expanded', String(p)); bPanel.hidden = view !== 'map';
    bSide.title = L(s ? 'Hide sidebar' : 'Show sidebar', s ? 'Hide sidebar' : 'Show sidebar') + ' · ['; bSide.setAttribute('aria-label', bSide.title);
    bPanel.title = L(p ? 'Hide day panel' : 'Show day panel', p ? 'Hide day panel' : 'Show day panel') + ' · ]'; bPanel.setAttribute('aria-label', bPanel.title);
  }
  function side(on) { on = on == null ? !root.classList.contains('j5-side') : on; if (wideSide()) { sideOn = on; store('j5side', on ? '1' : '0'); } else drawer = on ? 'side' : ''; layout(); }
  function panel(on) { on = on == null ? !root.classList.contains('j5-panel') : on; if (on && view !== 'map') setView('map'); if (widePanel()) { panelOn = on; store('j5panel', on ? '1' : '0'); } else drawer = on ? 'panel' : ''; layout(); }
  bSide.onclick = () => side(); bPanel.onclick = () => panel(); veil.onclick = () => { drawer = ''; layout(); };
  let was = [wideSide(), widePanel()];
  addEventListener('resize', () => { const now = [wideSide(), widePanel()]; if (now.join() !== was.join()) { was = now; drawer = ''; } layout(); });

  new ResizeObserver(() => root.classList.toggle('j5-tight', stage.clientWidth < 960)).observe(stage);

  let view = 'map';
  function setView(v, arg) {
    view = v === 'notes' ? 'notes' : 'map'; root.dataset.view = view;
    drawer = ''; if (NV.cover) NV.cover(view !== 'map');
    bMap.classList.toggle('on', view === 'map'); bNotes.classList.toggle('on', view === 'notes');
    bMap.setAttribute('aria-current', view === 'map' ? 'page' : 'false'); bNotes.setAttribute('aria-current', view === 'notes' ? 'page' : 'false');
    const N = window.__nerveNotes; if (N) { if (view === 'notes') { UI.openAsk(false); N.show(arg); } else N.hide(); }
    layout();
  }
  const home = bMap.onclick;
  bMap.onclick = e => { setView('map'); if (home) home.call(bMap, e); };
  bNotes.onclick = () => setView('notes');
  bAsk.onclick = () => { setView('map'); UI.openAsk(true); };
  bFind.onclick = () => window.__nervePalette && window.__nervePalette.open();
  bNew.onclick = () => { drawer = ''; layout(); window.__nervePalette && window.__nervePalette.capture(); };
  new MutationObserver(() => bAsk.classList.toggle('on', $('#ask').classList.contains('show'))).observe($('#ask'), { attributes: true, attributeFilter: ['class'] });
  $('#j4areas').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && view === 'notes' && window.__nerveNotes) { e.stopImmediatePropagation(); window.__nerveNotes.area(b.dataset.a); } }, true);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drawer) { e.preventDefault(); e.stopImmediatePropagation(); drawer = ''; layout(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === '[') { e.preventDefault(); side(); } else if (e.key === ']') { e.preventDefault(); panel(); }
    else if (e.key === '/' && window.__nervePalette) { e.preventDefault(); e.stopImmediatePropagation(); window.__nervePalette.open(); }
    else if (/^n$/i.test(e.key) && !document.querySelector('.uxm.show,#j4agent:not([hidden])')) { e.preventDefault(); setView(view === 'notes' ? 'map' : 'notes'); }
  }, true);

  const readSel = () => { const i = NV.sel(); if (i >= 0) setView('notes', i); };
  document.addEventListener('click', e => {
    if (e.target.closest('#cardRead')) { readSel(); return; }
    const a = e.target.closest('a[data-p]'); if (a && NV.D.app && NV.D.app.obsidian === false && window.nerve && window.nerve.openNote) { e.preventDefault(); window.nerve.openNote(a.dataset.p).then(r => { if (r && r.error) UI.toast(r.error, null, null, 4000); }); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && view === 'map' && $('#card.show') && (e.target === document.body || e.target.id === 'gl')) { e.preventDefault(); readSel(); } });
  { const c = $('#j4kpi [data-k=loose]'); if (c) { c.style.cursor = 'pointer'; c.addEventListener('click', () => UI.openTab('garden', true)); } }
  setTimeout(() => {
  const FULL = [['#goal', '#bGoal'], ['#income', '#bIncome']].map(([a, b]) => [$(a), $(b)]).filter(x => x[0] && x[1]);
  const syncNav = () => { let any = $('#ask').classList.contains('show'); for (const [m, b] of FULL) { const on = m.classList.contains('show'); any = any || on; b.classList.toggle('on', on); } bMap.classList.toggle('on', view === 'map' && !any); if (any && drawer) { drawer = ''; layout(); } };
  for (const m of [$('#ask'), ...FULL.map(x => x[0])]) new MutationObserver(syncNav).observe(m, { attributes: true, attributeFilter: ['class'] });
  nav.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !b.id) return; for (const [m, own] of FULL) if (own !== b && m.classList.contains('show')) { const x = m.querySelector('[data-x]'); if (x) x.click(); } }, true);
  }, 0);

  const paintLang = () => { paintUpd(); for (const s of document.querySelectorAll('#j4left .t[data-ru]')) s.textContent = L(s.dataset.ru, s.dataset.en); layout(); };
  new MutationObserver(paintLang).observe(root, { attributes: true, attributeFilter: ['lang'] });
  const NB = window.nerve || {}; let up = null;
  function paintUpd() {
    if (!up) return; const s = up.state, v = up.version || '';
    const text = { idle: L('Check for updates', 'Check for updates'), checking: L('Checking…', 'Checking…'), latest: L('Up to date', 'Up to date'), downloading: L('Downloading', 'Downloading') + ' ' + v + '…', ready: (v ? L('Update to', 'Update to') + ' ' + v : L('Update', 'Update')), error: L('Check again', 'Check again') }[s];
    bUpd.hidden = !text; if (!text) return;
    bUpd.disabled = s === 'checking' || s === 'downloading'; bUpd.classList.toggle('ready', s === 'ready');
    bUpd.querySelector('.u').textContent = text; bUpd.title = up.error || (up.current ? L('Now', 'Installed') + ': ' + up.current : text);
  }
  if (NB.updateStatus && NB.checkUpdate) {
    const take = s => { up = s; paintUpd(); };
    NB.updateStatus().then(take).catch(() => {}); NB.onUpdate(take);
    bUpd.onclick = () => (up && up.state === 'ready' ? NB.installUpdate() : NB.checkUpdate().then(take)).catch(e => UI.toast(e.message, null, null, 6000));
  }
  const EXTRA = { bGarden: 'garden' };
  const dress = () => { for (const id in EXTRA) { const b = document.getElementById(id); if (b && !b.querySelector('svg')) b.insertAdjacentHTML('afterbegin', svg(EXTRA[id])); } };
  dress(); new MutationObserver(dress).observe(nav, { childList: true, subtree: true });
  setTimeout(() => window.__nervePalette && window.__nervePalette.CMDS.push(
    { id: 'view.map', title_ru: 'Open the map', title_en: 'Open the map', run: () => setView('map') },
    { id: 'view.notes', title_ru: 'Open the note list', title_en: 'Open the note list', keys: 'N', run: () => setView('notes') },
    { id: 'ask.notes', title_ru: 'Ask your notes', title_en: 'Ask your notes', keys: 'A', run: () => bAsk.onclick() },
    { id: 'panel.side', title_ru: 'Toggle sidebar', title_en: 'Toggle sidebar', keys: '[', run: () => side() },
    { id: 'panel.day', title_ru: 'Toggle day panel', title_en: 'Toggle day panel', keys: ']', run: () => panel() },
    ...(NB.checkUpdate ? [{ id: 'update', title_ru: 'Update the app', title_en: 'Update the app', run: () => bUpd.onclick() }] : []),
    { id: 'garden', title_ru: 'Garden: missing links and duplicates', title_en: 'Garden: missing links and duplicates', keys: 'G', run: () => { setView('map'); UI.openTab('garden'); } },
    { id: 'record', title_ru: 'Change history', title_en: 'Change history', keys: 'H', run: () => { setView('map'); UI.openTab('record'); } }), 0);

  // ---------- first run: sample notes and the three things worth connecting
  const APP = NV.D.app || {}, bridge = window.nerve || {};
  const base = String(NV.D.vault || '');
  {
    const old = document.getElementById('j4vault'); if (old) old.remove();
    const v = document.createElement('button'); v.type = 'button'; v.id = 'j5vault'; v.title = 'Choose another notes folder';
    v.innerHTML = `<span>${esc(APP.demo ? 'Sample notes' : base || 'Notes folder')}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 10 4 4 4-4"/></svg>`;
    v.onclick = () => bridge.pickVault ? bridge.pickVault() : UI.toast('Folders can be changed in the desktop app', null, null, 4000);
    const c = $('#j4sideCount'); if (c) c.replaceWith(v);
  }
  if (APP.demo && store('j5start') !== 'done') {
    const box = document.createElement('section'); box.id = 'j5start'; box.setAttribute('aria-label', 'Set up');
    box.innerHTML = `<div class="r"><span>You are looking at sample notes</span><button type="button" class="go" data-do="vault">Choose your folder</button><button type="button" data-do="todoist">Connect Todoist</button><button type="button" data-do="agents">Agents</button><button type="button" class="x" aria-label="Close setup">×</button></div>
      <form hidden><input type="password" autocomplete="off" spellcheck="false" placeholder="Todoist API token (Settings, Integrations, Developer)" aria-label="Todoist API token"><button type="submit">Save</button></form>`;
    stage.appendChild(box);
    UI.api('/api/agents').then(d => { const on = (d.agents || []).filter(a => a.status !== 'missing' && a.status !== 'offline').length;
      box.querySelector('[data-do=agents]').textContent = on ? `${on} ${on === 1 ? 'agent' : 'agents'} found` : 'Agents'; }).catch(() => {});
    box.querySelector('.x').onclick = () => { store('j5start', 'done'); box.remove(); };
    box.querySelector('[data-do=vault]').onclick = () => bridge.pickVault ? bridge.pickVault() : UI.toast('Folders can be chosen in the desktop app', null, null, 4000);
    box.querySelector('[data-do=agents]').onclick = () => { panel(true); const m = $('#j4agMod'); if (m) m.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    const tk = box.querySelector('form');
    box.querySelector('[data-do=todoist]').onclick = () => { if (!bridge.todoist) { UI.toast('Todoist can be connected in the desktop app', null, null, 4000); return; } tk.hidden = !tk.hidden; if (!tk.hidden) tk.querySelector('input').focus(); };
    tk.onsubmit = async e => { e.preventDefault(); const i = tk.querySelector('input'), b = tk.querySelector('button'); if (!i.value.trim()) return; b.disabled = true;
      const r = await bridge.todoist(i.value.trim()).catch(x => ({ error: x.message })); b.disabled = false; i.value = '';
      if (r && r.ok) { tk.hidden = true; box.querySelector('[data-do=todoist]').textContent = 'Todoist connected'; setTimeout(() => window.__nerveHUD4 && window.__nerveHUD4.reload(), 1500); } else UI.toast(r && r.error || 'Todoist did not accept this token', null, null, 6000); };
  }
  window.__nerveShell = { view: setView, current: () => view, side, panel, layout };
  setView('map');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.webdriver && !store('j5rm')) { store('j5rm', '1'); setView('notes'); }
}
if (window.__nerveUI) boot(); else addEventListener('nerve-ui', boot);
})();
