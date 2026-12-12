import { describe, expect, it, vi } from 'vitest';
import {
  createVoicePlayer,
  pickVoiceUrl,
  playableVoiceUrls,
  VOICE_GRACE_S,
  voiceAllowed,
  type VoiceAudio,
  type VoiceClip,
  type VoicePlayerOptions,
} from '../src/talks/voice';

const CLIPS: Record<string, VoiceClip> = {
  'gigi-not-steal': {
    speaker: 'gigi',
    text: 'In short, you shall not steal.',
    durationS: 2.63,
    files: [
      { path: 'assets/audio/voice/gigi/not-steal.ogg', type: 'audio/ogg; codecs=opus' },
      { path: 'assets/audio/voice/gigi/not-steal.mp3', type: 'audio/mpeg' },
    ],
  },
  'gigi-separation': {
    speaker: 'gigi',
    text: 'Bitcoin is about the separation of money and state.',
    durationS: 3.21,
    files: [{ path: 'assets/audio/voice/gigi/separation.ogg', type: 'audio/ogg; codecs=opus' }],
  },
  'gigi-moral-code': {
    speaker: 'gigi',
    text: 'You shall not inflate, you shall not confiscate, you shall not counterfeit.',
    durationS: 4.07,
    files: [{ path: 'assets/audio/voice/gigi/moral-code.ogg', type: 'audio/ogg; codecs=opus' }],
  },
};

const BASE = 'https://cdn.example/game';

/** A fake audio element: counts play and pause; a test starts, refuses, ends or fails it. */
interface FakeAudio extends VoiceAudio {
  url: string;
  played: number;
  paused: number;
  /** The pending play() resolves: the clip really plays. */
  start(): void;
  /** The pending play() rejects, as a browser that refuses to play. */
  refuse(): void;
}

function fakeAudio(url: string): FakeAudio {
  let resolve = (): void => {};
  let reject = (_error: Error): void => {};
  const audio: FakeAudio = {
    url,
    played: 0,
    paused: 0,
    onended: null,
    onerror: null,
    play() {
      audio.played += 1;
      return new Promise<void>((yes, no) => {
        resolve = yes;
        reject = no;
      });
    },
    pause() {
      audio.paused += 1;
    },
    start: () => resolve(),
    refuse: () => reject(new Error('blocked')),
  };
  return audio;
}

/** Lets every settled play() reach the player. */
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

/** A clock the test moves by hand: the player's start checks run only when it passes them. */
function handClock() {
  let now = 0;
  const due: { at: number; run: () => void }[] = [];
  return {
    after(ms: number, run: () => void): () => void {
      const timer = { at: now + ms, run };
      due.push(timer);
      return () => {
        const index = due.indexOf(timer);
        if (index >= 0) due.splice(index, 1);
      };
    },
    advance(ms: number): void {
      now += ms;
      for (const timer of due.filter((item) => item.at <= now)) {
        const index = due.indexOf(timer);
        if (index < 0) continue;
        due.splice(index, 1);
        timer.run();
      }
    },
    /** Start checks still waiting. */
    pending: () => due.length,
  };
}

function setup(overrides: Partial<VoicePlayerOptions> = {}) {
  const made: FakeAudio[] = [];
  const speech: boolean[] = [];
  const ended: string[] = [];
  const failed: string[] = [];
  const clock = handClock();
  const options: VoicePlayerOptions = {
    clips: CLIPS,
    on: { gigi: true },
    assetBaseUrl: BASE,
    muted: () => false,
    canPlay: () => 'probably',
    makeAudio: (url) => {
      const audio = fakeAudio(url);
      made.push(audio);
      return audio;
    },
    onSpeech: (on) => speech.push(on),
    onEnded: (id) => ended.push(id),
    onFailed: (id) => failed.push(id),
    after: clock.after,
    ...overrides,
  };
  return { player: createVoicePlayer(options), made, speech, ended, failed, clock };
}

/** The start check of a clip, in milliseconds: its length plus the grace. */
const checkMs = (id: string): number => (CLIPS[id].durationS + VOICE_GRACE_S) * 1000;

describe('voice clips', () => {
  it('picks the first file the browser can play, below the asset base', () => {
    const clip = CLIPS['gigi-not-steal'];
    expect(pickVoiceUrl(clip, BASE, () => 'maybe')).toBe(`${BASE}/${clip.files[0].path}`);
    const mp3Only = (type: string) => (type === 'audio/mpeg' ? 'maybe' : '');
    expect(pickVoiceUrl(clip, `${BASE}/`, mp3Only)).toBe(`${BASE}/${clip.files[1].path}`);
    expect(pickVoiceUrl(clip, BASE, () => '')).toBeNull();
    // Every playable file in order: the next one is where a failed file hands over.
    expect(playableVoiceUrls(clip, BASE, () => 'maybe')).toEqual(
      clip.files.map((file) => `${BASE}/${file.path}`),
    );
    expect(playableVoiceUrls(clip, BASE, mp3Only)).toEqual([`${BASE}/${clip.files[1].path}`]);
    expect(playableVoiceUrls(clip, BASE, () => '')).toEqual([]);
  });

  it('allows a clip only when known, its speaker on and the sound on', () => {
    expect(voiceAllowed('gigi-not-steal', CLIPS, { gigi: true }, false)).toBe(true);
    expect(voiceAllowed('gigi-not-steal', CLIPS, { gigi: true }, true)).toBe(false);
    expect(voiceAllowed('gigi-not-steal', CLIPS, { gigi: false }, false)).toBe(false);
    expect(voiceAllowed('gigi-not-steal', CLIPS, {}, false)).toBe(false);
    expect(voiceAllowed('gigi-unknown', CLIPS, { gigi: true }, false)).toBe(false);
    expect(voiceAllowed(undefined, CLIPS, { gigi: true }, false)).toBe(false);
  });

  it('plays a line clip and speaks only once it really plays', async () => {
    const { player, made, speech } = setup();
    expect(player.play('gigi-not-steal')).toBe(true);
    expect(player.current()).toBe('gigi-not-steal');
    expect(made).toHaveLength(1);
    expect(made[0].url).toBe(`${BASE}/assets/audio/voice/gigi/not-steal.ogg`);
    expect(made[0].played).toBe(1);
    // Loading: not speaking yet.
    expect(player.speaking()).toBe(false);
    expect(speech).toEqual([]);
    made[0].start();
    await settle();
    expect(player.speaking()).toBe(true);
    expect(speech).toEqual([true]);
    made[0].onended?.();
    expect(player.current()).toBeNull();
    expect(player.speaking()).toBe(false);
    expect(speech).toEqual([true, false]);
  });

  it('stops the running clip when the next line plays or the talk closes', async () => {
    const { player, made, speech } = setup();
    player.play('gigi-not-steal');
    made[0].start();
    await settle();
    player.play('gigi-separation');
    expect(made[0].paused).toBe(1);
    expect(made[0].onended).toBeNull();
    expect(player.current()).toBe('gigi-separation');
    expect(speech).toEqual([true, false]);
    made[1].start();
    await settle();
    player.stop();
    expect(made[1].paused).toBe(1);
    expect(player.current()).toBeNull();
    expect(speech).toEqual([true, false, true, false]);
  });

  it('never speaks for a clip stopped before it played', async () => {
    const { player, made, speech } = setup();
    player.play('gigi-not-steal');
    player.play('gigi-separation');
    made[0].start();
    await settle();
    expect(player.speaking()).toBe(false);
    expect(speech).toEqual([]);
    made[1].start();
    await settle();
    expect(speech).toEqual([true]);
  });

  it('a line without a clip stops the one before and stays text', () => {
    const { player, made } = setup();
    player.play('gigi-not-steal');
    expect(player.play(undefined)).toBe(false);
    expect(made[0].paused).toBe(1);
    expect(player.current()).toBeNull();
  });

  it('stays silent with the sound off, the speaker switched off or nothing playable', () => {
    expect(setup({ muted: () => true }).player.play('gigi-not-steal')).toBe(false);
    expect(setup({ on: { gigi: false } }).player.play('gigi-not-steal')).toBe(false);
    const none = setup({ canPlay: () => '' });
    expect(none.player.play('gigi-not-steal')).toBe(false);
    expect(none.made).toHaveLength(0);
    expect(none.speech).toEqual([]);
  });

  it('tries the next playable file once when a file fails before it sounds, then tells', () => {
    const { player, made, speech, ended, failed } = setup();
    player.play('gigi-not-steal');
    made[0].onerror?.();
    // The Opus file failed: the MP3 takes over, the same clip.
    expect(made).toHaveLength(2);
    expect(made[0].paused).toBe(1);
    expect(made[0].onerror).toBeNull();
    expect(made[1].url).toBe(`${BASE}/assets/audio/voice/gigi/not-steal.mp3`);
    expect(made[1].played).toBe(1);
    expect(player.current()).toBe('gigi-not-steal');
    expect(failed).toEqual([]);
    // It fails too: no third try. The player lets go first, then tells.
    made[1].onerror?.();
    expect(made).toHaveLength(2);
    expect(player.current()).toBeNull();
    expect(failed).toEqual(['gigi-not-steal']);
    expect(ended).toEqual([]);
    // It never played, so it never spoke.
    expect(speech).toEqual([]);
    // Once means once: a third playable file is never tried.
    const clip = CLIPS['gigi-not-steal'];
    const wav = { path: 'assets/audio/voice/gigi/not-steal.wav', type: 'audio/wav' };
    const three = setup({ clips: { 'gigi-not-steal': { ...clip, files: [...clip.files, wav] } } });
    three.player.play('gigi-not-steal');
    three.made[0].onerror?.();
    three.made[1].onerror?.();
    expect(three.made).toHaveLength(2);
    expect(three.failed).toEqual(['gigi-not-steal']);
  });

  it('counts a refused play() as failed, and a clip with one file fails at once', async () => {
    const refused = setup();
    expect(refused.player.play('gigi-not-steal')).toBe(true);
    refused.made[0].refuse();
    await settle();
    expect(refused.made[1].played).toBe(1);
    refused.made[1].refuse();
    await settle();
    expect(refused.player.current()).toBeNull();
    expect(refused.failed).toEqual(['gigi-not-steal']);
    expect(refused.speech).toEqual([]);
    const single = setup();
    single.player.play('gigi-separation');
    single.made[0].refuse();
    await settle();
    expect(single.made).toHaveLength(1);
    expect(single.failed).toEqual(['gigi-separation']);
  });

  it("gives a silent file the clip's length plus the grace, then tries the next", async () => {
    const { player, made, speech, failed, clock } = setup();
    player.play('gigi-not-steal');
    // A held download fires no error: the start check does.
    clock.advance(checkMs('gigi-not-steal') - 1);
    expect(made).toHaveLength(1);
    clock.advance(1);
    expect(made[0].paused).toBe(1);
    expect(made).toHaveLength(2);
    expect(player.current()).toBe('gigi-not-steal');
    // The MP3 plays in time: its check stops, and the clip runs to its end.
    made[1].start();
    await settle();
    expect(player.speaking()).toBe(true);
    expect(clock.pending()).toBe(0);
    clock.advance(60_000);
    expect(player.speaking()).toBe(true);
    expect(failed).toEqual([]);
    expect(speech).toEqual([true]);
    // A late answer from the file dropped changes nothing.
    made[0].start();
    await settle();
    expect(player.current()).toBe('gigi-not-steal');
    expect(speech).toEqual([true]);
    // Both silent: the clip fails after two checks.
    const held = setup();
    held.player.play('gigi-not-steal');
    held.clock.advance(checkMs('gigi-not-steal'));
    held.clock.advance(checkMs('gigi-not-steal'));
    expect(held.made).toHaveLength(2);
    expect(held.failed).toEqual(['gigi-not-steal']);
    expect(held.clock.pending()).toBe(0);
  });

  it('never tries another file for one that already sounded: the clip fails', async () => {
    const { player, made, speech, failed } = setup();
    player.play('gigi-not-steal');
    made[0].start();
    await settle();
    made[0].onerror?.();
    expect(made).toHaveLength(1);
    expect(player.current()).toBeNull();
    expect(speech).toEqual([true, false]);
    expect(failed).toEqual(['gigi-not-steal']);
  });

  it('stops the start check with the clip: a stopped or replaced clip never fails', () => {
    const { player, made, failed, clock } = setup();
    player.play('gigi-not-steal');
    player.stop();
    expect(clock.pending()).toBe(0);
    player.play('gigi-separation');
    player.play('gigi-moral-code');
    expect(clock.pending()).toBe(1);
    player.release();
    clock.advance(60_000);
    expect(made).toHaveLength(3);
    expect(failed).toEqual([]);
  });

  it('uses setTimeout for the start check when no clock is given', () => {
    vi.useFakeTimers();
    try {
      const { player, made } = setup({ after: undefined });
      player.play('gigi-separation');
      vi.advanceTimersByTime(checkMs('gigi-separation') - 1);
      expect(player.current()).toBe('gigi-separation');
      vi.advanceTimersByTime(1);
      expect(player.current()).toBeNull();
      expect(made[0].paused).toBe(1);
      player.play('gigi-separation');
      player.stop();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores a late end event from a clip that was already replaced', () => {
    const { player, made } = setup();
    player.play('gigi-not-steal');
    const stale = made[0].onended;
    player.play('gigi-separation');
    stale?.();
    expect(player.current()).toBe('gigi-separation');
  });

  it('tells an end from a failure, and neither for a clip stopped or replaced', async () => {
    const { player, made, ended, failed } = setup();
    player.play('gigi-not-steal');
    made[0].start();
    await settle();
    made[0].onended?.();
    // Told after the player let go: a new clip may start right away.
    expect(ended).toEqual(['gigi-not-steal']);
    expect(player.current()).toBeNull();
    player.play('gigi-separation');
    const stale = made[1].onended;
    const staleError = made[1].onerror;
    player.play('gigi-moral-code');
    stale?.();
    staleError?.();
    // Its only file fails: a failure, not an end.
    made[2].onerror?.();
    expect(failed).toEqual(['gigi-moral-code']);
    player.play('gigi-not-steal');
    player.stop();
    expect(made[3].onended).toBeNull();
    expect(made[3].onerror).toBeNull();
    expect(ended).toEqual(['gigi-not-steal']);
    expect(failed).toEqual(['gigi-moral-code']);
  });
});

describe('voice clips loaded ahead', () => {
  it('loads the next voiced line ahead, one element at most, and plays it from there', () => {
    const { player, made } = setup();
    player.play('gigi-not-steal');
    player.preload('gigi-separation');
    expect(made).toHaveLength(2);
    expect(made[1].url).toBe(`${BASE}/assets/audio/voice/gigi/separation.ogg`);
    expect(made[1].played).toBe(0);
    expect(player.preloaded()).toBe('gigi-separation');
    // The same line again: nothing new loads.
    player.preload('gigi-separation');
    expect(made).toHaveLength(2);
    // Another line ahead takes the place of the first: still one element.
    player.preload('gigi-moral-code');
    expect(made).toHaveLength(3);
    expect(player.preloaded()).toBe('gigi-moral-code');
    // Its line comes: the loaded element plays, no new one.
    expect(player.play('gigi-moral-code')).toBe(true);
    expect(made).toHaveLength(3);
    expect(made[2].played).toBe(1);
    expect(made[0].paused).toBe(1);
    expect(player.preloaded()).toBeNull();
  });

  it('keeps the clip ahead when another line plays, and over a stop', () => {
    const { player, made } = setup();
    player.preload('gigi-separation');
    player.play('gigi-not-steal');
    expect(made).toHaveLength(2);
    expect(made[0].played).toBe(0);
    expect(player.preloaded()).toBe('gigi-separation');
    player.stop();
    expect(player.preloaded()).toBe('gigi-separation');
  });

  it('lets go of the clip ahead when none comes, it may not play or the talk closes', () => {
    const { player, made } = setup();
    player.preload('gigi-separation');
    player.preload(null);
    expect(player.preloaded()).toBeNull();
    player.preload('gigi-separation');
    player.preload('gigi-unknown');
    expect(player.preloaded()).toBeNull();
    player.preload('gigi-separation');
    player.play('gigi-not-steal');
    player.release();
    expect(player.preloaded()).toBeNull();
    expect(player.current()).toBeNull();
    expect(made.at(-1)?.paused).toBe(1);
    const quiet = setup({ muted: () => true });
    quiet.player.preload('gigi-separation');
    expect(quiet.player.preloaded()).toBeNull();
    expect(quiet.made).toHaveLength(0);
    const off = setup({ on: { gigi: false } });
    off.player.preload('gigi-separation');
    expect(off.made).toHaveLength(0);
  });
});
