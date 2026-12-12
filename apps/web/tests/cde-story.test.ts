/**
 * The CDE story model (src/cde/story.ts): slugs, aliases, unit keys, voice paths, ref routes,
 * and buildStory against small hand-made game and index fixtures.
 */
import { describe, expect, it } from 'vitest';
import * as objectives from '../src/objectives/data';
import { type CdeIndex, type LoreString, textHash } from '../scripts/cde';
import * as npcs from '../src/npc/data';
import { people, type Game, type Person } from '../src/cde/sources';
import {
  buildStory, personIdOf, refHref, speakerRole, speakerSlug, unitKey, voicePath,
} from '../src/cde/story';

it('includes each hidden Week 1 NPC exactly once with the actual dialogue and model', () => {
  const cast = people({ npcs } as Game, { assets: [] } as unknown as CdeIndex);
  expect(personIdOf('VENDOR', cast)).toBe('coffee-vendor');
  expect(personIdOf('ZÉ', cast)).toBe('ze');
  for (const def of npcs.W1_NPCS) {
    const entries = cast.filter(p => p.id === def.id);
    expect(entries).toHaveLength(1);
    expect(entries[0].def).toBe(def);
    expect(entries[0].modelPath).toBe(def.model);
  }
});

function person(id: string, name: string, placeNr?: number): Person {
  return {
    id, name, model: null, modelPath: '', source: ['npc'], consent: '',
    def: placeNr === undefined ? null : ({ id, name, placeNr } as unknown as Person['def']),
  };
}

const PEOPLE = [
  person('gigi', 'Gigi', 2), person('senhor-to', 'Senhor Tó'), person('avo', 'avo'),
  person('jin', 'Jin', 2), person('franchovy', 'Franchovy', 3),
];

function lit(text: string, line: number, speaker?: string | null): LoreString {
  const start = line * 100;
  const s: LoreString = { line, start, end: start + text.length + 2, text, ctx: '' };
  if (speaker !== undefined) s.speaker = speaker;
  return s;
}

const OBJ = 'apps/web/src/objectives/data.ts';
const NPC = 'apps/web/src/npc/data.ts';

function fixture(voice: CdeIndex['media']['voice'], videos: CdeIndex['media']['videos']) {
  const game = {
    objectives: {
      OBJECTIVES: [
        { id: 'dinner', text: 'Dinner with the flatmates', label: 'Dinner', beat: 'dinner',
          target: { kind: 'location', nr: 3 }, leash: 'flat', day: 'sunday' },
        { id: 'free-time', text: 'Free time', label: 'Free', target: { kind: 'none' } },
      ],
      BEATS: [{ id: 'dinner', endS: 1, steps: [
        { atS: 0, look: 'franchovy' },
        { atS: 0.3, speaker: 'FRANCHOVY', text: 'I cook. Ask me first.' },
        { atS: 0.5, speaker: 'YOU', text: 'Fine by me.' },
      ] }],
      RIDE_LINES: [],
      GUARD_LINES: { flat: [{ speaker: 'FRANCHOVY', text: 'Dinner is here.' }] },
    },
    missions: {
      MISSIONS: [{ title: 'Water for coffee', place: 'Cowork', brief: 'Open a sluice.',
        result: 'Coffee is on.' }],
    },
    progress: { VENUES: [2] },
    npcs: null, cast: null, talks: null, collectibles: null, lines: null,
  } as unknown as Game;
  const index = {
    lore: [
      { file: OBJ, doc: '', hash: '', strings: [
        lit('Dinner with the flatmates', 112), lit('I cook. Ask me first.', 263, 'FRANCHOVY'),
        lit('Dinner is here.', 384, 'FRANCHOVY'), lit('Dinner is here.', 390, 'FRANCHOVY'),
      ] },
      { file: NPC, doc: 'All NPCs of the world.', hash: '', strings: [
        lit('One fan. Write that down.', 47, 'Jin'), lit('No speaker known.', 50),
      ] },
    ],
    modules: [{ area: 'client', path: 'apps/web/src/objectives', files: 1, lines: 1, doc: '',
      tests: [] }],
    media: { voice, videos, other: [] },
  } as unknown as CdeIndex;
  return { game, index };
}

it('includes the alternate Friday call and both replies in the editable chapter', async () => {
  const { game, index } = fixture([], []);
  const chapter = 'apps/web/src/objectives/week1/friday.data.ts';
  const question = objectives.BEATS.find(b => b.id === 'friday-bbq')?.steps
    .find(s => s.exchange)?.exchange;
  if (!question?.recall) throw new Error('Missing Friday call');
  const strings = [
    question.text, question.recall.text,
    ...question.replies.flatMap(reply => [reply.label, reply.text]),
  ].map((text, i) => lit(text, i + 1));
  const story = await buildStory({ ...game, objectives }, {
    ...index, lore: [...index.lore, { ...index.lore[0], file: chapter, strings }],
  }, PEOPLE);
  const lines = story.byRef.get('obj:bbq-friday')?.lines;
  for (const entry of strings) {
    expect(lines).toContainEqual(expect.objectContaining({ text: entry.text, file: chapter }));
  }
});

describe('speakerSlug and personIdOf', () => {
  it('slugs names: lower case, accents stripped, the rest to dashes', () => {
    expect(speakerSlug('Senhor Tó')).toBe('senhor-to');
    expect(speakerSlug('Avó Lurdes')).toBe('avo-lurdes');
    expect(speakerSlug('  BRAINORB ')).toBe('brainorb');
    expect(speakerSlug("Dona Graça's kiosk!")).toBe('dona-graca-s-kiosk');
  });

  it('matches by id or name slug, then the alias table', () => {
    expect(personIdOf('GIGI', PEOPLE)).toBe('gigi');
    expect(personIdOf('Senhor Tó', PEOPLE)).toBe('senhor-to');
    expect(personIdOf('Avó Lurdes', PEOPLE)).toBe('avo');
    expect(personIdOf('YOU', PEOPLE)).toBeNull();
    expect(personIdOf('PLAYER', PEOPLE)).toBeNull();
    expect(personIdOf('tourist', PEOPLE)).toBeNull();
    expect(personIdOf(null, PEOPLE)).toBeNull();
  });

  it('knows roles: the player, whoever stands nearest, the phone', () => {
    expect(speakerRole('YOU')).toBe('the player');
    expect(speakerRole('near')).toBe('whoever stands nearest');
    expect(speakerRole('Phone')).toBe("the player's phone");
    expect(speakerRole('GIGI')).toBeNull();
    expect(personIdOf('near', [...PEOPLE, person('near', 'Near')])).toBeNull();
  });
});

describe('unitKey, voicePath and refHref', () => {
  it('turns refs into folder names and lines into voice paths', () => {
    expect(unitKey('obj:dinner')).toBe('obj-dinner');
    expect(unitKey('script:apps/web/src/npc/data.ts')).toBe('script-apps-web-src-npc-data.ts');
    expect(voicePath('Senhor Tó', 'abcdef012345'))
      .toBe('assets/audio/voice/senhor-to/abcdef012345.ogg');
  });

  it('routes every kind of ref', () => {
    expect(refHref('obj:dinner')).toBe('#/missions/obj%3Adinner');
    expect(refHref('week:1')).toBe('#/missions/week%3A1');
    expect(refHref('npc:gigi')).toBe('#/npcs/gigi');
    expect(refHref('asset:assets/models/roster/jin.glb'))
      .toBe('#/assets/assets/models/roster/jin.glb');
    expect(refHref('place:5')).toBe('#/map/world/5');
    expect(refHref('place:5', 'world-collage')).toBe('#/map/world-collage/5');
    expect(refHref('doc:docs/CDE.md#Board items')).toBe('#/lore/doc/docs/CDE.md/Board%20items');
    expect(refHref('doc:docs/CDE.md')).toBe('#/lore/doc/docs/CDE.md');
    expect(refHref('canon:70')).toBe('#/lore/doc/CLAUDE.md/70');
    expect(refHref('test:x')).toBe('');
    expect(refHref('place:x')).toBe('');
  });
});

describe('buildStory', () => {
  it('builds units, people, places, voice coverage and video links', async () => {
    const cook = await textHash('I cook. Ask me first.');
    const voice = [
      { path: `assets/audio/voice/franchovy/${cook}.ogg`, speaker: 'franchovy', hash: cook,
        bytes: 9 },
      // The text was changed since this take: stale.
      { path: 'assets/audio/voice/franchovy/000000000000.ogg', speaker: 'franchovy',
        hash: '000000000000', bytes: 9 },
    ];
    const videos = [
      { path: 'assets/video/obj-dinner/cut.webm', unit: 'obj-dinner', name: 'cut', bytes: 1 },
      { path: 'assets/video/obj-nothing/cut.webm', unit: 'obj-nothing', name: 'cut', bytes: 1 },
    ];
    const { game, index } = fixture(voice, videos);
    const story = await buildStory(game, index, PEOPLE);

    expect(story.units.map((u) => [u.ref, u.group])).toEqual([
      ['obj:dinner', 'sunday'], ['week:1', 'w1'], ['obj:free-time', 'other'],
      ['script:apps/web/src/npc/data.ts', 'other'],
    ]);
    const dinner = story.byRef.get('obj:dinner');
    expect(dinner?.placeNr).toBe(3);
    expect(dinner?.line).toBe(263);
    expect(dinner?.module).toBe('apps/web/src/objectives');
    expect(dinner?.lines.map((l) => [l.speaker, l.personId, l.text])).toEqual([
      ['FRANCHOVY', 'franchovy', 'I cook. Ask me first.'],
      ['YOU', null, 'Fine by me.'],
      ['FRANCHOVY', 'franchovy', 'Dinner is here.'],
    ]);
    // Unique text: editable; a text twice in the file: not.
    expect(dinner?.lines[0].s?.line).toBe(263);
    expect(dinner?.lines[2].s).toBeNull();
    expect(dinner?.lines[0].voice?.hash).toBe(cook);
    expect(dinner?.lines[0].hash).toBe(cook);
    expect(dinner?.people).toEqual(['franchovy']);
    expect(dinner?.videos.map((v) => v.name)).toEqual(['cut']);

    const week = story.byRef.get('week:1');
    expect(week?.placeNr).toBe(2);
    expect(week?.lines.every((l) => l.speaker === null)).toBe(true);
    expect(week?.at.sort()).toEqual(['gigi', 'jin']);
    expect(story.byPersonAt.get('jin')?.map((u) => u.ref)).toEqual(['week:1']);

    const npcs = story.byRef.get('script:apps/web/src/npc/data.ts');
    expect(npcs?.summary).toBe('All NPCs of the world.');
    expect(npcs?.lines.map((l) => [l.personId, l.s?.line])).toEqual([['jin', 47], [null, 50]]);

    expect(story.byPerson.get('franchovy')?.map((u) => u.ref)).toEqual(['obj:dinner']);
    expect(story.byPlace.get(2)?.map((u) => u.ref)).toEqual(['week:1']);
    expect(story.linesOf('franchovy').map((l) => l.text))
      .toEqual(['I cook. Ask me first.', 'Dinner is here.']);
    expect(story.voice.total).toBe(4);
    expect(story.voice.voiced).toBe(1);
    expect(story.voice.stale.map((v) => v.hash)).toEqual(['000000000000']);
    expect(story.unassignedVideos.map((v) => v.unit)).toEqual(['obj-nothing']);
  });

  it('caches per index and rebuilds after an edit in place', async () => {
    const { game, index } = fixture([], []);
    const first = buildStory(game, index, PEOPLE);
    expect(buildStory(game, index, PEOPLE)).toBe(first);
    index.lore[1].strings[0].text = 'Two fans now.';
    const second = await buildStory(game, index, PEOPLE);
    expect(second).not.toBe(await first);
    expect(second.linesOf('jin').map((l) => l.text)).toEqual(['Two fans now.']);
  });

  it('puts the stage texts of games.ts into the week and keeps the rest as a script', async () => {
    const { game, index } = fixture([], []);
    const water = { ...lit('Sicher opens the second counter.', 60), fn: 'water' };
    const cards = { ...lit('Buy a coffee, please.', 170), fn: 'cards' };
    index.lore.push({ file: 'apps/web/src/missions/games.ts', doc: '', hash: '', tests: [],
      strings: [water, cards], stages: [{ name: 'water', fns: ['water', 'node'] }] });
    const cast = [...PEOPLE, person('sicher', 'Sicher')];
    const story = await buildStory(game, index, cast);
    const week = story.byRef.get('week:1');
    expect(week?.lines.map((l) => [l.text, l.known, l.file.slice(-8)])).toEqual([
      ['Water for coffee', true, 'rules.ts'], ['Cowork', true, 'rules.ts'],
      ['Open a sluice.', true, 'rules.ts'],
      ['Sicher opens the second counter.', false, 'games.ts'],
      ['Coffee is on.', true, 'rules.ts'],
    ]);
    expect(week?.lines[3].s?.line).toBe(60);
    expect(week?.named).toEqual(['sicher']);
    expect(story.byPersonNamed.get('sicher')?.map((u) => u.ref)).toEqual(['week:1']);
    const rest = story.byRef.get('script:apps/web/src/missions/games.ts');
    expect(rest?.lines.map((l) => l.text)).toEqual(['Buy a coffee, please.']);
    expect(story.unknown.map((l) => l.text)).toEqual([
      'Sicher opens the second counter.', 'No speaker known.', 'Buy a coffee, please.',
    ]);
  });

  it('keeps a recording of a text whose speaker the data does not tell', async () => {
    const loose = await textHash('No speaker known.');
    const { game, index } = fixture([
      { path: `assets/audio/voice/jin/${loose}.ogg`, speaker: 'jin', hash: loose, bytes: 1 },
    ], []);
    const story = await buildStory(game, index, PEOPLE);
    expect(story.voice.stale).toEqual([]);
  });
});

it('follows the live demo from Sunday to Friday and resolves the original kick-off recordings', async () => {
  const { game, index } = fixture([], []);
  const objectives = await import('../src/objectives/data');
  const talks = await import('../src/cde/talks');
  const { VOICE_CLIPS } = await import('../src/talks/voice.data');
  const { WEEK1_QUESTS } = await import('../src/quests/week1.data');
  const voice = Object.values(VOICE_CLIPS).flatMap(clip => clip.files.map(({ path }) => ({
    path, hash: path.split('/').at(-1)!.split('.')[0], speaker: clip.speaker, bytes: 1,
  })));
  const story = await buildStory({ ...game, objectives, talks },
    { ...index, media: { ...index.media, voice } }, PEOPLE);
  const expected = WEEK1_QUESTS.flatMap(q => q.steps.map(id => [q.day, 'obj:' + id]));
  expect(story.units.filter(u => u.ref.startsWith('obj:') && u.ref !== 'obj:free-time')
    .map(u => [u.group, u.ref])).toEqual(expected);
  const kickoff = story.byRef.get('talk:kickoff')!;
  expect(kickoff.file).toMatch(/gigi\.data\.ts$/);
  expect(new Set(kickoff.lines.flatMap(l => l.voice ? [l.voice.path] : [])).size)
    .toBe(Object.keys(VOICE_CLIPS).length);
  expect(story.voice.stale).toHaveLength(0);
  expect(story.byRef.get('obj:demo-w1')!.lines.some(l => l.text.includes('Demo 4 of 21'))).toBe(true);
});
