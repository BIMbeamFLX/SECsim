/**
 * Pictures of the lock-in below the asset base (art2d.ts): the wall and stage backplates, the
 * hotspot objects, Shadrach, the grey gentleman, the title backplate, the result stamp and the
 * six inventory items. Each slot keeps its code drawing (SVG or CSS) until its picture has
 * loaded, and for good when it fails.
 */
import { type Art2dKey, cssUrl, withArt2d } from '../art2d';
import type { ItemId } from './engine';

/** Pictures drawn inside the walls (SVG `<image>`): known only after they load. */
export const FIGURE_ART = {
  shadrach: 'lockin-shadrach',
  gentleman: 'lockin-grey-gentleman',
} as const satisfies Record<string, Art2dKey>;

/** Backplates of the four walls and of Friday's stage (1600 x 900, the room's viewBox). */
export const PLATE_ART = {
  north: 'lockin-walls-north',
  east: 'lockin-walls-east',
  south: 'lockin-walls-south',
  west: 'lockin-walls-west',
  stage: 'lockin-stage',
} as const satisfies Record<string, Art2dKey>;

/** Hotspot objects and the bank's desk and props, drawn on the walls (SVG `<image>`). */
export const OBJECT_ART = {
  clock: 'lockin-objects-clock',
  machine: 'lockin-objects-machine',
  'cart-up': 'lockin-objects-cart-up',
  'cart-down': 'lockin-objects-cart-down',
  board: 'lockin-objects-board',
  note: 'lockin-objects-note',
  checker: 'lockin-objects-checker',
  drawer: 'lockin-objects-drawer',
  door: 'lockin-objects-door',
  grill: 'lockin-objects-grill',
  'glass-closed': 'lockin-objects-glass-closed',
  'glass-open': 'lockin-objects-glass-open',
  'node-desk': 'lockin-objects-node-desk',
  mushrooms: 'lockin-objects-mushrooms',
  oldnet: 'lockin-objects-oldnet',
  cat: 'lockin-objects-cat',
  keywall: 'lockin-objects-keywall',
  'box-closed': 'lockin-objects-box-closed',
  'box-open': 'lockin-objects-box-open',
  book: 'lockin-objects-book',
  press: 'lockin-objects-press',
  desk: 'lockin-bank-desk',
  'printer-empty': 'lockin-bank-printer-empty',
  'printer-full': 'lockin-bank-printer-full',
  recovery: 'lockin-bank-recovery',
  key: 'lockin-bank-key',
  ticket: 'lockin-bank-ticket',
  card: 'lockin-bank-card',
} as const satisfies Record<string, Art2dKey>;

/** The eight print icons, ink silhouettes (SVG `<symbol>` of every print). */
export const ICON_ART = {
  anchor: 'lockin-icons-anchor',
  banana: 'lockin-icons-banana',
  cup: 'lockin-icons-cup',
  fish: 'lockin-icons-fish',
  octopus: 'lockin-icons-octopus',
  parrot: 'lockin-icons-parrot',
  star: 'lockin-icons-star',
  wave: 'lockin-icons-wave',
} as const satisfies Record<string, Art2dKey>;

/** Friday's audience seen from behind, and the seated backs of the flatmates and the crew. */
export const CROWD_ART = {
  audience: 'lockin-audience',
  brainorb: 'lockin-backs-brainorb',
  bitblitboi: 'lockin-backs-bitblitboi',
  shadrach: 'lockin-backs-shadrach',
  franchovy: 'lockin-backs-franchovy',
  'crew-1': 'lockin-backs-crew-1',
  'crew-2': 'lockin-backs-crew-2',
  'crew-3': 'lockin-backs-crew-3',
} as const satisfies Record<string, Art2dKey>;

/** Pictures set by CSS on the overlay root: a variable plus a class that switches them on. */
export const CSS_ART = {
  title: 'lockin-title',
  stamp: 'ui-stamp',
  'stamp-long': 'ui-stamp-long',
} as const satisfies Record<string, Art2dKey>;

/** Stamp words longer than this take the long frame (ORDERS-b4.md L, `b4-stamp-long`). */
export const SHORT_STAMP_CHARS = 10;

/** The frame a stamp's words need: the short one holds SMOOTH and WOBBLY. */
export function stampFrame(text: string): 'short' | 'long' {
  return text.length > SHORT_STAMP_CHARS ? 'long' : 'short';
}

/** The glyph an item shows: every note on the board shares one picture. */
export type ItemGlyph = Exclude<ItemId, `note-${string}`> | 'note';

/**
 * Inventory picture of each item, by the variant of order b1-lockin-items. The real rule card
 * keeps its code glyph: the delivered `card` is a plain grey bank card, and grey is the bank's
 * colour in this room, while the real rule card comes from the red rule book behind the glass.
 */
export const ITEM_ART = {
  fob: 'lockin-items-fob',
  slip: 'lockin-items-slip',
  note: 'lockin-items-note',
  printed: 'lockin-items-printed-note',
  'real-card': null,
  'shadrach-page': 'lockin-items-page',
} as const satisfies Record<ItemGlyph, Art2dKey | null>;

/** Glyph of an item in hand. */
export function itemGlyph(item: ItemId): ItemGlyph {
  return item.startsWith('note-') ? 'note' : (item as ItemGlyph);
}

const loaded = new Map<Art2dKey, string>();

/** URL of a picture that has loaded, or null while it loads or when it failed. */
export function pictureUrl(key: Art2dKey): string | null {
  return loaded.get(key) ?? null;
}

/** Mark a picture as loaded (the loader below, and tests). */
export function setPicture(key: Art2dKey, url: string | null): void {
  if (url) loaded.set(key, url);
  else loaded.delete(key);
}

/** Every picture the markup draws itself: backplates, objects, icons, crowd, figures, items. */
export const DRAWN_ART: readonly Art2dKey[] = [
  ...Object.values(PLATE_ART),
  ...Object.values(OBJECT_ART),
  ...Object.values(ICON_ART),
  ...Object.values(CROWD_ART),
  ...Object.values(FIGURE_ART),
  ...Object.values(ITEM_ART).filter((key) => key !== null),
];

/**
 * Load every lock-in picture once. CSS pictures go onto root at once; `redraw` runs after a
 * picture the markup draws itself has arrived, so the view can render again.
 */
export function useLockinPictures(root: HTMLElement, redraw: () => void): void {
  for (const [name, key] of Object.entries(CSS_ART)) {
    void withArt2d(key, (url) => {
      root.style.setProperty(`--li-${name}-art`, cssUrl(url));
      root.classList.add(`li-${name}-art`);
    });
  }
  for (const key of DRAWN_ART) {
    if (loaded.has(key)) continue;
    void withArt2d(key, (url) => {
      loaded.set(key, url);
      redraw();
    });
  }
}
