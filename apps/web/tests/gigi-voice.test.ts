/**
 * Gigi's tags against his voice (CLAUDE.md "Gigi's release"). In the kick-off a cut line names
 * its clip twice: in its tag `// cut: <id>` (tests/gigi-lines.ts) and as its voice
 * (LineBeat.voice), and every Gigi line with a voice carries that tag; each such id names a clip
 * of VOICE_CLIPS (talks/voice.data.ts) that says the line's words; once the kick-off holds a cut
 * line, each of his lines is a cut or a filler. No other talk gives him a voice. The Riga deck
 * voices 41 of his lines with 38 clips and has no fillers; the made-up decks below show that
 * each rule bites.
 */
import { describe, expect, it } from 'vitest';
import { KICKOFF } from '../src/talks/gigi.data';
import { TALK_ORDER, TALKS } from '../src/talks/talks.data';
import type { Beat, LineBeat, TalkDef } from '../src/talks/types';
import type { VoiceClip } from '../src/talks/voice';
import { VOICE_CLIPS } from '../src/talks/voice.data';
import { allLines, FILLER_TAG, GIGI, GIGI_ROWS, gigiTags, RELEASE_TAG } from './gigi-lines';

/** The clip table as these checks read it: each clip's words by its id. */
type Clips = Readonly<Record<string, Pick<VoiceClip, 'text'>>>;

/** Where Gigi's tags and his voice disagree in a kick-off; empty when they agree. */
function voiceTagProblems(
  talk: TalkDef,
  clips: Clips,
  rows: readonly string[] = GIGI_ROWS,
): string[] {
  const tags = gigiTags(talk, rows);
  const lines = allLines(talk).filter((line) => line.speaker === GIGI);
  const cutIn = [...tags.values()].some((tag) => tag?.kind === 'cut');
  // A line the skip card repeats would say the same twice.
  const problems = new Set<string>();
  for (const line of lines) {
    const tag = tags.get(line.text) ?? null;
    const cut = tag?.kind === 'cut' ? tag.clip : undefined;
    const at = `"${line.text}"`;
    // Rule 1: a cut line names its clip in its tag and as its voice, the same id.
    if (cut !== undefined && line.voice !== cut) {
      problems.add(`${at}: cut ${cut}, voice ${line.voice ?? 'none'}`);
    }
    if (line.voice !== undefined && cut === undefined) {
      problems.add(`${at}: voice ${line.voice} without the tag "// cut: ${line.voice}"`);
    }
    // Rule 2: each id names a clip that says exactly the line's words.
    for (const id of new Set([cut, line.voice])) {
      if (id === undefined) continue;
      const clip = clips[id];
      if (!clip) problems.add(`${at}: ${id} is not in VOICE_CLIPS`);
      else if (clip.text !== line.text) problems.add(`${at}: ${id} says "${clip.text}"`);
    }
    // Rule 3: beside cut lines his only other words are fillers; nothing invented, nothing bare.
    if (cutIn && cut === undefined && tag?.kind !== 'filler') {
      problems.add(`${at}: neither cut nor filler beside cut lines`);
    }
  }
  return [...problems];
}

/** Gigi's voiced lines outside the kick-off: his yes covers words of that talk only. */
function voicedElsewhere(talks: readonly TalkDef[]): string[] {
  return talks
    .filter((talk) => talk.id !== 'kickoff')
    .flatMap((talk) =>
      allLines(talk)
        .filter((line) => line.speaker === GIGI && line.voice !== undefined)
        .map((line) => `${talk.id}: "${line.text}" has voice ${line.voice}`),
    );
}

describe("Gigi's tags and his voice", () => {
  it('agree in the kick-off, and no other talk gives him a voice', () => {
    const lines = allLines(KICKOFF).filter((line) => line.speaker === GIGI);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter((line) => !line.voice)).toEqual([]);
    expect(voiceTagProblems(KICKOFF, VOICE_CLIPS)).toEqual([]);
    expect(voicedElsewhere(TALK_ORDER.map((id) => TALKS[id]))).toEqual([]);
  });
});

/** A line of a made-up deck and the tag in the comment right above it (none for the room). */
interface Entry {
  tag?: string;
  line: LineBeat;
}

/**
 * The deck block of a made-up kick-off: one row per tag and per line, in the helpers
 * scripts/deck2ts.mjs writes into gigi.data.ts (a voiced line as `cut`, a filler as `fill`).
 */
function rowsOf(entries: readonly Entry[]): string[] {
  const row = ({ tag, line }: Entry): string[] => {
    const text = JSON.stringify(line.text);
    const speaker = line.speaker === GIGI ? 'G' : JSON.stringify(line.speaker);
    const call =
      line.voice !== undefined
        ? `cut(${JSON.stringify(line.voice)}, ${text})`
        : line.speaker === GIGI && tag === FILLER_TAG
          ? `fill(${text})`
          : `say(${speaker}, ${text})`;
    return [...(tag ? [tag] : []), `${call},`];
  };
  return ['// deck:start', ...entries.flatMap(row), '// deck:end'].map((r) => `      ${r}`);
}

/** A made-up kick-off: one slide, a choice card whose answers say one line each, a skip card. */
function madeUp(
  slide: Entry[],
  answers: Entry[] = [],
  best: Entry[] = [],
): { talk: TalkDef; rows: string[] } {
  const card: Beat = {
    choice: {
      prompt: 'Who keeps your keys?',
      options: answers.map(({ line }, i) => ({ label: `answer ${i + 1}`, beats: [line] })),
      autoAfterS: 20,
      autoPick: 0,
    },
  };
  const beats: Beat[] = [...slide.map(({ line }) => line), ...(answers.length ? [card] : [])];
  const talk: TalkDef = {
    ...KICKOFF,
    slides: [{ screen: KICKOFF.slides[0].screen, beats }],
    best: best.map(({ line }) => line),
  };
  return { talk, rows: rowsOf([...slide, ...answers, ...best]) };
}

describe("the voice checks on Gigi's tags, on made-up decks", () => {
  const steal = 'In short, you shall not steal.';
  const separation = 'Bitcoin is about the separation of money and state.';
  const CLIPS: Clips = {
    'gigi-not-steal': { text: steal },
    'gigi-separation': { text: separation },
  };
  const cut = (id: string): string => `// cut: ${id}`;
  const gigi = (text: string, voice?: string): LineBeat =>
    voice === undefined ? { speaker: GIGI, text } : { speaker: GIGI, text, voice };
  const room: Entry = { line: { speaker: 'Jin', text: 'Coffee is self-serve.' } };
  const cutSteal: Entry = { tag: cut('gigi-not-steal'), line: gigi(steal, 'gigi-not-steal') };
  const cutSeparation: Entry = {
    tag: cut('gigi-separation'),
    line: gigi(separation, 'gigi-separation'),
  };
  const filler: Entry = { tag: FILLER_TAG, line: gigi('Good morning, everyone.') };
  const problems = (deck: { talk: TalkDef; rows: string[] }): string[] =>
    voiceTagProblems(deck.talk, CLIPS, deck.rows);

  it('pass when tags, voices and clips agree: slide, answers and skip card', () => {
    const deck = madeUp(
      [cutSteal, room, filler],
      [cutSeparation, { line: { speaker: 'Franchovy', text: 'A bank holds a promise.' } }],
      [cutSeparation, cutSteal],
    );
    // The reader found every tag: a voiced line without its tag would be reported.
    expect(gigiTags(deck.talk, deck.rows).get(steal)).toEqual({
      kind: 'cut',
      clip: 'gigi-not-steal',
    });
    expect(problems(deck)).toEqual([]);
  });

  it('rule 1 bites: a cut line without its voice, a voice without its tag, two ids', () => {
    const silent = { tag: cut('gigi-not-steal'), line: gigi(steal) };
    expect(problems(madeUp([silent]))).toEqual([`"${steal}": cut gigi-not-steal, voice none`]);
    // The skip card repeats a cut line, but without its voice.
    expect(problems(madeUp([cutSteal], [], [silent]))).toEqual([
      `"${steal}": cut gigi-not-steal, voice none`,
    ]);
    // A filler never speaks: a voice needs the cut tag.
    const speaking = { tag: FILLER_TAG, line: gigi(separation, 'gigi-separation') };
    expect(problems(madeUp([cutSteal, speaking]))).toEqual([
      `"${separation}": voice gigi-separation without the tag "// cut: gigi-separation"`,
    ]);
    const crossed = { tag: cut('gigi-separation'), line: gigi(steal, 'gigi-not-steal') };
    expect(problems(madeUp([crossed]))).toEqual([
      `"${steal}": cut gigi-separation, voice gigi-not-steal`,
      `"${steal}": gigi-separation says "${separation}"`,
    ]);
  });

  it('rule 2 bites: an id with no clip, a rewritten line, also in an answer', () => {
    const inflate = 'You shall not inflate.';
    const unknown = { tag: cut('gigi-moral-code'), line: gigi(inflate, 'gigi-moral-code') };
    expect(problems(madeUp([cutSteal, unknown]))).toEqual([
      `"${inflate}": gigi-moral-code is not in VOICE_CLIPS`,
    ]);
    const rewritten = 'Bitcoin separates money and state.';
    const answer = { tag: cut('gigi-separation'), line: gigi(rewritten, 'gigi-separation') };
    expect(problems(madeUp([cutSteal], [answer, room]))).toEqual([
      `"${rewritten}": gigi-separation says "${separation}"`,
    ]);
  });

  it('rule 3 bites: beside a cut line, an untagged or an invented Gigi line', () => {
    const bare = { line: gigi('Welcome to the annex.') };
    const invented = { tag: RELEASE_TAG, line: gigi('I made this line up.') };
    expect(problems(madeUp([cutSteal, room, bare], [invented, room], [filler]))).toEqual([
      '"Welcome to the annex.": neither cut nor filler beside cut lines',
      '"I made this line up.": neither cut nor filler beside cut lines',
    ]);
    // A deck without a cut line, like the placeholder before the Riga deck: there rule 3 waits.
    expect(problems(madeUp([room, bare], [invented], [filler]))).toEqual([]);
  });

  it('no voice outside the kick-off: a voiced Gigi line in another talk bites', () => {
    const pitch: TalkDef = {
      ...TALKS.pitch,
      slides: [{ screen: TALKS.pitch.slides[0].screen, beats: [gigi(steal, 'gigi-not-steal')] }],
      best: [],
    };
    expect(voicedElsewhere([KICKOFF, pitch])).toEqual([
      `pitch: "${steal}" has voice gigi-not-steal`,
    ]);
  });
});
