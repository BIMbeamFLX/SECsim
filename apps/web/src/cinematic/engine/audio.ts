/**
 * Quiet procedural ambience with WebAudio: office hum, cabin engine, sea and gulls, one-shot
 * sound words and a placeholder music cue (INTRO_ISLAND: the office tick returns as the hi-hat
 * of a slow beat, until the rap cue exists). Starts on the first user gesture (autoplay rule),
 * crossfades between beds, can be muted.
 */
import { createRng, type Rng } from '../../util/random';
import type { AmbienceName, MusicCue, SfxName, SfxOptions } from './types';

/** Overall level; the beds are meant to sit under dialogue and the later music. */
const MASTER_GAIN = 0.22;
/** Crossfade between beds, seconds. */
const FADE_S = 1.4;
/** Level of one-shot sounds relative to the master. */
const SFX_GAIN = 1.6;
/** Tempo of the placeholder island beat, beats per minute. */
export const ISLAND_BPM = 92;
/** Seconds of music scheduled ahead of the audio clock. */
const MUSIC_AHEAD_S = 0.3;
/**
 * Look-ahead of the clock's ticks, seconds: longer than the world build's longest single task
 * (about 4 s on an iGPU), so the riddle card keeps ticking through it.
 */
const CLOCK_AHEAD_S = 6;

/**
 * Voice of the island beat on an eighth note (0..7 in a bar): a soft kick on the beats one
 * and three, the office tick as a closed hat between ("tk · tk"), an open hat at the end
 * ("tss"). Pure, for the tests.
 */
export function islandVoice(eighth: number): 'kick' | 'tick' | 'open' | null {
  const i = ((eighth % 8) + 8) % 8;
  if (i === 0 || i === 4) return 'kick';
  if (i === 7) return 'open';
  if (i % 2 === 1) return 'tick';
  return null;
}

/** The ambience player. */
export interface Ambience {
  readonly muted: boolean;
  /** Create the AudioContext; call from a key or pointer handler. */
  unlock(): void;
  setBed(name: AmbienceName): void;
  setMuted(muted: boolean): void;
  /**
   * Play a one-shot sound now (tick, buzz, chime ...), optionally pitched by semitones and
   * scaled in gain; silent before unlock() or muted.
   */
  play(name: SfxName, options?: SfxOptions): void;
  /**
   * Tick once a second on the audio clock, the first tick in firstInS seconds (null: stop).
   * Ticks are scheduled CLOCK_AHEAD_S ahead, so a stalled main thread does not bunch them; a
   * clock already running keeps its beat. Stopping silences the ticks already scheduled.
   */
  setClock(firstInS: number | null, remainingS?: number): void;
  /** Start a music cue (null: none); the beds keep running under it. */
  setMusic(cue: MusicCue | null): void;
  /** Schedule one-off sounds such as gull calls. */
  update(dt: number): void;
  dispose(): void;
}

interface Bed {
  gain: GainNode;
  stop(): void;
}

function noiseBuffer(context: AudioContext, rng: Rng, brown: boolean): AudioBuffer {
  const length = context.sampleRate * 3;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = rng.range(-1, 1);
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      data[i] = white;
    }
  }
  return buffer;
}

function noise(
  context: AudioContext,
  buffer: AudioBuffer,
  type: BiquadFilterType,
  hz: number,
  level: number,
  out: AudioNode,
): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hz;
  const gain = context.createGain();
  gain.gain.value = level;
  source.connect(filter).connect(gain).connect(out);
  source.start();
  return source;
}

function tone(
  context: AudioContext,
  type: OscillatorType,
  hz: number,
  level: number,
  out: AudioNode,
): OscillatorNode {
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.value = hz;
  const gain = context.createGain();
  gain.gain.value = level;
  osc.connect(gain).connect(out);
  osc.start();
  return osc;
}

function buildBed(
  context: AudioContext,
  name: Exclude<AmbienceName, 'none'>,
  white: AudioBuffer,
  brown: AudioBuffer,
  out: AudioNode,
): Bed {
  const gain = context.createGain();
  gain.gain.value = 0;
  gain.connect(out);
  const nodes: AudioScheduledSourceNode[] = [];
  if (name === 'office') {
    nodes.push(tone(context, 'sine', 100, 0.18, gain));
    nodes.push(tone(context, 'sawtooth', 120, 0.012, gain));
    nodes.push(noise(context, brown, 'lowpass', 420, 0.35, gain));
  } else if (name === 'cabin') {
    nodes.push(noise(context, brown, 'lowpass', 360, 0.9, gain));
    nodes.push(noise(context, white, 'bandpass', 1100, 0.025, gain));
    nodes.push(tone(context, 'sine', 62, 0.2, gain));
  } else {
    const swell = context.createGain();
    swell.gain.value = 0.35;
    swell.connect(gain);
    nodes.push(noise(context, brown, 'lowpass', 700, 0.8, swell));
    const lfo = context.createOscillator();
    lfo.frequency.value = 0.11;
    const depth = context.createGain();
    depth.gain.value = 0.25;
    lfo.connect(depth).connect(swell.gain);
    lfo.start();
    nodes.push(lfo);
  }
  return {
    gain,
    stop(): void {
      for (const node of nodes) node.stop();
      gain.disconnect();
    },
  };
}

/** A context and node the ambience plays into instead of its own (the theme's output). */
export type SharedOutput = () => { context: AudioContext; node: AudioNode } | null;

/**
 * Create the ambience; it stays silent until unlock(). With shared, it plays through that
 * context and node (the theme player's bus, so one recording holds every intro sound).
 */
export function createAmbience(startMuted = false, shared?: SharedOutput): Ambience {
  let own = true;
  const rng = createRng('cinematic:audio');
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let white: AudioBuffer | null = null;
  let brown: AudioBuffer | null = null;
  const beds = new Map<AmbienceName, Bed>();
  let wanted: AmbienceName = 'none';
  let muted = startMuted;
  let gullInS = 2;
  let music: MusicCue | null = null;
  /** Audio clock time and number of the next eighth note of the beat. */
  let beatAt = 0;
  let eighth = 0;
  /** Pitch and level factors of the one-shot being scheduled (1 for everything else). */
  let pitch = 1;
  let level = 1;
  /** Audio clock time of the clock's next tick (null: stopped) and the bus its ticks use. */
  let tickAt: number | null = null;
  let tickEnd = 0;
  let clockBus: GainNode | null = null;
  /** Where blip and hiss play into; the master bus unless the clock schedules. */
  let out: AudioNode | null = null;

  function apply(): void {
    if (!context || !master || !white || !brown) return;
    const now = context.currentTime;
    if (wanted !== 'none' && !beds.has(wanted)) {
      beds.set(wanted, buildBed(context, wanted, white, brown, master));
    }
    for (const [name, bed] of beds) {
      bed.gain.gain.cancelScheduledValues(now);
      bed.gain.gain.setTargetAtTime(name === wanted ? 1 : 0, now, FADE_S / 3);
    }
  }

  function gull(): void {
    if (!context || !master) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    osc.type = 'triangle';
    const gain = context.createGain();
    const start = rng.range(1500, 2100);
    osc.frequency.setValueAtTime(start, now);
    osc.frequency.exponentialRampToValueAtTime(start * 0.62, now + 0.32);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  /** A short envelope on a gain node: attack to peak, exponential decay to silence. */
  function env(gain: GainNode, at: number, peak: number, attack: number, decay: number): void {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  }

  /** A tone burst. */
  function blip(type: OscillatorType, hz: number, at: number, peak: number, decay: number,
    toHz?: number): void {
    if (!context || !master) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz * pitch, at);
    if (toHz) osc.frequency.exponentialRampToValueAtTime(toHz * pitch, at + decay);
    const gain = context.createGain();
    env(gain, at, peak * SFX_GAIN * level, 0.004, decay);
    osc.connect(gain).connect(out ?? master);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }

  /** A filtered noise burst. */
  function hiss(type: BiquadFilterType, hz: number, at: number, peak: number, decay: number,
    toHz?: number): void {
    if (!context || !master || !white) return;
    const source = context.createBufferSource();
    source.buffer = white;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(hz * pitch, at);
    if (toHz) filter.frequency.exponentialRampToValueAtTime(toHz * pitch, at + decay);
    const gain = context.createGain();
    env(gain, at, peak * SFX_GAIN * level, 0.003, decay);
    source.connect(filter).connect(gain).connect(out ?? master);
    source.start(at, rng.range(0, 2));
    source.stop(at + decay + 0.05);
  }

  /** Schedule the eighth notes of the island beat that fall into the look-ahead window. */
  function scheduleMusic(): void {
    if (!context || !master || music !== 'INTRO_ISLAND' || muted) return;
    const step = 60 / ISLAND_BPM / 2;
    const now = context.currentTime;
    if (beatAt < now) beatAt = now + 0.05;
    while (beatAt < now + MUSIC_AHEAD_S) {
      const voice = islandVoice(eighth);
      if (voice === 'kick') blip('sine', 62, beatAt, 0.16, 0.22, 38);
      else if (voice === 'tick') {
        hiss('highpass', 6000, beatAt, 0.05, 0.03);
        blip('sine', 1900, beatAt, 0.02, 0.025);
      } else if (voice === 'open') hiss('highpass', 5200, beatAt, 0.05, 0.22);
      beatAt += step;
      eighth += 1;
    }
  }

  /** One clock tick at an audio clock time. */
  function tick(at: number): void {
    hiss('highpass', 2500, at, 0.18, 0.025);
    blip('sine', 1900, at, 0.06, 0.03);
  }

  /** Schedule the clock's ticks that fall into the look-ahead window on its own bus. */
  function scheduleClock(): void {
    if (!context || !master || tickAt === null) return;
    const now = context.currentTime;
    // Ticks a stall longer than the look-ahead left behind are not played late.
    while (tickAt < now) tickAt += 1;
    if (muted) return;
    if (!clockBus) {
      clockBus = context.createGain();
      clockBus.connect(master);
    }
    out = clockBus;
    try {
      while (tickAt < Math.min(now + CLOCK_AHEAD_S, tickEnd)) {
        tick(tickAt);
        tickAt += 1;
      }
    } finally {
      out = null;
    }
  }

  /** The one-shot sounds of the intro, all procedural. */
  function oneShot(name: SfxName): void {
    if (!context) return;
    const t = context.currentTime + 0.005;
    switch (name) {
      case 'tick':
        tick(t);
        break;
      case 'buzz':
        blip('square', 118, t, 0.05, 0.22);
        blip('sawtooth', 236, t, 0.03, 0.18);
        break;
      case 'chime':
        blip('sine', 1047, t, 0.1, 0.6);
        blip('sine', 784, t + 0.18, 0.1, 0.8);
        break;
      case 'pop':
        for (const k of [0, 0.09, 0.18]) hiss('bandpass', 750, t + k, 0.3, 0.05);
        break;
      case 'click':
        hiss('highpass', 3200, t, 0.25, 0.012);
        blip('sine', 220, t, 0.12, 0.03);
        break;
      case 'chunk':
        blip('sine', 95, t, 0.3, 0.12, 50);
        hiss('bandpass', 420, t, 0.3, 0.07);
        hiss('highpass', 1800, t + 0.09, 0.2, 0.03);
        break;
      case 'printer':
        for (let i = 0; i < 16; i += 1) hiss('bandpass', 1300, t + i * 0.04, 0.12, 0.025);
        break;
      case 'beep':
        blip('square', 1400, t, 0.05, 0.11);
        blip('square', 700, t + 0.15, 0.05, 0.16);
        break;
      case 'klonk':
        blip('sine', 72, t, 0.35, 0.22, 48);
        hiss('lowpass', 320, t, 0.25, 0.14);
        break;
      case 'whirr':
        hiss('bandpass', 600, t, 0.12, 0.9, 260);
        break;
      case 'cough':
        hiss('lowpass', 900, t, 0.35, 0.12);
        hiss('lowpass', 800, t + 0.22, 0.32, 0.14);
        break;
      case 'ding':
        blip('sine', 1319, t, 0.12, 0.9);
        break;
      case 'phone':
        for (const k of [0, 0.12, 0.24, 0.36]) blip('square', 175, t + k, 0.04, 0.09);
        break;
      case 'rattle':
        for (let i = 0; i < 6; i += 1) hiss('bandpass', 2200, t + i * 0.05, 0.18, 0.02);
        break;
      case 'flip':
        hiss('highpass', 1200, t, 0.16, 0.18, 4000);
        break;
      case 'fwip':
        hiss('bandpass', 900, t, 0.25, 0.09, 3500);
        break;
      case 'plink':
        blip('sine', 1760, t, 0.08, 0.18);
        blip('triangle', 2640, t + 0.01, 0.04, 0.12);
        break;
      case 'tok':
        // The office tick, pitched up: the clock of the office becomes the beat of the chain.
        hiss('highpass', 3500, t, 0.16, 0.02);
        blip('sine', 2600, t, 0.07, 0.04);
        break;
      case 'sproing':
        blip('sine', 300, t, 0.1, 0.35, 900);
        blip('sine', 600, t + 0.05, 0.05, 0.3, 1200);
        break;
      case 'boing':
        blip('sine', 180, t, 0.18, 0.4, 420);
        break;
      case 'bonk':
        blip('sine', 160, t, 0.3, 0.12, 90);
        hiss('bandpass', 600, t, 0.2, 0.05);
        break;
      case 'slap':
        hiss('highpass', 1500, t, 0.35, 0.05);
        hiss('bandpass', 700, t, 0.2, 0.04);
        break;
      case 'stamp':
        blip('sine', 70, t, 0.4, 0.18, 45);
        hiss('lowpass', 500, t, 0.3, 0.1);
        hiss('highpass', 1800, t + 0.07, 0.15, 0.03);
        break;
      case 'krrk':
        for (let i = 0; i < 5; i += 1) hiss('highpass', 2500 + i * 300, t + i * 0.03, 0.15, 0.02);
        break;
      case 'whoosh':
        hiss('bandpass', 400, t, 0.16, 0.35, 1800);
        break;
      case 'snap':
        hiss('highpass', 3000, t, 0.4, 0.02);
        blip('square', 1200, t, 0.05, 0.03);
        break;
      case 'crunch':
        for (let i = 0; i < 8; i += 1) {
          hiss('bandpass', 900 + (i % 3) * 500, t + i * 0.025, 0.2, 0.03);
        }
        break;
      case 'rip':
        hiss('bandpass', 2200, t, 0.18, 0.45, 900);
        for (let i = 0; i < 10; i += 1) hiss('highpass', 2800, t + i * 0.04, 0.08, 0.02);
        break;
      case 'nope':
        blip('square', 440, t, 0.04, 0.12);
        blip('square', 330, t + 0.14, 0.04, 0.18);
        break;
      case 'engine':
        blip('sawtooth', 70, t, 0.08, 1.2, 130);
        hiss('lowpass', 500, t, 0.2, 1.3, 1400);
        break;
      case 'screech':
        hiss('bandpass', 2800, t, 0.22, 0.55, 1800);
        blip('triangle', 2100, t, 0.03, 0.5, 1500);
        break;
      case 'applause':
        for (let i = 0; i < 28; i += 1) {
          hiss('bandpass', rng.range(900, 2600), t + rng.range(0, 1.6), 0.1, 0.03);
        }
        break;
      case 'doors':
        hiss('lowpass', 1800, t, 0.16, 0.7, 500);
        break;
      case 'kling':
        blip('sine', 2093, t, 0.08, 0.5);
        blip('sine', 2637, t + 0.06, 0.06, 0.45);
        break;
      case 'clatter':
        blip('sine', 160, t, 0.25, 0.12, 90);
        for (let i = 0; i < 7; i += 1) {
          hiss('bandpass', 1800 + i * 150, t + 0.12 + i * 0.06, 0.12, 0.03);
        }
        break;
    }
  }

  return {
    get muted(): boolean {
      return muted;
    },
    play(name: SfxName, options?: SfxOptions): void {
      if (!context || !master || muted) return;
      pitch = 2 ** ((options?.semitones ?? 0) / 12);
      level = Math.max(options?.gain ?? 1, 0.0002);
      try {
        oneShot(name);
      } catch {
        // A sound that cannot be scheduled (closed context) is simply skipped.
      } finally {
        pitch = 1;
        level = 1;
      }
    },
    unlock(): void {
      if (context) {
        // A skip in the same key press closes the context; the pending resume then rejects.
        void context.resume().catch(() => undefined);
        return;
      }
      const outside = shared?.() ?? null;
      if (outside) {
        context = outside.context;
        own = false;
      } else {
        const Ctor = window.AudioContext;
        if (!Ctor) return;
        try {
          context = new Ctor();
        } catch {
          context = null;
          return;
        }
      }
      master = context.createGain();
      master.gain.value = muted ? 0 : MASTER_GAIN;
      master.connect(outside ? outside.node : context.destination);
      white = noiseBuffer(context, rng.fork('white'), false);
      brown = noiseBuffer(context, rng.fork('brown'), true);
      apply();
    },
    setBed(name: AmbienceName): void {
      if (name === wanted) return;
      wanted = name;
      apply();
    },
    setClock(firstInS: number | null, remainingS = 0): void {
      if (firstInS === null) {
        if (tickAt === null) return;
        tickAt = null;
        clockBus?.disconnect();
        clockBus = null;
        return;
      }
      if (!context || tickAt !== null) return;
      tickEnd = context.currentTime + remainingS;
      tickAt = context.currentTime + Math.max(firstInS, 0);
      scheduleClock();
    },
    setMusic(cue: MusicCue | null): void {
      if (cue === music) return;
      music = cue;
      beatAt = 0;
      eighth = 0;
    },
    setMuted(value: boolean): void {
      muted = value;
      if (context && master) {
        master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, context.currentTime, 0.05);
      }
    },
    update(dt: number): void {
      scheduleMusic();
      scheduleClock();
      if (!context || wanted !== 'island' || muted) return;
      gullInS -= dt;
      if (gullInS > 0) return;
      gull();
      gullInS = rng.range(1.8, 5.5);
    },
    dispose(): void {
      clockBus?.disconnect();
      clockBus = null;
      tickAt = null;
      for (const bed of beds.values()) bed.stop();
      beds.clear();
      if (context && own) void context.close().catch(() => undefined);
      else master?.disconnect();
      context = null;
      master = null;
    },
  };
}
