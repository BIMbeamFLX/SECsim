import { describe, expect, it, vi } from 'vitest';
import { NPCS } from '../src/npc/data';
import { KICKOFF_SEATS, LONG_TABLE_BENCH } from '../src/npc/seats.data';
import { createSeatsDebug } from '../src/npc/seatsDebug';
import { type Seat, SIT, seatSurfaceY, splitLook, yawTo } from '../src/npc/sit';
import type { NpcSystem } from '../src/npc/system';
import { wrapAngle } from '../src/player/avatar/locomotion';
import { KICKOFF_STAGE } from '../src/talks/gigi.data';
import { MAPSKY_NPC } from '../src/talks/mapsky.data';
import { LONG_TABLES } from '../src/world/layers/landmarks/coworkTech';
import { longTable } from '../src/world/layers/landmarks/furniture';
import type { MeshBuilder } from '../src/world/layers/landmarks/geometry';

/** A box of the long tables as furniture.ts builds it: lowest corner and size, metres. */
interface Box {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

/** Ground like the courtyard's: down about 15 % to the south and 7 % to the west. */
const ground = (x: number, z: number): number => 58 + 0.07 * (x - 152) - 0.15 * (z - 734);

/** The boxes of both long tables over that ground. */
function tableBoxes(): Box[] {
  const boxes: Box[] = [];
  const builder = {
    aabox(_part: unknown, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
      boxes.push({ x, y, z, sx, sy, sz });
    },
  } as unknown as MeshBuilder;
  for (const table of Object.values(LONG_TABLES)) {
    longTable(builder, table.x0, table.x1, table.z, ground, 'full');
  }
  return boxes;
}

const BOXES = tableBoxes();
const BENCHES = BOXES.filter((box) => Math.abs(box.sy - 0.05) < 1e-9);
const BOARDS = BOXES.filter((box) => Math.abs(box.sy - 0.06) < 1e-9);
const SEATS: [string, Seat][] = Object.entries(KICKOFF_SEATS);
const STAGE = { x: KICKOFF_STAGE.x, z: KICKOFF_STAGE.z };

/** The aisle between the long tables: from table A's south bench to table B's north bench. */
const AISLE = {
  north: LONG_TABLES.longTableA.z + LONG_TABLE_BENCH.offsetM + LONG_TABLE_BENCH.halfDepthM,
  south: LONG_TABLES.longTableB.z - LONG_TABLE_BENCH.offsetM - LONG_TABLE_BENCH.halfDepthM,
};

const inside = (box: Box, x: number, z: number, margin = 0): boolean =>
  x > box.x - margin &&
  x < box.x + box.sx + margin &&
  z > box.z - margin &&
  z < box.z + box.sz + margin;

const benchUnder = (seat: Seat): Box | undefined =>
  BENCHES.find((box) => inside(box, seat.x, seat.z));

describe('kick-off seats', () => {
  it('seat the seven of the cohort who sit; Gigi, Jin and Pablo stand', () => {
    const ids = new Set([...NPCS, MAPSKY_NPC].map((def) => def.id));
    expect(SEATS.map(([id]) => id).sort()).toEqual([
      'bitblitboi',
      'brainorb',
      'flx600',
      'franchovy',
      'mapsky',
      'secrab',
      'shadrach',
    ]);
    for (const [id] of SEATS) expect(ids.has(id)).toBe(true);
    expect(new Set(SEATS.map(([, seat]) => seat.id)).size).toBe(SEATS.length);
  });

  it('match the long tables furniture.ts builds', () => {
    const { z } = LONG_TABLES.longTableA;
    const table = BOXES.filter((box) => box.z < z + 2 && box.z > z - 2);
    const board = BOARDS.find((box) => box.z < z && box.z + box.sz > z);
    const north = BENCHES.find((box) => box.z + box.sz < z);
    const y = Math.max(ground(LONG_TABLES.longTableA.x0, z), ground(LONG_TABLES.longTableA.x1, z));
    expect(table.length).toBeGreaterThan(4);
    expect(board && board.y + board.sy - y).toBeCloseTo(LONG_TABLE_BENCH.boardTopM, 9);
    expect(board && board.sz / 2).toBeCloseTo(LONG_TABLE_BENCH.boardHalfDepthM, 9);
    expect(north && north.y + north.sy - y).toBeCloseTo(LONG_TABLE_BENCH.topM, 9);
    expect(north && north.sz / 2).toBeCloseTo(LONG_TABLE_BENCH.halfDepthM, 9);
    expect(north && z - (north.z + north.sz / 2)).toBeCloseTo(LONG_TABLE_BENCH.offsetM, 9);
  });

  it('sit on the middle of a bench, its surface where the bench top is', () => {
    for (const [, seat] of SEATS) {
      const bench = benchUnder(seat);
      expect(bench, seat.id).toBeDefined();
      if (!bench) continue;
      expect(seat.x - bench.x).toBeGreaterThan(0.3);
      expect(bench.x + bench.sx - seat.x).toBeGreaterThan(0.3);
      expect(seat.z).toBeCloseTo(bench.z + bench.sz / 2, 9);
      expect(seat.edgeM).toBeCloseTo(bench.sz / 2, 9);
      expect(seatSurfaceY(seat, ground)).toBeCloseTo(bench.y + bench.sy, 9);
    }
  });

  it('keep the sitters a body apart', () => {
    for (const [a, one] of SEATS) {
      for (const [b, other] of SEATS) {
        if (a >= b || benchUnder(one) !== benchUnder(other)) continue;
        expect(Math.abs(one.x - other.x), `${a} ${b}`).toBeGreaterThanOrEqual(0.7);
      }
    }
  });

  it('keep the aisle free: seats beside it, stand spots off the furniture at its edge', () => {
    for (const [, seat] of SEATS) {
      expect(seat.z < AISLE.north || seat.z > AISLE.south).toBe(true);
      for (const box of BOXES) {
        expect(inside(box, seat.stand.x, seat.stand.z, 0.3), seat.id).toBe(false);
      }
      // A figure standing up (collider radius 0.3 m) leaves most of the aisle free.
      if (seat.stand.z > AISLE.north) {
        expect(seat.stand.z - 0.3 - AISLE.north).toBeGreaterThanOrEqual(1.2);
      }
    }
  });

  it('face the aisle: at the table, or turned round towards Gigi', () => {
    const aisle = (AISLE.north + AISLE.south) / 2;
    for (const [, seat] of SEATS) {
      expect(Math.sign(Math.cos(seat.yaw))).toBe(Math.sign(aisle - seat.z));
      if (seat.table) {
        // Across the board from the aisle: hands on it, face over it.
        const board = BOARDS.find((box) => box.z > seat.z && box.z - seat.z < 1);
        expect(board).toBeDefined();
        expect(seat.yaw).toBe(0);
        expect(seat.table.edgeM).toBeCloseTo((board?.z ?? 0) - seat.z, 9);
        const top = (board?.y ?? 0) + (board?.sy ?? 0);
        expect(seat.table.aboveM).toBeCloseTo(top - seatSurfaceY(seat, ground), 9);
      } else {
        const turn = wrapAngle(seat.yaw - Math.PI);
        expect(Math.abs(turn)).toBeGreaterThan(0);
        expect(Math.abs(turn)).toBeLessThanOrEqual(0.3 + 1e-9);
        expect(Math.sign(turn)).toBe(Math.sign(wrapAngle(yawTo(seat, STAGE) - Math.PI)));
      }
    }
  });

  it('let every head find Gigi within the turn limits', () => {
    for (const [, seat] of SEATS) {
      expect(seat.look).toEqual(STAGE);
      const wanted = wrapAngle(yawTo(seat, STAGE) - seat.yaw);
      const { trunkRad, headRad } = splitLook(seat.yaw, yawTo(seat, STAGE));
      expect(trunkRad + headRad, seat.id).toBeCloseTo(wanted, 9);
      expect(Math.abs(headRad)).toBeLessThanOrEqual(SIT.look.headMaxRad);
    }
  });
});

describe('seats debug entry', () => {
  /** A stand-in NPC system that records calls; SECrab is the one who cannot stand up. */
  function fake(): Pick<NpcSystem, 'sit' | 'stand' | 'seated' | 'moveTo'> {
    return {
      sit: vi.fn(() => true),
      stand: vi.fn((id: string) => id !== 'secrab'),
      seated: vi.fn(() => null),
      moveTo: vi.fn(() => true),
    };
  }

  it('sits an NPC on its own seat or one by id', () => {
    const npcs = fake();
    const seats = createSeatsDebug(npcs);
    expect(seats.sit('franchovy')).toBe(true);
    expect(npcs.sit).toHaveBeenLastCalledWith('franchovy', KICKOFF_SEATS.franchovy);
    expect(seats.sit('franchovy', 'kickoff-b1')).toBe(true);
    expect(npcs.sit).toHaveBeenLastCalledWith('franchovy', KICKOFF_SEATS.secrab);
    expect(seats.sit('franchovy', 'nowhere')).toBe(false);
    expect(seats.sit('jin')).toBe(false);
    expect(npcs.sit).toHaveBeenCalledTimes(2);
  });

  it('seats and stands the whole audience and moves one away', () => {
    const npcs = fake();
    const seats = createSeatsDebug(npcs);
    expect(seats.kickoff()).toHaveLength(SEATS.length);
    expect(seats.kickoff(false)).not.toContain('secrab');
    expect(npcs.stand).toHaveBeenCalledTimes(SEATS.length);
    expect(seats.move('mapsky', 160, 736.6)).toBe(true);
    expect(npcs.moveTo).toHaveBeenLastCalledWith('mapsky', 160, 736.6, undefined);
    const copy = seats.seats();
    delete copy.mapsky;
    expect(seats.seats().mapsky).toBe(KICKOFF_SEATS.mapsky);
  });
});
