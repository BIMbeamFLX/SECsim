import { describe, expect, it } from 'vitest';
import type { Quality } from '../src/config';
import {
  INTRO_TIER,
  planQuality,
  type QualityInput,
  takeGameTier,
} from '../src/render/introQuality';

const base: QualityInput = {
  url: null,
  urlAuto: false,
  stored: null,
  gpu: 'integrated',
  storedAuto: null,
  fallback: 'medium',
};

describe('planQuality', () => {
  it('plays the intro on high whatever the GPU or the menu says', () => {
    expect(INTRO_TIER).toBe('high');
    expect(planQuality(base).intro).toBe('high');
    expect(planQuality({ ...base, stored: 'low' }).intro).toBe('high');
    expect(planQuality({ ...base, gpu: 'software' }).intro).toBe('high');
    expect(planQuality({ ...base, storedAuto: 'integrated:low' }).intro).toBe('high');
    expect(planQuality({ ...base, urlAuto: true }).intro).toBe('high');
  });

  it('hands the game back to the GPU heuristic and the automatic quality', () => {
    expect(planQuality(base).game).toEqual({ quality: 'low', auto: true });
    expect(planQuality({ ...base, gpu: 'discrete' }).game).toEqual({
      quality: 'medium',
      auto: true,
    });
    expect(planQuality({ ...base, gpu: 'discrete', storedAuto: 'discrete:high' }).game)
      .toEqual({ quality: 'high', auto: true });
  });

  it('hands the game back to the tier chosen in the menu', () => {
    expect(planQuality({ ...base, stored: 'medium' }).game).toEqual({
      quality: 'medium',
      auto: false,
    });
    expect(planQuality({ ...base, stored: 'low', urlAuto: true }).game).toEqual({
      quality: 'low',
      auto: true,
    });
  });

  it('keeps ?quality= as an override for intro and game', () => {
    const plan = planQuality({ ...base, url: 'low', stored: 'high' });
    expect(plan).toEqual({ intro: 'low', game: { quality: 'low', auto: false } });
  });
});

describe('takeGameTier', () => {
  function fakeGame(tier: Quality, auto: boolean) {
    const calls: string[] = [];
    const render = { tier, auto };
    return {
      calls,
      getState: () => ({ render: { ...render } }),
      setQuality: async (quality: Quality) => {
        calls.push(`quality:${quality}`);
        render.tier = quality;
        render.auto = false;
      },
      setAutoQuality: (on: boolean) => {
        calls.push(`auto:${on}`);
        render.auto = on;
      },
    };
  }

  it('reads the plan at the cut, so a later menu choice wins over the startup one', async () => {
    let stored: Quality | null = null;
    const plan = () => planQuality({ ...base, stored });
    const game = fakeGame('high', false);
    stored = 'medium';
    await takeGameTier(game, plan);
    expect(game.calls).toEqual(['quality:medium']);
  });

  it('builds the tier first, then hands it to the automatic quality', async () => {
    const game = fakeGame('high', false);
    await takeGameTier(game, () => planQuality({ ...base, storedAuto: 'integrated:low' }));
    expect(game.calls).toEqual(['quality:low', 'auto:true']);
  });

  it('leaves a game alone that is on its tier already (skipped before the world loaded)', async () => {
    const game = fakeGame('low', true);
    await takeGameTier(game, () => planQuality({ ...base, storedAuto: 'integrated:low' }));
    expect(game.calls).toEqual([]);
  });
});
