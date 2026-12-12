import { type GroundAt, PAVING_LIFT_M } from './furniture';
import type { MeshBuilder, V3 } from './geometry';
import { COWORK } from './sites';

// A continuous run of contrasting stone, inspired by the pebble work in the
// Paços do Concelho courtyard. The bands straighten as they enter the gate.
const PALE = [2.85, 3.12, 3.4] as const;
const BASALT = [0.19, 0.21, 0.27] as const;
const WEST = COWORK.houseWest.x1;
const EAST = COWORK.houseEast.x0;
const CENTRE = (WEST + EAST) / 2;
const PERIOD = EAST - WEST;
const HALF = PERIOD / 2;
const CUTS = [-HALF, -HALF + 0.22, -HALF + 0.72, 0, HALF - 0.72, HALF - 0.22, HALF];

/** The court is one span on every east-west section, up to the convent walls. */
function section(z: number): [number, number] {
  let west = Infinity;
  let east = -Infinity;
  const ring = COWORK.courtyard;
  for (let i = 0; i < ring.length; i++) {
    const [x0, z0] = ring[i];
    const [x1, z1] = ring[(i + 1) % ring.length];
    if (z0 === z1 || z < Math.min(z0, z1) || z > Math.max(z0, z1)) continue;
    const x = x0 + ((x1 - x0) * (z - z0)) / (z1 - z0);
    west = Math.min(west, x);
    east = Math.max(east, x);
  }
  return [west, east];
}

/** Tessellate once at load, in the existing calçada material. The contour rows
 * include every corner so the border follows the wall instead of an axis-aligned grid. */
export function paveCowork(b: MeshBuilder, ground: GroundAt, full: boolean): void {
  const corners = [...new Set(COWORK.courtyard.map(([, z]) => z))].sort((a, c) => a - c);
  const end = corners[corners.length - 1];
  const wave = (z: number) => Math.min(1, (end - z) / 3) * 0.52 * Math.sin((z - end) * Math.PI / 3);
  const at = (x: number, z: number): V3 => [x, ground(x, z) + PAVING_LIFT_M, z];
  function row(z0: number, z1: number, gate: boolean): void {
    const [w0, e0] = gate ? [WEST, EAST] : section(z0);
    const [w1, e1] = gate ? [WEST, EAST] : section(z1);
    const offset0 = gate ? 0 : wave(z0);
    const offset1 = gate ? 0 : wave(z1);
    const north = (s: number) => Math.max(w0, Math.min(e0, s + offset0));
    const south = (s: number) => Math.max(w1, Math.min(e1, s + offset1));
    const from = Math.floor((Math.min(w0, w1) - CENTRE - 0.52) / PERIOD);
    const to = Math.ceil((Math.max(e0, e1) - CENTRE + 0.52) / PERIOD);
    for (let i = from; i <= to; i++) {
      const x = CENTRE + i * PERIOD;
      // Subdivide the pale field down the middle to follow the sloping ground.
      for (let j = 1; j < CUTS.length; j++) {
        const a = north(x + CUTS[j - 1]);
        const d = north(x + CUTS[j]);
        const c = south(x + CUTS[j]);
        const p = south(x + CUTS[j - 1]);
        const colour = j === 2 || j === 5 ? BASALT : PALE;
        if (d > a) b.tri('paving', at(a, z0), at(c, z1), at(d, z0), colour);
        if (c > p) b.tri('paving', at(a, z0), at(p, z1), at(c, z1), colour);
      }
    }
  }
  for (let i = 1; i < corners.length; i++) {
    const start = corners[i - 1];
    const depth = corners[i] - start;
    const steps = Math.ceil(depth / (full ? 0.47 : 0.78));
    for (let j = 0; j < steps; j++) {
      row(start + (depth * j) / steps, start + (depth * (j + 1)) / steps, false);
    }
  }
  for (let z = end; z < COWORK.houseEast.z1; z += 1) {
    row(z, Math.min(COWORK.houseEast.z1, z + 1), true);
  }
}
