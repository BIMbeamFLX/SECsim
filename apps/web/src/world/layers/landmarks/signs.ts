/**
 * Painted signs of the landmarks in one canvas atlas: the cowork signs with the cohort's logo
 * (Sovereign Engineering, ../../soveng-logo.ts), the bar band, the talks banner and the poncha
 * board.
 */
import { CanvasTexture, SRGBColorSpace } from 'three';
import { drawSovengLogo } from '../../soveng-logo';

/** Edge length of the sign atlas, pixels. */
export const SIGN_ATLAS_PX = 1024;

/** Pixel rectangles of the signs in the atlas: x0, y0, x1, y1 with y down. */
const REGIONS = {
  sec: [0, 0, 1024, 256],
  secWide: [0, 256, 1024, 442],
  bar: [0, 442, 1024, 506],
  talks: [0, 506, 1024, 570],
  poncha: [0, 570, 256, 954],
  pingPong: [272, 584, 912, 936],
} as const;

/** Name of a sign in the atlas. */
export type SignName = keyof typeof REGIONS;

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

function region(name: SignName): { x: number; y: number; w: number; h: number } {
  const [x0, y0, x1, y1] = REGIONS[name];
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function text(g: CanvasRenderingContext2D, value: string, x: number, y: number, size: number,
  colour: string, align: CanvasTextAlign = 'center'): void {
  g.font = `900 ${size}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  g.fillStyle = colour;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(value, x, y);
}

/** Paint the atlas; null where no 2D canvas exists (tests, workers). */
export function createSignTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_ATLAS_PX;
  canvas.height = SIGN_ATLAS_PX;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#202020';
  g.fillRect(0, 0, SIGN_ATLAS_PX, SIGN_ATLAS_PX);

  let r = region('sec');
  g.fillStyle = '#f28c28';
  g.fillRect(r.x, r.y, r.w, r.h);
  g.strokeStyle = '#141414';
  g.lineWidth = 14;
  g.strokeRect(r.x + 10, r.y + 10, r.w - 20, r.h - 20);
  drawSovengLogo(g, r.x + 160, r.y + r.h / 2, 200, '#141414');
  text(g, 'SEC', r.x + 600, r.y + r.h / 2 + 8, 200, '#141414');

  r = region('secWide');
  g.fillStyle = '#141414';
  g.fillRect(r.x, r.y, r.w, r.h);
  drawSovengLogo(g, r.x + 110, r.y + r.h / 2, 150, '#f28c28');
  text(g, 'SEC', r.x + 380, r.y + r.h / 2 + 6, 140, '#f28c28');
  text(g, 'COWORK', r.x + 790, r.y + r.h / 2 + 4, 92, '#f3ead8');

  r = region('bar');
  g.fillStyle = '#303335';
  g.fillRect(r.x, r.y, r.w, r.h);
  text(g, 'BARREIRINHA   BAR CAFÉ', r.x + r.w / 2, r.y + r.h / 2 + 3, 46, '#f6ecd2');

  r = region('talks');
  g.fillStyle = '#101418';
  g.fillRect(r.x, r.y, r.w, r.h);
  text(g, 'TALKS  ·  DEMO DAY  ·  FRIDAY BBQ', r.x + r.w / 2, r.y + r.h / 2 + 3, 42,
    '#8ff0ff');

  r = region('poncha');
  g.fillStyle = '#5b3a22';
  g.fillRect(r.x, r.y, r.w, r.h);
  g.fillStyle = '#1e2421';
  g.fillRect(r.x + 14, r.y + 14, r.w - 28, r.h - 28);
  text(g, 'PONCHA', r.x + r.w / 2, r.y + 90, 44, '#f3efe6');
  text(g, 'today', r.x + r.w / 2, r.y + 160, 34, '#f2c14e');
  text(g, 'NO KYC', r.x + r.w / 2, r.y + 250, 42, '#f3efe6');

  // Two inks on unbleached paper, like a club poster run off at the cowork.
  r = region('pingPong');
  g.save();
  g.translate(r.x, r.y);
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
  g.restore();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.name = 'landmark-signs';
  return texture;
}
