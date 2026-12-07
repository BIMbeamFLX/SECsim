/**
 * Tick and cross of the intro minigames (DECLINE!, SEAL!): hand-inked art below the asset base
 * (art2d.ts) in place of the font glyphs ✔ and ✕, which look different on every system. A mark
 * is a small span inside its container; the container sets the size (font size) and the ink
 * colour (`--mk-ink`). Until the art loads, and when it fails, the span shows the font glyph.
 */
import './marks.css';
import { type Art2dKey, cssUrl, withArt2d } from '../../art2d';

/** The two marks. */
export type MarkKind = 'tick' | 'cross';

/** Picture of each mark (asset ids of art2d.ts). */
export const MARK_ART = {
  tick: 'intro-tick',
  cross: 'intro-cross',
} as const satisfies Record<MarkKind, Art2dKey>;

/** Font glyph of each mark: the look until the art has loaded. */
export const MARK_GLYPH = { tick: '✔', cross: '✕' } as const satisfies Record<MarkKind, string>;

/** Show a mark (or none) in its span. */
export function setMark(node: HTMLElement, kind: MarkKind | null): void {
  const mark = kind ?? '';
  if (node.dataset.mark === mark) return;
  node.dataset.mark = mark;
  node.textContent = kind ? MARK_GLYPH[kind] : '';
}

/** A mark span in a container. */
export function markEl(parent: HTMLElement, kind: MarkKind | null): HTMLSpanElement {
  const node = document.createElement('span');
  node.className = 'mk';
  setMark(node, kind);
  parent.append(node);
  return node;
}

/**
 * Load both marks and hand them to the roots of a view: each root gets the picture as a CSS
 * variable and a class that switches its marks from the glyph to the art.
 */
export function useMarkArt(roots: readonly HTMLElement[]): void {
  for (const kind of ['tick', 'cross'] as const) {
    void withArt2d(MARK_ART[kind], (url) => {
      for (const root of roots) {
        root.style.setProperty(`--mk-${kind}`, cssUrl(url));
        root.classList.add(`mk-${kind}-art`);
      }
    });
  }
}
