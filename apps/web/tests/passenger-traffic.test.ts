import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dirFetch, REAL_WORLD_DIR } from './helpers';
import { loadWorld } from '../src/world/load';
import { gridFromWorld, heightAt } from '../src/world/heightfield';
import { createPierIndex, planWorldPiers } from '../src/world/mesh/piers';
import { describe, expect, it } from 'vitest';
import { passengerTraffic } from '../src/world/layers/harbour/passengers';
import { createPassengerWake, updateWashBounds } from '../src/world/layers/sea/passengerWake';
import { parsePropManifest } from '../src/world/layers/props/library';
import { Mesh, ShaderLib } from 'three';

describe('scheduled harbour visitors', () => {
  it('keeps the outer foam inside the wash bounds as the track bends past a sampled stern', () => {
    const wake = createPassengerWake();
    // Stern at (0, 0), mid at (20, 1), tail at (24, 20). The bend briefly goes south of z=0.
    wake.pose.set(0, 36, 0, 1);
    wake.hull.set(72, 14, 1, 0);
    wake.sternTrail.set(20, 1, 24, 20);
    updateWashBounds(wake);
    const bounds = wake.washBounds, radius = 14 * (0.49 + 0.135);
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const x = 20 * 4 * t * (1 - t) + 24 * t * (2 * t - 1);
      const z = 4 * t * (1 - t) + 20 * t * (2 * t - 1);
      expect(x - radius).toBeGreaterThanOrEqual(bounds.x);
      expect(z - radius).toBeGreaterThanOrEqual(bounds.y);
      expect(x + radius).toBeLessThanOrEqual(bounds.z);
      expect(z + radius).toBeLessThanOrEqual(bounds.w);
    }
  });
  it('fits the bow foam to the packed liner and clears the profile for the next ferry', () => {
    const path = join(process.cwd(), 'public/models/world/funchal-liner/manifest.json');
    const manifest = parsePropManifest(JSON.parse(readFileSync(path, 'utf8')));
    if (!manifest) throw Error('Invalid liner manifest');
    const wake = createPassengerWake();
    const traffic = passengerTraffic(wake, { manifest, lods: [[], []], dispose() {} });
    try {
      traffic.update(340 + 135, 0);
      expect(wake.hull.z).toBeGreaterThan(0);
      expect(wake.hull.w * wake.hull.x).toBe(32);
      traffic.update(340 + 210, 0);
      expect(wake.hull.z).toBe(0);
      traffic.update(880 + 135, 0);
      expect(wake.hull.z).toBeGreaterThan(0);
      expect(wake.hull.w).toBe(0);
    } finally { traffic.dispose(); }
  });
  it('fades the passenger glazing from dark by day to lit at night', () => {
    const traffic = passengerTraffic();
    try {
      const ferry = traffic.ships[0];
      if (!(ferry instanceof Mesh)) throw new Error('expected procedural ferry');
      const uniforms: Record<string, { value: number }> = {};
      const shader = { ...ShaderLib.standard, uniforms };
      ferry.material.onBeforeCompile(shader as never, null as never);
      const paint = ferry.geometry.getAttribute('paint').array;
      expect(Math.min(...paint)).toBe(0);
      expect(Math.max(...paint)).toBeGreaterThan(0.4);
      traffic.update(0, 0, 1);
      expect(uniforms.uCabinLights.value).toBe(0);
      traffic.update(0, 0, 0.33);
      expect(uniforms.uCabinLights.value).toBeCloseTo(0.5);
      traffic.update(0, 0, 0);
      expect(uniforms.uCabinLights.value).toBe(1);
    } finally { traffic.dispose(); }
  });
  it('ships two detail levels that fit the cruise berth and share the deck materials', () => {
    const folder = join(process.cwd(), 'public/models/world/funchal-liner');
    const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
    expect(manifest.size_m.z).toBeLessThanOrEqual(128);
    expect(manifest.size_m.x).toBeCloseTo(20);
    const levels = ['lod0', 'lod1'].map(level => {
      const bytes = readFileSync(join(folder, level + '.glb'));
      const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      const triangles = gltf.meshes[0].primitives.reduce(
        (sum: number, part: { indices: number }) => sum + gltf.accessors[part.indices].count / 3, 0);
      expect(triangles).toBe(manifest.triangles[level]);
      return gltf.materials.map((material: { name: string }) => material.name);
    });
    expect(levels[1]).toEqual(levels[0]);
    expect(manifest.triangles.lod1).toBeLessThan(manifest.triangles.lod0);
  });
  it('fades the moving ship’s wake as it berths and builds it again on departure', () => {
    const wake = createPassengerWake();
    const traffic = passengerTraffic(wake);
    try {
      for (const [i, offset] of [200, 740].entries()) {
        const sample = (phase: number) => {
          traffic.update(1080 * (1 + phase) - offset, 0);
          return wake.hull.z;
        };
        expect(sample(.12)).toBeGreaterThan(.5);
        expect(wake.pose.x).toBe(traffic.ships[i].position.x);
        expect(wake.pose.z).toBeCloseTo(Math.sin(traffic.ships[i].rotation.y));
        expect(sample(.179)).toBeLessThan(.1);
        expect(sample(.19)).toBe(0);
        expect(sample(.701)).toBeLessThan(.1);
        expect(sample(.77)).toBeGreaterThan(.5);
      }
    } finally { traffic.dispose(); }
    expect(wake.hull.z).toBe(0);
  });
  it('leaves the propeller wash where the stern passed on the turn into the berth', () => {
    const wake = createPassengerWake();
    const traffic = passengerTraffic(wake);
    try {
      const time = 880 + 177;
      traffic.update(time, 0);
      const trail = wake.sternTrail.clone();
      const halfHull = wake.hull.x / 2;
      let x = wake.pose.x, z = wake.pose.y, distance = 0, samples = 0;
      for (let i = 1; i <= 2000 && samples < 2; i++) {
        traffic.update(time - 0.02 * i, 0);
        distance += Math.hypot(wake.pose.x - x, wake.pose.y - z);
        x = wake.pose.x; z = wake.pose.y;
        if (distance < halfHull * (samples + 1)) continue;
        const dx = trail.getComponent(2 * samples) - (x - halfHull * wake.pose.z);
        const dz = trail.getComponent(2 * samples + 1) - (z - halfHull * wake.pose.w);
        expect(Math.hypot(dx, dz)).toBeLessThan(1);
        samples++;
      }
      expect(samples).toBe(2);
    } finally { traffic.dispose(); }
  });
  it('brings both hulls to a stationary berth, then takes them back out of view', () => {
    const traffic = passengerTraffic();
    try {
      for (const [index, period, offset] of [[0,1080,200],[1,1080,740]]) {
        const ship = traffic.ships[index];
        const time = (phase: number) => period * (1 + phase) - offset;
        traffic.update(time(.02), 0);
        const entrance = ship.position.clone();
        traffic.update(time(.4), 0);
        const berth = ship.position.clone();
        expect(berth.distanceTo(entrance)).toBeGreaterThan(500);
        traffic.update(time(.54), 0);
        expect(ship.position.distanceTo(berth)).toBeLessThan(.01);
        traffic.update(time(.8), 0);
        expect(ship.position.x).toBeGreaterThan(berth.x + 500);
        traffic.update(time(.96), 0);
        expect(ship.visible).toBe(false);
      }
    } finally { traffic.dispose(); }
  });
});

it.skipIf(!existsSync(join(REAL_WORLD_DIR, 'meta.json')))('keeps both approaches in open water', async () => {
  const data = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
  const grid = gridFromWorld(data);
  const piers = createPierIndex(planWorldPiers(data, grid), (x,z) => heightAt(grid,x,z));
  const traffic = passengerTraffic();
  try {
    for (let t = 0; t < 1080; t += 3) {
      traffic.update(t,0);
      const [ferry, cruise] = traffic.ships;
      if (ferry.visible && cruise.visible) {
        const boxes = [ferry, cruise].map((ship, i) => {
          const yaw = ship.rotation.y;
          return { x: ship.position.x, z: ship.position.z, halfLength: i ? 65 : 37,
            halfBeam: i ? 11 : 8, forward: [Math.sin(yaw), Math.cos(yaw)],
            right: [Math.cos(yaw), -Math.sin(yaw)] };
        });
        const [a, b] = boxes;
        const separate = [a.forward, a.right, b.forward, b.right].some(([x,z]) => {
          const radii = boxes.reduce((sum, box) => sum +
            box.halfLength * Math.abs(x*box.forward[0]+z*box.forward[1]) +
            box.halfBeam * Math.abs(x*box.right[0]+z*box.right[1]), 0);
          return Math.abs(x*(a.x-b.x)+z*(a.z-b.z)) > radii;
        });
        expect(separate, 'clear hulls at '+t+' seconds').toBe(true);
      }
      for (const [i, ship] of traffic.ships.entries()) {
        if (!ship.visible || ship.position.x > grid.sizeX / 2 - 75) continue;
        const c = Math.cos(ship.rotation.y), s = Math.sin(ship.rotation.y);
        const half = i === 0 ? 34 : 62, beam = i === 0 ? 6 : 9;
        for (const along of [-half, 0, half]) for (const across of [-beam,beam]) {
          const x=ship.position.x+along*s+across*c, z=ship.position.z+along*c-across*s;
          expect(!piers.contains(x,z) && heightAt(grid,x,z)<-2,
            ship.name+' at '+t+' seconds ('+x.toFixed(1)+', '+z.toFixed(1)+')').toBe(true);
        }
      }
    }
  } finally { traffic.dispose(); }
});
