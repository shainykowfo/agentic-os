'use strict';
const fs = require('fs'), path = require('path');
const ROOT = __dirname;
const DEFAULTS = {
  name: 'Agentic OS', short: 'agentic os', brand: 'Agentic OS', appId: 'io.github.shainykowfo.agenticos',
  personal: false,
  vault: path.join(process.env.NERVE_RUNTIME || path.join(ROOT, '.runtime'), 'demo-vault'),
  protect: [],
  skip: [],
  inbox: 'Inbox.md',
  answers: 'Answers',
  hot: [],
  rules: [],
  zones: null,
  organs: null,
  sources: null,
  presets: null,
  gardenSkip: /^(Templates|Attachments|Archive)\//i,
  hotPaths: /^$/, logPaths: /(^|\/)(Daily|Journal|Logs?)\//i,
  now: null, threads: null, conflicts: null, journal: null,
};
let local = {};
try { local = require('./local/config.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
const RUNTIME = process.env.NERVE_RUNTIME || path.join(ROOT, '.runtime');
const SETTINGS = path.join(process.env.NERVE_DATA || path.join(RUNTIME, 'data'), 'settings.json');
function settings() { try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch (e) { return {}; } }
function saveSettings(patch) {
  const next = { ...settings(), ...patch };
  fs.mkdirSync(path.dirname(SETTINGS), { recursive: true });
  fs.writeFileSync(SETTINGS, JSON.stringify(next, null, 1));
  return next;
}
const cfg = { ...DEFAULTS, ...local };
const isDir = p => { try { return fs.statSync(p).isDirectory(); } catch (e) { return false; } };
const chosen = settings().vault;
cfg.vault = path.resolve(process.env.NERVE_VAULT || (chosen && isDir(chosen) ? chosen : cfg.vault));
cfg.demo = cfg.vault === path.resolve(DEFAULTS.vault);
if (cfg.demo && !isDir(cfg.vault)) { try {
  require('./demo.js').create(cfg.vault); } catch (e) { fs.mkdirSync(cfg.vault, { recursive: true }); } }
cfg.settings = settings; cfg.saveSettings = saveSettings;
cfg.folders = () => {
  const count = (d, n = 0) => { let k = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.') || e.name === 'node_modules') continue; if (e.isDirectory()) { if (n < 6) k += count(path.join(d, e.name), n + 1); } else if (/\.md$/i.test(e.name)) k++; } } catch (e) {} return k; };
  let list = []; try { list = fs.readdirSync(cfg.vault, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules'); } catch (e) { return []; }
  return list.map(e => ({ name: e.name, n: count(path.join(cfg.vault, e.name)) })).filter(x => x.n).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
};
module.exports = cfg;
