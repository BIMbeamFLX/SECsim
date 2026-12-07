import type { QuayFace } from '../../mesh/quay';
import { ModelBuilder, rgb, type V3 } from './model';

/** Suspended rubber rings on the inner face of the working berth at Forte do Ilhéu. */
export function addMolheFenders(builder: ModelBuilder, faces: readonly QuayFace[]): void {
  const berth = faces.filter(f => f.sea && f.nz < -.4 && f.az > 1680 && f.az < 1760);
  const rubber = rgb('#292a29'), shoulder = rgb('#353635'), steel = rgb('#68635b');
  const profile = [[.35, .14], [.77, .12], [.87, .24], [.80, .46], [.40, .49], [.32, .37]];
  for (let x = -76; x <= 36; x += 16) {
    const face = berth.find(f => Math.min(f.ax, f.bx) <= x && x < Math.max(f.ax, f.bx));
    if (!face) continue;
    const t = (x - face.ax) / (face.bx - face.ax);
    const z = face.az + t * (face.bz - face.az), cap = face.topA + t * (face.topB - face.topA);
    const tx = -face.nz, tz = face.nx;
    const at = (u: number, y: number, out: number): V3 =>
      [x + u * tx + out * tz, cap + y * .75, z + u * tz - out * tx];
    for (const side of [-1, 1]) {
      builder.tube(at(side * .77, -.08, .015), at(side * .49, -.60, .27),
        .044, .044, 5, steel);
    }
    const centre = -1.24;
    const sections = Array.from({ length: 16 }, (_, i) => {
      const angle = Math.PI * i / 8;
      return profile.map(([radius, depth]) =>
        at(radius * Math.cos(angle), centre + radius * Math.sin(angle), depth));
    });
    for (let i = 0; i < sections.length; i++) {
      const a = sections[i], b = sections[(i + 1) % sections.length];
      for (let j = 0; j < profile.length; j++) {
        const k = (j + 1) % profile.length;
        const angle = Math.PI * (i + .5) / 8;
        const radial = profile[k][1] - profile[j][1], outward = profile[j][0] - profile[k][0];
        const facing: V3 = [radial * Math.cos(angle) * tx + outward * tz,
          radial * Math.sin(angle), radial * Math.cos(angle) * tz - outward * tx];
        builder.quad(a[j], b[j], b[k], a[k], facing, j === 2 ? shoulder : rubber);
      }
    }
  }
}
