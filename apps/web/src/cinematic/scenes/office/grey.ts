/**
 * The Grey Gentlemen of the office (after Michael Ende, Momo, 1973; drawn from the book's
 * description only, in our own style): faceless, grey coat, bowler hat, briefcase and an unlit
 * grey cigar rolled from a calendar page. Habits, not people: no face, no origin features,
 * never a likeness. Procedural geometry with vertex colours, merged per pose, so all standing
 * ones are one draw call and the seated one with his ledger another. They never walk; a shot
 * simply shows them somewhere else. `setFade` makes them paler with every declined card.
 */
import {
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import { boxAt, merge, placeMatrix } from './kit';

/** Greys of the figure (linear factors of the material colour). */
const TONES = {
  coat: 0x6b6d70,
  trousers: 0x4a4c4f,
  shoes: 0x222324,
  skin: 0x8e8f90,
  hat: 0x3c3d3f,
  band: 0x2a2b2c,
  case: 0x2f3032,
  cigar: 0xb4b4b0,
  ledger: 0x3a3b3c,
  page: 0xd8d8d4,
} as const;

/** Paint every vertex of a geometry one colour. */
function tint(geometry: BufferGeometry, hex: number): BufferGeometry {
  const c = new Color(hex);
  const count = geometry.attributes.position.count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colours[i * 3] = c.r;
    colours[i * 3 + 1] = c.g;
    colours[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

/** Bowler hat at a head top height: dome, band and a brim curled at the sides. */
function bowler(y: number): BufferGeometry[] {
  const dome = new SphereGeometry(0.112, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  dome.scale(1, 0.95, 1.08);
  dome.translate(0, y + 0.045, 0);
  const band = new CylinderGeometry(0.114, 0.116, 0.035, 20, 1, true);
  band.translate(0, y + 0.03, 0);
  const brim = new TorusGeometry(0.135, 0.022, 6, 24);
  brim.rotateX(Math.PI / 2);
  brim.scale(1, 0.55, 1.12);
  brim.translate(0, y + 0.012, 0);
  const plate = new CylinderGeometry(0.135, 0.135, 0.01, 24);
  plate.scale(1, 1, 1.12);
  plate.translate(0, y + 0.01, 0);
  return [
    tint(dome, TONES.hat),
    tint(band, TONES.band),
    tint(brim, TONES.hat),
    tint(plate, TONES.hat),
  ];
}

/** Head without a face, with the unlit cigar in front of where a mouth would be. */
function head(y: number): BufferGeometry[] {
  const skull = new SphereGeometry(0.1, 18, 12);
  skull.scale(0.9, 1.1, 0.98);
  skull.translate(0, y, 0);
  const cigar = new CylinderGeometry(0.011, 0.012, 0.12, 8);
  cigar.rotateX(Math.PI / 2 - 0.25);
  cigar.translate(0.02, y - 0.05, 0.13);
  return [tint(skull, TONES.skin), tint(cigar, TONES.cigar), ...bowler(y + 0.085)];
}

/** Long A-line coat from the hem to the shoulders, a little flatter front to back. */
function coat(hem: number, shoulder: number): BufferGeometry {
  const h = shoulder - hem;
  const profile = [
    new Vector2(0.001, hem),
    new Vector2(0.27, hem),
    new Vector2(0.235, hem + h * 0.35),
    new Vector2(0.2, hem + h * 0.7),
    new Vector2(0.215, shoulder - 0.06),
    new Vector2(0.17, shoulder),
    new Vector2(0.06, shoulder + 0.05),
    new Vector2(0.001, shoulder + 0.06),
  ];
  const geometry = new LatheGeometry(profile, 20);
  geometry.scale(1, 1, 0.68);
  return tint(geometry, TONES.coat);
}

/** Standing Grey Gentleman facing +z, feet on y = 0, with his briefcase in the right hand. */
export function standingGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [coat(0.5, 1.43)];
  for (const side of [-1, 1]) {
    const leg = new CylinderGeometry(0.05, 0.055, 0.52, 8);
    leg.translate(side * 0.09, 0.26, 0);
    parts.push(tint(leg, TONES.trousers));
    parts.push(tint(boxAt(0.1, 0.06, 0.24, side * 0.09, 0, 0.04), TONES.shoes));
    const arm = new CapsuleGeometry(0.052, 0.5, 4, 8);
    arm.rotateZ(side * 0.1);
    arm.translate(side * 0.25, 1.1, 0.01);
    parts.push(tint(arm, TONES.coat));
  }
  parts.push(...head(1.6));
  parts.push(tint(boxAt(0.36, 0.26, 0.085, 0.36, 0.56, 0.02), TONES.case));
  const handle = new TorusGeometry(0.04, 0.009, 6, 12, Math.PI);
  handle.translate(0.36, 0.82, 0.02);
  parts.push(tint(handle, TONES.case));
  return merge(parts);
}

/** Seated Grey Gentleman facing +z on a chair seat at 0.47 m, writing in a ledger on his knee. */
export function seatedGeometry(): BufferGeometry {
  const seat = 0.47;
  const parts: BufferGeometry[] = [coat(seat - 0.02, 1.15)];
  for (const side of [-1, 1]) {
    const thigh = boxAt(0.12, 0.13, 0.42, side * 0.1, seat - 0.06, 0.2);
    parts.push(tint(thigh, TONES.trousers));
    const shin = new CylinderGeometry(0.05, 0.052, seat - 0.05, 8);
    shin.translate(side * 0.1, (seat - 0.05) / 2, 0.4);
    parts.push(tint(shin, TONES.trousers));
    parts.push(tint(boxAt(0.1, 0.06, 0.24, side * 0.1, 0, 0.45), TONES.shoes));
    const arm = new CapsuleGeometry(0.05, 0.36, 4, 8);
    arm.rotateX(-1.1);
    arm.translate(side * 0.2, 0.86, 0.2);
    parts.push(tint(arm, TONES.coat));
  }
  parts.push(...head(1.32));
  const ledger = boxAt(0.28, 0.03, 0.2, 0, seat + 0.12, 0.36);
  parts.push(tint(ledger, TONES.ledger));
  const page = boxAt(0.24, 0.005, 0.17, 0, seat + 0.152, 0.36);
  parts.push(tint(page, TONES.page));
  const pen = new CylinderGeometry(0.006, 0.006, 0.13, 6);
  pen.rotateZ(1.1);
  pen.translate(0.06, seat + 0.19, 0.38);
  parts.push(tint(pen, TONES.shoes));
  parts.push(tint(boxAt(0.36, 0.26, 0.085, -0.34, 0, 0.06), TONES.case));
  return merge(parts);
}

/**
 * What a Grey Gentleman leaves on a seat when he has dissolved (s19): his bowler, brim down on
 * y = 0, and the unlit cigar beside it. One geometry with vertex colours.
 */
export function leftBehindGeometry(): BufferGeometry {
  const cigar = new CylinderGeometry(0.011, 0.012, 0.12, 8);
  cigar.rotateZ(Math.PI / 2);
  cigar.rotateY(0.5);
  cigar.translate(0.19, 0.012, 0.06);
  return merge([...bowler(-0.005), tint(cigar, TONES.cigar)]);
}

/** A bowler alone, brim down on y = 0 (the one that circles the baggage belt, s20). */
export function hatGeometry(): BufferGeometry {
  return merge(bowler(-0.005));
}

/** The Grey Gentlemen of the set: standing ones (instanced) and the seated one. */
export interface GreyGentlemen {
  readonly standing: InstancedMesh;
  readonly seated: InstancedMesh;
  /** Place the standing ones: [x, z, yaw] each; the rest are hidden. */
  place(spots: readonly (readonly [number, number, number])[]): void;
  /** Show the seated one at a spot, or hide him. */
  seat(spot: { x: number; z: number; yaw: number } | null): void;
  /** 0 solid, 1 almost gone: paler and see-through. */
  setFade(fade: number): void;
  /** Breathing: a tiny scale on y, per instance phase. */
  update(clock: number): void;
  dispose(): void;
}

/** Build the Grey Gentlemen; at most `count` stand at once. */
export function createGreyGentlemen(count = 3): GreyGentlemen {
  const material = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0,
  });
  const standingGeom = standingGeometry();
  const seatedGeom = seatedGeometry();
  const standing = new InstancedMesh(standingGeom, material, count);
  standing.name = 'office-grey-gentlemen';
  standing.count = 0;
  standing.castShadow = true;
  standing.receiveShadow = true;
  standing.frustumCulled = false;
  const seated = new InstancedMesh(seatedGeom, material, 1);
  seated.name = 'office-grey-gentleman-seated';
  seated.count = 0;
  seated.castShadow = true;
  seated.receiveShadow = true;
  seated.frustumCulled = false;
  const spots: [number, number, number][] = [];
  const m = new Matrix4();
  let fade = -1;
  return {
    standing,
    seated,
    place(list): void {
      spots.length = 0;
      for (const spot of list.slice(0, count)) spots.push([spot[0], spot[1], spot[2]]);
      standing.count = spots.length;
      spots.forEach(([x, z, yaw], i) => {
        standing.setMatrixAt(i, placeMatrix({ x, y: 0, z, yaw }, m));
      });
      standing.instanceMatrix.needsUpdate = true;
    },
    seat(spot): void {
      seated.count = spot ? 1 : 0;
      if (spot) {
        seated.setMatrixAt(0, placeMatrix({ x: spot.x, y: 0, z: spot.z, yaw: spot.yaw }, m));
        seated.instanceMatrix.needsUpdate = true;
      }
    },
    setFade(value): void {
      const next = Math.min(Math.max(value, 0), 0.95);
      if (next === fade) return;
      fade = next;
      material.color.setScalar(1 + next * 0.9);
      material.transparent = next > 0.01;
      material.opacity = 1 - next * 0.85;
      material.depthWrite = next < 0.3;
      material.needsUpdate = true;
    },
    update(clock): void {
      spots.forEach(([x, z, yaw], i) => {
        const breath = 1 + 0.006 * Math.sin(clock * 1.3 + i * 2.1);
        standing.setMatrixAt(i, placeMatrix({ x, y: 0, z, yaw, sy: breath }, m));
      });
      if (spots.length > 0) standing.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      standingGeom.dispose();
      seatedGeom.dispose();
      material.dispose();
      standing.dispose();
      seated.dispose();
    },
  };
}
