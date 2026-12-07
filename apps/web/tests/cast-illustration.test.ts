import { Texture, TextureLoader } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { makeCastIllustration } from '../src/npc/castIllustration';
import { NPCS } from '../src/npc/data';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('provides a distinct bundled silhouette for every named street actor and story model', () => {
  vi.stubGlobal('document', {});
  const load = vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture());
  const ids = [...NPCS.map(npc => npc.id), 'builder', 'mapsky', 'bowline', 'avo', 'graca', 'rudi',
    'sicher', 'maxi', 'racoodni', 'senhor-to', 'farmer', 'handpacker', 'honeybadger', 'saltmonster'];
  for (const id of ids) {
    const figure = makeCastIllustration(id, 1.7);
    expect(figure?.object.name).toBe('cast-illustration:' + id);
    figure?.dispose();
  }
  expect(new Set(load.mock.calls.map(([url]) => url)).size).toBe(ids.length);
  expect(makeCastIllustration('unknown', 1.7)).toBeNull();
});

it('anchors the feet, limits width and ignores a late texture after the scene closes', () => {
  vi.stubGlobal('document', {});
  const texture = new Texture({ width: 200, height: 100 } as HTMLImageElement);
  const load = vi.spyOn(TextureLoader.prototype, 'load').mockReturnValue(texture);
  const release = vi.spyOn(texture, 'dispose');
  const draw = vi.fn();
  const actor = makeCastIllustration('secrab', 1, 1.2, draw)!;
  const loaded = load.mock.calls[0][1]!;
  loaded(texture);
  expect(actor.object.center.y).toBe(0);
  expect(actor.object.scale.toArray()).toEqual([1.2, 0.6, 1]);
  actor.dispose();
  actor.dispose();
  loaded(texture);
  expect(draw).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
});

it("stands the Builder's painted body in the rooms at the model height, feet on the floor", async () => {
  const { BUILDER_BODY_ART, BUILDER_BODY_ROWS, paintedBuilder } = await import('../src/interiors/cast');
  const { art2dUrl, ART2D } = await import('../src/art2d');
  expect(art2dUrl(BUILDER_BODY_ART, '/')).toBe('/assets/art2d/rooms/builder-body.webp');
  expect([ART2D[BUILDER_BODY_ART].width, ART2D[BUILDER_BODY_ART].height]).toEqual([512, BUILDER_BODY_ROWS.height]);
  const image = { naturalWidth: 512, naturalHeight: 1024, width: 512, height: 1024 } as HTMLImageElement;
  const body = paintedBuilder(image, 1.73);
  const rows = BUILDER_BODY_ROWS;
  expect(body.object.center.y).toBeCloseTo((rows.height - rows.feet) / rows.height);
  // The figure (hood to soles) is 1.73 m; the picture keeps its 1:2 shape.
  const [w, h] = body.object.scale.toArray();
  expect((h * (rows.feet - rows.top)) / rows.height).toBeCloseTo(1.73);
  expect(h / w).toBeCloseTo(2);
  body.dispose();
});

it('has the cutout of Zé Espetada ready for the barbecue chef', () => {
  vi.stubGlobal('document', {});
  vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture());
  const ze = makeCastIllustration('ze', 1.72);
  expect(ze?.object.name).toBe('cast-illustration:ze');
  ze?.dispose();
});
