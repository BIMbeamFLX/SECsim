import { Sprite, SpriteMaterial, SRGBColorSpace, TextureLoader } from 'three';

const art = import.meta.glob<string>('./cutouts/*.webp', {
  eager: true, import: 'default', query: '?url&no-inline',
});

/** A foot-anchored illustration of the same actor while its production model is unavailable. */
export function makeCastIllustration(id: string, heightM: number, maxWidthM = Infinity, draw?: () => void) {
  const url = art[`./cutouts/${id}.webp`];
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
