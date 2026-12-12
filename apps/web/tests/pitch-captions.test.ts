import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { captionAt } from '../src/talks/captions';
import { TALKS } from '../src/talks/talks.data';

/**
 * Captions of Mapsky's recorded pitch (compliance F09): every word heard shows in the subtitle
 * box while R plays, and docs/MAPSKY.md keeps the same script. The times fit the pinned file
 * (tests/pitch-pin.test.ts); a re-render fails the hash here too, until its captions are timed
 * again by ear and by measure.
 */

const PITCH = fileURLToPath(new URL('../src/talks/wepeace-pitch.ogg', import.meta.url));
const PITCH_SHA256 = '117c628fadf1c00c9975d3e74d801beb11b24948526ac35a724af839d6f33ecd';
const MAPSKY_MD = fileURLToPath(new URL('../../../docs/MAPSKY.md', import.meta.url));

/**
 * Speech in the pinned file in seconds, one span per sentence: ffmpeg silencedetect, noise -40 dB,
 * at least 0.12 s of silence (2026-12-11).
 */
const SPEECH: readonly (readonly [number, number])[] = [
  [0.225, 2.297],
  [2.769, 5.028],
  [5.563, 7.146],
  [7.677, 8.168],
  [8.638, 10.381],
  [11.02, 12.039],
  [12.499, 14.284],
  [14.779, 16.663],
  [17.318, 18.222],
  [18.663, 19.795],
  [20.252, 22.132],
  [22.753, 25.491],
  [25.918, 26.719],
  [27.197, 27.99],
];

/** Length of an Ogg Opus file in seconds: the last page's granule position less the pre-skip. */
function oggSeconds(bytes: Buffer): number {
  const granule = bytes.readBigUInt64LE(bytes.lastIndexOf('OggS') + 6);
  const preSkip = bytes.readUInt16LE(bytes.indexOf('OpusHead') + 10);
  return Number(granule - BigInt(preSkip)) / 48_000;
}

/** Sentences of a caption: each ends in . ? or ! before a space or the end. */
const sentences = (text: string): number => (text.match(/[.?!](?=\s|$)/g) ?? []).length;

const audio = TALKS.pitch.audio;
const captions = audio?.captions ?? [];

describe("the pitch's captions", () => {
  it('are timed on the pinned file: in order, back to back, inside its length', () => {
    const bytes = readFileSync(PITCH);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(PITCH_SHA256);
    const lengthS = oggSeconds(bytes);
    expect(lengthS).toBeCloseTo(28.3135, 3);
    expect(captions).toHaveLength(6);
    expect(captions[0].fromS).toBe(0);
    captions.forEach((caption, i) => {
      expect(caption.toS, caption.text).toBeGreaterThan(caption.fromS);
      if (i > 0) expect(caption.fromS, caption.text).toBe(captions[i - 1].toS);
    });
    const last = captions[captions.length - 1];
    expect(last.toS).toBeLessThanOrEqual(lengthS);
    expect(last.toS).toBeGreaterThanOrEqual(SPEECH[SPEECH.length - 1][1]);
  });

  it('hold every sentence heard, each inside the caption that says it', () => {
    const held = captions.map(
      (caption) =>
        SPEECH.filter(([start, end]) => start >= caption.fromS && end <= caption.toS).length,
    );
    expect(held).toEqual(captions.map((caption) => sentences(caption.text)));
    expect(held.reduce((sum, n) => sum + n, 0)).toBe(SPEECH.length);
  });

  it('show the caption heard at each moment, and none before or after', () => {
    for (const [start, end] of SPEECH) {
      const said = captionAt(captions, (start + end) / 2);
      expect(said, `${start} s`).not.toBeNull();
      expect(said?.fromS).toBeLessThanOrEqual(start);
      expect(said?.toS).toBeGreaterThanOrEqual(end);
    }
    expect(captionAt(captions, 0)).toBe(captions[0]);
    expect(captionAt(captions, captions[1].fromS)).toBe(captions[1]);
    expect(captionAt(captions, captions[1].fromS - 0.01)).toBe(captions[0]);
    expect(captionAt(captions, -0.5)).toBeNull();
    expect(captionAt(captions, captions[captions.length - 1].toS)).toBeNull();
    expect(captionAt([], 3)).toBeNull();
  });

  it('speak as Mapsky alone, in the house words', () => {
    expect(audio?.speakers).toEqual(['mapsky']);
    for (const caption of captions) {
      expect(caption.speaker).toBe('Mapsky');
      expect(caption.text.length, caption.text).toBeLessThanOrEqual(100);
      expect(caption.text).not.toMatch(/crypto(?!graph)|blockchain|\bgigi\b/i);
    }
  });

  it('are the script of docs/MAPSKY.md, word for word and in order', () => {
    const doc = readFileSync(MAPSKY_MD, 'utf8').replace(/\r\n/g, '\n');
    const section = doc.split('### Recorded pitch: script and captions\n')[1]?.split('\n## ')[0];
    expect(section, 'docs/MAPSKY.md has no "Recorded pitch" section').toBeDefined();
    const rows = [...(section ?? '').matchAll(/^\| (\d+\.\d) \| (.+) \|$/gm)].map((row) => [
      row[1],
      row[2],
    ]);
    expect(rows).toEqual(captions.map((caption) => [caption.fromS.toFixed(1), caption.text]));
  });
});
