import type RAPIER from '@dimforge/rapier3d-compat';
import {
  BoxGeometry,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { BEATS, SHOT, STORY } from '../src/objectives/data';
import { createStoryDirector, type StoryPorts } from '../src/objectives/director';
import {
  type GroundPoint,
  lineSeconds,
  type Point3,
  type ShotStage,
  type ShotSubject,
  doorOffset,
  storyShot,
  type WallSpot,
} from '../src/objectives/logic';
import { createPhysicsWorld, initRapier, type PhysicsWorld } from '../src/physics/world';
import { createCameraRig, GUIDE, guideWeight } from '../src/player/camera';
import { createRoofProbe, roofVolume, ROOF_LIMITS } from '../src/player/occlusion';
import { heightAt } from '../src/world/heightfield';
import { makeGrid } from './helpers';

const SPEAKERS: Readonly<Record<string, ShotSubject>> = {
  GIGI: 'gigi',
  BRAINORB: 'brainorb',
  FRANCHOVY: 'franchovy',
  PABLO: 'pablo',
};
const HEAD_M = 1.6;

/** A camera at a story shot, as the rig shows it once the blend is done. */
function shotCamera(eye: Point3, look: Point3): PerspectiveCamera {
  const camera = new PerspectiveCamera(CONFIG.camera.fovDeg, 16 / 9, 0.3, 1000);
  camera.position.set(eye.x, eye.y, eye.z);
  camera.lookAt(look.x, look.y, look.z);
  camera.updateMatrixWorld(true);
  return camera;
}

/** Whether a point is inside the camera's view, a margin away from the frame edges. */
function inFrame(camera: PerspectiveCamera, point: Vector3, margin = 0.9): boolean {
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  if (!frustum.containsPoint(point)) return false;
  const ndc = point.clone().project(camera);
  return Math.abs(ndc.x) <= margin && Math.abs(ndc.y) <= margin;
}

/** A street with the flat's door facing +z and the cowork further on; ground at 40 m. */
function storyWorld(arrival: GroundPoint) {
  const where = new Map<string, GroundPoint>([
    ['gigi', { x: 174, z: 728 }],
    ['pablo', { x: 175, z: 725 }],
    ['brainorb', { x: 0, z: 0 }],
    ['franchovy', { x: 0, z: 0 }],
  ]);
  const homes = new Map(where);
  const hidden = new Map<string, boolean>();
  const door: WallSpot = { x: 0, z: 884, yaw: 0, distance: 2 };
  const said: { speaker: string; text: string; at: number }[] = [];
  const clock = { now: 0 };
  const ports: StoryPorts = {
    npcs: {
      setHidden: (id, value) => hidden.set(id, value).has(id),
      moveTo: (id, x, z) => where.set(id, { x, z }).has(id),
      home: (id) => where.set(id, homes.get(id) ?? { x: 0, z: 0 }).has(id),
      position: (id) => where.get(id) ?? null,
    },
    ui: {
      say: (speaker, text) => said.push({ speaker, text, at: clock.now }),
      toast: () => undefined,
      setCompact: () => undefined,
    },
    arrivalOf: (nr) =>
      nr === 3 ? arrival : nr === 2 ? { x: 174, z: 733 } : null,
    spot: () => ({ x: 178, z: 728 }),
    dropPassenger: () => ({ x: arrival.x + 1.3, z: arrival.z }),
    door: { spot: door, open: () => undefined },
    beacon: { show: () => undefined, hide: () => undefined },
    suppressLabels: () => undefined,
    load: () => null,
    save: () => undefined,
  };
  const stage: ShotStage = {
    figure: (id) => {
      const at = where.get(id);
      return at && hidden.get(id) !== true ? { x: at.x, y: 40, z: at.z } : null;
    },
    door: { ...door, y: 40 },
    player: { x: 0, z: 0 },
  };
  return { ports, where, said, clock, stage, door };
}

/**
 * Play the story from the handover to the end of Pablo's beat and check every frame in which a
 * figure speaks. Street shots frame the speaker, while the indoor cast owns dinner.
 */
function checkSpeakersInFrame(arrival: GroundPoint): number {
  const world = storyWorld(arrival);
  const story = createStoryDirector(world.ports);
  story.beginRide();
  story.beginPlay();
  let checked = 0;
  const dt = 0.1;
  const step = (player: GroundPoint): void => {
    world.clock.now += dt;
    story.update(dt, { ...player, speed: 0, riding: false }, false);
    const line = world.said.at(-1);
    if (!line || world.clock.now > line.at + lineSeconds(line.text)) return;
    const id = SPEAKERS[line.speaker];
    if (!id) return;
    // The apartment view owns its own camera. No street shot can follow the hosts indoors.
    if (story.state().beat === 'dinner') {
      expect(story.shot()).toBeNull();
      expect(world.stage.figure(id)).toBeNull();
      checked += 1;
      return;
    }
    expect(story.shot(), `${line.speaker} at ${world.clock.now.toFixed(1)} s`).toBe(id);
    world.stage.player.x = player.x;
    world.stage.player.z = player.z;
    const pose = storyShot(id, world.stage, SHOT);
    expect(pose, line.text).not.toBeNull();
    if (!pose) return;
    const feet = world.stage.figure(id);
    const head = new Vector3(feet?.x, (feet?.y ?? 0) + HEAD_M, feet?.z);
    expect(inFrame(shotCamera(pose.eye, pose.look), head), `${line.speaker}: ${line.text}`)
      .toBe(true);
    checked += 1;
  };
  // Sunday at the flat: the door, CATCH! (the game ends it), move-in, dinner, the bed.
  for (let t = 0; t < 5; t += dt) step(arrival);
  expect(story.state().objective).toBe('catch-key');
  expect(story.complete('catch-key')).toBe(true);
  for (let t = 0; t < 16; t += dt) step(arrival);
  expect(story.state().objective).toBe('dinner');
  const entry = doorOffset(world.door, 1.55);
  const dinner = BEATS.find(beat => beat.id === 'dinner')!;
  for (let t = 0; t < dinner.endS + 1; t += dt) step(entry);
  expect(story.state().objective).toBe('sleep');
  step(doorOffset(world.door, 1.2));
  expect(story.use()).toBe(true);
  for (let t = 0; t < 8; t += dt) step(doorOffset(world.door, 4));
  // Monday: Jin at the annex, Gigi's kick-off (the talk ends it), Pablo at the table.
  expect(story.state().objective).toBe('go-to-cowork');
  const cowork = { x: 172, z: 737 };
  for (let t = 0; t < 7; t += dt) step(cowork);
  expect(story.state().objective).toBe('hear-kickoff');
  expect(story.complete('hear-kickoff')).toBe(true);
  for (let t = 0; t < 12; t += dt) step(cowork);
  expect(story.state().objective).toBe('to-lido');
  return checked;
}

describe('story shots', () => {
  it('frames speakers from any side of the flat and yields to the apartment indoors', () => {
    // The rider stops within the reach radius, on either side of the door or across the street.
    for (const arrival of [
      { x: 6, z: 888 },
      { x: -9, z: 892 },
      { x: 0, z: 900 },
      { x: 14, z: 884 },
    ]) {
      expect(checkSpeakersInFrame(arrival)).toBeGreaterThan(150);
    }
  });

  it('frames the open door with both flatmates in it', () => {
    const world = storyWorld({ x: 6, z: 888 });
    createStoryDirector(world.ports);
    world.stage.player.x = 6;
    world.stage.player.z = 888;
    const pose = storyShot('door', world.stage, SHOT);
    expect(pose).not.toBeNull();
    if (!pose) return;
    const camera = shotCamera(pose.eye, pose.look);
    expect(inFrame(camera, new Vector3(0, 41.1, 884))).toBe(true);
    for (const id of ['brainorb', 'franchovy']) {
      const at = world.where.get(id);
      expect(inFrame(camera, new Vector3(at?.x, 40 + HEAD_M, at?.z)), id).toBe(true);
      expect(inFrame(camera, new Vector3(at?.x, 40.1, at?.z)), `${id} feet`).toBe(true);
    }
    // The eye stands in the street in front of the door, at eye level.
    expect(pose.eye.z).toBeGreaterThan(884 + STORY.flatmateFrontM);
    expect(pose.eye.y - 40).toBeGreaterThan(1.3);
    expect(pose.eye.y - 40).toBeLessThan(2.2);
  });

  it('holds each speaker until the line is over, then hands the camera back', () => {
    for (const beat of BEATS) {
      const lines = beat.steps.filter((step) => step.text !== undefined);
      const last = lines.at(-1);
      // A beat without lines (the sleep card) holds no speaker.
      if (!last) continue;
      const free = beat.steps.find((step) => step.look === 'free')?.atS ?? beat.endS;
      expect(last && last.atS + lineSeconds(last.text ?? ''), beat.id).toBeLessThanOrEqual(free);
      if (beat.id === 'dinner') {
        expect(beat.steps[0]).toEqual({ atS: 0, action: 'housewarming' });
        expect(beat.steps.every(step => !step.look)).toBe(true);
        continue;
      }
      for (const step of lines) {
        const id = SPEAKERS[step.speaker ?? ''];
        if (!id) continue;
        // The newest look at or before the line names its speaker.
        const looks = beat.steps.filter((other) => other.look && other.atS <= step.atS);
        expect(looks.at(-1)?.look, step.text).toBe(id);
      }
    }
  });

  it('frames the player beside Gigi or Pablo, not cut at the edge', () => {
    const world = storyWorld({ x: 6, z: 888 });
    const feet = { x: 174, y: 40, z: 728 };
    const stage: ShotStage = { ...world.stage, figure: () => feet, player: { x: 0, z: 0 } };
    let checked = 0;
    for (const distance of [1.3, 2, 3, 4.5, 6]) {
      for (const angle of [0, 1.1, 2.3, -2.9]) {
        stage.player.x = feet.x + Math.sin(angle) * distance;
        stage.player.z = feet.z + Math.cos(angle) * distance;
        for (const id of ['gigi', 'pablo'] as const) {
          const pose = storyShot(id, stage, SHOT);
          expect(pose).not.toBeNull();
          if (!pose) continue;
          const camera = shotCamera(pose.eye, pose.look);
          const across = new Vector3(pose.look.z - pose.eye.z, 0, pose.eye.x - pose.look.x)
            .normalize()
            .multiplyScalar(0.45);
          const player = new Vector3(stage.player.x, 40, stage.player.z);
          const label = `${id} ${distance} m at ${angle}`;
          expect(inFrame(camera, new Vector3(feet.x, 40 + HEAD_M, feet.z)), label).toBe(true);
          // Head and both shoulders of the player (seated on the scooter or standing).
          expect(inFrame(camera, player.clone().setY(40 + 1.55), 0.85), label).toBe(true);
          for (const side of [1, -1]) {
            const shoulder = player.clone().setY(40 + 1.2).addScaledVector(across, side);
            expect(inFrame(camera, shoulder, 0.85), `${label} side ${side}`).toBe(true);
          }
          checked += 1;
        }
      }
    }
    expect(checked).toBe(40);
  });

  it('has no shot for hidden figures and none without a door', () => {
    const world = storyWorld({ x: 6, z: 888 });
    expect(storyShot('brainorb', { ...world.stage, figure: () => null }, SHOT)).toBeNull();
    expect(storyShot('door', { ...world.stage, door: null }, SHOT)).toBeNull();
  });
});

describe('guided camera', () => {
  it('keeps the ultrawide camera corners above a sloping terrace when riding past it', async () => {
    await initRapier();
    const grid = makeGrid(81, 81, 1, 1, (x, z) =>
      12 + 0.12 * z + Math.min(5, Math.max(0, 2 * (x + z * 0.4 - 2))),
    );
    const world = createPhysicsWorld(grid, []);
    try {
      const player = world.world.createCollider(world.rapier.ColliderDesc.ball(0.3));
      world.step(1 / 60);
      const camera = new PerspectiveCamera(50, 3787 / 1921, CONFIG.camera.nearM, CONFIG.camera.farM);
      const rig = createCameraRig(camera, world, grid, player);
      rig.setView({ pitch: -0.15, distance: 30 });
      for (let frame = 0; frame <= 120; frame++) {
        const z = -6 + frame * 0.1;
        rig.update(1 / 60, { x: -1, y: heightAt(grid, -1, z), z });
        camera.updateMatrixWorld();
        for (const x of [-1, 1]) {
          for (const y of [-1, 1]) {
            const corner = new Vector3(x, y, -1).unproject(camera);
            expect(corner.y).toBeGreaterThan(heightAt(grid, corner.x, corner.z));
          }
        }
      }
    } finally {
      world.dispose();
    }
  });

  it('keeps the near plane outside a wall alongside the scooter orbit', async () => {
    await initRapier();
    const grid = makeGrid(41, 41, 10, 10, () => 0);
    const world = createPhysicsWorld(grid, []);
    try {
      const wall = world.world.createCollider(
        world.rapier.ColliderDesc.cuboid(1, 3, 5).setTranslation(1.18, 3, 7),
      );
      const player = world.world.createCollider(world.rapier.ColliderDesc.ball(0.3));
      world.step(1 / 60);
      const camera = new PerspectiveCamera(50, 2, CONFIG.camera.nearM, CONFIG.camera.farM);
      const rig = createCameraRig(camera, world, grid, player);
      rig.setView({ pitch: 0, distance: 7 });
      for (const distanceM of [2.2, 0]) {
        rig.bias.distanceM = distanceM;
        for (let frame = 0; frame < 90; frame++) {
          rig.update(1 / 60, { x: 0, y: 0, z: -frame / 90 });
          camera.updateMatrixWorld();
          const corner = new Vector3(1, -1, -1).unproject(camera);
          expect(wall.containsPoint(corner)).toBe(false);
        }
      }
      for (let frame = 0; frame < 120; frame++) {
        rig.update(1 / 60, { x: -3, y: 0, z: 0 });
      }
      expect(camera.position.z).toBeCloseTo(7, 2);
    } finally {
      world.dispose();
    }
  });
  const grid = makeGrid(41, 41, 10, 10, () => 0);
  const physics = { castRay: () => null } as unknown as PhysicsWorld;
  const exclude = {} as RAPIER.Collider;
  const feet = { x: 0, y: 0, z: 0 };
  const pose = { eye: { x: 20, y: 1.7, z: 4 }, look: { x: 20, y: 1.5, z: 0 } };

  function rig() {
    const camera = new PerspectiveCamera(50, 1, CONFIG.camera.nearM, CONFIG.camera.farM);
    return { camera, rig: createCameraRig(camera, physics, grid, exclude) };
  }

  it('eases into the shot, holds it and eases back after null', () => {
    const { camera, rig: r } = rig();
    r.update(0.1, feet);
    const orbit = camera.position.clone();
    r.setGuide(pose);
    r.update(0.1, feet);
    expect(r.guided()).toBe(true);
    expect(camera.position.distanceTo(orbit)).toBeLessThan(2);
    for (let i = 0; i < 20; i += 1) r.update(0.1, feet);
    expect(camera.position.distanceTo(new Vector3(20, 1.7, 4))).toBeLessThan(1e-6);
    r.setGuide(null);
    for (let i = 0; i < 20; i += 1) r.update(0.1, feet);
    expect(r.guided()).toBe(false);
    expect(camera.position.distanceTo(orbit)).toBeLessThan(1e-6);
  });

  it('gives the view back at once on look input or when the player walks off', () => {
    const { camera, rig: r } = rig();
    r.setGuide(pose);
    for (let i = 0; i < 20; i += 1) r.update(0.1, feet);
    r.applyInput(4, 0, 0);
    for (let i = 0; i < 20; i += 1) {
      r.setGuide(pose);
      r.update(0.1, feet);
    }
    expect(r.guided()).toBe(false);
    expect(camera.position.distanceTo(new Vector3(20, 1.7, 4))).toBeGreaterThan(10);

    const walk = rig();
    walk.rig.setGuide(pose);
    for (let i = 0; i < 20; i += 1) walk.rig.update(0.1, feet);
    for (let i = 0; i < 20; i += 1) {
      walk.rig.setGuide(pose);
      walk.rig.update(0.1, { x: GUIDE.breakM + 0.5, y: 0, z: 0 });
    }
    expect(walk.rig.guided()).toBe(false);
  });

  it('cuts to a speaker far away and pans to one close by', () => {
    const { camera, rig: r } = rig();
    r.setGuide(pose);
    for (let i = 0; i < 20; i += 1) r.update(0.1, feet);
    const far = { eye: { x: -20, y: 1.7, z: 4 }, look: { x: -20, y: 1.5, z: 0 } };
    r.setGuide(far);
    r.update(0.1, feet);
    expect(camera.position.distanceTo(new Vector3(-20, 1.7, 4))).toBeLessThan(1e-6);
    const near = { eye: { x: -19, y: 1.7, z: 4 }, look: { x: -19, y: 1.5, z: 0 } };
    r.setGuide(near);
    r.update(0.1, feet);
    const moved = camera.position.x + 20;
    expect(moved).toBeGreaterThan(0.05);
    expect(moved).toBeLessThan(GUIDE.cutM / 2);
  });

  it('turns a shot about its subject when a bush stands right in front of it', () => {
    const scene = new Scene();
    const vegetation = new Group();
    vegetation.name = 'vegetation';
    // A bush between eye (z 4) and subject (z 0), too close to the subject to be clipped.
    const bush = new Mesh(new BoxGeometry(1.2, 2, 1.2), new MeshBasicMaterial());
    bush.position.set(20, 1, 1.4);
    vegetation.add(bush);
    scene.add(vegetation);
    scene.updateMatrixWorld(true);
    const camera = new PerspectiveCamera(50, 1, CONFIG.camera.nearM, CONFIG.camera.farM);
    const r = createCameraRig(camera, physics, grid, exclude, scene);
    r.setGuide(pose);
    for (let i = 0; i < 20; i += 1) r.update(0.1, feet);
    const look = new Vector3(pose.look.x, pose.look.y, pose.look.z);
    const eye = new Vector3(pose.eye.x, pose.eye.y, pose.eye.z);
    // Same distance to the subject, but off the line through the bush.
    expect(camera.position.distanceTo(look)).toBeCloseTo(eye.distanceTo(look), 1);
    expect(Math.abs(camera.position.x - 20)).toBeGreaterThan(1);

    const open = createCameraRig(camera, physics, grid, exclude, new Scene());
    open.setGuide(pose);
    for (let i = 0; i < 20; i += 1) open.update(0.1, feet);
    expect(camera.position.distanceTo(eye)).toBeLessThan(1e-6);
  });

  it('eases with a smooth start and end', () => {
    expect(guideWeight(0)).toBe(0);
    expect(guideWeight(1)).toBe(1);
    expect(guideWeight(0.5)).toBeCloseTo(0.5);
    expect(guideWeight(0.1)).toBeLessThan(0.1);
  });
});

describe('roof volumes', () => {
  /** A 10 m by 8 m house whose walls end at 6 m. */
  const ring: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 8],
    [0, 8],
  ];
  const house = { ring, wallTopY: 6, heightM: 6 };

  it('covers the eaves and the highest ridge a pitched roof can have', () => {
    const volume = roofVolume(house);
    expect(volume?.bottomY).toBeCloseTo(6 - ROOF_LIMITS.eaveDropM);
    const rise = (4 + ROOF_LIMITS.overhangM) * ROOF_LIMITS.pitchTan;
    expect(volume?.topY).toBeCloseTo(6 + rise + 0.3);
    expect(volume?.minX).toBeCloseTo(-ROOF_LIMITS.overhangM);
  });

  it('gives tall and tagged flat buildings only a parapet', () => {
    expect(roofVolume({ ...house, roofShape: 'flat' })?.topY).toBeCloseTo(6 + ROOF_LIMITS.flatTopM);
    expect(roofVolume({ ...house, levels: 7 })?.topY).toBeCloseTo(6 + ROOF_LIMITS.flatTopM);
    expect(roofVolume({ ...house, ring: [[0, 0], [2, 0], [2, 2]] })).not.toBeNull();
  });

  it('finds where a ray over the wall top runs into the roof', () => {
    const volume = roofVolume(house);
    if (!volume) throw new Error('no volume');
    const probe = createRoofProbe([volume]);
    // From the street 3 m south of the wall, rising over the eave towards the ridge.
    const origin = { x: 5, y: 5.5, z: -3 };
    const dir = new Vector3(0, 1, 3).normalize();
    const hit = probe.firstHit(origin, dir, 10);
    expect(hit).not.toBeNull();
    expect(hit ?? 0).toBeGreaterThan(2.5);
    expect(hit ?? 0).toBeLessThan(3.5);
    // High above the ridge nothing is hit; a ray beside the house misses it too.
    expect(probe.firstHit({ x: 5, y: 20, z: -3 }, new Vector3(0, 0, 1), 15)).toBeNull();
    expect(probe.firstHit({ x: 15, y: 7, z: -3 }, new Vector3(0, 0, 1), 15)).toBeNull();
  });

  it('pulls the orbit camera in before it reaches a roof the colliders miss', () => {
    const grid = makeGrid(41, 41, 10, 10, () => 0);
    const physics = { castRay: () => null } as unknown as PhysicsWorld;
    const camera = new PerspectiveCamera(50, 1, CONFIG.camera.nearM, CONFIG.camera.farM);
    // A low house just south of the player, its wall top below the camera's eye line.
    const low = { id: 1, ring: [[-4, 2], [4, 2], [4, 9], [-4, 9]] as [number, number][],
      height_m: 2.8, kind: 'house' };
    const free = createCameraRig(camera, physics, grid, {} as RAPIER.Collider);
    free.update(0.1, { x: 0, y: 0, z: 0 });
    const open = camera.position.distanceTo(new Vector3(0, CONFIG.camera.targetHeightM, 0));
    const roofed = createCameraRig(camera, physics, grid, {} as RAPIER.Collider, undefined, [low]);
    roofed.update(0.1, { x: 0, y: 0, z: 0 });
    const pulled = camera.position.distanceTo(new Vector3(0, CONFIG.camera.targetHeightM, 0));
    expect(open).toBeCloseTo(CONFIG.camera.distanceInitialM);
    expect(pulled).toBeLessThan(open - 2);
  });

  it('keeps the near corner clear of an eave parallel to the orbit', () => {
    const grid = makeGrid(21, 21, 2, 2, () => 0);
    const physics = { castRay: () => null } as unknown as PhysicsWorld;
    const camera = new PerspectiveCamera(50, 2, CONFIG.camera.nearM, 100);
    const building = { id: 1, ring: [[0.7, 2], [5, 2], [5, 10], [0.7, 10]] as [number, number][],
      height_m: 5, kind: 'house' };
    const rig = createCameraRig(camera, physics, grid, {} as RAPIER.Collider, undefined, [building]);
    rig.setView({ pitch: 0, distance: 7 });
    rig.update(1 / 60, { x: 0, y: 3.5, z: 0 });
    camera.updateMatrixWorld();
    const corner = new Vector3(1, -1, -1).unproject(camera);
    expect(corner.z).toBeLessThan(2 - ROOF_LIMITS.overhangM);
  });
});
