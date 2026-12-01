/**
 * Painted canvas textures of the world (ORDERS-b3.md A1, A2): a canvas is painted in code at
 * once (today's plain look) and painted again once its 2D picture below the asset base has
 * loaded: first the used area of the picture, then the words and glyphs of the code on top.
 * When the picture fails the plain canvas stays.
 */
import { CanvasTexture, SRGBColorSpace } from 'three';
import { ART2D, type Art2dKey, withArt2d } from '../art2d';

/** A crop of a picture in its own pixels: x, y, width, height. */
export type Area = readonly [number, number, number, number];

/** The centred used area of a picture, as its order row names it. */
export function centredArea(key: Art2dKey, width: number, height: number): Area {
  const file = ART2D[key];
  return [(file.width - width) / 2, (file.height - height) / 2, width, height];
}

/** Width over height of an area. */
export function areaAspect(area: Area): number {
  return area[2] / area[3];
}

/** Draw the area of a picture into a rectangle of the canvas. */
export function drawArea(
  g: CanvasRenderingContext2D,
  image: CanvasImageSource,
  area: Area,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  g.drawImage(image, area[0], area[1], area[2], area[3], x, y, width, height);
}

/** Canvas pixels of a plate: the long side `long`, the short side from the aspect. */
export function plateCanvas(widthM: number, heightM: number, long = 512): [number, number] {
  return widthM >= heightM
    ? [long, Math.max(1, Math.round((long * heightM) / widthM))]
    : [Math.max(1, Math.round((long * widthM) / heightM)), long];
}

/** Paints one canvas: with the picture once it is in, or null for the plain code look. */
export type Paint = (g: CanvasRenderingContext2D, image: CanvasImageSource | null) => void;

/**
 * A canvas texture painted plain now and again with the picture of `key` once it has loaded;
 * `onPicture` runs after that repaint. Null where no 2D canvas exists (tests, workers).
 */
export function paintedTexture(
  key: Art2dKey | null,
  width: number,
  height: number,
  paint: Paint,
  onPicture?: () => void,
): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) return null;
  paint(g, null);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (key) {
    void withArt2d(key, (_url, image) => {
      g.clearRect(0, 0, width, height);
      paint(g, image);
      texture.needsUpdate = true;
      onPicture?.();
    });
  }
  return texture;
}
