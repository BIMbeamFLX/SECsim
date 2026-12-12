/**
 * Static geometry of the cabin set. The whole room (shell.ts, seats.ts) is one mesh with one
 * painted atlas and occlusion in its vertex colours, plus one self-lit mesh for light strips and
 * signs; the window glass, the hero shade and the cups are the only other draws. The
 * passengers are added by the set once their figures are loaded (people.ts).
 */
import {
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  type ShaderMaterial,
  type Texture,
  Vector3,
} from 'three';
import { createRng } from '../../../util/random';
import { createRainGlass, type ViewPlane } from '../office/glass';
import type { Place } from '../office/kit';
import { paintAtlas, subUv } from './atlas';
import {
  LINER,
  PLAYER_ROW,
  passengers,
  ROW_Z,
  SEAT,
  SEAT_X,
  WINDOW,
  WINDOW_VIEW,
  windowFrame,
} from './layout';
import { Mesher, rgb } from './mesher';
import {
  cupRecess,
  type SeatDetail,
  SEAT_DIM,
  writeSeat,
  writeTray,
  writeTripleFrame,
} from './seats';
import { writeShell } from './shell';

/** Render tier of the set. */
export type CabinQuality = 'low' | 'medium' | 'high';

/** Handles to everything the cabin timeline moves. */
export interface CabinParts {
  root: Group;
  heroGlass: ShaderMaterial;
  sideGlass: ShaderMaterial;
  heroShade: Mesh;
  /** Material of the self-lit mesh (ceiling strips, signs, floor path). */
  strips: MeshBasicMaterial;
  cups: InstancedMesh;
  cupBase: Place[];
  /** The neighbour's tray top, where his biscuit tin stands. */
  trayBase: { x: number; y: number; z: number };
  playerSeat: { x: number; y: number; z: number };
  neighbourSeat: { x: number; y: number; z: number };
  /** The painted atlas, or null without a DOM. */
  atlas: Texture | null;
  /** Triangles of the static parts, for the budget. */
  triangles: { room: number; glow: number; props: number };
}

/** Rows whose seats are modelled in full, per tier (the others get the light seat). */
export const HERO_ROWS: Readonly<Record<CabinQuality, readonly number[]>> = {
  low: [3, 4],
  medium: [1, 2, 3, 4, 5],
  high: [0, 1, 2, 3, 4, 5, 6],
};

/** Virtual picture plane of the hero window, from WINDOW_VIEW, 3 m outside the eye. */
export function heroViewPlane(distanceM = 3): ViewPlane {
  const eye = new Vector3(...WINDOW_VIEW.eye);
  const forward = new Vector3(...WINDOW_VIEW.forward).normalize();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  const h = 2 * distanceM * Math.tan(((WINDOW_VIEW.fovDeg * Math.PI) / 180) / 2);
  const w = h * WINDOW_VIEW.aspect;
  const centre = eye.addScaledVector(forward, distanceM);
  const origin = centre.addScaledVector(right, -w / 2).addScaledVector(up, -h / 2);
  return { origin, right: right.multiplyScalar(w), up: up.multiplyScalar(h) };
}

/** Seats with a lowered tray, as 'row:col': everyone with a cup, the player, the neighbour. */
export function loweredTrays(): Set<string> {
  const down = new Set<string>([`${PLAYER_ROW}:0`, `${PLAYER_ROW}:1`]);
  for (const p of passengers()) if (p.cup) down.add(`${p.row}:${p.col}`);
  return down;
}

/** Write every seat, frame and lowered tray. */
function writeSeats(m: Mesher, quality: CabinQuality): void {
  const hero = new Set(HERO_ROWS[quality]);
  const down = loweredTrays();
  const taken = new Set<string>([`${PLAYER_ROW}:0`, `${PLAYER_ROW}:1`]);
  for (const p of passengers()) taken.add(`${p.row}:${p.col}`);
  ROW_Z.forEach((z, row) => {
    const detail: SeatDetail = hero.has(row) ? 'hero' : 'far';
    SEAT_X.forEach((x, col) => {
      writeSeat(m, x, z, detail, {
        trayStowed: !down.has(`${row + 1}:${col}`),
        belt: !taken.has(`${row}:${col}`),
      });
      if (down.has(`${row}:${col}`) && row > 0) writeTray(m, x, z);
    });
    writeTripleFrame(m, SEAT_X[1], z, detail);
    writeTripleFrame(m, SEAT_X[4], z, detail);
  });
}

/** Matrix of a window's frame, moved by (u, v, w) in it. */
function windowMatrix(row: number, side: -1 | 1, v: number, w: number): Matrix4 {
  const f = windowFrame(row, side);
  const vAxis = new Vector3(...f.v);
  const wAxis = new Vector3(...f.w);
  const at = new Vector3(...f.centre).addScaledVector(vAxis, v).addScaledVector(wAxis, w);
  return new Matrix4().makeBasis(new Vector3(...f.u), vAxis, wAxis).setPosition(at);
}

/** Glass of every window and the hero window's own glass and shade. */
function glazing(
  root: Group,
  view: Texture,
): { hero: ShaderMaterial; side: ShaderMaterial; heroShade: Mesh } {
  const glassGeometry = new PlaneGeometry(WINDOW.widthM + 0.03, WINDOW.heightM + 0.03);
  const plane = heroViewPlane();
  const side = createRainGlass({ view, plane, mapping: 'uv', rain: 0, haze: 0.08 });
  const hero = createRainGlass({ view, plane, rain: 0, haze: 0.05, dropCellM: 0.02 });
  const sideMesh = new InstancedMesh(glassGeometry, side, ROW_Z.length * 2 - 1);
  sideMesh.name = 'cabin-glass';
  const depth = -LINER.revealM - 0.003;
  let n = 0;
  ROW_Z.forEach((_, row) => {
    for (const s of [-1, 1] as const) {
      if (row === PLAYER_ROW && s === -1) continue;
      sideMesh.setMatrixAt(n, windowMatrix(row, s, 0, depth));
      n += 1;
    }
  });
  sideMesh.instanceMatrix.needsUpdate = true;
  sideMesh.computeBoundingSphere();
  root.add(sideMesh);
  const heroMesh = new Mesh(glassGeometry, hero);
  heroMesh.name = 'cabin-glass-hero';
  heroMesh.applyMatrix4(windowMatrix(PLAYER_ROW, -1, 0, depth));
  root.add(heroMesh);

  const shadeGeometry = new PlaneGeometry(WINDOW.widthM + 0.04, WINDOW.heightM + 0.04);
  shadeGeometry.translate(0, -(WINDOW.heightM + 0.04) / 2, 0);
  const heroShade = new Mesh(
    shadeGeometry,
    new MeshStandardMaterial({ color: 0xdedad1, roughness: 0.8, side: DoubleSide }),
  );
  heroShade.name = 'cabin-shade-hero';
  heroShade.applyMatrix4(
    windowMatrix(PLAYER_ROW, -1, WINDOW.heightM / 2 + 0.02, -LINER.revealM * 0.55),
  );
  heroShade.castShadow = true;
  root.add(heroShade);
  return { hero, side, heroShade };
}

/** Cups with coffee on the lowered trays. */
function props(
  root: Group,
  quality: CabinQuality,
): Pick<CabinParts, 'cups' | 'cupBase' | 'trayBase'> & {
  triangles: number;
} {
  const rng = createRng('intro:cabin:colours');
  const top = SEAT_DIM.trayTopY;
  const cupBase: Place[] = [];
  // Every cup stands in its tray's recess, turned a little at random.
  for (const p of passengers()) {
    if (!p.cup) continue;
    const at = cupRecess(SEAT_X[p.col], ROW_Z[p.row]);
    cupBase.push({ x: at.x, y: top, z: at.z, yaw: rng.range(0, Math.PI * 2) });
  }
  const pz = ROW_Z[PLAYER_ROW] - SEAT.trayAheadM;
  const own = cupRecess(SEAT_X[0], ROW_Z[PLAYER_ROW]);
  cupBase.push({ x: own.x, y: top, z: own.z });
  const cup = new Mesher();
  // The paper cup fills the foreground in the tray and crosswind shots. Build one
  // profile for all passengers, including the rolled lip, sleeve and ring of crema.
  const segments = quality === 'low' ? 12 : 20;
  const wall = new CylinderGeometry(0.036, 0.027, 0.09, segments, 1, true);
  wall.translate(0, 0.045, 0);
  const coffee = new CircleGeometry(0.0345, segments);
  coffee.rotateX(-Math.PI / 2);
  coffee.translate(0, 0.074, 0);
  const base = new CircleGeometry(0.027, segments);
  base.rotateX(-Math.PI / 2);
  base.translate(0, 0.002, 0);
  cup.append(wall, rgb(0xf2f0ea));
  cup.append(coffee, rgb(0x451f0e));
  const band = (bottom: number, top: number, y0: number, y1: number, tint: number) => {
    const strip = new CylinderGeometry(top, bottom, y1 - y0, segments, 1, true);
    strip.translate(0, (y0 + y1) / 2, 0);
    cup.append(strip, rgb(tint));
    strip.dispose();
  };
  band(0.0296, 0.0334, 0.018, 0.056, 0x203756);
  band(0.0334, 0.0338, 0.056, 0.060, 0xf7931a);
  band(0.0357, 0.0375, 0.086, 0.088, 0xd9d1c3);
  band(0.0375, 0.035, 0.088, 0.091, 0xfff9ea);
  band(0.035, 0.0345, 0.091, 0.088, 0xf1ebdd);
  const crema = new RingGeometry(0.031, 0.0345, segments);
  crema.rotateX(-Math.PI / 2);
  crema.translate(0, 0.0744, 0);
  cup.append(crema, rgb(0xbd8146));
  crema.dispose();
  cup.append(base, rgb(0xd9d6cf));
  wall.dispose();
  coffee.dispose();
  base.dispose();
  const cupGeometry = cup.build();
  const cups = new InstancedMesh(
    cupGeometry,
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: DoubleSide }),
    cupBase.length,
  );
  cups.name = 'cabin-cups';
  // Instances lean with the crosswind: a cached bounding sphere would cull them.
  cups.frustumCulled = false;
  // Cups move inside a shot, the shadow map is drawn between shots: no shadow.
  cups.castShadow = false;
  cups.receiveShadow = true;
  root.add(cups);
  return {
    cups,
    cupBase,
    trayBase: { x: SEAT_X[1] - 0.04, y: top, z: pz + 0.02 },
    triangles: cup.triangleCount * cupBase.length,
  };
}

/** Build the cabin; `view` is the first window texture (plate or live view). */
export function buildCabin(view: Texture, quality: CabinQuality = 'medium'): CabinParts {
  const root = new Group();
  root.name = 'cabin';
  const atlas = paintAtlas(quality === 'low' ? 0.5 : 1) ?? null;
  const white = subUv('white', 0.5, 0.5, 0.5, 0.5);
  const room = new Mesher();
  const glow = new Mesher();
  room.white = white;
  glow.white = white;
  writeShell(room, glow);
  writeSeats(room, quality);
  const roomMesh = new Mesh(
    room.build(),
    new MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: 0.78, metalness: 0 }),
  );
  roomMesh.name = 'cabin-room';
  roomMesh.castShadow = true;
  roomMesh.receiveShadow = true;
  const strips = new MeshBasicMaterial({ map: atlas, vertexColors: true });
  const glowMesh = new Mesh(glow.build(), strips);
  glowMesh.name = 'cabin-glow';
  root.add(roomMesh, glowMesh);
  const w = glazing(root, view);
  const p = props(root, quality);
  const rz = ROW_Z[PLAYER_ROW];
  return {
    root,
    heroGlass: w.hero,
    sideGlass: w.side,
    heroShade: w.heroShade,
    strips,
    cups: p.cups,
    cupBase: p.cupBase,
    trayBase: p.trayBase,
    playerSeat: { x: SEAT_X[0], y: SEAT.panY + 0.03, z: rz + 0.04 },
    neighbourSeat: { x: SEAT_X[1], y: SEAT.panY + 0.03, z: rz + 0.04 },
    atlas,
    triangles: { room: room.triangleCount, glow: glow.triangleCount, props: p.triangles },
  };
}
