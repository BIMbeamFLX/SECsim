/**
 * Registry icons drawn into canvases (the phone map marks, the First Light sign glyphs, the
 * beacon plate mark) in the colours of the code that draws them. An icon becomes a small SVG
 * image once; until it has decoded, and where images do not exist (tests), the canvas keeps its
 * own code drawing.
 */
import { type IconName, iconSource, iconSvg } from './icons';

/** How an icon is painted: its stroke (or Phosphor fill) colour and an optional shape fill. */
export interface IconPaint {
  colour: string;
  /** Fill for the shapes of a stroked icon, e.g. the cream body of the map pin. */
  fill?: string;
  /** Stroke width on the 24 grid of a stroked icon (default 2, as Lucide). */
  stroke?: number;
}

/**
 * A standalone SVG document of an icon in fixed colours. Stroked icons get the fill on their
 * root, so every closed shape takes it; Phosphor icons are filled in the colour itself.
 */
export function iconDocument(name: IconName, paint: IconPaint): string {
  const lib = iconSource(name).lib;
  let svg = iconSvg(name).replace(/ class="[^"]*"/, '').replace(/ aria-hidden="true" focusable="false"/, '');
  svg = svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" color="${paint.colour}" `);
  if (lib !== 'phosphor' && paint.fill) svg = svg.replace('fill="none"', `fill="${paint.fill}"`);
  if (lib !== 'phosphor' && paint.stroke) {
    svg = svg.replace('stroke-width="2"', `stroke-width="${paint.stroke}"`);
  }
  return svg;
}

/** Data URL of an icon document. */
export function iconDataUrl(name: IconName, paint: IconPaint): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconDocument(name, paint))}`;
}

const images = new Map<string, HTMLImageElement | null>();
const waiting = new Map<string, Promise<HTMLImageElement | null>>();

function cacheKey(name: IconName, paint: IconPaint): string {
  return `${name}|${paint.colour}|${paint.fill ?? ''}|${paint.stroke ?? ''}`;
}

/** The decoded icon image, or null while it decodes, when it failed, or without images. */
export function iconImage(name: IconName, paint: IconPaint): HTMLImageElement | null {
  return images.get(cacheKey(name, paint)) ?? null;
}

/** Decode an icon image once; resolves it, or null without image support or on failure. */
export function loadIconImage(name: IconName, paint: IconPaint): Promise<HTMLImageElement | null> {
  const key = cacheKey(name, paint);
  if (images.has(key)) return Promise.resolve(images.get(key) ?? null);
  const known = waiting.get(key);
  if (known) return known;
  const load = new Promise<HTMLImageElement | null>((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = iconDataUrl(name, paint);
  }).then((image) => {
    images.set(key, image);
    waiting.delete(key);
    return image;
  });
  waiting.set(key, load);
  return load;
}

/**
 * Decode a set of icons and run `ready` once all of them are in (also when some failed, so the
 * caller redraws with what it has). Nothing runs without image support.
 */
export function loadIconImages(
  wanted: readonly (readonly [IconName, IconPaint])[],
  ready: () => void,
): void {
  if (typeof Image === 'undefined') return;
  void Promise.all(wanted.map(([name, paint]) => loadIconImage(name, paint))).then(ready);
}
