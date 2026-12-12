/**
 * Which tier the intro plays on and which the game takes over after it (Felix, 2026-12-11:
 * "always start the intro with high details"). Pure; main.ts applies it.
 */
import type { Quality } from '../config';
import { autoStartTier, type GpuClass } from './autoQuality';

/** Tier the intro always plays on unless the address names one. */
export const INTRO_TIER: Quality = 'high';

/** What decides the tier. */
export interface QualityInput {
  /** ?quality=low|medium|high; null without one. */
  url: Quality | null;
  /** ?quality=auto: the game picks, whatever the menu remembers. */
  urlAuto: boolean;
  /** Tier chosen in the menu; null for automatic. */
  stored: Quality | null;
  gpu: GpuClass;
  /** Tier the automatic quality settled on last time, "class:tier". */
  storedAuto: string | null;
  fallback: Quality;
}

/** Tier of the intro, and tier plus automatic mode of the game after the handover. */
export interface QualityPlan {
  intro: Quality;
  game: { quality: Quality; auto: boolean };
}

/**
 * The address wins, then the menu; with neither the game starts on the tier that fits the GPU
 * and adapts. The intro plays on high with the automatic quality off, unless the address
 * names a tier (testing).
 */
export function planQuality(input: QualityInput): QualityPlan {
  const manual = input.urlAuto ? null : (input.url ?? input.stored);
  const quality = manual ?? autoStartTier(input.gpu, input.storedAuto, input.fallback);
  return {
    intro: input.url ?? INTRO_TIER,
    game: { quality, auto: manual === null },
  };
}

/** What takeGameTier needs of the game. */
export interface TierTarget {
  getState(): { render: { tier: Quality; auto: boolean } };
  setQuality(quality: Quality): Promise<void>;
  setAutoQuality(on: boolean): void;
}

/**
 * Move the game from the intro's tier to its own. The plan is read now, not at startup, so
 * the tier is whatever the address, menu and GPU say at the cut. A game already on it (an
 * intro skipped before the world was built) is left as it is.
 */
export async function takeGameTier(game: TierTarget, plan: () => QualityPlan): Promise<void> {
  const { quality, auto } = plan().game;
  const now = game.getState().render;
  if (now.tier !== quality) await game.setQuality(quality);
  if (game.getState().render.auto !== auto) game.setAutoQuality(auto);
}
