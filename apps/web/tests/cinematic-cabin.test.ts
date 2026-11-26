import {
  Bone,
  Box3,
  type BufferAttribute,
  Matrix4,
  type Mesh,
  Object3D,
  PerspectiveCamera,
  Texture,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { placeWindowCamera } from '../src/cinematic/scenes/cabin';
import {
  buildCabin,
  type CabinQuality,
  HERO_ROWS,
  heroViewPlane,
  loweredTrays,
} from '../src/cinematic/scenes/cabin/build';
import {
  biscuitCount,
  CABIN_CAMERA,
  CABIN_SHOT_SECONDS,
  CABIN_SHOTS,
  clapAt,
  crosswind,
  FUSELAGE,
  passengers,
  PLAYER_ROW,
  ROW_Z,
  SEAT,
  SEAT_X,
  shadeOpen,
  WINDOW_VIEW,
  wallX,
  windowCentre,
} from '../src/cinematic/scenes/cabin/layout';
import {
  buildPassengers,
  LOW_TIER_ROWS,
  mannequinPerson,
  seatedPassengers,
} from '../src/cinematic/scenes/cabin/people';
import { SEAT_DIM } from '../src/cinematic/scenes/cabin/seats';
import { BIN_UNDERSIDE_Y } from '../src/cinematic/scenes/cabin/shell';
import { reach } from '../src/cinematic/scenes/cabin/sit';
import { disposeTree } from '../src/cinematic/scenes/office/build';

describe('cabin layout', () => {
  it('keeps the player row clear for the figures and the camera', () => {
    const list = passengers();
    expect(list).toEqual(passengers());
    expect(list.some((p) => p.row === PLAYER_ROW && p.col <= 4)).toBe(false);
    // 2C is the grey passenger's; 2A and 2B keep the view from the front to the player.
    expect(list.some((p) => p.row === 2 && p.col <= 2)).toBe(false);
    // 3A to 3E: the two-shot cameras look past them from just behind.
    expect(list.some((p) => p.row === 3 && p.col <= 4)).toBe(false);
    expect(list.length).toBeGreaterThan(30);
  });

  it('puts every window inside the fuselage wall', () => {
    for (let row = 0; row < ROW_Z.length; row += 1) {
      for (const side of [-1, 1] as const) {
        const [x, y] = windowCentre(row, side);
        expect(Math.abs(x)).toBeLessThan(wallX(y + 0.2));
      }
    }
  });

  it('keeps every camera inside the cabin', () => {
    for (const shot of CABIN_SHOTS) {
      const move = CABIN_CAMERA[shot];
      for (const key of [move.from, move.to]) {
        const [x, y, z] = key.pos;
        expect(Math.abs(x)).toBeLessThan(wallX(y));
        expect(y).toBeGreaterThan(0.5);
        expect(y).toBeLessThan(2.2);
        expect(z).toBeGreaterThan(FUSELAGE.frontZ);
        expect(z).toBeLessThan(FUSELAGE.backZ);
      }
    }
  });

  it('opens the shade in shot 14 and grows the biscuit tower in shot 13', () => {
    expect(shadeOpen(14, 0)).toBe(0);
    expect(shadeOpen(14, CABIN_SHOT_SECONDS[14])).toBe(1);
    expect(biscuitCount(13, 0)).toBeLessThan(biscuitCount(13, 5));
    expect(biscuitCount(19, 0)).toBe(biscuitCount(16, 2));
  });

  it('shakes only in shot 16 and never with reduced motion; claps only in 19', () => {
    expect(crosswind(16, 2).shakeX).not.toBe(0);
    const calm = crosswind(16, 2, true);
    expect(calm.shakeX).toBe(0);
    expect(calm.shakeY).toBe(0);
    expect(calm.lean).toBeGreaterThan(0);
    expect(crosswind(13, 2).lean).toBe(0);
    expect(clapAt(16, 2, 0)).toBe(0);
    expect(clapAt(19, 2, 0)).toBeGreaterThanOrEqual(0);
  });
});

describe('window view contract', () => {
  it('maps the eye ray through the window centre to the middle of the view plane', () => {
    const plane = heroViewPlane();
    const eye = new Vector3(...WINDOW_VIEW.eye);
    const forward = new Vector3(...WINDOW_VIEW.forward);
    expect(forward.length()).toBeCloseTo(1, 6);
    const normal = new Vector3().crossVectors(plane.right, plane.up).normalize();
    const s = plane.origin.clone().sub(eye).dot(normal) / forward.dot(normal);
    const hit = eye.addScaledVector(forward, s).sub(plane.origin);
    expect(hit.dot(plane.right) / plane.right.lengthSq()).toBeCloseTo(0.5, 5);
    expect(hit.dot(plane.up) / plane.up.lengthSq()).toBeCloseTo(0.5, 5);
    expect(plane.right.length() / plane.up.length()).toBeCloseTo(WINDOW_VIEW.aspect, 5);
  });

  it('places the approach camera at the eye, moved with the plane', () => {
    const camera = new PerspectiveCamera();
    const plane = new Matrix4().makeRotationY(0.4).setPosition(100, 50, -20);
    placeWindowCamera(camera, plane);
    const eye = new Vector3(...WINDOW_VIEW.eye).applyMatrix4(plane);
    expect(camera.position.distanceTo(eye)).toBeLessThan(1e-9);
    const look = camera.getWorldDirection(new Vector3());
    const forward = new Vector3(...WINDOW_VIEW.forward).transformDirection(plane);
    expect(look.dot(forward)).toBeCloseTo(1, 6);
    expect(camera.fov).toBe(WINDOW_VIEW.fovDeg);
    expect(camera.aspect).toBe(WINDOW_VIEW.aspect);
  });
});

describe('cabin geometry', () => {
  it('builds the static room in a handful of draw calls and frees everything', () => {
    const parts = buildCabin(new Texture());
    let meshes = 0;
    parts.root.traverse((o) => {
      if ((o as Mesh).isMesh) meshes += 1;
    });
    // Room, self-lit strips, side glass, hero glass, hero shade, cups, biscuits.
    expect(meshes).toBe(7);
    expect(parts.root.getObjectByName('cabin-room')).toBeTruthy();
    expect(parts.atlas).toBeNull();
    disposeTree(parts.root, []);
    expect(parts.root.parent).toBeNull();
  });

  it('stays inside the triangle budget on every tier, lighter on low', () => {
    const total = (q: CabinQuality): number => {
      const t = buildCabin(new Texture(), q).triangles;
      return t.room + t.glow + t.props;
    };
    const low = total('low');
    const medium = total('medium');
    const high = total('high');
    expect(low).toBeLessThan(medium);
    expect(medium).toBeLessThanOrEqual(high);
    // Set budget 60k on medium, passengers and the three figures included.
    expect(medium + buildPassengers([], passengers(), true).triangles + 3 * 6000).toBeLessThan(
      60000,
    );
    for (const q of ['low', 'medium', 'high'] as const) {
      expect(HERO_ROWS[q]).toContain(PLAYER_ROW);
      expect(HERO_ROWS[q]).toContain(PLAYER_ROW - 1);
    }
  });

  it('puts the biscuits and the player cup on the lowered tray of row 4', () => {
    const parts = buildCabin(new Texture());
    const trayZ = ROW_Z[PLAYER_ROW] - SEAT.trayAheadM;
    for (const at of [parts.biscuitBase, parts.cupBase[parts.cupBase.length - 1]]) {
      expect(at.y).toBeCloseTo(SEAT_DIM.trayTopY, 6);
      expect(Math.abs(at.z - trayZ)).toBeLessThan(SEAT_DIM.trayDepth / 2);
    }
    expect(Math.abs(parts.biscuitBase.x - SEAT_X[1])).toBeLessThan(SEAT_DIM.trayWidth / 2);
    expect(loweredTrays().has(`${PLAYER_ROW}:0`)).toBe(true);
    expect(loweredTrays().has(`${PLAYER_ROW}:1`)).toBe(true);
  });
});

describe('cabin passengers', () => {
  it('falls back to mannequins without the crowd files, one draw call, inside the cabin', () => {
    const list = passengers();
    const people = buildPassengers([], list, true);
    expect(people.fromFiles).toBe(false);
    expect(people.count).toBe(list.length);
    const box = new Box3().setFromBufferAttribute(
      people.mesh.geometry.getAttribute('position') as BufferAttribute,
    );
    expect(box.min.y).toBeGreaterThan(-0.05);
    expect(box.max.y).toBeLessThan(BIN_UNDERSIDE_Y);
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(wallX(1));
    expect(box.min.z).toBeGreaterThan(FUSELAGE.frontZ);
    expect(box.max.z).toBeLessThan(FUSELAGE.backZ);
    // Every vertex carries the applause offsets and the idle sway weight.
    const n = people.mesh.geometry.getAttribute('position').count;
    expect(people.mesh.geometry.getAttribute('aUp').count).toBe(n);
    expect(people.mesh.geometry.getAttribute('aPerson').count).toBe(n);
  });

  it('builds a mannequin with its hip on the seat and its head below the bins', () => {
    const person = mannequinPerson(7);
    expect(person.hip.y).toBeGreaterThan(0.4);
    expect(person.topY).toBeGreaterThan(1.1);
    expect(person.topY).toBeLessThan(1.4);
    expect(person.index.length % 3).toBe(0);
  });

  it('reaches a target with a two-bone chain', () => {
    const upper = new Bone();
    const lower = new Bone();
    const hand = new Bone();
    const root = new Object3D();
    root.add(upper);
    upper.add(lower);
    lower.add(hand);
    lower.position.set(0, -0.3, 0);
    hand.position.set(0, -0.25, 0);
    root.updateMatrixWorld(true);
    const target = new Vector3(0.2, -0.2, 0.25);
    reach(upper, lower, hand, target, new Vector3(0, 0, -1));
    root.updateMatrixWorld(true);
    expect(hand.getWorldPosition(new Vector3()).distanceTo(target)).toBeLessThan(1e-3);
  });
});

describe('cabin tiers', () => {
  it('seats fewer people on the low tier and the same list on medium and high', () => {
    const all = passengers();
    expect(seatedPassengers('medium')).toEqual(all);
    expect(seatedPassengers('high')).toEqual(all);
    const low = seatedPassengers('low');
    expect(low.length).toBeLessThan(all.length);
    expect(low.every((p) => p.row < LOW_TIER_ROWS)).toBe(true);
  });
});
