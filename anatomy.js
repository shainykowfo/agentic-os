(function (root) {
  'use strict';

  const hash = s => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const gauss = r => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const onSphere = r => { const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
  const inBall = r => { for (;;) { const p = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]; if (p[0] * p[0] + p[1] * p[1] + p[2] * p[2] <= 1) return p; } };

  function path(points, per = 14) {
    const n = points.length, P = i => points[Math.max(0, Math.min(n - 1, i))], pts = [];
    for (let i = 0; i < n - 1; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (let s = 0; s < per; s++) {
        const t = s / per, t2 = t * t, t3 = t2 * t;
        pts.push([0, 1, 2].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)));
      }
    }
    pts.push(points[n - 1].slice());
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
    const L = cum[cum.length - 1] || 1e-6;
    function at(t) {
      const d = Math.max(0, Math.min(1, t)) * L; let lo = 0, hi = cum.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m; else hi = m; }
      const f = (d - cum[lo]) / ((cum[hi] - cum[lo]) || 1), a = pts[lo], b = pts[hi];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
    const tangent = t => norm(sub(at(Math.min(1, t + 0.004)), at(Math.max(0, t - 0.004))));
    function around(t, radius, angle) {
      const c = at(t), T = tangent(t), up = Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const N = norm(cross(T, up)), B = cross(T, N), ca = Math.cos(angle) * radius, sa = Math.sin(angle) * radius;
      return [c[0] + N[0] * ca + B[0] * sa, c[1] + N[1] * ca + B[1] * sa, c[2] + N[2] * ca + B[2] * sa];
    }
    return { pts, L, at, tangent, around };
  }

  const LOBES = {
    frontal:    { parts: [[0.62, 0.35, 1.0, 0.6, 0.7, 0.72]], mirror: true },
    parietal:   { parts: [[0.62, 0.72, -0.15, 0.6, 0.5, 0.72]], mirror: true },
    temporal:   { parts: [[1.0, -0.38, 0.3, 0.4, 0.34, 0.85]], mirror: true },
    occipital:  { parts: [[0.58, 0.2, -1.2, 0.56, 0.66, 0.52]], mirror: true },
    cerebellum: { parts: [[0.42, -0.82, -1.15, 0.45, 0.36, 0.5]], mirror: true },
    stem:       { parts: [[0, -1.1, -0.5, 0.2, 0.6, 0.2]], mirror: false },
  };
  const CORE = [0.62, 0.12, -0.05, 0.62, 0.72, 1.0];

  const NERVES = {};
  NERVES.cord = { p: [[0, -1.55, -0.5], [0, -2.6, -0.62], [0, -3.6, -0.55], [0, -5.0, -0.8], [0, -6.6, -1.0], [0, -8.2, -0.95], [0, -9.6, -0.75], [0, -11.0, -0.8]], w: 0.16, kind: 'cord' };
  const cordPath = path(NERVES.cord.p, 24);
  const cordAtY = y => { let lo = 0, hi = 1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (cordPath.at(m)[1] > y) lo = m; else hi = m; } return cordPath.at((lo + hi) / 2); };

  [-1, 1].forEach(s => {
    const k = s < 0 ? 'R' : 'L';
    NERVES['arm' + k] = { p: [[0, -3.9, -0.6], [s * 1.3, -4.3, -0.4], [s * 2.9, -4.7, -0.25], [s * 3.4, -7.0, -0.25], [s * 3.75, -9.3, 0.0], [s * 4.05, -11.4, 0.25], [s * 4.25, -13.0, 0.35], [s * 4.35, -14.1, 0.42]], w: 0.085, kind: 'limb' };
    NERVES['leg' + k] = { p: [[0, -11.0, -0.8], [s * 0.8, -12.4, -0.7], [s * 1.55, -13.5, -0.45], [s * 1.7, -16.5, -0.2], [s * 1.6, -19.5, 0.0], [s * 1.55, -22.5, -0.1], [s * 1.5, -24.9, -0.15], [s * 1.5, -25.5, 0.5], [s * 1.5, -25.7, 1.5]], w: 0.1, kind: 'limb' };
    NERVES['optic' + k] = { p: [[s * 0.3, -0.42, 0.75], [s * 0.55, -0.45, 1.4], [s * 0.75, -0.36, 2.05]], w: 0.05, kind: 'cranial' };
    NERVES['face' + k] = { p: [[s * 0.25, -1.0, -0.2], [s * 0.85, -0.98, 0.55], [s * 1.0, -0.8, 1.35], [s * 0.7, -1.3, 1.8]], w: 0.04, kind: 'cranial' };
    NERVES['vagus' + k] = { p: [[s * 0.18, -1.3, -0.4], [s * 0.45, -2.6, 0.1], [s * 0.6, -4.2, 0.45], [s * 0.75, -6.5, 0.7], [s * 0.6, -8.6, 0.9], [s * 0.35, -10.0, 0.85]], w: 0.035, kind: 'cranial' };
    [-0.24, -0.08, 0.08, 0.24].forEach((dz, i) => {
      NERVES['finger' + k + i] = { p: [[s * 4.35, -14.1, 0.42], [s * 4.4, -14.6, 0.42 + dz * 0.7], [s * 4.42, -15.3 + Math.abs(dz) * 0.8, 0.42 + dz]], w: 0.03, kind: 'twig' };
    });
    NERVES['thumb' + k] = { p: [[s * 4.3, -13.8, 0.45], [s * 4.2, -14.2, 0.75], [s * 4.15, -14.6, 0.95]], w: 0.03, kind: 'twig' };
    for (let i = 0; i < 5; i++) NERVES['toe' + k + i] = { p: [[s * 1.5, -25.7, 1.5], [s * 1.5 + (i - 2) * 0.1, -25.8, 1.9], [s * 1.5 + (i - 2) * 0.15, -25.85, 2.25]], w: 0.025, kind: 'twig' };
    for (let i = 0; i < 9; i++) {
      const y = -5.0 - i * 0.55, c = cordAtY(y);
      NERVES['rib' + k + i] = { p: [[c[0], y, c[2]], [s * 0.6, y - 0.1, c[2] - 0.05], [s * 1.9, y - 0.35, c[2] + 0.4], [s * 2.3, y - 0.75, 0.5], [s * 1.35, y - 1.05, 1.4], [s * 0.35, y - 1.15, 1.65]], w: 0.035, kind: 'rib' };
    }
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, r = 0.12 + 0.18 * (i % 3) / 2;
    NERVES['cauda' + i] = { p: [[0, -10.6, -0.8], [Math.cos(a) * r * 0.6, -11.9, -0.85 + Math.sin(a) * r * 0.4], [Math.cos(a) * r, -13.3, -0.95 + Math.sin(a) * r * 0.5]], w: 0.025, kind: 'twig' };
  }
  const PATHS = {};
  for (const k in NERVES) PATHS[k] = k === 'cord' ? cordPath : path(NERVES[k].p);

  const ZONES = [
    { id: 'frontal', kind: 'lobe', name: 'Frontal lobe', role: 'Folder', color: '#ffb547' },
    { id: 'parietal', kind: 'lobe', name: 'Parietal lobe', role: 'Folder', color: '#ff5d73' },
    { id: 'temporal', kind: 'lobe', name: 'Temporal lobe', role: 'Folder', color: '#4fc3ff' },
    { id: 'occipital', kind: 'lobe', name: 'Occipital lobe', role: 'Folder', color: '#a98bff' },
    { id: 'cerebellum', kind: 'lobe', name: 'Cerebellum', role: 'Folder', color: '#3ee6a0' },
    { id: 'stem', kind: 'lobe', name: 'Brain stem', role: 'Pinned', color: '#f4fbff' },
    { id: 'spine', kind: 'spine', name: 'Spinal cord', role: 'Journal by month', color: '#7fe7ff', paths: ['cord'] },
    { id: 'armR', kind: 'nerve', name: 'Right arm', role: 'Folder', color: '#ff8fd0', paths: ['armR'] },
    { id: 'armL', kind: 'nerve', name: 'Left arm', role: 'Folder', color: '#ffe08a', paths: ['armL'] },
    { id: 'legs', kind: 'nerve', name: 'Legs', role: 'Other folders', color: '#9ab8d6', paths: ['legR', 'legL'] },
  ];
  const PALETTES = {
    aurora: null,
    lava: ['#ffc861', '#ff4f3a', '#ff8a3d', '#ff2e63', '#ffd9a0', '#fff4e6', '#ff9f68', '#ff5e8a', '#ffb03a', '#c94b2b'],
    ocean: ['#8fe3ff', '#3d8bff', '#45d6c6', '#6a7bff', '#2ef2d0', '#e8fbff', '#7fe7ff', '#5aa9ff', '#a0f0ff', '#4a6fa5'],
    mono: ['#ffffff', '#d9e2e6', '#b8c4c9', '#9aa7ad', '#e9eef0', '#ffffff', '#cfd8dc', '#aab7bd', '#c4ced2', '#8a979c'],
  };
  const NEUTRAL = '#6f9fd8';

  const ORGANS = [
    { id: 'mind', name: '', sub: '', pos: [0.0, -2.25, 0.62], color: '#c3a6ff' },
    { id: 'heart', name: '', sub: '', pos: [0.55, -6.4, 0.78], color: '#ff4d6d' },
    { id: 'lungs', name: '', sub: '', pos: [-1.0, -5.9, 0.5], color: '#7fdcff' },
    { id: 'liver', name: '', sub: '', pos: [-0.95, -8.4, 0.62], color: '#ffc861' },
    { id: 'kidneys', name: '', sub: '', pos: [0.9, -9.2, -0.55], color: '#5be3b0' },
    { id: 'muscle', name: '', sub: '', pos: [2.95, -6.6, -0.05], color: '#ff9a62' },
  ];

  const BODY = {
    head: { c: [0, -0.15, 0.22], r: [1.6, 1.98, 2.2] },
    neck: { y0: -2.0, y1: -4.3, r: 0.62, z: -0.15 },
    torso: [ // [y, rx, rz, cz]
      [-4.4, 1.2, 0.8, -0.1], [-4.75, 2.65, 1.05, 0.0], [-6.0, 2.45, 1.35, 0.15], [-8.0, 2.15, 1.3, 0.2],
      [-10.0, 1.8, 1.15, 0.15], [-12.0, 2.05, 1.2, 0.05], [-13.4, 2.15, 1.2, 0.0], [-14.0, 1.7, 1.0, 0.0]],
    limbs: { armR: [0.62, 0.36], armL: [0.62, 0.36], legR: [0.95, 0.42], legL: [0.95, 0.42] },
  };

  const API = { hash, rng, gauss, sub, add, mul, len, norm, cross, onSphere, inBall, path, LOBES, CORE, NERVES, PATHS, cordAtY, ZONES, PALETTES, NEUTRAL, ORGANS, BODY };
  if (typeof module === 'object' && module.exports) module.exports = API; else root.NERVE_ANATOMY = API;
})(typeof self !== 'undefined' ? self : this);
