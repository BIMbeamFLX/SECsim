/**
 * Painted Demo Day plates of the phone games, weeks 2 to 5 (ORDERS-b4.md D). Each picture
 * replaces the drawing of one code plate in `plates/`, the way the levada terraces do (week 1).
 * The moving parts stay code in the plate's own viewBox, over the picture: the ball and its
 * path, the cue line, the buoy markers, the hose stream and the deck monitor. Until a picture
 * has loaded, and when it fails, the code plate stays whole.
 */
import { type Art2dKey, withArt2d } from '../art2d';

/** Picture of each plate; the bank has one per `data-stage`. */
export const PLATE_ART = {
  lido: 'missions-plates-lido',
  pool: 'missions-plates-pool',
  harbour: 'missions-plates-harbour',
  'bank-atm': 'missions-plates-bank-atm',
  'bank-statement': 'missions-plates-bank-statement',
  'bank-barber': 'missions-plates-bank-barber',
  'bank-payout': 'missions-plates-bank-payout',
} as const satisfies Record<string, Art2dKey>;

/** The thermal slip of the week 3 street ATM (b4-w-atm-slip), under the phone's ATM plate. */
export const ATM_SLIP_ART: Art2dKey = 'world-atm-slip';

/** A plate with a picture. */
export type PlateArtName = keyof typeof PLATE_ART;

/** The code parts that stay over the picture: the games hold handles to these nodes. */
export const PLATE_OVERLAY = '[data-ball],[data-line],[data-markers],.mission-stream,[data-overlay]';

/** The viewBox of a plate's SVG markup: width and height. */
export function plateBox(markup: string): [number, number] {
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(markup);
  return box ? [Number(box[1]), Number(box[2])] : [0, 0];
}

/**
 * Swap the drawing of a code plate for its picture. The overlay nodes are kept, not copied, so
 * the game's handles to the ball, line and markers stay live. The picture fills the viewBox
 * (`slice`: the bank's 720x229 crops 0.1 %, nothing is stretched).
 */
export function paintPlate(svg: SVGSVGElement, url: string): void {
  const [, , width, height] = (svg.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
  if (!(width > 0 && height > 0)) return;
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
  image.setAttribute('href', url);
  image.setAttribute('width', String(width));
  image.setAttribute('height', String(height));
  image.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const keep = [...svg.querySelectorAll(PLATE_OVERLAY)].filter(
    (part) => !part.parentElement?.closest(PLATE_OVERLAY),
  );
  svg.replaceChildren(image, ...keep);
  svg.classList.add('is-painted');
}

/** Ask for the picture of a plate frame and swap it in once it has loaded. */
export function usePlateArt(frame: HTMLElement, name: PlateArtName): HTMLElement {
  void withArt2d(PLATE_ART[name], (url) => {
    const svg = frame.querySelector('svg');
    if (svg) paintPlate(svg, url);
  });
  return frame;
}
