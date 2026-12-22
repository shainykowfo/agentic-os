'use strict';
// Updates from GitHub Releases, without extra packages.
// The release carries update.json: version, file names and SHA-512, signed with an Ed25519 key.
// The app checks the signature and the hash, then installs on quit or at the next start.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { app, net } = require('electron');

const EVERY = 4 * 60 * 60 * 1000;
let options = null;
let status = { state: 'off', current: app.getVersion(), version: null, error: null };
let ready = null;
let installed = false;

const dir = () => path.join(options.dir, 'updates');
const stateFile = () => path.join(dir(), 'ready.json');
const target = () => `${process.platform}-${process.arch}`;
const bundle = () => path.resolve(process.execPath, '..', '..', '..');

function set(patch) {
  status = { ...status, error: null, ...patch };
  if (options && options.onStatus) options.onStatus(status);
}

function newer(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i += 1) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

function openManifest(text, publicKey) {
  const { data, sig } = JSON.parse(text);
  const key = crypto.createPublicKey({ key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' });
  if (!crypto.verify(null, Buffer.from(data), key, Buffer.from(sig, 'base64'))) throw new Error('the update is not signed by this project');
  return JSON.parse(data);
}

function hashFile(file) {
  const hash = crypto.createHash('sha512');
  const fd = fs.openSync(file, 'r');
  const chunk = Buffer.alloc(1 << 20);
  try { for (let n = fs.readSync(fd, chunk); n > 0; n = fs.readSync(fd, chunk)) hash.update(chunk.subarray(0, n)); } finally { fs.closeSync(fd); }
  return hash.digest('hex');
}

async function download(url, file) {
  const response = await net.fetch(url);
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const out = fs.openSync(file, 'w');
  try { for await (const chunk of response.body) fs.writeSync(out, chunk); } finally { fs.closeSync(out); }
}

// GitHub names can change: when the saved address stops working, the repository id gives the current one.
async function releases() {
  const read = async (repo) => {
    const base = `https://github.com/${repo}/releases`;
    const response = await net.fetch(`${base}/latest/download/update.json`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return { base, manifest: openManifest(await response.text(), options.publicKey) };
  };
  try { return await read(options.repo); } catch (error) {
    if (!options.repoId) throw error;
    const response = await net.fetch(`https://api.github.com/repositories/${options.repoId}`, { cache: 'no-store' }).catch(() => null);
    const repo = response && response.ok ? (await response.json()).full_name : null;
    if (!repo || repo === options.repo) throw error;
    return read(repo);
  }
}

async function check() {
  if (!options || ['checking', 'downloading', 'ready'].includes(status.state)) return status;
  set({ state: 'checking' });
  try {
    const { base, manifest } = await releases();
    const file = manifest.files[target()];
    if (!file || !newer(manifest.version, app.getVersion())) { set({ state: 'latest', version: null }); return status; }
    set({ state: 'downloading', version: manifest.version });
    fs.rmSync(dir(), { recursive: true, force: true });
    fs.mkdirSync(dir(), { recursive: true });
    const to = path.join(dir(), path.basename(file.name));
    await download(`${base}/download/v${manifest.version}/${file.name}`, to);
    if (hashFile(to) !== file.sha512) throw new Error('the download is damaged');
    ready = { version: manifest.version, file: to, sha512: file.sha512, tried: false };
    fs.writeFileSync(stateFile(), JSON.stringify(ready));
    set({ state: 'ready', version: manifest.version });
  } catch (error) {
    set({ state: 'error', error: error.message });
  }
  return status;
}

// Windows: the installer runs silently and replaces the files after this process ends.
// macOS: the app bundle is swapped in place, which works while it is running.
function install(restart) {
  if (!ready || installed) return false;
  if (hashFile(ready.file) !== ready.sha512) throw new Error('the download is damaged');
  installed = true;
  fs.writeFileSync(stateFile(), JSON.stringify({ ...ready, tried: true }));
  if (process.platform === 'win32') {
    spawn(ready.file, ['--updated', '/S', ...(restart ? ['--force-run'] : [])], { detached: true, stdio: 'ignore' }).unref();
    return true;
  }
  const current = bundle();
  const temp = path.join(path.dirname(current), `.${path.basename(current)}.update`);
  const old = `${temp}.old`;
  fs.rmSync(temp, { recursive: true, force: true });
  fs.rmSync(old, { recursive: true, force: true });
  execFileSync('/usr/bin/ditto', ['-x', '-k', ready.file, temp]);
  const fresh = path.join(temp, fs.readdirSync(temp).find((name) => name.endsWith('.app')));
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', fresh]);
  fs.renameSync(current, old);
  try { fs.renameSync(fresh, current); } catch (error) { fs.renameSync(old, current); throw error; }
  fs.rmSync(temp, { recursive: true, force: true });
  fs.rmSync(old, { recursive: true, force: true });
  if (restart) app.relaunch();
  return true;
}

function quitAndInstall() {
  try {
    if (!install(true)) return;
    if (options.beforeQuit) options.beforeQuit();
    app.quit();
  } catch (error) {
    installed = false;
    set({ state: 'error', error: error.message });
  }
}

// Returns true if a version downloaded earlier is being installed now and the app is closing.
function start(opts) {
  if (!app.isPackaged || process.env.NO_UPDATES) return false;
  if (process.platform === 'darwin') {
    // Opened from the disk image or from Downloads: macOS runs a read-only copy that cannot be replaced.
    try { fs.accessSync(path.dirname(bundle()), fs.constants.W_OK); } catch { return false; }
    if (bundle().includes('/AppTranslocation/')) return false;
  }
  options = opts;
  set({ state: 'idle' });
  try {
    const saved = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    if (newer(saved.version, app.getVersion()) && !saved.tried) {
      ready = saved;
      quitAndInstall();
      if (installed) return true;
    }
    fs.rmSync(dir(), { recursive: true, force: true });
    ready = null;
  } catch { /* nothing downloaded */ }
  app.on('will-quit', () => { try { install(false); } catch { /* the current version stays */ } });
  setTimeout(check, 5000);
  setInterval(check, EVERY);
  return false;
}

module.exports = { start, check, quitAndInstall, getStatus: () => status, newer, openManifest };
