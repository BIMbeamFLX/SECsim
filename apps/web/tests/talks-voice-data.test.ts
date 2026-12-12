/**
 * The voice table against its manifest and the talks (voice.data.ts): every clip of VOICE_CLIPS
 * is a clip of tools/assets/voice.json with the same words, speaker, length and files, and every
 * voiced line of a talk says exactly its clip's words under its speaker's name. The table holds
 * the 38 clips of Gigi's reading, written by tools/assets/voice.py, and the kick-off voices 41
 * of his lines with them; the fixtures prove that each check bites.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NPCS } from '../src/npc/data';
import { MAPSKY_NPC } from '../src/talks/mapsky.data';
import { TALK_ORDER, TALKS } from '../src/talks/talks.data';
import type { Beat, LineBeat, TalkDef } from '../src/talks/types';
import type { VoiceClip, VoiceFile } from '../src/talks/voice';
import { VOICE_CLIPS, VOICE_ON, VOICE_TAG, voiceParam } from '../src/talks/voice.data';
import { allLines } from './gigi-lines';

/** The parts of tools/assets/voice.json the game takes over. */
interface ManifestClip {
  clip: string;
  source: string;
  text: string;
  start_s: number;
  end_s: number;
  outputs: { path: string; codec: string }[];
}
interface Manifest {
  sources: { source: string; speaker: string }[];
  clips: ManifestClip[];
}

const MANIFEST = JSON.parse(
  readFileSync(new URL('../../../tools/assets/voice.json', import.meta.url), 'utf8'),
) as Manifest;

/** Where the tool writes the files; the game reads them below the asset base. */
const PUBLIC = 'apps/web/public/';
/** The MIME type the browser is asked about, per encoder of tools/assets/voice.py. */
const TYPES: Readonly<Record<string, string>> = {
  libopus: 'audio/ogg; codecs=opus',
  libmp3lame: 'audio/mpeg',
};
/** The name a speaker's lines go under, by NPC id: "gigi" speaks as "Gigi". */
const NAMES: Readonly<Record<string, string>> = Object.fromEntries(
  [...NPCS, MAPSKY_NPC].map((npc) => [npc.id, npc.name]),
);
/** Rounding of the pinned cut times. */
const DURATION_TOLERANCE_S = 0.01;

/** The files a manifest clip ships, as the table names them. */
function filesOf(clip: ManifestClip): VoiceFile[] {
  return clip.outputs.map((out) => ({
    path: out.path.startsWith(PUBLIC) ? out.path.slice(PUBLIC.length) : out.path,
    type: TYPES[out.codec] ?? out.codec,
  }));
}

const sameFiles = (a: readonly VoiceFile[], b: readonly VoiceFile[]): boolean =>
  a.length === b.length && a.every((file, i) => file.path === b[i].path && file.type === b[i].type);

/** Where table, manifest and talks disagree; empty when they all agree. */
function voiceProblems(
  clips: Readonly<Record<string, VoiceClip>>,
  manifest: Manifest,
  talks: readonly TalkDef[],
): string[] {
  const problems: string[] = [];
  const speakers = new Map(manifest.sources.map((src) => [src.source, src.speaker]));
  const entries = new Map(manifest.clips.map((entry) => [entry.clip, entry]));
  for (const [id, clip] of Object.entries(clips)) {
    const entry = entries.get(id);
    if (!entry) {
      problems.push(`${id}: not a clip of tools/assets/voice.json`);
      continue;
    }
    if (clip.text !== entry.text) problems.push(`${id}: text is not the manifest's`);
    if (clip.speaker !== speakers.get(entry.source)) {
      problems.push(`${id}: speaker is not the manifest's`);
    }
    if (Math.abs(clip.durationS - (entry.end_s - entry.start_s)) > DURATION_TOLERANCE_S) {
      problems.push(`${id}: durationS is not end_s minus start_s`);
    }
    if (!sameFiles(clip.files, filesOf(entry))) {
      problems.push(`${id}: files are not the manifest's outputs`);
    }
  }
  for (const talk of talks) {
    for (const line of allLines(talk)) {
      if (line.voice === undefined) continue;
      const clip = clips[line.voice];
      if (!clip) {
        problems.push(`${talk.id}: ${line.voice} is not in VOICE_CLIPS`);
        continue;
      }
      if (line.text !== clip.text) problems.push(`${talk.id}: "${line.text}" is not ${line.voice}`);
      if (line.speaker !== NAMES[clip.speaker]) {
        problems.push(`${talk.id}: ${line.voice} is not said by ${line.speaker}`);
      }
    }
  }
  return problems;
}

describe('the voice table', () => {
  it('ties every clip to the manifest and every voiced line of a talk to its clip', () => {
    const talks = TALK_ORDER.map((id) => TALKS[id]);
    expect(voiceProblems(VOICE_CLIPS, MANIFEST, talks)).toEqual([]);
  });

  it('has a switch and a tag for every speaker of the manifest, Gigi on', () => {
    expect(MANIFEST.sources.map((src) => src.speaker)).toContain('gigi');
    for (const { speaker } of MANIFEST.sources) {
      expect(typeof VOICE_ON[speaker as keyof typeof VOICE_ON], speaker).toBe('boolean');
      expect(VOICE_TAG[speaker as keyof typeof VOICE_TAG], speaker).toBeTruthy();
    }
    expect(VOICE_ON.gigi).toBe(true);
    expect(VOICE_TAG.gigi).toBe("Gigi's own voice");
  });

  it('silences every voice for the session with ?voice=0', () => {
    expect(voiceParam('')).toBe(true);
    expect(voiceParam('?voice=1')).toBe(true);
    expect(voiceParam('?voice=0')).toBe(false);
    expect(voiceParam('?talk=kickoff&voice=0')).toBe(false);
  });
});

describe('the voice checks, on fixtures', () => {
  const steal = 'In short, you shall not steal.';
  const separation = 'Bitcoin is about the separation of money and state.';
  const outputs = (name: string): ManifestClip['outputs'] => [
    { path: `apps/web/public/assets/audio/voice/gigi/${name}.ogg`, codec: 'libopus' },
    { path: `apps/web/public/assets/audio/voice/gigi/${name}.mp3`, codec: 'libmp3lame' },
  ];
  const manifest: Manifest = {
    sources: [{ source: 'gigi-riga-reading', speaker: 'gigi' }],
    clips: [
      {
        clip: 'gigi-not-steal',
        source: 'gigi-riga-reading',
        text: steal,
        start_s: 86.325,
        end_s: 88.95,
        outputs: outputs('not-steal'),
      },
      {
        clip: 'gigi-separation',
        source: 'gigi-riga-reading',
        text: separation,
        start_s: 1223.475,
        end_s: 1226.686,
        outputs: outputs('separation'),
      },
    ],
  };
  const files = (name: string): VoiceFile[] => [
    { path: `assets/audio/voice/gigi/${name}.ogg`, type: 'audio/ogg; codecs=opus' },
    { path: `assets/audio/voice/gigi/${name}.mp3`, type: 'audio/mpeg' },
  ];
  const clips: Record<string, VoiceClip> = {
    'gigi-not-steal': { speaker: 'gigi', text: steal, durationS: 2.63, files: files('not-steal') },
    'gigi-separation': {
      speaker: 'gigi',
      text: separation,
      durationS: 3.21,
      files: files('separation'),
    },
  };
  const say = (speaker: string | null, text: string, voice?: string): LineBeat =>
    voice ? { speaker, text, voice } : { speaker, text };
  const talk = (beats: Beat[], best: LineBeat[] = []): TalkDef => ({
    ...TALKS.kickoff,
    slides: [{ screen: { title: 'FIXTURE', art: 'kickoff-title' }, beats }],
    best,
  });
  const good = talk(
    [
      say('Gigi', steal, 'gigi-not-steal'),
      say('Jin', 'Coffee is self-serve.'),
      {
        choice: {
          prompt: 'Who keeps your keys?',
          options: [
            { label: 'Me', beats: [say('Gigi', separation, 'gigi-separation')] },
            { label: 'A bank', beats: [say('Franchovy', 'A bank holds a promise.')] },
          ],
          autoAfterS: 20,
          autoPick: 1,
        },
      },
    ],
    [say('Gigi', steal, 'gigi-not-steal')],
  );

  it('passes when table, manifest and lines agree', () => {
    expect(voiceProblems(clips, manifest, [good])).toEqual([]);
  });

  it('bites on a clip that differs from the manifest', () => {
    const [ogg, mp3] = files('separation');
    const bad: Record<string, VoiceClip> = {
      'gigi-not-steal': { ...clips['gigi-not-steal'], text: 'You shall not steal.', durationS: 2 },
      'gigi-separation': { ...clips['gigi-separation'], speaker: 'mapsky', files: [mp3, ogg] },
      'gigi-extra': { ...clips['gigi-separation'] },
    };
    expect(voiceProblems(bad, manifest, [])).toEqual([
      "gigi-not-steal: text is not the manifest's",
      'gigi-not-steal: durationS is not end_s minus start_s',
      "gigi-separation: speaker is not the manifest's",
      "gigi-separation: files are not the manifest's outputs",
      'gigi-extra: not a clip of tools/assets/voice.json',
    ]);
  });

  it('bites on a voiced line whose clip, words or speaker do not match', () => {
    const bad = talk(
      [
        say('Gigi', 'Rewritten: thou shalt not steal.', 'gigi-not-steal'),
        {
          choice: {
            prompt: 'Who?',
            options: [{ label: 'Jin', beats: [say('Jin', separation, 'gigi-separation')] }],
            autoAfterS: 20,
            autoPick: 0,
          },
        },
        say(null, separation, 'gigi-separation'),
      ],
      [say('Gigi', 'A line nobody cut.', 'gigi-new-words')],
    );
    expect(voiceProblems(clips, manifest, [bad])).toEqual([
      'kickoff: "Rewritten: thou shalt not steal." is not gigi-not-steal',
      'kickoff: gigi-separation is not said by Jin',
      'kickoff: gigi-separation is not said by null',
      'kickoff: gigi-new-words is not in VOICE_CLIPS',
    ]);
  });
});
