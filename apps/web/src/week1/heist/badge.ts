/**
 * The speaker's face beside a heist line (docs/W1-DEMO-SPEC.md 5.1): the coffee vendor's badges
 * from batch 9, unimpressed until the player shows the fob, approving after. The subtitle box
 * has no portrait of its own, so the face stands on top of the HUD's bottom stack, just above
 * the box, for as long as its line shows; the box's name plate stays the fallback. Like the
 * wallet's swap panel (wallet/view.ts), a face shows only once its picture has loaded, so a page
 * without the picture (or without image support, as in the tests) keeps the name plate alone.
 */
import './heist.css';
import { type Art2dKey, withArt2d } from '../../art2d';
import { hudSlot } from '../../ui/slots';

/** The coffee vendor's two faces (b9-mv). */
export const VENDOR_ART = {
  unimpressed: 'portraits-vendor-unimpressed',
  approving: 'portraits-vendor-approving',
} as const satisfies Record<string, Art2dKey>;

/** Side of the face on screen, CSS pixels. */
const FACE_PX = 64;

/** Hands a face's URL to apply once its picture has loaded; never calls apply if it fails. */
export type FaceLoader = (face: Art2dKey, apply: (url: string) => void) => void;

/** The face as the heist's line queue drives it. */
export interface Badge {
  /** Show this face for seconds (the line's reading time), or none (null). */
  show(face: Art2dKey | null, seconds: number): void;
  /** Advance by dt seconds: the face goes when its line's time is up. */
  update(dt: number): void;
  /** The face its line wants on screen; null when none (tests, browser checks). */
  readonly face: Art2dKey | null;
  dispose(): void;
}

const loadFace: FaceLoader = (face, apply) => void withArt2d(face, (url) => apply(url));

/** A badge in the HUD container; built on the first face that loaded. */
export function createBadge(container: HTMLElement, load: FaceLoader = loadFace): Badge {
  const loaded = new Map<Art2dKey, string>();
  let image: HTMLImageElement | null = null;
  let face: Art2dKey | null = null;
  let leftS = 0;

  function put(url: string): void {
    if (!image) {
      image = document.createElement('img');
      image.className = 'heist-badge';
      image.alt = '';
      image.width = image.height = FACE_PX;
      // The bottom stack grows upward, so the face stands above the box without moving it.
      hudSlot(container, 'bottom').prepend(image);
    }
    image.src = url;
    image.hidden = false;
  }

  function hide(): void {
    face = null;
    leftS = 0;
    if (image) image.hidden = true;
  }

  return {
    show(next: Art2dKey | null, seconds: number): void {
      hide();
      if (!next || seconds <= 0) return;
      face = next;
      leftS = seconds;
      const url = loaded.get(next);
      if (url !== undefined) {
        put(url);
        return;
      }
      load(next, (src) => {
        loaded.set(next, src);
        // Only if its line still shows: a late picture never lands beside another line.
        if (face === next) put(src);
      });
    },
    update(dt: number): void {
      if (leftS <= 0) return;
      leftS -= Math.max(dt, 0);
      if (leftS <= 0) hide();
    },
    get face(): Art2dKey | null {
      return face;
    },
    dispose(): void {
      hide();
      image?.remove();
      image = null;
    },
  };
}
