/**
 * The story model as plain JSON for bots: GET __cde/story.json (dev and build) and
 * `node scripts/cde.ts story`. Every unit with its lines, speakers, persons and voice hashes, the
 * people, and which units sit at each place. Same data as the CDE pages; no DOM.
 */
import type { CdeIndex } from './api';
import { REPO_PATH, people, type Game } from './sources';
import { STORY_GROUPS, buildStory, voicePath, type StoryGroup } from './story';

export { REPO_PATH };

/** One text of a unit, as story.ts StoryLine without the object links. */
export interface ExportLine {
  /** As the data writes it; null for nobody or, with known false, for nobody the data names. */
  speaker: string | null;
  known: boolean;
  personId: string | null;
  text: string;
  file: string;
  /** Line of the literal in `file` when it is one unique literal there (editable), else null. */
  line: number | null;
  /** textHash of the text: the voice file name. */
  hash: string;
  /** The recording, or null. */
  voice: string | null;
  /** Where its recording belongs, for a line with a speaker; else null. */
  expected: string | null;
}

/** One unit: a weekly mission, intro chapter, objective, talk or script file. */
export interface ExportUnit {
  ref: string;
  key: string;
  group: StoryGroup;
  title: string;
  summary: string;
  placeNr: number | null;
  file: string;
  line: number | null;
  /** Persons who speak, stand at its place, or are named in its texts without speaking. */
  people: string[];
  at: string[];
  named: string[];
  videos: string[];
  module: string;
  lines: ExportLine[];
}

/** One named character. */
export interface ExportPerson {
  id: string;
  name: string;
  source: string[];
  consent: string;
  /** Model path below the public folder when the asset index has it, else null. */
  model: string | null;
  placeNr: number | null;
  /** Talk lines of its NPC def (npc/data.ts, talks for Mapsky). */
  talk: string[];
}

/** The whole export. */
export interface StoryExport {
  generatedAt: string;
  groups: readonly StoryGroup[];
  units: ExportUnit[];
  people: ExportPerson[];
  /** Unit refs by place nr. */
  places: Record<string, string[]>;
  voice: { total: number; voiced: number; stale: string[]; unknown: number };
}

/** The story of `game` and `index` as plain data. */
export async function exportStory(game: Game, index: CdeIndex): Promise<StoryExport> {
  const cast = people(game, index);
  const story = await buildStory(game, index, cast);
  return {
    generatedAt: index.generatedAt,
    groups: STORY_GROUPS,
    units: story.units.map((u) => ({
      ref: u.ref, key: u.key, group: u.group, title: u.title, summary: u.summary,
      placeNr: u.placeNr, file: u.file, line: u.line, people: u.people, at: u.at, named: u.named,
      videos: u.videos.map((v) => v.path), module: u.module,
      lines: u.lines.map((l) => ({
        speaker: l.speaker, known: l.known, personId: l.personId, text: l.text, file: l.file,
        line: l.s?.line ?? null, hash: l.hash, voice: l.voice?.path ?? null,
        expected: l.speaker === null ? null : voicePath(l.speaker, l.hash),
      })),
    })),
    people: cast.map((p) => ({
      id: p.id, name: p.name, source: p.source, consent: p.consent,
      model: p.model?.path ?? null, placeNr: p.def?.placeNr ?? null, talk: [...(p.def?.lines ?? [])],
    })),
    places: Object.fromEntries([...story.byPlace].sort((a, b) => a[0] - b[0])
      .map(([nr, units]) => [String(nr), units.map((u) => u.ref)])),
    voice: {
      total: story.voice.total, voiced: story.voice.voiced,
      stale: story.voice.stale.map((v) => v.path), unknown: story.unknown.length,
    },
  };
}
