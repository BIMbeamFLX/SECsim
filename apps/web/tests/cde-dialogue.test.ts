import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { loreStrings, setSpeakers, textHash, type CdeIndex, type LoreString } from '../scripts/cde';
import * as lines from '../src/cinematic/script/lines';
import type { Game } from '../src/cde/sources';
import { buildStory } from '../src/cde/story';
import { dialogue, sceneLines } from '../src/cde/views/dialogue';
import { CRATE, DAWN, MARKET, SHIPPING } from '../src/week1/heist/lines.data';

// Keep the real story data and inspect what the view gives to the shared inline editor.
type Rendered = { tag: string; text?: string; href?: string; children?: Rendered[] };
vi.mock('../src/cde/dom', () => ({
  h: (tag: string, props: object, ...children: unknown[]) =>
    ({ tag, ...props, children: children.flat().filter(Boolean) }),
}));
vi.mock('../src/cde/widgets', () => ({
  editable: (_file: string, s: LoreString) => ({ tag: 'editable', text: s.text }),
}));

function flatten(node: Rendered): Rendered[] {
  return [node, ...(node.children ?? []).flatMap(flatten)];
}

function source(path: string) {
  const code = readFileSync('src/' + path, 'utf8').replace(/\r\n/g, '\n');
  const strings = loreStrings(code);
  setSpeakers(code, strings);
  return { file: 'apps/web/src/' + path, strings, hash: textHash(code), doc: '', tests: [] };
}

async function scene() {
  const index = {
    lore: ['cinematic/script/lines.ts', 'week1/heist/lines.data.ts',
      'week1/heist/market-relay.data.ts'].map(source),
    media: { voice: [], videos: [] }, modules: [],
  } as unknown as CdeIndex;
  const story = await buildStory({ lines } as Game, index, []);
  const render = (id: string) => flatten(dialogue(index, story, id) as unknown as Rendered);
  return { story, render };
}

it('puts real office speech before captions, with a link to Scarf and no source keys', async () => {
  const { render } = await scene();
  const nodes = render('01');
  const first = nodes.findIndex(n => n.tag === 'editable');
  expect(nodes[first].text).toMatch(/ten minutes early/);
  expect(first).toBeLessThan(nodes.findIndex(n => n.tag === 'details'));
  expect(nodes.find(n => n.text === 'Scarf')?.href).toBe('#/characters/scarf');
  expect(nodes.some(n => n.text === 'BZZT' || n.text?.includes('intro:'))).toBe(false);
});

it('keeps both coffee deliveries editable, isolates other days and leaves controls fixed', async () => {
  const { render } = await scene();
  const nodes = render('06');
  const editable = nodes.filter(n => n.tag === 'editable').map(n => n.text);
  expect(nodes.find(n => n.text === 'Vendor')?.href).toBe('#/characters/coffee-vendor');
  expect(editable).toEqual(expect.arrayContaining([
    expect.stringContaining('cruise ship'), expect.stringContaining('Proof of walk'),
    expect.stringContaining('It brewed the receipt'),
  ]));
  expect(nodes.some(n => n.text === 'Relay message')).toBe(true);
  expect(editable).not.toContain('Relay message');
  expect(nodes.some(n => /Ticket machine|Crate on the mole/.test(n.text ?? ''))).toBe(false);
});

it('shares the market and harbour speakers with Characters without mixing the two days', async () => {
  const { story, render } = await scene();
  const unit = story.byRef.get('script:apps/web/src/week1/heist/lines.data.ts')!;
  const said = (id: string, person: string) =>
    sceneLines(unit, id).filter(l => l.personId === person).map(l => l.text);
  expect(said('06', 'coffee-vendor')).toEqual([MARKET.tourists, MARKET.fob, MARKET.box, MARKET.nephew]);
  expect(said('06', 'shadrach')).toEqual([]);
  expect(said('07', 'coffee-vendor')).toEqual([]);
  const hints = [CRATE.unread, CRATE.decoyLine, CRATE.bica, CRATE.bicaCode];
  expect(said('07', 'shadrach')).toEqual(hints);
  expect(said('07', 'brainorb')).toEqual(DAWN.brainorb);
  expect(said('07', 'lgtm')).toEqual([DAWN.lgtm, CRATE.lgtm]);
  const nodes = render('07');
  expect(nodes.filter(n => n.href === '#/characters/shadrach')).toHaveLength(hints.length);
  const editable = nodes.filter(n => n.tag === 'editable').map(n => n.text);
  expect(editable).toEqual(expect.arrayContaining(hints));
  expect(editable).not.toContain(SHIPPING.text);
  expect(editable).not.toContain(CRATE.howTo);
});

it('preserves the read-only talk, protected speakers and unresolved lines', async () => {
  const { story, render } = await scene();
  const office = story.byRef.get('intro:office')!;
  const line = office.lines.find(l => l.speaker === 'MANAGER')!;
  const ref = 'talk:kickoff';
  story.byRef.set(ref, { ...office, ref, lines: [line] });
  expect(render('04').some(n => n.tag === 'editable')).toBe(false);
  office.lines = ['GIGI', 'PABLO', 'SANDWICH'].map(speaker => ({ ...line, speaker }));
  office.lines.push({ ...line, known: false }, { ...line, s: null });
  expect(render('01').some(n => n.tag === 'editable' && n.text === line.text)).toBe(false);
});
