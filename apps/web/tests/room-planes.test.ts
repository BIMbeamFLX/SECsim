import { Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ART2D, type Art2dKey } from '../src/art2d';
import { Builder, type PlanePicture } from '../src/interiors/kit';
import {
  COURIER_SCREEN_ART, PRESS_LABEL_ART, READING_LIST_ART, roomPlaneArt,
} from '../src/interiors/papers';
import { INTERIORS, type Prop } from '../src/interiors/rooms';
import { furnish, PLANE_FACES } from '../src/interiors/stations';

const ALL = [...Object.values(READING_LIST_ART), ...Object.values(COURIER_SCREEN_ART), PRESS_LABEL_ART];

function pictures(keys: readonly Art2dKey[] = ALL): Map<Art2dKey, PlanePicture> {
  return new Map(keys.map((key) => [key, { width: ART2D[key].width, height: ART2D[key].height } as unknown as PlanePicture]));
}

function station(prop: Prop, painted: boolean) {
  const b = new Builder();
  if (painted) b.pictures = pictures();
  else b.pictures = new Map();
  furnish(b, prop, false);
  return b;
}

const aspect = (key: Art2dKey): number => ART2D[key].width / ART2D[key].height;

describe('painted papers of the week 2 and 3 rooms', () => {
  it('names the pictures of exactly the four rooms that hold them', () => {
    const rooms = INTERIORS.filter((room) => roomPlaneArt(room.stations.map((s) => s.prop)).length);
    expect(rooms.map((room) => room.id)).toEqual(['tube-post', 'courier-hatch', 'harbour-drop', 'guest-rooms']);
    expect(roomPlaneArt(['notice'])).toEqual(['rooms-reading-lists-brainorb', 'rooms-reading-lists-shadrach']);
  });

  it('cuts every face at the aspect of its picture, so nothing is stretched', () => {
    const faces: [readonly [number, number], Art2dKey][] = [
      [PLANE_FACES.readingList, READING_LIST_ART.brainorb],
      [PLANE_FACES.courierScreen, COURIER_SCREEN_ART.account],
      [PLANE_FACES.pressLabel, PRESS_LABEL_ART],
    ];
    for (const [[w, h], key] of faces) expect(Math.abs(w / h / aspect(key) - 1)).toBeLessThan(0.01);
    // The screen face covers the lit glass (1.00 x 0.53) and stays inside the 1.08 x 0.62 case.
    const [sw, sh] = PLANE_FACES.courierScreen;
    expect(sw).toBeGreaterThanOrEqual(1);
    expect(sh).toBeGreaterThanOrEqual(0.53);
    expect(sw).toBeLessThan(1.08);
    expect(sh).toBeLessThan(0.62);
  });

  it('keeps the plain boxes until the pictures are in', () => {
    for (const prop of ['notice', 'account', 'checker', 'reader'] as const) {
      expect(station(prop, false).planes).toHaveLength(0);
    }
    // The reading lists' blue squiggle bars and the screen's two stand-in cards.
    expect(station('notice', false).parts.get('box')!.filter((p) => p.color === 0x477789)).toHaveLength(6);
    expect(station('account', false).parts.get('ball')).toHaveLength(2);
  });

  it('hangs both reading lists on their papers and drops the squiggle bars', () => {
    const b = station('notice', true);
    expect(b.planes.map((p) => p.key)).toEqual([READING_LIST_ART.brainorb, READING_LIST_ART.shadrach]);
    expect(b.parts.get('box')!.filter((p) => p.color === 0x477789)).toHaveLength(0);
    const left = new Vector3().setFromMatrixPosition(b.planes[0].matrix);
    expect(left.x).toBeLessThan(0);
    expect(left.z).toBeGreaterThan(-0.0455);
  });

  it('lights the courier screens and lays the press label face up', () => {
    for (const prop of ['account', 'checker'] as const) {
      const b = station(prop, true);
      expect(b.planes).toHaveLength(1);
      expect(b.planes[0]).toMatchObject({ key: COURIER_SCREEN_ART[prop], glow: true });
      expect(b.parts.get('ball')).toBeUndefined();
    }
    const label = station('reader', true);
    expect(label.planes.map((p) => p.key)).toEqual([PRESS_LABEL_ART]);
    const normal = new Vector3(0, 0, 1).applyMatrix4(label.planes[0].matrix.clone().setPosition(0, 0, 0)).normalize();
    expect(normal.y).toBeCloseTo(1, 6);
  });

  it('builds one textured mesh per face, sharing a material per picture', () => {
    const b = station('notice', true);
    const model = b.build();
    const faces = model.root.children.filter((c): c is Mesh => c instanceof Mesh && c.name.startsWith('plane:'));
    expect(faces.map((f) => f.name)).toEqual([`plane:${READING_LIST_ART.brainorb}`, `plane:${READING_LIST_ART.shadrach}`]);
    const [a, c] = faces.map((f) => f.material as MeshStandardMaterial);
    expect(a.map?.image).toBeDefined();
    expect(a).not.toBe(c);
    expect(faces[0].scale.x / faces[0].scale.y).toBeCloseTo(PLANE_FACES.readingList[0] / PLANE_FACES.readingList[1], 6);
    model.dispose();
  });
});
