// Picks the key salts and page seals of the W1 lock-in room (docs/DEMO-DAY.md §4.7).
// A print is the first 12 bits of SHA-256 as four icons of eight. Fixed prints come from the
// design; free ones are searched so that any two visible prints differ in at least 3 of 4
// places and share no run of three icons, even shifted. Run: node scripts/lockin-seals.mjs
// Paste the output into src/lockin/rooms/w1.ts; tests/lockin.test.ts checks it again.
import { createHash } from 'node:crypto';

const print = (text) => {
  const v = parseInt(createHash('sha256').update(text).digest('hex').slice(0, 3), 16);
  return [9, 6, 3, 0].map((s) => (v >> s) & 7).join('');
};
const runs = (p) => [p.slice(0, 3), p.slice(1, 4)];
const fits = (p, others) =>
  others.every((o) => {
    let diff = 0;
    for (let i = 0; i < 4; i += 1) if (p[i] !== o[i]) diff += 1;
    return diff >= 3 && runs(p).every((r) => !runs(o).includes(r));
  });

// The design's fixed prints are reserved first, so free ones never crowd them out.
const FIXED = ['2626', '2261', '3372', '1466', '5333'];
const chosen = [print('Hello'), print('Cello'), ...FIXED];
const keyText = (who, salt) => `Key of ${who}. Salt: ${salt}`;
const pageText = (n, body, prev, seal) => `Page ${n}\n${body}\nPage before: ${prev}\nSeal: ${seal}`;

function search(make, target) {
  for (let s = 0; s < 1e6; s += 1) {
    const p = print(make(s));
    if (target ? p === target : fits(p, chosen)) {
      if (!fits(p, chosen.filter((c) => c !== p))) throw new Error(`${p} breaks the rule`);
      if (!target) chosen.push(p);
      return { seal: s, print: p };
    }
  }
  throw new Error('no seal');
}

const keys = {};
for (const [who, target] of [
  ['you', '2626'],
  ['BrainOrb', '2261'],
  ['the captain', '3372'],
  ['Shadrach', null],
]) {
  keys[who] = search((s) => keyText(who, s), target);
}
const bodies = [
  'New coins: 3 to Shadrach.',
  'New coins: 3 to BrainOrb. BrainOrb pays you 2.',
  'New coins: 3 to BrainOrb.',
  'New coins: 3 to the captain.',
  'New coins: 3 to Shadrach. Shadrach pays you 1.',
  'New coins: 3 to the captain. Coffee fund: 6.',
];
const pages = [];
let prev = '0000';
for (let i = 0; i < 6; i += 1) {
  const n = i + 1;
  const found = search((s) => pageText(n, bodies[i], prev, s), n === 3 ? '1466' : null);
  pages.push({ n, seal: found.seal, print: found.print, prev });
  if (n === 3) {
    const bank = search(
      (s) => pageText(3, 'New coins: 3 to the Time-Savings Bank.', prev, s),
      '5333',
    );
    pages.push({ n: '3-bank', ...bank, prev });
  }
  prev = found.print;
}
const printed = search(
  (s) => pageText(7, 'New coins: 1,000 to you. Courtesy of the bank.', prev, s),
  null,
);
process.stdout.write(`${JSON.stringify({ keys, pages, printed, chosen }, null, 1)}\n`);
