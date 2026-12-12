import { describe, expect, it } from 'vitest';
import { gameClaims, readRadioOn, stepQuiet } from '../src/audio/radio';
import { RADIO } from '../src/audio/radio.data';
import {
  type Claim,
  type ClaimOwner,
  dbToGain,
  duckFactor,
  masterGain,
  pickFallback,
  readMusicSettings,
  themeSource,
  winningClaim,
  writeMusicSettings,
} from '../src/audio/theme';
import { MUSIC_KEYS, MUSIC_LEVELS, THEME } from '../src/audio/theme.data';
import { INTRO_SCORE } from '../src/cinematic/score';
import {
  cueIndexAt,
  cuesCrossed,
  needsSeek,
  placeholderMusic,
  SYNC_TOLERANCE_S,
  scoreAt,
  timeCues,
} from '../src/cinematic/engine/score';
import { buildTimeline } from '../src/cinematic/engine/timeline';
import { musicAt } from '../src/cinematic/engine/director';
import { INTRO_SHOTS } from '../src/cinematic/shots';
import { controlGroups, keyHints } from '../src/ui/controls';
import { HOWTO, HOWTO_IDS } from '../src/ui/howto.data';
import { creditSections, parseCredits } from '../src/ui/credits';

const timeline = buildTimeline(INTRO_SHOTS);
const cues = timeCues(timeline, INTRO_SCORE);
const start = (id: string): number => {
  const shot = timeline.shots.find((item) => item.id === id);
  if (!shot) throw new Error(id);
  return shot.startS;
};

function memory(values: Record<string, string> = {}): {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  values: Record<string, string>;
} {
  return {
    values,
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
  };
}

describe('theme data', () => {
  it('streams from Wavlake through the OP3 counter, with Opus and MP3 copies', () => {
    expect(THEME.streamUrl.startsWith('https://op3.dev/e,pg=')).toBe(true);
    expect(THEME.streamUrl).toContain('d12wklypp119aj.cloudfront.net/track/3504d80b');
    expect(THEME.pageUrl).toBe('https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9');
    expect(THEME.fallback.map((item) => item.path.split('.').pop())).toEqual(['ogg', 'mp3']);
    expect(THEME.streamGainDb).toBeCloseTo(-16 - -13.4, 5);
  });

  it('?theme=local plays only the copy', () => {
    expect(themeSource('?theme=local')).toBe('local');
    expect(themeSource('?intro=1')).toBe('stream');
  });

  it('picks the first copy the browser plays, below the asset base', () => {
    expect(pickFallback('https://cdn.example/', () => 'probably')).toBe(
      'https://cdn.example/assets/audio/theme/webfivefourthreetwoone.ogg',
    );
    const mp3Only = (type: string): string => (type === 'audio/mpeg' ? 'maybe' : '');
    expect(pickFallback('./x', mp3Only)).toBe('./x/assets/audio/theme/webfivefourthreetwoone.mp3');
    // No playable copy (and no stream): the player reports failed, the intro keeps its beat.
    expect(pickFallback('./', () => '')).toBeNull();
  });
});

describe('music settings', () => {
  it('default on at the default volume; stored values are clamped', () => {
    expect(readMusicSettings(null)).toEqual({ on: true, volume: MUSIC_LEVELS.volume });
    expect(readMusicSettings(memory({ [MUSIC_KEYS.on]: '0', [MUSIC_KEYS.volume]: '4' }))).toEqual(
      { on: false, volume: 1 },
    );
    expect(readMusicSettings(memory({ [MUSIC_KEYS.volume]: 'loud' })).volume).toBe(
      MUSIC_LEVELS.volume,
    );
  });

  it('round-trips through storage and survives a storage that throws', () => {
    const store = memory();
    expect(writeMusicSettings(store, { on: false, volume: 0.35 })).toBe(true);
    expect(readMusicSettings(store)).toEqual({ on: false, volume: 0.35 });
    const broken = {
      getItem(): string | null {
        throw new Error('blocked');
      },
      setItem(): void {
        throw new Error('blocked');
      },
    };
    expect(writeMusicSettings(broken, { on: true, volume: 1 })).toBe(false);
    expect(readMusicSettings(broken).on).toBe(true);
  });

  it('music off or the session mute silences the master; the volume scales it', () => {
    expect(masterGain({ on: true, volume: 0.6 }, false)).toBe(0.6);
    expect(masterGain({ on: false, volume: 0.6 }, false)).toBe(0);
    expect(masterGain({ on: true, volume: 0.6 }, true)).toBe(0);
    expect(dbToGain(-6)).toBeCloseTo(0.501, 3);
  });
});

describe('claims and ducking', () => {
  it('the intro wins over the menu, the menu over the radio', () => {
    const claims = new Map<ClaimOwner, Claim>([
      ['radio', { level: 0.7 }],
      ['menu', { level: 0.3 }],
    ]);
    expect(winningClaim(claims)?.owner).toBe('menu');
    claims.set('intro', { level: 0 });
    expect(winningClaim(claims)?.owner).toBe('intro');
    expect(winningClaim(new Map())).toBeNull();
  });

  it('speech holds the music down, a scene more, a sound effect dips it', () => {
    expect(duckFactor({ speech: false, sfx: false, scene: false })).toBe(1);
    expect(duckFactor({ speech: true, sfx: false, scene: false })).toBe(MUSIC_LEVELS.speechDuck);
    expect(duckFactor({ speech: false, sfx: true, scene: false })).toBe(MUSIC_LEVELS.sfxDuck);
    expect(duckFactor({ speech: true, sfx: true, scene: true })).toBe(MUSIC_LEVELS.sceneDuck);
  });
});

describe('intro score', () => {
  it('cues sit on known shots in timeline order', () => {
    expect(cues.length).toBe(INTRO_SCORE.length);
    for (let i = 1; i < cues.length; i += 1) {
      expect(cues[i].timeS).toBeGreaterThanOrEqual(cues[i - 1].timeS);
    }
    expect(() => timeCues(timeline, [{ shot: 'nope', level: 1, fadeS: 1, note: '' }])).toThrow();
  });

  it('starts muffled in the grey office, after the card', () => {
    const first = scoreAt(cues, start('s02') + 2, THEME.durationS);
    expect(first.trackS).toBeCloseTo(1.3, 5);
    expect(first.lowpassHz).toBeLessThan(1000);
    expect(scoreAt(cues, start('c00') + 3, THEME.durationS).trackS).toBeNull();
  });

  it('the drop of the track (98 s) lands on the bridge WHOOSH, filter open', () => {
    const bridge = scoreAt(cues, start('t10') + 1, THEME.durationS);
    expect(bridge.trackS).toBeCloseTo(98, 5);
    expect(bridge.lowpassHz).toBeNull();
    expect(bridge.level).toBeGreaterThan(0.9);
    // Played without holds, the office leads into the drop with no jump at all.
    const office = cues.find((cue) => cue.shot === 's02');
    const drop = cues.find((cue) => cue.shot === 't10');
    expect(office && drop).toBeTruthy();
    const nominal = (office?.trackS ?? 0) + (drop?.timeS ?? 0) - (office?.timeS ?? 0);
    expect(Math.abs(nominal - (drop?.trackS ?? 0))).toBeLessThan(SYNC_TOLERANCE_S);
  });

  it('is quiet for the zine, back at the window, on the final section at touchdown', () => {
    expect(scoreAt(cues, start('z2'), THEME.durationS).level).toBe(0);
    expect(scoreAt(cues, start('mg4') + 5, THEME.durationS).level).toBe(0);
    expect(scoreAt(cues, start('s14') + 1, THEME.durationS).level).toBeGreaterThan(0);
    expect(scoreAt(cues, start('s18'), THEME.durationS).trackS).toBeCloseTo(238, 5);
  });

  it('fades out before the end of the track and stays out at the arrival and handover', () => {
    const fade = cues[cues.length - 1];
    expect(fade.level).toBe(0);
    const trackAtFadeEnd = 238 + (fade.timeS + fade.fadeS - start('s18'));
    expect(trackAtFadeEnd).toBeLessThanOrEqual(THEME.durationS - 1);
    for (const id of ['s20', 's23', 's26b', 's27']) {
      expect(scoreAt(cues, start(id) + 1, THEME.durationS).level, id).toBe(0);
    }
  });

  it('never loops: each part of the track plays once forward from its cue', () => {
    const plays = cues.filter((cue) => cue.trackS !== undefined);
    expect(plays.map((cue) => cue.trackS)).toEqual([0, 93.5, 97, 209.5, 228, 238]);
    // Audible cuts stay continuous. After the silent zine and SEAL, the shorter edit
    // returns to the bass entrance without repeating any audible part of the office track.
    for (const cue of plays.slice(1)) {
      const before = scoreAt(cues, cue.timeS - 1e-3, THEME.durationS);
      if (cue.shot === 's14') {
        expect(before.level).toBe(0);
        const fade = cues.find(point => point.shot === 'z0')!;
        const lastAudible = scoreAt(cues, fade.timeS + fade.fadeS, THEME.durationS);
        expect(cue.trackS).toBeGreaterThan(lastAudible.trackS as number);
        expect(cue.fadeS).toBeGreaterThan(0);
      } else {
        expect(before.trackS, cue.shot).not.toBeNull();
        expect(Math.abs((before.trackS as number) - (cue.trackS ?? 0)), cue.shot).toBeLessThan(1);
      }
    }
    for (const cue of plays) expect(cue.trackS).toBeLessThan(THEME.durationS);
  });

  it('a jump finds the cue in effect and the position the story expects', () => {
    const t = start('s15') + 3;
    const point = scoreAt(cues, t, THEME.durationS);
    expect(point.cue).toBe(cueIndexAt(cues, t));
    expect(point.trackS).toBeCloseTo(209.5 + (t - start('s14')), 5);
  });

  it('normal play crosses each cue once, in order', () => {
    const crossed = cuesCrossed(cues, start('s09c') - 0.01, start('t10') + 0.5);
    expect(crossed.every((cue) => cue.sync)).toBe(true);
    expect(crossed.map((cue) => cue.shot)).toEqual(['s09c', 't10']);
    expect(cuesCrossed(cues, start('t10'), start('t10'))).toEqual([]);
  });

  it('a sync cue seeks only past its tolerance; a silent track always seeks', () => {
    const drop = cues.find((cue) => cue.shot === 't10');
    if (!drop) throw new Error('t10');
    expect(needsSeek(drop, 97.4, true)).toBe(false);
    expect(needsSeek(drop, 104, true)).toBe(true);
    expect(needsSeek(drop, 0, false)).toBe(true);
    const level = cues.find((cue) => cue.shot === 's11');
    if (!level) throw new Error('s11');
    expect(needsSeek(level, 3, true)).toBe(false);
  });

  it('without the theme the placeholder beat plays exactly as before', () => {
    const island = timeline.shots.find((shot) => shot.id === 's15');
    if (!island) throw new Error('s15');
    const cue = musicAt(timeline, island.index);
    expect(cue).toBe('INTRO_ISLAND');
    expect(placeholderMusic(false, cue)).toBe('INTRO_ISLAND');
    expect(placeholderMusic(true, cue)).toBeNull();
  });
});

describe('radio', () => {
  const frame = { riding: true, menuOpen: false, cinematic: false };

  it('WEB5 FM plays while riding, not on foot, off air or in the quiet after the intro', () => {
    expect(gameClaims(frame, true, false).radio?.level).toBe(MUSIC_LEVELS.radio);
    expect(gameClaims(frame, true, false).radio?.deck).toBe('theme');
    expect(gameClaims(frame, true, false, false, 'station').radio?.deck).toBe('station');
    expect(gameClaims({ ...frame, riding: false }, true, false).radio).toBeNull();
    expect(gameClaims(frame, false, false).radio).toBeNull();
    expect(gameClaims(frame, true, true).radio).toBeNull();
    expect(gameClaims(frame, true, false, true).radio).toBeNull();
  });

  it('the menu plays it quietly, and a cinematic owns the music', () => {
    const open = gameClaims({ ...frame, riding: false, menuOpen: true }, true, false);
    expect(open.menu?.level).toBe(MUSIC_LEVELS.menu);
    const riding = gameClaims({ ...frame, menuOpen: true }, true, false, false, 'station');
    expect(riding.menu?.deck).toBe('theme');
    expect(gameClaims({ ...frame, menuOpen: true, cinematic: true }, true, false)).toEqual({
      menu: null,
      radio: null,
    });
  });

  it('the handover stays quiet, also when skip intro places the rider in the same frame', () => {
    const cine = { riding: false, cinematic: true };
    const handed = stepQuiet(0, cine, { riding: true, cinematic: false }, 0.016);
    expect(handed.mounted).toBe(false);
    expect(handed.quietS).toBeCloseTo(RADIO.quietAfterCinematicS - 0.016, 5);
    const ride = { riding: true, cinematic: false };
    const later = stepQuiet(5, ride, ride, 6);
    expect(later).toEqual({ quietS: 0, mounted: false, ended: true });
    const remount = stepQuiet(15, { riding: false, cinematic: false }, ride, 0.016);
    expect(remount).toEqual({ quietS: 0, mounted: true, ended: true });
  });

  it('the switch is remembered', () => {
    expect(readRadioOn(null)).toBe(true);
    expect(readRadioOn(memory({ [MUSIC_KEYS.radio]: '0' }))).toBe(false);
  });

  it('the radio key is free and shown in the key hints and the Controls tab', () => {
    const taken = controlGroups()
      .filter((group) => group.heading !== 'On the scooter')
      .flatMap((group) => group.hints.flatMap((hint) => hint.keys));
    expect(taken).not.toContain(RADIO.keyLabel);
    expect(keyHints(true).some((hint) => hint.keys.includes(RADIO.keyLabel))).toBe(true);
    expect(keyHints(false).some((hint) => hint.keys.includes(RADIO.keyLabel))).toBe(false);
    const scooter = controlGroups().find((group) => group.heading === 'On the scooter');
    expect(scooter?.hints.some((hint) => hint.label.includes(RADIO.station))).toBe(true);
  });

  it('the next-track key is free, in no how-to card, and shown on the chip and in Controls', () => {
    expect(RADIO.nextKey).toBe(`Key${RADIO.nextKeyLabel}`);
    const taken = controlGroups()
      .filter((group) => group.heading !== 'On the scooter')
      .flatMap((group) => group.hints.flatMap((hint) => hint.keys));
    expect(taken).not.toContain(RADIO.nextKeyLabel);
    const cards = HOWTO_IDS.flatMap((id) =>
      [...HOWTO[id].steps, ...HOWTO[id].controls].flatMap((item) => item.keys),
    );
    expect(cards).not.toContain(RADIO.nextKeyLabel);
    // The hint bar is full while riding, so the key shows on the station chip instead.
    expect(keyHints(true)).toHaveLength(5);
    expect(keyHints(true).some((hint) => hint.keys.includes(RADIO.nextKeyLabel))).toBe(false);
    const scooter = controlGroups().find((group) => group.heading === 'On the scooter');
    const next = scooter?.hints.find((hint) => hint.keys.includes(RADIO.nextKeyLabel));
    expect(next?.label).toBe(`Next track on ${RADIO.station}`);
  });
});

describe('credits', () => {
  it('music comes first with a link to listen and support on Wavlake', () => {
    const file = parseCredits({
      version: 1,
      data: [],
      assets: [
        {
          kind: 'music',
          title: THEME.title,
          author: THEME.artist,
          license: "Used with the artist's consent",
          source: THEME.pageUrl,
          support_url: THEME.pageUrl,
          support_label: THEME.supportLabel,
          used_as: 'Music: the theme of the game',
          changes: '',
        },
      ],
    });
    if (!file) throw new Error('credits');
    const [music] = creditSections(file);
    expect(music.heading).toBe('Music');
    expect(music.lines[0].title).toBe('WEBFIVEFOURTHREETWOONE');
    expect(music.lines[0].author).toBe('Zazawowow');
    expect(music.lines[0].support).toEqual({ label: THEME.supportLabel, url: THEME.pageUrl });
  });
});
