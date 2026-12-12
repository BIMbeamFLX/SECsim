import { describe, expect, it } from 'vitest';
import { Box3, Mesh } from 'three';
import { buildCoffeeStall } from '../src/week1/heist/props';
import { boloBox, sardineRelay } from '../src/week1/story-props';

describe('the market and barbecue tabletop props', () => {
  it.each([sardineRelay, boloBox])('keeps %s in one small vertex-coloured mesh', (build) => {
    const mesh = build();
    const g = mesh.geometry;
    const bounds = new Box3().setFromObject(mesh);
    expect(bounds.min.y).toBeCloseTo(0);
    expect(mesh.material.vertexColors).toBe(true);
    expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count);
    expect(g.index!.count / 3).toBeLessThan(600);
    expect(g.groups).toHaveLength(0);
    expect(bounds.min.z).toBeGreaterThan(-0.17);
    expect(bounds.max.z).toBeLessThan(0.17);
    expect(bounds.max.x).toBeLessThan(0.3);
    g.dispose();
    mesh.material.dispose();
  });

  it('sits between the coffee sacks and leaves with the stall', () => {
    const stall = buildCoffeeStall();
    const relay = stall.object.getObjectByName('sardine-relay') as Mesh;
    const bounds = new Box3().setFromObject(relay);
    expect(bounds.min.y).toBeCloseTo(0.92);
    expect(bounds.max.z).toBeLessThan(0.33);
    expect(Math.max(-bounds.min.x, bounds.max.x)).toBeLessThan(0.38 - 0.17);
    let freed = 0;
    relay.geometry.addEventListener('dispose', () => freed++);
    stall.dispose();
    expect(freed).toBe(1);
  });
});
