/**
 * Quiet procedural ambience with WebAudio: office hum, cabin engine, sea and gulls. Starts on
 * the first user gesture (autoplay rule), crossfades between beds, can be muted.
 */
import { createRng, type Rng } from '../../util/random';
import type { AmbienceName } from './types';

/** Overall level; the beds are meant to sit under dialogue and the later music. */
const MASTER_GAIN = 0.22;
/** Crossfade between beds, seconds. */
const FADE_S = 1.4;

/** The ambience player. */
export interface Ambience {
  readonly muted: boolean;
  /** Create the AudioContext; call from a key or pointer handler. */
  unlock(): void;
  setBed(name: AmbienceName): void;
  setMuted(muted: boolean): void;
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

/** Create the ambience; it stays silent until unlock(). */
export function createAmbience(startMuted = false): Ambience {
  const rng = createRng('cinematic:audio');
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  let white: AudioBuffer | null = null;
  let brown: AudioBuffer | null = null;
  const beds = new Map<AmbienceName, Bed>();
  let wanted: AmbienceName = 'none';
  let muted = startMuted;
  let gullInS = 2;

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

  return {
    get muted(): boolean {
      return muted;
    },
    unlock(): void {
      if (context) {
        // A skip in the same key press closes the context; the pending resume then rejects.
        void context.resume().catch(() => undefined);
        return;
      }
      const Ctor = window.AudioContext;
      if (!Ctor) return;
      try {
        context = new Ctor();
      } catch {
        context = null;
        return;
      }
      master = context.createGain();
      master.gain.value = muted ? 0 : MASTER_GAIN;
      master.connect(context.destination);
      white = noiseBuffer(context, rng.fork('white'), false);
      brown = noiseBuffer(context, rng.fork('brown'), true);
      apply();
    },
    setBed(name: AmbienceName): void {
      if (name === wanted) return;
      wanted = name;
      apply();
    },
    setMuted(value: boolean): void {
      muted = value;
      if (context && master) {
        master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, context.currentTime, 0.05);
      }
    },
    update(dt: number): void {
      if (!context || wanted !== 'island' || muted) return;
      gullInS -= dt;
      if (gullInS > 0) return;
      gull();
      gullInS = rng.range(1.8, 5.5);
    },
    dispose(): void {
      for (const bed of beds.values()) bed.stop();
      beds.clear();
      if (context) void context.close().catch(() => undefined);
      context = null;
      master = null;
    },
  };
}
