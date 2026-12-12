import { Box3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCrate, type CrateProp } from '../src/week1/heist/props';

describe('the harbour crate', () => {
  let crate: CrateProp;
  function parts() {
    crate = buildCrate();
    const find = (name: string) => crate.object.getObjectByName('crate-' + name)!;
    return {
      lid: find('lid'), bolt: find('bolt'), tray: find('tray'), adapters: find('adapters'),
      tens: find('wheel-0'), units: find('wheel-1'),
    };
  }
  afterEach(() => {
    crate.dispose();
    vi.unstubAllGlobals();
  });

  it('clears the catch before lifting the lid and keeps the contents inside the rim', () => {
    const { lid, bolt, tray, adapters, units } = parts();
    const hinge = lid.position.clone();
    const locked = bolt.position.x;
    expect(tray.visible).toBe(false);
    expect(new Box3().setFromObject(adapters).max.y).toBeLessThan(hinge.y);
    crate.setOpen(true);
    crate.tick(0.14);
    expect(units.rotation.x).toBeGreaterThan(0);
    expect(lid.rotation.x).toBe(0);
    // The step supplies the flag on every frame. It must not restart the release.
    crate.setOpen(true);
    crate.tick(0.24);
    expect(bolt.position.x).toBeGreaterThan(locked);
    expect(lid.rotation.x).toBe(0);
    crate.tick(0.3);
    expect(lid.position.equals(hinge)).toBe(true);
    expect(lid.rotation.x).toBeLessThan(0);
    expect(lid.rotation.x).toBeGreaterThan(-1.9);
    expect(tray.visible).toBe(true);
    crate.tick(0.27);
    const stop = lid.rotation.x;
    crate.tick(0.2);
    expect(lid.rotation.x).toBeGreaterThan(stop);
    expect(lid.rotation.x).toBeCloseTo(-1.9);
    crate.setOpen(false);
    expect(lid.rotation.x).toBe(0);
    expect(tray.visible).toBe(false);
  });

  it('rattles on rejection and scans without opening until the story awards the adapters', () => {
    const { lid, bolt, tens, units } = parts();
    const locked = bolt.position.x;
    crate.reject();
    crate.tick(0.05);
    expect(bolt.position.x).not.toBe(locked);
    crate.tick(0.45);
    expect(bolt.position.x).toBe(locked);
    crate.scan();
    crate.tick(0.4);
    expect(units.rotation.x).toBeGreaterThan(tens.rotation.x);
    expect(lid.rotation.x).toBe(0);
    crate.setOpen(true);
    crate.tick(2);
    expect(lid.rotation.x).toBeCloseTo(-1.9);
  });

  it('restores an open save instantly and skips travel with reduced motion', () => {
    const { lid } = parts();
    crate.setOpen(true, true);
    expect(lid.rotation.x).toBeCloseTo(-1.9);
    crate.dispose();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const still = parts();
    crate.scan();
    crate.tick(1);
    expect(still.units.rotation.x).toBe(0);
    crate.setOpen(true);
    expect(still.lid.rotation.x).toBeCloseTo(-1.9);
    expect(still.tray.visible).toBe(true);
  });
});
