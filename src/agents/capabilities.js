'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const { registry } = require('./registry.js');

const HOME = os.homedir();
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
const CLAUDE_MODELS = [
  { id: 'sonnet', name: 'Sonnet' },
  { id: 'opus', name: 'Opus' },
  { id: 'haiku', name: 'Haiku' },
];
const CLAUDE_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const CLAUDE_BUILTIN_STYLES = ['default', 'Explanatory', 'Learning'];
const MODEL_OC = /^[\w.@~-]+\/[\w.@~:/-]{1,140}(?:#[A-Za-z0-9._-]{1,40})?$/;
const EFFORT = new Set(CLAUDE_EFFORTS);
const BAD_TEXT = /sk-ant|Bearer\s|token\s*[:=]/i;

const isFile = p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } };
const agentOf = id => registry().find(a => a.id === id) || null;
const cliOf = a => a && (a.interfaces || []).find(i => i.type === 'CLI' && i.present) || null;

let _styles = null;
function styles() {
  if (_styles) return _styles;
  const out = CLAUDE_BUILTIN_STYLES.map(id => ({ id, name: id === 'default' ? 'Normal' : id, builtin: true }));
  try {
    const dir = path.join(CLAUDE_DIR, 'output-styles');
    for (const f of fs.readdirSync(dir)) {
      if (!/\.md$/i.test(f)) continue;
      let name = f.replace(/\.md$/i, '');
      try {
        const head = fs.readFileSync(path.join(dir, f), 'utf8').slice(0, 2000);
        const m = head.match(/^---\r?\n([\s\S]*?)\r?\n---/);
        const n = m && m[1].match(/^name:\s*(.+)$/m);
        if (n) name = n[1].trim().replace(/^["']|["']$/g, '');
      } catch (e) {}
      if (!out.some(s => s.id === name)) out.push({ id: name, name, builtin: false });
    }
  } catch (e) {}
  return (_styles = out);
}
const styleIds = () => styles().map(s => s.id);

let _oc = { at: 0, list: null, total: 0, busy: false };
const ocKeep = out => {
  const list = String(out || '').split(/\r?\n/).map(s => s.trim()).filter(s => MODEL_OC.test(s));
  _oc = list.length ? { at: Date.now(), list: [...new Set(list)].slice(0, 600), total: list.length, busy: false } : { ..._oc, busy: false };
};
let _ocWait = null;
function opencodeRefresh() {
  if (process.env.NERVE_NO_CLI === '1' || (_oc.list && Date.now() - _oc.at < 600000)) return Promise.resolve();
  if (_ocWait) return _ocWait;
  const cli = cliOf(agentOf('opencode')); if (!cli) return Promise.resolve();
  _oc.busy = true;
  return _ocWait = new Promise(ok => {
    try { cp.execFile(cli.path, ['models'], { windowsHide: true, timeout: 30000, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }, (e, out) => { ocKeep(out); ok(); }); } catch (e) { _oc.busy = false; ok(); }
  }).then(() => { _ocWait = null; });
}
function opencodeModels(force) {
  if (process.env.NERVE_NO_CLI === '1') return _oc;
  if (!force && _oc.list && Date.now() - _oc.at < 600000) return _oc;
  if (_oc.busy) return _oc;
  const a = agentOf('opencode'), cli = cliOf(a);
  if (!cli) return _oc;
  _oc.busy = true;
  try {
    const r = cp.spawnSync(cli.path, ['models'], { windowsHide: true, timeout: 30000, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
    ocKeep(r.stdout);
  } catch (e) { _oc = { ..._oc, busy: false }; }
  return _oc;
}
const cachedOcModels = () => (_oc.list || []).map(id => ({ id, name: id }));

const CAPS = {
  claude: {
    headless: true,
    transport: 'stdout-json',
    note: 'Tested: claude -p --output-format json --model haiku answered “ok” in 9.4 s',
    models: () => CLAUDE_MODELS.slice(),
    defaultModel: 'sonnet',
    efforts: CLAUDE_EFFORTS.slice(),
    defaultEffort: 'high',
    styles: styles,
    cwd: 'process',
    args(o = {}) {
      const a = ['-p', '--output-format', 'json'];
      const m = String(o.model || '');
      if (CLAUDE_MODELS.some(x => x.id === m)) a.push('--model', m);
      const e = String(o.effort || '');
      if (EFFORT.has(e)) a.push('--effort', e);
      const s = String(o.style || '');
      if (s && s !== 'default' && styleIds().includes(s)) a.push('--settings', JSON.stringify({ outputStyle: s }));
      a.push(String(o.prompt || '').slice(0, 12000));
      return a;
    },
  },
  opencode: {
    headless: true,
    transport: 'stdout-jsonl',
    note: 'Tested: opencode run --format json --model opencode/deepseek-v4.1-flash-free answered “ok”',
    models: cachedOcModels,
    defaultModel: 'opencode/deepseek-v4.1-flash-free',
    efforts: [],
    styles: () => [],
    cwd: 'process',
    args(o = {}) {
      const a = ['run', '--format', 'json'];
      const m = String(o.model || '');
      const known = (_oc.list || []).includes(m);
      if (known || MODEL_OC.test(m)) a.push('--model', m);
      a.push(String(o.prompt || '').slice(0, 12000));
      return a;
    },
  },
  codex: {
    headless: true,
    transport: 'stdout-text',
    note: 'Tested: codex exec --skip-git-repo-check answered “ok” in stdout',
    models: () => [], defaultModel: null, efforts: [], styles: () => [], cwd: 'process',
    args(o = {}) {
      return ['exec', '--skip-git-repo-check', '-s', 'workspace-write', String(o.prompt || '').slice(0, 12000)];
    },
  },
  freecode: {
    headless: false,
    transport: null,
    note: 'Window only: “Use freecode [folder] to open the interactive terminal.”',
    models: () => [], defaultModel: null, efforts: [], styles: () => [], cwd: 'process',
  },
  antigravity: {
    headless: false,
    transport: null,
    note: 'Window only: agentapi needs a running language server (ANTIGRAVITY_LS_ADDRESS is not set)',
    models: () => [], defaultModel: null, efforts: [], styles: () => [], cwd: 'process',
  },
  freebuff: {
    headless: false,
    transport: null,
    note: 'Window only: the CLI opens an interactive terminal and has no task flag in --help',
    models: () => [], defaultModel: null, efforts: [], styles: () => [], cwd: 'process',
  },
  deepai: {
    headless: false,
    transport: null,
    note: 'Window only: the CLI starts a server or an app and does not print an answer to stdout',
    models: () => [], defaultModel: null, efforts: [], styles: () => [], cwd: 'process',
  },
};

function capabilities() {
  return registry().map(a => {
    const c = CAPS[a.id] || { headless: false, note: 'not tested', models: () => [] };
    const cli = cliOf(a);
    const models = c.models();
    return {
      id: a.id, name: a.name,
      headless: !!(c.headless && cli),
      transport: c.transport || null,
      note: c.note || '',
      cli: cli ? cli.path : null,
      models,
      defaultModel: c.defaultModel || (models[0] && models[0].id) || null,
      efforts: c.efforts || [], defaultEffort: c.defaultEffort || null,
      styles: c.styles ? c.styles() : [],
      cwd: c.cwd || 'process',
      status: !cli ? 'none CLI' : (c.headless ? 'ready' : 'window only'),
    };
  });
}

function check(id) {
  const c = capabilities().find(x => x.id === String(id || '').toLowerCase());
  if (!c) return { id, ok: false, status: 'no such agent', reason: 'no such agent' };
  return {
    id: c.id, ok: c.headless, status: c.status,
    reason: c.headless ? c.note : (c.note || 'window only'),
    transport: c.transport, cli: c.cli,
    models: c.models.map(m => m.id), defaultModel: c.defaultModel,
  };
}

function optionsFor(id) {
  if (id === 'opencode') opencodeModels(false);
  const c = capabilities().find(x => x.id === id);
  if (!c) return null;
  return {
    id, headless: c.headless, note: c.note, status: c.status,
    models: c.models, defaultModel: c.defaultModel,
    efforts: c.efforts, defaultEffort: c.defaultEffort,
    styles: c.styles,
  };
}

const optionsLive = async id => { if (id === 'opencode') await opencodeRefresh(); return optionsFor(id); };

function runArgs(id, o = {}) {
  const c = CAPS[id];
  if (!c || !c.headless || !c.args) return null;
  const prompt = String(o.prompt || '');
  if (!prompt.trim()) return null;
  return { cmd: (cliOf(agentOf(id)) || {}).path, args: c.args({ ...o, prompt }) };
}

const ROUTE_SIMPLE = /(?<![\p{L}\p{N}_])(?:открой|открыть|найди|найти|покажи|показать|переименуй|переименовать|прочитай|прочитать|где лежит|где находится|который час|сколько времени|open|find|show|read|rename|locate|list)(?![\p{L}\p{N}_])/iu;
const ROUTE_ACTION = /(?<![\p{L}\p{N}_])(?:напиши|написать|сделай|сделать|исправь|исправить|почини|реализуй|спроектируй|спланируй|проанализируй|разбери|посчитай|рассчитай|оцени|реши|выбери|стоит ли|как лучше|оптимизируй|перепиши|сравни|write|implement|build|fix|debug|refactor|design|plan|analy[sz]e|review|calculate|estimate|decide|choose|optimi[sz]e|migrate|deploy)(?![\p{L}\p{N}_])/iu;
const ROUTE_DOMAIN = /(?<![\p{L}\p{N}_])(?:архитектур[\p{L}]*|код[\p{L}]*|code|coding|программ[\p{L}]*|баг[\p{L}]*|bugs?|налог[\p{L}]*|tax(?:es)?|steuer[\p{L}]*|деньг[\p{L}]*|бюджет[\p{L}]*|budget[\p{L}]*|финанс[\p{L}]*|finance|трейдинг[\p{L}]*|trading|trades?|сделк[\p{L}]*|инвест[\p{L}]*|invest[\p{L}]*|зарплат[\p{L}]*|salary|доход[\p{L}]*|income|контракт[\p{L}]*|contract[\p{L}]*|договор[\p{L}]*|legal|юрид[\p{L}]*|деплой|deploy|миграц[\p{L}]*|migration|безопасн[\p{L}]*|security|стратег[\p{L}]*|strateg[\p{L}]*)(?![\p{L}\p{N}_])/iu;
const ROUTE_DECISION = /(?<![\p{L}\p{N}_])(?:стоит ли|входить|вход|лонг|шорт|покупать|продавать|открывать|закрывать|should i|long|short|entry|buy|sell|hold)(?![\p{L}\p{N}_])/iu;

function routeTask(text) {
  const s = String(text == null ? '' : text).trim();
  const simple = ROUTE_SIMPLE.test(s), action = ROUTE_ACTION.test(s), domain = ROUTE_DOMAIN.test(s), decision = ROUTE_DECISION.test(s);
  const shortQuestion = /\?/.test(s) && s.split(/\s+/).filter(Boolean).length <= 8;
  let model = 'sonnet', tier = 'normal', why = 'ordinary task — a mid-size model', whyEn = 'regular task — middle model';
  if (decision || (domain && (action || !simple))) {
    model = 'opus'; tier = 'complex';
    why = 'hard topic — code, architecture, money, taxes or a trading decision';
    whyEn = 'complex topic — code, architecture, money, taxes or a trading decision';
  } else if (simple || shortQuestion) {
    model = 'haiku'; tier = 'simple';
    why = 'simple task — open, find, rename or a short question';
    whyEn = 'simple task — open, find, rename or a short question';
  }
  return { model, tier, effort: 'medium', why, whyEn };
}

const LIMIT_RE = /usage limit|rate[\s-]?limit|hit your .{0,20}limit|limit reached|quota exceeded|too many requests|credits? (?:are )?(?:exhausted|exceeded)|\b429\b|(?:лимит|квота)\s+(?:исчерпан|превышен|закончил)|(?:исчерпан|превышен|закончился)\s+(?:лимит|квота)/i;
const limitOf = s => LIMIT_RE.test(String(s || ''));

function parseResult(id, stdout, stderr, code) {
  const out = String(stdout || ''), err = String(stderr || '');
  let text = '', error = null;
  if (id === 'claude') {
    const line = out.split(/\r?\n/).filter(l => l.trim().startsWith('{')).pop();
    let j = null; try { j = JSON.parse(line || ''); } catch (e) { j = null; }
    if (j) {
      text = String(j.result || j.message || '');
      if (j.is_error || (j.subtype && j.subtype !== 'success')) error = text || String(j.subtype);
      if (j.terminal_reason && /limit/i.test(j.terminal_reason)) error = error || j.terminal_reason;
    } else if (out.trim()) {
      text = out.trim();
    }
  } else if (id === 'opencode') {
    const parts = [];
    for (const l of out.split(/\r?\n/)) {
      if (!l.trim()) continue;
      let j; try { j = JSON.parse(l); } catch (e) { continue; }
      if (j.type === 'text' && j.part && typeof j.part.text === 'string') parts.push(j.part.text);
      else if (j.type === 'error') {
        const m = (j.error && (j.error.message || j.error.type)) || 'error OpenCode';
        error = String(m);
      }
    }
    text = parts.join('\n');
  } else {
    text = out.trim();
  }
  if (!error && code && String(code) !== '0') error = (err.trim() || 'code ' + code).slice(0, 400);
  if (!error && err.trim() && !text) error = err.trim().slice(0, 400);
  const limit = !!(error || (code && String(code) !== '0')) && limitOf(out + ' ' + err + ' ' + (error || ''));
  if (!error && limit) error = 'looks like a rate limit';
  if (BAD_TEXT.test(text) && /sk-ant|Bearer/i.test(text)) text = '[answer hidden: it looks like a key]';
  return { text: String(text || '').trim(), error: error ? String(error).slice(0, 1200) : null, limit };
}

module.exports = {
  capabilities, check, optionsFor, optionsLive, runArgs, parseResult, styles, styleIds,
  opencodeModels: () => opencodeModels(), limitOf, routeTask,
  CLAUDE_MODELS, CLAUDE_EFFORTS, CLAUDE_BUILTIN_STYLES,
};
