'use strict';
const { app, BrowserWindow, shell, Tray, Menu, Notification, nativeImage, globalShortcut, screen, ipcMain, dialog, safeStorage } = require('electron');
const T = s => s;
const path = require('path'), fs = require('fs'), http = require('http'), { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const RT = app.isPackaged ? path.join(app.getPath('appData'), 'Agentic OS') : path.join(ROOT, '.runtime');
process.env.NERVE_RUNTIME = process.env.NERVE_RUNTIME || RT;
if (app.isPackaged && !process.env.NERVE_HTML) process.env.NERVE_HTML = path.join(RT, 'nerve.html');
if (process.platform === 'darwin') process.env.PATH = [...new Set([...(process.env.PATH || '').split(':'), '/opt/homebrew/bin', '/usr/local/bin', path.join(require('os').homedir(), '.local/bin')])].filter(Boolean).join(':');
const FROM_CMD = !!process.env.NERVE_FROM_CMD;
const RO = '0'; // restore, saved answers and accepted links write to the notes, each on a click
for (const [k, v] of Object.entries({ PORT: '8797', NERVE_READONLY: RO, NERVE_AGENTS: '1', NERVE_AGENT: path.join(RT, 'agent'),
  NERVE_CACHE: path.join(RT, 'cache'), NERVE_DATA: path.join(RT, 'data'), NERVE_TODOIST_MODE: 'read' })) if (!process.env[k]) process.env[k] = v;
app.setPath('userData', path.join(RT, 'userdata'));
if (process.env.NERVE_GPU === 'high') app.commandLine.appendSwitch('force_high_performance_gpu');
if (process.env.NERVE_FPS) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
const CFG = require('../config.js');
app.setAppUserModelId(CFG.appId);
if (!app.requestSingleInstanceLock()) { app.exit(0); return; }
const NERVE = fs.realpathSync.native(ROOT), PORT = String(+(process.env.PORT || 8797) || 8797);
const ORIGIN = `http://localhost:${PORT}`, LOG = path.join(RT, 'agent', 'server.log');
const N = require('../notify.js'), zlib = require('zlib'), winvoice = require('../winvoice.js');
const nodeEnv = { ...process.env, ELECTRON_RUN_AS_NODE: '1', PORT };

let srv = null, quitting = false, crashes = [];
function startServer() {
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  const out = fs.openSync(LOG, 'a');
  srv = spawn(process.execPath, [path.join(NERVE, 'serve.js')], { cwd: NERVE, env: nodeEnv, windowsHide: true, stdio: ['ignore', out, out] });
  srv.on('exit', code => {
    fs.closeSync(out); if (quitting) return;
    const now = Date.now(); crashes = crashes.filter(t => now - t < 60000).concat(now);
    fs.appendFileSync(LOG, `${new Date().toISOString()} server exited with code ${code}${crashes.length <= 5 ? ' — restarting' : ' — too often, retrying in 15 s'}\n`);
    setTimeout(startServer, crashes.length <= 5 ? 800 : 15000);
  });
}
const TDF = path.join(process.env.NERVE_DATA, 'todoist.key');
const todoistKey = () => { if (!nodeEnv.TODOIST_TOKEN) try { nodeEnv.TODOIST_TOKEN = safeStorage.decryptString(fs.readFileSync(TDF)); } catch (e) {} };
app.whenReady().then(() => { todoistKey(); startServer(); });
ipcMain.handle('nerve:todoist', async (e, token) => {
  token = String(token || '').trim(); if (!/^[\w-]{20,200}$/.test(token)) return { error: T('This does not look like a token for Todoist') };
  if (!safeStorage.isEncryptionAvailable()) return { error: T('The system cannot encrypt the token, so it was not saved') };
  try {
    const r = await fetch('https://api.todoist.com/api/v1/tasks?limit=1', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { error: r.status === 401 || r.status === 403 ? 'Todoist did not accept this token' : 'Todoist answered ' + r.status };
  } catch (x) { return { error: T('No connection to Todoist') }; }
  fs.mkdirSync(path.dirname(TDF), { recursive: true }); fs.writeFileSync(TDF, safeStorage.encryptString(token));
  nodeEnv.TODOIST_TOKEN = token; crashes = []; srv.kill();
  return { ok: true };
});
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => {
  quitting = true;
  try { globalShortcut.unregisterAll(); } catch (e) {}
  try { if (process.platform === 'win32' && srv && srv.exitCode == null) require('child_process').spawnSync('taskkill', ['/PID', String(srv.pid), '/T', '/F'], { windowsHide: true, timeout: 5000 }); else srv.kill(); } catch (e) {}
  try { const c = require('../lib.js').CACHE; fs.unlinkSync(path.join(c, `token-${PORT}`)); } catch (e) {}
});
const ping = () => new Promise(ok => http.get(`http://127.0.0.1:${PORT}/api/ping`, { headers: { host: `localhost:${PORT}` } }, r => { r.resume(); ok(r.statusCode === 200); }).on('error', () => ok(false)));
async function waitServer() { for (let k = 0; k < 80; k++) { if (await ping()) return true; await new Promise(r => setTimeout(r, 150)); } return false; }
const tail = () => { try { return fs.readFileSync(LOG, 'utf8').split('\n').slice(-25).join('\n'); } catch (e) { return '(no log)'; } };
const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function failPage() {
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><meta charset="utf-8"><title>The server did not start</title>
<body style="background:#050607;color:#d4d4d4;font:14px Segoe UI,system-ui,sans-serif;padding:80px 48px;margin:0">
<h2 style="font-weight:600;margin:0 0 8px">The server did not start</h2><p style="color:#949494;margin:0 0 20px">The window waited for 12 seconds. Last lines of the log (${escH(LOG)}):</p>
<pre style="background:#111214;padding:14px;border-radius:8px;white-space:pre-wrap;max-height:50vh;overflow:auto;user-select:text">${escH(tail())}</pre>
<button onclick="location.href='nerve-retry://'" style="margin-top:16px;background:#ececec;color:#050607;border:0;border-radius:8px;padding:9px 16px;font:inherit;cursor:pointer">Try again</button></body>`);
}

let win = null;
app.on('second-instance', () => {
  if (N.codeSig() !== sig0) { quitting = true; app.relaunch({ args: process.argv.slice(1).filter(a => a !== '--hidden') }); app.quit(); return; }
  showWin();
});
const SPLASH = 'data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;background:#000;display:grid;place-items:center;-webkit-app-region:drag"><div style="width:10px;height:10px;border-radius:50%;background:#d8d8dc;box-shadow:0 0 24px 6px rgba(160,190,255,.35);animation:p 1.2s ease-in-out infinite"></div><style>@keyframes p{50%{opacity:.35;transform:scale(.8)}}</style></body>');
async function load() {
  if (!FROM_CMD && !process.env.NERVE_NOBUILD) {
    const mark = path.join(RT, 'page-version'), made = () => { try { return fs.readFileSync(mark, 'utf8'); } catch (e) { return ''; } };
    const first = made() !== app.getVersion() || !fs.existsSync(process.env.NERVE_HTML || path.join(ROOT, 'nerve.html'));
    const built = new Promise(ok => { try { const bp = spawn(process.execPath, [path.join(ROOT, 'build.js')], { cwd: ROOT, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true, stdio: 'ignore' }); bp.on('error', ok); bp.on('close', ok); bp.unref(); } catch (e) { ok(); } });
    if (first) { await built; try { fs.writeFileSync(mark, app.getVersion()); } catch (e) {} }
  }
  if (await waitServer()) return win.loadURL(`${ORIGIN}/?app=${process.platform === 'darwin' ? 'mac' : 'win'}`);
  return win.loadURL(failPage());
}
ipcMain.handle('nerve:pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { title: T('Project folder for agents'), properties: ['openDirectory', 'createDirectory'] });
  return r && !r.canceled && r.filePaths && r.filePaths[0] ? r.filePaths[0] : null;
});
ipcMain.handle('nerve:open-note', async (e, p) => {
  try { const L = require('../lib.js'), f = path.join(L.VAULT, L.safeRel(p)); if (!/\.md$/i.test(f) || !fs.statSync(f).isFile()) return { error: T('The file does not exist') };
    const r = await shell.openPath(f); return r ? { error: r } : { ok: true }; } catch (x) { return { error: x.message }; }
});
ipcMain.handle('nerve:pick-vault', async () => {
  const r = await dialog.showOpenDialog(win, { title: T('Folder with notes (.md)'), properties: ['openDirectory'] });
  const dir = r && !r.canceled && r.filePaths && r.filePaths[0]; if (!dir) return null;
  CFG.saveSettings({ vault: dir });
  delete process.env.NERVE_VAULT;
  for (const f of fs.readdirSync(process.env.NERVE_CACHE)) if (/^(index\.bin|garden\.json)$/.test(f)) try { fs.unlinkSync(path.join(process.env.NERVE_CACHE, f)); } catch (e) {}
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
  await new Promise(ok => { const p = spawn(process.execPath, [path.join(ROOT, 'build.js')], { cwd: ROOT, env, windowsHide: true, stdio: 'ignore' }); p.on('close', ok); p.on('error', ok); });
  quitting = true; app.relaunch(); app.quit();
  return dir;
});
app.whenReady().then(async () => {
  const mac = process.platform === 'darwin';
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600, backgroundColor: '#000000', title: CFG.name, icon: require('path').join(__dirname, 'icon-orbit.ico'),
    autoHideMenuBar: true, show: false,
    titleBarStyle: 'hidden', titleBarOverlay: mac ? undefined : { color: '#00000000', symbolColor: '#c9c7d4', height: 56 },
    trafficLightPosition: { x: 20, y: 22 },
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  if (process.platform === 'win32') win.setAppDetails({ appId: CFG.appId, appIconPath: path.join(__dirname, 'icon-orbit.ico'), appIconIndex: 0, relaunchCommand: `"${process.execPath}" "${__dirname}"`, relaunchDisplayName: CFG.name });
  win.once('ready-to-show', () => { if (!HIDDEN || process.env.NERVE_FPS) win.show(); });
  if (!HIDDEN) win.loadURL(SPLASH);
  win.on('close', e => { if (!quitting && tray) { e.preventDefault(); win.hide(); } });
  const ours = u => { try { return new URL(u).origin === ORIGIN; } catch (e) { return false; } };
  const ext = u => { let x; try { x = new URL(u); } catch (e) { return; } if (['http:', 'https:', 'obsidian:'].includes(x.protocol)) shell.openExternal(x.href); };
  win.webContents.setWindowOpenHandler(({ url: u }) => { if (!ours(u)) ext(u); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, u) => {
    if (u.startsWith('nerve-retry:')) { e.preventDefault(); if (srv.exitCode != null) { crashes = []; startServer(); } load(); return; }
    if (!ours(u)) { e.preventDefault(); ext(u); }
  });
  win.webContents.on('render-process-gone', () => setTimeout(load, 500));
  await load();
  if (process.env.NERVE_FPS) {
    await new Promise((r) => setTimeout(r, 6000));
    const f = await win.webContents.executeJavaScript(`new Promise(r=>{let n=0,t0=performance.now();(function k(){n++;performance.now()-t0<3000?requestAnimationFrame(k):r(Math.round(n/3)+' fps dpr='+devicePixelRatio)})()})`);
    fs.writeFileSync(process.env.NERVE_FPS, f); app.exit(0);
  }
});
const CAP_HTML = 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><meta charset="utf-8"><title>Thought</title>
<style>
html,body{margin:0;height:100%;background:#08080d;color:#f2f0f8;font:13px/18px "Segoe UI",system-ui,sans-serif;overflow:hidden}
.wrap{height:100%;box-sizing:border-box;padding:13px 15px;border:1px solid rgba(232,231,255,.16);border-radius:14px;
  background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.012) 42%,rgba(255,255,255,.004))}
input{width:100%;box-sizing:border-box;height:38px;padding:0 12px;border-radius:9px;border:1px solid rgba(232,231,255,.14);background:rgba(255,255,255,.04);
  color:#f2f0f8;font:14px/36px "Segoe UI",system-ui,sans-serif;outline:none}
input:focus{border-color:rgba(232,231,255,.34);box-shadow:0 0 0 3px rgba(232,231,255,.05)}
input::placeholder{color:#7d7b8b}
.hint{margin-top:7px;font:10.5px/14px "Cascadia Mono",Consolas,monospace;letter-spacing:.02em;color:#7d7b8b}
.err{margin-top:5px;font:11px/14px "Segoe UI",system-ui,sans-serif;color:#ff7474;min-height:14px}
</style><div class="wrap"><input id="t" placeholder="Thought → Inbox" autocomplete="off" spellcheck="false">
<div class="hint">Enter — save · Esc — close</div><div class="err" id="e"></div></div>
<script>document.getElementById('t').focus()</script>`);
let cap = null, capBusy = false;
function capToken() { try { return fs.readFileSync(path.join(require('../lib.js').CACHE, `token-${PORT}`), 'utf8').trim(); } catch (e) { return ''; } }
function capPost(body) {
  return new Promise((ok, bad) => {
    const q = http.request({ host: '127.0.0.1', port: PORT, path: '/api/capture', method: 'POST', headers: {
      host: `localhost:${PORT}`, 'content-type': 'application/json', 'x-nerve-token': capToken(), 'content-length': Buffer.byteLength(body) } }, r => {
      let b = ''; r.setEncoding('utf8'); r.on('data', d => b += d);
      r.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} ok({ status: r.statusCode, error: j && j.error, data: j }); });
    });
    q.on('error', bad); q.setTimeout(8000, () => q.destroy(new Error('the server did not answer'))); q.end(body);
  });
}
const capErr = m => { try { cap && !cap.isDestroyed() && cap.webContents.executeJavaScript(`document.getElementById('e').textContent=${JSON.stringify(String(m).slice(0, 160))}`); } catch (e) {} };
const closeCap = () => { if (cap && !cap.isDestroyed()) cap.close(); cap = null; };
async function saveCap() {
  if (!cap || cap.isDestroyed() || capBusy) return;
  let text = ''; try { text = await cap.webContents.executeJavaScript('document.getElementById("t").value'); } catch (e) { return; }
  if (!String(text).trim()) return;
  capBusy = true;
  try {
    const r = await capPost(JSON.stringify({ text: String(text) }));
    if (r.status === 200) {
      closeCap();
      if (win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()) {
        try { win.webContents.executeJavaScript('window.__nervePalette && window.__nervePalette.saved(' + JSON.stringify(r.data || {}) + ')'); } catch (e) {}
      }
    } else capErr(r.error || ('HTTP ' + r.status));
  } catch (e) { capErr(e.message || T('not saved')); }
  capBusy = false;
}
function openCap() {
  if (cap && !cap.isDestroyed()) {
    cap.show(); cap.focus();
    try { cap.webContents.executeJavaScript('const i=document.getElementById("t");i.focus();i.select();document.getElementById("e").textContent=""'); } catch (e) {}
    return;
  }
  const wa = (screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) || screen.getPrimaryDisplay()).workArea;
  const W = 520, H = 120;
  cap = new BrowserWindow({
    width: W, height: H, x: Math.round(wa.x + (wa.width - W) / 2), y: Math.round(wa.y + wa.height * 0.18),
    frame: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true,
    alwaysOnTop: true, show: false, backgroundColor: '#08080d', title: T('Thought'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  cap.setAlwaysOnTop(true, 'floating');
  cap.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'Escape') { e.preventDefault(); closeCap(); }
    else if (input.key === 'Enter') { e.preventDefault(); saveCap(); }
  });
  cap.on('closed', () => { cap = null; });
  cap.once('ready-to-show', () => { if (cap) { cap.show(); cap.focus(); } });
  cap.loadURL(CAP_HTML);
}

const HIDDEN = process.argv.includes('--hidden');
const nowMs = () => process.env.NERVE_NOW ? Date.parse(process.env.NERVE_NOW) + (Date.now() - T0) : Date.now();
const T0 = Date.now();
function icon() {
  const S = 32, raw = Buffer.alloc((S * 4 + 1) * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const d = Math.hypot(x - 15.5, y - 15.5), a = Math.max(0, Math.min(1, 12 - d)), o = y * (S * 4 + 1) + 1 + x * 4; raw[o] = raw[o + 1] = raw[o + 2] = 236; raw[o + 3] = Math.round(a * 255); }
  const crc = b => { let c, r = ~0; for (const v of b) { c = (r ^ v) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; r = (r >>> 8) ^ c; } return ~r >>> 0; };
  const chunk = (n, d) => { const b = Buffer.concat([Buffer.from(n), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(S, 0); ih.writeUInt32BE(S, 4); ih[8] = 8; ih[9] = 6;
  return nativeImage.createFromBuffer(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
let tray = null, nstate = N.loadState(), sig0 = N.codeSig(), updateShown = false;
const showWin = () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); };
const uiToast = msg => { try { if (win && !win.isDestroyed()) win.webContents.executeJavaScript('window.__nerveUI && window.__nerveUI.toast(' + JSON.stringify(String(msg)) + ')'); } catch (e) {} };
async function dictate() {
  showWin();
  await new Promise(r => setTimeout(r, 320));
  try { if (win && !win.isDestroyed()) await win.webContents.executeJavaScript('window.__nerveChatUi && window.__nerveChatUi.openForDictate()'); } catch (e) {}
  await new Promise(r => setTimeout(r, 160));
  await systemDictation();
}
async function systemDictation() {
  if (process.platform === 'darwin') { Menu.sendActionToFirstResponder('startDictation:'); return; }
  try { await winvoice.winh(); } catch (e) { uiToast(T('Windows voice typing is unavailable: Win+H')); }
}
ipcMain.handle('nerve:dictate', systemDictation);
const updater = require('./updater.js');
let upd = { state: 'off' };
function onUpdate(s) {
  upd = s; buildMenu();
  try { if (win && !win.isDestroyed()) win.webContents.send('nerve:update', s); } catch (e) {}
  if (s.state !== 'ready') return;
  try { if (win && !win.isDestroyed()) win.webContents.executeJavaScript(`window.__nerveUI && window.__nerveUI.toast(${JSON.stringify(`Version ${s.version} is ready and installs when you quit`)}, 'Restart', () => window.nerve.installUpdate(), 60000)`); } catch (e) {}
}
ipcMain.handle('nerve:update-install', () => updater.quitAndInstall());
ipcMain.handle('nerve:update-status', () => updater.getStatus());
ipcMain.handle('nerve:update-check', () => updater.check());
function buildMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: T('Open'), click: showWin },
    ...(upd.state === 'ready' ? [{ label: upd.version ? `${T('Update to')} ${upd.version}` : T('Update'), click: () => updater.quitAndInstall() }] : [{ label: T('Check for updates'), enabled: !['checking', 'downloading'].includes(upd.state), click: () => updater.check() }]),
    { type: 'separator' },
    { label: T('Quit'), click: () => { quitting = true; app.quit(); } },
  ]));
}
function notify(n) {
  if (process.env.NERVE_NOTIFY_TEST) { fs.appendFileSync(process.env.NERVE_NOTIFY_TEST, JSON.stringify(n) + '\n'); return; }
  if (!Notification.isSupported()) return;
  const x = new Notification({ title: n.title, body: n.body || '', silent: !!n.quiet, icon: icon() }); x.on('click', n.onClick || showWin); x.show();
}
function tick() {
  try {
    const ms = nowMs(), td = N.berlin(ms).date;
    const threads = require('../today.js').threads(td);
    for (const n of N.due(ms, nstate, { threads })) notify(n);
    N.saveState(nstate); N.backup(ms);
  } catch (e) { try { fs.appendFileSync(LOG, new Date().toISOString() + ' tick: ' + e.message + '\n'); } catch (_) {} }
}
app.whenReady().then(() => {
  if (!process.env.NERVE_FPS) {
if (updater.start({ repo: 'shainykowfo/agentic-os', repoId: 1506901891, publicKey: 'MCowBQYDK2VwAyEAEwQ9KwxzwVwMTHts0aHH0Uj6EG4roOhaC/UOPm9G7Es=', dir: RT, onStatus: onUpdate })) return;
    const glyph = process.platform === 'darwin' ? icon().resize({ width: 16, height: 16 }) : icon();
    if (process.platform === 'darwin') glyph.setTemplateImage(true);
    try { tray = new Tray(glyph); tray.setToolTip(CFG.name); tray.on('click', showWin); buildMenu(); } catch (e) {}
    try {
      if (!globalShortcut.register('Control+Alt+N', openCap)) fs.appendFileSync(LOG, `${new Date().toISOString()} Ctrl+Alt+N is taken by another app — quick capture is off\n`);
      if (!globalShortcut.register('Control+Alt+J', dictate)) fs.appendFileSync(LOG, `${new Date().toISOString()} Ctrl+Alt+J is taken by another app — dictation is off\n`);
    } catch (e) { try { fs.appendFileSync(LOG, `${new Date().toISOString()} Ctrl+Alt+N/J not registered: ${e.message}\n`); } catch (_) {} }
    setTimeout(tick, 4000); setInterval(tick, 30000);
  }
});
app.on('activate', showWin);
app.on('window-all-closed', () => { if (!tray) app.quit(); });
