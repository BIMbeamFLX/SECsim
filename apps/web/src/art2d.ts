/**
 * 2D art (backdrops, props, portraits, UI pictures) below the asset base. The files are WebP,
 * published by tools/assets/art2d.py from the rows of tools/assets/art2d.json; the keys here are
 * the `asset` ids of those rows (tests/art2d.test.ts keeps both in step).
 *
 * A slot asks for its picture and swaps it in only once it has loaded. While it loads, and when
 * it fails (no asset folder, server down), the slot keeps its own look (CSS or a code drawing),
 * never a broken image.
 */

import { ASSET_BASE } from './assets';

/** One published picture: path below `assets/` of the asset base, size in pixels. */
export interface Art2dFile {
  readonly path: string;
  readonly width: number;
  readonly height: number;
  /** True when the picture has a transparent background. */
  readonly alpha: boolean;
}

/** A picture at art2d/<path>.webp. */
function pic(path: string, width: number, height: number, alpha: boolean): Art2dFile {
  return { path: `art2d/${path}.webp`, width, height, alpha };
}

/** Every published 2D picture, by the asset id of its manifest row. */
export const ART2D = {
  'ui-loading': pic('ui/loading', 2560, 1440, false),
  'lockin-title': pic('lockin/title', 2560, 1440, false),
  'minigames-pingpong-courtyard': pic('minigames/pingpong-courtyard', 2560, 1440, false),
  'intro-office-clock': pic('intro/office-clock', 512, 512, true),
  'intro-hour-flower': pic('intro/hour-flower', 128, 160, true),
  'seal-stone-outside': pic('seal/stone-outside', 320, 400, true),
  'seal-stone-face': pic('seal/stone-face', 320, 400, true),
  'seal-ink-pad-purple': pic('seal/ink-pad-purple', 256, 128, true),
  'seal-ink-pad-orange': pic('seal/ink-pad-orange', 256, 128, true),
  'intro-tick': pic('intro/tick', 128, 128, true),
  'intro-cross': pic('intro/cross', 128, 128, true),
  'ui-stamp': pic('ui/stamp', 640, 200, true),
  'ui-sats-burst': pic('ui/sats-burst', 128, 128, true),
  'intro-bank-brochure': pic('intro/bank-brochure', 1792, 664, false),
  'intro-cabin-tray': pic('intro/cabin-tray', 1600, 576, false),
  'intro-trolley': pic('intro/trolley', 320, 272, false),
  'world-kiosk-board': pic('world/kiosk-board', 1024, 192, false),
  'lockin-shadrach': pic('lockin/shadrach', 400, 660, true),
  'lockin-grey-gentleman': pic('lockin/grey-gentleman', 320, 640, true),
  'portraits-builder': pic('portraits/builder', 160, 160, false),
  'portraits-graca': pic('portraits/graca', 160, 160, false),
  'lockin-items-fob': pic('lockin/items/fob', 256, 256, true),
  'lockin-items-slip': pic('lockin/items/slip', 256, 256, true),
  'lockin-items-note': pic('lockin/items/note', 256, 256, true),
  'lockin-items-printed-note': pic('lockin/items/printed-note', 256, 256, true),
  'lockin-items-card': pic('lockin/items/card', 256, 256, true),
  'lockin-items-page': pic('lockin/items/page', 256, 256, true),
  'ui-crests-w1': pic('ui/crests/w1', 128, 128, true),
  'ui-crests-w2': pic('ui/crests/w2', 128, 128, true),
  'ui-crests-w3': pic('ui/crests/w3', 128, 128, true),
  'ui-crests-w4': pic('ui/crests/w4', 128, 128, true),
  'ui-crests-w5': pic('ui/crests/w5', 128, 128, true),
  'ui-crests-w6': pic('ui/crests/w6', 128, 128, true),
  'ui-phone-frame': pic('ui/phone-frame', 820, 1460, true),
  'ui-phone-wallpaper': pic('ui/phone-wallpaper', 816, 1056, false),
} as const satisfies Record<string, Art2dFile>;

/** Asset id of a published 2D picture. */
export type Art2dKey = keyof typeof ART2D;

/** URL of a picture below the asset base (default: the base of this build). */
export function art2dUrl(key: Art2dKey, base: string = ASSET_BASE): string {
  return `${base}assets/${ART2D[key].path}`;
}

/** A CSS `url(...)` value for a picture URL, quoted for any base. */
export function cssUrl(url: string): string {
  return `url("${url.replace(/["\\\n]/g, (c) => (c === '\n' ? '' : `\\${c}`))}")`;
}

const loads = new Map<string, Promise<HTMLImageElement | null>>();

/**
 * Load a picture once per URL. Resolves the decoded image, or null when it fails or the page
 * has no image support (tests, workers), so the caller keeps its own look.
 */
export function loadArt2d(
  key: Art2dKey,
  base: string = ASSET_BASE,
): Promise<HTMLImageElement | null> {
  const url = art2dUrl(key, base);
  const known = loads.get(url);
  if (known) return known;
  const load = new Promise<HTMLImageElement | null>((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image.naturalWidth > 0 ? image : null);
    image.onerror = () => resolve(null);
    image.src = url;
  });
  loads.set(url, load);
  return load;
}

/**
 * Hand a slot its picture once it has loaded: `apply` runs with the URL and the image, and
 * never runs when the picture fails. Resolves true when the picture was applied.
 */
export async function withArt2d(
  key: Art2dKey,
  apply: (url: string, image: HTMLImageElement) => void,
  base: string = ASSET_BASE,
): Promise<boolean> {
  const image = await loadArt2d(key, base);
  if (!image) return false;
  apply(art2dUrl(key, base), image);
  return true;
}

/** Forget loaded pictures (tests). */
export function resetArt2dLoads(): void {
  loads.clear();
}
