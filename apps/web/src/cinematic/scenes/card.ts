/**
 * The riddle card (c00): a splash page of black paper with grain, no 3D. It is ready the
 * moment it is asked, so the first picture stands as soon as the key is pressed; the captions
 * and the TICK are lettered by the engine from lines.ts. Under a later hold the page stays on
 * screen, frozen, not black.
 */
import type { Rng } from '../../util/random';
import type { CinematicContext, CinematicScene, SceneFactory } from '../engine/types';

/** Size of the grain tile in pixels. */
const GRAIN_PX = 160;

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
  return {
    id: 'card',
    camera: null,
    async init(ctx: CinematicContext): Promise<void> {
      page = document.createElement('div');
      page.className = 'cin-card';
      const tile = grainTile(ctx.rng('grain'));
      page.style.background = `#141414 url(${tile}) repeat`;
      page.style.backgroundSize = `${GRAIN_PX}px ${GRAIN_PX}px`;
    },
    update(): void {},
    page(): HTMLElement | null {
      return page;
    },
    dispose(): void {
      page?.remove();
      page = null;
    },
  };
};
