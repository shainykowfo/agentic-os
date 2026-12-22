// CI helper: signs update.json for the built files and creates the GitHub release.
//   node scripts/release.mjs <folder with installers>
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const { version, productName } = JSON.parse(readFileSync('package.json', 'utf8'));
const tag = process.env.GITHUB_REF_NAME;
const repo = process.env.GITHUB_REPOSITORY;
if (tag !== `v${version}`) throw new Error(`tag ${tag} does not match version ${version}`);

const name = `${productName.replace(/ /g, '-')}-${version}`;
const updates = { 'win32-x64': `${name}-windows-x64-setup.exe`, 'darwin-arm64': `${name}-macos-arm64.zip`, 'darwin-x64': `${name}-macos-x64.zip` };
const images = [`${name}-macos-arm64.dmg`, `${name}-macos-x64.dmg`];
const files = Object.fromEntries(Object.entries(updates).map(([target, file]) => {
  const bytes = readFileSync(join(dir, file));
  return [target, { name: file, size: bytes.length, sha512: createHash('sha512').update(bytes).digest('hex') }];
}));
for (const file of images) if (!existsSync(join(dir, file))) throw new Error(`missing ${file}`);

const data = JSON.stringify({ version, files });
const key = createPrivateKey({ key: Buffer.from(process.env.UPDATE_SIGNING_KEY, 'base64'), format: 'der', type: 'pkcs8' });
writeFileSync(join(dir, 'update.json'), JSON.stringify({ data, sig: sign(null, Buffer.from(data), key).toString('base64') }));

const section = readFileSync('CHANGELOG.md', 'utf8').split(/^## /m).find((part) => part.startsWith(version)) || '';
writeFileSync(join(dir, 'notes.md'), section.split('\n').slice(1).join('\n').trim() || `Version ${version}`);
execFileSync('gh', ['release', 'create', tag, ...[...Object.values(updates), ...images, 'update.json'].map((file) => join(dir, file)),
  '--repo', repo, '--title', `${productName} ${version}`, '--notes-file', join(dir, 'notes.md')], { stdio: 'inherit' });
