#!/usr/bin/env node
/**
 * deck2ts.mjs: write a talk deck (JSON) into the generated block of a SECsim talk data file.
 * Node 24, no dependencies. The content team writes the deck; this script is the one way it
 * enters the game, so the block is regenerated, never edited by hand.
 *
 * Usage (from the repo root)
 *   node apps/web/scripts/deck2ts.mjs <deck.json>                  print the block to stdout
 *   node apps/web/scripts/deck2ts.mjs <deck.json> <talk.data.ts>   replace the block in that file
 *   The deck path "-" reads the deck from stdin. --voice <voice.json> checks the cut lines
 *   against that manifest instead of the repo's tools/assets/voice.json: a dry run of a deck
 *   whose clips have not come in yet.
 *
 * Gigi's kick-off, then the gates:
 *   node apps/web/scripts/deck2ts.mjs <deck-final.json> apps/web/src/talks/gigi.data.ts
 *   pnpm -r typecheck && pnpm test
 *
 * The block runs from the line comment "// deck:start" to the line comment "// deck:end", both
 * included (each must appear once as a line comment; the words in prose do not count);
 * everything else in the file (header, imports, the TalkDef, the stage spot) stays.
 * It defines TITLE, CARD, SLIDES and BEST, and the helpers it uses (G, say, cut, fill, stage);
 * the file's TalkDef reads them, and the file imports the types LineBeat and SlideDef.
 *
 * Deck shape
 *   { title, card,
 *     slides: [{ screen: { title, sub?, art }, beats: [beat | card], builder? }],
 *     best: [beat],              exactly three lines, for the skip card
 *     notes?, stats?, art_briefs? }   ignored here
 *   beat:    { speaker: string | null, text, released?, voice?, filler?, needsRelease?, quote?,
 *              source?, screen? }
 *            speaker null is a stage direction; screen swaps the projector from this beat
 *   card:    { choice: { prompt, options: [{ label, beats: [beat] }], autoAfterS, autoPick,
 *              picker? } }
 *   builder: { text, confidence: 'high' | 'medium', source? }
 *
 * Gigi's lines (CLAUDE.md "Gigi's release"; tests/gigi-lines.ts reads the tags). Each one is
 *   a cut:    released "original-talk" and voice "<clip id>" of tools/assets/voice.json: his own
 *             words, played as that clip of his reading. "// cut: <clip id>" stands above
 *             cut('<clip id>', '<text>'), or above an object whose voice: row follows its text:
 *             row (the tag reader climbs from the text over "{" and speaker: rows only);
 *   a filler: released "filler" and filler true, no voice: connective tissue, text only.
 *             "// filler: Gigi checks it in the beta" stands above fill('<text>');
 *   or, only in a deck with no cut, his words outside the talk: needsRelease true, no released,
 *             no voice. "// needs Gigi's release" stands above say(G, '<text>'). Beside cut
 *             lines such a line fails, as tests/gigi-voice.test.ts has it.
 * `released` and `filler` stay in the deck: the tag carries the kind, LineBeat only the voice.
 * Another speaker's line flagged needsRelease gets "// needs Gigi's release" too; a line flagged
 * quote gets "// quote: <source>". A tag stands right above its line, above the "{" of a line
 * written as an object (a projector swap, or a line too long for one row of 100 characters).
 * A card's picker becomes a comment: who answers when nobody does. Builder notes keep their
 * source (Builder.source, shown under the note).
 *
 * Checks (exit 1): slides and beats present; every spoken line, title, prompt and label at most
 * 100 characters; 1 to 3 options per card, autoPick inside them, autoAfterS above 0; exactly
 * three best lines; confidence high or medium; a screen only on a slide's own beats (the
 * projector never shows one on an answer or the skip card). Gigi's lines, on slides, answers
 * and the skip card alike: released "original-talk" or "filler" (filler true exactly for a
 * filler), or in a deck with no cut needsRelease without voice; a cut names its clip as voice
 * (kebab case); a filler has no voice and at most 60 characters; at most 12 fillers, at most 2
 * in a row on any path through the cards (his lines only: the room's lines do not break a run,
 * as tests/gigi-lines.ts counts); no other speaker has a voice. The words themselves (the
 * signed-off fillers, names, timing) are the content team's validator's and the repo tests' job.
 * Warnings (stderr): a cut whose clip the voice manifest (tools/assets/voice.json or --voice)
 * lacks or words differently; art ids not in ArtId (types.ts) or without an SVG (art.ts) next to
 * the target file. A --voice file that does not exist is an error.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const MAX = 100;
const GIGI = 'Gigi';
const START = 'deck:start';
const END = 'deck:end';
/** Gigi's released kinds: a cut of his original talk, or a filler. */
const CUT = 'original-talk';
const FILLER = 'filler';
/** Fillers in the kick-off: the most, the most in a row on a path, the longest. */
const MAX_FILLERS = 12;
const MAX_FILLER_RUN = 2;
const MAX_FILLER_CHARS = 60;
/** A clip id as tools/assets/voice.json writes it and the cut tag carries it. */
const CLIP_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FILLER_TAG = '// filler: Gigi checks it in the beta';
const RELEASE_TAG = "// needs Gigi's release";
/** The note above the deck's lines: the tags they carry. */
const TAG_NOTE = [
  '// Each line by G (Gigi) has its tag right above it (tests/gigi-lines.ts): a cut of his',
  '// talk, voiced by that clip of his reading, or a filler, text only. Answers and skip card',
  '// included.',
];
/** The note for a deck with no cut, where his lines may need his release. */
const TAG_NOTE_UNRELEASED = [
  '// Each line by G (Gigi) has its tag right above it (tests/gigi-lines.ts): a filler, or',
  '// his words outside the talk that need his release; both text only. Answers and skip card',
  '// included.',
];

/** The voice manifest of the repo this script sits in: its clips say the cut lines. */
const MANIFEST = new URL('../../../tools/assets/voice.json', import.meta.url);

const errors = [];
const warnings = [];
/** The helpers the block calls, so it defines only those. */
const used = { G: false, say: false, cut: false, fill: false, stage: false };
/** Every cut line with its clip, checked against the manifest at the end. */
const cuts = [];
/** Where his lines that need his release stand: allowed only in a deck with no cut. */
const unreleased = [];

function fail(message) {
  errors.push(message);
}

/** A TypeScript string literal: single quotes, double quotes when the text has an apostrophe. */
function lit(text) {
  const body = String(text)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
  if (body.includes("'") && !body.includes('"')) return `"${body}"`;
  return `'${body.replace(/'/g, "\\'")}'`;
}

const pad = (depth) => '  '.repeat(depth);

function checkLength(where, text) {
  if (typeof text !== 'string' || text.length === 0) fail(`${where}: empty text`);
  else if (text.length > MAX) fail(`${where}: ${text.length} characters (max ${MAX}): ${text}`);
}

function speakerExpr(speaker) {
  if (speaker === GIGI) {
    used.G = true;
    return 'G';
  }
  return lit(speaker);
}

/** True for a card beat. */
const isCard = (beat) => Boolean(beat) && typeof beat === 'object' && 'choice' in beat;

/** True for one of Gigi's lines. */
const isGigi = (beat) => Boolean(beat) && typeof beat === 'object' && beat.speaker === GIGI;

/** The clip a Gigi line plays: its voice if it is a cut of his talk; undefined otherwise. */
const voiceOf = (beat) => (isGigi(beat) && beat.released === CUT ? beat.voice : undefined);

/**
 * The tag of a Gigi line after its checks: a cut, a filler or (a deck with no cut decides at the
 * end) a line that needs his release; nothing when it breaks a rule.
 */
function gigiTag(beat, where) {
  if ((beat.filler === true) !== (beat.released === FILLER)) {
    fail(`${where}: a filler has filler true and released "${FILLER}", and only a filler`);
  }
  if (beat.released === CUT) {
    if (typeof beat.voice === 'string' && CLIP_ID.test(beat.voice)) {
      cuts.push({ where, voice: beat.voice, text: beat.text });
      return `// cut: ${beat.voice}`;
    }
    fail(`${where}: a cut of his talk names its clip as voice (kebab case), not ${beat.voice}`);
    return null;
  }
  if (beat.released === FILLER) {
    if (beat.voice !== undefined) fail(`${where}: a filler stays text, without voice`);
    const length = String(beat.text).length;
    if (length > MAX_FILLER_CHARS) {
      fail(`${where}: filler of ${length} characters (max ${MAX_FILLER_CHARS}): ${beat.text}`);
    }
    return FILLER_TAG;
  }
  if (beat.released === undefined && beat.needsRelease === true) {
    if (beat.voice !== undefined) fail(`${where}: a line that needs his release stays text`);
    unreleased.push(where);
    return RELEASE_TAG;
  }
  fail(
    `${where}: Gigi's line is released "${CUT}" or "${FILLER}" (or needsRelease in a deck ` +
      `with no cut), not ${beat.released}`,
  );
  return null;
}

/** Comment lines that go right above a beat: its quote source and its tag. */
function beatTags(beat, where) {
  const out = [];
  if (beat.quote) {
    if (!beat.source) warnings.push(`${where}: quote without a source`);
    out.push(`// quote: ${beat.source ?? 'source missing'}`);
  }
  if (isGigi(beat)) {
    const tag = gigiTag(beat, where);
    if (tag) out.push(tag);
  } else {
    if (beat.voice !== undefined) fail(`${where}: only Gigi's cut lines have a voice`);
    if (beat.needsRelease) out.push(RELEASE_TAG);
  }
  return out;
}

/** Lines of a property `key: 'text',` at depth; long text breaks into ' +' chunks. */
function textProp(key, text, depth) {
  const one = `${pad(depth)}${key}: ${lit(text)},`;
  if (one.length <= MAX) return [one];
  const indent = pad(depth + 1);
  const room = MAX - indent.length - 4; // quotes and ' +'
  const words = String(text).split(' ');
  const chunks = [];
  let chunk = '';
  for (const word of words) {
    const next = chunk === '' ? word : `${chunk} ${word}`;
    if (next.length + 1 > room && chunk !== '') {
      chunks.push(`${chunk} `);
      chunk = word;
    } else chunk = next;
  }
  chunks.push(chunk);
  return [
    `${pad(depth)}${key}:`,
    ...chunks.map((part, i) => `${indent}${lit(part)}${i < chunks.length - 1 ? ' +' : ','}`),
  ];
}

function builderLines(builder, where, depth) {
  if (!builder) return [];
  // A Builder note is read, not spoken: no length limit, but never empty.
  if (typeof builder.text !== 'string' || builder.text === '') fail(`${where} builder: no text`);
  if (builder.confidence !== 'high' && builder.confidence !== 'medium') {
    fail(`${where} builder: confidence must be high or medium, not ${builder.confidence}`);
  }
  return [
    `${pad(depth)}builder: {`,
    ...textProp('text', builder.text, depth + 1),
    `${pad(depth + 1)}confidence: ${lit(builder.confidence)},`,
    ...(builder.source ? [`${pad(depth + 1)}source: ${lit(builder.source)},`] : []),
    `${pad(depth)}},`,
  ];
}

const arts = new Set();

function screenLines(screen, where, depth, key = 'screen') {
  if (!screen || typeof screen !== 'object') {
    fail(`${where}: screen missing`);
    return [];
  }
  checkLength(`${where} title`, screen.title);
  if (screen.sub !== undefined) checkLength(`${where} sub`, screen.sub);
  if (typeof screen.art !== 'string' || screen.art === '') fail(`${where}: art missing`);
  else arts.add(screen.art);
  const parts = [`title: ${lit(screen.title)}`];
  if (screen.sub !== undefined) parts.push(`sub: ${lit(screen.sub)}`);
  parts.push(`art: ${lit(screen.art)}`);
  const one = `${pad(depth)}${key}: { ${parts.join(', ')} },`;
  if (one.length <= MAX && !screen.builder) return [one];
  return [
    `${pad(depth)}${key}: {`,
    ...parts.map((part) => `${pad(depth + 1)}${part},`),
    ...builderLines(screen.builder, where, depth + 1),
    `${pad(depth)}},`,
  ];
}

/**
 * Lines of one line beat (with a trailing comma) at depth, its tags right above it. `slide` is
 * false for an answer and the skip card: the projector follows only the slide's own beats
 * (engine.ts screenOf), so a screen there would never show.
 */
function lineBeatLines(beat, where, depth, slide = true) {
  if (!beat || typeof beat !== 'object' || !('text' in beat)) {
    fail(`${where}: not a line beat`);
    return [];
  }
  if (!slide && beat.screen !== undefined) {
    fail(`${where}: a screen on an answer or the skip card never shows; put it on a slide beat`);
  }
  if (beat.speaker !== null && (typeof beat.speaker !== 'string' || beat.speaker === '')) {
    fail(`${where}: speaker must be a name or null`);
  }
  checkLength(where, beat.text);
  const tags = beatTags(beat, where).map((line) => `${pad(depth)}${line}`);
  const voice = voiceOf(beat);
  if (!beat.screen) {
    // One row: a cut names its clip first, right under its tag; a filler is fill(), the room say().
    const text = lit(beat.text);
    const [helper, call] =
      beat.speaker === null
        ? ['stage', `stage(${text})`]
        : voice !== undefined
          ? ['cut', `cut(${lit(voice)}, ${text})`]
          : isGigi(beat) && beat.released === FILLER
            ? ['fill', `fill(${text})`]
            : ['say', `say(${isGigi(beat) ? 'G' : lit(beat.speaker)}, ${text})`];
    const row = `${pad(depth)}${call},`;
    if (row.length <= MAX) {
      used[helper] = true;
      if (isGigi(beat)) used.G = true;
      return [...tags, row];
    }
  }
  // An object: a projector swap, like Mapsky's crash slide, or a line too long for one row. The
  // voice follows the text: the tag reader climbs from the text only over "{" and the speaker.
  const who = beat.speaker === null ? 'null' : speakerExpr(beat.speaker);
  return [
    ...tags,
    `${pad(depth)}{`,
    `${pad(depth + 1)}speaker: ${who},`,
    ...textProp('text', beat.text, depth + 1),
    ...(voice === undefined ? [] : [`${pad(depth + 1)}voice: ${lit(voice)},`]),
    ...(beat.screen ? screenLines(beat.screen, `${where} screen`, depth + 1) : []),
    `${pad(depth)}},`,
  ];
}

function choiceLines(card, where, depth) {
  const choice = card.choice;
  const options = Array.isArray(choice?.options) ? choice.options : [];
  checkLength(`${where} prompt`, choice?.prompt);
  if (options.length < 1 || options.length > 3) {
    fail(`${where}: ${options.length} options (1 to 3)`);
  }
  const pick = choice?.autoPick;
  if (!Number.isInteger(pick) || pick < 0 || pick >= options.length) {
    fail(`${where}: autoPick ${pick} is not an option`);
  }
  if (!(typeof choice?.autoAfterS === 'number' && choice.autoAfterS > 0)) {
    fail(`${where}: autoAfterS must be above 0`);
  }
  const out = [`${pad(depth)}{`];
  const picked = options[choice?.autoPick]?.label;
  if (choice?.picker && picked !== undefined) {
    const who = `${choice.picker} picks "${picked}"`;
    out.push(`${pad(depth + 1)}// Nobody answers for ${choice.autoAfterS} s: ${who}.`);
  }
  out.push(`${pad(depth + 1)}choice: {`, ...textProp('prompt', choice?.prompt ?? '', depth + 2));
  out.push(`${pad(depth + 2)}options: [`);
  options.forEach((option, i) => {
    const at = `${where} option ${i + 1}`;
    checkLength(`${at} label`, option.label);
    const beats = Array.isArray(option.beats) ? option.beats : [];
    if (beats.length === 0) fail(`${at}: no beats`);
    const inner = beats.flatMap((beat, j) =>
      lineBeatLines(beat, `${at} beat ${j + 1}`, depth + 5, false),
    );
    const only = inner.length === 1 && !inner[0].trimStart().startsWith('//');
    const row = only ? inner[0].trim().replace(/,$/, '') : '';
    const label = lit(option.label);
    const compact = only ? `${pad(depth + 3)}{ label: ${label}, beats: [${row}] },` : null;
    if (compact && compact.length <= MAX) {
      out.push(compact);
      return;
    }
    out.push(
      `${pad(depth + 3)}{`,
      ...textProp('label', option.label, depth + 4),
      `${pad(depth + 4)}beats: [`,
      ...inner,
      `${pad(depth + 4)}],`,
      `${pad(depth + 3)}},`,
    );
  });
  out.push(
    `${pad(depth + 2)}],`,
    `${pad(depth + 2)}autoAfterS: ${choice?.autoAfterS},`,
    `${pad(depth + 2)}autoPick: ${choice?.autoPick},`,
    `${pad(depth + 1)}},`,
    `${pad(depth)}},`,
  );
  return out;
}

function beatLines(beat, where, depth) {
  return isCard(beat) ? choiceLines(beat, where, depth) : lineBeatLines(beat, where, depth);
}

/**
 * Gigi's fillers: how many the deck holds (slides, every answer, the skip card) and the most in
 * a row on any path through the cards. A run counts his lines only: a cut ends it, the room's
 * lines and stage directions leave it, a card goes on into each answer.
 */
function fillerCounts(slides, best) {
  let count = 0;
  let inARow = 0;
  /** The run lengths possible after the beats, from those possible before them. */
  const walk = (beats, before) =>
    beats.reduce((runs, beat) => {
      if (isCard(beat)) {
        const options = Array.isArray(beat.choice?.options) ? beat.choice.options : [];
        const beatsOf = (option) => (Array.isArray(option?.beats) ? option.beats : []);
        return new Set(options.flatMap((option) => [...walk(beatsOf(option), runs)]));
      }
      if (!isGigi(beat)) return runs;
      if (beat.released !== FILLER) return new Set([0]);
      count += 1;
      const after = new Set([...runs].map((run) => run + 1));
      inARow = Math.max(inARow, ...after);
      return after;
    }, before);
  const beatsOf = (slide) => (Array.isArray(slide?.beats) ? slide.beats : []);
  slides.reduce((runs, slide) => walk(beatsOf(slide), runs), new Set([0]));
  walk(best, new Set([0]));
  return { count, inARow };
}

/** The block, marker lines included, as lines without line ends. */
function generate(deck, deckName) {
  const slides = Array.isArray(deck.slides) ? deck.slides : [];
  if (slides.length === 0) fail('deck: no slides');
  checkLength('deck title', deck.title);
  checkLength('deck card', deck.card);
  const best = Array.isArray(deck.best) ? deck.best : [];
  if (best.length !== 3) fail(`deck: ${best.length} best lines (the skip card shows exactly 3)`);

  const body = ['const SLIDES: SlideDef[] = ['];
  slides.forEach((slide, i) => {
    const where = `slide ${i + 1}`;
    const beats = Array.isArray(slide.beats) ? slide.beats : [];
    if (beats.length === 0) fail(`${where}: no beats`);
    body.push(
      `${pad(1)}{`,
      ...screenLines(slide.screen, where, 2),
      `${pad(2)}beats: [`,
      ...beats.flatMap((beat, j) => beatLines(beat, `${where} beat ${j + 1}`, 3)),
      `${pad(2)}],`,
      ...builderLines(slide.builder, where, 2),
      `${pad(1)}},`,
    );
  });
  body.push('];', '', '/** The skip card: the three best lines. */', 'const BEST: LineBeat[] = [');
  best.forEach((beat, i) => body.push(...lineBeatLines(beat, `best ${i + 1}`, 1, false)));
  body.push('];');

  const fillers = fillerCounts(slides, best);
  if (fillers.count > MAX_FILLERS) fail(`deck: ${fillers.count} fillers (max ${MAX_FILLERS})`);
  if (fillers.inARow > MAX_FILLER_RUN) {
    fail(`deck: ${fillers.inARow} fillers in a row on a path (max ${MAX_FILLER_RUN})`);
  }
  // Once his own words speak, he says nothing else but fillers (CLAUDE.md "Gigi's release").
  if (cuts.length > 0) {
    for (const where of unreleased) {
      fail(`${where}: beside his cut lines a Gigi line is a cut or a filler, not needsRelease`);
    }
  }

  const helpers = [];
  if (used.G) helpers.push(`const G = ${lit(GIGI)};`);
  if (used.say) {
    helpers.push('const say = (speaker: string, text: string): LineBeat => ({ speaker, text });');
  }
  if (used.cut) {
    helpers.push(
      "// Gigi's own words, played as that clip of his reading.",
      'const cut = (voice: string, text: string): LineBeat => ({ speaker: G, text, voice });',
    );
  }
  if (used.fill) {
    helpers.push(
      '// A filler: text only; Gigi checks it in the beta.',
      'const fill = (text: string): LineBeat => ({ speaker: G, text });',
    );
  }
  if (used.stage) {
    helpers.push('const stage = (text: string): LineBeat => ({ speaker: null, text });');
  }

  return [
    `// ${START} · generated from ${deckName} by scripts/deck2ts.mjs; never edit it by hand.`,
    `const TITLE = ${lit(deck.title)};`,
    `const CARD = ${lit(deck.card)};`,
    ...helpers,
    '',
    ...(unreleased.length === 0 ? TAG_NOTE : TAG_NOTE_UNRELEASED),
    ...body,
    `// ${END}`,
  ];
}

/** Warn about cuts the voice manifest (path, shown as name) lacks or words differently. */
function checkClips(path, name) {
  if (cuts.length === 0 || !existsSync(path)) return;
  const manifest = JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''));
  const clips = new Map((manifest.clips ?? []).map((clip) => [clip.clip, clip.text]));
  for (const { where, voice, text } of cuts) {
    if (!clips.has(voice)) {
      warnings.push(`${where}: clip ${voice} is not in ${name}`);
    } else if (clips.get(voice) !== text) {
      warnings.push(`${where}: clip ${voice} says "${clips.get(voice)}", the line "${text}"`);
    }
  }
}

/** Warn about art ids the target's ArtId union or art.ts does not know yet. */
function checkArts(target) {
  const dir = dirname(target);
  const types = join(dir, 'types.ts');
  const art = join(dir, 'art.ts');
  if (existsSync(types)) {
    // Comments first: an apostrophe in one ("Gigi's") would pair the quotes wrongly.
    const code = readFileSync(types, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    const union = /export type ArtId =([\s\S]*?);/.exec(code)?.[1] ?? '';
    const known = new Set([...union.matchAll(/'([^']+)'/g)].map((m) => m[1]));
    for (const id of arts) {
      if (!known.has(id)) warnings.push(`art '${id}' is not in ArtId (${types}): add it there`);
    }
  }
  if (existsSync(art)) {
    const source = readFileSync(art, 'utf8');
    for (const id of arts) {
      if (!source.includes(`'${id}'`)) warnings.push(`art '${id}' has no SVG in ${art}: draw one`);
    }
  }
}

function main() {
  const args = process.argv.slice(2);
  const flag = args.indexOf('--voice');
  const voice = flag === -1 ? null : (args.splice(flag, 2)[1] ?? '');
  const [deckPath, target] = args;
  if (!deckPath || deckPath === '-h' || deckPath === '--help' || voice === '') {
    process.stderr.write(
      'usage: node deck2ts.mjs <deck.json | -> [<talk.data.ts>] [--voice <voice.json>]\n',
    );
    process.exit(deckPath === '-h' || deckPath === '--help' ? 0 : 2);
  }
  if (voice !== null && !existsSync(voice)) fail(`--voice ${voice}: no such file`);
  const fromStdin = deckPath === '-';
  const deck = JSON.parse(readFileSync(fromStdin ? 0 : deckPath, 'utf8').replace(/^\uFEFF/, ''));
  const block = generate(deck, fromStdin ? 'stdin' : basename(deckPath));
  if (voice === null) checkClips(MANIFEST, 'tools/assets/voice.json');
  else checkClips(voice, voice);
  if (target) checkArts(target);
  for (const warning of warnings) process.stderr.write(`warning: ${warning}\n`);
  if (errors.length > 0) {
    for (const error of errors) process.stderr.write(`error: ${error}\n`);
    process.exit(1);
  }

  const beats = (deck.slides ?? []).flatMap((slide) => slide.beats ?? []);
  const cards = beats.filter(isCard).length;
  const summary =
    `${deck.slides.length} slides, ${beats.length - cards} line beats on the slides, ` +
    `${cards} choice cards, ${arts.size} art ids\n`;

  if (!target) {
    process.stdout.write(`${block.join('\n')}\n`);
    process.stderr.write(summary);
    return;
  }
  const source = readFileSync(target, 'utf8');
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const fileLines = source.split(/\r?\n/);
  // Only a line comment that starts with the marker counts, never the words in prose.
  const marks = (marker) =>
    fileLines.flatMap((line, i) => (line.trimStart().startsWith(`// ${marker}`) ? [i] : []));
  const starts = marks(START);
  const ends = marks(END);
  if (starts.length !== 1 || ends.length !== 1 || ends[0] < starts[0]) {
    process.stderr.write(
      `error: ${target} needs one "// ${START}" line and one "// ${END}" line after it ` +
        `(found ${starts.length} and ${ends.length})\n`,
    );
    process.exit(1);
  }
  const [from] = starts;
  const [to] = ends;
  const next = [...fileLines.slice(0, from), ...block, ...fileLines.slice(to + 1)].join(eol);
  writeFileSync(target, next, 'utf8');
  process.stderr.write(`wrote ${target}: ${summary}`);
}

main();
