import { describe, expect, it } from 'vitest';
import { createCore } from '../src/cinematic/engine/core';
import { timeCues } from '../src/cinematic/engine/score';
import { buildTimeline } from '../src/cinematic/engine/timeline';
import { INTRO_SCORE } from '../src/cinematic/score';
import { INTRO_CUT, INTRO_SHOTS } from '../src/cinematic/shots';

const full = buildTimeline(INTRO_SHOTS);
const cut = buildTimeline(INTRO_CUT);

describe('the playable intro cut', () => {
  it('cuts about a third by editing the film, keeping the opening and every play window', () => {
    // Full auto-advance, including the four-second handover. No loading holds or early inputs.
    expect(Math.abs(cut.durationS - full.durationS * 2 / 3)).toBeLessThan(4);
    expect(cut.shots[0].id).toBe('c00');
    expect(cut.shots[0].durationS).toBe(full.shots[0].durationS + 3);
    expect(INTRO_CUT.filter((s) => s.kind === 'play' || s.kind === 'prompt')).toEqual(
      INTRO_SHOTS.filter((s) => s.kind === 'play' || s.kind === 'prompt'),
    );
    expect(timeCues(cut, INTRO_SCORE)).toHaveLength(INTRO_SCORE.length);
    const landing = (shot: { id: string }) => ['s16', 's17', 's18'].includes(shot.id);
    expect(INTRO_CUT.filter(landing)).toEqual(INTRO_SHOTS.filter(landing));
  });

  it('leaves the punchlines and the airport clock clue time to land', () => {
    for (const shot of cut.shots) {
      for (const cue of shot.cues) {
        if (cue.glance || cue.prop) continue;
        expect(cue.atS + cue.durationS, cue.key).toBeLessThanOrEqual(shot.durationS + 1e-9);
      }
      for (const sound of shot.sfx ?? []) {
        if (typeof sound.at === 'number') expect(sound.at, shot.id).toBeLessThan(shot.durationS);
      }
    }
    const lines = cut.shots.flatMap((shot) => shot.cues.map((cue) => cue.key));
    expect(lines).toContain('arrival.s22.nobody');
    expect(lines).toContain('cabin.s19b.deck');
    expect(lines).toContain('office.s05b.sfx');
  });

  it('jumps through every chapter and reaches the same seafront handover', () => {
    const core = createCore(cut, { isReady: () => true, worldReady: () => true });
    core.start();
    for (const id of ['t10', 's11', 's12', 's14', 's16', 's20']) {
      expect(core.nextChapter()).toBe(true);
      expect(core.shot.id).toBe(id);
    }
    expect(core.nextChapter()).toBe(false);
    expect(INTRO_CUT.slice(-3)).toEqual(INTRO_SHOTS.slice(-3));
    expect(cut.handoverS).toBeCloseTo(cut.durationS - 4);
  });
});
