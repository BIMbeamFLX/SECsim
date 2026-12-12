/**
 * Monday's barbecue at Câmara de Lobos (src/week1/monday/bbq.ts, docs/W1-DEMO-SPEC.md rows 11
 * to 14 and 3.5): the cast takes its places as the cut starts and goes back once the taxi has
 * left, the crowd keeps off the deck meanwhile, Zé sells the poncha for sats or a story, the
 * debug calls end their steps, and the grey gentleman photographs and walks off up the alley.
 */
import { type Mesh, type MeshStandardMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ponchaPrompt } from '../src/barbecue/barbecue';
import {
  BBQ_NAMES,
  GRILL_BEAT,
  PONCHA_PAID,
  PONCHA_STORY,
  PONCHA_TRUSTED,
} from '../src/barbecue/barbecue.data';
import { CUT, cutFrame } from '../src/calendar/cut';
import type { NpcSystem } from '../src/npc/system';
import { BEATS, OBJECTIVES, SHOT } from '../src/objectives/data';
import { lineSeconds, storyShot } from '../src/objectives/logic';
import type { PhysicsWorld } from '../src/physics/world';
import { TAXI_LINES } from '../src/taxi/data';
import type { PayOutcome } from '../src/wallet/logic';
import { BBQ_PLACES } from '../src/week1/cast';
import { createW1Flags } from '../src/week1/flags';
import { BBQ_CROWD_HOLD, createBbq, ON_STAGE } from '../src/week1/monday/bbq';
import { createGreyGentleman, GREY, GREY_WAY_M } from '../src/week1/monday/grey';
import type { Week1Context, Week1Cut } from '../src/week1/types';
import { STAGE, STAGE_SPOTS } from '../src/world/stage/data';
import { stageNpcs } from './stage-npcs';

/** Every list the barbecue gives the crowd, in order. */
const crowd = vi.hoisted(() => ({ holds: [] as unknown[][] }));
vi.mock('../src/world/layers/crowd', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/world/layers/crowd')>()),
  setCrowdHold: (zones: readonly unknown[]) => void crowd.holds.push([...zones]),
}));

/** The cast of the barbecue and BrainOrb, who stays home. */
const IDS = ['franchovy', 'ze', 'gigi', 'bitblitboi', 'shadrach', 'flx600', 'brainorb'];
/** The flat, where the taxi sets the player down. */
const FLAT = { x: 0, z: 884.59 };

/** The barbecue over recording ports; the story is a step id the test sets. */
function bbqWorld(pays: PayOutcome = 'paid') {
  const figures = stageNpcs(IDS);
  const homes: string[] = [];
  const npcs = { ...figures.npcs, home: (id: string) => (homes.push(id), true) };
  const listeners = new Set<(id: string) => void>();
  const story = { objective: null as string | null };
  const player = { x: STAGE.exit.x, z: STAGE.exit.z, riding: false };
  const said: string[] = [];
  const paid: [string, number][] = [];
  const completed: string[] = [];
  const placed: { x: number; z: number; yaw: number }[] = [];
  const cuts: Week1Cut[] = [];
  const toasts: string[] = [];
  const flags = createW1Flags(null);
  const ctx: Week1Context = {
    scene: new Scene(),
    container: {} as HTMLElement,
    heightAt: () => STAGE.deckY,
    physics: {} as PhysicsWorld,
    npcs: npcs as unknown as NpcSystem,
    story: {
      objective: () => story.objective,
      complete: (id) => (completed.push(id), true),
      passed: () => false,
      day: () => 'monday',
      onStart(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    flags,
    wallet: { pay: (what, sats) => (paid.push([what, sats]), pays) },
    taxi: { know: () => {} },
    player: () => player,
    placePlayer: (x, z, yaw) => placed.push({ x, z, yaw }),
    setTime: () => {},
    say: (speaker, text) => said.push(`${speaker}: ${text}`),
    toast: (item) => toasts.push(item),
    award: () => false,
    enterInterior: () => false,
    cut: (shot) => (cuts.push(shot), Promise.resolve()),
    events: { emit: () => {}, on: () => () => {} },
    flatDoor: () => null,
  };
  const bbq = createBbq(ctx);
  open.push(bbq);
  return {
    bbq,
    ctx,
    figures,
    homes,
    story,
    player,
    said,
    paid,
    completed,
    placed,
    cuts,
    toasts,
    flags,
    listeners,
    /** A step starts: the objective, then every listener. */
    start(id: string): void {
      story.objective = id;
      for (const listener of [...listeners]) listener(id);
    },
    /** Frames of 0.1 s without E. */
    run(seconds: number): void {
      for (let t = 0; t < seconds - 1e-9; t += 0.1) bbq.update(0.1, false);
    },
  };
}

let open: { dispose(): void }[] = [];
afterEach(() => {
  for (const part of open) part.dispose();
  open = [];
  crowd.holds = [];
});

/** The line as the subtitle gets it. */
const line = ({ who, text }: { who: keyof typeof BBQ_NAMES; text: string }): string =>
  `${BBQ_NAMES[who]}: ${text}`;

describe("the barbecue's cast", () => {
  it('stands everyone at the grill and the tables as the cut starts; BrainOrb stays home', () => {
    const world = bbqWorld();
    world.start('follow-rabbit');
    expect(world.bbq.act('camara-cut')).toBe(true);
    for (const place of BBQ_PLACES) {
      const npc = world.figures.at(place.id);
      expect([npc.x, npc.z, npc.facing, npc.visible], place.id).toEqual([
        place.x,
        place.z,
        place.facing,
        true,
      ]);
    }
    expect(BBQ_PLACES.map((place) => place.id)).not.toContain('brainorb');
    expect(world.figures.at('brainorb')).toMatchObject({ x: 60, z: -50 });
    expect(world.cuts[0]).toMatchObject({ caption: 'Câmara de Lobos', ...STAGE.exit });
    expect(crowd.holds.at(-1)).toEqual([BBQ_CROWD_HOLD]);
  });

  it('keeps the cast through the stage steps, and sends it back once the taxi has left', () => {
    const world = bbqWorld();
    world.bbq.act('camara-cut');
    for (const id of ON_STAGE) {
      world.start(id);
      // The Walk's listener lifts its herd hold first; the barbecue sets its own again.
      expect(crowd.holds.at(-1), id).toEqual([BBQ_CROWD_HOLD]);
      world.run(0.5);
    }
    const ze = world.figures.at('ze');
    expect([ze.x, ze.z, ze.visible]).toEqual([STAGE_SPOTS.ze.x, STAGE_SPOTS.ze.z, true]);
    // The taxi sets the player down at the flat: everyone goes back where they stood, as shown.
    Object.assign(world.player, FLAT);
    world.run(0.2);
    IDS.slice(0, 6).forEach((id, i) => {
      const npc = world.figures.at(id);
      expect([npc.x, npc.z, npc.facing, npc.visible], id).toEqual([10 * i, -50, 0.25 * i,
        i % 2 === 0]);
    });
    expect(crowd.holds.at(-1)).toEqual([]);
    // In bed nothing more happens.
    const calls = world.figures.calls.length;
    world.start('sleep-mon');
    world.run(0.2);
    expect(world.figures.calls).toHaveLength(calls);
  });

  it('sends home a figure that already stood at Câmara, and leaves one someone else moved', () => {
    const world = bbqWorld();
    // The Walk's riders got off by the tunnel mouth before the cut.
    world.figures.npcs.moveTo('gigi', STAGE.exit.x + 2, STAGE.exit.z);
    world.bbq.act('camara-cut');
    world.figures.npcs.moveTo('shadrach', 5, 5);
    world.start('sleep-mon');
    expect(world.homes).toEqual(['gigi']);
    expect(world.figures.at('shadrach')).toMatchObject({ x: 5, z: 5 });
    expect(world.figures.at('franchovy')).toMatchObject({ x: 0, z: -50 });
  });
});

describe('home from the barbecue', () => {
  it("lets the driver's last words stand before BrainOrb answers at the flat door", () => {
    const home = BEATS.find((beat) => beat.id === 'home');
    const brain = home?.steps.find((step) => step.speaker === 'BRAINORB');
    // The first paid ride says its line at the drop: as the beat starts (skipped) or before.
    expect(brain?.atS ?? 0).toBeGreaterThanOrEqual(lineSeconds(TAXI_LINES.unlocked.text));
    // His own line has its time before the beat ends and the camera goes back to the player.
    const end = (brain?.atS ?? 0) + lineSeconds(brain?.text ?? '');
    expect(home?.endS ?? 0).toBeGreaterThanOrEqual(end);
    const free = home?.steps.find((step) => step.look === 'free');
    expect(free?.atS ?? 0).toBeGreaterThanOrEqual(end);
    expect(free?.atS ?? Infinity).toBeLessThan(home?.endS ?? 0);
  });
});

describe("Zé's poncha", () => {
  it('calls the player over, sells for sats on E, answers, then ends the step', () => {
    const world = bbqWorld();
    world.start('pay-poncha');
    Object.assign(world.player, { x: STAGE_SPOTS.buyer.x, z: STAGE_SPOTS.buyer.z });
    world.run(12);
    expect(world.said).toEqual(GRILL_BEAT.map(line));
    expect(world.bbq.prompt()).toBe(ponchaPrompt());
    expect(world.bbq.update(0.1, true)).toBe(true);
    expect(world.paid).toEqual([['poncha', 3000]]);
    expect(world.flags.list()).toEqual(['poncha']);
    // No second poncha while Zé answers.
    expect(world.bbq.prompt()).toBeNull();
    expect(world.bbq.update(0.1, true)).toBe(false);
    expect(world.completed).toEqual([]);
    world.run(8);
    expect(world.said.slice(2)).toEqual(PONCHA_PAID.map(line));
    expect(world.completed).toEqual(['pay-poncha']);
  });

  it('trusts a short balance, and takes a story for free', () => {
    const short = bbqWorld('trusted');
    short.start('pay-poncha');
    expect(short.bbq.debug.poncha('sats')).toBe(true);
    short.run(8);
    expect(short.said).toEqual(PONCHA_TRUSTED.map(line));
    const story = bbqWorld();
    story.start('pay-poncha');
    expect(story.bbq.debug.poncha('story')).toBe(true);
    expect(story.bbq.debug.poncha('story')).toBe(false);
    story.run(12);
    expect(story.paid).toEqual([]);
    expect(story.flags.list()).toEqual(['poncha-story']);
    expect(story.said).toEqual(PONCHA_STORY.map(line));
    expect(story.completed).toEqual(['pay-poncha']);
  });

  it('offers it only on its step, on foot and within reach of Zé', () => {
    const world = bbqWorld();
    Object.assign(world.player, { x: STAGE_SPOTS.buyer.x, z: STAGE_SPOTS.buyer.z });
    world.start('follow-smoke');
    expect(world.bbq.prompt()).toBeNull();
    world.start('pay-poncha');
    expect(world.bbq.prompt()).toBe(ponchaPrompt());
    world.player.riding = true;
    expect(world.bbq.prompt()).toBeNull();
    Object.assign(world.player, { riding: false, x: STAGE_SPOTS.ze.x - 6 });
    expect(world.bbq.prompt()).toBeNull();
    expect(world.bbq.update(0.1, true)).toBe(false);
    expect(world.paid).toEqual([]);
  });
});

describe("the barbecue's debug calls and actions", () => {
  it('meets Franchovy face to face and ends the smoke step; nothing on another step', () => {
    const world = bbqWorld();
    expect(world.bbq.debug.meet()).toBe(false);
    world.start('follow-smoke');
    expect(world.bbq.debug.meet()).toBe(true);
    const spot = STAGE_SPOTS.franchovy;
    const at = world.placed[0];
    expect(Math.hypot(at.x - spot.x, at.z - spot.z)).toBeCloseTo(2, 6);
    // On the side of the exit, where a player walking up stops.
    expect(at.x).toBeLessThan(spot.x);
    // Camera forward is (-sin yaw, -cos yaw): it points at him.
    const ahead = -Math.sin(at.yaw) * (spot.x - at.x) - Math.cos(at.yaw) * (spot.z - at.z);
    expect(ahead).toBeCloseTo(2, 6);
    expect(world.completed).toEqual(['follow-smoke']);
    expect(world.bbq.debug.poncha('sats')).toBe(false);
  });

  it('holds the tunnel cut 3 s in the black, and the whole cut ends inside the camara beat', () => {
    const world = bbqWorld();
    world.bbq.act('camara-cut');
    const shot: Week1Cut & { holdS?: number } = world.cuts[0];
    expect(shot.holdS).toBe(3);
    expect(cutFrame(CUT.fadeS + 2.95, shot.holdS)).toMatchObject({ black: 1, caption: true });
    // Fade out, the black, fade in: the smoke step starts on a clear screen.
    const camara = BEATS.find((beat) => beat.id === 'camara');
    expect(2 * CUT.fadeS + (shot.holdS ?? 0)).toBeLessThanOrEqual((camara?.endS ?? 0) - 0.5);
  });

  it('cuts to the taxi lane at eight for the evening, three skewers later', () => {
    const world = bbqWorld();
    expect(world.bbq.act('evening')).toBe(true);
    const home = OBJECTIVES.find((def) => def.id === 'taxi-home');
    expect(world.cuts).toEqual([
      { caption: 'Three skewers later', hours: home?.hours, ...home?.startAt },
    ]);
    expect(home?.hours).toBe(20);
  });

  it('sets the slip and the photo, toasts the flyer, and shows no grey man after it', () => {
    const world = bbqWorld();
    world.bbq.act('camara-cut');
    const grey = () => world.ctx.scene.getObjectByName('stage:grey-gentleman');
    expect(grey()).toBeDefined();
    expect([world.bbq.act('slip'), world.bbq.act('photo')]).toEqual([true, true]);
    expect(world.flags.list()).toEqual(['slip', 'photo']);
    expect(world.toasts).toEqual(['flyer']);
    // A reload at the grill: the photo is taken, nobody waits at the alley.
    const again = bbqWorld();
    again.flags.set('photo');
    again.start('pay-poncha');
    expect(again.ctx.scene.getObjectByName('stage:grey-gentleman')).toBeUndefined();
  });
});

describe('the slip shot', () => {
  it('films Franchovy from the player, not from the flat door, with the grey man in frame', () => {
    const at = STAGE_SPOTS.franchovy;
    const feet = { x: at.x, y: STAGE.deckY, z: at.z };
    // The Old Town flat's door, 3.7 km east: its rule is for flatmates in front of it.
    const door = { x: -0.5, z: 880, yaw: 0, distance: 2, y: 30 };
    // From the tunnel the player comes from the west: west-north-west to south-west of him.
    for (let ang = -1.6; ang <= -0.89; ang += 0.1) {
      for (const dist of [1.5, 2, 2.5, 3]) {
        const player = { x: at.x + Math.sin(ang) * dist, z: at.z + Math.cos(ang) * dist };
        const stage = { figure: () => feet, door, player };
        const pose = storyShot('franchovy', stage, SHOT);
        expect(pose).not.toBeNull();
        if (!pose) continue;
        const cam = new PerspectiveCamera(50, 16 / 9, 0.3, 1000);
        cam.position.set(pose.eye.x, pose.eye.y, pose.eye.z);
        cam.lookAt(pose.look.x, pose.look.y, pose.look.z);
        cam.updateMatrixWorld(true);
        const ndc = (x: number, y: number, z: number): Vector3 => {
          const v = new Vector3(x, y, z);
          expect(v.clone().applyMatrix4(cam.matrixWorldInverse).z).toBeLessThan(0);
          return v.project(cam);
        };
        const { grey } = STAGE_SPOTS;
        const head = ndc(grey.x, STAGE.deckY + 1.7, grey.z);
        expect(Math.abs(head.x)).toBeLessThan(0.85);
        expect(Math.abs(head.y)).toBeLessThan(0.85);
        expect(Math.abs(ndc(feet.x, feet.y + 1.5, feet.z).x)).toBeLessThan(0.85);
        // Where meet() puts the player, straight from the exit, his head clears both bodies.
        if (Math.abs(ang + 1.24) < 0.05 && dist === 2) {
          const off = (x: number, z: number): number =>
            Math.abs(head.x - ndc(x, STAGE.deckY + 1.6, z).x);
          expect(off(feet.x, feet.z)).toBeGreaterThan(0.15);
          expect(off(player.x, player.z)).toBeGreaterThan(0.15);
        }
      }
    }
  });
});

describe('the grey gentleman', () => {
  it('raises the viewfinder on cue, then plants one foot through each stride', () => {
    const scene = new Scene();
    const grey = createGreyGentleman(scene, {} as HTMLElement);
    open.push(grey);
    grey.show();
    const camera = scene.getObjectByName('press-camera')!;
    expect(camera.position.y).toBeLessThan(1.2);
    grey.aim(STAGE_SPOTS.franchovy);
    grey.update(0.7);
    expect(camera.position.y).toBeGreaterThan(1.28);
    expect(camera.position.y).toBeLessThan(1.48);
    grey.update(0.8);
    expect(camera.position.y).toBeCloseTo(1.57);
    expect(grey.photo()).toBe(true);
    grey.update(GREY.turnS + 1.2 / GREY.stepsPerS);
    expect(camera.position.y).toBeLessThan(1.2);
    const shoe = scene.getObjectByName('right-shoe')!;
    const planted = shoe.getWorldPosition(new Vector3());
    grey.update(0.3 / GREY.stepsPerS);
    expect(shoe.getWorldPosition(new Vector3()).distanceTo(planted)).toBeLessThan(0.001);
    expect(scene.getObjectByName('left-shoe')!.position.y).toBeGreaterThan(0.19);
    grey.hide();
    expect(scene.children).toHaveLength(0);
  });

  it('waits, photographs once, turns, walks off to the alley and fades out there', () => {
    const scene = new Scene();
    const grey = createGreyGentleman(scene, {} as HTMLElement);
    open.push(grey);
    const figure = () => scene.getObjectByName('stage:grey-gentleman') as Mesh | undefined;
    expect(grey.state).toBe('hidden');
    grey.show();
    const spot = STAGE_SPOTS.grey;
    expect(figure()?.position.toArray()).toEqual([spot.x, STAGE.deckY, spot.z]);
    expect(grey.photo()).toBe(true);
    expect(grey.photo()).toBe(false);
    grey.update(GREY.turnS * 0.9);
    expect(figure()?.position.x).toBe(spot.x);
    // 1.2 m of walking: north-west behind Franchovy, not yet fading.
    const walkS = 1.2 / GREY.paceMps;
    for (let t = 0; t < walkS - 0.05; t += 0.1) grey.update(0.1);
    expect(figure()?.position.x).toBeLessThan(spot.x - 0.8);
    expect(figure()?.position.z).toBeLessThan(spot.z - 0.5);
    const material = () => figure()?.material as MeshStandardMaterial;
    expect(material().opacity).toBe(1);
    // Into the alley, on the deck, fading over the last metres.
    for (let t = 0; t < (GREY_WAY_M - GREY.fadeM / 2) / GREY.paceMps - walkS; t += 0.1) {
      grey.update(0.1);
    }
    const near = figure()?.position;
    const mouth = STAGE_SPOTS.greyWay[1];
    expect(Math.hypot((near?.x ?? 0) - mouth.x, (near?.z ?? 0) - mouth.z)).toBeLessThan(GREY.fadeM);
    expect(near?.y).toBeCloseTo(STAGE.deckY, 1);
    expect(material().opacity).toBeGreaterThan(0);
    expect(material().opacity).toBeLessThan(1);
    for (let t = 0; t < GREY.fadeM / GREY.paceMps + 0.5; t += 0.1) grey.update(0.1);
    expect(grey.state).toBe('gone');
    expect(figure()).toBeUndefined();
    // Once gone he never comes back.
    grey.show();
    expect(figure()).toBeUndefined();
  });

  it('leaves the scene when hidden while waiting, and stands again on show', () => {
    const scene = new Scene();
    const grey = createGreyGentleman(scene, {} as HTMLElement);
    open.push(grey);
    grey.show();
    grey.hide();
    expect(scene.getObjectByName('stage:grey-gentleman')).toBeUndefined();
    grey.show();
    expect(grey.state).toBe('waiting');
    expect(scene.getObjectByName('stage:grey-gentleman')).toBeDefined();
  });
});
