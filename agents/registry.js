'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOME = os.homedir();
const APPDATA = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming');
const LOCALAPPDATA = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');

const isFile = p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
const firstFile = list => list.find(isFile) || null;

function readSyncedJson(file, maxBytes = 1024 * 1024) {
  try {
    if (!isFile(file) || fs.statSync(file).size > maxBytes) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch (e) {
    return null;
  }
}

function readSyncedText(file, maxBytes = 16384) {
  try {
    if (!isFile(file)) return null;
    const text = fs.readFileSync(file, 'utf8').slice(0, maxBytes).trim();
    return text || null;
  } catch (e) {
    return null;
  }
}

// 2.1.332.0 -> 2.1.332, 0.1.0-rc.1944 -> 0.1.0-rc.1944
function cleanVersion(value) {
  if (typeof value !== 'string') return null;
  const m = value.match(/\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?/);
  return m ? m[0] : null;
}

function versionCmp(a, b) {
  const pa = String(a).split(/[.\-+]/).map(x => parseInt(x, 10) || 0);
  const pb = String(b).split(/[.\-+]/).map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

function versionedDirs(parent) {
  try {
    return fs.readdirSync(parent, { withFileTypes: true })
      .filter(e => e.isDirectory() && /^\d+\.\d+\.\d+/.test(e.name))
      .map(e => e.name)
      .sort((a, b) => versionCmp(b, a));
  } catch (e) {
    return [];
  }
}

function asarPackageVersion(asar) {
  if (!isFile(asar)) return null;
  let fd;
  try {
    fd = fs.openSync(asar, 'r');
    const head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    const total = head.readUInt32LE(4);
    const headerLength = head.readUInt32LE(12);
    if (!total || total > 64 * 1024 * 1024 || !headerLength || headerLength > 64 * 1024 * 1024) return null;
    const raw = Buffer.alloc(headerLength);
    fs.readSync(fd, raw, 0, headerLength, 16);
    const header = JSON.parse(raw.toString('utf8'));
    const entry = header.files && header.files['package.json'];
    if (!entry || typeof entry.size !== 'number' || entry.offset == null) return null;
    const buf = Buffer.alloc(entry.size);
    fs.readSync(fd, buf, 0, entry.size, 8 + total + Number(entry.offset));
    const pkg = JSON.parse(buf.toString('utf8'));
    return cleanVersion(pkg && pkg.version);
  } catch (e) {
    return null;
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch (e) {} }
  }
}

const iface = (type, file, version, versionSource) => ({
  type,
  path: file || null,
  present: !!file && isFile(file),
  version: version || null,
  versionSource: versionSource || null,
});

function makeAgent(id, name, interfaces, configPath) {
  const declared = interfaces.filter(Boolean);
  const present = declared.filter(i => i.present);
  const primary = present[0] || declared[0] || null;
  const types = [...new Set(declared.map(i => i.type))];
  const kind = types.length > 1 ? 'GUI+CLI' : (types[0] || 'none');
  return {
    id,
    name,
    status: present.length ? 'ready' : 'missing',
    kind,
    path: primary ? primary.path : null,
    version: primary ? primary.version : null,
    versionSource: primary ? primary.versionSource : null,
    config: { path: configPath, present: isDir(configPath) },
    interfaces: declared,
  };
}

// ---------- Claude Code: CLI
const claudeExe = firstFile([
  path.join(HOME, '.local', 'bin', 'claude.exe'),
  path.join(HOME, '.local', 'bin', 'claude.cmd'),
  path.join(APPDATA, 'npm', 'claude.cmd'),
]);
const claudeUpdate = readSyncedJson(path.join(CLAUDE_DIR, '.last-update-result.json'), 64 * 1024);
const claudeVersion = cleanVersion(claudeUpdate && claudeUpdate.version_to);
const claudeVersionSource = claudeVersion ? '.last-update-result.json#version_to' : null;

// ---------- OpenCode: GUI + CLI
const ocInstall = path.join(LOCALAPPDATA, 'Programs', 'ai.opencode.desktop');
const ocGuiExe = path.join(ocInstall, 'OpenCode.exe');
const ocResources = path.join(ocInstall, 'resources');
const ocFileVersion = cleanVersion(readSyncedText(path.join(ocResources, 'opencode-cli.version'), 256));
const ocGuiVersion = ocFileVersion || asarPackageVersion(path.join(ocResources, 'app.asar'));
const ocGuiVersionSource = ocFileVersion
  ? 'resources/opencode-cli.version'
  : (ocGuiVersion ? 'app.asar#package.json' : null);

let ocCli = null;
const ocCliRoot = path.join(APPDATA, 'ai.opencode.desktop', 'cli');
for (const dir of versionedDirs(ocCliRoot)) {
  const exe = path.join(ocCliRoot, dir, 'opencode-cli.exe');
  if (isFile(exe)) {
    const folderVersion = cleanVersion(dir.replace(/-(?:x64|arm64|ia32|universal)$/i, ''));
    ocCli = { path: exe, version: folderVersion || ocFileVersion, source: 'versioned CLI dir' };
    break;
  }
}
if (!ocCli) {
  const exe = path.join(ocResources, 'opencode-cli.exe');
  if (isFile(exe)) ocCli = { path: exe, version: ocFileVersion, source: 'resources/opencode-cli.version' };
}

// ---------- FreeCode: GUI + CLI
const fcInstall = path.join(LOCALAPPDATA, 'Programs', 'freecode');
const fcGuiExe = path.join(fcInstall, 'freecode.exe');
const fcGuiVersion = cleanVersion(readSyncedText(path.join(fcInstall, 'version'), 256));
const fcGuiVersionSource = fcGuiVersion ? 'version' : null;

let fcCli = null;
const fcCliRoot = path.join(HOME, '.freecode', 'terminal-npm');
for (const dir of versionedDirs(fcCliRoot)) {
  const base = path.join(fcCliRoot, dir, 'windows-x64');
  let hashes = [];
  try {
    hashes = fs.readdirSync(base, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);
  } catch (e) {
    hashes = [];
  }
  for (const hash of hashes) {
    const terminal = path.join(base, hash, 'terminal');
    const exe = path.join(terminal, 'bin', 'freecode.exe');
    if (!isFile(exe)) continue;
    const meta = readSyncedJson(path.join(terminal, 'terminal.json'), 256 * 1024);
    const version = cleanVersion(meta && meta.version) || cleanVersion(dir);
    fcCli = {
      path: exe,
      version,
      source: meta && cleanVersion(meta.version) ? 'terminal.json#version' : 'versioned CLI dir',
    };
    break;
  }
  if (fcCli) break;
}

const agInstall = path.join(LOCALAPPDATA, 'Programs', 'antigravity');
const agGuiExe = path.join(agInstall, 'Antigravity.exe');
const agGuiVersion = cleanVersion(readSyncedText(path.join(agInstall, 'version'), 256));
const agGuiVersionSource = agGuiVersion ? 'version' : null;
const agCliExe = firstFile([
  path.join(APPDATA, 'Antigravity', 'bin', 'agentapi.bat'),
  path.join(HOME, '.gemini', 'antigravity', 'bin', 'agentapi.bat'),
]);

// ---------- FreeBuff: CLI + GUI
const fbConfig = path.join(HOME, '.config', 'manicode');
const fbCliExe = path.join(fbConfig, 'freebuff.exe');
const fbMeta = readSyncedJson(path.join(fbConfig, 'freebuff-metadata.json'), 64 * 1024);
const fbCliVersion = cleanVersion(fbMeta && fbMeta.version);
const fbGuiExe = path.join(LOCALAPPDATA, 'Programs', '@codebufffreebuff-desktop', 'Freebuff.exe');
const fbGuiVersion = asarPackageVersion(path.join(LOCALAPPDATA, 'Programs', '@codebufffreebuff-desktop', 'resources', 'app.asar'));

const daInstall = path.join(LOCALAPPDATA, 'Programs', 'deepai-code-desktop');
const daGuiExe = path.join(daInstall, 'DeepAI Code.exe');
const daGuiVersion = asarPackageVersion(path.join(daInstall, 'resources', 'app.asar'));
const daHome = path.join(HOME, '.deepai-code');
const daCliExe = firstFile([path.join(daHome, 'bin', 'deepai.cmd')]);

const npmRoots = [path.join(APPDATA, 'npm')];
try {
  for (const e of fs.readdirSync(path.join(LOCALAPPDATA, 'Packages'), { withFileTypes: true })) {
    if (e.isDirectory() && /claude/i.test(e.name)) npmRoots.push(path.join(LOCALAPPDATA, 'Packages', e.name, 'LocalCache', 'Roaming', 'npm'));
  }
} catch (e) {}
const cxCands = [];
for (const root of npmRoots) {
  const base = path.join(root, 'node_modules', '@openai', 'codex');
  cxCands.push({ base, exe: path.join(base, 'node_modules', '@openai', 'codex-win32-x64', 'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe') });
  cxCands.push({ base, exe: path.join(base, 'node_modules', '@openai', 'codex-win32-arm64', 'vendor', 'aarch64-pc-windows-msvc', 'bin', 'codex.exe') });
}
const cxHit = cxCands.find(c => isFile(c.exe)) || null;
const cxNpm = cxHit ? cxHit.base : path.join(APPDATA, 'npm', 'node_modules', '@openai', 'codex');
const cxExe = cxHit ? cxHit.exe : null;
const cxVersion = cleanVersion((readSyncedJson(path.join(cxNpm, 'package.json'), 64 * 1024) || {}).version);

function macAgents() {
  const bins = ['/opt/homebrew/bin', '/usr/local/bin', path.join(HOME, '.local', 'bin'), path.join(HOME, '.npm-global', 'bin'), path.join(HOME, '.bun', 'bin')];
  const cli = (name, ...extra) => { const f = firstFile([...extra, ...bins.map(d => path.join(d, name))]); return iface('CLI', f, null, null); };
  const gui = (...names) => {
    for (const name of names) for (const root of ['/Applications', path.join(HOME, 'Applications')]) {
      const dir = path.join(root, name + '.app', 'Contents'), plist = readSyncedText(path.join(dir, 'Info.plist'), 65536);
      if (!plist) continue;
      const get = k => (plist.match(new RegExp('<key>' + k + '</key>\\s*<string>([^<]+)')) || [])[1];
      const exe = get('CFBundleExecutable'), version = cleanVersion(get('CFBundleShortVersionString'));
      if (exe) return iface('GUI', path.join(dir, 'MacOS', exe), version, version ? 'Info.plist' : null);
    }
    return iface('GUI', null, null, null);
  };
  const support = path.join(HOME, 'Library', 'Application Support');
  return [
    makeAgent('claude', 'Claude Code', [cli('claude', path.join(HOME, '.claude', 'local', 'claude'))], CLAUDE_DIR),
    makeAgent('codex', 'Codex (ChatGPT)', [cli('codex')], path.join(HOME, '.codex')),
    makeAgent('opencode', 'OpenCode', [gui('OpenCode'), cli('opencode', path.join(HOME, '.opencode', 'bin', 'opencode'))], path.join(HOME, '.config', 'opencode')),
    makeAgent('freecode', 'FreeCode', [gui('freecode', 'FreeCode'), cli('freecode')], path.join(HOME, '.freecode')),
    makeAgent('antigravity', 'Antigravity', [gui('Antigravity'), cli('agentapi', path.join(HOME, '.gemini', 'antigravity', 'bin', 'agentapi'))], path.join(support, 'Antigravity')),
    makeAgent('freebuff', 'FreeBuff', [cli('freebuff', path.join(HOME, '.config', 'manicode', 'freebuff')), gui('Freebuff')], path.join(HOME, '.config', 'manicode')),
    makeAgent('deepai', 'DeepAI Code', [gui('DeepAI Code'), cli('deepai', path.join(HOME, '.deepai-code', 'bin', 'deepai'))], path.join(HOME, '.deepai-code')),
  ];
}

const AGENTS = process.platform === 'darwin' ? macAgents() : [
  makeAgent('claude', 'Claude Code', [
    iface('CLI', claudeExe, claudeVersion, claudeVersionSource),
  ], CLAUDE_DIR),
  makeAgent('codex', 'Codex (ChatGPT)', [
    iface('CLI', cxExe, cxVersion, cxVersion ? 'npm package.json#version' : null),
  ], path.join(HOME, '.codex')),
  makeAgent('opencode', 'OpenCode', [
    iface('GUI', ocGuiExe, ocGuiVersion, ocGuiVersionSource),
    iface('CLI', ocCli && ocCli.path, ocCli && ocCli.version, ocCli && ocCli.source),
  ], path.join(HOME, '.config', 'opencode')),
  makeAgent('freecode', 'FreeCode', [
    iface('GUI', fcGuiExe, fcGuiVersion, fcGuiVersionSource),
    iface('CLI', fcCli && fcCli.path, fcCli && fcCli.version, fcCli && fcCli.source),
  ], path.join(HOME, '.freecode')),
  makeAgent('antigravity', 'Antigravity', [
    iface('GUI', agGuiExe, agGuiVersion, agGuiVersionSource),
    iface('CLI', agCliExe, null, null),
  ], path.join(APPDATA, 'Antigravity')),
  makeAgent('freebuff', 'FreeBuff', [
    iface('CLI', fbCliExe, fbCliVersion, fbCliVersion ? 'freebuff-metadata.json#version' : null),
    iface('GUI', fbGuiExe, fbGuiVersion, fbGuiVersion ? 'app.asar#package.json' : null),
  ], fbConfig),
  makeAgent('deepai', 'DeepAI Code', [
    iface('GUI', daGuiExe, daGuiVersion, daGuiVersion ? 'app.asar#package.json' : null),
    iface('CLI', daCliExe, null, null),
  ], daHome),
];

function registry() {
  return AGENTS.map(agent => ({
    ...agent,
    config: { ...agent.config },
    interfaces: agent.interfaces.map(i => ({ ...i })),
  }));
}

module.exports = { registry };
