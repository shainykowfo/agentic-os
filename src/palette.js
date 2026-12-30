(function () {
'use strict';

const KEEP = 5, RECENT_KEY = 'nerve2.palette.recent';
const EN = {
  'Commands': 'Commands', 'command': 'command', 'note': 'note', 'recent': 'recent',
  'Find a note, run a command, ask a question': 'Find a note, run a command, ask a question', '? searches notes only': '? searches notes only',
  'Enter — save to Inbox': 'Enter — save to Inbox', 'Nothing found': 'Nothing found',
  'Type text after ?': 'Type text after ?', 'searching…': 'searching…', 'Saved to Inbox': 'Saved to Inbox',
  'Failed': 'Failed', 'no server': 'no server', 'No focus step': 'No focus step',
  'Done': 'Done', 'Skipped': 'Skipped', 'Opening…': 'Opening…', 'Voice is in the chat': 'Voice is in the chat',
  'Notes': 'Notes', 'Ask your notes': 'Ask your notes', 'Open': 'Open', 'read': 'read',
  'NY open is unavailable': 'NY open is unavailable', 'Thought': 'Thought', 'Undo': 'Undo', 'Removed from Inbox': 'Removed from Inbox', 'now': 'now'
};
const T = s => {
  if (!(typeof document !== 'undefined' && document.documentElement.lang === 'en')) return s;
  if (EN[s] != null) return EN[s];
  return window.__t ? window.__t(s) : s;
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

function fuzzy(q, s) {
  const a = norm(q), b = norm(s);
  if (!a) return 0;
  if (!b) return -1;
  const i = b.indexOf(a);
  if (i >= 0) return 100 - Math.min(40, i);
  let p = 0, gaps = 0, last = -1;
  for (const ch of a) {
    const k = b.indexOf(ch, p);
    if (k < 0) return -1;
    if (last >= 0 && k > last + 1) gaps++;
    last = k; p = k + 1;
  }
  return 40 - gaps * 3;
}

const strong = (q, c) => norm(q).split(' ').filter(Boolean).every(t => [c.title_ru, c.title_en, c.id].filter(Boolean).some(s => norm(s).includes(t)));

const recentPush = (arr, id, keep = KEEP) => [id].concat((Array.isArray(arr) ? arr : []).filter(x => x !== id)).slice(0, keep);

function parseQuery(v) {
  const s = String(v == null ? '' : v).trimStart();
  return s.startsWith('?') ? { mode: 'note', text: s.slice(1).trim() } : { mode: 'cmd', text: s.trim() };
}

function rank(q, list, recent) {
  const query = norm(q);
  if (!query) {
    const top = [];
    for (const id of Array.isArray(recent) ? recent : []) {
      if (top.length >= KEEP) break;
      const c = list.find(x => x.id === id);
      if (c && top.indexOf(c) < 0) top.push(c);
    }
    return { list: top.concat(list.filter(c => top.indexOf(c) < 0)), recentCount: top.length };
  }
  const toks = query.split(' ').filter(Boolean), out = [];
  for (const c of list) {
    const hay = [c.title_ru, c.title_en, c.id, c.keys].filter(Boolean).map(norm);
    let total = 0, ok = true;
    for (const t of toks) {
      let best = -1;
      for (const s of hay) { const v = fuzzy(t, s); if (v > best) best = v; }
      if (best < 0) { ok = false; break; }
      total += best;
    }
    if (ok) out.push([total, c]);
  }
  out.sort((a, b) => b[0] - a[0]);
  return { list: out.map(x => x[1]), recentCount: 0 };
}

const $ = s => document.querySelector(s);
const ui = () => window.__nerveUI;
const api = (u, b) => { const U = ui(); return U && U.api ? U.api(u, b) : Promise.reject(new Error(T('no server'))); };
const toast = t => { const U = ui(); if (U && U.toast) U.toast(t, null, null, 3200); };
const fail = e => toast(T('Failed') + ': ' + String((e && e.message) || e).slice(0, 160));

function saved(r) {
  const U = ui(); if (!U || !U.toast) return;
  if (!r || !r.line) { toast(T('Saved to Inbox')); return; }
  U.toast(T('Saved to Inbox'), T('Undo'), () => api('/api/capture/undo', { line: r.line }).then(() => toast(T('Removed from Inbox'))).catch(fail), 7000);
}

function openChat() {
  const c = window.__nerveChatUi;
  if (c && c.open) { c.open(); return; }
  const p = $('#j4chat'); if (p) p.hidden = false;
}
function askJarvis() { openChat(); const i = $('#j4askq'); if (i) { try { i.focus(); i.select(); } catch (e) {} } }
function briefing() { const b = $('#j4briefBtn'); if (b) b.click(); }
function agentsPanel() {
  const right = $('#j4right'); if (!right) return;
  if (window.__nerveShell) window.__nerveShell.panel(true);
  if (window.innerWidth < 1200) { const f = right.querySelector('[data-ag]'); if (f) f.focus(); return; }
  const m = $('#j4agMod'); if (!m) return;
  if (m.scrollIntoView) m.scrollIntoView({ block: 'nearest' });
  m.classList.add('j4pal-flash');
  setTimeout(() => m.classList.remove('j4pal-flash'), 1200);
}
function toggleVoice() { const b = $('#j4chatVoice'); if (b) b.click(); else toast(T('Voice is in the chat')); }
function setLang(l) { const h = window.__nerveHUD4; if (h && h.lang) h.lang(l); }
function nextView() {
  const bs = [].slice.call(document.querySelectorAll('#j4forms [data-f]'));
  if (!bs.length) return;
  const i = bs.findIndex(b => b.classList.contains('on'));
  const n = bs[(i + 1) % bs.length];
  if (n) n.click();
}
function startCapture() { if (state && state.capture) state.capture(); return true; }

const CMDS = [
  { id: 'chat.open', title_ru: 'Open chat', title_en: 'Open chat', run: openChat },
  { id: 'chat.ask', title_ru: 'Open chat and ask', title_en: 'Open chat and ask', run: askJarvis },
  { id: 'brief', title_ru: 'Briefing', title_en: 'Briefing', run: briefing },
  { id: 'agents.panel', title_ru: 'Agents panel', title_en: 'Agents panel', run: agentsPanel },
  { id: 'capture', title_ru: 'Capture a thought', title_en: 'Capture a thought', run: startCapture },
  { id: 'voice', title_ru: 'Toggle voice', title_en: 'Toggle voice', run: toggleVoice },
  { id: 'vault', title_ru: 'Open notes folder', title_en: 'Open notes folder', run: () => { if (window.nerve && window.nerve.pickVault) window.nerve.pickVault(); } },
  { id: 'view.next', title_ru: 'Next view', title_en: 'Next view', run: nextView }
];

let state = null, agents = [];

function agentCmds() {
  return agents.map(a => ({
    id: 'agent.open.' + a.id,
    title_ru: 'Open agent: ' + a.name,
    title_en: 'Open agent: ' + a.name,
    run: () => api('/api/agent/open', { id: a.id }).then(() => toast(T('Opening…'))).catch(fail)
  }));
}

function loadRecent() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string').slice(0, KEEP) : []; } catch (e) { return []; }
}
function saveRecent(a) { try { localStorage.setItem(RECENT_KEY, JSON.stringify(a.slice(0, KEEP))); } catch (e) {} }

const isChatInput = el => {
  if (!el || !el.tagName) return false;
  if (!/^(INPUT|TEXTAREA)$/.test(el.tagName) && !el.isContentEditable) return false;
  if (el.id === 'j4askq') return true;
  return !!(el.closest && el.closest('#j4chat, #j4agent'));
};

function mount() {
  if (state) return state;
  const NV = window.__nerve, U = window.__nerveUI;
  if (!NV || !U || typeof document === 'undefined') return null;

  const box = document.createElement('div');
  box.id = 'j4pal'; box.className = 'j4pal'; box.hidden = true;
  box.innerHTML = '<div class="j4pal-box" role="dialog" aria-modal="true" aria-label="' + esc(T('Commands')) + '">'
    + '<div class="j4pal-in"><input id="j4palq" type="text" role="combobox" aria-expanded="true" aria-controls="j4palList" aria-autocomplete="list" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div>'
    + '<ul id="j4palList" role="listbox" aria-label="' + esc(T('Commands')) + '"></ul>'
    + '<div class="j4pal-ft"><span>↑↓</span><span>Enter ' + esc(T('Open').toLowerCase()) + '</span><span>Shift Enter ' + esc(T('read')) + '</span><span class="j4pal-tip">' + esc(T('? searches notes only')) + '</span></div></div>';
  document.body.appendChild(box);
  const input = box.querySelector('#j4palq'), list = box.querySelector('#j4palList');
  const S = state = { open: false, mode: 'cmd', pi: 0, items: [], notes: [], noteBusy: false, noteSeq: 0, qWas: '', touched: false, agentsLoaded: false, openPal: null };

  function render() {
    if (!S.open) return;
    const en = document.documentElement.lang === 'en';
    let html = '';
    S.items = [];
    if (S.mode === 'capture') {
      html = '<li class="j4pal-hint" role="presentation">' + esc(T('Enter — save to Inbox')) + '</li>';
    } else if (S.mode === 'note') {
      S.items = S.notes.map(n => ({ title: n.title, sub: n.sub || T('note'), run: () => openNote(n) }));
      if (!S.items.length) html = '<li class="j4pal-hint" role="presentation">' + esc(S.noteBusy ? T('searching…') : (parseQuery(input.value).text ? T('Nothing found') : T('Type text after ?'))) + '</li>';
    } else {
      const r = rank(input.value, CMDS.concat(agentCmds()), loadRecent());
      const cmd = (c, k) => ({
        title: en ? c.title_en : c.title_ru,
        sub: k < r.recentCount ? T('recent') : (c.keys || T('command')),
        run: () => runCmd(c)
      });
      const q = input.value.trim(), N = window.__nerveNotes;
      if (q.length < 2 || !N || !N.search) S.items = r.list.map(cmd);
      else {
        const sure = r.list.filter(c => strong(q, c)), notes = N.search(q, 8);
        S.items = (sure.length || notes.length ? sure.slice(0, 5) : r.list).map(cmd)
          .concat(notes.map((n, k) => ({ title: n.title, sub: n.sub, dot: n.color, group: k ? '' : T('Notes'), note: n, run: read => openNote(n, read) })));
        if (norm(q).length > 2) S.items.push({ title: T('Ask your notes') + ': ' + q, sub: '', group: ' ', run: () => { closePal(); if (N.ask) N.ask(q); } });
      }
    }
    if (S.pi > S.items.length - 1) S.pi = Math.max(0, S.items.length - 1);
    if (S.items.length) {
      html = S.items.map((x, k) => (x.group ? '<li class="j4pal-gr" role="presentation">' + esc(x.group.trim()) + '</li>' : '') + '<li role="option" id="j4palI' + k + '" data-k="' + k + '" aria-selected="' + (k === S.pi) + '">' + (x.dot ? '<i style="background:' + esc(x.dot) + '"></i>' : '') + '<b>' + esc(x.title) + '</b><small>' + esc(x.sub || '') + '</small></li>').join('');
    } else if (S.mode === 'cmd') {
      html = '<li class="j4pal-hint" role="presentation">' + esc(T('Nothing found')) + '</li>';
    }
    list.innerHTML = html;
    const cur = list.querySelector('#j4palI' + S.pi);
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', S.items.length ? 'j4palI' + S.pi : '');
  }

  function openNote(n, read) {
    const N = window.__nerve, sh = window.__nerveShell;
    closePal();
    if (sh && (read || sh.current() === 'notes')) { sh.view('notes', n.i); return; }
    if (N && typeof N.select === 'function') N.select(n.i, true);
  }

  function runCmd(c) {
    if (!c) return;
    saveRecent(recentPush(loadRecent(), c.id));
    try { const r = c.run(); if (r && r.catch) r.catch(fail); } catch (e) { fail(e); }
    if (S.open && S.mode === 'cmd') closePal();
  }

  function startCaptureMode() {
    S.mode = 'capture'; box.classList.add('cap'); S.pi = 0; S.notes = []; S.noteBusy = false;
    input.value = ''; input.placeholder = T('Thought');
    render();
    input.focus();
  }

  function seedNotes(text) {
    const seq = ++S.noteSeq, q = document.getElementById('q'), res = document.getElementById('res');
    S.noteBusy = !!text; S.notes = [];
    render();
    if (!text) return;
    if (!q || !res) { S.noteBusy = false; render(); return; }
    if (!S.touched) { S.qWas = q.value; S.touched = true; }
    res.classList.remove('show');
    q.value = text;
    q.dispatchEvent(new Event('input', { bubbles: true }));
    const t0 = Date.now();
    const poll = () => {
      if (seq !== S.noteSeq || !S.open) return;
      if (res.classList.contains('show')) {
        const nodes = (window.__nerve && window.__nerve.nodes) || [];
        S.notes = [].slice.call(res.querySelectorAll('[data-i]')).map(el => {
          const i = +el.dataset.i, n = nodes[i];
          return { i: i, title: n ? n.t : String(el.textContent || '').trim(), sub: n ? String(n.p).split('/').slice(0, -1).join(' / ') : '' };
        });
        S.noteBusy = false; S.pi = 0; render(); return;
      }
      if (Date.now() - t0 > 900) { S.noteBusy = false; render(); return; }
      setTimeout(poll, 40);
    };
    setTimeout(poll, 30);
  }

  function openPal() {
    S.open = true; S.mode = 'cmd'; box.classList.remove('cap'); S.pi = 0; S.notes = []; S.noteBusy = false;
    box.hidden = false;
    document.documentElement.classList.add('j4pal-on');
    input.value = ''; input.placeholder = T('Find a note, run a command, ask a question');
    render();
    input.focus();
    if (!S.agentsLoaded) api('/api/agents').then(d => {
      agents = (d && d.agents) || []; S.agentsLoaded = true;
      if (S.open && S.mode === 'cmd') render();
    }).catch(() => { S.agentsLoaded = true; });
  }

  function closePal() {
    if (!S.open) return;
    S.open = false;
    S.noteSeq++;
    box.hidden = true;
    document.documentElement.classList.remove('j4pal-on');
    if (S.touched) {
      S.touched = false;
      const q = document.getElementById('q');
      if (q && q.value !== S.qWas) { q.value = S.qWas; q.dispatchEvent(new Event('input', { bubbles: true })); }
    }
  }

  function enter(read) {
    if (S.mode === 'capture') {
      const text = input.value.trim();
      if (!text) return;
      api('/api/capture', { text }).then(r => { closePal(); saved(r); }).catch(fail);
      return;
    }
    const it = S.items[S.pi];
    if (it) it.run(read);
  }

  addEventListener('keydown', e => {
    const k = (e.key || '').toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (e.shiftKey || e.altKey || (e.code !== 'KeyK' && k !== 'k')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (S.open) { closePal(); return; }
      if (isChatInput(document.activeElement)) return;
      openPal();
      return;
    }
    if (k === 'escape' && S.open) { e.preventDefault(); e.stopImmediatePropagation(); closePal(); }
  }, true);

  input.addEventListener('input', () => {
    if (S.mode === 'capture') return;
    const pq = parseQuery(input.value);
    S.mode = pq.mode; S.pi = 0;
    if (S.mode === 'note') seedNotes(pq.text);
    else { S.noteSeq++; S.notes = []; render(); }
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (S.items.length) { S.pi = (S.pi + 1) % S.items.length; render(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (S.items.length) { S.pi = (S.pi - 1 + S.items.length) % S.items.length; render(); } }
    else if (e.key === 'Enter') { e.preventDefault(); enter(e.shiftKey); }
  });
  list.addEventListener('click', e => { const li = e.target.closest('li[data-k]'); if (li) { S.pi = +li.dataset.k; enter(); } });
  box.addEventListener('pointerdown', e => { if (e.target === box) closePal(); });
  S.openPal = openPal; S.capture = startCaptureMode;

  return S;
}

const pure = { CMDS, strong, fuzzy, rank, parseQuery, recentPush, KEEP, agentCmds };
if (typeof module !== 'undefined' && module.exports) module.exports = pure;
if (typeof window !== 'undefined') window.__nervePalette = { mount, saved, capture: () => { if (state) { if (!state.open) state.openPal(); state.capture(); } }, open: () => (state && state.openPal ? state.openPal() : null), CMDS, fuzzy, rank, KEEP };
})();
