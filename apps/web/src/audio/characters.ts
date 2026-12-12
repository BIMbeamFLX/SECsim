/**
 * One tiny sound at the start of a subtitle or a T conversation. These are props, not speech.
 * Silence is the default, including the recorded talks, roster, captions and unknown names.
 * Use the unlocked theme bus after the music fader, just like the intro's effects.
 */
import type { ThemePlayer } from './theme';

type Note = readonly [delayMs: number, lengthMs: number, fromHz: number, toHz: number];
interface Motif {
  wave: 'sine' | 'triangle';
  notes: readonly Note[];
}

// Scarf taps a ceramic mug twice. The player answers once. A register, a rubber stamp,
// the bakery doorbell and a crackling grill put other conversations in their own rooms.
const cues = {
  GLASS: { wave: 'sine', notes: [[0, 180, 1210, 1200], [5, 85, 2440, 2420]] },
  WHISK: { wave: 'triangle', notes: [[0, 80, 160, 240], [108, 97, 180, 310], [219, 180, 210, 600]] },
  SCARF: { wave: 'sine', notes: [[0, 104, 934, 922], [120, 108, 937, 925]] },
  YOU: { wave: 'sine', notes: [[0, 112, 702, 690]] },
  LGTM: { wave: 'triangle', notes: [[0, 56, 440, 440], [68, 86, 660, 880]] },
  VENDOR: { wave: 'sine', notes: [[0, 115, 831, 831], [84, 143, 622, 622]] },
  BANK: { wave: 'triangle', notes: [[0, 49, 113, 86], [64, 124, 287, 112]] },
  'DONA LURDES': { wave: 'sine', notes: [[0, 194, 659, 656], [96, 185, 523, 520]] },
  'ZÉ': { wave: 'triangle', notes: [[0, 45, 318, 159], [39, 32, 493, 230], [124, 52, 367, 166]] },
} as const satisfies Record<string, Motif>;

type Character = keyof typeof cues;

function character(speaker: string): Character | null {
  // "SCARF · OFFICE CHAT" and "SCARF · INCOMING CALL" are the same mug.
  const name = speaker.split(' · ', 1)[0].trim().toUpperCase();
  if (name === 'COFFEE-VENDOR') return 'VENDOR';
  if (name === 'ZE') return 'ZÉ';
  return Object.hasOwn(cues, name) ? name as Character : null;
}

export function createCharacterSounds(
  theme: Pick<ThemePlayer, 'output'> | null,
  blocked: () => boolean,
) {
  // At most three short notes in flight. Never resume, suspend or close the shared context.
  const playing = new Set<OscillatorNode>();
  const turns = new Map<Character, number>();
  let next = 0;
  let disposed = false;

  function stop(): void {
    for (const tone of playing) {
      tone.disconnect();
      tone.stop();
    }
    playing.clear();
  }

  function cue(speaker: string): void {
    const id = character(speaker);
    if (!id || disposed || blocked()) return;
    const bus = theme?.output();
    if (!bus || bus.context.state !== 'running') return;
    const ctx = bus.context;
    const now = ctx.currentTime;
    if (now < next) return;
    const turn = turns.get(id) ?? 0;
    const pitch = [1, 0.975, 1.021, 0.99][turn % 4];
    const { wave, notes } = cues[id];
    try {
      for (const [delay, duration, first, last] of notes) {
        const start = now + 0.004 + delay / 1000;
        const end = start + duration / 1000;
        const tone = ctx.createOscillator();
        const env = ctx.createGain();
        tone.type = wave;
        tone.frequency.setValueAtTime(first * pitch, start);
        tone.frequency.exponentialRampToValueAtTime(last * pitch, end);
        env.gain.setValueAtTime(0, start);
        env.gain.linearRampToValueAtTime(wave === 'sine' ? 0.047 : 0.064, start + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, end);
        tone.connect(env).connect(bus.node);
        tone.onended = () => {
          tone.disconnect();
          env.disconnect();
          playing.delete(tone);
        };
        tone.start(start);
        playing.add(tone);
        tone.stop(end);
      }
      turns.set(id, turn + 1);
      next = now + 0.32;
    } catch {
      // A lost audio device must never hold up a dialogue choice.
      stop();
    }
  }

  return {
    cue,
    update(): void {
      if (playing.size && blocked()) stop();
    },
    dispose(): void {
      disposed = true;
      stop();
    },
  };
}
