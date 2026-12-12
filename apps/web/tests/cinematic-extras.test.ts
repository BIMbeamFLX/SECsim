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
  cutGroupsToAtlas,
  cutToAtlas,
  dressExtra,
  extraGrey,
  extraMaterial,
  greyFigure,
  greyRgb,
  keepsColour,
  opaqueTriangles,
  speakingFigures,
  texelOf,
} from '../src/cinematic/extras';
import { EXTRAS, KEEP_COLOUR, SPEAKER_FIGURES, VOICE_ONLY } from '../src/cinematic/extras.data';
import { BYSTANDERS } from '../src/cinematic/scenes/arrival/bystanders';
import { passengers } from '../src/cinematic/scenes/cabin/layout';
import {
  buildPassengers,
  faceFigureOf,
  regionTints,
  SEAT_FIGURES,
} from '../src/cinematic/scenes/cabin/people';
import { LINES } from '../src/cinematic/script/lines';
import { INTRO_SHOTS } from '../src/cinematic/shots';
import { releaseMaterials } from '../src/player/avatar/model';
import type { FigureManifest } from '../src/world/layers/crowd/library';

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
  it('names the figure of every speaker, or says why it has none', () => {
    const speakers = new Set(LINES.flatMap((line) => (line.speaker ? [line.speaker] : [])));
    const named = Object.keys(SPEAKER_FIGURES);
    const voices = Object.keys(VOICE_ONLY);
    expect([...named, ...voices].sort()).toEqual([...speakers].sort());
    for (const speaker of named) {
      expect(SPEAKER_FIGURES[speaker].length, speaker).toBeGreaterThan(0);
    }
    for (const speaker of voices) expect(VOICE_ONLY[speaker].length, speaker).toBeGreaterThan(0);
  });

  it('keeps colour only in the scenes where a figure speaks', () => {
    // From the shots that cue each speaker's lines: the office colleagues speak in the office
    // only, so on the plane they are grey extras like everyone else on the seats.
    expect([...speakingFigures('cabin')].sort()).toEqual(['builder', 'shadrach']);
    // The player is never dressed as an extra; in the arrival only the guide speaks on screen.
    expect([...speakingFigures('arrival')].sort()).toEqual(['cruise-guide']);
    expect([...speakingFigures('office')].sort()).toEqual(['office_scarf', 'office_suit']);
    for (const id of ['office_scarf', 'office_suit']) {
      expect(keepsColour(id, 'office'), id).toBe(true);
      expect(keepsColour(id, 'cabin'), id).toBe(false);
      expect(keepsColour(id, 'arrival'), id).toBe(false);
    }
    expect(keepsColour('shadrach', 'cabin')).toBe(true);
    expect(keepsColour('pax_neighbour', 'cabin')).toBe(false);
    expect(keepsColour('cruise-guide', 'arrival')).toBe(true);
    expect(keepsColour('cruise-guide', 'cabin')).toBe(false);
    for (const id of KEEP_COLOUR) expect(keepsColour(id, 'arrival'), id).toBe(true);
    for (const id of new Set(Object.values(SEAT_FIGURES))) {
      expect(keepsColour(id, 'cabin'), id).toBe(false);
    }
    for (const id of new Set([...BYSTANDERS.map((b) => b.id), 'tourist'])) {
      expect(keepsColour(id, 'arrival'), id).toBe(false);
    }
  });

  it('derives the speakers of a scene from the shots that cue their lines', () => {
    // Every named figure has a line in some shot, or the derivation would miss it.
    const scenes = new Set(INTRO_SHOTS.map((shot) => shot.scene));
    const seen = new Set([...scenes].flatMap((scene) => [...speakingFigures(scene)]));
    for (const figure of new Set(Object.values(SPEAKER_FIGURES).flat())) {
      expect(seen.has(figure), figure).toBe(true);
    }
    // A line moved into a cabin shot would put its figure in colour there, and only there.
    const scarf = [{ scene: 'cabin', text: ['office.s05b.scarf'] }];
    expect(speakingFigures('cabin', scarf).has('office_scarf')).toBe(true);
    expect(speakingFigures('arrival', scarf).size).toBe(0);
    // A figure counts only through a line: without the guide's line the guide is an extra.
    const noGuide = LINES.filter((line) => line.speaker !== 'GUIDE');
    expect(speakingFigures('arrival', INTRO_SHOTS, noGuide).has('cruise-guide')).toBe(false);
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

  it('reads the atlas edge at its own last pixel, wraps outside', () => {
    expect(texelOf(0, 512)).toBe(0);
    expect(texelOf(1, 512)).toBe(511);
    expect(texelOf(0.5, 512)).toBe(256);
    expect(texelOf(1.25, 512)).toBe(128);
    expect(texelOf(-0.25, 512)).toBe(384);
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

  it('cuts each material group against its own atlas and keeps the groups', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(36), 3));
    // Group 0: a left-half and a right-half card; group 1: a right-half body with no atlas.
    const uv = [0, 0, 0.4, 0, 0, 0.4, 0.6, 0, 1, 0, 1, 0.4, 0.6, 0, 1, 0, 1, 0.4, 0, 0, 0, 0, 0, 0];
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    geometry.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    geometry.addGroup(0, 6, 0);
    geometry.addGroup(6, 3, 1);
    cutGroupsToAtlas(geometry, (i) => (i === 0 ? (u: number) => (u < 0.5 ? 1 : 0) : null));
    expect(Array.from(geometry.getIndex()?.array ?? [])).toEqual([0, 1, 2, 6, 7, 8]);
    expect(geometry.groups.map((g) => [g.start, g.count, g.materialIndex])).toEqual([
      [0, 3, 0],
      [3, 3, 1],
    ]);
  });

  it('greys every material of a multi-material figure and marks it', () => {
    const a = texturedFigure();
    a.mesh.material = [a.material, new Standard({ color: 0x00ff00 })];
    greyFigure(a.root, 'many');
    const list = a.mesh.material as MeshStandardMaterial[];
    expect(list.every((m) => m === extraMaterial(extraGrey('many')))).toBe(true);
    expect(a.mesh.userData.introExtra).toBe(true);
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

  it('keeps the shared grey alive when a grey figure is disposed', () => {
    const grey = extraMaterial(extraGrey('kept'));
    const own = new Standard({ map: new Texture() });
    const freed: string[] = [];
    grey.addEventListener('dispose', () => freed.push('grey'));
    own.addEventListener('dispose', () => freed.push('own'));
    releaseMaterials([grey, own]);
    expect(freed).toEqual(['own']);
  });

  it('leaves a speaking figure as it is', () => {
    const f = texturedFigure();
    expect(dressExtra(f.root, 'shadrach', 'cabin')).toBe(false);
    expect(f.mesh.material).toBe(f.material);
    expect(dressExtra(f.root, 'tourist', 'arrival')).toBe(true);
    expect(f.mesh.material).not.toBe(f.material);
    // An office speaker on the plane goes grey.
    const scarf = texturedFigure();
    expect(dressExtra(scarf.root, 'office_scarf', 'cabin')).toBe(true);
    expect(scarf.mesh.material).not.toBe(scarf.material);
  });

  it('tints a grey crowd figure in its grey, its hair and shoes a step darker', () => {
    const grey = greyRgb(EXTRAS.greys[0]);
    // A grey extra ignores the figure's palettes: no manifest needed.
    const [fixed, top, bottom, skin] = regionTints({} as FigureManifest, 7, grey);
    for (const region of [top, bottom, skin]) expect(region).toEqual(grey);
    expect(fixed).toEqual(grey.map((v) => v * EXTRAS.fixedShade));
    expect(EXTRAS.fixedShade).toBeLessThan(1);
  });

  it('paints every seated passenger in one of the greys, the office colleagues too', () => {
    const seats = passengers();
    const people = buildPassengers([], seats, false);
    const greys = EXTRAS.greys.map(greyRgb);
    const isGrey = (rgb: number[]): boolean =>
      greys.some((g) => g.every((v, k) => Math.abs(v - rgb[k]) < 1e-6));
    const speaking = seats.filter((p) => {
      const id = faceFigureOf(`${p.row}:${p.col}`);
      return id !== null && keepsColour(id, 'cabin');
    });
    // Seat 2:5 is the scarf colleague of the office: she has no line on the plane.
    expect(faceFigureOf('2:5')).toBe('office_scarf');
    expect(speaking).toEqual([]);
    let grey = 0;
    let colour = 0;
    for (const block of people.blocks) {
      const color = block.geometry.getAttribute('color');
      for (let i = 0; i < color.count; i += 1) {
        if (isGrey([color.getX(i), color.getY(i), color.getZ(i)])) grey += 1;
        else colour += 1;
      }
    }
    // Nobody on the seats speaks: every vertex is one of the greys.
    expect(grey).toBeGreaterThan(0);
    expect(colour).toBe(0);
    people.dispose();
  });
});
