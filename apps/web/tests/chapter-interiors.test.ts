import { describe, expect, it } from 'vitest';
import { InstancedMesh, Matrix4 } from 'three';
import { buildInterior, hasHomePlanter } from '../src/interiors/models';
import { aislePosition, INTERIORS, STATION_X } from '../src/interiors/rooms';

describe('chapter interiors', () => {
  it('serves the confirmed interiors across the full campaign', () => {
    expect(new Set(INTERIORS.map(r => r.week))).toEqual(new Set([1, 2, 3, 4, 5, 6]));
    expect(new Set(INTERIORS.map(r => r.id)).size).toBe(INTERIORS.length);
    expect(INTERIORS.filter(r => r.week === 6).map(r => r.id)).toEqual(['firmware-workbench', 'relay-window']);
  });

  for (const room of INTERIORS) {
    it('builds ' + room.id + ' with two reachable stations within four geometry batches', () => {
      room.stations.forEach((s, i) => {
        expect(s.detail.length).toBeGreaterThan(10);
        expect(aislePosition(STATION_X[i], -.15)).toEqual({x: STATION_X[i], z: -.15});
      });
      const model = buildInterior(room);
      expect(model.root.children.length).toBeGreaterThan(0);
      expect(model.root.children.length).toBeLessThanOrEqual(4);
      model.dispose();
    });
  }

  it('lays the paper capsule on the bin lid under Racoodni, clear of his head', () => {
    const room = INTERIORS.find(r => r.id === 'tube-post')!;
    const model = buildInterior(room);
    const matrix = new Matrix4();
    const capsules: Matrix4[] = [];
    for (const mesh of model.root.children) {
      if (!(mesh instanceof InstancedMesh) || mesh.geometry.type !== 'CylinderGeometry') continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const [x, z] = [matrix.elements[12], matrix.elements[14]];
        if (Math.hypot(x - 2.7, z + .66) < .08) capsules.push(matrix.clone());
      }
    }
    expect(capsules).toHaveLength(1);
    const e = capsules[0].elements;
    // Lying flat (its axis is horizontal), resting on the lid's top at y .707 and below the
    // snout, whose underside is at y .754 where cast.ts stands him (y .63, 0.26 m tall).
    expect(Math.abs(e[5])).toBeLessThan(1e-6);
    const radius = Math.hypot(e[8], e[9], e[10]) / 2;
    expect(e[13] - radius).toBeCloseTo(.7075, 3);
    expect(e[13] + radius).toBeLessThan(.754);
    model.dispose();
  });

  it('sets three dinner plates in both visits to the apartment', () => {
    const dinners = INTERIORS.filter(room => room.stations.some(station => station.prop === 'dinner'));
    expect(dinners).toHaveLength(2);
    for (const room of dinners) {
      const model = buildInterior(room);
      let plates = 0;
      const matrix = new Matrix4();
      for (const mesh of model.root.children) {
        if (!(mesh instanceof InstancedMesh) || mesh.geometry.type !== 'CylinderGeometry') continue;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          if (Math.abs(matrix.elements[0] - .35) < .001 && Math.abs(matrix.elements[13] - .913) < .001) plates++;
        }
      }
      expect(plates).toBe(3);
      model.dispose();
    }
  });

  it('keeps the visitor within the clear aisle on overshoot', () => {
    expect(aislePosition(6, -3)).toEqual({x: 2.7, z: -.18});
    expect(aislePosition(-6, 2)).toEqual({x: -2.7, z: 1.55});
  });

  it('adds the planted stem and two leaves to each time slice at home', () => {
    const homes = INTERIORS.filter(r => hasHomePlanter(r.id));
    expect(homes.map(r => r.id)).toEqual(['old-town-flat', 'friday-bedroom', 'bare-flat']);
    for (const room of homes) {
      const empty = buildInterior(room), green = buildInterior(room, new Set(), {planted: true});
      const count = (model: typeof empty) => model.root.children.reduce(
        (sum, part) => sum + (part instanceof InstancedMesh ? part.count : 0), 0);
      expect(count(green) - count(empty)).toBe(3);
      empty.dispose(); green.dispose();
    }
  });

  it('places a flame above the candle only after Avó lights the wick', () => {
    const kitchen = INTERIORS.find(r => r.id === 'avo-kitchen')!;
    const cold = buildInterior(kitchen), warm = buildInterior(kitchen, new Set(['candle']));
    function hasFlame(root: typeof cold.root) {
      const matrix = new Matrix4();
      return root.children.some(mesh => {
        if (!(mesh instanceof InstancedMesh)) return false;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          const [x, y, z] = matrix.elements.slice(12, 15);
          if (Math.abs(x - STATION_X[1]) < .001 && Math.abs(y - 1.38) < .001 &&
            Math.abs(z + 1.30) < .001) return true;
        }
        return false;
      });
    }
    expect(hasFlame(cold.root)).toBe(false);
    expect(hasFlame(warm.root)).toBe(true);
    cold.dispose(); warm.dispose();
  });
});
