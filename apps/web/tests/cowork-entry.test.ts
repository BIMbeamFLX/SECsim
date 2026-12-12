import { expect, it } from 'vitest';
import { ringAreaFromAbove } from '../src/world/mesh/buildings';
import { paveCowork } from '../src/world/layers/landmarks/coworkCalcada';
import { portal } from '../src/world/layers/landmarks/coworkPortal';
import { MeshBuilder, PARTS, frameOf } from '../src/world/layers/landmarks/geometry';
import { COWORK } from '../src/world/layers/landmarks/sites';

const slope = (x: number, z: number) => 58 - (z - 742) * 0.23 + (x - 159) * 0.08;

it.each([true, false])('covers the court and passage with upward-facing paving (full %s)', full => {
  const b = new MeshBuilder();
  paveCowork(b, slope, full);
  const { houseWest, houseEast, courtyard } = COWORK;
  const end = Math.max(...courtyard.map(p => p[1]));
  const passage = (houseEast.x0 - houseWest.x1) * (houseEast.z1 - end);
  const { positions, normals } = b.arrays('paving');
  let area = 0;
  let minNormal = 1;
  for (let i = 0; i < positions.length; i += 9) {
    const [ax, , az, bx, , bz, cx, , cz] = positions.slice(i, i + 9);
    area += ringAreaFromAbove([[ax, az], [bx, bz], [cx, cz]]);
    minNormal = Math.min(minNormal, normals[i + 1]);
  }
  expect(minNormal).toBeGreaterThan(0.9);
  expect(area).toBeCloseTo(Math.abs(ringAreaFromAbove(courtyard)) + passage, 4);
});

it('keeps three metres clear under the arches for the scooter', () => {
  const { houseWest, houseEast } = COWORK;
  const centre = (houseWest.x1 + houseEast.x0) / 2;
  const b = new MeshBuilder();
  const top = slope(centre, houseEast.z0) + 3.5;
  for (const z of [houseEast.z0, houseEast.z1]) {
    const street = z === houseEast.z1;
    const step = street ? 1 : -1;
    const frame = frameOf([centre - 3 * step, z], [centre + 3 * step, z], [centre, z - step]);
    portal(b, frame, 1.25, 4.75, top, street, slope);
  }
  let clearance = Infinity;
  for (const part of PARTS) {
    const { positions } = b.arrays(part);
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = positions.slice(i, i + 3);
      if (Math.abs(x - centre) < 1.5) clearance = Math.min(clearance, y - slope(x, z));
    }
  }
  expect(Number.isFinite(clearance)).toBe(true);
  expect(clearance).toBeGreaterThan(2.7);
});
