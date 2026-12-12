/**
 * The riddle card (c00): a splash page of black paper with grain, no 3D. It is ready the
 * moment it is asked, so the first picture stands as soon as the key is pressed; the captions
 * and the TICK are lettered by the engine from lines.ts. It is the loading screen in disguise:
 * the world loads behind it, and a hold after it keeps the page up. A small clock ticks in its
 * corner by a CSS animation of a transform, which the compositor runs while the world load
 * blocks the main thread: the card stays alive instead of looking stuck (jury 2026-11-22: 20 s
 * on a frozen card). Its hand steps on the shot's ticks (TICK_PHASE_S), which the engine plays
 * on the audio clock.
 */
import type { Rng } from '../../util/random';
import { TICK_PHASE_S } from '../engine/timeline';
import type { CinematicContext, CinematicScene, SceneFactory } from '../engine/types';

/** Size of the grain tile in pixels. */
const GRAIN_PX = 160;

/** The ticking clock of the card: a face whose second hand steps once a second (CSS). */
function clock(): HTMLDivElement {
  const node = document.createElement('div');
  node.className = 'cin-card-clock';
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const p = (r: number): string =>
      `${(50 + Math.sin(a) * r).toFixed(1)} ${(50 - Math.cos(a) * r).toFixed(1)}`;
    return `<path d="M${p(37)}L${p(44)}" stroke="#efebe3" stroke-width="3"/>`;
  }).join('');
  node.innerHTML =
    '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" ' +
    `fill="none" stroke="#efebe3" stroke-width="4"/>${ticks}` +
    '<path d="M50 50L50 30" stroke="#efebe3" stroke-width="5" stroke-linecap="round"/>' +
    '<path d="M50 50L66 56" stroke="#efebe3" stroke-width="4" stroke-linecap="round"/></svg>' +
    '<div class="cin-card-hand"></div>';
  return node;
}

/** A grain tile as a data URL: static noise, so it never moves (reduced motion included). */
function grainTile(rng: Rng): string {
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_PX;
  canvas.height = GRAIN_PX;
  const g = canvas.getContext('2d');
  if (!g) return '';
  const image = g.createImageData(GRAIN_PX, GRAIN_PX);
  for (let i = 0; i < GRAIN_PX * GRAIN_PX; i += 1) {
    const v = 16 + Math.floor(rng.next() * 26);
    image.data[i * 4] = v;
    image.data[i * 4 + 1] = v;
    image.data[i * 4 + 2] = v;
    image.data[i * 4 + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

/** Engine entry: the card set. */
export const createScene: SceneFactory = (): CinematicScene => {
  let page: HTMLDivElement | null = null;
  let hand: HTMLDivElement | null = null;
  /** Film time of the last update; a jump back (a replay, a seek) puts the hand in step again. */
  let lastS = Number.POSITIVE_INFINITY;
  return {
    id: 'card',
    camera: null,
    async init(ctx: CinematicContext): Promise<void> {
      page = document.createElement('div');
      page.className = 'cin-card';
      const tile = grainTile(ctx.rng('grain'));
      page.style.background = `#141414 url(${tile}) repeat`;
      page.style.backgroundSize = `${GRAIN_PX}px ${GRAIN_PX}px`;
      const face = clock();
      hand = face.querySelector<HTMLDivElement>('.cin-card-hand');
      page.append(face);
    },
    update(timeS: number): void {
      const synced = timeS >= lastS;
      lastS = timeS;
      if (synced || !hand) return;
      // Restart the hand's 60 steps so it moves on the shot's ticks (steps jump at the end of
      // each second of the animation): the card starts at film time 0.
      hand.style.animation = 'none';
      void hand.offsetWidth;
      hand.style.animation = '';
      hand.style.animationDelay = `${-(timeS + 1 - TICK_PHASE_S)}s`;
    },
    page(): HTMLElement | null {
      return page;
    },
    dispose(): void {
      page?.remove();
      page = null;
      hand = null;
      lastS = Number.POSITIVE_INFINITY;
    },
  };
};
