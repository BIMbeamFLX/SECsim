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
  'lockin-walls-north': pic('lockin/walls/north', 1600, 900, false),
  'lockin-walls-east': pic('lockin/walls/east', 1600, 900, false),
  'lockin-walls-south': pic('lockin/walls/south', 1600, 900, false),
  'lockin-walls-west': pic('lockin/walls/west', 1600, 900, false),
  'lockin-stage': pic('lockin/stage', 1600, 900, false),
  'lockin-audience': pic('lockin/audience', 1600, 367, true),
  'lockin-backs-brainorb': pic('lockin/backs/brainorb', 256, 320, true),
  'lockin-backs-bitblitboi': pic('lockin/backs/bitblitboi', 256, 320, true),
  'lockin-backs-shadrach': pic('lockin/backs/shadrach', 256, 320, true),
  'lockin-backs-franchovy': pic('lockin/backs/franchovy', 256, 320, true),
  'lockin-backs-crew-1': pic('lockin/backs/crew-1', 256, 320, true),
  'lockin-backs-crew-2': pic('lockin/backs/crew-2', 256, 320, true),
  'lockin-backs-crew-3': pic('lockin/backs/crew-3', 256, 320, true),
  'lockin-objects-machine': pic('lockin/objects/machine', 504, 588, true),
  'lockin-objects-clock': pic('lockin/objects/clock', 396, 168, true),
  'lockin-objects-cart-up': pic('lockin/objects/cart-up', 420, 384, true),
  'lockin-objects-cart-down': pic('lockin/objects/cart-down', 420, 384, true),
  'lockin-objects-board': pic('lockin/objects/board', 432, 432, true),
  'lockin-objects-note': pic('lockin/objects/note', 144, 144, true),
  'lockin-objects-checker': pic('lockin/objects/checker', 312, 372, true),
  'lockin-objects-drawer': pic('lockin/objects/drawer', 264, 204, true),
  'lockin-objects-door': pic('lockin/objects/door', 324, 624, true),
  'lockin-objects-grill': pic('lockin/objects/grill', 180, 155, true),
  'lockin-objects-glass-closed': pic('lockin/objects/glass-closed', 360, 360, true),
  'lockin-objects-glass-open': pic('lockin/objects/glass-open', 360, 360, true),
  'lockin-objects-node-desk': pic('lockin/objects/node-desk', 336, 216, true),
  'lockin-objects-mushrooms': pic('lockin/objects/mushrooms', 130, 125, true),
  'lockin-objects-oldnet': pic('lockin/objects/oldnet', 168, 192, true),
  'lockin-objects-cat': pic('lockin/objects/cat', 240, 132, true),
  'lockin-objects-keywall': pic('lockin/objects/keywall', 384, 456, true),
  'lockin-objects-box-closed': pic('lockin/objects/box-closed', 228, 276, true),
  'lockin-objects-box-open': pic('lockin/objects/box-open', 228, 276, true),
  'lockin-objects-book': pic('lockin/objects/book', 336, 180, true),
  'lockin-objects-press': pic('lockin/objects/press', 168, 348, true),
  'lockin-bank-desk': pic('lockin/bank/desk', 672, 564, true),
  'lockin-bank-printer-empty': pic('lockin/bank/printer-empty', 180, 156, true),
  'lockin-bank-printer-full': pic('lockin/bank/printer-full', 180, 156, true),
  'lockin-bank-recovery': pic('lockin/bank/recovery', 144, 96, true),
  'lockin-bank-key': pic('lockin/bank/key', 96, 48, true),
  'lockin-bank-ticket': pic('lockin/bank/ticket', 84, 144, true),
  'lockin-bank-card': pic('lockin/bank/card', 192, 96, true),
  'lockin-icons-anchor': pic('lockin/icons/anchor', 96, 96, true),
  'lockin-icons-banana': pic('lockin/icons/banana', 96, 96, true),
  'lockin-icons-cup': pic('lockin/icons/cup', 96, 96, true),
  'lockin-icons-fish': pic('lockin/icons/fish', 96, 96, true),
  'lockin-icons-octopus': pic('lockin/icons/octopus', 96, 96, true),
  'lockin-icons-parrot': pic('lockin/icons/parrot', 96, 96, true),
  'lockin-icons-star': pic('lockin/icons/star', 96, 96, true),
  'lockin-icons-wave': pic('lockin/icons/wave', 96, 96, true),
  'seal-die-1': pic('seal/die-1', 192, 192, true),
  'seal-die-2': pic('seal/die-2', 192, 192, true),
  'seal-die-3': pic('seal/die-3', 192, 192, true),
  'seal-die-4': pic('seal/die-4', 192, 192, true),
  'seal-die-5': pic('seal/die-5', 192, 192, true),
  'seal-die-6': pic('seal/die-6', 192, 192, true),
  'seal-hand': pic('seal/hand', 288, 192, true),
  'seal-pen': pic('seal/pen', 224, 112, true),
  'seal-napkin': pic('seal/napkin', 352, 352, true),
  'seal-bank-napkin': pic('seal/bank-napkin', 720, 300, true),
  'seal-routes-aisle': pic('seal/routes/aisle', 832, 532, false),
  'seal-routes-middle': pic('seal/routes/middle', 832, 532, false),
  'seal-routes-window': pic('seal/routes/window', 832, 532, false),
  'catch-cup-calm': pic('catch/cup-calm', 320, 320, true),
  'catch-cup-splash': pic('catch/cup-splash', 320, 320, true),
  'minigames-paddles-near': pic('minigames/paddles/near', 256, 256, true),
  'minigames-paddles-far': pic('minigames/paddles/far', 256, 256, true),
  'talks-w1-title': pic('talks/w1/title', 512, 384, true),
  'talks-w1-apps': pic('talks/w1/apps', 512, 384, true),
  'talks-w1-server': pic('talks/w1/server', 512, 384, true),
  'talks-w1-tam': pic('talks/w1/tam', 512, 384, true),
  'talks-w1-data': pic('talks/w1/data', 512, 384, true),
  'talks-w1-revenue': pic('talks/w1/revenue', 512, 384, true),
  'talks-w1-pay': pic('talks/w1/pay', 512, 384, true),
  'talks-w1-ask': pic('talks/w1/ask', 512, 384, true),
  'talks-w1-crash': pic('talks/w1/crash', 512, 384, false),
  'talks-w1-mesh': pic('talks/w1/mesh', 512, 384, true),
  'howto-levada': pic('howto/levada', 480, 224, false),
  'howto-pingpong': pic('howto/pingpong', 480, 224, false),
  'howto-lockin': pic('howto/lockin', 480, 224, false),
  'howto-decline': pic('howto/decline', 480, 224, false),
  'howto-seal': pic('howto/seal', 480, 224, false),
  'howto-catch': pic('howto/catch', 480, 224, false),
  'howto-convince': pic('howto/convince', 480, 224, false),
  'minigames-levada-terraces': pic('minigames/levada-terraces', 720, 236, false),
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
