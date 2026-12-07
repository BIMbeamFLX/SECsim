/**
 * The Friday barbecue invitation of the week 2 phone game (ORDERS-b4.md W, `b4-bbq-invite`):
 * blank card stock with a grill doodle at the left and an empty ring at the right. The code
 * writes the title and the guests' name tags in the middle and stamps the purple wax blot with
 * the player's own seal glyph (Nostr signs purple) into the ring. Until the card has loaded,
 * and when it fails, the plain title and tags stay.
 */
import { type Art2dKey, cssUrl, withArt2d } from '../art2d';
import { loadResults } from '../cinematic/engine/results';
import { sealGlyph, sealSvg } from '../cinematic/engine/glyph';

/** The card, 640x240 with a deckled transparent edge. */
export const INVITE_ART: Art2dKey = 'missions-bbq-invite';
/** The purple wax blot (batch 3), as on the week 1 papers (interiors/papers.ts WAX_ART). */
export const INVITE_WAX: Art2dKey = 'rooms-wax-purple';

/** Card pixels the code uses: the ring's centre and diameter, the words between doodle and ring. */
export const INVITE_SPOTS = {
  size: [640, 240],
  ring: { x: 531, y: 114.5, diameter: 127 },
  /** The blot is a little smaller than the ring, so the drawn ring frames it. */
  wax: 112,
  /** Left and right edge of the words: after the grill and its smoke, before the ring. */
  words: [172, 452],
} as const;

/** Ink of the glyph pressed into the purple wax. */
const WAX_INK = '#2b1060';

/** Share of a card length in per cent, for CSS. */
function pct(value: number, of: number): string {
  return `${((value / of) * 100).toFixed(2)}%`;
}

/** The player's seal glyph from the intro's SEAL result (the default seal when not played). */
function playerSealSvg(): string {
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  return sealSvg(sealGlyph(loadResults(storage).glyphSeed), WAX_INK);
}

/**
 * Lay the invitation's words on the painted card and stamp the seal. `card` holds the title and
 * the name tags; it gains the picture, the layout and the wax once both pictures are in.
 */
export function paintInvitation(card: HTMLElement): void {
  const [w, h] = INVITE_SPOTS.size;
  void withArt2d(INVITE_ART, (url) => {
    card.style.setProperty('--invite', cssUrl(url));
    const [left, right] = INVITE_SPOTS.words;
    card.style.setProperty('--invite-left', pct(left, w));
    card.style.setProperty('--invite-right', pct(w - right, w));
    card.classList.add('is-painted');
    void withArt2d(INVITE_WAX, (wax) => {
      if (card.querySelector('.mission-invite-wax')) return;
      const { ring } = INVITE_SPOTS;
      const seal = document.createElement('div');
      seal.className = 'mission-invite-wax';
      seal.style.backgroundImage = cssUrl(wax);
      seal.style.left = pct(ring.x, w);
      seal.style.top = pct(ring.y, h);
      seal.style.width = pct(INVITE_SPOTS.wax, w);
      seal.innerHTML = playerSealSvg();
      seal.setAttribute('role', 'img');
      seal.setAttribute('aria-label', 'Purple wax seal with your seal glyph');
      card.append(seal);
    });
  });
}
