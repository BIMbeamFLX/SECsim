/**
 * Painted signs of the landmarks in one canvas atlas: the cowork signs with the cohort's logo
 * (Sovereign Engineering, ../../soveng-logo.ts), the bar band, the talks banner, the poncha
 * board and the ping-pong poster. Each cell shows its 2D picture (art2d.ts, ORDERS-b3.md A1)
 * once it has loaded, with the words and the logo of the code on top; until then, and when it
 * fails, the plain code drawing stands in. Every cell has the aspect of its decal, so nothing is
 * stretched (the bar band alone spans facades of different lengths; its plain boards take it).
 */
import { CanvasTexture, SRGBColorSpace } from 'three';
import { type Art2dKey, withArt2d } from '../../../art2d';
import { drawSovengLogo } from '../../soveng-logo';
import { type Area, centredArea, drawArea } from '../../painted';

/** Edge length of the sign atlas, pixels. */
export const SIGN_ATLAS_PX = 1024;

/** Pixel rectangles of the signs in the atlas: x0, y0, x1, y1 with y down. */
const REGIONS = {
  // 914 x 256: the rooftop plate is 8.2 x 2.3 m.
  sec: [55, 0, 969, 256],
  // 1024 x 186: the gate fascia is 4.1 x 0.75 m.
  secWide: [0, 256, 1024, 442],
  bar: [0, 442, 1024, 506],
  // 1024 x 63: the hall banner is 11.4 x 0.7 m.
  talks: [0, 506, 1024, 569],
  // 256 x 360: the A-frame face is 0.64 m wide and 0.9 m along its slope.
  poncha: [0, 569, 256, 929],
  pingPong: [272, 584, 912, 936],
} as const;

/** Name of a sign in the atlas. */
export type SignName = keyof typeof REGIONS;

/** The picture of each sign and the part of it the cell shows. */
export const SIGN_ART: Record<SignName, { readonly key: Art2dKey; readonly area: Area }> = {
  sec: { key: 'world-rooftop-sign', area: centredArea('world-rooftop-sign', 914, 256) },
  secWide: { key: 'world-gate-sign', area: centredArea('world-gate-sign', 1024, 186) },
  bar: { key: 'world-bar-band', area: [0, 0, 1024, 64] },
  talks: { key: 'world-talks-banner', area: [0, 0, 1024, 64] },
  poncha: { key: 'world-poncha-board', area: centredArea('world-poncha-board', 512, 768) },
  pingPong: { key: 'world-pingpong-poster', area: centredArea('world-pingpong-poster', 932, 512) },
};

function toUv([x0, y0, x1, y1]: readonly number[]): readonly [number, number, number, number] {
  const n = SIGN_ATLAS_PX;
  return [x0 / n, 1 - y1 / n, x1 / n, 1 - y0 / n];
}

/** UV rectangles (u0, v0, u1, v1) of the signs, for MeshBuilder.decal. */
export const SIGN_UV: Record<SignName, readonly [number, number, number, number]> = {
  sec: toUv(REGIONS.sec),
  secWide: toUv(REGIONS.secWide),
  bar: toUv(REGIONS.bar),
  talks: toUv(REGIONS.talks),
  poncha: toUv(REGIONS.poncha),
  pingPong: toUv(REGIONS.pingPong),
};

/** Pixel rectangle of a sign in the atlas. */
export function signRegion(name: SignName): { x: number; y: number; w: number; h: number } {
  const [x0, y0, x1, y1] = REGIONS[name];
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function text(g: CanvasRenderingContext2D, value: string, x: number, y: number, size: number,
  colour: string, align: CanvasTextAlign = 'center', maxWidth?: number): void {
  g.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  g.fillStyle = colour;
  g.textAlign = align;
  g.textBaseline = 'middle';
  if (maxWidth === undefined) g.fillText(value, x, y);
  else g.fillText(value, x, y, maxWidth);
}

/** The pictures that have loaded, by sign. */
export type SignPictures = Partial<Record<SignName, CanvasImageSource>>;

/** Draw the picture of a sign into its whole cell. */
function picture(g: CanvasRenderingContext2D, name: SignName, image: CanvasImageSource): void {
  const r = signRegion(name);
  drawArea(g, image, SIGN_ART[name].area, r.x, r.y, r.w, r.h);
}

/** Paint every cell of the atlas: the picture where it has loaded, then the words. */
export function paintSignAtlas(g: CanvasRenderingContext2D, pictures: SignPictures): void {
  g.fillStyle = '#202020';
  g.fillRect(0, 0, SIGN_ATLAS_PX, SIGN_ATLAS_PX);

  // Rooftop plate: orange field in a riveted frame; the logo left, "SEC" right.
  let r = signRegion('sec');
  let image = pictures.sec;
  if (image) picture(g, 'sec', image);
  else {
    g.fillStyle = '#f28c28';
    g.fillRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = '#141414';
    g.lineWidth = 14;
    g.strokeRect(r.x + 10, r.y + 10, r.w - 20, r.h - 20);
  }
  drawSovengLogo(g, r.x + 160, r.y + r.h / 2, 190, '#141414');
  text(g, 'SEC', r.x + 565, r.y + r.h / 2 + 8, 200, '#141414', 'center', 560);

  // Gate fascia: enamel board with brass screws near both ends.
  r = signRegion('secWide');
  image = pictures.secWide;
  if (image) picture(g, 'secWide', image);
  else {
    g.fillStyle = '#141414';
    g.fillRect(r.x, r.y, r.w, r.h);
  }
  drawSovengLogo(g, r.x + 165, r.y + r.h / 2, 140, '#f28c28');
  text(g, 'SEC', r.x + 395, r.y + r.h / 2 + 6, 136, '#f28c28');
  text(g, 'COWORK', r.x + 765, r.y + r.h / 2 + 4, 92, '#f3ead8', 'center', 370);

  r = signRegion('bar');
  image = pictures.bar;
  if (image) picture(g, 'bar', image);
  else {
    g.fillStyle = '#303335';
    g.fillRect(r.x, r.y, r.w, r.h);
  }
  text(g, 'BARREIRINHA   BAR CAFÉ', r.x + r.w / 2, r.y + r.h / 2 + 3, 46, '#f6ecd2');

  // LED housing, seamless: tiled at its own scale along the cell.
  r = signRegion('talks');
  image = pictures.talks;
  if (image) {
    const [sx, sy, sw, sh] = SIGN_ART.talks.area;
    const tile = (sw * r.h) / sh;
    g.save();
    g.beginPath();
    g.rect(r.x, r.y, r.w, r.h);
    g.clip();
    for (let x = r.x; x < r.x + r.w; x += tile) {
      g.drawImage(image, sx, sy, sw, sh, x, r.y, tile, r.h);
    }
    g.restore();
  } else {
    g.fillStyle = '#101418';
    g.fillRect(r.x, r.y, r.w, r.h);
  }
  text(g, 'TALKS  ·  DEMO DAY  ·  FRIDAY BBQ', r.x + r.w / 2, r.y + r.h / 2 + 3, 42,
    '#8ff0ff');

  // Chalkboard: the painted face keeps its aspect; the A-frame wood fills the side strips.
  r = signRegion('poncha');
  image = pictures.poncha;
  g.fillStyle = '#5b3a22';
  g.fillRect(r.x, r.y, r.w, r.h);
  if (image) {
    const [, , sw, sh] = SIGN_ART.poncha.area;
    const scale = Math.min(r.w / sw, r.h / sh);
    const w = sw * scale;
    const h = sh * scale;
    drawArea(g, image, SIGN_ART.poncha.area, r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h);
  } else {
    g.fillStyle = '#1e2421';
    g.fillRect(r.x + 14, r.y + 14, r.w - 28, r.h - 28);
  }
  text(g, 'PONCHA', r.x + r.w / 2, r.y + 82, 44, '#f3efe6', 'center', r.w - 48);
  text(g, 'today', r.x + r.w / 2, r.y + 146, 34, '#f2c14e');
  text(g, 'NO KYC', r.x + r.w / 2, r.y + 226, 42, '#f3efe6', 'center', r.w - 48);

  // Two inks on unbleached paper, like a club poster run off at the cowork.
  r = signRegion('pingPong');
  image = pictures.pingPong;
  g.save();
  g.translate(r.x, r.y);
  if (image) {
    drawArea(g, image, SIGN_ART.pingPong.area, 0, 0, r.w, r.h);
    // The words sit in the empty top quarter of the paper.
    text(g, 'SEC  /  COWORK', 30, 26, 24, '#fa822f', 'left', 300);
    text(g, 'PING PONG', 28, 64, 50, '#222327', 'left', r.w - 56);
  } else {
    g.fillStyle = '#f9e8c5';
    g.fillRect(0, 0, r.w, r.h);
    g.fillStyle = '#222327';
    g.fillRect(18, 18, r.w - 36, r.h - 36);
    g.save();
    g.translate(136, 155);
    g.rotate(-0.57);
    g.fillStyle = '#fa822f';
    g.fillRect(-20, 51, 40, 105);
    g.beginPath();
    g.ellipse(0, 0, 78, 92, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.fillStyle = '#f9e8c5';
    g.beginPath();
    g.arc(61, 65, 16, 0, Math.PI * 2);
    g.fill();
    text(g, 'SEC  /  COWORK', 252, 78, 31, '#fa822f', 'left');
    text(g, 'PING', 248, 155, 98, '#f9e8c5', 'left');
    text(g, 'PONG', 248, 246, 98, '#f9e8c5', 'left');
  }
  g.restore();
}

/** Paint the atlas; null where no 2D canvas exists (tests, workers). */
export function createSignTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_ATLAS_PX;
  canvas.height = SIGN_ATLAS_PX;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const pictures: SignPictures = {};
  paintSignAtlas(g, pictures);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.name = 'landmark-signs';
  for (const name of Object.keys(SIGN_ART) as SignName[]) {
    void withArt2d(SIGN_ART[name].key, (_url, image) => {
      pictures[name] = image;
      paintSignAtlas(g, pictures);
      texture.needsUpdate = true;
    });
  }
  return texture;
}
