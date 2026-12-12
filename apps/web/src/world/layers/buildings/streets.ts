import type { Road, Vec2 } from '../../format';
import type { BuildingPlan } from './mesher';
import { Facade } from './style';
import { Balcony } from './layout';

/** Only dress street fronts. A nearby backyard or the back of a shop stays residential. */
const routes = new Map([
  ['Rua da Carreira', 7], ['Rua de Santa Maria', 5], ['Rua Doutor Fernão de Ornelas', 11],
  ['Avenida Arriaga', 13], ['Rua do Aljube', 8], ['Rua da Sé', 7], ['Rua do Bettencourt', 6],
  ['Rua dos Ferreiros', 7], ['Rua do Castanheiro', 7], ['Rua das Pretas', 6],
  ['Rua da Alfândega', 8], ['Rua das Cruzes', 6], ['Beco da Levada', 6],
]);

interface Street {
  a: Vec2;
  dx: number;
  dz: number;
  length: number;
  reach: number;
  name: string;
}

/** Bucket the named OSM segments once, while planning the town. No search at render time. */
export function dressStreetFronts(plans: readonly BuildingPlan[], roads: readonly Road[]): void {
  const cells = new Map<number, Street[]>();
  const tile = (a: number) => Math.floor(a / 32);
  const key = (x: number, z: number) => x * 8192 + z;
  for (const { name, points, tunnel, bridge } of roads) {
    if (!name || tunnel || bridge) continue;
    const reach = routes.get(name);
    if (!reach) continue;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length < 0.01) continue;
      const street = { a, dx: dx / length, dz: dz / length, length, reach, name };
      for (let u = tile(Math.min(a[0], b[0]) - reach); u <= tile(Math.max(a[0], b[0]) + reach); u++) {
        for (let v = tile(Math.min(a[1], b[1]) - reach); v <= tile(Math.max(a[1], b[1]) + reach); v++) {
          const k = key(u, v);
          const list = cells.get(k);
          if (list) list.push(street);
          else cells.set(k, [street]);
        }
      }
    }
  }

  for (const plan of plans) {
    if (plan.style.facade !== Facade.Traditional || plan.style.landmark !== 'none') continue;
    const ring = plan.outline;
    for (let i = 0; i < ring.length; i++) {
      const layout = plan.layouts[i];
      if (!layout || layout.shared || !layout.bays) continue;
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
      const candidates = cells.get(key(tile(x), tile(z)));
      if (!candidates) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length < 3.1) continue;
      let best = Infinity, name = '';
      for (const s of candidates) {
        if (Math.abs(dx * s.dx + dz * s.dz) < 0.74 * length) continue;
        const t = Math.min(s.length, Math.max(0, (x - s.a[0]) * s.dx + (z - s.a[1]) * s.dz));
        const rx = s.a[0] + s.dx * t - x, rz = s.a[1] + s.dz * t - z;
        const d = Math.hypot(rx, rz);
        if (d > s.reach || d >= best || dx * rz - dz * rx < 0.72 * d * length || d < 1) continue;
        best = d;
        name = s.name;
      }
      if (!name) continue;
      layout.street = true;
      if (name === 'Rua de Santa Maria') {
        layout.front = true;
        if (layout.doorBay < 0) layout.doorBay = (plan.seed32 >>> 0) % Math.min(layout.bays, 15);
      }
      if (layout.balcony === Balcony.None && plan.seed32 % 3 === 0) layout.balcony = Balcony.Even;
    }
  }
}
