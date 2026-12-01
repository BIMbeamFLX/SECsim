/**
 * Painted Bench Day pictures (ORDERS-b4.md B1): the bench from above, the two dev boards, the
 * stub antenna, the hand, felix-bot's crate, the laptop, the smoke puff, the poster with its
 * sticky note, and the claim stickers as a 9-slice. One set at twice the 760x300 scene, so a
 * prop sits at half its pixel size in the scene's units. Everything state-driven stays code on
 * top: LEDs, chip and board labels, pings, packets, the needle, the laptop text, all words.
 * Until a picture has loaded, and when it fails, its code drawing stays.
 */
import { ART2D, type Art2dKey, cssUrl, withArt2d } from '../art2d';
import type { Claim } from '../mesh/bench.data';

/** The props of the scene, by the part of view.ts they replace. */
export const BENCH_ART = {
  scene: 'bench-scene',
  boardFips: 'bench-board-green',
  boardFast: 'bench-board-blue',
  antenna: 'bench-antenna',
  hand: 'bench-hand',
  crate: 'bench-crate',
  laptop: 'bench-laptop',
  smoke: 'bench-smoke',
  poster: 'bench-poster',
  sticky: 'bench-sticky',
} as const satisfies Record<string, Art2dKey>;

/** The on state of the claim stickers on the card (bench.css, `.bn-stk.is-on`). */
export const CLAIM_ART = {
  running: 'bench-claim-running',
  'not-yet': 'bench-claim-not-yet',
  predicted: 'bench-claim-predicted',
} as const satisfies Record<Claim, Art2dKey>;

/** Pixels of a scene picture per unit of the 760x300 viewBox. */
export const BENCH_ART_SCALE = 2;

/** Racoodni on the window ledge (cast cutout, as in the tube-post room). */
const racoodni = import.meta.glob<string>('../npc/cutouts/racoodni.webp', {
  eager: true, import: 'default', query: '?url&no-inline',
});
export const RACOODNI_URL: string | undefined = racoodni['../npc/cutouts/racoodni.webp'];

export type BenchArtName = keyof typeof BENCH_ART;

const ready = new Map<BenchArtName, string>();

/** URL of a loaded scene picture, or null while it loads or when it failed. */
export function benchArt(name: BenchArtName): string | null {
  return ready.get(name) ?? null;
}

/** Mark a picture as loaded (the loader, and tests). */
export function setBenchArt(name: BenchArtName, url: string | null): void {
  if (url) ready.set(name, url);
  else ready.delete(name);
}

/** Forget the loaded pictures (tests). */
export function resetBenchArt(): void {
  ready.clear();
}

/**
 * Ask for every scene picture and the claim stickers. Scene pictures take effect at the next
 * render; the stickers go on the root as CSS variables plus a class per sticker (bench.css).
 */
export function loadBenchArt(root: HTMLElement): void {
  for (const [name, key] of Object.entries(BENCH_ART) as [BenchArtName, Art2dKey][]) {
    if (ready.has(name)) continue;
    void withArt2d(key, (url) => setBenchArt(name, url));
  }
  for (const [claim, key] of Object.entries(CLAIM_ART)) {
    void withArt2d(key, (url) => {
      root.style.setProperty(`--bn-claim-${claim}`, cssUrl(url));
      root.classList.add(`has-claim-${claim}`);
    });
  }
}

/** An SVG image of a picture at (x, y), w x h units, never stretched by the browser. */
export function svgImage(url: string, x: number, y: number, w: number, h: number,
  extra = ''): string {
  return `<image href="${url.replace(/"/g, '&quot;')}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"${extra ? ` ${extra}` : ''}/>`;
}

/** Size of a scene picture in viewBox units: its pixels over BENCH_ART_SCALE. */
export function benchArtSize(name: BenchArtName): [number, number] {
  const file = ART2D[BENCH_ART[name]];
  return [file.width / BENCH_ART_SCALE, file.height / BENCH_ART_SCALE];
}
