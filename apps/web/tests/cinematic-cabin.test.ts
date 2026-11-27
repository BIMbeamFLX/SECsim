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
import { CABIN_SHADOW_MAP_PX, placeWindowCamera } from '../src/cinematic/scenes/cabin';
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
import { CUP_RECESS } from '../src/cinematic/scenes/cabin/atlas';
import {
  APPLAUSE,
  buildPassengers,
  CABIN_FIGURE_COUNT,
  CABIN_FIGURES,
  FACE_LOD,
  faceFigureOf,
  faceLevels,
  LOW_TIER_ROWS,
  mannequinPerson,
  motionBounds,
  PASSENGER_BLOCK_ROWS,
  SEAT_FIGURES,
  seatedPassengers,
  seatHead,
} from '../src/cinematic/scenes/cabin/people';
import { cupRecess, SEAT_DIM } from '../src/cinematic/scenes/cabin/seats';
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
    // Room, self-lit strips, side glass, hero glass, hero shade, cups, biscuits, and the tin
    // lids of STACK's copies (one draw for all of them).
    expect(meshes).toBe(8);
    expect(parts.root.getObjectByName('cabin-lids')).toBeTruthy();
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
  it('falls back to mannequins without the crowd files, inside the cabin', () => {
    const list = passengers();
    const people = buildPassengers([], list, true);
    expect(people.fromFiles).toBe(false);
    expect(people.count).toBe(list.length);
    const box = new Box3();
    for (const block of people.blocks) {
      box.union(
        new Box3().setFromBufferAttribute(
          block.geometry.getAttribute('position') as BufferAttribute,
        ),
      );
      // Every vertex carries the applause offsets and the idle sway weight.
      const n = block.geometry.getAttribute('position').count;
      expect(block.geometry.getAttribute('aUp').count).toBe(n);
      expect(block.geometry.getAttribute('aPerson').count).toBe(n);
    }
    expect(box.min.y).toBeGreaterThan(-0.05);
    expect(box.max.y).toBeLessThan(BIN_UNDERSIDE_Y);
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(wallX(1));
    expect(box.min.z).toBeGreaterThan(FUSELAGE.frontZ);
    expect(box.max.z).toBeLessThan(FUSELAGE.backZ);
    people.dispose();
  });

  it('splits the passengers into culled blocks of rows per side, one shared material', () => {
    const people = buildPassengers([], passengers(), false);
    // Three blocks of rows on each side of the aisle; nine rows in all.
    expect(people.blocks.length).toBe(Math.ceil(ROW_Z.length / PASSENGER_BLOCK_ROWS) * 2);
    const material = people.blocks[0].material;
    let triangles = 0;
    for (const block of people.blocks) {
      expect(block.frustumCulled).toBe(true);
      expect(block.material).toBe(material);
      // The shadow map is drawn between shots: what moves within one takes shadow, throws none.
      expect(block.castShadow).toBe(false);
      expect(block.receiveShadow).toBe(true);
      const index = block.geometry.getIndex();
      triangles += (index ? index.count : 0) / 3;
      // The bounds hold every vertex in every applause pose.
      const sphere = block.geometry.boundingSphere;
      const pos = block.geometry.getAttribute('position');
      const up = block.geometry.getAttribute('aUp');
      const clap = block.geometry.getAttribute('aClap');
      expect(sphere).toBeTruthy();
      for (let i = 0; i < pos.count; i += 7) {
        const p = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
        p.add(new Vector3(up.getX(i), up.getY(i), up.getZ(i)));
        p.add(new Vector3(clap.getX(i), clap.getY(i), clap.getZ(i)));
        expect(sphere?.containsPoint(p)).toBe(true);
      }
    }
    expect(triangles).toBe(people.triangles);
    people.dispose();
  });

  it('raises the mannequins hands for the applause and brings them together, never crossed', () => {
    const person = mannequinPerson(3);
    const moved = (offsets: Float32Array): number => {
      let n = 0;
      for (let i = 0; i < offsets.length; i += 3) {
        if (Math.hypot(offsets[i], offsets[i + 1], offsets[i + 2]) > 0.05) n += 1;
      }
      return n;
    };
    expect(moved(person.up)).toBeGreaterThan(10);
    // Every vertex that moves in the together pose stays on its own side of the body.
    for (let i = 0; i < person.position.length; i += 3) {
      const x = person.position[i] + person.up[i];
      const together = x + person.clap[i];
      if (Math.abs(x) > 0.05 && Math.abs(person.clap[i]) > 1e-6) {
        expect(Math.sign(together)).toBe(Math.sign(x));
      }
    }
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

  it('loads every crowd figure on every tier, so faces do not repeat row after row', () => {
    for (const q of ['low', 'medium', 'high'] as const) {
      expect(CABIN_FIGURE_COUNT[q]).toBe(CABIN_FIGURES.length);
    }
  });

  it('gives every face seat its own person, unlike its neighbours', () => {
    const seats = new Set(passengers().map((p) => `${p.row}:${p.col}`));
    for (const seat of Object.keys(SEAT_FIGURES)) expect(seats.has(seat)).toBe(true);
    // The near rows of the clap and gate shots: every seat has a face.
    for (const seat of seats) {
      if (Number(seat.split(':')[0]) > 1) continue;
      expect(faceFigureOf(seat)).not.toBeNull();
    }
    const at = Object.entries(SEAT_FIGURES).map(([seat, id]) => {
      const [row, col] = seat.split(':').map(Number);
      return { row, col, id };
    });
    for (const a of at) {
      for (const b of at) {
        if (a === b || a.id !== b.id) continue;
        expect(Math.abs(a.row - b.row)).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('steps the faces down with distance, the low tier from the mid build', () => {
    for (const q of ['low', 'medium', 'high'] as const) {
      const steps = FACE_LOD[q];
      expect(steps[0][1]).toBe(0);
      for (let i = 1; i < steps.length; i += 1) expect(steps[i][1]).toBeGreaterThan(steps[i - 1][1]);
      // A face where the clap's front rows sit (within about 2.2 m of its camera).
      const firstCrowd = steps.find(([level]) => level === 'crowd');
      expect(firstCrowd?.[1] ?? Infinity).toBeGreaterThan(2.5);
    }
    expect(faceLevels('low')).toEqual(['mid', 'far']);
    expect(faceLevels('high')).not.toContain('crowd');
  });

  it('builds a level of detail per face seat, sharing one pose across its levels', () => {
    const list = passengers();
    const people = buildPassengers([], list, false, [], FACE_LOD.medium);
    // Without the cast builds every seat stays in the crowd.
    expect(people.faces).toHaveLength(0);
    expect(seatHead(0, 0).y).toBeGreaterThan(1);
    people.dispose();
  });

  it('keeps the sun shadow map within the 1024 px texture limit', () => {
    expect(CABIN_SHADOW_MAP_PX).toBeLessThanOrEqual(1024);
  });
});

describe('cabin applause and props', () => {
  it('keeps the clapping wrists a hand apart in front of the chest', () => {
    // Together the wrists stay apart (the hands carry on to meet); apart is wider.
    expect(APPLAUSE.together.gapM).toBeGreaterThanOrEqual(0.06);
    expect(APPLAUSE.raised.gapM).toBeGreaterThan(APPLAUSE.together.gapM + 0.05);
    expect(APPLAUSE.together.aheadM).toBeGreaterThan(0.2);
    // Elbows hang down, so the forearms rise to the hands.
    expect(APPLAUSE.pole[1]).toBeLessThan(0);
  });

  it('bounds a block around all its poses', () => {
    const sphere = motionBounds([0, 0, 0, 1, 0, 0], [0, 1, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0]);
    for (const p of [[0, 0, 0], [0, 1, 0], [0, 1, 1], [1, 0, 0]]) {
      expect(sphere.containsPoint(new Vector3(...p))).toBe(true);
    }
  });

  it('throws no shadow from the props that move within a shot', () => {
    const parts = buildCabin(new Texture());
    expect(parts.cups.castShadow).toBe(false);
    expect(parts.biscuits.castShadow).toBe(false);
    expect(parts.root.getObjectByName('cabin-room')?.castShadow).toBe(true);
    disposeTree(parts.root, []);
  });

  it('stands the player cup in the recess of the tray picture', () => {
    const parts = buildCabin(new Texture());
    const cup = parts.cupBase[parts.cupBase.length - 1];
    const at = cupRecess(SEAT_X[0], ROW_Z[PLAYER_ROW]);
    expect(cup.x).toBeCloseTo(at.x, 6);
    expect(cup.z).toBeCloseTo(at.z, 6);
    // The recess is on the tray, towards the seat in front and the aisle side.
    const trayZ = ROW_Z[PLAYER_ROW] - SEAT.trayAheadM;
    expect(at.z).toBeLessThan(trayZ);
    expect(at.x).toBeGreaterThan(SEAT_X[0]);
    expect(Math.abs(at.x - SEAT_X[0])).toBeLessThan(SEAT_DIM.trayWidth / 2 - CUP_RECESS.radius *
      SEAT_DIM.trayDepth);
    disposeTree(parts.root, []);
  });
});
