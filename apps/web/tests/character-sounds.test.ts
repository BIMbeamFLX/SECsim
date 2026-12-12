import { describe, expect, it, vi } from 'vitest';
import { createCharacterSounds } from '../src/audio/characters';

function rig() {
  const makeNote = () => ({
    frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    type: '',
    start: vi.fn(),
    stop: vi.fn(),
    disconnect: vi.fn(),
    connect: (node: GainNode) => node,
    onended: () => {},
  });
  const notes: ReturnType<typeof makeNote>[] = [];
  const context = {
    currentTime: 1,
    state: 'running',
    createOscillator() {
      const note = makeNote();
      notes.push(note);
      return note;
    },
    createGain: () => ({
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
  };
  const bus = { context: context as unknown as AudioContext, node: {} as AudioNode };
  const enabled = { muted: false, unlocked: true };
  const player = createCharacterSounds(
    { output: () => enabled.unlocked ? bus : null },
    () => enabled.muted,
  );
  return { context, notes, player, enabled };
}

describe('character sounds', () => {
  it('only plays for explicitly scored roles after the game unlocks sound', () => {
    const { context, notes, player, enabled } = rig();
    for (const speaker of ['', 'GIGI', 'Pablo', 'Sandwich', 'BrainOrb', 'HOST', 'LGTM fan']) {
      player.cue(speaker);
    }
    enabled.unlocked = false;
    player.cue('YOU');
    enabled.unlocked = true;
    context.state = 'suspended';
    player.cue('YOU');
    context.state = 'running';
    enabled.muted = true;
    player.cue('YOU');
    expect(notes).toHaveLength(0);
    enabled.muted = false;
    player.cue('YOU');
    expect(notes).toHaveLength(1);
  });

  it('repeats the two mug taps with a subtle variation and keeps the reply to one', () => {
    const { context, notes, player } = rig();
    player.cue('SCARF · OFFICE CHAT');
    player.cue('YOU');
    expect(notes).toHaveLength(2);
    context.currentTime++;
    player.cue('SCARF · INCOMING CALL');
    expect(notes).toHaveLength(4);
    const hz = notes.map(note => note.frequency.setValueAtTime.mock.calls[0][0]);
    expect(hz[0]).not.toEqual(hz[2]);
    expect(hz[2] / hz[0]).toBeCloseTo(1, 1);
    context.currentTime++;
    player.cue('YOU');
    expect(notes).toHaveLength(5);
  });

  it('keeps all cues short and stops unfinished notes on a pause, recording or disposal', () => {
    const { context, notes, player, enabled } = rig();
    for (const id of ['DONA LURDES · SÉ BAKERY', 'LGTM', 'coffee-vendor', 'BANK', 'ze']) {
      const count = notes.length;
      player.cue(id);
      expect(notes.length).toBeGreaterThan(count);
      for (const note of notes.slice(count)) {
        expect(note.stop.mock.calls[0][0]).toBeLessThan(context.currentTime + 0.3);
      }
      context.currentTime++;
    }
    notes[0].onended();
    enabled.muted = true;
    player.update();
    expect(notes[0].stop).toHaveBeenCalledTimes(1);
    expect(notes.slice(1).every(note => note.disconnect.mock.calls.length === 1)).toBe(true);
    enabled.muted = false;
    player.cue('YOU');
    player.dispose();
    expect(notes.at(-1)?.disconnect).toHaveBeenCalledOnce();
    const count = notes.length;
    player.cue('LGTM');
    expect(notes).toHaveLength(count);
  });
});
