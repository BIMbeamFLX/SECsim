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
