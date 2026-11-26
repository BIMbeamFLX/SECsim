/**
 * Office swivel chair built in code (round 20): fabric seat and back with soft edges, a gas
 * column, a five-star base with castors; flat colours that suit the comic look. About 600
 * triangles, where the CC0 Meshy chair cost 1,781 and a blotchy 512 px texture (45 chairs, 80k
 * triangles in every office frame). Frame as the old file: floor at y = 0, 1 m tall, the back
 * towards -z, footprint about 0.6 m.
 */
import {
  type BufferGeometry,
  BoxGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Measures of the chair, metres. */
export const OFFICE_CHAIR = {
  heightM: 1.0,
  seatTopM: 0.5,
  seat: { w: 0.48, d: 0.46, t: 0.07 },
  back: { w: 0.44, h: 0.42, t: 0.06, bottomM: 0.57, z: -0.24, tilt: 0.12 },
  baseRadiusM: 0.29,
} as const;

const FABRIC = new Color(0x3d4045);
const PLASTIC = new Color(0x1d1e20);
const METAL = new Color(0x8a8d91);

/** A rounded rectangle cushion: w x d in the plane, t thick, soft bevelled edges. */
function cushion(w: number, d: number, t: number, r: number): BufferGeometry {
  const s = new Shape();
  const x = w / 2 - r;
  const y = d / 2 - r;
  s.moveTo(-x, -d / 2);
  s.lineTo(x, -d / 2);
  s.quadraticCurveTo(w / 2, -d / 2, w / 2, -y);
  s.lineTo(w / 2, y);
  s.quadraticCurveTo(w / 2, d / 2, x, d / 2);
  s.lineTo(-x, d / 2);
  s.quadraticCurveTo(-w / 2, d / 2, -w / 2, y);
  s.lineTo(-w / 2, -y);
  s.quadraticCurveTo(-w / 2, -d / 2, -x, -d / 2);
  const bevel = Math.min(0.018, t / 3);
  const g = new ExtrudeGeometry(s, {
    depth: t - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 3,
  });
  g.translate(0, 0, -(t - bevel * 2) / 2);
  return g;
}

function painted(geometry: BufferGeometry, color: Color): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) color.toArray(c, i * 3);
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}

/** The chair as one geometry with vertex colours (fabric, plastic, metal). */
export function officeChairGeometry(): BufferGeometry {
  const C = OFFICE_CHAIR;
  const parts: BufferGeometry[] = [];
  // Seat: the cushion lies flat, its top at seatTopM.
  const seat = cushion(C.seat.w, C.seat.d, C.seat.t, 0.06);
  seat.rotateX(-Math.PI / 2);
  seat.translate(0, C.seatTopM - C.seat.t / 2, 0.01);
  parts.push(painted(seat, FABRIC));
  // Seat pan under the cushion.
  const pan = new BoxGeometry(C.seat.w * 0.7, 0.03, C.seat.d * 0.6);
  pan.translate(0, C.seatTopM - C.seat.t - 0.015, 0);
  parts.push(painted(pan, PLASTIC));
  // Back, leaning back a little, on a bar from under the seat.
  const back = cushion(C.back.w, C.back.h, C.back.t, 0.08);
  back.translate(0, C.back.h / 2, 0);
  back.rotateX(-C.back.tilt);
  back.translate(0, C.back.bottomM, C.back.z);
  parts.push(painted(back, FABRIC));
  const bar = new BoxGeometry(0.06, 0.24, 0.025);
  bar.rotateX(-C.back.tilt);
  bar.translate(0, C.seatTopM - 0.02, C.back.z - 0.035);
  parts.push(painted(bar, PLASTIC));
  // Gas column.
  const column = new CylinderGeometry(0.024, 0.03, C.seatTopM - C.seat.t - 0.1, 8, 1, true);
  column.translate(0, 0.07 + (C.seatTopM - C.seat.t - 0.1) / 2, 0);
  parts.push(painted(column, METAL));
  // Five-star base with castors.
  const hub = new CylinderGeometry(0.045, 0.05, 0.05, 10);
  hub.translate(0, 0.075, 0);
  parts.push(painted(hub, PLASTIC));
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
    const leg = new BoxGeometry(C.baseRadiusM, 0.03, 0.04);
    leg.translate(C.baseRadiusM / 2, 0.07, 0);
    leg.rotateY(a);
    parts.push(painted(leg, PLASTIC));
    const wheel = new CylinderGeometry(0.025, 0.025, 0.025, 8);
    wheel.rotateZ(Math.PI / 2);
    wheel.rotateY(a);
    const r = C.baseRadiusM - 0.02;
    wheel.translate(Math.cos(a) * r, 0.025, -Math.sin(a) * r);
    parts.push(painted(wheel, PLASTIC));
  }
  for (const g of parts) {
    for (const name of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
    }
  }
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  if (!merged) throw new Error('office chair: merge failed');
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}
