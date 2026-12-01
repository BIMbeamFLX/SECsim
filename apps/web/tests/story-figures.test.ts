import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Group, Mesh, Scene, Texture, TextureLoader } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

const load = vi.hoisted(() => ({ fail: false, dispose: vi.fn() }));
vi.mock('../src/player/avatar/model', () => ({
  loadCharacterModel: async () => {
    if (load.fail) throw new Error('HTTP 404');
    const object = new Group();
    object.add(new Mesh());
    return { object, scene: object, joints: {}, clips: [], dispose: load.dispose };
  },
}));
vi.mock('../src/player/avatar/animator', () => ({
  createAnimator: () => ({ update: vi.fn(), dispose: vi.fn() }),
}));

const { addStoryFigure, STORY_HEIGHTS, storyFigureFile } = await import('../src/npc/storyFigures');

/** The app's public folder: the asset base of a local checkout. */
const PUBLIC = 'public';
const HUMANS = ['avo', 'bowline', 'graca', 'mapsky', 'maxi', 'rudi', 'senhor-to', 'sicher'] as const;
const INSTALLED = HUMANS.every(id => existsSync(join(PUBLIC, storyFigureFile(id))));

/** The JSON chunk of a GLB file. */
function glbJson(path: string): {
  skins?: { joints: number[] }[]; animations?: { name: string }[]; extensionsUsed?: string[];
} {
  const data = readFileSync(path);
  return JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'));
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

afterEach(() => {
  load.fail = false;
  load.dispose.mockClear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('story figures', () => {
  it('reads the nine figures below the asset base, never from the app folder', () => {
    expect(storyFigureFile('graca')).toBe('assets/models/story/graca.glb');
    expect(Object.keys(STORY_HEIGHTS).sort()).toEqual([...HUMANS, 'racoodni'].sort());
  });

  it('places the anchor at once and loads nothing without a document', () => {
    const world = new Group();
    const anchor = addStoryFigure(world, 'sicher', 1, 2, 3, 0.5);
    expect(anchor.parent).toBe(world);
    expect(anchor.position.toArray()).toEqual([1, 2, 3]);
    expect(anchor.rotation.y).toBe(0.5);
    expect(anchor.children).toHaveLength(0);
  });

  it('mounts the rigged figure and releases it when the room closes', async () => {
    vi.stubGlobal('document', {});
    const scene = new Scene();
    const room = new Group();
    scene.add(room);
    const drawn = vi.fn();
    const anchor = addStoryFigure(room, 'avo', 0, 0, 0, 0, drawn);
    await flush();
    expect(anchor.children).toHaveLength(1);
    expect(drawn).toHaveBeenCalledTimes(1);
    room.removeFromParent();
    expect(load.dispose).toHaveBeenCalledTimes(1);
  });

  it('drops a figure whose room closed during the load', async () => {
    vi.stubGlobal('document', {});
    const room = new Group();
    const anchor = addStoryFigure(room, 'maxi', 0, 0, 0);
    await flush();
    expect(anchor.children).toHaveLength(0);
    expect(load.dispose).toHaveBeenCalledTimes(1);
  });

  it('shows the bundled illustration when the file is missing, never an error', async () => {
    vi.stubGlobal('document', {});
    vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture());
    load.fail = true;
    const scene = new Scene();
    const anchor = addStoryFigure(scene as unknown as Group, 'graca', 0, 0, 0);
    await flush();
    expect(anchor.children.map(child => child.name)).toEqual(['cast-illustration:graca']);
  });

  it.skipIf(!INSTALLED)('installed humans are rigged with idle, walk and run, meshopt packed', () => {
    for (const id of HUMANS) {
      const json = glbJson(join(PUBLIC, storyFigureFile(id)));
      expect(json.skins?.[0].joints).toHaveLength(24);
      expect(json.animations?.map(a => a.name).sort()).toEqual(['idle', 'run', 'walk']);
      expect(json.extensionsUsed).toContain('EXT_meshopt_compression');
    }
    const racoodni = join(PUBLIC, storyFigureFile('racoodni'));
    if (existsSync(racoodni)) expect(glbJson(racoodni).skins ?? []).toHaveLength(0);
  });
});
