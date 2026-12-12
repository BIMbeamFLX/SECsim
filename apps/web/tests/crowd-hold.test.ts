import { afterEach, describe, expect, it } from 'vitest';
import { crowdHolds, setCrowdHold } from '../src/world/layers/crowd';

describe('crowd holds by owner', () => {
  afterEach(() => {
    setCrowdHold([]);
    setCrowdHold([], 'walk-herd');
  });

  it("keeps each owner's circles until that owner lifts them", () => {
    const shot = { x: 1, z: 2, radiusM: 30 };
    const herd = { x: 5, z: 6, radiusM: 60 };
    setCrowdHold([shot]);
    setCrowdHold([herd], 'walk-herd');
    expect(crowdHolds()).toEqual([shot, herd]);
    // The herd goes: the story's shot keeps its circle.
    setCrowdHold([], 'walk-herd');
    expect(crowdHolds()).toEqual([shot]);
    // One call without an owner is the story's, as before.
    setCrowdHold([herd], 'walk-herd');
    setCrowdHold([]);
    expect(crowdHolds()).toEqual([herd]);
  });
});
