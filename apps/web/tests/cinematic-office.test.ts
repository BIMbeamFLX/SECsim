import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { layoutPanels } from '../src/cinematic/engine/page';
import { buildTimeline } from '../src/cinematic/engine/timeline';
import { createOfficeSet } from '../src/cinematic/scenes/office';
import { taskChairGeometry } from '../src/cinematic/scenes/office/dressing';
import { seatedGeometry, standingGeometry } from '../src/cinematic/scenes/office/grey';
import {
  CLOCK_JUMP_S,
  cameraAt,
  cameraKey,
  chairSpin,
  clockHands,
  clockMinutes,
  clockSeconds,
  COLLEAGUE_COUNT,
  colleagues,
  COOLER,
  COUNTER_Y,
  DESK,
  deskPlaces,
  DRESSING,
  greyFade,
  greyGentlemen,
  hazeDensity,
  headLift,
  LIFT_CLOSE,
  liftOpen,
  lightLevel,
  MEETING,
  maxFlashesPerSecond,
  monitorPage,
  OFFICE_CAMERA,
  OFFICE_SHOT_SECONDS,
  OFFICE_SHOTS,
  PIZZA,
  PLAYER_DESK,
  PRINTER,
  phoneGlow,
  ROOM,
  SCARF_DESK,
  scarfHand,
  SWITCH_CLICK_S,
  switchOff,
  TUBE_BLINKS,
} from '../src/cinematic/scenes/office/layout';
import { INTRO_SHOTS } from '../src/cinematic/shots';

describe('office floor plan', () => {
  it('has 42 desks; the player sits next to the aisle facing the lift wall', () => {
    const desks = deskPlaces();
    expect(desks).toHaveLength(42);
    expect(desks[PLAYER_DESK]).toMatchObject({ x: -2.6, rowZ: 3.4, side: -1 });
    expect(desks[SCARF_DESK]).toMatchObject({ x: 1.6, rowZ: 0, side: 1 });
  });

  it('seats colleagues deterministically, never on the player or the scarf desk', () => {
    const a = colleagues();
    expect(a).toEqual(colleagues());
    expect(a).toHaveLength(COLLEAGUE_COUNT);
    expect(a.some((c) => c.desk === PLAYER_DESK || c.desk === SCARF_DESK)).toBe(false);
    expect(new Set(a.map((c) => c.desk)).size).toBe(a.length);
  });

  it('films exactly the office shots of chapter 1 at their planned lengths', () => {
    const office = INTRO_SHOTS.filter((shot) => shot.scene === 'office');
    expect(office.map((shot) => shot.id)).toEqual([...OFFICE_SHOTS]);
    for (const shot of office) {
      expect(shot.durationS, shot.id).toBe(OFFICE_SHOT_SECONDS[shot.id as never]);
    }
  });
});

describe('office timeline', () => {
  it('ticks from 08:59 to 09:00 in s03, eats the afternoon in mg1, ends at 17:00', () => {
    expect(clockMinutes('s03', CLOCK_JUMP_S - 0.01)).toBe(8 * 60 + 59);
    expect(clockMinutes('s03', CLOCK_JUMP_S + 0.01)).toBe(9 * 60);
    expect(clockMinutes('mg1', 0)).toBe(12 * 60 + 30);
    expect(clockMinutes('mg1', 11.9)).toBeGreaterThanOrEqual(16 * 60 + 40);
    expect(clockMinutes('s09', 0)).toBe(17 * 60);
  });

  it('turns clock hands clockwise from twelve', () => {
    const nine = clockHands(9 * 60);
    expect(nine.hour).toBeCloseTo(1.5 * Math.PI);
    expect(nine.minute).toBeCloseTo(0);
  });

  it('switches the tubes on in s01 with at most two flashes in any second (WCAG 2.3.1)', () => {
    expect(lightLevel('s01', 0)).toBe(0);
    expect(lightLevel('s01', 2.9)).toBe(1);
    expect(lightLevel('s01', 0, true)).toBe(0);
    expect(lightLevel('s01', 2.9, true)).toBe(1);
    expect(lightLevel('s02', 0)).toBe(1);
    expect(maxFlashesPerSecond((t) => lightLevel('s01', t), 3)).toBeLessThanOrEqual(2);
    expect(maxFlashesPerSecond((t) => lightLevel('s01', t, true), 3)).toBeLessThanOrEqual(1);
    expect(TUBE_BLINKS.length + 1).toBe(3);
    // The v1 stutter had four flashes in 0.9 s: the counter must catch that.
    const v1 = (t: number): number =>
      [0.55, 0.8, 1.1, 1.42].some((at) => t >= at && t < at + 0.06) || t >= 1.6 ? 1 : 0;
    expect(maxFlashesPerSecond(v1, 3)).toBeGreaterThan(2);
  });

  it('pops heads only in s03 and thickens the haze shot by shot', () => {
    expect(headLift('s02', 3)).toBe(0);
    expect(headLift('s03', 4.5)).toBeGreaterThan(0.3);
    let last = 0;
    for (const shot of OFFICE_SHOTS) {
      expect(hazeDensity(shot)).toBeGreaterThanOrEqual(last);
      last = hazeDensity(shot);
    }
  });

  it('opens the lift for the Grey Gentlemen in s03 and closes it before the end of s09', () => {
    expect(liftOpen('s03', 0)).toBe(0);
    expect(liftOpen('s03', 1.6)).toBe(1);
    const length = OFFICE_SHOT_SECONDS.s09;
    expect(liftOpen('s09', 0, length)).toBe(1);
    expect(liftOpen('s09', length - LIFT_CLOSE.beforeEndS, length)).toBe(0);
    expect(liftOpen('s09', length - LIFT_CLOSE.beforeEndS - LIFT_CLOSE.seconds, length)).toBe(1);
    // A longer s09 (a longer text) moves the close with the end.
    expect(liftOpen('s09', 4, 8)).toBe(1);
    expect(chairSpin('s09', 5)).toBeGreaterThan(chairSpin('s09', 1));
  });

  it('switches the colleague off with the click, his hand still up', () => {
    expect(switchOff('s05b', SWITCH_CLICK_S - 0.01)).toBe(false);
    expect(switchOff('s05b', SWITCH_CLICK_S)).toBe(true);
    expect(scarfHand('s05b', 1)).toBeGreaterThan(0.9);
    expect(scarfHand('s05', 1)).toBe(0);
  });

  it('shows the calendar, the IT banner and the auto reply on the monitor in turn', () => {
    expect(monitorPage('s02')).toBe('calendar');
    expect(monitorPage('s07')).toBe('itnotice');
    expect(monitorPage('s09')).toBe('autoreply');
    expect(phoneGlow('s07', 0)).toBe(0);
    expect(phoneGlow('s07', 2)).toBeGreaterThan(0.8);
  });

  it('puts three Grey Gentlemen in the lift and three among the desks, paler later', () => {
    expect(greyGentlemen('s03', 'lift')).toHaveLength(3);
    expect(greyGentlemen('s03', 'floor')).toHaveLength(3);
    expect(greyGentlemen('s02', 'main')).toHaveLength(0);
    expect(greyGentlemen('s05c', 'main')).toHaveLength(0);
    for (const [x, z] of greyGentlemen('s03', 'lift')) {
      expect(z).toBeGreaterThan(ROOM.maxZ);
      expect(Math.abs(x + 4.5)).toBeLessThan(0.6);
    }
    expect(greyFade('s09', 4)).toBeGreaterThan(greyFade('s09', 0));
    expect(greyFade('s09', 99)).toBeLessThanOrEqual(0.8);
  });

  it('builds a Grey Gentleman as one merged, coloured geometry per pose', () => {
    for (const geometry of [standingGeometry(), seatedGeometry()]) {
      expect(geometry.attributes.color).toBeDefined();
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      expect(box?.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(box?.max.y).toBeLessThan(1.9);
      geometry.dispose();
    }
  });
});

describe('office set dressing', () => {
  it('ticks the second hand to twelve exactly when the minute hand jumps to 09:00', () => {
    expect(clockSeconds('s03', CLOCK_JUMP_S - 0.01)).toBe(59);
    expect(clockSeconds('s03', CLOCK_JUMP_S)).toBe(0);
    expect(clockSeconds('s01', 0)).toBeLessThan(clockSeconds('s02', 0));
    expect(clockSeconds('s02', 4.9)).toBeLessThan(60);
    expect(clockSeconds('s09', 61)).toBe(1);
  });

  it('keeps the dressing clear of the phone, the flowers and the zine path', () => {
    const d = deskPlaces()[PLAYER_DESK];
    const near = (x: number, z: number, cx: number, cz: number, r: number): boolean =>
      Math.hypot(x - cx, z - cz) < r;
    const spots = [
      ...DRESSING.tallCabinets,
      ...DRESSING.ashTrays,
      ...DRESSING.plants,
      DRESSING.coatStand,
      { x: DRESSING.hatRail.x0, z: ROOM.maxZ },
      { x: DRESSING.hatRail.x1, z: ROOM.maxZ },
    ];
    for (const s of spots) {
      expect(near(s.x, s.z, d.x - 0.45, d.z + 0.05, 0.6), `${s.x}/${s.z}`).toBe(false);
      // The zine leaves the printer towards -z: nothing in its 0.4 m wide lane.
      const lane = Math.abs(s.x - PRINTER.x) < 0.45 && s.z > PRINTER.z - 0.7 && s.z < PRINTER.z;
      expect(lane, `${s.x}/${s.z}`).toBe(false);
    }
    // Tall cabinets stand east of the printer cabinet, not on it.
    for (const c of DRESSING.tallCabinets) expect(c.x - 0.235).toBeGreaterThan(PRINTER.x + 0.31);
    // The hats sit between the bank poster and the Grey Gentleman nearest it in s09.
    expect(DRESSING.hatRail.x1).toBeLessThan(DRESSING.posters.banked.x - 0.25);
    const nearest = Math.max(...greyGentlemen('s09', 'main').map(([x]) => x));
    expect(DRESSING.hatRail.x0).toBeGreaterThan(nearest + 0.1);
  });

  it('hangs the posters on walls and pillars inside the room', () => {
    for (const p of Object.values(DRESSING.posters)) {
      expect(p.x).toBeGreaterThanOrEqual(ROOM.minX);
      expect(p.x).toBeLessThanOrEqual(ROOM.maxX);
      expect(p.z).toBeGreaterThanOrEqual(ROOM.minZ);
      expect(p.z).toBeLessThanOrEqual(ROOM.maxZ);
      expect(p.y - 0.375).toBeGreaterThan(DESK.heightM);
      expect(p.y + 0.375).toBeLessThan(ROOM.heightM);
    }
  });
});

describe('office set dressing in frame', () => {
  /** Normalised device coordinates of a point seen by an office camera key at time t. */
  const ndc = (key: string, t: number, x: number, y: number, z: number): Vector3 => {
    const c = cameraAt(key, t);
    const cam = new PerspectiveCamera(c.fov, 16 / 9, 0.05, 50);
    cam.position.set(...c.pos);
    if (c.up) cam.up.set(...c.up);
    cam.lookAt(...c.target);
    cam.updateMatrixWorld();
    return new Vector3(x, y, z).project(cam);
  };
  const inside = (p: Vector3, margin = 0.9): boolean =>
    Math.abs(p.x) < margin && Math.abs(p.y) < margin && p.z < 1;

  it('puts the pizza note on the counter inside the s05c top shot', () => {
    expect(inside(ndc('s05c.main', 1, PIZZA.x + 0.37, COUNTER_Y, PIZZA.z + 0.12))).toBe(true);
  });

  it('shows the banner and the water cooler from the aisle camera (s01, s02)', () => {
    const b = DRESSING.banner;
    for (const [key, t] of [['s01', 1], ['s02', 0], ['s02', 5]] as const) {
      expect(inside(ndc(key, t, b.x, b.y + b.h / 2, b.z)), `${key} banner`).toBe(true);
      expect(inside(ndc(key, t, COOLER.x, 0.7, COOLER.z)), `${key} cooler`).toBe(true);
    }
  });

  it('keeps the water cooler in the aisle, clear of desks and the Grey Gentlemen of s03', () => {
    const east = deskPlaces().filter((d) => d.x > 0).map((d) => d.x);
    const blockEast = Math.min(...east) - DESK.widthM / 2;
    expect(COOLER.x + 0.2).toBeLessThan(blockEast);
    for (const [x, z] of greyGentlemen('s03', 'floor')) {
      expect(Math.hypot(x - COOLER.x, z - COOLER.z)).toBeGreaterThan(1);
    }
  });

  it('draws the colleague task chair in under 300 triangles', () => {
    const g = taskChairGeometry();
    expect(g.attributes.position.count / 3).toBeLessThan(300);
    g.computeBoundingBox();
    expect(g.boundingBox?.max.y).toBeLessThan(1.2);
    expect(g.boundingBox?.min.y).toBeGreaterThanOrEqual(-0.01);
    g.dispose();
  });
});

describe('office cameras', () => {
  const timeline = buildTimeline(INTRO_SHOTS);

  it('has a camera for every live and still panel of every office shot, and no fallback', () => {
    for (const shot of timeline.shots.filter((item) => item.scene === 'office')) {
      for (const panel of layoutPanels(shot.panels, 1280, 720)) {
        if (panel.content === 'dom') continue;
        expect(OFFICE_CAMERA[cameraKey(shot.id, panel.id)], `${shot.id}.${panel.id}`).toBeDefined();
      }
    }
    expect(() => cameraAt('s99', 0)).toThrow();
  });

  it('keeps every office camera inside the room (the lift panel looks in from the floor)', () => {
    for (const key of Object.keys(OFFICE_CAMERA)) {
      for (const t of [0, 1, 2.5, 5, 10]) {
        const { pos } = cameraAt(key, t);
        expect(pos[0], key).toBeGreaterThan(ROOM.minX);
        expect(pos[0], key).toBeLessThan(ROOM.maxX);
        expect(pos[2], key).toBeGreaterThan(ROOM.minZ);
        expect(pos[2], key).toBeLessThan(ROOM.maxZ);
        expect(pos[1], key).toBeGreaterThan(0.5);
        expect(pos[1], key).toBeLessThan(ROOM.heightM);
      }
    }
  });

  it('films the meeting room from outside its glass', () => {
    const { pos } = cameraAt('s05', 4);
    expect(pos[0] > MEETING.minX && pos[2] < MEETING.maxZ).toBe(false);
  });
});

describe('office set', () => {
  it('can be seeked by shot id before loading and keeps the cursor', () => {
    const set = createOfficeSet();
    set.seek('s05', 2);
    expect(set.cursor).toEqual({ shot: 's05', t: 2 });
    const key = cameraAt('s05', 2);
    expect(set.camera.position.toArray()).toEqual(key.pos.map((v) => expect.closeTo(v, 6)));
    expect(set.shots).toEqual(OFFICE_SHOTS);
    const camera = set.panelCamera('s03', 'clock', 0, 1);
    expect(camera.aspect).toBe(1);
    expect(set.faces('s05', 'main')).toContain('MANAGER');
    set.dispose();
  });
});
