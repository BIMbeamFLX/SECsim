// Build a named NIP-5A site from a fixed public allowlist. No recursive copying or network I/O.
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const dir = fileURLToPath(new URL('.', import.meta.url));
const target = join(dir, 'dist');
const publicDir = join(target, 'site');
const read = name => readFileSync(join(dir, name), 'utf8').replaceAll('\r\n', '\n');
const hash = data => createHash('sha256').update(data).digest('hex');
const write = (name, data) => writeFileSync(join(target, name), data);
mkdirSync(publicDir, { recursive: true });
assert(readdirSync(publicDir).every(n => n === 'index.html'), 'Unexpected file in site output');
const art = {harbour:'harbour', housewarming:'housewarming', lido:'lido', table:'steal-the-table'};
const images = {};
for(const [id, file] of Object.entries(art)) {
  const bytes = readFileSync(join(dir, '../../docs/img/readme', file+'.jpg'));
  assert(bytes[0]===255 && bytes[1]===216);
  images[id] = 'data:image/jpeg;base64,'+bytes.toString('base64');
}
const page = read('guide.html')
  .replace('/*INK*/', () => read('ink.css'))
  .replace('/*BOOKLET*/', () => read('booklet.js'))
  .replace('/*SIGNAL*/', () => read('signal.js'))
  .replace('/*QUEST*/', () => read('quest.js'))
  .replace(/@@(\w+)@@/g, (_, k) => {assert(images[k]); return images[k]});
assert(!/private-archive|__cde|\.glb|\.ogg|\b[A-Z]:[\\/]|nsec1|@@\w+@@/i.test(page));
assert(Buffer.byteLength(page)<1500000);
const sha = hash(page);
const aggregate = hash(sha+' /index.html\n');
const event = {
  kind: 35128,
  tags: [
    ['d', 'secsim-guide'],
    ['title', 'SECsim · Adventure Guide'],
    ['description', 'A pocket manual for developers and vibe coders on Madeira.'],
    ['path', '/index.html', sha],
    ['x', aggregate, 'aggregate'],
    ['source', 'https://github.com/labsBIMbeam/SECsim'],
  ],
  content: '',
};
write('site/index.html',page);
write('unsigned.json',JSON.stringify(event, null, 2)+'\n');
write('sign.html',read('sign.html').replace('/*TEMPLATE*/',JSON.stringify(event)));
write('START.txt',[
  'SECsim  /  ADVENTURE GUIDE  /  NIP-5A',
  'Only site/index.html belongs on Blossom. Preview it by opening the file.',
  'Upload those exact bytes with your preferred Blossom client. Check its SHA-256 against unsigned.json.',
  'Open sign.html on loopback with your NIP-07 signer. The local helper can be served with',
  'python -m http.server 5419 --bind 127.0.0.1',
  'from this folder. Open http://127.0.0.1:5419/sign.html?theme=local',
  'Enter the Blossom server URL. Check that the named site secsim-guide is yours to update.',
  'Sign the manifest and publish the downloaded signed event through your preferred Nostr client.',
  'Signing alone does not upload or publish. Only sign with the account intended for this named site.',
  'You can instead use unsigned.json in a client that adds created_at and server hints before signing.',
].join('\n')+'\n');
console.log('secsim-guide',Buffer.byteLength(page),'bytes',sha);
