/**
 * Papers of the week 1 rooms (ORDERS-b3.md A2): Gigi's notice sheet on the courtyard board and
 * as the inspect card, Rudi's folded note and the wax blots. The pictures are blank paper; the
 * captain's picture, the words and the seal glyphs are code on top. Until a picture has loaded,
 * and when it fails, the plain code look stays (boxes on the board, dark cards).
 */
import {
  CanvasTexture, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';
import { type Art2dKey, cssUrl, loadArt2d, withArt2d } from '../art2d';
import { ICON_PATHS } from '../lockin/art';
import { ICONS } from '../lockin/rooms/w1';
import { iconSvg } from '../ui/icons';
import { type Area, centredArea, drawArea } from '../world/painted';

/** The notice sheet as a 3D texture on the courtyard board. */
export const DAWN_BOARD_ART: Art2dKey = 'rooms-dawn-notice-board';
/** The notice sheet as the inspect card. */
export const DAWN_CARD_ART: Art2dKey = 'rooms-dawn-notice-card';
/** Rudi's folded note. */
export const RUDI_NOTE_ART: Art2dKey = 'rooms-rudi-note';
/** Wax blots: orange signed by Rudi, grey a different key, purple the Nostr seal (week 2). */
export const WAX_ART = {
  orange: 'rooms-wax-orange',
  grey: 'rooms-wax-grey',
  purple: 'rooms-wax-purple',
} as const satisfies Record<string, Art2dKey>;

/**
 * Papers of the week 2 and 3 rooms (ORDERS-b4.md W), textured planes of kit.ts: the two
 * reading lists on the tube-post board (BrainOrb's left, Shadrach's right, as the station
 * names them), the courier screens and the press label. Blank pictures; nothing is written on.
 */
export const READING_LIST_ART = {
  brainorb: 'rooms-reading-lists-brainorb',
  shadrach: 'rooms-reading-lists-shadrach',
} as const satisfies Record<string, Art2dKey>;
/** `account`: the bank's free sign-up screen (grey); `checker`: the receiver's, Nostr purple. */
export const COURIER_SCREEN_ART = {
  account: 'rooms-courier-screens-account',
  checker: 'rooms-courier-screens-checker',
} as const satisfies Record<string, Art2dKey>;
/** The label press's one printed label (guest rooms, week 3). */
export const PRESS_LABEL_ART: Art2dKey = 'rooms-press-label';

/** The plane pictures a room's stations use. */
export function roomPlaneArt(props: readonly string[]): Art2dKey[] {
  return props.flatMap((prop): Art2dKey[] =>
    prop === 'notice' ? Object.values(READING_LIST_ART)
      : prop === 'account' || prop === 'checker' ? [COURIER_SCREEN_ART[prop]]
        : prop === 'reader' ? [PRESS_LABEL_ART] : []);
}

/** The sheet inside its 128 x 256 board picture. */
export const DAWN_BOARD_AREA: Area = centredArea(DAWN_BOARD_ART, 128, 244);

/** A sheet on the board: 0.44 x 0.84 m, the aspect of its used area. */
export const DAWN_SHEET = { widthM: 0.44, heightM: 0.84, centreY: 1.47 } as const;

/** Spots on the board sheet, in its 128 x 244 canvas: the photo frame and the seal circle. */
export const DAWN_BOARD_SPOTS = {
  photo: [12, 21, 46, 58],
  seal: [93, 200, 24],
} as const;

const cutouts = import.meta.glob<string>('../npc/cutouts/gigi.webp', {
  eager: true, import: 'default', query: '?url&no-inline',
});

/** Gigi's cutout, the captain's picture on the notices (he signs them, encounters.ts). */
// needs Gigi's release
export const CAPTAIN_PICTURE_URL: string | undefined = cutouts['../npc/cutouts/gigi.webp'];

/** Ink of the prints, as in the lock-in room. */
const INK = '#1b1510';

/** The icon names of a print, in reading order. */
export function printIcons(print: string): string[] {
  return [...print].map((digit) => ICONS[Number(digit)]);
}

/** A print as a 2 x 2 block of icons: an inline SVG that needs no shared defs. */
export function sealSvg(print: string): string {
  const names = printIcons(print);
  const cells = names.map((name, i) =>
    `<g transform="translate(${(i % 2) * 40} ${Math.floor(i / 2) * 40})">${ICON_PATHS[name]}</g>`);
  return (
    `<svg class="interior-print" viewBox="0 0 80 80" role="img" aria-label="${names.join(' ')}">` +
    `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">` +
    `${cells.join('')}</g></svg>`
  );
}

/** Draw a print as a 2 x 2 block of icons into a canvas, centred at (x, y), `size` wide. */
export function drawSeal(g: CanvasRenderingContext2D, print: string, x: number, y: number,
  size: number): void {
  if (typeof Path2D === 'undefined') return;
  const scale = size / 80;
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(scale, scale);
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const [i, name] of printIcons(print).entries()) {
    g.save();
    g.translate((i % 2) * 40, Math.floor(i / 2) * 40);
    for (const [, tag, attrs] of ICON_PATHS[name].matchAll(/<(path|circle)([^>]*)\/>/g)) {
      const pairs = [...attrs.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]);
      const a = Object.fromEntries(pairs);
      const shape = new Path2D(tag === 'path' ? a.d : undefined);
      if (tag === 'circle') shape.arc(+a.cx, +a.cy, +a.r, 0, Math.PI * 2);
      if (a.fill && a.fill !== 'none') {
        g.fillStyle = a.fill;
        g.fill(shape);
      }
      g.stroke(shape);
    }
    g.restore();
  }
  g.restore();
}

/**
 * Paint one notice sheet of the board: the paper, the captain's picture in its frame and the
 * signer's print in the seal circle.
 */
export function paintDawnSheet(g: CanvasRenderingContext2D, image: CanvasImageSource,
  portrait: CanvasImageSource | null, print: string): void {
  const [, , w, h] = DAWN_BOARD_AREA;
  drawArea(g, image, DAWN_BOARD_AREA, 0, 0, w, h);
  if (portrait) {
    // Head and shoulders: the top of the full-length cutout, cropped to the frame.
    const [x, y, fw, fh] = DAWN_BOARD_SPOTS.photo;
    const pw = 'width' in portrait ? Number(portrait.width) : 0;
    const ph = 'height' in portrait ? Number(portrait.height) : 0;
    g.fillStyle = '#e9dcc0';
    g.fillRect(x, y, fw, fh);
    if (pw > 0 && ph > 0) g.drawImage(portrait, 0, 0, pw, (pw * fh) / fw, x, y, fw, fh);
  }
  const [sx, sy, r] = DAWN_BOARD_SPOTS.seal;
  drawSeal(g, print, sx, sy, r * 1.3);
}

let boardPicture: HTMLImageElement | null = null;
let captainPicture: HTMLImageElement | null = null;

/** Load an image by URL; null when it fails or there is no DOM. */
function loadImage(url: string | undefined): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    // Before src: the picture is painted into a canvas texture; CORS keeps it untainted.
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/** The board picture once it has loaded (rooms built before it use the plain boxes). */
export function dawnBoardPicture(): HTMLImageElement | null {
  return boardPicture;
}

/** Load the board picture and the captain's picture; true when the board can be painted. */
export async function loadDawnBoard(): Promise<boolean> {
  const [board, captain] = await Promise.all([
    loadArt2d(DAWN_BOARD_ART),
    loadImage(CAPTAIN_PICTURE_URL),
  ]);
  boardPicture = board;
  captainPicture = captain;
  return board !== null;
}

/**
 * The three painted sheets of the board, in front of its cork at (ox, oz), one per notice;
 * null without a picture or a DOM.
 */
export function createDawnSheets(ox: number, oz: number, prints: readonly string[]):
  { root: Group; dispose(): void } | null {
  if (!boardPicture || typeof document === 'undefined') return null;
  const root = new Group();
  root.name = 'dawn-notice-sheets';
  const geometry = new PlaneGeometry(DAWN_SHEET.widthM, DAWN_SHEET.heightM);
  const materials: MeshStandardMaterial[] = [];
  const [, , w, h] = DAWN_BOARD_AREA;
  for (const [i, x] of [-0.52, 0, 0.52].entries()) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    if (!g) continue;
    paintDawnSheet(g, boardPicture, captainPicture, prints[i]);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    const material = new MeshStandardMaterial({ map, roughness: 0.9, side: DoubleSide });
    materials.push(material);
    const sheet = new Mesh(geometry, material);
    sheet.position.set(ox + x, DAWN_SHEET.centreY, oz - 0.093);
    sheet.receiveShadow = true;
    root.add(sheet);
  }
  return { root, dispose() {
    geometry.dispose();
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
  } };
}

/**
 * Lay an inspect card on its painted paper: the heading and the words move onto the picture,
 * `extra` adds what the paper carries (photo, seal). Nothing changes when the picture fails.
 */
function onPaper(card: HTMLElement, key: Art2dKey, kind: string,
  extra: (paper: HTMLElement) => void): void {
  void withArt2d(key, (url) => {
    if (!card.isConnected && card.parentElement === null) return;
    const paper = document.createElement('div');
    paper.className = `interior-paper is-${kind}`;
    paper.style.setProperty('--paper', cssUrl(url));
    const words = document.createElement('div');
    words.className = 'interior-paper-words';
    for (const node of [...card.childNodes]) {
      if (node instanceof HTMLButtonElement) break;
      if (node instanceof HTMLBRElement) node.remove();
      else words.append(node);
    }
    paper.append(words);
    extra(paper);
    card.prepend(paper);
    card.classList.add('is-painted');
  });
}

/** Gigi's notice card: the captain's picture in the frame, the signer's print in the seal. */
export function paintNoticeCard(card: HTMLElement, print: string): void {
  onPaper(card, DAWN_CARD_ART, 'notice', (paper) => {
    if (CAPTAIN_PICTURE_URL) {
      const photo = document.createElement('div');
      photo.className = 'interior-paper-photo';
      photo.style.backgroundImage = cssUrl(CAPTAIN_PICTURE_URL);
      photo.setAttribute('role', 'img');
      // needs Gigi's release
      photo.setAttribute('aria-label', 'Picture of Gigi');
      paper.append(photo);
    }
    const seal = document.createElement('div');
    seal.className = 'interior-paper-seal';
    seal.innerHTML = sealSvg(print);
    paper.append(seal);
  });
}

/** Rudi's folded note; the blot is stamped when the seal is inspected. */
export function paintRudiNote(card: HTMLElement): void {
  onPaper(card, RUDI_NOTE_ART, 'note', () => undefined);
}

/**
 * Stamp a wax blot with the seal glyph into the note's seal circle: orange when Rudi signed,
 * grey for a different key. Without the painted note, the card border shows it (CSS).
 */
export function stampRudiNote(card: HTMLElement, authentic: boolean): void {
  const key = authentic ? WAX_ART.orange : WAX_ART.grey;
  void withArt2d(key, (url) => {
    const paper = card.querySelector<HTMLElement>('.interior-paper');
    if (!paper || paper.querySelector('.interior-wax')) return;
    const wax = document.createElement('div');
    wax.className = `interior-wax is-${authentic ? 'orange' : 'grey'}`;
    wax.style.backgroundImage = cssUrl(url);
    wax.innerHTML = iconSvg('seal', { size: 's' });
    wax.setAttribute('role', 'img');
    wax.setAttribute('aria-label', authentic ? 'Orange wax seal' : 'Grey wax seal');
    paper.append(wax);
  });
}
