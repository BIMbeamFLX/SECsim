import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  type MeshStandardMaterial,
  MeshStandardMaterial as Standard,
  Texture,
} from 'three';
import { describe, expect, it } from 'vitest';
import {
  cutToAtlas,
  dressExtra,
  extraGrey,
  extraMaterial,
  greyFigure,
  greyRgb,
  keepsColour,
  opaqueTriangles,
  speakingFigures,
} from '../src/cinematic/extras';
import { EXTRAS, KEEP_COLOUR, SPEAKER_FIGURES } from '../src/cinematic/extras.data';
import { passengers } from '../src/cinematic/scenes/cabin/layout';
import { buildPassengers, SEAT_FIGURES } from '../src/cinematic/scenes/cabin/people';
import { LINES } from '../src/cinematic/script/lines';

/** A textured, cut-out figure stand-in: one quad, like a cast file's atlas mesh. */
function texturedFigure(): { root: Group; mesh: Mesh; texture: Texture; material: Standard } {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(12), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const texture = new Texture();
  const material = new Standard({ map: texture, alphaTest: 0.5, color: 0xff0000 });
  const mesh = new Mesh(geometry, material);
  const root = new Group();
  root.add(mesh);
  return { root, mesh, texture, material };
}

describe('intro grey extras', () => {
  it('names a figure (or none) for every speaker of the intro lines', () => {
    const speakers = new Set(LINES.flatMap((line) => (line.speaker ? [line.speaker] : [])));
    for (const speaker of speakers) expect(SPEAKER_FIGURES[speaker], speaker).toBeDefined();
  });

  it('keeps colour on the speakers and Dona Graça, greys everyone else', () => {
    const speaking = speakingFigures();
    expect([...speaking].sort()).toEqual(['builder', 'cruise-guide', 'pax_neighbour']);
    for (const id of ['builder', 'pax_neighbour', 'cruise-guide', ...KEEP_COLOUR]) {
      expect(keepsColour(id), id).toBe(true);
    }
    for (const id of new Set([...Object.values(SEAT_FIGURES), 'tourist', 'waiter'])) {
      expect(keepsColour(id), id).toBe(false);
    }
    // A figure counts only through a line: without the guide's line the guide is an extra.
    const noGuide = LINES.filter((line) => line.speaker !== 'GUIDE');
    expect(speakingFigures(noGuide).has('cruise-guide')).toBe(false);
  });

  it('picks a fixed grey of the data file per key', () => {
    for (const key of ['a', 'seat:2:3', 'cruise:0', 'bystander:4']) {
      expect(EXTRAS.greys).toContain(extraGrey(key));
      expect(extraGrey(key)).toBe(extraGrey(key));
    }
    const used = new Set(Array.from({ length: 40 }, (_, i) => extraGrey(`seat:${i}`)));
    expect(used.size).toBe(EXTRAS.greys.length);
  });

  it('keeps the triangles whose atlas cover is opaque', () => {
    // Opaque on the left half of the atlas.
    const alphaAt = (u: number): number => (u < 0.5 ? 1 : 0);
    const uv = [0, 0, 0.4, 0, 0, 0.4, 0.6, 0, 1, 0, 1, 0.4, 0.3, 0, 0.9, 0, 0.6, 0.5];
    const kept = opaqueTriangles([0, 1, 2, 3, 4, 5, 6, 7, 8], 9, uv, alphaAt);
    expect(kept).toEqual([0, 1, 2]);
    // Without an index, every three vertices are one triangle.
    expect(opaqueTriangles(null, 6, uv, alphaAt)).toEqual([0, 1, 2]);
  });

  it('reads quantised texture coordinates as the files store them', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(18), 3));
    // Two triangles, left and right half of the atlas, as normalised 16 bit integers.
    const q = (x: number): number => Math.round(x * 65535);
    const uv = [0, 0, 0.4, 0, 0, 0.4, 0.6, 0, 1, 0, 1, 0.4].map(q);
    geometry.setAttribute('uv', new BufferAttribute(new Uint16Array(uv), 2, true));
    cutToAtlas(geometry, (u) => (u < 0.5 ? 1 : 0));
    expect(Array.from(geometry.getIndex()?.array ?? [])).toEqual([0, 1, 2]);
  });

  it('ends an extra with one shared grey and no texture maps, and frees the old ones', () => {
    const a = texturedFigure();
    const b = texturedFigure();
    let freed = 0;
    a.texture.addEventListener('dispose', () => {
      freed += 1;
    });
    a.material.addEventListener('dispose', () => {
      freed += 1;
    });
    greyFigure(a.root, 'same');
    greyFigure(b.root, 'same');
    const material = a.mesh.material as MeshStandardMaterial;
    expect(material).toBe(b.mesh.material);
    expect(material).toBe(extraMaterial(extraGrey('same')));
    const maps = Object.values(material).filter((v) => (v as Texture | null)?.isTexture === true);
    expect(maps).toEqual([]);
    expect(material.alphaTest).toBe(0);
    expect(material.vertexColors).toBe(false);
    expect(material.color.getHex()).toBe(new Color(extraGrey('same')).getHex());
    expect(material.roughness).toBe(EXTRAS.roughness);
    expect(freed).toBe(2);
  });

  it('leaves a speaking figure as it is', () => {
    const f = texturedFigure();
    expect(dressExtra(f.root, 'pax_neighbour')).toBe(false);
    expect(f.mesh.material).toBe(f.material);
    expect(dressExtra(f.root, 'tourist')).toBe(true);
    expect(f.mesh.material).not.toBe(f.material);
  });

  it('paints every seated passenger in one of the greys', () => {
    const people = buildPassengers([], passengers(), false);
    const greys = EXTRAS.greys.map(greyRgb);
    for (const block of people.blocks) {
      const color = block.geometry.getAttribute('color');
      for (let i = 0; i < color.count; i += 1) {
        const rgb = [color.getX(i), color.getY(i), color.getZ(i)];
        const match = greys.some((g) => g.every((v, k) => Math.abs(v - rgb[k]) < 1e-6));
        expect(match).toBe(true);
      }
    }
    people.dispose();
  });
});
