import { Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader } from 'three';
import { ART2D, art2dUrl, type Art2dKey } from '../art2d';

const art = import.meta.glob<string>('./cutouts/*.webp', {
  eager: true, import: 'default', query: '?url&no-inline',
});

/**
 * An actor's cutout below the asset base, for one not bundled here: its art2d row
 * `cutouts-<id>` (tools/assets/art2d.json); undefined if it has none.
 */
function servedCutout(id: string): string | undefined {
  const key = `cutouts-${id}`;
  return key in ART2D ? art2dUrl(key as Art2dKey) : undefined;
}

/**
 * A foot-anchored illustration of the same actor while its production model is unavailable:
 * its bundled cutout, else its cutout from the asset base; null if it has neither.
 */
export function makeCastIllustration(id: string, heightM: number, maxWidthM = Infinity, draw?: () => void) {
  const url = art[`./cutouts/${id}.webp`] ?? servedCutout(id);
  if (!url || typeof document === 'undefined') return null;
  const material = new SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  const object = new Sprite(material);
  object.name = 'cast-illustration:' + id;
  object.center.set(0.5, 0);
  object.visible = false;
  let closed = false;
  const texture = new TextureLoader().load(url, loaded => {
    if (closed) return;
    const aspect = loaded.image.width / loaded.image.height;
    const height = Math.min(heightM, maxWidthM / aspect);
    object.scale.set(height * aspect, height, 1);
    object.visible = true;
    draw?.();
  });
  texture.colorSpace = SRGBColorSpace;
  material.map = texture;
  return { object, update() {}, dispose() {
    if (closed) return;
    closed = true;
    object.removeFromParent();
    material.dispose();
    texture.dispose();
  } };
}
