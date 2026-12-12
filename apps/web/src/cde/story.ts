/**
 * The story model of the CDE: the intro chapters, the objectives, the weekly missions (brief
 * from missions/rules.ts plus the stage texts of missions/games.ts), the talks and every other
 * script file as units, each with its lines, the people who speak or are named in them, its
 * place, and the voice recordings and videos made for it. Pure functions, no DOM.
 *
 * Loose media under the public directory can be previewed in the CDE.
 * Playback in the game uses registered clips, including the Riga cuts in VOICE_CLIPS.
 * - voice: assets/audio/voice/<speaker-slug>/<hash>.<ogg|mp3|opus|wav>, hash = textHash of the
 *   line text, so a changed line makes its old recording stale without bookkeeping.
 * - video: assets/video/<unit-key>/<name>.<webm|mp4>, unit-key = unitKey(unit ref).
 *
 * Refs: units 'intro:<segment>', 'obj:<id>', 'week:<n>', 'talk:<id>', 'script:<file>'; the
 * board and the views also use 'place:<nr>', 'npc:<id>', 'asset:<path>', 'doc:<path>#<h>' and
 * 'canon:<line>' (refHref turns each into its hash route).
 */
import type { CdeIndex, LoreString, VideoFile, VoiceFile } from './api';
import { pending } from './api';
import { SPEAKER_ALIASES, SPEAKER_ROLES } from './people.data';
import { href } from './router';
import { SHOW, T } from '../lockin/rooms/w1';
import { HEIST_LINES } from '../lockin/rooms/w1.heist';
import { VOICE_CLIPS } from '../talks/voice.data';
import type { Game, Person } from './sources';

export type { VideoFile, VoiceFile };

/** Where a unit sits in the cohort. */
export type StoryGroup =
  | 'intro' | 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'w1' | 'w2' | 'w3' | 'w4' | 'w5' | 'w6' | 'talks' | 'other';

/** Groups in story order. */
export const STORY_GROUPS: readonly StoryGroup[] = [
  'intro', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'talks', 'other',
];

/** One text of a unit. */
export interface StoryLine {
  /** As the data writes it; null for nobody (a caption, a stage direction, a title). */
  speaker: string | null;
  /** False when the data does not tell who says it (speaker is null then, but may be someone). */
  known: boolean;
  /** The person who speaks it; null for nobody, the player or a speaker without a person. */
  personId: string | null;
  text: string;
  /** Repo path of the file the text lives in. */
  file: string;
  /** The index literal with this text in that file when it is unique there (editable). */
  s: LoreString | null;
  /** textHash(text). */
  hash: string;
  /** Its recording, when one exists for this speaker and this exact text. */
  voice: VoiceFile | null;
}

/** A mission, intro chapter, talk or script. */
export interface StoryUnit {
  ref: string;
  /** unitKey(ref): the video folder name. */
  key: string;
  group: StoryGroup;
  title: string;
  summary: string;
  placeNr: number | null;
  file: string;
  /** Line of the unit's first text in `file`, when the index has it. */
  line: number | null;
  lines: StoryLine[];
  /** Distinct person ids that speak in it, in order of first line. */
  people: string[];
  /** NPCs that stand at its place (def.placeNr) without speaking in it. */
  at: string[];
  /** Persons its texts name (by display name, whole word) who do not speak in it. */
  named: string[];
  videos: VideoFile[];
  /** Path of the index module the file belongs to, '' when none. */
  module: string;
}

/** The whole story, with lookups. */
export interface Story {
  units: StoryUnit[];
  byRef: Map<string, StoryUnit>;
  /** Units a person speaks in. */
  byPerson: Map<string, StoryUnit[]>;
  /** Units at whose place a person stands (StoryUnit.at). */
  byPersonAt: Map<string, StoryUnit[]>;
  /** Units whose texts name a person who does not speak in them (StoryUnit.named). */
  byPersonNamed: Map<string, StoryUnit[]>;
  byPlace: Map<number, StoryUnit[]>;
  /** Every line a person speaks, each file and text once. */
  linesOf(personId: string): StoryLine[];
  /**
   * total: distinct (speaker, text) pairs of lines with a speaker; voiced: those with a
   * recording; stale: recordings whose hash matches no line of their speaker (nor any index
   * text whose speaker the data does not tell).
   */
  voice: { total: number; voiced: number; stale: VoiceFile[] };
  /** Lines whose speaker the data does not tell, each file and text once, in story order. */
  unknown: StoryLine[];
  /** Videos whose folder is no unit's key. */
  unassignedVideos: VideoFile[];
}

/** Game source files the units come from (as REPO_PATH in sources.ts). */
const FILES = {
  lines: 'apps/web/src/cinematic/script/lines.ts',
  objectives: 'apps/web/src/objectives/data.ts',
  missions: 'apps/web/src/missions/rules.ts',
  /** The stage code of each week (GAMES[week]); its texts come from the index. */
  games: 'apps/web/src/missions/games.ts',
  talks: 'apps/web/src/talks/mapsky.data.ts',
  kickoff: 'apps/web/src/talks/gigi.data.ts',
} as const;

/** Voice folder below the public dir (scripts/cde.ts VOICE_DIR). */
const VOICE_DIR = 'assets/audio/voice/';

/** 'Avó Lurdes' -> 'avo-lurdes': lower case, accents stripped, other characters to '-'. */
export function speakerSlug(name: string): string {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** What a speaker stands for when it is a role (the player, whoever stands nearest), else null. */
export function speakerRole(speaker: string): string | null {
  const slug = speakerSlug(speaker);
  return Object.hasOwn(SPEAKER_ROLES, slug) ? SPEAKER_ROLES[slug] : null;
}

/** The person a speaker name stands for: roles none, alias table, then id or name by slug. */
export function personIdOf(speaker: string | null, people: readonly Person[]): string | null {
  if (speaker === null || speakerRole(speaker) !== null) return null;
  const slug = speakerSlug(speaker);
  if (Object.hasOwn(SPEAKER_ALIASES, slug)) {
    const id = SPEAKER_ALIASES[slug];
    return people.some((p) => p.id === id) ? id : null;
  }
  return people.find((p) => speakerSlug(p.id) === slug)?.id
    ?? people.find((p) => speakerSlug(p.name) === slug)?.id ?? null;
}

/** Video folder of a unit: its ref with ':' and '/' turned into '-'. */
export function unitKey(ref: string): string {
  return ref.replace(/[:/]/g, '-');
}

/** Where the recording of a line belongs (ogg preferred; mp3, opus and wav also count). */
export function voicePath(speaker: string, hash: string): string {
  return `${VOICE_DIR}${speakerSlug(speaker)}/${hash}.ogg`;
}

/** Path args of a route: each segment of `path` its own arg. */
function pathHref(view: 'assets' | 'lore', lead: string[], path: string, tail: string[] = []) {
  return href(view, ...lead, ...path.split('/'), ...tail);
}

/** The hash route a ref points to; '' for a ref no view shows. */
export function refHref(ref: string, world = 'world'): string {
  const at = ref.indexOf(':');
  const kind = at < 0 ? '' : ref.slice(0, at);
  const rest = ref.slice(at + 1);
  if (!rest) return '';
  switch (kind) {
    case 'intro': case 'obj': case 'week': case 'talk': case 'script':
      return href('missions', ref);
    case 'npc':
      return href('npcs', rest);
    case 'asset':
      return pathHref('assets', [], rest);
    case 'place':
      return /^\d+$/.test(rest) ? href('map', world, rest) : '';
    case 'doc': {
      const hash = rest.indexOf('#');
      const path = hash < 0 ? rest : rest.slice(0, hash);
      return pathHref('lore', ['doc'], path, hash < 0 ? [] : [rest.slice(hash + 1)]);
    }
    case 'canon':
      return /^\d+$/.test(rest) ? href('lore', 'doc', 'CLAUDE.md', rest) : '';
    default:
      return '';
  }
}

const hashes = new Map<string, Promise<string>>();

/** textHash as scripts/cde.ts computes it: sha1 hex, first 12 chars; cached per text. */
function hashOf(text: string): Promise<string> {
  let found = hashes.get(text);
  if (!found) {
    found = crypto.subtle.digest('SHA-1', new TextEncoder().encode(text)).then((digest) =>
      [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
        .slice(0, 12));
    hashes.set(text, found);
  }
  return found;
}

/** A unit before hashing and matching. */
// Keep each objective tied to the module that owns its editable lines.
const chapters = import.meta.glob<typeof import('../objectives/week1/sunday.data')>(
  '../objectives/week1/*.data.ts', { eager: true },
);
const chapterFiles = new Map(Object.entries(chapters).flatMap(([path, chapter]) =>
  chapter.objectives.map(o => [o.id, 'apps/web/src/' + path.slice(3)] as const)));

interface Draft {
  ref: string;
  group: StoryGroup;
  title: string;
  summary: string;
  placeNr: number | null;
  file: string;
  /** `s`: the index literal (its speaker tells `known`); `file` when not the unit's file. */
  lines: { speaker: string | null; text: string; clip?: string; s?: LoreString; file?: string }[];
}

// The interactive room branches on inventory and choices. List each authored
// alternative once, without implying that one playthrough hears all of them.
function roomLines(value: unknown, file: string): Draft['lines'] {
  if (!value || typeof value !== 'object') return [];
  if ('text' in value && typeof value.text === 'string' && 'speaker' in value) {
    return [{ file, text: value.text, speaker: typeof value.speaker === 'string' ? value.speaker : null }];
  }
  return Object.values(value).flatMap(v => roomLines(v, file));
}

type Talks = NonNullable<Game['talks']>;
type Beat = Talks['TALKS'][keyof Talks['TALKS']]['slides'][number]['beats'][number];
type Screen = Talks['TALKS'][keyof Talks['TALKS']]['slides'][number]['screen'];

function screenLines(screen: Screen): Draft['lines'] {
  return [screen.title, screen.sub, screen.builder?.text]
    .filter((t): t is string => typeof t === 'string')
    .map((text) => ({ speaker: null, text }));
}

function beatLines(beats: readonly Beat[]): Draft['lines'] {
  return beats.flatMap((b): Draft['lines'] => {
    if ('choice' in b) {
      return [{ speaker: null, text: b.choice.prompt },
        ...b.choice.options.flatMap((o) => beatLines(o.beats))];
    }
    return [{ speaker: b.speaker, text: b.text, clip: b.voice }, ...(b.screen ? screenLines(b.screen) : [])];
  });
}

/** The units of the game data, before media; files covered by them get no script unit. */
function drafts(game: Game, index: CdeIndex): Draft[] {
  const out: Draft[] = [];
  const covered = new Set<string>();

  if (game.lines) {
    covered.add(FILES.lines);
    const bySegment = new Map<string, Draft>();
    for (const l of game.lines.LINES) {
      const segment = l.key.split('.')[0];
      let unit = bySegment.get(segment);
      if (!unit) {
        unit = {
          ref: `intro:${segment}`, group: 'intro', title: `Intro · ${segment}`,
          summary: `Intro texts with keys ${segment}.*`, placeNr: null, file: FILES.lines,
          lines: [],
        };
        bySegment.set(segment, unit);
        out.push(unit);
      }
      unit.lines.push({ speaker: l.speaker, text: l.text });
    }
  }

  if (game.objectives) {
    covered.add(FILES.objectives);
    const { OBJECTIVES, BEATS, GUARD_LINES } = game.objectives;
    for (const o of OBJECTIVES) {
      const chapter = chapterFiles.get(o.id);
      const file = chapter && index.lore.some(f => f.file === chapter) ? chapter : FILES.objectives;
      covered.add(file);
      const beat = BEATS.find((b) => b.id === o.beat);
      const lines: Draft['lines'] = [
        ...(o.id === 'lock-in' ? roomLines(HEIST_LINES, 'apps/web/src/lockin/rooms/w1.heist.ts') : []),
        ...roomLines(o.id === 'lock-in' ? T : o.id === 'demo-w1' ? SHOW : null, 'apps/web/src/lockin/rooms/w1.ts'),
        ...(beat?.steps ?? []).flatMap((step): Draft['lines'] => {
          const q = step.exchange;
          if (!q) return step.text ? [{ speaker: step.speaker ?? null, text: step.text }] : [];
          // Include both paths in script order, keeping the buttons with their replies.
          return [
            { speaker: q.speaker, text: q.text },
            ...(q.recall ? [{ speaker: q.speaker, text: q.recall.text }] : []),
            ...q.replies.flatMap((reply) => [
              { speaker: 'YOU', text: reply.label },
              { speaker: reply.speaker, text: reply.text },
            ]),
          ];
        }),
        ...(o.help ? [{ speaker: o.help.by, text: o.help.line }] : []),
        ...((o.leash ? GUARD_LINES[o.leash] : undefined) ?? [])
          .map((g) => ({ speaker: g.speaker, text: g.text, file: FILES.objectives })),
      ];
      out.push({
        ref: `obj:${o.id}`,
        group: o.day ?? 'other',
        title: o.label,
        summary: o.text,
        placeNr: o.target.kind === 'location' ? o.target.nr : null,
        file,
        lines,
      });
    }
  }

  // Texts of index files that a unit took; the file's script unit keeps only the rest.
  const taken = new Set<LoreString>();
  if (game.missions) {
    covered.add(FILES.missions);
    const games = index.lore.find((f) => f.file === FILES.games);
    game.missions.MISSIONS.forEach((m, i) => {
      const fns = games?.stages?.[i]?.fns ?? [];
      const stage = (games?.strings ?? []).filter((s) => s.fn !== undefined && fns.includes(s.fn));
      for (const s of stage) taken.add(s);
      const caption = (text: string) => ({ speaker: null, text });
      out.push({
        ref: `week:${i + 1}`,
        group: `w${i + 1}` as StoryGroup,
        title: i === 0 && game.objectives?.OBJECTIVES.some(o => o.id === 'demo-w1')
          ? m.title + ' (separate weekly game, outside the demo chain)' : m.title,
        summary: m.brief,
        placeNr: game.progress?.VENUES[i] ?? null,
        file: FILES.missions,
        lines: [
          ...[m.title, m.place, m.brief].map(caption),
          ...stage.map((s) => ({ speaker: s.speaker ?? null, text: s.text, s, file: FILES.games })),
          caption(m.result),
        ],
      });
    });
  }

  if (game.talks) {
    covered.add(FILES.talks);
    covered.add(FILES.kickoff);
    const { TALKS, TALK_ORDER } = game.talks;
    for (const id of TALK_ORDER) {
      const talk = TALKS[id];
      out.push({
        ref: `talk:${id}`,
        group: 'talks',
        title: talk.title,
        summary: `${talk.card} · ${talk.slides.length} slides`,
        placeNr: null,
        file: id === 'kickoff' ? FILES.kickoff : FILES.talks,
        lines: [...talk.slides.flatMap((slide) => [
          ...screenLines(slide.screen),
          ...beatLines(slide.beats),
          ...(slide.builder ? [{ speaker: null, text: slide.builder.text }] : []),
        ]), ...beatLines(talk.best)],
      });
    }
  }

  for (const f of index.lore) {
    if (covered.has(f.file)) continue;
    const rest = f.strings.filter((s) => !taken.has(s));
    if (rest.length === 0) continue;
    out.push({
      ref: `script:${f.file}`,
      group: 'other',
      title: f.file.slice(f.file.lastIndexOf('/') + 1),
      summary: rest.length < f.strings.length
        ? `${f.doc ? `${f.doc} ` : ''}Texts no other unit shows.` : f.doc,
      placeNr: null,
      file: f.file,
      lines: rest.map((s) => ({ speaker: s.speaker ?? null, text: s.text, s })),
    });
  }
  return out;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (!list.includes(value)) list.push(value);
}

async function build(game: Game, index: CdeIndex, people: readonly Person[]): Promise<Story> {
  const literals = new Map<string, Map<string, LoreString[]>>();
  for (const f of index.lore) {
    const byText = new Map<string, LoreString[]>();
    for (const s of f.strings) byText.set(s.text, [...(byText.get(s.text) ?? []), s]);
    literals.set(f.file, byText);
  }
  const voiceOf = new Map(index.media.voice.map((v) => [`${v.speaker}/${v.hash}`, v]));
  const byPath = new Map(index.media.voice.map(v => [v.path, v]));
  const usedClips = new Set<string>();
  const personCache = new Map<string, string | null>();
  const person = (speaker: string | null) => {
    if (speaker === null) return null;
    if (!personCache.has(speaker)) personCache.set(speaker, personIdOf(speaker, people));
    return personCache.get(speaker) ?? null;
  };
  // Hosted: queued string edits change the index, not the loaded game modules. Each queued
  // change names the text on disk (api.ts folds repeats), so one lookup gives the current text.
  const edited = new Map<string, string>();
  if (!index.writable) {
    for (const c of pending()) if (c.type === 'string') edited.set(`${c.file}\n${c.old}`, c.text);
  }
  const modules = [...index.modules].sort((a, b) => b.path.length - a.path.length);
  // A display name as a whole word, case as written; a name of one or two letters never counts.
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const namePatterns = people.filter((p) => p.name.length > 2)
    .map((p): [string, RegExp] => [p.id, new RegExp(`(?<![\\p{L}\\p{N}])${escape(p.name)}`
      + '(?![\\p{L}\\p{N}])', 'u')]);
  const units: StoryUnit[] = [];
  for (const d of drafts(game, index)) {
    const lines = await Promise.all(d.lines.map(async (raw): Promise<StoryLine> => {
      const file = raw.file ?? d.file;
      const text = raw.s ? raw.text : edited.get(`${file}\n${raw.text}`) ?? raw.text;
      const l = { ...raw, text };
      const hits = literals.get(file)?.get(l.text) ?? [];
      const hash = await hashOf(l.text);
      const clip = raw.clip && VOICE_CLIPS[raw.clip];
      const files = clip && clip.text === l.text && clip.speaker === speakerSlug(l.speaker ?? '')
        ? clip.files : [];
      for (const { path } of files) usedClips.add(path);
      const recording = files.map(f => byPath.get(f.path)).find(Boolean);
      return {
        speaker: l.speaker,
        known: raw.s ? raw.s.speaker !== undefined : true,
        personId: person(l.speaker),
        text: l.text,
        file,
        s: l.s ?? (hits.length === 1 ? hits[0] : null),
        hash,
        voice: l.speaker === null
          ? null : recording ?? voiceOf.get(`${speakerSlug(l.speaker)}/${hash}`) ?? null,
      };
    }));
    const speaking = [...new Set(lines.map((l) => l.personId).filter((p): p is string => !!p))];
    const said = lines.map((l) => l.text).join('\n');
    const named = namePatterns.filter(([id, re]) => !speaking.includes(id) && re.test(said))
      .map(([id]) => id);
    const key = unitKey(d.ref);
    units.push({
      ref: d.ref,
      key,
      group: d.group,
      title: d.title,
      summary: d.summary,
      placeNr: d.placeNr,
      file: d.file,
      line: lines.find((l) => l.file === d.file && l.s)?.s?.line ?? null,
      lines,
      people: speaking,
      at: d.placeNr === null ? [] : people
        .filter((p) => p.def?.placeNr === d.placeNr && !speaking.includes(p.id)).map((p) => p.id),
      named,
      videos: index.media.videos.filter((v) => v.unit === key),
      module: modules.find((m) => d.file.startsWith(`${m.path}/`))?.path ?? '',
    });
  }
  units.sort((a, b) => STORY_GROUPS.indexOf(a.group) - STORY_GROUPS.indexOf(b.group));

  const byRef = new Map(units.map((u) => [u.ref, u]));
  const byPerson = new Map<string, StoryUnit[]>();
  const byPersonAt = new Map<string, StoryUnit[]>();
  const byPersonNamed = new Map<string, StoryUnit[]>();
  const byPlace = new Map<number, StoryUnit[]>();
  const spoken = new Map<string, StoryLine[]>();
  const unknown: StoryLine[] = [];
  const unknownSeen = new Set<string>();
  for (const u of units) {
    for (const id of u.people) push(byPerson, id, u);
    for (const id of u.at) push(byPersonAt, id, u);
    for (const id of u.named) push(byPersonNamed, id, u);
    for (const l of u.lines) {
      const k = `${l.file}\n${l.text}`;
      if (!l.known && !unknownSeen.has(k)) {
        unknownSeen.add(k);
        unknown.push(l);
      }
    }
    if (u.placeNr !== null) push(byPlace, u.placeNr, u);
    for (const l of u.lines) {
      if (!l.personId) continue;
      const list = spoken.get(l.personId) ?? [];
      if (!list.some((o) => o.file === l.file && o.text === l.text)) list.push(l);
      spoken.set(l.personId, list);
    }
  }

  // Voice coverage over distinct (speaker slug, hash) pairs.
  const pairs = new Map<string, boolean>();
  for (const u of units) {
    for (const l of u.lines) {
      if (l.speaker === null) continue;
      const pair = speakerSlug(l.speaker) + '/' + l.hash;
      pairs.set(pair, !!pairs.get(pair) || l.voice !== null);
    }
  }
  // A text the scanner cannot give a speaker may still be the recorded one: not stale.
  const loose = new Set(await Promise.all(index.lore.flatMap((f) => f.strings)
    .filter((s) => s.speaker === undefined).map((s) => hashOf(s.text))));
  const stale = index.media.voice
    .filter((v) => !usedClips.has(v.path) && !pairs.has(`${v.speaker}/${v.hash}`) && !loose.has(v.hash));
  const keys = new Set(units.map((u) => u.key));
  return {
    units,
    byRef,
    byPerson,
    byPersonAt,
    byPersonNamed,
    byPlace,
    linesOf: (personId: string) => spoken.get(personId) ?? [],
    voice: { total: pairs.size, voiced: [...pairs.values()].filter(Boolean).length, stale },
    unknown,
    unassignedVideos: index.media.videos.filter((v) => !keys.has(v.unit)),
  };
}

const cache = new WeakMap<CdeIndex, { game: Game; mark: string; story: Promise<Story> }>();

/** FNV-1a over the lore texts and media paths: a hosted edit changes the index in place. */
function markOf(index: CdeIndex): string {
  let h = 0x811c9dc5;
  const add = (text: string) => {
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    h = Math.imul(h ^ 0xffff, 0x01000193);
  };
  for (const f of index.lore) for (const s of f.strings) add(s.text);
  for (const v of index.media.voice) add(v.path);
  for (const v of index.media.videos) add(v.path);
  return (h >>> 0).toString(16);
}

/**
 * The story of the game data and the index. Cached per index object and game object; an edit
 * applied to the index in place (hosted queue) builds it again.
 */
export function buildStory(game: Game, index: CdeIndex, people: Person[]): Promise<Story> {
  const mark = markOf(index);
  const hit = cache.get(index);
  if (hit && hit.game === game && hit.mark === mark) return hit.story;
  const story = build(game, index, people);
  cache.set(index, { game, mark, story });
  return story;
}
