import type { WorldMeta } from '../../format';
import { BARREIRINHA } from './sites';
import type { Detail } from './facade';
import { type GroundAt } from './furniture';
import { hash01, type MeshBuilder, type V3 } from './geometry';

/** Lower the surveyed bathing enclosure in the decoded terrain, keeping its upper footway. */
export function gradeBarreirinhaBaths(meta: WorldMeta, heights: Float32Array): void {
  const { cols, rows } = meta.grid;
  const dx = meta.size_m.x / (cols - 1), dz = meta.size_m.z / (rows - 1);
  const col = (x: number) => Math.ceil((x + meta.size_m.x / 2) / dx);
  const row = (z: number) => Math.ceil((z + meta.size_m.z / 2) / dz);
  for (let r = row(1121); r < row(1172); r++) {
    for (let c = col(1618); c < col(1702); c++) {
      const x = c * dx - meta.size_m.x / 2, z = r * dz - meta.size_m.z / 2;
      const i = r * cols + c;
      if (heights[i] <= meta.sea_level_m) continue;
      const rim = 1124 + Math.max(0, 1648 - x) * 0.22;
      // The eastern stair has a longer run than the exposed rock below the promenade.
      const run = 10 + 14 * Math.max(0, 1 - Math.abs(x - 1677) / 13);
      const depth = Math.max(0, Math.min(1, (z - rim) / run));
      const shoulder = Math.max(0, Math.min(1, (x - 1618) / 13, (1702 - x) / 13));
      heights[i] += (meta.sea_level_m + 2.25 - heights[i]) * depth * shoulder;
    }
  }
}

/** Basalt face, sea-level sun deck and the stair down its eastern flank. */
export function bathingPlatform(b: MeshBuilder, ground: GroundAt, detail: Detail): void {
  // Sweep the deck between its surveyed edges. Each row ends on the outline, including
  // the oblique seaward lip where square terrain patches used to jut out over the beach.
  const sections = [
    [1141, 1633, 1669], [1147, 1630.6, 1678], [1151, 1629, 1670.44],
    [1155, 1637, 1662.89], [1156, 1661, 1661],
  ];
  const deckPoint = (x: number, z: number): V3 => [x, ground(x, z) + 0.09, z];
  for (let i = 1; i < sections.length; i++) {
    const [z0, left0, right0] = sections[i - 1];
    const [z1, left1, right1] = sections[i];
    const rows = Math.ceil(z1 - z0), cols = Math.ceil(Math.max(right0 - left0, right1 - left1) / 1.5);
    const at = (row: number, col: number): V3 => {
      const t = row / rows, u = col / cols;
      const left = left0 + (left1 - left0) * t, right = right0 + (right1 - right0) * t;
      return deckPoint(left + (right - left) * u, z0 + (z1 - z0) * t);
    };
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const edge = col === 0 || col === cols - 1 || i === sections.length - 1;
        const colour = edge ? 0x484647 : 0xd6cbbc;
        b.quad(edge ? 'stone' : 'wall', at(row,col), at(row+1,col),
          at(row+1,col+1), at(row,col+1), colour);
      }
    }
  }
  // Irregular ledges rise from the apron to the upper path. Sample the same ground as physics.
  const brow = (x: number) => 1125 + Math.max(0, 1648 - x) * 0.22;
  const ledge = (i: number, j: number): V3 => {
    const x = 1631 + 2.7 * i + (j % 2) * 0.52;
    const z = brow(x) + j * 3.25 + hash01(i, j) * 0.6;
    return [x, ground(x, z) + 0.25 + hash01(j, i, 4) * 0.55, z];
  };
  const stone = [0x373638, 0x4c4745, 0x414044, 0x57504b];
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 4; j++) {
      const a = ledge(i,j), c = ledge(i+1,j+1);
      b.tri('stone', a, ledge(i,j+1), c, stone[Math.floor(hash01(i,j,5)*4)]);
      b.tri('stone', a, c, ledge(i+1,j), stone[Math.floor(hash01(i,j,7)*4)]);
    }
  }
  // White concrete gallery and turquoise changing rooms set into the cliff.
  const { x0, x1, z0, z1 } = BARREIRINHA.baths;
  const floor = ground((x0+x1)/2,z1);
  const roof = (ground(x0,z0)+ground(x1,z0)+ground(x0,z1)+ground(x1,z1))/4 + 3.9;
  const lintel = Math.min(floor + 2.35, roof);
  b.aabox('wall', x0, floor-0.6, z0, x1-x0, lintel-floor+0.6, z1-z0-0.7, 0x84b9b5);
  if (roof > lintel) {
    b.aabox('wall', x0, lintel, z0, x1-x0, roof-lintel, z1-z0-0.7, 0xe7e3d6);
  }
  b.aabox('paint', x0-0.2, roof-0.22, z0, x1-x0+0.4, 0.24, z1-z0+0.3, 0xe8ede1);
  for (let x = x0+0.4; x < x1; x += 4.35) {
    b.aabox('wall', x,floor-0.12,z1-0.38,0.38,roof-floor-0.1,0.38,0xe3ebdf);
    if (detail === 'far') continue;
    b.aabox('paint', x+0.8,floor,z1-0.72,1.18,2.1,0.08,0x306d73);
    b.aabox('glass', x+2.25,floor+1.3,z1-0.72,1.15,0.65,0.08,0x355963);
  }
  // The stair follows the graded hillside; treads stay close to the walkable surface.
  for (let i = 0; i < 43; i++) {
    const z = 1123.5 + i * 0.56;
    const top = Math.max(ground(1675.9,z), ground(1678.1,z), ground(1677,z+0.56)) + 0.08;
    const base = Math.min(top - 0.24, ground(1677,z+0.56) - 0.15);
    const left = 1675.9, right = 1678.1;
    const slab = stone[i % stone.length];
    const profile: V3[] = [
      [left, top, z], [left, top, z + 0.51],
      [left, top - 0.035, z + 0.56], [left, base, z + 0.56], [left, base, z],
    ];
    const opposite: V3[] = profile.map(([, y, atZ]) => [right, y, atZ]);
    // Cut basalt underfoot, with the rough split face left visible on the riser.
    const joint = left + (i % 2 === 0 ? 0.84 : 1.36);
    for (const [a, c, tint] of [
      [left, joint, slab], [joint, joint + 0.016, 0x272629],
      [joint + 0.016, right, stone[(i + 1) % stone.length]],
    ]) {
      b.quad('paint', [a,top,z], [a,top,z+0.51], [c,top,z+0.51], [c,top,z], tint);
    }
    for (let face = 1; face < 3; face++) {
      // A narrow bevel picks up daylight above the darker basalt riser.
      b.quad(face === 1 ? 'paint' : 'stone', profile[face], profile[face + 1],
        opposite[face + 1], opposite[face], face === 1 ? 0x908980 : slab);
    }
    b.polygon('stone', [...profile].reverse(), slab);
    b.polygon('stone', opposite, slab);
    if (i % 3 === 0 && i < 42) {
      const next = Math.min(42, i + 3) * 0.56 + 1123.5;
      const h = ground(1678, z);
      b.aabox('paint', 1678, h, z, 0.06, 0.98, 0.06, 0x4d898a);
      b.box('paint', [1678,h+0.95,z], [0.07,0,0], [0,0.055,0],
        [0,ground(1678,next)-h,next-z], 0x609999);
    }
  }
  if (detail === 'far') return;
  for (const x of [1637,1644,1651,1658,1665]) {
    const z = 1147 + Math.sin(x) * 1.1, h = ground(x,z);
    b.prism('paint', x,h,z,0.035,2.05,5,0xd3d4c9,false);
    b.cone('paint', x,h+1.84,z,1.22,0.36,8,[0xe6eef0,0x669eb3],true);
    for (const side of [-1,1]) {
      const px = x + side * 1.22, y = ground(px,z);
      for (const foot of [-0.44, 0.53]) {
        const bottom = ground(px, z + foot);
        b.aabox('paint', px-0.24,bottom,z+foot,0.48,Math.max(0.03,y+0.34-bottom),0.065,0xd2d6c7);
      }
      b.aabox('paint', px-0.29,y+0.34,z-0.62,0.58,0.065,1.28,0x487d99);
      b.box('paint',[px-0.29,y+0.34,z+0.66],[0.58,0,0],[0,0.065,0],[0,0.32,0.48],0x588fa7);
    }
  }
}
