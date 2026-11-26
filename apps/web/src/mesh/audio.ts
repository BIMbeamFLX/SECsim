/**
 * Sounds of the mesh, synthesised with WebAudio like minigames/audio.ts (no files): the aim
 * static that clears into a tone, the thunk of a plant, a pluck per string (long strings play
 * low), the arpeggio of the network, a rubber-band boing for a failure, ticks and a bell for
 * packets. Shares the game's mute switch through the muted() getter.
 */
import { FEEL } from './feel.data';

/** Pentatonic scale, semitones above the root. */
const PENTATONIC = [0, 2, 4, 7, 9] as const;
/** Root of the lowest pluck: A1. */
const ROOT_HZ = 55;
/** Scale steps between the longest and the shortest string (four octaves). */
const STEPS = 20;
const MASTER_GAIN = 0.4;

/**
 * Pitch of a string by its length: the longest string of the bay plays the lowest note, a
 * short hop across the lane the highest, always on one pentatonic scale, so any network
 * sounds fine.
 */
export function pluckHz(lengthM: number): number {
  const long = Math.log(FEEL.pluckLongM);
  const short = Math.log(FEEL.pluckShortM);
  const clamped = Math.min(Math.max(Math.log(Math.max(lengthM, 1)), short), long);
  const step = Math.round(((long - clamped) / (long - short)) * STEPS);
  const octave = Math.floor(step / PENTATONIC.length);
  const semitone = octave * 12 + PENTATONIC[step % PENTATONIC.length];
  return ROOT_HZ * 2 ** (semitone / 12);
}

/** How many notes an arpeggio plays: all at first, a short form after many plants in a row. */
export function arpeggioNotes(strings: number, recentPlants: number): number {
  const cap = recentPlants > FEEL.arpeggioShortAfter ? FEEL.arpeggioShort : FEEL.arpeggioCap;
  return Math.min(Math.max(strings, 0), cap);
}

/** The sounds. Every call is a no-op while muted or without WebAudio. */
export interface MeshAudio {
  /** Start, steer (clarity 0 static .. 1 clear tone) and stop the aim sound. */
  aim(on: boolean, clarity?: number): void;
  thunk(): void;
  /** Pluck a string of this length, delayS from now. */
  pluck(lengthM: number, delayS?: number, gain?: number): void;
  /** Pluck strings in order, FEEL.arpeggioGapS apart; returns the seconds it takes. */
  arpeggio(lengthsM: readonly number[], gapS?: number): number;
  boing(variant?: number): void;
  tick(): void;
  bell(): void;
  rattle(): void;
  dispose(): void;
}

/** Create the sounds; the AudioContext starts on the first sound. */
export function createMeshAudio(muted: () => boolean): MeshAudio {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let aimNodes: { source: AudioBufferSourceNode; hiss: GainNode; osc: OscillatorNode; tone: GainNode } | null =
    null;

  function ensure(): AudioContext | null {
    if (muted()) return null;
    if (context) {
      if (context.state === 'suspended') void context.resume().catch(() => undefined);
      return context;
    }
    try {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(context.destination);
      const length = Math.floor(context.sampleRate * 0.5);
      noise = context.createBuffer(1, length, context.sampleRate);
      const data = noise.getChannelData(0);
      // Fixed pattern from a cheap hash, so no Math.random.
      for (let i = 0; i < length; i += 1) data[i] = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.9;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(
    ctx: AudioContext,
    type: OscillatorType,
    from: number,
    to: number,
    at: number,
    length: number,
    gain: number,
  ): void {
    if (!master) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), at + length);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0005, at + length);
    osc.connect(env).connect(master);
    osc.start(at);
    osc.stop(at + length + 0.03);
  }

  function burst(ctx: AudioContext, freq: number, at: number, length: number, gain: number): void {
    if (!master || !noise) return;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 3;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0005, at + length);
    source.connect(filter).connect(env).connect(master);
    source.start(at);
    source.stop(at + length + 0.02);
  }

  function stopAim(): void {
    if (!aimNodes) return;
    try {
      aimNodes.source.stop();
      aimNodes.osc.stop();
    } catch {
      // Already stopped.
    }
    aimNodes = null;
  }

  const api: MeshAudio = {
    aim(on, clarity = 0): void {
      if (!on || muted()) {
        stopAim();
        return;
      }
      const ctx = ensure();
      if (!ctx || !master || !noise) return;
      if (!aimNodes) {
        const source = ctx.createBufferSource();
        source.buffer = noise;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 2400;
        filter.Q.value = 0.7;
        const hiss = ctx.createGain();
        hiss.gain.value = 0;
        source.connect(filter).connect(hiss).connect(master);
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 330;
        const toneGain = ctx.createGain();
        toneGain.gain.value = 0;
        osc.connect(toneGain).connect(master);
        source.start();
        osc.start();
        aimNodes = { source, hiss, osc, tone: toneGain };
      }
      const k = Math.min(Math.max(clarity, 0), 1);
      const now = ctx.currentTime;
      aimNodes.hiss.gain.setTargetAtTime(0.1 * (1 - k), now, 0.08);
      aimNodes.tone.gain.setTargetAtTime(0.07 * k, now, 0.08);
      aimNodes.osc.frequency.setTargetAtTime(330 + 330 * k, now, 0.1);
    },
    thunk(): void {
      const ctx = ensure();
      if (!ctx) return;
      const t = ctx.currentTime + 0.005;
      tone(ctx, 'sine', 150, 55, t, 0.16, 0.9);
      burst(ctx, 420, t, 0.07, 0.7);
      tone(ctx, 'triangle', 1760, 1740, t + 0.03, 0.5, 0.12);
    },
    pluck(lengthM, delayS = 0, gain = 0.32): void {
      const ctx = ensure();
      if (!ctx) return;
      const t = ctx.currentTime + 0.005 + delayS;
      const hz = pluckHz(lengthM);
      const ring = Math.min(0.5 + 90 / hz, 2.2);
      tone(ctx, 'triangle', hz, hz, t, ring, gain);
      tone(ctx, 'sine', hz * 2, hz * 2, t, ring * 0.5, gain * 0.35);
      burst(ctx, Math.min(hz * 6, 5000), t, 0.02, 0.2);
    },
    arpeggio(lengthsM, gapS = FEEL.arpeggioGapS): number {
      lengthsM.forEach((lengthM, i) => api.pluck(lengthM, i * gapS, 0.24));
      return lengthsM.length * gapS;
    },
    boing(variant = 0): void {
      const ctx = ensure();
      if (!ctx) return;
      const t = ctx.currentTime + 0.005;
      const base = [180, 150, 210, 130][Math.abs(variant) % 4];
      tone(ctx, 'sawtooth', base * 2.2, base * 0.6, t, 0.34, 0.2);
      tone(ctx, 'sine', base * 1.1, base * 2.1, t + 0.05, 0.3, 0.22);
    },
    tick(): void {
      const ctx = ensure();
      if (!ctx) return;
      tone(ctx, 'square', 1900, 1900, ctx.currentTime + 0.005, 0.03, 0.08);
    },
    bell(): void {
      const ctx = ensure();
      if (!ctx) return;
      const t = ctx.currentTime + 0.005;
      tone(ctx, 'sine', 1319, 1319, t, 0.7, 0.2);
      tone(ctx, 'sine', 1976, 1976, t, 0.45, 0.1);
    },
    rattle(): void {
      const ctx = ensure();
      if (!ctx) return;
      const t = ctx.currentTime + 0.005;
      for (let i = 0; i < 4; i += 1) burst(ctx, 1800 + i * 300, t + i * 0.045, 0.04, 0.35);
    },
    dispose(): void {
      stopAim();
      void context?.close().catch(() => undefined);
      context = null;
      master = null;
    },
  };
  return api;
}
