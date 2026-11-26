/**
 * Street-level realism rules of round 9: stations are not blank boxes, lanes are grey basalt,
 * nothing grows out of paving and the pavement ends at an edge.
 */
import { describe, expect, it } from 'vitest';
import type { Building, Vec2 } from '../src/world/format';
import { Landcover } from '../src/world/format';
import { planBuilding } from '../src/world/layers/buildings/mesher';
import { Facade, isStation, type Zoning } from '../src/world/layers/buildings/style';
import { greyed } from '../src/world/layers/roads/materials';
import { FRAGMENT_SPLAT } from '../src/world/layers/terrain/shader.glsl';
import {
  QUAY_TUFT_MAX_M,
  URBAN_TUFT_BUILT_UP_MAX,
  VERGE_TUFT_BUILT_UP_MAX,
  isPavedGround,
  tuftsAround,
} from '../src/world/layers/vegetation/grass';
import { buildOccupancy } from '../src/world/layers/vegetation/occupancy';
import { makeGrid } from './helpers';

const zoning: Zoning = {
  zones: {
    oldTown: [{ x: 4000, z: 0, radius: 380 }],
    centre: { x: 2000, z: 0, radius: 700 },
    harbour: { x: 0, z: 0, radius: 350 },
  },
  places: [],
  groundAt: () => 20,
  seaLevel: 0,
};

function box(extra: Partial<Building>): Building {
  const ring: Vec2[] = [[500, 0], [530, 0], [530, -22], [500, -22]];
  return { id: 'b1', ring, height_m: 7, kind: 'yes', ...extra };
}

describe('station and car park facades', () => {
  it('counts only named service buildings as stations', () => {
    expect(isStation(box({ kind: 'service', name: 'Funchal' }))).toBe(true);
    expect(isStation(box({ kind: 'service' }))).toBe(false);
    expect(isStation(box({ kind: 'service', name: '  ' }))).toBe(false);
    expect(isStation(box({ kind: 'shed', name: 'Funchal' }))).toBe(false);
    expect(isStation(box({ kind: 'service', name: 'Subestação Virtudes' }))).toBe(false);
  });

  it('glazes a station and leaves an unnamed service block blank', () => {
    const station = planBuilding(box({ kind: 'service', name: 'Funchal', levels: 2 }),
      () => 20, 1.5, zoning, 7);
    expect(station?.style.facade).toBe(Facade.Modern);
    expect(station?.layouts.some((layout) => layout.bays > 0)).toBe(true);
    const shed = planBuilding(box({ kind: 'service', levels: 2 }), () => 20, 1.5, zoning, 7);
    expect(shed?.style.facade).toBe(Facade.Blank);
  });

  it('shows the decks of a multi-storey car park, not of a one-level shelter', () => {
    const decks = planBuilding(box({ kind: 'parking', height_m: 13, levels: 5 }),
      () => 20, 1.5, zoning, 7);
    expect(decks?.style.facade).toBe(Facade.Modern);
    expect(decks?.style.bands).toBe(true);
    const shelter = planBuilding(box({ kind: 'parking', height_m: 3, levels: 1 }),
      () => 20, 1.5, zoning, 7);
    expect(shelter?.style.facade).toBe(Facade.Blank);
  });
});

describe('ground cover keeps off paving', () => {
  it('knows what the terrain shader paves', () => {
    const { Urban, Scrub, Unknown, Grass, Farmland, Forest } = Landcover;
    expect(isPavedGround(Urban, 40, URBAN_TUFT_BUILT_UP_MAX, 0)).toBe(true);
    expect(isPavedGround(Urban, 40, 0.05, 0)).toBe(false);
    expect(isPavedGround(Urban, QUAY_TUFT_MAX_M.urban - 1, 0, 0)).toBe(true);
    expect(isPavedGround(Scrub, QUAY_TUFT_MAX_M.scrub - 1, 0, 0)).toBe(true);
    expect(isPavedGround(Unknown, 5, 0, 0)).toBe(true);
    expect(isPavedGround(Scrub, 300, 0, 0)).toBe(false);
    expect(isPavedGround(Scrub, 300, 0, VERGE_TUFT_BUILT_UP_MAX)).toBe(true);
    expect(isPavedGround(Grass, 3, 0, 0)).toBe(false);
    expect(isPavedGround(Grass, 30, 0, VERGE_TUFT_BUILT_UP_MAX)).toBe(true);
    expect(isPavedGround(Farmland, 30, 0.2, 0.2)).toBe(false);
    expect(isPavedGround(Forest, 30, 1, 1)).toBe(false);
    // A lawn between large buildings is built up but not paved: only its verge paves it.
    expect(isPavedGround(Grass, 30, 0.7, 0)).toBe(false);
    expect(isPavedGround(Scrub, 300, 0.7, 0)).toBe(false);
  });

  it('grows tufts on open grass and none on a road verge', () => {
    const grid = makeGrid(64, 64, 8, 8, () => 30);
    const occupancy = buildOccupancy({
      sizeX: grid.sizeX,
      sizeZ: grid.sizeZ,
      roads: [],
      buildings: [],
      areas: [],
    });
    const open = tuftsAround(grid, occupancy, 0, 0, 30, 1.2, 3, 5000, true, () => 0);
    expect(open.length).toBeGreaterThan(100);
    const verge = tuftsAround(grid, occupancy, 0, 0, 30, 1.2, 3, 5000, true, () => 0.9,
      () => 0.9);
    expect(verge).toHaveLength(0);
  });
});

describe('street surfaces', () => {
  it('pulls a brown scan to grey without changing its brightness', () => {
    const brown: [number, number, number] = [0.16, 0.12, 0.07];
    const luma = (c: readonly number[]): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const grey = greyed(brown, 0.82);
    expect(luma(grey)).toBeCloseTo(luma(brown), 6);
    expect(grey[0] - grey[2]).toBeLessThan((brown[0] - brown[2]) * 0.2);
    expect(greyed(brown, 0)).toEqual(brown);
  });

  it('snaps the paved share of the terrain to an edge', () => {
    expect(FRAGMENT_SPLAT).toContain('secPavedSnap');
    const snap = FRAGMENT_SPLAT.indexOf('secPavedSnap');
    expect(snap).toBeGreaterThan(FRAGMENT_SPLAT.indexOf('secM[SEC_L_CALCADA] ='));
    expect(snap).toBeLessThan(FRAGMENT_SPLAT.indexOf('float secSteepAt'));
  });
});
