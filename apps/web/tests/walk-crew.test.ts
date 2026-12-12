import { describe, expect, it } from 'vitest';
import { releaseCrew, stageCrew } from '../src/walk/crew';
import { WALK_START } from '../src/walk/route';
import { WALK_CREW } from '../src/walk/walk.data';
import { stageNpcs } from './stage-npcs';

/** Facing from a point towards the gate, radians (0 looks +z). */
const toGate = (at: { x: number; z: number }) =>
  Math.atan2(WALK_START.x - at.x, WALK_START.z - at.z);

describe("the Walk's crew at the rental", () => {
  it('stands Gigi, BitBlitBoi and Shadrach by the row, turned to the gate and shown', () => {
    // bitblitboi is figure 1 of the stand-in: hidden before the rental.
    const npcs = stageNpcs(['gigi', 'bitblitboi', 'shadrach', 'pablo']);
    const holds = stageCrew(npcs.npcs);
    expect([...holds.keys()].sort()).toEqual(['bitblitboi', 'gigi', 'shadrach']);
    for (const { id, at } of WALK_CREW) {
      const npc = npcs.at(id);
      expect([npc.x, npc.z]).toEqual([at.x, at.z]);
      expect(npc.facing).toBeCloseTo(toGate(at), 9);
      expect(npc.visible).toBe(true);
    }
    expect(npcs.calls).not.toContain('move pablo');
  });

  it('puts back only what it still holds, as it was', () => {
    const npcs = stageNpcs(['gigi', 'bitblitboi', 'shadrach'], 0.2);
    const before = ['gigi', 'bitblitboi', 'shadrach'].map(npcs.at);
    const holds = stageCrew(npcs.npcs);
    // The NPC system shifted them 0.2 m to free ground: the hold is where they stand.
    const gigiAt = WALK_CREW.find((member) => member.id === 'gigi')?.at.x ?? Number.NaN;
    expect(holds.get('gigi')?.x).toBeCloseTo(gigiAt + 0.2, 9);
    // Another part takes Shadrach for its own scene.
    npcs.npcs.moveTo('shadrach', 500, 500, 1);
    expect(releaseCrew(npcs.npcs, holds).sort()).toEqual(['bitblitboi', 'gigi']);
    expect(holds.size).toBe(0);
    const gigi = npcs.at('gigi');
    expect([gigi.x - 0.2, gigi.z, gigi.facing, gigi.visible]).toEqual([
      before[0].x,
      before[0].z,
      before[0].facing,
      true,
    ]);
    // Hidden before, hidden again.
    expect(npcs.at('bitblitboi').visible).toBe(false);
    expect(npcs.at('shadrach').x).toBe(500.2);
    npcs.calls.length = 0;
    expect(releaseCrew(npcs.npcs, holds)).toEqual([]);
    expect(npcs.calls).toEqual([]);
  });

  it('skips a figure the world does not have', () => {
    const npcs = stageNpcs(['gigi']);
    const holds = stageCrew(npcs.npcs);
    expect([...holds.keys()]).toEqual(['gigi']);
    expect(releaseCrew(npcs.npcs, holds)).toEqual(['gigi']);
  });
});
