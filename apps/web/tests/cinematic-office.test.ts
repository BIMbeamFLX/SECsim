import { describe, expect, it } from 'vitest';
import { createOfficeSet } from '../src/cinematic/scenes/office';
import {
  cameraAt,
  chairSpin,
  CLOCK_JUMP_S,
  clockHands,
  clockMinutes,
  colleagues,
  COLLEAGUE_COUNT,
  deskPlaces,
  headLift,
  liftOpen,
  lightLevel,
  MEETING,
  OFFICE_CAMERA,
  OFFICE_SHOT_SECONDS,
  OFFICE_SHOTS,
  plantWilt,
  PLAYER_DESK,
  ROOM,
  WHIP_S,
} from '../src/cinematic/scenes/office/layout';

describe('office floor plan', () => {
  it('has 42 desks and the player sits next to the aisle facing the lift wall', () => {
    const desks = deskPlaces();
    expect(desks).toHaveLength(42);
    expect(desks[PLAYER_DESK]).toMatchObject({ x: -2.6, rowZ: 3.4, side: -1 });
  });

  it('seats colleagues deterministically, never on the player desk, one per desk', () => {
    const a = colleagues();
    const b = colleagues();
    expect(a).toEqual(b);
    expect(a).toHaveLength(COLLEAGUE_COUNT);
    expect(a.some((c) => c.desk === PLAYER_DESK)).toBe(false);
    expect(new Set(a.map((c) => c.desk)).size).toBe(a.length);
  });
});

describe('office timeline', () => {
  it('sticks at 08:59 and jumps to 09:00 in shot 3, ends at 17:00', () => {
    expect(clockMinutes(3, CLOCK_JUMP_S - 0.01)).toBe(8 * 60 + 59);
    expect(clockMinutes(3, CLOCK_JUMP_S + 0.01)).toBe(9 * 60);
    expect(clockMinutes(9, 0)).toBe(17 * 60);
    expect(clockMinutes(6, 0)).toBeLessThan(clockMinutes(6, 5));
  });

  it('turns clock hands clockwise from twelve', () => {
    const nine = clockHands(9 * 60);
    expect(nine.hour).toBeCloseTo(1.5 * Math.PI);
    expect(nine.minute).toBeCloseTo(0);
    expect(clockHands(17 * 60).hour).toBeCloseTo((5 / 12) * 2 * Math.PI);
  });

  it('starts shot 1 in the dark and ends it lit, with or without reduced motion', () => {
    expect(lightLevel(1, 0)).toBe(0);
    expect(lightLevel(1, 2.9)).toBe(1);
    expect(lightLevel(1, 0, true)).toBe(0);
    expect(lightLevel(1, 2.9, true)).toBe(1);
    expect(lightLevel(4, 0)).toBe(1);
  });

  it('pops heads only in shot 3 after the whip pan', () => {
    expect(headLift(2, 3)).toBe(0);
    expect(headLift(3, WHIP_S.end)).toBe(0);
    expect(headLift(3, 3.9)).toBeGreaterThan(0.3);
    expect(headLift(4, 0)).toBe(0);
  });

  it('lets the plant give up for good and closes the lift in shot 9', () => {
    let last = -1;
    for (const shot of OFFICE_SHOTS) {
      for (const t of [0, 1, 2.5, 4.9]) {
        const wilt = plantWilt(shot, t);
        expect(wilt).toBeGreaterThanOrEqual(last);
        last = wilt;
      }
    }
    expect(last).toBe(1);
    expect(liftOpen(9, 0)).toBe(1);
    expect(liftOpen(9, OFFICE_SHOT_SECONDS[9])).toBe(0);
    expect(chairSpin(9, 7)).toBeGreaterThan(chairSpin(9, 1));
  });
});

describe('office cameras', () => {
  it('stay inside the room for every shot and sample', () => {
    for (const shot of OFFICE_SHOTS) {
      const length = OFFICE_SHOT_SECONDS[shot];
      for (let t = 0; t <= length; t += 0.25) {
        const { pos } = cameraAt(shot, t);
        expect(pos[0]).toBeGreaterThan(ROOM.minX);
        expect(pos[0]).toBeLessThan(ROOM.maxX);
        expect(pos[2]).toBeGreaterThan(ROOM.minZ);
        expect(pos[2]).toBeLessThan(ROOM.maxZ);
        expect(pos[1]).toBeGreaterThan(0.5);
        expect(pos[1]).toBeLessThan(ROOM.heightM);
      }
    }
  });

  it('films the meeting room from outside its glass', () => {
    const { pos } = cameraAt(5, 4);
    const inside = pos[0] > MEETING.minX && pos[2] < MEETING.maxZ;
    expect(inside).toBe(false);
  });

  it('cuts the whip pan instead of panning with reduced motion', () => {
    const move = OFFICE_CAMERA[3];
    const mid = (WHIP_S.start + WHIP_S.end) / 2 - 0.01;
    expect(cameraAt(3, mid, true).target).toEqual(move.from.target);
    expect(cameraAt(3, mid, false).target).not.toEqual(move.from.target);
  });
});

describe('office set', () => {
  it('can be seeked before loading and keeps the cursor', () => {
    const set = createOfficeSet();
    set.seek(4, 2);
    expect(set.cursor).toEqual({ shot: 4, t: 2 });
    const key = cameraAt(4, 2);
    expect(set.camera.position.toArray()).toEqual(key.pos.map((v) => expect.closeTo(v, 6)));
    expect(set.shots).toEqual(OFFICE_SHOTS);
    set.dispose();
  });
});
