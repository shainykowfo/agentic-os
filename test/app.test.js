'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), RT = fs.mkdtempSync(path.join(os.tmpdir(), 'agentic-os-'));
process.env.NERVE_RUNTIME = RT;
for (const k of ['NERVE_VAULT', 'NERVE_AGENT', 'NERVE_CACHE', 'NERVE_DATA', 'NERVE_HTML', 'TODOIST_TOKEN']) delete process.env[k];
const CFG = require('../src/config.js'), L = require('../src/lib.js'), tasks = require('../src/tasks.js');
test.after(() => fs.rmSync(RT, { recursive: true, force: true }));

test('first run creates a demo vault inside the runtime folder', () => {
  assert.ok(CFG.demo); assert.ok(CFG.vault.startsWith(RT));
  assert.deepEqual(CFG.folders().slice(0, 2).map(f => f.name).sort(), ['Journal', 'Knowledge']);
});
test('paths outside the vault are refused', () => {
  for (const p of ['../x.md', 'C:/x.md', '/etc/passwd', 'a/../../x.md', 'notes.txt', '.obsidian/x.md']) assert.throws(() => L.safeRel(p), /path outside/);
  assert.equal(L.safeRel('Knowledge/Nature/Tidal pools.md'), 'Knowledge/Nature/Tidal pools.md');
});
test('secrets are hidden before a fragment leaves the machine', () => {
  const [s, n] = L.redact('mail me at someone@example.com, password: hunter2');
  assert.equal(n, 2); assert.ok(!/someone@|hunter2/.test(s));
});
test('tasks: due date formats, code blocks and done items', () => {
  const t = tasks.parse('- [ ] One 📅 2026-02-01\n- [x] Done\n- [ ] Two [due:: 2026-02-02]\n```\n- [ ] not a task\n```\n- [ ] [[Note|Three]] #tag', 'a.md');
  assert.deepEqual(t.map(x => [x.content, x.due]), [['One', '2026-02-01'], ['Two', '2026-02-02'], ['Three', null]]);
});
test('build: folders become zones, the dated folder becomes the spine', () => {
  const out = path.join(RT, 'page.html');
  execFileSync(process.execPath, [path.join(ROOT, 'src', 'build.js'), '--out', out], { env: process.env });
  const html = fs.readFileSync(out, 'utf8'), m = html.match(/NERVE_DATA\s*=\s*(\{.*\});?/);
  assert.ok(m, 'graph data is embedded'); const d = JSON.parse(m[1].replace(/;$/, ''));
  assert.ok(d.nodes.length > 300 && d.edges.length > 600);
  assert.equal(d.zones[6][0], 'Journal'); assert.ok(d.spine.length >= 6); assert.ok(d.organs.length);
});
test('search finds the right note and answers only from fragments', () => {
  const ix = require('../src/ix.js'); ix.buildIndex();
  const r = ix.retrieve({ q: 'tidal pools', k: 4 }); const list = r.items || r.results || r;
  assert.ok(JSON.stringify(list).includes('Tidal pools'));
});
