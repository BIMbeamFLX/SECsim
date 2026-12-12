/**
 * Procedural sound effects of the minigames (WebAudio, no files): paddle tock, table tick,
 * point chime, win jingle, loss slide, menu click. Muting is remembered per browser.
 */
import { readStored, writeStored } from '../collectibles/store';

/** Sounds the minigames play. */
export type Sfx = 'paddle' | 'table' | 'tape' | 'point' | 'lost' | 'win' | 'lose' | 'click';

/** Sound effects with a mute switch. */
export interface SfxPlayer {
  readonly muted: boolean;
  /** Play a sound; pitch scales the frequencies (1 = normal). */
  play(sound: Sfx, pitch?: number): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

/** Storage key of the mute switch. */
export const SFX_MUTED_KEY = 'secsim.sfx.muted.v1';
const MASTER_GAIN = 0.5;

/** Create the player; the AudioContext starts lazily on the first sound. */
export function createSfx(startMuted = readStored(SFX_MUTED_KEY) === '1'): SfxPlayer {
  let muted = startMuted;
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;

  function ensure(): AudioContext | null {
    if (context) return context;
    try {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(context.destination);
      const length = Math.floor(context.sampleRate * 0.05);
      noise = context.createBuffer(1, length, context.sampleRate);
      const data = noise.getChannelData(0);
      // Fixed pattern: a cheap deterministic hash, so no Math.random.
      for (let i = 0; i < length; i += 1) {
        data[i] = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * (1 - i / length);
      }
    } catch {
      context = null;
    }
    return context;
  }

  /** Short sine with an exponential decay. */
  function tone(
    ctx: AudioContext, freq: number, at: number, length: number, gain: number, endHz?: number,
  ): void {
    if (!master) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);
    if (endHz) osc.frequency.exponentialRampToValueAtTime(endHz, at + length * 0.55);
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0005, at + length);
    osc.connect(env).connect(master);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** Filtered noise click, the body of a ball contact. */
  function knock(ctx: AudioContext, freq: number, at: number, gain: number): void {
    if (!master || !noise) return;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 4;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, at);
    env.gain.exponentialRampToValueAtTime(0.0005, at + 0.05);
    source.connect(filter).connect(env).connect(master);
    source.start(at);
  }

  return {
    get muted(): boolean {
      return muted;
    },
    play(sound: Sfx, pitch = 1): void {
      if (muted) return;
      const ctx = ensure();
      if (!ctx) return;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const t = ctx.currentTime + 0.005;
      const p = Math.max(pitch, 0.25);
      switch (sound) {
        case 'paddle':
          knock(ctx, 1900 * p, t, 0.9);
          tone(ctx, 620 * p, t, 0.06, 0.25);
          break;
        case 'table':
          knock(ctx, 2600 * p, t, 0.6);
          tone(ctx, 980 * p, t, 0.04, 0.12);
          break;
        case 'tape':
          // An elastic upward twang over the ordinary table tick.
          tone(ctx, 235, t, 0.22, 0.3, 1175);
          break;
        case 'point':
          tone(ctx, 880, t, 0.18, 0.18);
          tone(ctx, 1320, t + 0.09, 0.22, 0.16);
          break;
        case 'lost':
          tone(ctx, 330, t, 0.2, 0.18);
          tone(ctx, 247, t + 0.1, 0.25, 0.16);
          break;
        case 'win':
          [523, 659, 784, 1047, 1319].forEach((f, i) => tone(ctx, f, t + i * 0.09, 0.3, 0.16));
          break;
        case 'lose':
          [392, 370, 349, 311].forEach((f, i) => tone(ctx, f, t + i * 0.16, 0.32, 0.14));
          break;
        case 'click':
          tone(ctx, 1500, t, 0.03, 0.12);
          break;
        default:
          break;
      }
    },
    setMuted(value: boolean): void {
      muted = value;
      writeStored(SFX_MUTED_KEY, value ? '1' : '0');
    },
    dispose(): void {
      void context?.close().catch(() => undefined);
      context = null;
      master = null;
    },
  };
}
