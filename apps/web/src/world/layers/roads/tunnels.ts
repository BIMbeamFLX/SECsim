/**
 * Tunnel portals: a head wall with an arched, dark opening where a tunnel enters the hillside.
 * The tunnel itself is not drawn. Pure functions.
 */
import type { MeshBuilder, Rgb, Vec3 } from './builder';
import type { GroundAt, Portal, RoadPlan } from './network';
import { pointAt } from './path';

const WALL: Rgb = [0.78, 0.76, 0.72];
const WALL_LOW: Rgb = [0.55, 0.54, 0.52];
const RING: Rgb = [0.98, 0.97, 0.94];
const LINING: Rgb = [0.3, 0.3, 0.3];
const DARK: Rgb = [0.004, 0.004, 0.005];
const ARCH_STEPS = 8;

/** Size of a portal opening, metres. */
export interface PortalSize {
  width: number;
  height: number;
  /** Width of the head wall on each side of the opening. */
  wing: number;
}

/** Opening size for a road: a full bore for cars, a doorway for footpaths. */
export function portalSize(plan: RoadPlan): PortalSize {
  if (plan.style.vehicle) return { width: plan.style.widthM + 1.6, height: 5.4, wing: 2.4 };
  return { width: Math.max(plan.style.widthM + 0.6, 2.2), height: 2.8, wing: 0.9 };
}

/** Outline of the opening from the bottom left over the arch to the bottom right. */
export function archOutline(size: PortalSize): [number, number][] {
  const half = size.width / 2;
  const rise = Math.min(half, size.height * 0.45);
  const spring = size.height - rise;
  const out: [number, number][] = [[half, 0]];
  for (let k = 0; k <= ARCH_STEPS; k += 1) {
    const angle = (Math.PI * k) / ARCH_STEPS;
    out.push([half * Math.cos(angle), spring + rise * Math.sin(angle)]);
  }
  out.push([-half, 0]);
  return out;
}

/** Add one portal of a tunnel plan to the builder. */
export function buildPortal(
  plan: RoadPlan,
  portal: Portal,
  groundAt: GroundAt,
  builder: MeshBuilder,
): void {
  if (plan.line.length < 2) return;
  const spot = pointAt(plan.line, plan.cum, portal.at);
  const here = [spot.x, spot.z];
  const dx = spot.tx * portal.into;
  const dz = spot.tz * portal.into;
  const size = portalSize(plan);
  const floor = groundAt(here[0], here[1]);
  const at = (lateral: number, y: number, depth: number): Vec3 => [
    here[0] + dz * lateral + dx * depth,
    floor + y,
    here[1] - dx * lateral + dz * depth,
  ];
  const outward: Vec3 = [-dx, 0, -dz];
  const outline = archOutline(size);
  const half = size.width / 2;
  const edge = half + size.wing;
  const top = size.height + 1.5;
  const base = -2.5;
  const ringOut = 0.45;
  const ringFront = -0.3;
  const back = 1.2;
  const rear = 3;
  const centre: [number, number] = [0, size.height * 0.45];

  builder.quadFacing(at(edge, base, 0), at(half, base, 0), at(half, top, 0), at(edge, top, 0),
    outward, WALL_LOW, WALL);
  builder.quadFacing(at(-half, base, 0), at(-edge, base, 0), at(-edge, top, 0), at(-half, top, 0),
    outward, WALL_LOW, WALL);
  for (let k = 1; k < outline.length - 2; k += 1) {
    const [x0, y0] = outline[k];
    const [x1, y1] = outline[k + 1];
    builder.quadFacing(at(x0, y0, 0), at(x1, y1, 0), at(x1, top, 0), at(x0, top, 0), outward, WALL);
  }
  builder.quadFacing(at(edge, top, 0), at(-edge, top, 0), at(-edge, top, rear),
    at(edge, top, rear), [0, 1, 0], WALL);
  builder.quadFacing(at(edge, base, rear), at(-edge, base, rear), at(-edge, top, rear),
    at(edge, top, rear), [dx, 0, dz], WALL_LOW, WALL);
  for (const side of [1, -1]) {
    builder.quadFacing(
      at(side * edge, base, 0), at(side * edge, base, rear), at(side * edge, top, rear),
      at(side * edge, top, 0), [dz * side, 0, -dx * side], WALL_LOW, WALL,
    );
  }

  for (let k = 0; k < outline.length - 1; k += 1) {
    const [x0, y0] = outline[k];
    const [x1, y1] = outline[k + 1];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const inX = centre[0] - mx;
    const inY = centre[1] - my;
    const inward: Vec3 = [dz * inX, inY, -dx * inX];
    builder.quadFacing(at(x0, y0, ringFront), at(x1, y1, ringFront), at(x1, y1, back),
      at(x0, y0, back), inward, LINING, DARK);
    const scale0 = 1 + ringOut / Math.max(Math.hypot(x0, y0 - centre[1]), 0.5);
    const scale1 = 1 + ringOut / Math.max(Math.hypot(x1, y1 - centre[1]), 0.5);
    const ox0 = x0 * scale0;
    const oy0 = y0 <= 0 ? base : centre[1] + (y0 - centre[1]) * scale0;
    const ox1 = x1 * scale1;
    const oy1 = y1 <= 0 ? base : centre[1] + (y1 - centre[1]) * scale1;
    const i0 = y0 <= 0 ? base : y0;
    const i1 = y1 <= 0 ? base : y1;
    builder.quadFacing(at(x0, i0, ringFront), at(x1, i1, ringFront), at(ox1, oy1, ringFront),
      at(ox0, oy0, ringFront), outward, RING);
    builder.quadFacing(at(ox0, oy0, ringFront), at(ox1, oy1, ringFront), at(ox1, oy1, 0),
      at(ox0, oy0, 0), [-inward[0], -inward[1], -inward[2]], RING);
  }
  for (let k = 1; k < outline.length - 2; k += 1) {
    const [x0, y0] = outline[k];
    const [x1, y1] = outline[k + 1];
    builder.triangleFacing(at(0, 0, back), at(x0, y0, back), at(x1, y1, back), outward, DARK);
  }
  builder.triangleFacing(
    at(0, 0, back), at(outline[0][0], 0, back), at(outline[1][0], outline[1][1], back),
    outward, DARK,
  );
  const last = outline.length - 1;
  builder.triangleFacing(
    at(0, 0, back), at(outline[last - 1][0], outline[last - 1][1], back),
    at(outline[last][0], 0, back), outward, DARK,
  );
}
