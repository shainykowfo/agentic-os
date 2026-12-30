(() => {
'use strict';
function euro(minCut, beta, dCut) {
  let x = null, dx = 0, tp = 0;
  const al = (cut, dt) => { const r = 2 * Math.PI * cut * dt; return r / (r + 1); };
  return (v, t) => {
    if (x === null) { x = v; tp = t; return v; }
    const dt = Math.max(1e-3, (t - tp) / 1000); tp = t;
    dx += al(dCut, dt) * ((v - x) / dt - dx);
    x += al(minCut + beta * Math.abs(dx), dt) * (v - x);
    return x;
  };
}
const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]];
function features(L, asp) {
  const p = i => [L[i].x * asp, L[i].y, (L[i].z || 0) * asp];
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const w = p(0), scale = Math.max(d(w, p(9)), d(p(5), p(17)) * 1.3, d(w, p(5)) * 1.05, 1e-4);
  const pr = d(p(4), p(8)) / scale;
  const ext = FINGERS.map(([t, q]) => d(w, p(t)) / Math.max(1e-6, d(w, p(q))));
  const nExt = ext.filter(e => e > 1.1).length, nCurl = ext.filter(e => e < 0.98).length;
  let px = 0, py = 0; for (const i of [0, 5, 9, 13, 17]) { px += L[i].x * asp / 5; py += L[i].y / 5; }
  const edge = px / asp < 0.04 || px / asp > 0.96 || py < 0.04 || py > 0.95 || L[0].y > 0.99;
  const pp = [(p(4)[0] + p(8)[0]) / 2, (p(4)[1] + p(8)[1]) / 2, (p(4)[2] + p(8)[2]) / 2];
  const b3 = Math.max(d(p(12), pp), d(p(16), pp), d(p(20), pp)) / scale;
  const vee = ext[0] > 1.1 && ext[1] > 1.1 && ext[2] < 1 && ext[3] < 1 && d(p(8), p(12)) / scale > 0.2 && pr > 0.3;
  const pt = ext[0] > 1.1 && ext[1] < 1.02 && ext[2] < 1 && ext[3] < 1 && !edge;
  const tipsY = (L[8].y + L[12].y + L[16].y + L[20].y) / 4;
  return { pr, edge, scale, open: nExt >= 3 && pr > 0.45, fist: nCurl === 4 && pr > 0.3 && !edge, bunch: pr < 0.3 && b3 < 0.3 && !edge, vee: vee && !edge, pt,
    up: py < 0.30 && L[0].y > tipsY && !edge, ix: L[8].x * asp, iy: L[8].y,
    palm: [px, py], pin: [(L[4].x + L[8].x) / 2 * asp, (L[4].y + L[8].y) / 2] };
}

function createGestures(opt) {
  const o = Object.assign({
    on: 0.24, off: 0.38, onN: 2, offN: 3,
    arm: 3, lost: 300, match: 0.35,
    fistDelay: 150, fistHold: 850, still: 0.06,
    swipe: false, swDx: 0.3, swV: 1.5, swWin: 280, swCd: 1100, afterPinch: 600, swArm: 7,
    veeDelay: 150, veeHold: 650, formCd: 900, veeDbl: 1200,
    pointMax: 350, pointStill: 0.035,
    palmDelay: 120, palmHold: 1100,
    bloomHold: 250, openHold: 300, bloomGap: 400, bloomK: 1.6, bloomCd: 450,
  }, opt);
  let tracks = [], nid = 1, mode = 'idle', grab = null, zoom = null, cdUntil = -1e9, lastPinchEnd = -1e9, zoomGraceUntil = -1e9, frameT = 0;
  const newTrack = t => ({ id: nid++, age: 0, t, fx: euro(1.0, 3.5, 1), fy: euro(1.0, 3.5, 1), cx: euro(1.2, 3, 1), cy: euro(1.2, 3, 1),
    pinch: false, pinT: 0, nOn: 0, nOff: 0, relT: 0, hist: [], fistT: 0, fist0: null, fistMiss: 0, fistDone: false, prog: 0,
    veeT: 0, vee0: null, veeMiss: 0, veeDone: false, veeLock: 0, lastVee: 0, wasVee: false, bN: 0, oN: 0, bS: 0, bE: 0, oS: 0, oE: 0, bloomCd: 0,
    point: false, pointPinch: false, pointT: 0, pointMoved: false, pointStart: null, click: null, ix: 0, iy: 0, up: false,
    px: euro(1.0, 3.5, 1), py: euro(1.0, 3.5, 1), ptT: -1e9, ptN: 0, ptHist: [], cmpT: 0, aim: null, scale: null, gain: 1,
    palmT: 0, palm0: null, palmDone: false, palmMiss: 0, palmProg: 0 });
  function pointAt(tr, tt) {
    if (!tr.ptHist.length) return null;
    let best = tr.ptHist[0];
    for (const p of tr.ptHist) if (Math.abs(p.t - tt) < Math.abs(best.t - tt)) best = p;
    return [best.x, best.y];
  }
  function vel(tr, tEnd) {
    const h = tr.hist.filter(s => s.t <= tEnd && s.t >= tEnd - 140); if (h.length < 2) return [0, 0];
    const a = h[0], b = h[h.length - 1], dt = (b.t - a.t) / 1000;
    return dt > 0.03 ? [(b.x - a.x) / dt, (b.y - a.y) / dt] : [0, 0];
  }
  function update(tr, f, t) {
    tr.age++; tr.dt = Math.max(0.02, (t - tr.t) / 1000); tr.t = t; tr.f = f; tr.raw = f.palm;
    tr.palm = [tr.fx(f.palm[0], t), tr.fy(f.palm[1], t)];
    tr.pinP = [tr.cx(f.pin[0], t), tr.cy(f.pin[1], t)];
    tr.hist.push({ t, x: tr.palm[0], y: tr.palm[1], open: f.open }); while (tr.hist.length && t - tr.hist[0].t > 500) tr.hist.shift();
    tr.bN = f.bunch ? tr.bN + 1 : 0; tr.oN = f.open && !f.edge ? tr.oN + 1 : 0;
    tr.point = f.pt; tr.ix = f.ix; tr.iy = f.iy; tr.up = f.up && f.open; tr.wasVee = tr.veeNow; tr.veeNow = f.vee;
    tr.scale = tr.scale == null ? f.scale : tr.scale + (f.scale - tr.scale) * 0.15;
    if (f.pt) { if (t - tr.ptT > 250) tr.ptN = 0; tr.ptN++; tr.ptT = t; } else if (t - tr.ptT > 250) tr.ptN = 0;
    const ptx = tr.px(f.ix, t), pty = tr.py(f.iy, t); tr.ptHist.push({ t, x: ptx, y: pty }); while (tr.ptHist.length && t - tr.ptHist[0].t > 500) tr.ptHist.shift();
    if (tr.bN >= 2 && tr.pinch && t - tr.pinT < 250 && !tr.moved) { tr.pinch = false; tr.pointPinch = false; tr.pointStart = null; tr.nOn = 0; tr.nOff = 0; tr.cancel = true; }
    if (!tr.pinch) {
      const blooming = tr.bS && tr.bE - tr.bS >= o.bloomHold && t - tr.bE <= o.bloomGap;
      const onCond = f.pr < o.on && !f.fist && !f.edge && !f.bunch && !blooming;
      if (onCond) { if (!tr.nOn) tr.cmpT = t; tr.nOn++; } else tr.nOn = 0;
      if (tr.nOn >= o.onN) { tr.pinch = true; tr.pinT = t; tr.moved = false; tr.nOff = 0; tr.fistT = 0; tr.prog = 0; tr.bS = tr.oS = 0;
        if (tr.ptN >= 3 && t - tr.ptT <= 250) {
          tr.pointPinch = true; tr.pointT = t; tr.pointMoved = false; tr.pointStart = tr.palm.slice(); tr.aim = pointAt(tr, tr.cmpT - 120) || [tr.ix, tr.iy];
        } }
    } else {
      const zoff = mode === 'zoom' ? 0.5 : o.off, zoffN = mode === 'zoom' ? 5 : o.offN;
      if (f.pr > zoff) { if (!tr.nOff) tr.relT = t; tr.nOff++; } else tr.nOff = 0;
      if (tr.pointPinch && (t - tr.pointT > o.pointMax || (tr.pointStart && Math.hypot(tr.palm[0] - tr.pointStart[0], tr.palm[1] - tr.pointStart[1]) > o.pointStill))) { tr.pointPinch = false; tr.pointStart = null; }
      if (tr.nOff >= zoffN) {
        if (tr.pointPinch) {
          const moved = tr.pointMoved || (tr.pointStart && Math.hypot(tr.palm[0] - tr.pointStart[0], tr.palm[1] - tr.pointStart[1]) > o.pointStill);
          if (t - tr.pointT <= o.pointMax && !moved && tr.aim) tr.click = { x: tr.aim[0], y: tr.aim[1] };
          tr.pointPinch = false; tr.pointStart = null;
        }
        tr.pinch = false; tr.nOn = 0; lastPinchEnd = t; tr.bS = tr.oS = 0;
      }
    }
    if (!tr.pinch) {
      if (f.bunch) { if (!tr.bS || t - tr.bE > 200) tr.bS = t; tr.bE = t; }
      if (f.open && !f.edge) { if (!tr.oS || t - tr.oE > 120) tr.oS = t; tr.oE = t; }
    }
  }
  function step(hands, t, asp) {
    asp = asp > 0 ? asp : 4 / 3; frameT = t;
    const acts = [], F = (hands || []).filter(h => h && h.lm && h.lm.length >= 21).slice(0, 2).map(h => features(h.lm, asp)), seen = new Set();
    for (const f of F) {
      let best = null, bd = o.match;
      for (const tr of tracks) { if (seen.has(tr)) continue; const d = Math.hypot(tr.raw[0] - f.palm[0], tr.raw[1] - f.palm[1]); if (d < bd) { bd = d; best = tr; } }
      if (!best) { best = newTrack(t); best.raw = f.palm; tracks.push(best); }
      seen.add(best); update(best, f, t);
    }
    tracks = tracks.filter(tr => seen.has(tr) || t - tr.t <= o.lost);
    const armed = tracks.filter(tr => tr.age >= o.arm), P = armed.filter(tr => tr.pinch && !tr.pointPinch);
    let next = P.length >= 2 ? 'zoom' : P.length === 1 ? 'rotate' : 'idle';
    if (mode === 'zoom' && next !== 'zoom') { acts.push({ type: 'zoomEnd' }); zoom = null; zoomGraceUntil = t + 300; if (next === 'rotate') next = 'idle'; }
    if (next === 'rotate' && t < zoomGraceUntil) next = 'idle';
    if (mode === 'rotate' && grab && (next !== 'rotate' || grab.tr !== P[0])) {
      const tr = grab.tr, gone = !tracks.includes(tr), v = next === 'idle' && !tr.cancel ? vel(tr, gone ? tr.t : tr.relT || tr.t) : [0, 0];
      acts.push({ type: 'release', vx: v[0], vy: v[1], undo: !!tr.cancel, gain: grab.gain || 1 }); grab = null; tr.cancel = false;
    }
    if (next === 'zoom') {
      const [a, b] = P, d = Math.max(1e-3, Math.hypot(a.pinP[0] - b.pinP[0], a.pinP[1] - b.pinP[1]));
      if (!zoom) { zoom = { a, b, d0: d, k: 1 }; acts.push({ type: 'zoomStart' }); }
      else { const k = zoom.d0 / d; if (Math.abs(k - zoom.k) > 1e-3) { zoom.k = k; acts.push({ type: 'zoom', k }); } }
    } else if (next === 'rotate') {
      const tr = P[0];
      if (!grab) { const gain = Math.max(1, Math.min(3, 0.2 / (tr.scale || 0.2))); grab = { tr, x: tr.palm[0], y: tr.palm[1], x0: tr.palm[0], y0: tr.palm[1], hold: false, gain }; acts.push({ type: 'grab' }); }
      else if (tr.t === t && !tr.nOff) {
        if (grab.hold) { grab.x = tr.palm[0]; grab.y = tr.palm[1]; grab.hold = false; }
        const dx = tr.palm[0] - grab.x, dy = tr.palm[1] - grab.y; grab.x = tr.palm[0]; grab.y = tr.palm[1];
        const glitch = Math.hypot(dx, dy) > 4 * tr.dt;
        if (!glitch && Math.abs(dx) + Math.abs(dy) > 1e-5) { acts.push({ type: 'rotate', dx, dy, gain: grab.gain }); if (Math.hypot(tr.palm[0] - grab.x0, tr.palm[1] - grab.y0) > 0.03) tr.moved = true; }
      } else grab.hold = true;
    }
    mode = next;
    for (const tr of armed) {
      if (tr.pointPinch && tr.pointStart && Math.hypot(tr.palm[0] - tr.pointStart[0], tr.palm[1] - tr.pointStart[1]) > o.pointStill) tr.pointMoved = true;
      if (tr.t === t && tr.veeNow && !tr.wasVee && !tr.pinch && t - lastPinchEnd > 300) {
        if (t - tr.lastVee <= o.veeDbl) {
          acts.push({ type: 'surprise', id: tr.id }); tr.lastVee = 0; tr.veeT = 0; tr.vprog = 0; tr.veeDone = true; tr.veeLock = t + o.formCd;
          cdUntil = Math.max(cdUntil, t + o.formCd);
        } else tr.lastVee = t;
      }
      if (tr.t === t && next === 'idle' && !tr.pinch && tr.up && t - lastPinchEnd > 300) {
        tr.palmMiss = 0;
        if (!tr.palmT || Math.hypot(tr.palm[0] - tr.palm0[0], tr.palm[1] - tr.palm0[1]) > o.still) { tr.palmT = t; tr.palm0 = tr.palm.slice(); }
        tr.palmProg = Math.max(0, Math.min(1, (t - tr.palmT - o.palmDelay) / o.palmHold));
        if (tr.palmProg >= 1 && !tr.palmDone) { tr.palmDone = true; acts.push({ type: 'dictate', id: tr.id }); }
      } else if (tr.t === t && ++tr.palmMiss >= 3) { tr.palmT = 0; tr.palmDone = false; tr.palmProg = 0; }
      if (tr.t !== t) continue;
      if (next === 'idle' && tr.f.fist && !tr.pinch && t - lastPinchEnd > 300) {
        tr.fistMiss = 0;
        if (!tr.fistT || Math.hypot(tr.palm[0] - tr.fist0[0], tr.palm[1] - tr.fist0[1]) > o.still) { tr.fistT = t; tr.fist0 = tr.palm.slice(); }
        tr.prog = Math.max(0, Math.min(1, (t - tr.fistT - o.fistDelay) / o.fistHold));
        if (tr.prog >= 1 && !tr.fistDone) { tr.fistDone = true; acts.push({ type: 'reset', id: tr.id }); }
      } else if (++tr.fistMiss >= 3) { tr.fistT = 0; tr.fistDone = false; }
      if (next === 'idle' && tr.f.vee && !tr.pinch && t >= cdUntil && t >= tr.veeLock) {
        tr.veeMiss = 0;
        if (!tr.veeT || Math.hypot(tr.palm[0] - tr.vee0[0], tr.palm[1] - tr.vee0[1]) > o.still) { tr.veeT = t; tr.vee0 = tr.palm.slice(); }
        tr.vprog = Math.max(0, Math.min(1, (t - tr.veeT - o.veeDelay) / o.veeHold));
        if (tr.vprog >= 1 && !tr.veeDone) { tr.veeDone = true; cdUntil = t + o.formCd; acts.push({ type: 'form', dir: 1, id: tr.id }); }
      } else if (++tr.veeMiss >= 3) { tr.veeT = 0; tr.vprog = 0; tr.veeDone = false; }
      tr.prog = tr.fistT ? Math.max(0, Math.min(1, (t - tr.fistT - o.fistDelay) / o.fistHold)) : 0;
      tr.kind = tr.vprog > 0 && !tr.veeDone ? 'vee' : 'fist'; if (tr.kind === 'vee') tr.prog = tr.vprog;
      if (tr.palmProg > 0 && !tr.palmDone) { tr.kind = 'palm'; tr.prog = tr.palmProg; }
      if (next !== 'idle' || tr.pinch || t < tr.bloomCd) continue;
      if (tr.oN >= 2 && tr.bS && tr.bE - tr.bS >= o.bloomHold && tr.oS > tr.bE && tr.oS - tr.bE <= o.bloomGap) {
        acts.push({ type: 'bloom', k: 1 / o.bloomK, id: tr.id }); tr.bS = tr.bE = 0; tr.bloomCd = t + o.bloomCd;
      } else if (tr.bN >= 2 && tr.oS && tr.oE - tr.oS >= o.openHold && tr.bS > tr.oE && tr.bS - tr.oE <= o.bloomGap) {
        acts.push({ type: 'bloom', k: o.bloomK, id: tr.id }); tr.oS = tr.oE = 0; tr.bloomCd = t + o.bloomCd;
      }
    }
    for (const tr of armed) if (tr.click) { acts.push({ type: 'pointClick', x: tr.click.x, y: tr.click.y, id: tr.id }); tr.click = null; }
    if (o.swipe && next === 'idle' && t >= cdUntil && t - lastPinchEnd >= o.afterPinch) for (const tr of armed) {
      if (tr.t !== t || tr.age < o.swArm || !tr.f.open) continue;
      const h = tr.hist.filter(s => t - s.t <= o.swWin); if (h.length < 3 || h.filter(s => s.open).length < h.length * 0.6) continue;
      const a = h[0], dx = tr.palm[0] - a.x, dy = tr.palm[1] - a.y, dt = Math.max(0.03, (t - a.t) / 1000);
      if (Math.abs(dx) > o.swDx && Math.abs(dx) > 2 * Math.abs(dy) && Math.abs(dx) / dt > o.swV) {
        acts.push({ type: 'swipe', dir: dx > 0 ? 1 : -1, id: tr.id }); cdUntil = t + o.swCd; tr.hist = []; break;
      }
    }
    return acts;
  }
  function view(asp) {
    asp = asp > 0 ? asp : 4 / 3;
    return {
      mode, zoomK: zoom ? zoom.k : 1, zoomIds: zoom ? [zoom.a.id, zoom.b.id] : null, grabId: grab ? grab.tr.id : 0,
      cursors: tracks.filter(tr => tr.age >= o.arm && (tr.pinP || tr.point || tr.pointPinch)).map(tr => {
        const locked = tr.pointPinch && tr.aim;
        const px = locked ? tr.aim[0] / asp : tr.point ? tr.ix / asp : tr.pinP[0] / asp;
        const py = locked ? tr.aim[1] : tr.point ? tr.iy : tr.pinP[1];
        const isPt = locked || !!tr.point;
        return { id: tr.id, x: px, y: py, pinch: tr.pinch, point: isPt, open: !!(tr.f && tr.f.open), prog: tr.prog || 0, kind: isPt && !(tr.prog > 0) ? 'point' : tr.kind || 'fist', bunch: !!(tr.f && tr.f.bunch), stale: tr.t !== frameT };
      }),
    };
  }
  return { step, view, state: () => mode };
}
if (typeof window === 'undefined') { if (typeof module !== 'undefined') module.exports = { createGestures, features }; return; }

function boot() {
  const NV = window.__nerve, box = document.getElementById('j4gest');
  if (!NV || !box || window.__J4G) return; window.__J4G = true;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const en = () => document.documentElement.lang === 'en';
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const ind = document.createElement('span'); ind.id = 'j4cam'; ind.hidden = true; ind.setAttribute('role', 'status'); ind.innerHTML = '<i></i><b></b>';
  const vb = document.getElementById('j4viewBtn');
  if (vb && vb.parentNode) vb.parentNode.insertBefore(ind, vb); else document.body.appendChild(ind);
  const say = (txt, err) => { ind.hidden = !txt; ind.classList.toggle('err', !!err); ind.querySelector('b').textContent = txt || ''; ind.title = txt || ''; };
  const clampPh = p => Math.max(0.08, Math.min(Math.PI - 0.08, p));
  const K = 4.2;
  let eng = createGestures(), asp = 4 / 3, lastLm = [], spin = null, z0 = 0, fx = [], toast = null, hintUntil = 0, active = 0, zAnim = null;
  const camBox = document.getElementById('j4gestCam');
  const touch = () => { if (typeof NV.touch === 'function') NV.touch(); else if (typeof NV.kick === 'function') NV.kick(); };
  const G = () => window.__nv && window.__nv.G;
  const formsBtns = () => [...document.querySelectorAll('#j4forms [data-f]')];

  const stage = document.getElementById('j4stage') || document.body;
  const cv = document.createElement('canvas'); cv.id = 'j4gestfx'; cv.setAttribute('aria-hidden', 'true'); stage.appendChild(cv);
  const cx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, acc = '#e8915a', accT = 0;
  const disp = new Map();
  let lastHover = false;
  const mapX = x => Math.max(0, Math.min(1, (x - 0.12) / 0.76)) * W, mapY = y => Math.max(0, Math.min(1, (y - 0.1) / 0.75)) * H;
  function size() {
    const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    if (r.width !== W || r.height !== H || d !== DPR) { W = r.width; H = r.height; DPR = d; cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
  }
  const fmt = k => (k >= 1 ? '×' + k.toFixed(k < 10 ? 2 : 1) : '×' + k.toFixed(2)).replace('.', en() ? '.' : ',');
  function pill(text, x, y, a) {
    cx.font = '500 12px Inter, system-ui, sans-serif'; const w = cx.measureText(text).width + 22, h = 26;
    cx.globalAlpha = a; cx.fillStyle = 'rgba(12,11,10,.72)'; cx.strokeStyle = 'rgba(255,255,255,.14)'; cx.lineWidth = 1;
    cx.beginPath(); cx.roundRect(x - w / 2, y - h / 2, w, h, 13); cx.fill(); cx.stroke();
    cx.fillStyle = '#f2ede8'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(text, x, y + 0.5); cx.globalAlpha = 1;
  }
  const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
  function preview(v) {
    const now = performance.now(), A = camBox && camBox.checked ? 1 : Math.max(0, Math.min(1, (hintUntil + 1000 - now) / 800));
    if (A <= 0) return;
    const pw = 168, ph = Math.round(pw / asp), x0 = 12, y0 = 12;
    cx.save(); cx.globalAlpha = A; cx.beginPath(); cx.roundRect(x0, y0, pw, ph, 10); cx.clip();
    cx.fillStyle = '#000'; cx.fillRect(x0, y0, pw, ph);
    if (v && v.readyState >= 2) { cx.globalAlpha = 0.5 * A; cx.translate(x0 + pw, y0); cx.scale(-1, 1); cx.drawImage(v, 0, 0, pw, ph); cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.globalAlpha = A; }
    const curs = eng.view(asp).cursors;
    lastLm.forEach((L, i) => {
      const pin = curs.some(c => c.pinch && Math.hypot(c.x - (L[4].x + L[8].x) / 2, c.y - (L[4].y + L[8].y) / 2) < 0.12);
      cx.strokeStyle = pin ? acc : 'rgba(255,255,255,.85)'; cx.lineWidth = 1.2; cx.beginPath();
      for (const [a, b] of BONES) { cx.moveTo(x0 + L[a].x * pw, y0 + L[a].y * ph); cx.lineTo(x0 + L[b].x * pw, y0 + L[b].y * ph); }
      cx.stroke(); cx.fillStyle = pin ? acc : '#fff';
      for (const k of [4, 8]) { cx.beginPath(); cx.arc(x0 + L[k].x * pw, y0 + L[k].y * ph, 2, 0, 7); cx.fill(); }
    });
    cx.restore();
    cx.globalAlpha = A; cx.strokeStyle = 'rgba(255,255,255,.16)'; cx.lineWidth = 1; cx.beginPath(); cx.roundRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1, 10); cx.stroke(); cx.globalAlpha = 1;
    if (performance.now() < hintUntil) {
      const a = Math.min(1, (hintUntil - performance.now()) / 600);
      cx.globalAlpha = a; cx.font = '11px Inter, system-ui, sans-serif'; cx.fillStyle = 'rgba(242,237,232,.78)'; cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
      const L = en() ? ['Pinch — grab & rotate', 'Two-hand pinch — zoom', 'Fingertips together → open — closer', 'Open hand → fingertips together — farther', 'Fist 1 s — reset view', '✌ 1 s — next form'] : ['Pinch — grab and rotate', 'Two hands pinching — zoom', 'Pinch → open — closer', 'Palm → pinch — farther', 'Fist 1 s — reset the view', '✌ 1 s — next form'];
      cx.shadowColor = 'rgba(0,0,0,.9)'; cx.shadowBlur = 6; L.forEach((s, i) => cx.fillText(s, x0 + pw + 12, y0 + 16 + i * 17)); cx.shadowBlur = 0; cx.globalAlpha = 1;
    }
  }
  function draw(now, dt) {
    size(); cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
    if (now - accT > 1000) { accT = now; acc = getComputedStyle(document.documentElement).getPropertyValue('--l-acc').trim() || '#e8915a'; }
    preview(video);
    const v = eng.view(asp), k = 1 - Math.exp(-dt * 22), live = new Set(); let hovPt = null;
    for (const c of v.cursors) {
      live.add(c.id);
      const tx = mapX(c.x), ty = mapY(c.y); let d = disp.get(c.id);
      if (!d) { d = { x: tx, y: ty, r: 14, a: 0, trail: [] }; disp.set(c.id, d); }
      d.x += (tx - d.x) * k; d.y += (ty - d.y) * k; d.a += ((c.stale ? 0.4 : 1) - d.a) * k;
      d.r += ((c.pinch ? 7 : c.prog > 0 ? 11 : c.point ? 10 : 14) - d.r) * (1 - Math.exp(-dt * 16));
      if (c.point && !c.pinch) hovPt = [d.x, d.y];
      if (v.grabId === c.id) { d.trail.push([d.x, d.y, now]); } while (d.trail.length && now - d.trail[0][2] > 320) d.trail.shift();
      if (!d.pinch && c.pinch && !RM.matches) fx.push({ kind: 'ripple', x: d.x, y: d.y, t0: now });
      d.pinch = c.pinch; d.c = c;
    }
    for (const id of [...disp.keys()]) if (!live.has(id)) disp.delete(id);
    if (typeof NV.hoverAt === 'function') {
      if (hovPt) { const r = cv.getBoundingClientRect(); NV.hoverAt(r.left + hovPt[0], r.top + hovPt[1]); lastHover = true; if (typeof NV.touch === 'function') NV.touch(); }
      else if (lastHover) { NV.hoverAt(-1, -1); lastHover = false; }
    }
    if (v.zoomIds) {
      const a = disp.get(v.zoomIds[0]), b = disp.get(v.zoomIds[1]);
      if (a && b) {
        const g = cx.createLinearGradient(a.x, a.y, b.x, b.y); g.addColorStop(0, acc); g.addColorStop(0.5, '#fff'); g.addColorStop(1, acc);
        cx.save(); cx.shadowColor = acc; cx.shadowBlur = 10; cx.strokeStyle = g; cx.lineWidth = 1.6; cx.globalAlpha = 0.9;
        cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke(); cx.restore();
        pill(fmt(1 / v.zoomK), (a.x + b.x) / 2, (a.y + b.y) / 2 - 22, 0.95);
      }
    }
    for (const d of disp.values()) {
      const c = d.c;
      if (d.trail.length > 1) {
        cx.lineCap = 'round';
        for (let i = 1; i < d.trail.length; i++) { const p = d.trail[i - 1], q = d.trail[i]; cx.globalAlpha = (i / d.trail.length) * 0.5 * d.a; cx.strokeStyle = acc; cx.lineWidth = 1 + 2.5 * i / d.trail.length; cx.beginPath(); cx.moveTo(p[0], p[1]); cx.lineTo(q[0], q[1]); cx.stroke(); }
        cx.globalAlpha = 1;
      }
      cx.save(); cx.globalAlpha = d.a;
      if (c.pinch) { cx.shadowColor = acc; cx.shadowBlur = 16; cx.fillStyle = acc; cx.beginPath(); cx.arc(d.x, d.y, d.r, 0, 7); cx.fill(); cx.shadowBlur = 0; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(d.x, d.y, 2.2, 0, 7); cx.fill(); }
      else if (c.point) {
        cx.strokeStyle = c.pinch ? acc : 'rgba(255,255,255,.85)'; cx.lineWidth = c.pinch ? 2 : 1.3;
        cx.beginPath(); cx.arc(d.x, d.y, d.r, 0, 7); cx.stroke();
        cx.fillStyle = c.pinch ? acc : 'rgba(255,255,255,.95)'; cx.beginPath(); cx.arc(d.x, d.y, c.pinch ? 3.2 : 2, 0, 7); cx.fill();
        if (c.pinch) { cx.globalAlpha = 0.35 * d.a; cx.beginPath(); cx.arc(d.x, d.y, 17, 0, 7); cx.stroke(); cx.globalAlpha = d.a; }
      }
      else {
        cx.strokeStyle = 'rgba(255,255,255,.78)'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(d.x, d.y, d.r, 0, 7); cx.stroke();
        cx.fillStyle = 'rgba(255,255,255,.9)'; cx.beginPath(); cx.arc(d.x, d.y, 2, 0, 7); cx.fill();
        if (c.prog > 0) { cx.strokeStyle = 'rgba(255,255,255,.14)'; cx.lineWidth = 3; cx.beginPath(); cx.arc(d.x, d.y, 20, 0, 7); cx.stroke(); cx.strokeStyle = c.kind === 'vee' ? '#fff' : acc; cx.shadowColor = acc; cx.shadowBlur = 8; cx.beginPath(); cx.arc(d.x, d.y, 20, -Math.PI / 2, -Math.PI / 2 + c.prog * Math.PI * 2); cx.stroke(); }
      }
      cx.restore();
    }
    fx = fx.filter(e => now - e.t0 < (e.kind === 'swipe' ? 520 : 600));
    for (const e of fx) {
      const p = (now - e.t0) / (e.kind === 'swipe' ? 520 : 600), q = 1 - Math.pow(1 - p, 3);
      if (e.kind === 'swipe') {
        const x = e.dir > 0 ? q * W : W - q * W, g = cx.createLinearGradient(x - e.dir * 220, 0, x, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, acc);
        cx.globalAlpha = 0.55 * (1 - p); cx.fillStyle = g; cx.fillRect(Math.min(x, x - e.dir * 220), e.y - 1, 220, 2); cx.globalAlpha = 1;
      } else {
        cx.globalAlpha = (1 - p) * (e.kind === 'reset' ? 0.9 : 0.7); cx.strokeStyle = acc; cx.lineWidth = e.kind === 'reset' ? 2 : 1.5;
        const r = e.kind === 'out' ? 90 - q * 76 : (e.kind === 'reset' || e.kind === 'in' ? 20 : 8) + q * (e.kind === 'reset' || e.kind === 'in' ? 70 : 28);
        cx.beginPath(); cx.arc(e.x, e.y, Math.max(1, r), 0, 7); cx.stroke(); cx.globalAlpha = 1;
      }
    }
    if (toast) { const p = (now - toast.t0) / 1300; if (p >= 1) toast = null; else pill(toast.text, W / 2, 34, p < 0.12 ? p / 0.12 : p > 0.75 ? (1 - p) / 0.25 : 1); }
  }

  function apply(acts, now) {
    const g = G(); if (!g) return;
    for (const a of acts) {
      if (a.type === 'grab') { spin = null; zAnim = null; }
      else if (a.type === 'rotate') { const gn = a.gain || 1; g.th -= a.dx * K * gn; g.ph = clampPh(g.ph - a.dy * K * gn); }
      else if (a.type === 'release') {
        const gn = a.gain || 1, vth = -a.vx * K * gn, vph = -a.vy * K * 0.6 * gn, s = Math.hypot(vth, vph);
        let f = Math.max(0, Math.min(1, (s - 2.5) / 2.5)); f = f * f * (3 - 2 * f) * Math.min(1, 7 / Math.max(s, 1e-6));
        spin = f > 0 && !RM.matches ? { vth: vth * f, vph: vph * f } : null;
      }
      else if (a.type === 'zoomStart') { z0 = g.r; spin = null; zAnim = null; }
      else if (a.type === 'bloom') {
        const from = g.r, to = Math.max(0.6, Math.min(60, (zAnim ? zAnim.to : g.r) * a.k)); zAnim = { from, to, t0: now }; spin = null; if (!raf) requestAnimationFrame(zLoop);
        const d = disp.get(a.id); if (d && !RM.matches) fx.push({ kind: a.k < 1 ? 'in' : 'out', x: d.x, y: d.y, t0: now });
        toast = { text: a.k < 1 ? (en() ? 'Closer' : 'Closer') : (en() ? 'Farther' : 'Farther'), t0: now };
      }
      else if (a.type === 'zoom') g.r = Math.max(0.6, Math.min(60, z0 * a.k));
      else if (a.type === 'reset') {
        const chat = window.__nerveChat;
        if (chat && chat.running && chat.running()) chat.stop && chat.stop();
        else {
          const map = (NV.S && NV.S.map) || (() => { try { return localStorage.getItem('map'); } catch (e) { return null; } })() || 'galaxy';
          spin = null; if (typeof NV.view === 'function') NV.view(map === 'galaxy' ? 'body' : 'upper');
          const d = disp.get(a.id); if (d) fx.push({ kind: 'reset', x: d.x, y: d.y, t0: now });
          toast = { text: en() ? 'View reset' : 'View reset', t0: now };
        }
      } else if (a.type === 'pointClick') {
        const r = cv.getBoundingClientRect(), x = r.left + mapX(a.x / asp), y = r.top + mapY(a.y);
        let i = typeof NV.pickAt === 'function' ? NV.pickAt(x, y) : -1;
        for (const q of [12, 24]) {
          if (i >= 0) break;
          for (const [ox, oy] of [[q, 0], [-q, 0], [0, q], [0, -q], [q, q], [-q, q], [q, -q], [-q, -q]]) { i = NV.pickAt(x + ox, y + oy); if (i >= 0) break; }
        }
        const d = disp.get(a.id); if (d) fx.push({ kind: 'reset', x: d.x, y: d.y, t0: now });
        if (i >= 0) { try { NV.select(i, true); } catch (e) {} }
      } else if (a.type === 'dictate') {
        const C = window.__nerveChatUi;
        if (C) { if (/Electron/i.test(navigator.userAgent) && C.dictate) C.dictate(); else if (C.openForDictate) C.openForDictate(); }
      } else if (a.type === 'surprise') {
        if (typeof NV.surprise === 'function') { try { NV.surprise(); } catch (e) {} }
      } else if (a.type === 'swipe' || a.type === 'form') {
        const bs = formsBtns(); if (!bs.length) continue;
        const i = bs.findIndex(b => b.classList.contains('on')), nb = bs[((i < 0 ? 0 : i) + a.dir + bs.length) % bs.length];
        nb.click(); spin = null;
        const d = disp.get(a.id); fx.push(a.type === 'form' && d ? { kind: 'reset', x: d.x, y: d.y, t0: now } : { kind: 'swipe', dir: a.dir, y: d ? d.y : H / 2, t0: now });
        const nm = (nb.querySelector('span') || nb).textContent.trim();
        toast = { text: a.type === 'form' ? nm : a.dir > 0 ? nm + '  →' : '←  ' + nm, t0: now };
      }
    }
    if (acts.length) touch();
  }
  function tickZ(now) { if (!zAnim) return; const g = G(), p = Math.min(1, (now - zAnim.t0) / 420), q = 1 - Math.pow(1 - p, 3); if (g) g.r = zAnim.from + (zAnim.to - zAnim.from) * q; if (p >= 1) zAnim = null; touch(); }
  let blurred = false;
  const isPaused = () => document.hidden || blurred;
  const zLoop = now => { tickZ(now); if (zAnim && !raf && !isPaused()) requestAnimationFrame(zLoop); };
  let raf = 0, tPrev = 0;
  function frame(now) {
    raf = 0;
    if (!stream) { cx.clearRect(0, 0, cv.width, cv.height); return; }
    if (isPaused()) return;
    const dt = Math.min(0.05, tPrev ? (now - tPrev) / 1000 : 0.016); tPrev = now;
    grabFrame(now);
    tickZ(now);
    if (spin) {
      const g = G(); if (g) { g.th += spin.vth * dt; g.ph = clampPh(g.ph + spin.vph * dt); }
      const f = Math.exp(-dt / 0.55); spin.vth *= f; spin.vph *= f; if (Math.hypot(spin.vth, spin.vph) < 0.05) spin = null;
      touch();
    } else if (eng.view(asp).cursors.length && now - active > 400) { active = now; touch(); }
    draw(now, dt);
    if (!isPaused()) raf = requestAnimationFrame(frame);
  }
  const loopUI = () => { if (!raf && stream && !isPaused()) { tPrev = 0; raf = requestAnimationFrame(frame); } };
  function syncGestPause() {
    if (isPaused()) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    else { if (stream) loopUI(); else if (zAnim) requestAnimationFrame(zLoop); }
  }
  document.addEventListener('visibilitychange', syncGestPause);
  addEventListener('blur', () => { blurred = true; syncGestPause(); });
  addEventListener('focus', () => { blurred = false; syncGestPause(); });

  const WSRC = `let lm=null,IMG=false;
self.import=async u=>{const r=await fetch(u);(0,eval)(await r.text());}; // the wasm loader is a plain script and cannot run in a module worker import
self.onmessage=async e=>{const m=e.data;
 if(m.init){try{const {FilesetResolver,HandLandmarker}=await import(m.base+'/vision_bundle.mjs');const fs=await FilesetResolver.forVisionTasks(m.base);
  const mk=d=>HandLandmarker.createFromOptions(fs,{baseOptions:{modelAssetPath:m.base+'/hand_landmarker.task',delegate:d},runningMode:m.mode||'VIDEO',numHands:2,minHandDetectionConfidence:m.c[0],minHandPresenceConfidence:m.c[1],minTrackingConfidence:m.c[2]});
  let d='GPU';try{lm=await mk('GPU');}catch(er){d='CPU';lm=await mk('CPU');}
  IMG=m.mode==='IMAGE';const oc=new OffscreenCanvas(256,192);oc.getContext('2d').fillRect(0,0,256,192);const bm=oc.transferToImageBitmap();try{IMG?lm.detect(bm):lm.detectForVideo(bm,1);}catch(er){}bm.close(); // warm-up: the first GPU frame is slow
  postMessage({ready:d});}catch(er){postMessage({error:String(er&&er.message||er)});}return;}
 if(m.frame){let r=null;const t0=performance.now();try{r=IMG?lm.detect(m.frame):lm.detectForVideo(m.frame,m.ts);}catch(er){}m.frame.close();
  postMessage({ts:m.ts,ms:performance.now()-t0,lm:r?r.landmarks.map(l=>l.map(p=>[p.x,p.y,p.z])):[]});}};`;
  let stream = null, video = null, worker = null, ready = false, inflight = 0, lastVT = -1, gen = 0, perf = { n: 0, ms: 0, delegate: '', h: [0, 0, 0] };
  function onResult(L, ts) {
    lastLm = L.map(l => l.map(p => ({ x: 1 - p[0], y: p[1], z: p[2] })));
    apply(eng.step(lastLm.map(l => ({ lm: l })), ts, asp), performance.now());
  }
  let covered = false, covT = 0;
  function grabFrame(now) {
    if (now - covT > 500) { covT = now; covered = !!document.querySelector('#goal.show,.uxm.show'); }
    if (covered || !ready || !video || video.readyState < 2 || (inflight && now - inflight < 5000) || video.currentTime === lastVT) return;
    lastVT = video.currentTime; inflight = now; const my = gen;
    createImageBitmap(video).then(bm => { if (my !== gen || !worker) { bm.close(); inflight = 0; return; } worker.postMessage({ frame: bm, ts: now }, [bm]); }, () => { inflight = 0; });
  }
  function initWorker(my) {
    return new Promise((ok, bad) => {
      const url = URL.createObjectURL(new Blob([WSRC], { type: 'text/javascript' }));
      worker = new Worker(url, { type: 'module' }); URL.revokeObjectURL(url);
      worker.onmessage = e => {
        const m = e.data; if (my !== gen) return;
        if (m.ready) { ready = true; perf.delegate = m.ready; ok(); }
        else if (m.error) bad(new Error(m.error));
        else if (m.lm) { inflight = 0; perf.n++; perf.ms += m.ms; perf.h[Math.min(2, m.lm.length)]++; onResult(m.lm, m.ts); }
      };
      worker.onerror = e => bad(new Error(e.message || 'worker'));
      worker.postMessage({ init: 1, base: location.origin + '/vendor/mp', c: (store('j4gestConf') || '0.4,0.4,0.4').split(',').map(Number), mode: store('j4gestMode') || 'VIDEO' });
    });
  }
  async function start() {
    const my = ++gen; say(en() ? 'Camera…' : 'Camera…');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false });
      if (my !== gen) return stopTracks();
      video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream; await video.play();
      asp = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 4 / 3;
      say(en() ? 'Loading hand model…' : 'Loading hand tracking…');
      await initWorker(my);
      if (my !== gen) return;
      eng = createGestures(); say(en() ? 'Camera on' : 'Camera is on'); hintUntil = performance.now() + 9000;
      loopUI();
    } catch (e) {
      if (my !== gen) return;
      stopTracks(); box.checked = false; store('j4gest', '0');
      say((en() ? 'No camera: ' : 'No camera: ') + (e && (e.name !== 'Error' ? e.name : e.message) || e), true); setTimeout(() => { if (!box.checked) say(''); }, 6000);
    }
  }
  function stopTracks() {
    if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; if (video) { video.srcObject = null; video = null; }
    if (worker) { worker.terminate(); worker = null; } ready = false; inflight = 0; lastVT = -1; lastLm = [];
  }
  if (camBox) { camBox.checked = store('j4gestCam') === '1'; camBox.onchange = () => store('j4gestCam', camBox.checked ? '1' : '0'); }
  function stop() { gen++; stopTracks(); spin = null; zAnim = null; disp.clear(); fx = []; toast = null; say(''); }
  box.checked = store('j4gest') === '1';
  box.onchange = () => { store('j4gest', box.checked ? '1' : '0'); if (box.checked) start(); else stop(); };
  if (box.checked) start();
  window.__nerveGest = {
    feed: (hands, t, a) => { if (a) asp = a; lastLm = (hands || []).map(h => h.lm); const acts = eng.step(hands, t, asp); apply(acts, performance.now()); if (!stream) { draw(performance.now(), 0.033); } return acts; },
    view: () => eng.view(asp), state: () => eng.state(), on: () => !!stream, perf: () => ({ fps: perf.n, ms: perf.n ? perf.ms / perf.n : 0, delegate: perf.delegate, h: perf.h, raf: !!raf, ready, inflight: !!inflight, vt: video ? video.currentTime : -1, rs: video ? video.readyState : -1 }), spin: () => spin, zAnim: () => zAnim, reset: () => { eng = createGestures(); spin = null; zAnim = null; disp.clear(); fx = []; toast = null; },
    draw: dt => draw(performance.now(), dt || 0.016),
  };
}
if (window.__nerveUI) boot(); else addEventListener('nerve-ui', boot);
})();
