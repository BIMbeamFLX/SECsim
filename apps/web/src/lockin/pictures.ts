/**
 * Pictures of the lock-in below the asset base (art2d.ts): Shadrach, the grey gentleman and the
 * inventory items. Each slot keeps its code drawing until its picture has loaded, and for good
 * when it fails.
 */
import { type Art2dKey, withArt2d } from '../art2d';
import type { ItemId } from './engine';

/** Pictures drawn inside the walls (SVG `<image>`): known only after they load. */
export const FIGURE_ART = {
  shadrach: 'lockin-shadrach',
  gentleman: 'lockin-grey-gentleman',
} as const satisfies Record<string, Art2dKey>;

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

/**
 * Load every lock-in picture once; `redraw` runs after a picture has arrived, so the view can
 * render again with it.
 */
export function useLockinPictures(_root: HTMLElement, redraw: () => void): void {
  for (const key of [...Object.values(FIGURE_ART), ...Object.values(ITEM_ART)]) {
    if (!key || loaded.has(key)) continue;
    void withArt2d(key, (url) => {
      loaded.set(key, url);
      redraw();
    });
  }
}
