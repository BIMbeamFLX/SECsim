/**
 * The soundtrack data (src/audio/soundtrack.data.ts, written by tools/assets/music.py) stays in
 * sync with the manifest tools/assets/music.json: every on-air track, the theme first and equal
 * to THEME, and never a held track.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SOUNDTRACK } from '../src/audio/soundtrack.data';
import { THEME } from '../src/audio/theme.data';
import { creditSections, parseCredits, releaseNote, SOUNDTRACK_NOTE } from '../src/ui/credits';

interface ManifestOutput {
  path: string;
  codec: string;
}

interface ManifestEntry {
  asset: string;
  title: string;
  artist: string;
  album: string;
  album_tracks: number;
  page_url: string;
  feed_guid: string;
  stream_url: string;
  duration_s: number;
  source_lufs: number;
  target_lufs: number;
  on_air: boolean;
  hold: string;
  weeks: number[];
  night: boolean;
  outputs: ManifestOutput[];
}

const MANIFEST = JSON.parse(
  readFileSync(join(__dirname, '../../../tools/assets/music.json'), 'utf8'),
) as ManifestEntry[];
const ON_AIR = MANIFEST.filter((entry) => entry.on_air);
const HELD = MANIFEST.filter((entry) => !entry.on_air);
const TYPES: Record<string, string> = {
  libopus: 'audio/ogg; codecs=opus',
  libmp3lame: 'audio/mpeg',
};

describe('soundtrack data', () => {
  it('lists every on-air track of the manifest in its order, the theme first', () => {
    expect(SOUNDTRACK.map((track) => track.id)).toEqual(ON_AIR.map((entry) => entry.asset));
    expect(SOUNDTRACK[0].id).toBe(THEME.id);
  });

  it('carries each track as the manifest pins it', () => {
    for (const [i, entry] of ON_AIR.entries()) {
      const track = SOUNDTRACK[i];
      expect(track.title, entry.asset).toBe(entry.title);
      expect(track.artist, entry.asset).toBe(entry.artist);
      expect(track.album, entry.asset).toBe(entry.album);
      expect(track.pageUrl, entry.asset).toBe(entry.page_url);
      expect(track.streamUrl, entry.asset).toBe(entry.stream_url);
      expect(track.durationS, entry.asset).toBe(entry.duration_s);
      // WEB5 FM's week and night playlists come from the manifest, the one source (music.json).
      expect(track.weeks, entry.asset).toEqual(entry.weeks);
      expect(track.night, entry.asset).toBe(entry.night);
      const gain = Math.round((entry.target_lufs - entry.source_lufs) * 10) / 10;
      expect(track.streamGainDb, entry.asset).toBeCloseTo(gain, 6);
      expect(track.fallback, entry.asset).toEqual(
        entry.outputs.map((out) => ({
          path: out.path.replace(/^apps\/web\/public\//, ''),
          type: TYPES[out.codec],
        })),
      );
    }
  });

  it('streams every track through OP3 with its album feed guid', () => {
    for (const [i, entry] of ON_AIR.entries()) {
      expect(SOUNDTRACK[i].streamUrl.startsWith(`https://op3.dev/e,pg=${entry.feed_guid}/`)).toBe(
        true,
      );
      // A track page by id, or by naddr (bech32) where the feed's item guid is not the id.
      expect(SOUNDTRACK[i].pageUrl).toMatch(
        /^https:\/\/wavlake\.com\/track\/(?:[0-9a-f-]{36}|naddr1[02-9ac-hj-np-z]+)$/,
      );
    }
  });

  it('keeps the theme exactly as THEME plays it in the intro and the pause menu', () => {
    const [theme] = SOUNDTRACK;
    expect({
      id: theme.id,
      title: theme.title,
      artist: theme.artist,
      album: theme.album,
      pageUrl: theme.pageUrl,
      streamUrl: theme.streamUrl,
      fallback: theme.fallback,
      durationS: theme.durationS,
      streamGainDb: theme.streamGainDb,
    }).toEqual({
      id: THEME.id,
      title: THEME.title,
      artist: THEME.artist,
      album: THEME.album,
      pageUrl: THEME.pageUrl,
      streamUrl: THEME.streamUrl,
      fallback: THEME.fallback,
      durationS: THEME.durationS,
      streamGainDb: THEME.streamGainDb,
    });
  });

  it('never carries a held track, by id, title or page', () => {
    const text = readFileSync(join(__dirname, '../src/audio/soundtrack.data.ts'), 'utf8');
    for (const entry of HELD) {
      expect(entry.hold.trim(), entry.asset).not.toBe('');
      expect(entry.outputs, entry.asset).toEqual([]);
      expect(text.includes(entry.asset), entry.asset).toBe(false);
      expect(text.includes(entry.title), entry.asset).toBe(false);
      expect(text.includes(entry.page_url), entry.asset).toBe(false);
    }
  });
});

describe('soundtrack credits', () => {
  const file = parseCredits(
    JSON.parse(readFileSync(join(__dirname, '../public/credits.json'), 'utf8')) as unknown,
  );
  if (!file) throw new Error('credits.json');
  const [music, soundtrack] = creditSections(file);

  it('show the theme under Music and every other on-air track under the soundtrack', () => {
    expect(music.heading).toBe('Music');
    expect(music.lines.map((line) => line.title)).toEqual([THEME.title]);
    expect(soundtrack.heading).toBe('Soundtrack: WEB5 FM');
    expect(soundtrack.intro).toBe(SOUNDTRACK_NOTE);
    expect(soundtrack.lines.map((line) => line.title)).toEqual(
      SOUNDTRACK.slice(1).map((track) => track.title),
    );
  });

  it('link every track to its Wavlake page to listen and support', () => {
    for (const [i, line] of [...music.lines, ...soundtrack.lines].entries()) {
      expect(line.author).toBe('Zazawowow');
      expect(line.support).toEqual({
        label: 'Listen and support on Wavlake',
        url: SOUNDTRACK[i].pageUrl,
      });
      expect(line.titleUrl).toBe(SOUNDTRACK[i].pageUrl);
    }
    for (const line of soundtrack.lines) {
      expect(line.note, line.title).toMatch(/^(A single|From the (album|single) .+)$/);
    }
  });

  it('call a one-track release a single, by its number of tracks, not its name alone', () => {
    const note = (title: string): string | undefined =>
      soundtrack.lines.find((line) => line.title === title)?.note;
    // Wavlake names the releases "Neo-morality" and "Who's Garden" (no question mark).
    expect(note('Neo-Morality')).toBe('A single');
    expect(note("Who's Garden?")).toBe('A single');
    // "The Antonym" is the one release of two tracks; both were held on 2026-12-10.
    const antonym = { title: 'Death is a Gift', album: 'The Antonym', album_tracks: 2 };
    expect(releaseNote(antonym)).toBe('From the album The Antonym');
    for (const entry of ON_AIR.slice(1)) {
      const single = entry.album_tracks === 1;
      expect(note(entry.title)?.startsWith('From the album'), entry.asset).toBe(!single);
    }
    // "Follow The Thread" is the only track of the release "Same Hands".
    const sameHands = { title: 'Follow The Thread', album: 'Same Hands', album_tracks: 1 };
    expect(releaseNote(sameHands)).toBe('From the single Same Hands');
    expect(releaseNote({ ...sameHands, album_tracks: 2 })).toBe('From the album Same Hands');
    expect(releaseNote({ title: 'Neo-Morality', album: 'Neo-morality' })).toBe('A single');
  });

  it('never credit a held track', () => {
    const titles = file.assets.map((asset) => asset.title);
    for (const entry of HELD) expect(titles).not.toContain(entry.title);
  });

  // F27: merging the soundtrack with Gigi's kick-off conflicted in creditSections; a resolution
  // that keeps one side's group would drop the other's credits without a type error.
  it('keep the texts group next to the soundtrack: every text and every on-air track, once', () => {
    const sections = creditSections(file);
    const texts = file.assets.filter((asset) => asset.kind === 'text').map((asset) => asset.title);
    expect(texts.length).toBeGreaterThan(0);
    const group = sections.find((section) => section.lines.some((l) => texts.includes(l.title)));
    expect(group?.heading).toMatch(/^Texts/);
    expect(group?.lines.map((line) => line.title)).toEqual(texts);
    const shown = sections.flatMap((section) => section.lines.map((line) => line.title));
    for (const title of [...texts, ...ON_AIR.map((entry) => entry.title)]) {
      expect(shown.filter((item) => item === title), title).toHaveLength(1);
    }
    expect(sections.slice(0, 2).map((section) => section.heading)).toEqual([
      'Music',
      'Soundtrack: WEB5 FM',
    ]);
  });
});
