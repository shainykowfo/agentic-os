'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib.js');

const REL = L.CFG.inbox;
const MAX = 2000;

const pad = n => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

function fail(code, message) { const e = new Error(message); e.code = code; return e; }

function save(b) {
  const text = String((b && b.text) != null ? b.text : '').replace(/\s+/g, ' ').trim();
  if (!text) throw fail(400, 'empty thought — nothing to save');
  if (text.length > MAX) throw fail(413, `the thought is longer than ${MAX} characters — shorten it`);

  const full = path.join(L.VAULT, REL);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  let old = '';
  try { old = fs.readFileSync(full, 'utf8'); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }

  const line = `- ${stamp()} — ${text}`;
  const out = old.trim()
    ? old + (old.endsWith('\n') ? '' : '\n') + line + '\n'
    : `---\nauthor: agent\ncreated: ${L.isoDay()}\n---\n# Inbox\n\n${line}\n`;

  const tmp = full + '.' + process.pid + '.' + Date.now() + '.tmp';
  fs.writeFileSync(tmp, out);
  try { fs.renameSync(tmp, full); }
  catch (e) { try { fs.unlinkSync(tmp); } catch (x) {} throw e; }
  return { ok: 1, path: REL, line };
}

module.exports = { save, REL, MAX };
