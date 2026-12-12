import { Box3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import {
  createRabbit,
  hideRabbit,
  hopHeight,
  hopRate,
  perchRabbit,
  RABBIT,
  rabbitLane,
  type RabbitPose,
  type RabbitState,
  stepRabbit,
} from '../src/walk/rabbit';
import {
  createRabbitModel,
  disposeRabbitModel,
  poseRabbit,
  RABBIT_BODY,
} from '../src/walk/rabbit.model';
import {
  CUT_AT_M,
  PORTAL_MOUTH_M,
  routePoint,
  routeSide,
  WALK_ROUTE_LENGTH_M,
  walkWidth,
} from '../src/walk/route';

const DT = 1 / 60;

/** Step the rabbit with the player at a progress on the route line. */
function step(rabbit: RabbitState, playerM: number, extra: object = {}): RabbitPose {
  const at = routePoint(playerM);
  return stepRabbit(rabbit, DT, { playerM, playerX: at.x, playerZ: at.z, ...extra });
}

/** Shortest angle between two headings, radians. */
function angleBetween(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
}

/** A neutral pose at the origin. */
function pose(overrides: Partial<RabbitPose> = {}): RabbitPose {
  return {
    visible: true, x: 0, z: 0, yaw: 0, lift: 0, pitch: 0, squash: 1, ears: 0, sit: 0, twitch: 0,
    ...overrides,
  };
}

describe('white rabbit guide', () => {
  it('hops on the spec arc: 4 hops a second at 10 m/s, 2 when slow', () => {
    expect(hopRate(10)).toBe(4);
    expect(hopRate(0)).toBe(2);
    expect(RABBIT.runMps / hopRate(RABBIT.runMps)).toBeCloseTo(2.5, 5);
    expect(hopHeight(0)).toBeCloseTo(0.15, 5);
    expect(hopHeight(10)).toBeCloseTo(0.45, 5);
  });

  it('runs ahead hopping, squashes on landing and lays its ears back at speed', () => {
    const rabbit = createRabbit();
    let playerM = 0;
    let maxLift = 0;
    let landings = 0;
    let squashed = false;
    let pitchUp = 0;
    let pitchDown = 0;
    let ears = 0;
    for (let t = 0; t < 10; t += DT) {
      playerM += 10 * DT;
      const p = step(rabbit, playerM);
      if (t < 5) continue;
      maxLift = Math.max(maxLift, p.lift);
      pitchUp = Math.max(pitchUp, p.pitch);
      pitchDown = Math.min(pitchDown, p.pitch);
      ears = Math.max(ears, p.ears);
      if (p.squash < 1 && !squashed) landings += 1;
      squashed = p.squash < 1;
      expect(p.squash === 1 || p.squash === RABBIT.squash).toBe(true);
    }
    expect(rabbit.mode).toBe('lead');
    expect(maxLift).toBeGreaterThan(0.44);
    expect(maxLift).toBeLessThanOrEqual(hopHeight(10) + 1e-9);
    // Five seconds at four hops a second.
    expect(landings).toBeGreaterThanOrEqual(19);
    expect(landings).toBeLessThanOrEqual(21);
    expect(pitchUp).toBeGreaterThan(0.3);
    expect(pitchDown).toBeLessThan(-0.3);
    expect(ears).toBeGreaterThan(0.95);
  });

  it('never runs faster than its cap', () => {
    const rabbit = createRabbit();
    let last = rabbit.alongM;
    // The player leaps 50 m: the rabbit closes at 14 m/s at most.
    for (let i = 0; i < 120; i += 1) {
      step(rabbit, 50);
      expect(rabbit.alongM - last).toBeLessThanOrEqual(RABBIT.maxSpeedMps * DT + 1e-9);
      last = rabbit.alongM;
    }
  });

  it('waits and looks back when the player falls behind', () => {
    const rabbit = createRabbit();
    let playerM = 0;
    for (let t = 0; t < 10; t += DT) {
      playerM += 10 * DT;
      step(rabbit, playerM);
    }
    // The player stops and rolls back 20 m without straying.
    for (let t = 0; t < 4; t += DT) {
      playerM = Math.max(playerM - 5 * DT, 80);
      step(rabbit, playerM);
    }
    expect(rabbit.mode).toBe('wait');
    expect(rabbit.alongM).toBeLessThanOrEqual(rabbit.bestM + RABBIT.leadM);
    expect(rabbit.alongM).toBeGreaterThan(rabbit.bestM + RABBIT.leadM - RABBIT.startGapM);
    const player = routePoint(playerM);
    const toPlayer = Math.atan2(player.x - rabbit.x, player.z - rabbit.z);
    expect(angleBetween(rabbit.yaw, toPlayer)).toBeLessThan(0.1);
    // A twitch shows between the hop-turns.
    const twitches: number[] = [];
    for (let t = 0; t < 2; t += DT) twitches.push(Math.abs(step(rabbit, playerM).twitch));
    expect(Math.max(...twitches)).toBeGreaterThan(0.5);
  });

  it('comes back to the best progress for a stray player', () => {
    const rabbit = createRabbit();
    let playerM = 0;
    for (let t = 0; t < 10; t += DT) {
      playerM += 10 * DT;
      step(rabbit, playerM);
    }
    for (let t = 0; t < 3; t += DT) step(rabbit, playerM - 30, { astray: true });
    expect(rabbit.alongM).toBeCloseTo(rabbit.bestM, 0);
    expect(rabbit.bestM).toBeCloseTo(playerM, 5);
  });

  it('holds at a blocking herd, then weaves through it once it parts', () => {
    const rabbit = createRabbit({ playerM: 420 });
    for (let t = 0; t < 3; t += DT) step(rabbit, 440, { capM: 447 });
    expect(rabbit.alongM).toBeLessThanOrEqual(447);
    expect(rabbit.alongM).toBeGreaterThan(446.4);
    let maxSide = 0;
    let outside = 0;
    for (let t = 0; t < 3; t += DT) {
      step(rabbit, 441, { weave: { fromM: 447, toM: 453 } });
      const on = routePoint(rabbit.alongM);
      const side = Math.hypot(rabbit.x - on.x, rabbit.z - on.z);
      if (rabbit.alongM > 447 && rabbit.alongM < 453) maxSide = Math.max(maxSide, side);
      else outside = Math.max(outside, side);
    }
    expect(maxSide).toBeGreaterThan(0.3);
    expect(maxSide).toBeLessThanOrEqual(RABBIT.weaveM + 1e-9);
    expect(outside).toBeLessThan(1e-6);
    expect(rabbit.alongM).toBeCloseTo(441 + RABBIT.leadM, 0);
  });

  it('darts into the portal about a second before the player, before the cut', () => {
    const rabbit = createRabbit();
    let playerM = 0;
    let goneAt = -1;
    let goneAtM = -1;
    let mouthAt = -1;
    for (let t = 0; t < 120 && mouthAt < 0; t += DT) {
      playerM = Math.min(playerM + 10 * DT, WALK_ROUTE_LENGTH_M);
      const p = step(rabbit, playerM);
      if (goneAt < 0 && !p.visible) {
        goneAt = t;
        goneAtM = playerM;
      }
      if (playerM >= PORTAL_MOUTH_M) mouthAt = t;
    }
    expect(goneAt).toBeGreaterThan(0);
    expect(mouthAt - goneAt).toBeGreaterThan(0.8);
    expect(mouthAt - goneAt).toBeLessThan(1.3);
    expect(goneAtM).toBeLessThan(CUT_AT_M);
    expect(rabbit.mode).toBe('gone');
  });

  it('slows into the last sharp bend ahead of a player, so one who follows it brakes', () => {
    const { slow } = RABBIT;
    const rabbit = createRabbit({ playerM: slow.fromM - 40 });
    let playerM = slow.fromM - 40;
    let fastest = 0;
    let rode = 0;
    // A player who copies the rabbit: never more than its pace, never past it.
    for (let t = 0; t < 30 && playerM < slow.toM; t += DT) {
      const before = rabbit.alongM;
      step(rabbit, playerM);
      const pace = (rabbit.alongM - before) / DT;
      if (rabbit.alongM > slow.fromM + 1 && rabbit.alongM < slow.toM - 1) {
        fastest = Math.max(fastest, pace);
        rode += DT;
      }
      playerM = Math.min(playerM + 10 * DT, rabbit.alongM - slow.passM - 0.5);
    }
    expect(rode).toBeGreaterThan(0);
    expect(fastest).toBeLessThanOrEqual(slow.mps + 1e-6);
    // The bend at 895 m lies inside the slow stretch.
    expect(slow.fromM).toBeLessThan(880);
    expect(slow.toM).toBeGreaterThan(898);
  });

  it('gets its full pace back behind a player who passes it in the bend', () => {
    const { slow } = RABBIT;
    const rabbit = createRabbit({ playerM: slow.fromM });
    for (let t = 0; t < 1; t += DT) step(rabbit, slow.fromM + 14);
    // More than the slow pace would have carried it in that second.
    expect(rabbit.alongM - (slow.fromM + RABBIT.leadM)).toBeGreaterThan(slow.mps * 1.5);
  });

  it('leads right of the line, inside the way, off Gigi\'s side', () => {
    for (const alongM of [100, 300, 600, 895]) {
      const lane = rabbitLane(alongM);
      expect(lane).toBeGreaterThan(0);
      expect(lane).toBeLessThanOrEqual(walkWidth(alongM) / 2 - RABBIT.laneEdgeM + 1e-9);
    }
    const rabbit = createRabbit();
    for (let t = 0; t < 1; t += DT) step(rabbit, 30, { laneM: 0.5 });
    const right = routeSide(rabbit.alongM, 0.5);
    expect(Math.hypot(rabbit.x - right.x, rabbit.z - right.z)).toBeLessThan(1e-6);
  });

  it('perches by the grill, turns to the player, and is gone when hidden', () => {
    const rabbit = createRabbit();
    perchRabbit(rabbit, 5, 5, 0);
    let p = stepRabbit(rabbit, DT, { playerM: 0, playerX: 5, playerZ: 0 });
    expect(p.visible).toBe(true);
    expect(p.x).toBe(5);
    expect(p.yaw).toBe(0);
    for (let t = 0; t < 2.5; t += DT) {
      p = stepRabbit(rabbit, DT, { playerM: 0, playerX: 5, playerZ: 0 });
    }
    expect(rabbit.mode).toBe('perch');
    expect(angleBetween(p.yaw, Math.PI)).toBeLessThan(0.05);
    expect(p.x).toBe(5);
    hideRabbit(rabbit);
    expect(stepRabbit(rabbit, DT, { playerM: 0, playerX: 5, playerZ: 0 }).visible).toBe(false);
  });
});

describe('white rabbit model', () => {
  it('is two draw calls on one material, about 350 triangles', () => {
    const model = createRabbitModel();
    const meshes: Mesh[] = [];
    model.root.traverse((o) => {
      if ((o as Mesh).isMesh) meshes.push(o as Mesh);
    });
    expect(meshes).toHaveLength(2);
    expect(model.body.material).toBe(model.ears.material);
    let triangles = 0;
    for (const mesh of meshes) {
      expect(mesh.geometry.index).toBeNull();
      expect(mesh.geometry.getAttribute('color')).toBeDefined();
      triangles += mesh.geometry.getAttribute('position').count / 3;
    }
    expect(triangles).toBeGreaterThan(250);
    expect(triangles).toBeLessThanOrEqual(400);
    disposeRabbitModel(model);
  });

  it('is 0.6 m long, nose to +z, standing on the ground', () => {
    const model = createRabbitModel();
    poseRabbit(model, pose(), 0);
    const box = new Box3().setFromObject(model.root, true);
    expect(box.max.z - box.min.z).toBeCloseTo(RABBIT_BODY.lengthM, 1);
    expect(box.max.z).toBeGreaterThan(-box.min.z - 0.05);
    expect(box.min.y).toBeCloseTo(0, 3);
    expect(box.max.y).toBeGreaterThan(0.5);
    expect(box.max.y).toBeLessThan(0.7);
  });

  it('never sinks a foot into the ground, whatever the pose', () => {
    const model = createRabbitModel();
    for (const pitch of [-RABBIT.pitchRad, -0.15, 0, 0.15, RABBIT.pitchRad]) {
      for (const sit of [0, 0.5, 1]) {
        for (const squash of [RABBIT.squash, 1]) {
          for (const ears of [0, 1]) {
            poseRabbit(model, pose({ pitch, sit, squash, ears, twitch: 1, yaw: 1 }), 10);
            const box = new Box3().setFromObject(model.root, true);
            expect(box.min.y).toBeGreaterThan(10 - 1e-6);
            expect(box.min.y).toBeLessThan(10 + 0.02);
          }
        }
      }
    }
  });

  it('puts the hop on the model: lift, heading, ears and visibility', () => {
    const model = createRabbitModel();
    poseRabbit(model, pose({ x: 3, z: 4, lift: 0.3, yaw: 1.2 }), 2);
    expect(model.root.position.toArray()).toEqual([3, 2.3, 4]);
    expect(model.root.rotation.y).toBe(1.2);
    poseRabbit(model, pose(), 0);
    const up = new Box3().setFromObject(model.ears, true);
    poseRabbit(model, pose({ ears: 1 }), 0);
    const back = new Box3().setFromObject(model.ears, true);
    expect(back.max.y).toBeLessThan(up.max.y - 0.05);
    expect(back.min.z).toBeLessThan(up.min.z - 0.05);
    poseRabbit(model, pose({ visible: false }), 0);
    expect(model.root.visible).toBe(false);
  });
});
