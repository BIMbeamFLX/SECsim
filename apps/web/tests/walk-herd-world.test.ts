import { existsSync, readFileSync } from 'node:fs';
import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { EXTRAS } from '../src/cinematic/extras.data';
import { GAG_SLOTS, HERD_SLOTS, herdBlock } from '../src/walk/herd';
import { POST_GROUP_BIT } from '../src/world/layers/props/posts';
import {
  createHerdView,
  figureColours,
  HERD_COLOUR,
  HERD_LOOKS,
  HERD_PROPS,
} from '../src/world/walk/herd';
import { installSolids } from '../src/world/walk/solids';

const CROWD = new URL('../public/assets/models/crowd/', import.meta.url);

/** A figure of four vertices, one per region, coloured (0.5, 0.25, 1). */
function quad(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(12), 3));
  geometry.setAttribute('_region', new BufferAttribute(new Float32Array([0, 0.25, 0.5, 0.75]), 1));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(12).fill(0.5), 3));
  return geometry;
}

describe('the cruise herd in the world', () => {
  it('gives every slot a crowd figure with idle, walk and wave', () => {
    const ids = [...HERD_SLOTS, ...GAG_SLOTS].map((slot) => slot.id);
    expect(Object.keys(HERD_LOOKS).sort()).toEqual([...ids].sort());
    // The guide speaks: in colour. The herd behind it is grey.
    expect(HERD_COLOUR.has('herd-0')).toBe(true);
    expect(HERD_SLOTS.filter((slot) => HERD_COLOUR.has(slot.id))).toHaveLength(1);
    if (!existsSync(CROWD)) return;
    for (const name of new Set(Object.values(HERD_LOOKS))) {
      const manifest = JSON.parse(readFileSync(new URL(`${name}/manifest.json`, CROWD), 'utf8'));
      expect(Object.keys(manifest.clips)).toEqual(expect.arrayContaining(['idle', 'walk', 'wave']));
      expect(manifest.license).toBe('CC0-1.0');
    }
  });

  it('shades a grey figure by region and colours a speaking one by its tints', () => {
    const grey = figureColours(quad(), null);
    expect([grey[0], grey[3], grey[6], grey[9]]).toEqual([Math.fround(EXTRAS.fixedShade), 1, 1, 1]);
    const tints = [
      [1, 1, 1],
      [0.2, 0.4, 0.6],
      [1, 0, 0],
      [0.8, 0.6, 0.4],
    ] as const;
    const colour = figureColours(quad(), tints);
    expect([...colour.slice(0, 3)]).toEqual([0.5, 0.5, 0.5]);
    expect([...colour.slice(3, 6)].map((v) => +v.toFixed(3))).toEqual([0.1, 0.2, 0.3]);
    expect([...colour.slice(9, 12)].map((v) => +v.toFixed(3))).toEqual([0.4, 0.3, 0.2]);
  });

  it('stands nothing until the figures load, and in node never loads', () => {
    const view = createHerdView(() => 0);
    view.preload();
    const guide = { id: 'herd-0', x: 0, z: 0, yaw: 0, clip: 'idle', animated: true } as const;
    view.show([{ ...guide, prop: 'paddle' }], 1 / 30);
    expect(view.object.visible).toBe(false);
    expect(HERD_PROPS.paddle.words.join(' ')).toBe('GROUP 7');
    view.dispose();
  });

  it('installs the block as one fixed box out of the camera, and takes it away', () => {
    const made: { half: number[]; groups?: number }[] = [];
    let removed = 0;
    const desc = (half: number[]) => {
      const d: { half: number[]; groups?: number } & Record<string, unknown> = { half };
      d.setTranslation = () => d;
      d.setRotation = () => d;
      d.setCollisionGroups = (groups: number) => {
        d.groups = groups;
        return d;
      };
      return d;
    };
    const physics = {
      rapier: { ColliderDesc: { cuboid: (...half: number[]) => desc(half) } },
      world: {
        createCollider: (d: { half: number[]; groups?: number }) => {
          made.push(d);
          return d;
        },
        removeCollider: () => {
          removed += 1;
        },
      },
    } as unknown as Parameters<typeof installSolids>[0];
    const remove = installSolids(physics, [herdBlock(() => 5)], false);
    expect(made).toHaveLength(1);
    expect(made[0].half).toEqual([3, 1, 1]);
    expect(made[0].groups).toBe((POST_GROUP_BIT << 16) | 0xffff);
    remove();
    remove();
    expect(removed).toBe(1);
    // Without a physics world nothing happens.
    expect(() => installSolids({}, [herdBlock(() => 0)])()).not.toThrow();
  });
});
