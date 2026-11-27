import type { WorldMeta } from '../../format';
import { BARREIRINHA } from './sites';
import type { Detail } from './facade';
import { drape, type GroundAt } from './furniture';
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
  const apron: [number, number][] = [
    [1633,1141], [1669,1141], [1678,1147], [1661,1156], [1637,1155], [1629,1151],
  ];
  drape(b, 'wall', apron, detail === 'full' ? 2 : 4, ground, () => 0xe6dbca);
  // Irregular ledges rise from the apron to the upper path. Sample the same ground as physics.
  const brow = (x: number) => 1125 + Math.max(0, 1648 - x) * 0.22;
  const ledge = (i: number, j: number): V3 => {
    const x = 1631 + 2.7 * i + (j % 2) * 0.52;
    const z = brow(x) + j * 3.25 + hash01(i, j) * 0.6;
    return [x, ground(x, z) + 0.25 + hash01(j, i, 4) * 0.55, z];
  };
  const stone = [0x453f3b, 0x60564c, 0x50494a, 0x6a5d54];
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
  b.aabox('wall', x0, floor-0.6, z0, x1-x0, roof-floor+0.6, z1-z0-0.7, 0x64abad);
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
    const y = ground(1677, z);
    b.aabox('paving', 1675.9, y - 0.33, z, 2.2, 0.41, 0.56, 0xd2cbc0);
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
      b.aabox('paint', px-0.29,y+0.14,z-0.62,0.58,0.12,1.32,0x487d99);
      b.box('paint',[px-0.29,y+0.26,z+0.68],[0.58,0,0],[0,0.075,0],[0,0.32,0.48],0x588fa7);
    }
  }
}
