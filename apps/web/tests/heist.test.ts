/**
 * The heist of week 1, Tuesday to Thursday (src/week1/heist, docs/W1-DEMO-SPEC.md rows 15 to
 * 21, section 3): 21 opens the crate and 06 is BrainOrb's decoy; the dial panel explains itself
 * before the first try; LGTM opens it after two wrong codes or a minute after the panel first
 * opened; a bica buys Shadrach's copy; the coffee rides in the cargo box or the nephew brings
 * it; the bank's ticket is free and its wait ends by itself within 20 s; the flags of 3.1 are
 * set; the rooms' encounters emit their events (the dawn board, the bank, Friday's bedside);
 * the stall and the crate stand until the evening cut that ends their day is over; no
 * player-visible text in interiors/ names Rudi; and the places stand on free ground of the
 * baked world.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Group, Scene } from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import { inspectEncounter, LEAVE_LABEL, LUNCH_MS } from '../src/interiors/encounters';
import { INTERIORS } from '../src/interiors/rooms';
import type { NpcInfo, NpcSystem } from '../src/npc/system';
import { OBJECTIVES } from '../src/objectives/data';
import { createStoryDirector } from '../src/objectives/director';
import type { PhysicsWorld } from '../src/physics/world';
import { markerGround } from '../src/player/shore';
import { parseHints } from '../src/ui/controls';
import { createWeek1, type Week1 } from '../src/week1';
import { onW1, w1Events } from '../src/week1/events';
import { createW1Flags, type W1Flag, type W1Flags } from '../src/week1/flags';
import { createHeist, type Heist } from '../src/week1/heist';
import { type Badge, createBadge, VENDOR_ART } from '../src/week1/heist/badge';
import { createBankCounter } from '../src/week1/heist/bank';
import type { CargoAnchor } from '../src/week1/heist/cargo';
import { dialResult, lgtmDue } from '../src/week1/heist/crate';
import { createDialView, type DialModel, type DialView } from '../src/week1/heist/dial';
import {
  BANK,
  BEDSIDE,
  CRATE,
  DAWN,
  MARKET,
  servingLine,
  SHIPPING,
  TUTOR,
  VENDOR,
} from '../src/week1/heist/lines.data';
import { createWalletState, swap } from '../src/wallet/logic';
import { BAG_DAYS } from '../src/week1/heist/market';
import { createDawnBoard, DAWN_CARDS } from '../src/week1/heist/notices';
import {
  CRATE_AT,
  DAWN_BRAINORB,
  MARKET_STALL,
  TOURIST_FLAGS,
  VENDOR_SPOT,
} from '../src/week1/heist/places';
import type { Week1Context, Week1Spot } from '../src/week1/types';
import { NPCS, W1_NPCS } from '../src/npc/data';
import { createFootprintIndex } from '../src/world/footprints';
import { gridFromWorld, heightAt, isWalkable } from '../src/world/heightfield';
import { placeMarker } from '../src/world/layers/landmarks/places';
import { applyLandmarkSites } from '../src/world/layers/landmarks/sites';
import { loadWorld } from '../src/world/load';
import { createPierIndex, planWorldPiers } from '../src/world/mesh/piers';
import { dirFetch, REAL_WORLD_DIR } from './helpers';

// The room's cards are drawn without their painted paper here: no art, no page.
vi.mock('../src/interiors/papers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/interiors/papers')>()),
  paintNoticeCard: () => {},
  paintRudiNote: () => {},
  stampRudiNote: () => {},
}));

const def = (id: string) => OBJECTIVES.find((entry) => entry.id === id);

/** A stand-in for a DOM element: children, text, attributes, connected through its root. */
class FakeNode {
  readonly children: FakeNode[] = [];
  parent: FakeNode | null = null;
  own = '';
  className = '';
  hidden = false;
  type = '';
  innerHTML = '';
  /** True only for a root that stands for the page. */
  root = false;
  onclick: (() => void) | null = null;
  readonly attrs = new Map<string, string>();
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly classes = new Set<string>();
  readonly classList = {
    toggle: (name: string, on?: boolean): boolean => {
      const add = on ?? !this.classes.has(name);
      if (add) this.classes.add(name);
      else this.classes.delete(name);
      return add;
    },
  };

  constructor(readonly tag: string) {}

  get textContent(): string {
    return this.own + this.children.map((child) => child.textContent).join('');
  }

  set textContent(text: string) {
    this.own = text;
    this.replaceChildren();
  }

  get childElementCount(): number {
    return this.children.filter((child) => child.tag !== '#text').length;
  }

  get isConnected(): boolean {
    for (let node: FakeNode | null = this; node; node = node.parent) if (node.root) return true;
    return false;
  }

  get parentElement(): FakeNode | null {
    return this.parent;
  }

  get lastElementChild(): FakeNode | null {
    return this.children.filter((child) => child.tag !== '#text').at(-1) ?? null;
  }

  /** How often this node was scrolled into view. */
  scrolled = 0;

  scrollIntoView(): void {
    this.scrolled += 1;
  }

  click(): void {
    this.onclick?.();
  }

  append(...items: (FakeNode | string)[]): void {
    for (const item of items) {
      const node = typeof item === 'string' ? Object.assign(new FakeNode('#text'), { own: item })
        : item;
      node.remove();
      node.parent = this;
      this.children.push(node);
    }
  }

  prepend(...items: (FakeNode | string)[]): void {
    const rest = this.children.splice(0);
    this.append(...items);
    this.children.push(...rest);
  }

  replaceChildren(...items: (FakeNode | string)[]): void {
    for (const child of this.children.splice(0)) child.parent = null;
    this.append(...items);
  }

  remove(): void {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }

  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  /** No HUD slots here: hudSlot() falls back to the node itself. */
  querySelector(): null {
    return null;
  }

  /** Every node below, depth first. */
  all(): FakeNode[] {
    return this.children.flatMap((child) => [child, ...child.all()]);
  }
}

/** document.createElement over FakeNode, for as long as a test runs. */
function fakePage(): void {
  vi.stubGlobal('document', { createElement: (tag: string) => new FakeNode(tag) });
}

/** A key press as the window hears it. */
function keydown(code: string): Event {
  return Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false });
}

/** A dial view that keeps what it was told to show. */
function recordingView(): DialView & { shown: DialModel[]; open: boolean } {
  const view = {
    shown: [] as DialModel[],
    open: false,
    show(model: DialModel): void {
      view.open = true;
      view.shown.push({ ...model });
    },
    hide(): void {
      view.open = false;
    },
    dispose(): void {},
  };
  return view;
}

const live: (() => void)[] = [];

afterEach(() => {
  for (const dispose of live.splice(0)) dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** BrainOrb as the NPC system lists him at the flat's table: the fields the heist reads. */
const AT_TABLE = {
  id: 'brainorb', x: 3.2, y: 42, z: 881.5, distance: 9, loaded: true, visible: true, facing: 1.2,
  line: null,
} satisfies Partial<NpcInfo>;

/** A physics world that only counts the fixed colliders the heist's props add and remove. */
function countingPhysics(): { physics: PhysicsWorld; colliders: Set<object> } {
  const colliders = new Set<object>();
  const desc = {
    setTranslation: () => desc,
    setRotation: () => desc,
    // The rental stand's counter at the Lido keeps out of the camera's rays.
    setCollisionGroups: () => desc,
  };
  const physics = {
    rapier: { ColliderDesc: { cuboid: () => desc } },
    world: {
      createCollider: () => {
        const collider = {};
        colliders.add(collider);
        return collider;
      },
      removeCollider: (collider: object) => colliders.delete(collider),
    },
  } as unknown as PhysicsWorld;
  return { physics, colliders };
}

/** The heist over recording ports; the story is a step id the test moves. */
function heist(
  options: {
    flags?: W1Flag[];
    physics?: PhysicsWorld;
    cargoAnchor?: CargoAnchor;
    flatDoor?: Week1Spot;
  } = {},
) {
  const log: string[] = [];
  const said: string[] = [];
  /** The face asked for beside each line shown, in order; null for a line without one. */
  const faces: (string | null)[] = [];
  const badge: Badge = {
    show: (face) => void faces.push(face),
    update: () => {},
    face: null,
    dispose: () => {},
  };
  const paid: [string, number][] = [];
  const completed: string[] = [];
  const scene = new Scene();
  const keys = new EventTarget();
  const view = recordingView();
  const listeners = new Set<(id: string) => void>();
  const story = { objective: null as string | null, day: 'tuesday', passed: new Set<string>() };
  const player = { x: 0, z: 0, riding: false };
  const flags: W1Flags = createW1Flags(null);
  for (const flag of options.flags ?? []) flags.set(flag);
  const npcs = {
    setHidden: (id: string, hidden: boolean) => (log.push(`hide ${id} ${hidden}`), true),
    moveTo: (id: string, x: number, z: number) => (log.push(`move ${id} ${x} ${z}`), true),
    home: (id: string) => (log.push(`home ${id}`), true),
    setLines: (id: string, lines: readonly string[]) => (log.push(`lines ${id} ${lines[0]}`), true),
    list: () => [AT_TABLE],
  } as unknown as NpcSystem;
  const ctx: Week1Context = {
    scene,
    container: {} as HTMLElement,
    heightAt: () => 0,
    physics: options.physics ?? ({} as PhysicsWorld),
    npcs,
    story: {
      objective: () => story.objective,
      complete(id: string): boolean {
        if (story.objective !== id) return false;
        completed.push(id);
        story.passed.add(id);
        story.objective = null;
        return true;
      },
      passed: (id) => story.passed.has(id),
      day: () => story.day,
      onStart(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    flags,
    wallet: {
      pay: (what, sats) => {
        paid.push([what, sats]);
        return 'paid';
      },
    },
    taxi: { know: () => {} },
    player: () => ({ ...player }),
    placePlayer: () => {},
    setTime: () => {},
    say: (speaker, text) => said.push(speaker ? `${speaker}: ${text}` : text),
    toast: () => {},
    award: () => false,
    enterInterior: () => false,
    cut: async () => {},
    events: w1Events,
    flatDoor: () => options.flatDoor ?? null,
    cargoAnchor: options.cargoAnchor,
  };
  const part: Heist = createHeist(ctx, { keys, dialView: view, badge });
  live.push(() => part.dispose());
  return {
    part,
    ctx,
    log,
    said,
    faces,
    paid,
    completed,
    flags,
    scene,
    story,
    view,
    start(id: string): void {
      story.objective = id;
      for (const listener of [...listeners]) listener(id);
    },
    at(x: number, z: number, riding = false): void {
      Object.assign(player, { x, z, riding });
    },
    /** Frames of dt seconds without E; the result of the last one. */
    run(seconds: number, dt = 0.1): boolean {
      let mine = false;
      for (let t = 0; t < seconds - 1e-9; t += dt) mine = part.update(dt, false);
      return mine;
    },
    /** One frame with E pressed. */
    e(): boolean {
      return part.update(0.1, true);
    },
    press(code: string): Event {
      const event = keydown(code);
      keys.dispatchEvent(event);
      return event;
    },
    type(...codes: string[]): void {
      for (const code of codes) keys.dispatchEvent(keydown(code));
    },
  };
}

/** A parked scooter as the vehicles add it to the scene: its seat and rear wheel nodes. */
function parkScooter(scene: Scene, x: number, z: number): Group {
  const scooter = new Group();
  scooter.name = 'scooter';
  scooter.position.set(x, 0, z);
  const seat = new Group();
  seat.name = 'seat';
  seat.position.set(0, 0.8, -0.1);
  const rear = new Group();
  rear.name = 'rear-wheel';
  rear.position.set(0, 0.25, -0.62);
  scooter.add(seat, rear);
  scene.add(scooter);
  return scooter;
}

/** Where E reaches the crate on a reload: the step's start. */
function crateStart(): { x: number; z: number; yaw: number } {
  const start = def('harbour-crate')?.startAt;
  if (!start) throw new Error('harbour-crate has no startAt');
  return start;
}

/** In front of the coffee counter, 1.2 m out on the street side. */
const AT_COUNTER = {
  x: MARKET_STALL.x + Math.sin(MARKET_STALL.facing) * 1.2,
  z: MARKET_STALL.z + Math.cos(MARKET_STALL.facing) * 1.2,
};

describe('the lock on the crate', () => {
  it('opens on the code of the shipping notice; BrainOrb’s hour is the decoy', () => {
    expect(SHIPPING.text).toContain(`Code ${CRATE.code}.`);
    expect([dialResult('21'), dialResult('06'), dialResult('13'), dialResult('2')]).toEqual([
      'open', 'decoy', 'wrong', 'short',
    ]);
  });

  it('calls LGTM after two wrong codes, or a minute after the panel first opened', () => {
    expect([lgtmDue(1, null), lgtmDue(2, null), lgtmDue(0, 59.9), lgtmDue(0, 60)]).toEqual([
      false, true, false, true,
    ]);
  });
});

describe('the dial panel', () => {
  it('explains itself before the first try: the how-to under the title, then the wheels', () => {
    fakePage();
    const container = new FakeNode('div');
    const view = createDialView(container as unknown as HTMLElement);
    view.show({ digits: '', note: '' });
    const texts = container.all().filter((node) => node.tag !== '#text').map((node) => node.own);
    expect(texts.indexOf(CRATE.howTo)).toBeGreaterThan(texts.indexOf(CRATE.title));
    const wheels = container.all().filter((node) => node.className === 'heist-dial-wheel');
    expect(wheels.map((wheel) => wheel.textContent)).toEqual(['·', '·']);
    expect(container.textContent).toContain('A bica for Shadrach');
    view.show({ digits: '2', note: CRATE.short });
    expect(wheels.map((wheel) => wheel.textContent)).toEqual(['2', '·']);
    expect(container.textContent).toContain(CRATE.short);
  });
});

describe('the crate on the mole', () => {
  it('opens with 21 after the decoy 06: Shadrach’s look, then KLACK and the step’s end', () => {
    const world = heist();
    world.start('harbour-crate');
    const start = crateStart();
    world.at(start.x, start.z);
    expect(world.part.prompt()).toBe(CRATE.prompt);
    expect(world.e()).toBe(true);
    expect(world.part.crate.state()).toMatchObject({ panel: true, fails: 0, digits: '' });
    // The shipping notice was not read: Shadrach points at the board.
    expect(world.said).toEqual([`SHADRACH: ${CRATE.unread}`]);
    expect(world.part.prompt()).toBeNull();
    world.type('Digit0', 'Digit6', 'KeyE');
    expect(world.said.at(-1)).toBe(`SHADRACH: ${CRATE.decoyLine}`);
    expect(world.part.crate.state()).toMatchObject({ phase: 'locked', fails: 1, digits: '' });
    world.type('Digit2', 'Digit1', 'KeyE');
    expect(world.part.crate.state()).toMatchObject({ phase: 'open', panel: false });
    expect(world.flags.list()).toEqual(['adapters', 'adapters-code']);
    world.run(20);
    expect(world.said.at(-1)).toBe(CRATE.open);
    expect(world.completed).toEqual(['harbour-crate']);
    expect(world.paid).toEqual([]);
  });

  it('lets LGTM try all hundred codes after two wrong ones', () => {
    const world = heist({ flags: ['shipping'] });
    world.start('harbour-crate');
    const start = crateStart();
    world.at(start.x, start.z);
    world.e();
    // The board was read: no nudge.
    expect(world.said).toEqual([]);
    world.type('Digit1', 'Digit3', 'KeyE');
    expect(world.part.crate.state().note).toBe(CRATE.wrong);
    world.type('Digit4', 'Digit2', 'KeyE');
    expect(world.said).toEqual([`LGTM: ${CRATE.lgtm}`]);
    world.run(20);
    expect(world.flags.list()).toEqual(['shipping', 'adapters', 'adapters-lgtm']);
    expect(world.completed).toEqual(['harbour-crate']);
  });

  it('lets LGTM in a minute after the panel first opened, and only at the crate', () => {
    const world = heist({ flags: ['shipping'] });
    world.start('harbour-crate');
    const start = crateStart();
    world.at(start.x, start.z);
    // Standing there without opening the panel starts no clock.
    world.run(120);
    expect(world.part.crate.state()).toMatchObject({ phase: 'locked', sinceOpenS: null });
    world.e();
    expect(world.press('Escape').defaultPrevented).toBe(true);
    expect(world.part.crate.state().panel).toBe(false);
    world.run(59);
    expect(world.said).toEqual([]);
    // Away from the crate when the minute is up: LGTM waits for the player to come back.
    world.at(CRATE_AT.x + 30, CRATE_AT.z);
    world.run(5);
    expect(world.part.crate.state().phase).toBe('locked');
    world.at(CRATE_AT.x + CRATE.lgtmNearM - 0.5, CRATE_AT.z);
    world.run(0.1);
    expect(world.said).toEqual([`LGTM: ${CRATE.lgtm}`]);
    world.run(20);
    expect(world.flags.has('adapters-lgtm')).toBe(true);
    expect(world.completed).toEqual(['harbour-crate']);
  });

  it('sells Shadrach’s copy of the notice for a bica, and the crate opens', () => {
    const world = heist({ flags: ['shipping'] });
    world.start('harbour-crate');
    const start = crateStart();
    world.at(start.x, start.z);
    world.e();
    world.press('KeyB');
    expect(world.paid).toEqual([['bica', 1000]]);
    expect(world.said).toEqual([`SHADRACH: ${CRATE.bica}`]);
    world.run(20);
    expect(world.said).toEqual([
      `SHADRACH: ${CRATE.bica}`,
      `SHADRACH: ${CRATE.bicaCode}`,
      CRATE.open,
    ]);
    expect(world.flags.list()).toEqual(['shipping', 'adapters', 'adapters-bica']);
    expect(world.completed).toEqual(['harbour-crate']);
  });

  it('holds the input while the panel is open; closed, the keys pass', () => {
    const world = heist();
    world.start('harbour-crate');
    const start = crateStart();
    world.at(start.x, start.z);
    expect(world.press('Digit2').defaultPrevented).toBe(false);
    world.e();
    expect(world.run(1)).toBe(true);
    expect(world.press('KeyW').defaultPrevented).toBe(true);
    world.press('Escape');
    expect(world.run(1)).toBe(false);
    expect(world.press('KeyW').defaultPrevented).toBe(false);
    // Riding, or too far: no prompt and no panel.
    world.at(start.x, start.z, true);
    expect([world.part.prompt(), world.e()]).toEqual([null, false]);
    world.at(CRATE_AT.x + CRATE.useM + 0.5, CRATE_AT.z);
    expect([world.part.prompt(), world.e()]).toEqual([null, false]);
  });

  it('answers the debug calls only while the crate is the step', () => {
    const world = heist();
    expect([world.part.debug.dial('21'), world.part.debug.bica()]).toEqual([false, false]);
    world.start('harbour-crate');
    expect(world.part.debug.dial('06')).toBe(true);
    expect(world.part.debug.dial('21')).toBe(true);
    expect(world.part.debug.dial('21')).toBe(false);
    world.run(20);
    expect(world.flags.list()).toEqual(['adapters', 'adapters-code']);
    expect(world.completed).toEqual(['harbour-crate']);
  });

  it('ends the step at once after a reload with the crate already open', () => {
    const world = heist({ flags: ['adapters', 'adapters-code'] });
    world.start('harbour-crate');
    world.run(0.1);
    expect(world.completed).toEqual(['harbour-crate']);
  });

  it('stands on the mole only while its step runs: no open crate waits there later', () => {
    const solid = countingPhysics();
    const world = heist({ physics: solid.physics });
    const crate = () => world.scene.getObjectByName('heist-crate');
    world.start('notices-0600');
    expect([crate(), solid.colliders.size]).toEqual([undefined, 0]);
    world.start('harbour-crate');
    expect(crate()?.position).toMatchObject({ x: CRATE_AT.x, z: CRATE_AT.z });
    expect(solid.colliders.size).toBe(1);
    world.part.debug.dial('21');
    world.run(20);
    expect(world.completed).toEqual(['harbour-crate']);
    // The beat after the step still shows it open, adapters and all.
    expect(crate()?.getObjectByName('crate-lid')?.rotation.x).toBeLessThan(-1);
    // The next step takes it away: not at its start, at the next frame.
    world.start('sleep-wed');
    expect([crate()?.name, solid.colliders.size]).toEqual(['heist-crate', 1]);
    world.run(0.1);
    expect([crate(), solid.colliders.size]).toEqual([undefined, 0]);
    // A jump back to the crate stands it again, open as its flag says.
    world.start('harbour-crate');
    expect(crate()?.getObjectByName('crate-lid')?.rotation.x).toBeLessThan(-1);
    expect(solid.colliders.size).toBe(1);
  });
});

describe('the coffee at the Market Hall', () => {
  it('runs the coffee mill on a sale and releases it with the stall', () => {
    const world = heist();
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.run(0.2);
    const wheel = world.scene.getObjectByName('coffee-flywheel')!;
    const drawer = world.scene.getObjectByName('ground-coffee')!;
    const closed = drawer.position.z;
    expect(wheel.rotation.z).toBe(0);
    world.e();
    world.press('Digit2');
    world.run(0.5);
    expect(wheel.rotation.z).toBeLessThan(-1);
    expect(drawer.position.z).toBe(closed);
    world.run(2.1);
    expect(drawer.position.z).toBeGreaterThan(closed + 0.1);
    const rest = wheel.rotation.z;
    world.run(0.4);
    expect(wheel.rotation.z).toBe(rest);
    world.start('sleep-tue');
    world.run(0.2);
    expect(world.scene.getObjectByName('coffee-flywheel')).toBeUndefined();
  });

  it('lets the nephew deliver when no scooter stands near: 2 for just the coffee', () => {
    const world = heist();
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.run(0.1);
    expect(world.log).toContain(`move coffee-vendor ${VENDOR_SPOT.x} ${VENDOR_SPOT.z}`);
    expect(world.log).toContain('hide coffee-vendor false');
    expect(world.part.prompt()).toBe(MARKET.prompt);
    expect(world.e()).toBe(true);
    expect(world.said).toEqual([`${VENDOR}: ${MARKET.tourists}`]);
    expect(world.part.prompt()).toBe(MARKET.choice);
    expect(world.press('Digit2').defaultPrevented).toBe(true);
    expect(world.paid).toEqual([['coffee', 10000]]);
    expect(world.flags.list()).toEqual(['coffee', 'coffee-nephew']);
    world.run(20);
    expect(world.said).toEqual([`${VENDOR}: ${MARKET.tourists}`, `${VENDOR}: ${MARKET.nephew}`]);
    // No fob, no warmth: he sells, and his face stays unimpressed.
    expect(world.faces).toEqual([VENDOR_ART.unimpressed, VENDOR_ART.unimpressed]);
    expect(world.completed).toEqual(['market-coffee']);
    // The next step hides the vendor this part showed: not at its start, at the next frame.
    world.start('sleep-tue');
    expect(world.log.at(-1)).toBe('hide coffee-vendor false');
    world.run(0.1);
    expect(world.log.at(-1)).toBe('hide coffee-vendor true');
  });

  it('puts the bag in the cargo box of the scooter parked nearby, for the one with the fob', () => {
    const world = heist();
    const scooter = parkScooter(world.scene, AT_COUNTER.x + 6, AT_COUNTER.z);
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.e();
    world.e();
    expect(world.flags.list()).toEqual(['coffee', 'coffee-box']);
    const rack = scooter.getObjectByName('cargo-rack');
    expect(rack?.getObjectByName('heist-top-box')).toBeDefined();
    expect(rack?.getObjectByName('heist-coffee-bag')).toBeDefined();
    world.run(20);
    expect(world.said).toEqual([
      `${VENDOR}: ${MARKET.tourists}`,
      `${VENDOR}: ${MARKET.fob}`,
      `${VENDOR}: ${MARKET.box}`,
      MARKET.hint,
    ]);
    // The fob turns his face; the caption has none.
    expect(world.faces).toEqual([
      VENDOR_ART.unimpressed,
      VENDOR_ART.approving,
      VENDOR_ART.approving,
      null,
    ]);
    expect(world.completed).toEqual(['market-coffee']);
    // It rides through Friday, then it is in the machine.
    for (const day of BAG_DAYS) {
      world.story.day = day;
      world.run(0.1);
      expect(rack?.getObjectByName('heist-coffee-bag')).toBeDefined();
    }
    world.story.passed.add('week-end');
    world.run(0.1);
    expect(scooter.getObjectByName('heist-coffee-bag')).toBeUndefined();
  });

  it('brings the bag home each morning: onto the scooter at the flat door', () => {
    const door = { x: 40, z: 60, yaw: 0 };
    const world = heist({ flatDoor: door });
    const market = parkScooter(world.scene, AT_COUNTER.x + 6, AT_COUNTER.z);
    const home = parkScooter(world.scene, door.x + 2.7, door.z);
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.e();
    world.e();
    const riding = () => [market, home].map((scooter) => [
      scooter.getObjectByName('heist-coffee-bag') !== undefined,
      scooter.getObjectByName('heist-top-box') !== undefined,
    ]);
    // The day of the sale it rides where it was sold, though a scooter waits at the door.
    world.run(20);
    expect(riding()).toEqual([[true, true], [false, false]]);
    // Each morning it waits on the scooter the flat parked at its door, box and all.
    for (const day of BAG_DAYS.slice(1)) {
      world.story.day = day;
      world.run(0.1);
      expect(riding()).toEqual([[false, false], [true, true]]);
    }
    let bags = 0;
    world.scene.traverse((node) => void (bags += node.name === 'heist-coffee-bag' ? 1 : 0));
    expect(bags).toBe(1);
  });

  it('keeps the bag where it rides on a morning without a scooter at the flat door', () => {
    const world = heist({ flatDoor: { x: 40, z: 60, yaw: 0 } });
    const market = parkScooter(world.scene, AT_COUNTER.x + 6, AT_COUNTER.z);
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.e();
    world.e();
    world.run(20);
    const bag = market.getObjectByName('heist-coffee-bag');
    world.story.day = 'wednesday';
    world.run(1);
    expect(market.getObjectByName('heist-coffee-bag')).toBe(bag);
  });

  it('lets the bag ride where the vehicles say: on the trailer’s bed, without a top box', () => {
    const bed = new Group();
    bed.name = 'cargo-trailer';
    const reach: number[] = [];
    const world = heist({ cargoAnchor: (_x, _z, maxM) => (reach.push(maxM), bed) });
    // A scooter of the scene is not asked: only the vehicles know which one tows the trailer.
    parkScooter(world.scene, AT_COUNTER.x + 3, AT_COUNTER.z);
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.e();
    world.e();
    expect(world.flags.list()).toEqual(['coffee', 'coffee-box']);
    expect(bed.getObjectByName('heist-coffee-bag')).toBeDefined();
    expect(bed.getObjectByName('heist-top-box')).toBeUndefined();
    expect(world.scene.getObjectByName('cargo-rack')).toBeUndefined();
    expect(new Set(reach)).toEqual(new Set([MARKET.boxM]));
  });

  it('closes the vendor’s question when the player walks off', () => {
    const world = heist();
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.e();
    world.at(MARKET_STALL.x + MARKET.leaveM + 1, MARKET_STALL.z);
    world.run(0.1);
    expect(world.press('Digit2').defaultPrevented).toBe(false);
    expect(world.flags.list()).toEqual([]);
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    expect(world.part.prompt()).toBe(MARKET.prompt);
  });

  it('takes 1 at the vendor’s question for the fob, as E does', () => {
    const world = heist();
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.e();
    expect(parseHints(MARKET.choice).map((hint) => hint.key)).toEqual(['1 / E', '2', '3']);
    expect(world.press('Digit1').defaultPrevented).toBe(true);
    expect(world.flags.list()).toEqual(['coffee', 'coffee-nephew']);
    world.run(20);
    expect(world.said).toEqual([
      `${VENDOR}: ${MARKET.tourists}`,
      `${VENDOR}: ${MARKET.fob}`,
      `${VENDOR}: ${MARKET.nephew}`,
    ]);
    expect(world.faces).toEqual([
      VENDOR_ART.unimpressed,
      VENDOR_ART.approving,
      VENDOR_ART.approving,
    ]);
    expect(world.completed).toEqual(['market-coffee']);
  });

  it('charges one combined order only on the optional third basket', () => {
    const world = heist();
    world.start('market-coffee');
    world.at(AT_COUNTER.x, AT_COUNTER.z);
    world.e();
    expect(world.part.prompt()).toContain('11,000 sats');
    expect(world.press('Digit3').defaultPrevented).toBe(true);
    world.press('Digit3');
    expect(world.paid).toEqual([['coffee + Ofen', 11_000]]);
    expect(world.flags.has('ofen')).toBe(true);
    expect(world.flags.has('coffee-nephew')).toBe(true);
    expect(world.said.at(-1)).toContain('Ofen');
    world.run(20);
    expect(world.completed).toEqual(['market-coffee']);
  });

  it('sells from the debug API; a bag for the box waits for the first scooter near', () => {
    const world = heist();
    expect(world.part.debug.buyCoffee()).toBe(false);
    world.start('market-coffee');
    expect(world.part.debug.buyCoffee({ fob: true, box: true })).toBe(true);
    expect(world.part.debug.buyCoffee()).toBe(false);
    expect(world.flags.list()).toEqual(['coffee', 'coffee-box']);
    world.run(20);
    expect(world.completed).toEqual(['market-coffee']);
    const scooter = parkScooter(world.scene, 3, 4);
    world.story.day = 'wednesday';
    world.run(1);
    expect(scooter.getObjectByName('heist-coffee-bag')).toBeDefined();
  });

  it('ends the step at once after a reload with the coffee bought', () => {
    const world = heist({ flags: ['coffee', 'coffee-nephew'] });
    world.start('market-coffee');
    world.run(0.1);
    expect(world.completed).toEqual(['market-coffee']);
    expect(world.paid).toEqual([]);
  });

  it('stands the counter and the tourists’ flags only while the coffee is the step', () => {
    const solid = countingPhysics();
    const world = heist({ physics: solid.physics });
    const standing = () => ['heist-coffee-stall', 'heist-tourist-flags']
      .map((name) => world.scene.getObjectByName(name)?.position.x ?? null);
    expect([standing(), solid.colliders.size]).toEqual([[null, null], 0]);
    world.start('market-coffee');
    expect([standing(), solid.colliders.size]).toEqual([[MARKET_STALL.x, TOURIST_FLAGS.x], 1]);
    // Another start of the step (a jump, a reload) stands no second stall.
    world.start('market-coffee');
    world.run(0.1);
    expect(world.scene.children.filter((node) => node.name === 'heist-coffee-stall'))
      .toHaveLength(1);
    expect(solid.colliders.size).toBe(1);
    // The next step takes them away: not at its start, at the next frame.
    world.start('sleep-tue');
    expect([standing(), solid.colliders.size]).toEqual([[MARKET_STALL.x, TOURIST_FLAGS.x], 1]);
    world.run(0.1);
    expect([standing(), solid.colliders.size]).toEqual([[null, null], 0]);
  });
});

describe('the props under the evening cut', () => {
  /** In front of the flat door, where the evening cut lands. */
  const DOOR = { x: 1, z: 885, yaw: Math.PI };
  /** Where the player stands for the story; nothing here depends on it. */
  const STANDING = { x: 0, z: 0, speed: 0, riding: false };

  /** The two stops whose props stand where the evening cut starts: the stall and the crate. */
  const STOPS = [
    {
      step: 'market-coffee',
      next: 'sleep-tue',
      props: ['heist-coffee-stall', 'heist-tourist-flags'],
      vendor: true,
    },
    { step: 'harbour-crate', next: 'sleep-wed', props: ['heist-crate'], vendor: false },
  ] as const;
  type Stop = (typeof STOPS)[number];

  /**
   * The heist inside the week's hub over a real story director, frame by frame as game.ts runs
   * them: the story, then the hub, which plays the evening cut and runs no part under it.
   */
  function storyHub() {
    const solid = countingPhysics();
    const scene = new Scene();
    const log: string[] = [];
    const blacks: number[] = [];
    let late: Week1 | null = null;
    const director = createStoryDirector({
      npcs: { setHidden: () => true, moveTo: () => true, home: () => true, position: () => null },
      ui: { say: () => {}, toast: () => {}, setCompact: () => {} },
      arrivalOf: () => null,
      spot: () => null,
      dropPassenger: () => null,
      door: { spot: { ...DOOR, distance: 5 }, open: () => {} },
      beacon: { show: () => {}, hide: () => {} },
      suppressLabels: () => {},
      load: () => 'go-to-cowork',
      save: () => {},
      act: (action) => void late?.act(action),
    });
    const npcs = {
      setHidden: (id: string, hidden: boolean) => (log.push(`hide ${id} ${hidden}`), true),
      moveTo: (id: string) => (log.push(`move ${id}`), true),
      home: (id: string) => (log.push(`home ${id}`), true),
      setLines: () => true,
      list: () => [],
    } as unknown as NpcSystem;
    const hub = createWeek1(
      {
        scene,
        container: {} as HTMLElement,
        heightAt: () => 0,
        physics: solid.physics,
        npcs,
        story: {
          objective: () => director.objective()?.id ?? null,
          complete: (id) => director.complete(id),
          passed: (id) => director.passed(id),
          day: () => director.day(),
          onStart: (listener) => director.onStart(listener),
        },
        flags: createW1Flags(null),
        wallet: { pay: () => 'paid' },
        taxi: { know: () => {} },
        player: () => ({ x: STANDING.x, z: STANDING.z, riding: false }),
        placePlayer: () => {},
        setTime: () => {},
        say: () => {},
        toast: () => {},
        award: () => false,
        enterInterior: () => false,
        flatDoor: () => DOOR,
      },
      {
        arrive: () => {},
        help: () => {},
        scripted: () => director.scripted(),
        screen: { setBlack: (black) => void blacks.push(black), setCaption: () => {} },
        keys: null,
      },
    );
    late = hub;
    live.push(() => hub.dispose());
    // As the game boots: the story finds its saved step before anything jumps.
    for (let t = 0; t < 1; t += 0.1) director.update(0.1, STANDING, false);
    // What stands for good from boot (the Walk's tunnel head wall): not the stop's.
    const fixed = solid.colliders.size;

    /** One frame of dt seconds without E. */
    function frame(dt = 0.1): void {
      director.update(dt, STANDING, false);
      hub.update(dt, false, false);
    }
    /** What stands of a stop now: its props in the scene, its solid boxes, its vendor shown. */
    function stands(stop: Stop): { props: boolean; colliders: number; vendor: boolean } {
      const vendor = log.filter((entry) => entry.startsWith('hide coffee-vendor')).at(-1);
      return {
        props: stop.props.every((name) => scene.getObjectByName(name) !== undefined),
        colliders: solid.colliders.size - fixed,
        vendor: stop.vendor && vendor === 'hide coffee-vendor false',
      };
    }
    return {
      director,
      hub,
      blacks,
      frame,
      stands,
      /** The stop's step started and staged, then done: its beat plays. */
      reach(stop: Stop): void {
        expect(director.jump(stop.step)).toBe(true);
        frame();
        expect(stands(stop)).toEqual({ props: true, colliders: 1, vendor: stop.vendor });
        expect(director.complete(stop.step)).toBe(true);
      },
      /** What stood, and how dark the screen was, the moment the stop's next step started. */
      atNext(stop: Stop): (ReturnType<typeof stands> & { black: number })[] {
        const seen: (ReturnType<typeof stands> & { black: number })[] = [];
        // This listener comes after the heist's own: the hub subscribed it first.
        director.onStart((id) => {
          if (id === stop.next) seen.push({ ...stands(stop), black: blacks.at(-1) ?? 0 });
        });
        return seen;
      },
      /** Frames until the cut is over; true if the stop stood after every one of them. */
      throughCut(stop: Stop): boolean {
        let stood = true;
        for (let i = 0; i < 100 && hub.debug.state().cutting; i += 1) {
          frame();
          const now = stands(stop);
          stood &&= now.props && now.colliders === 1 && now.vendor === stop.vendor;
        }
        return stood && !hub.debug.state().cutting;
      },
    };
  }

  it('stand while the cut of their beat fades out, and go once the island runs again', () => {
    for (const stop of STOPS) {
      const world = storyHub();
      const seen = world.atNext(stop);
      world.reach(stop);
      for (let i = 0; i < 100 && seen.length === 0; i += 1) world.frame();
      // The next step starts with the screen not yet black: the props were still in view.
      expect(seen).toHaveLength(1);
      expect(seen[0]).toMatchObject({ props: true, colliders: 1, vendor: stop.vendor });
      expect(seen[0].black).toBeGreaterThan(0);
      expect(seen[0].black).toBeLessThan(1);
      expect(world.hub.debug.state().cutting).toBe(true);
      expect(world.throughCut(stop)).toBe(true);
      expect(Math.max(...world.blacks)).toBe(1);
      // The first frame after the cut, at the flat door: the props are gone.
      world.frame();
      expect(world.stands(stop)).toEqual({ props: false, colliders: 0, vendor: false });
    }
  });

  it('stand under the cut that Space starts by skipping their beat, with the screen clear', () => {
    for (const stop of STOPS) {
      const world = storyHub();
      const seen = world.atNext(stop);
      world.reach(stop);
      for (let t = 0; t < 1; t += 0.1) world.frame();
      expect(world.hub.debug.state().cutting).toBe(false);
      // Space as objectives/index.ts hears it: the rest of the beat at once, the cut and the
      // next step in one call, before the hub's next frame.
      expect(world.director.skipBeat()).toBe(true);
      expect(world.director.objective()?.id).toBe(stop.next);
      expect(seen).toEqual([{ props: true, colliders: 1, vendor: stop.vendor, black: 0 }]);
      expect(world.throughCut(stop)).toBe(true);
      world.frame();
      expect(world.stands(stop)).toEqual({ props: false, colliders: 0, vendor: false });
    }
  });
});

describe('the vendor’s face beside his lines', () => {
  /** A badge over a HUD container that stands for the page; its pictures load on call. */
  function page() {
    fakePage();
    const container = Object.assign(new FakeNode('div'), { root: true });
    const loading = new Map<string, (url: string) => void>();
    const badge = createBadge(container as unknown as HTMLElement, (face, apply) => {
      loading.set(face, apply);
    });
    live.push(() => badge.dispose());
    const image = () => container.all().find((node) => node.className === 'heist-badge');
    return { loading, badge, image };
  }

  it('shows a face once its picture has loaded, for as long as its line shows', () => {
    const { loading, badge, image } = page();
    badge.show(VENDOR_ART.unimpressed, 3);
    // Until it has loaded, the subtitle's name plate stands alone.
    expect([image(), badge.face]).toEqual([undefined, VENDOR_ART.unimpressed]);
    loading.get(VENDOR_ART.unimpressed)?.('u/unimpressed.webp');
    expect(image()).toMatchObject({ src: 'u/unimpressed.webp', hidden: false, alt: '' });
    badge.update(2.9);
    expect(image()?.hidden).toBe(false);
    badge.update(0.2);
    expect([image()?.hidden, badge.face]).toEqual([true, null]);
  });

  it('goes with a line without a face, and a late picture never lands beside another line', () => {
    const { loading, badge, image } = page();
    badge.show(VENDOR_ART.approving, 3);
    badge.show(null, 3);
    loading.get(VENDOR_ART.approving)?.('u/approving.webp');
    expect(image()).toBeUndefined();
    // Loaded once, the face shows at once the next time.
    badge.show(VENDOR_ART.approving, 3);
    expect(image()).toMatchObject({ src: 'u/approving.webp', hidden: false });
    badge.dispose();
    expect(image()).toBeUndefined();
  });
});

describe('the notice board at 06:00', () => {
  it('finds a forgery once, by the seal or by LGTM, and reads the shipping notice', () => {
    const events: [string, unknown][] = [];
    const emit = (event: string, data?: unknown) => events.push([event, data]);
    const board = createDawnBoard(emit);
    expect(DAWN_CARDS.map((card) => card.id)).toEqual(['gigi', 'brainorb', 'replacement',
      'shipping']);
    expect(board.seal(0)).toEqual([expect.stringContaining('matches these words')]);
    expect(events).toEqual([]);
    expect(board.seal(1)).toEqual(['Different key. BrainOrb signed this notice.']);
    board.seal(2);
    expect(board.seal(3)).toEqual([SHIPPING.seal]);
    board.compare(3);
    expect(events).toEqual([['notice-checked', { lgtm: false }], ['shipping-read', undefined]]);
    expect(board.wait()).toEqual([]);
    // Two name checks, and LGTM checks the seals.
    const lazy: [string, unknown][] = [];
    const second = createDawnBoard((event, data) => lazy.push([event, data]));
    expect(second.compare(0)).toHaveLength(1);
    expect(second.compare(1).at(-1)).toBe(DAWN.lgtm);
    expect(lazy).toEqual([['notice-checked', { lgtm: true }]]);
    // A minute at the board, and LGTM does the same.
    const idle: [string, unknown][] = [];
    expect(createDawnBoard((event, data) => idle.push([event, data])).wait()).toEqual([DAWN.lgtm]);
    expect(idle).toEqual([['notice-checked', { lgtm: true }]]);
  });

  it('ends the step once the room is closed, with BrainOrb at the door until the evening', () => {
    const world = heist();
    world.story.day = 'wednesday';
    world.start('notices-0600');
    world.run(0.1);
    expect(world.log).toEqual([
      `move brainorb ${DAWN_BRAINORB.x} ${DAWN_BRAINORB.z}`,
      'hide brainorb false',
      `lines brainorb ${DAWN.brainorb[0]}`,
    ]);
    createDawnBoard().seal(2);
    expect(world.flags.list()).toEqual(['notice']);
    world.run(0.1);
    expect(world.completed).toEqual(['notices-0600']);
    world.start('harbour-crate');
    expect(world.log).toHaveLength(3);
    world.start('sleep-wed');
    const lines = NPCS.find((npc) => npc.id === 'brainorb')?.lines;
    expect(world.log.slice(3)).toEqual([
      `move brainorb ${AT_TABLE.x} ${AT_TABLE.z}`,
      `lines brainorb ${lines?.[0]}`,
    ]);
  });

  it('sets notice-lgtm when LGTM found it, and shipping for the read notice', () => {
    const world = heist();
    world.start('notices-0600');
    createDawnBoard().wait();
    createDawnBoard().compare(3);
    expect(world.flags.list()).toEqual(['notice-lgtm', 'shipping']);
  });

  it('checks a seal from the debug API only while the board is the step', () => {
    const world = heist();
    expect(world.part.debug.notice('brainorb')).toBe(false);
    world.start('notices-0600');
    expect(world.part.debug.notice('gigi')).toBe(true);
    expect(world.flags.list()).toEqual([]);
    expect(world.part.debug.notice('shipping')).toBe(true);
    expect(world.part.debug.notice('replacement')).toBe(true);
    expect(world.flags.list()).toEqual(['shipping', 'notice']);
    world.run(0.1);
    expect(world.completed).toEqual(['notices-0600']);
  });
});

describe('the dawn courtyard’s encounter', () => {
  /** The board station drawn into a connected host; its buttons by label. */
  function openBoard() {
    fakePage();
    const host = Object.assign(new FakeNode('div'), { root: true });
    inspectEncounter(host as unknown as HTMLElement, 'dawn-courtyard', 1, () => {});
    const cards = host.children.filter((node) => node.tag === 'article');
    const button = (card: number, label: string): FakeNode => {
      const found = cards[card]?.all().find((node) => node.tag === 'button' &&
        node.textContent.startsWith(label));
      if (!found) throw new Error(`no button "${label}" on card ${card}`);
      return found;
    };
    const message = host.children.at(-1);
    return { host, cards, button, message };
  }

  it('hangs four cards and emits what the visitor finds', () => {
    vi.useFakeTimers();
    const events: [string, unknown][] = [];
    const offs = ['notice-checked', 'shipping-read'].map((event) =>
      onW1(event, (data) => events.push([event, data])));
    live.push(() => offs.forEach((off) => off()));
    const { cards, button, message } = openBoard();
    expect(cards.map((card) => card.children[0]?.textContent)).toEqual(
      DAWN_CARDS.map((card) => card.label));
    expect(cards[3]?.textContent).toContain(SHIPPING.text);
    button(1, 'Check').onclick?.();
    expect(message?.textContent).toBe('Different key. BrainOrb signed this notice.');
    // Under the card that was checked, in view: not below three more tall cards.
    expect(message?.parent).toBe(cards[1]);
    expect(message?.scrolled).toBe(1);
    button(3, 'Compare').onclick?.();
    expect(message?.textContent).toBe(SHIPPING.compare);
    expect(message?.parent).toBe(cards[3]);
    expect(events).toEqual([['notice-checked', { lgtm: false }], ['shipping-read', undefined]]);
  });

  it('offers a direct return to BrainOrb only after a forged seal is found', () => {
    vi.useFakeTimers();
    const room = openRoom('dawn-courtyard', 1);
    const check = (index: number) => room.cards()[index].all().find((node) =>
      node.tag === 'button' && node.textContent.startsWith('Check'))?.click();
    check(0);
    expect(room.cards()[0].dataset.seal).toBe('valid');
    expect(room.has('Back to BrainOrb')).toBe(false);
    check(2);
    expect(room.cards()[2].dataset.seal).toBe('invalid');
    room.button('Back to BrainOrb').click();
    expect(room.left()).toBe(1);
  });

  it('lets LGTM check the seals after a minute at the board, not after the visitor left', () => {
    vi.useFakeTimers();
    const events: unknown[] = [];
    const off = onW1('notice-checked', (data) => events.push(data));
    live.push(off);
    const { message } = openBoard();
    vi.advanceTimersByTime(59_000);
    expect(events).toEqual([]);
    vi.advanceTimersByTime(1_000);
    expect(events).toEqual([{ lgtm: true }]);
    expect(message?.textContent).toBe(DAWN.lgtm);
    expect(message?.scrolled).toBe(1);
    // The board left before the minute (another station, or out of the room): no LGTM.
    const left = openBoard();
    left.host.replaceChildren();
    vi.advanceTimersByTime(60_000);
    expect(events).toHaveLength(1);
  });
});

/** Every event of the week this test hears, with its data, in order. */
function hear(...events: string[]): [string, unknown][] {
  const heard: [string, unknown][] = [];
  const offs = events.map((event) => onW1(event, (data) => heard.push([event, data])));
  live.push(() => offs.forEach((off) => off()));
  return heard;
}

/**
 * A room as interiors/index.ts lays it out, on a connected page: the encounter host and,
 * beside it, the room's own way out, which takes the room off the page as it closes.
 */
function openRoom(id: string, station: number) {
  fakePage();
  const page = Object.assign(new FakeNode('body'), { root: true });
  const room = new FakeNode('section');
  const host = new FakeNode('div');
  const leave = Object.assign(new FakeNode('button'), { own: LEAVE_LABEL });
  let left = 0;
  leave.onclick = () => {
    left += 1;
    room.remove();
  };
  room.append(host, leave);
  page.append(room);
  const show = (at: number): void =>
    inspectEncounter(host as unknown as HTMLElement, id, at, () => {});
  show(station);
  const button = (label: string): FakeNode => {
    const found = host.all().find((node) => node.tag === 'button' &&
      node.textContent.startsWith(label));
    if (!found) throw new Error(`no button "${label}"`);
    return found;
  };
  const has = (label: string): boolean => host.all().some((node) => node.tag === 'button' &&
    node.textContent.startsWith(label));
  const cards = (): FakeNode[] => host.children.filter((node) => node.tag === 'article');
  /** The encounter's line, wherever it stands: at the end, or under the paper checked. */
  const line = (): FakeNode | undefined => host.all().find((node) =>
    node.attrs.get('aria-live') === 'polite');
  const message = (): string => line()?.textContent ?? '';
  const screen = (): string =>
    host.all().find((node) => node.className === 'heist-bank-display')?.textContent ?? '';
  /** The player's own way out, by the room's button. */
  const exit = (): void => leave.click();
  return { host, room, show, button, has, cards, line, message, screen, exit, left: () => left };
}

describe('the bank’s counter', () => {
  it('prints 9999 for free, moves the display and ends the wait itself at 20 s', () => {
    const events: [string, unknown][] = [];
    const counter = createBankCounter({ emit: (event, data) => events.push([event, data]) });
    expect(counter.phase).toBe('machine');
    expect(counter.take()).toEqual([BANK.free]);
    expect(counter.take()).toBeNull();
    expect(events).toEqual([['ticket-taken', { photo: false }]]);
    expect(counter.display()).toBe('Now serving: 0001. Your number: 9999.');
    expect(counter.tick(BANK.tickS - 0.5)).toBe(false);
    expect(counter.tick(0.5)).toBe(true);
    expect(counter.display()).toBe(servingLine(2));
    for (let i = 0; i < 1000 && counter.phase === 'waiting'; i++) counter.tick(0.1);
    expect(counter.waitedS).toBe(BANK.waitS);
    expect(counter).toMatchObject({ phase: 'gone', waited: true });
    expect(counter.display()).toBe(BANK.closed);
    expect(events.at(-1)).toEqual(['bank-left', { waited: true }]);
    expect(counter.leave()).toBe(false);
    expect(events).toHaveLength(2);
  });

  it('lets the player keep the ticket and go at any time, with Monday’s photo on file', () => {
    const events: [string, unknown][] = [];
    const counter = createBankCounter({
      emit: (event, data) => events.push([event, data]),
      photo: () => true,
    });
    expect(counter.leave()).toBe(false);
    expect(counter.take()).toEqual([BANK.free, BANK.photo]);
    counter.tick(3);
    expect(counter.leave()).toBe(true);
    expect(counter.tick(30)).toBe(false);
    expect(events).toEqual([['ticket-taken', { photo: true }], ['bank-left', { waited: false }]]);
  });

  it('prints the number that Friday’s lock-in room reads off the ticket', async () => {
    const { T } = await import('../src/lockin/rooms/w1');
    expect(T.ticket.text).toContain(String(BANK.number));
  });
});

describe('the ticket at FIAT LUX', () => {
  it('takes a number for free; the wait ends by itself within 20 s, then the lunch', () => {
    const world = heist();
    world.story.day = 'thursday';
    world.start('bank-ticket');
    expect(world.part.debug.takeNumber()).toBe(true);
    expect(world.part.debug.takeNumber()).toBe(false);
    expect(world.flags.list()).toEqual(['ticket']);
    world.run(BANK.waitS - 0.5);
    expect(world.part.bank.state()).toMatchObject({ phase: 'waiting', serving: 4, left: null });
    expect(world.completed).toEqual([]);
    world.run(0.6);
    expect(world.part.bank.state()).toMatchObject({ phase: 'gone', left: { waited: true } });
    world.run(10);
    expect(world.said).toEqual([`BANK: ${BANK.free}`, `BANK: ${BANK.lunch}`]);
    expect(world.completed).toEqual(['bank-ticket']);
    // Nobody pays: no card in the game, and the ticket costs no sats.
    expect(world.paid).toEqual([]);
  });

  it('keeps the ticket and goes: the step ends without the wait', () => {
    const world = heist();
    world.start('bank-ticket');
    expect(world.part.debug.leave()).toBe(false);
    world.part.debug.takeNumber();
    world.run(2);
    expect(world.part.debug.leave()).toBe(true);
    expect(world.part.debug.leave()).toBe(false);
    world.run(5);
    expect(world.said).toEqual([`BANK: ${BANK.free}`]);
    expect(world.completed).toEqual(['bank-ticket']);
    expect(world.part.debug.takeNumber()).toBe(false);
    expect(world.paid).toEqual([]);
  });

  it('shows Monday’s photo on file and marks it for the end card', () => {
    const world = heist({ flags: ['photo'] });
    world.start('bank-ticket');
    world.part.debug.takeNumber();
    world.part.debug.leave();
    world.run(10);
    expect(world.said).toEqual([`BANK: ${BANK.free}`, `BANK: ${BANK.photo}`]);
    expect(world.flags.list()).toEqual(['photo', 'ticket', 'ticket-photo']);
    expect(world.completed).toEqual(['bank-ticket']);
  });

  it('answers the debug calls only while the bank is the step', () => {
    const world = heist();
    expect([world.part.debug.takeNumber(), world.part.debug.leave()]).toEqual([false, false]);
    world.start('sleep-thu');
    expect(world.part.debug.takeNumber()).toBe(false);
    expect(world.flags.list()).toEqual([]);
  });

  it('ends the step at once after a reload with the ticket in hand', () => {
    const world = heist({ flags: ['ticket'] });
    world.start('bank-ticket');
    world.run(0.1);
    expect(world.completed).toEqual(['bank-ticket']);
    expect(world.said).toEqual([]);
  });

  it('hears the room: its ticket sets the flags, and the step ends once the island runs', () => {
    const world = heist();
    world.start('bank-ticket');
    const room = openRoom('fiat-bank', 0);
    room.button(BANK.take).click();
    expect(world.flags.list()).toEqual(['ticket']);
    room.button(BANK.keep).click();
    expect(room.left()).toBe(1);
    // The island stood still while the room was open; its first frame ends the step.
    expect(world.completed).toEqual([]);
    world.run(0.1);
    expect(world.completed).toEqual(['bank-ticket']);
    expect(world.said).toEqual([]);
  });
});

describe('the FIAT LUX room’s encounter', () => {
  it('quotes fees before the ticket, accepts a decline and never charges twice', () => {
    vi.useFakeTimers();
    const world = heist();
    const purchase = vi.fn(() => swap(createWalletState(), 100, 'thursday', 'phone').receipt);
    world.ctx.wallet.exchange = purchase;
    world.start('bank-ticket');
    const room = openRoom('fiat-bank', 0);
    expect(room.host.textContent).toContain('Let there be light');
    room.button(TUTOR.why).click();
    expect(room.message()).toContain('Lightning');
    room.button(TUTOR.offer).click();
    expect(room.host.textContent).toContain('€ 102.96');
    room.button(TUTOR.decline).click();
    expect(purchase).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(room.has(BANK.take)).toBe(true);
    room.button(TUTOR.offer).click();
    room.button(TUTOR.buy).click();
    expect(room.message()).toBe(TUTOR.sold);
    expect(world.flags.list()).toEqual(['bank-swap']);
    room.show(1);
    room.show(0);
    room.button(TUTOR.offer).click();
    room.button(TUTOR.buy).click();
    expect(room.message()).toBe(TUTOR.used);
    expect(purchase).toHaveBeenCalledTimes(1);
    room.button(BANK.take).click();
    expect(room.has(TUTOR.offer)).toBe(false);
    room.button(BANK.keep).click();
    world.run(0.1);
    expect(world.completed).toEqual(['bank-ticket']);
  });

  it('explains when the exchange opens on a visit outside the bank story', () => {
    const world = heist();
    const purchase = vi.fn(() => null);
    world.ctx.wallet.exchange = purchase;
    const room = openRoom('fiat-bank', 0);
    room.button(TUTOR.offer).click();
    room.button(TUTOR.buy).click();
    expect(room.message()).toBe(TUTOR.closed);
    expect(purchase).not.toHaveBeenCalled();
    room.exit();
  });

  it('leaves the story and wallet alone when the full quote is unavailable', () => {
    const world = heist();
    world.start('bank-ticket');
    world.ctx.wallet.exchange = () => null;
    const room = openRoom('fiat-bank', 0);
    room.button(TUTOR.offer).click();
    room.button(TUTOR.buy).click();
    expect(room.message()).toBe(TUTOR.short);
    expect(world.flags.list()).toEqual([]);
    expect(room.has(BANK.take)).toBe(true);
    room.exit();
  });

  it('opens drawers by hand and finds the stamped slip after an empty envelope', () => {
    vi.useFakeTimers();
    const events = hear('ticket-taken', 'bank-left');
    const room = openRoom('fiat-bank', 0);
    room.button(BANK.take).click();
    expect(room.has('21')).toBe(false);
    room.button(BANK.scan).click();
    const drawerLabels = room.host.all().filter((node) => node.tag === 'button')
      .map((node) => node.attrs.get('aria-label')).filter(Boolean);
    expect(drawerLabels).toEqual(Array.from({ length: 10 }, (_, i) => `Drawer ${21 + i}`));
    room.button('21').click();
    expect(room.message()).toContain('empty envelope');
    expect(room.message()).toContain('Air mail');
    expect(room.host.textContent).not.toContain(BANK.signal);
    room.show(1);
    vi.advanceTimersByTime(BANK.tickS * 1000);
    room.show(0);
    expect(room.button('21').dataset.open).toBe('empty');
    room.button('30').click();
    expect(room.message()).toContain('Drawer 30');
    room.button('27').click();
    expect(room.message()).toBe(BANK.slip);
    expect(room.button('27').dataset.open).toBe('slip');
    room.button('24').click();
    room.button(BANK.deeper).click();
    expect(room.message()).toBe(BANK.slip);
    expect(room.host.textContent.split(BANK.signal)).toHaveLength(2);
    expect(room.screen()).toBe(servingLine(2));
    expect(room.has(BANK.keep)).toBe(true);
    vi.advanceTimersByTime((BANK.waitS - BANK.tickS) * 1000);
    expect(room.screen()).toBe(BANK.closed);
    expect(events).toEqual([['ticket-taken', { photo: false }], ['bank-left', { waited: true }]]);
    vi.advanceTimersByTime(LUNCH_MS);
    expect(room.left()).toBe(1);
  });

  it('lets the player find the slip past twenty gaps without restarting the queue', () => {
    vi.useFakeTimers();
    const events = hear('ticket-taken', 'bank-left');
    const room = openRoom('fiat-bank', 0);
    room.button(BANK.take).click();
    const ticket = room.cards()[0]!;
    expect(ticket.textContent).toContain('John McAfee');
    expect(ticket.textContent).not.toContain(BANK.signal);
    room.button(BANK.scan).click();
    expect(room.message()).toBe(BANK.empty);
    vi.advanceTimersByTime(BANK.tickS * 1000);
    room.button(BANK.deeper).click();
    expect(room.message()).toBe(BANK.slip);
    expect(ticket.textContent).toContain(BANK.signal);
    expect(room.screen()).toBe(servingLine(2));
    room.button(BANK.keep).click();
    expect(events).toHaveLength(2);
  });

  it('prints the ticket, moves the display and sends everyone out for lunch at 20 s', () => {
    vi.useFakeTimers();
    const events = hear('ticket-taken', 'bank-left');
    const room = openRoom('fiat-bank', 0);
    expect(room.cards().map((card) => card.children[0]?.textContent)).toEqual([TUTOR.name, BANK.machine]);
    room.button(BANK.take).click();
    expect(events).toEqual([['ticket-taken', { photo: false }]]);
    expect(room.cards().map((card) => card.children[0]?.textContent)).toEqual([
      BANK.ticket, BANK.display,
    ]);
    expect(room.has(BANK.take)).toBe(false);
    expect(room.message()).toBe(`BANK: ${BANK.free}`);
    // The display, the way out and the bank's words sit below the room's picture: in view.
    expect(room.host.lastElementChild).toBe(room.line());
    expect(room.line()?.scrolled).toBe(1);
    expect(room.screen()).toBe(servingLine(1));
    vi.advanceTimersByTime(BANK.tickS * 1000);
    expect(room.screen()).toBe(servingLine(2));
    vi.advanceTimersByTime((BANK.waitS - BANK.tickS - 1) * 1000);
    expect(events).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(events.at(-1)).toEqual(['bank-left', { waited: true }]);
    expect(room.screen()).toBe(BANK.closed);
    expect(room.left()).toBe(0);
    vi.advanceTimersByTime(LUNCH_MS);
    expect(room.left()).toBe(1);
    vi.advanceTimersByTime(60_000);
    expect(events).toHaveLength(2);
  });

  it('closes the room once: a player who left during the lunch is not sent out again', () => {
    vi.useFakeTimers();
    const room = openRoom('fiat-bank', 0);
    room.button(BANK.take).click();
    vi.advanceTimersByTime(BANK.waitS * 1000);
    expect(room.screen()).toBe(BANK.closed);
    room.exit();
    expect(room.left()).toBe(1);
    vi.advanceTimersByTime(LUNCH_MS);
    expect(room.left()).toBe(1);
  });

  it('keeps the ticket and goes at once', () => {
    vi.useFakeTimers();
    const events = hear('ticket-taken', 'bank-left');
    const room = openRoom('fiat-bank', 0);
    room.button(BANK.take).click();
    vi.advanceTimersByTime(4000);
    room.button(BANK.keep).click();
    expect(events).toEqual([['ticket-taken', { photo: false }], ['bank-left', { waited: false }]]);
    expect(room.left()).toBe(1);
    vi.advanceTimersByTime(60_000);
    expect(events).toHaveLength(2);
  });

  it('counts a room closed with the ticket in hand as kept and gone', () => {
    vi.useFakeTimers();
    const events = hear('bank-left');
    const room = openRoom('fiat-bank', 0);
    room.button(BANK.take).click();
    room.room.remove();
    vi.advanceTimersByTime(1000);
    expect(events).toEqual([['bank-left', { waited: false }]]);
  });

  it('keeps one visit across the stations: the bell, then the same ticket', () => {
    vi.useFakeTimers();
    const events = hear('ticket-taken');
    const room = openRoom('fiat-bank', 0);
    room.button(BANK.take).click();
    room.show(1);
    room.button(BANK.bell).click();
    expect(room.message()).toBe(BANK.bellLine);
    vi.advanceTimersByTime(7000);
    room.show(0);
    expect(room.has(BANK.take)).toBe(false);
    expect(room.screen()).toBe(servingLine(2));
    expect(events).toHaveLength(1);
  });

  it('shows Monday’s photo on file from the stored flags', () => {
    vi.useFakeTimers();
    const items = new Map([['secsim.w1.v1', JSON.stringify({ v: 1, chain: 2, flags: ['photo'] })]]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    });
    const events = hear('ticket-taken');
    const room = openRoom('fiat-bank', 0);
    room.button(BANK.take).click();
    expect(events).toEqual([['ticket-taken', { photo: true }]]);
    expect(room.message()).toBe(`BANK: ${BANK.free} BANK: ${BANK.photo}`);
  });
});

describe('the bedside messages on Friday night', () => {
  it('names nobody and tells Friday which seals were checked', () => {
    vi.useFakeTimers();
    const events = hear('seal-checked', 'notes-done');
    const room = openRoom('friday-bedroom', 1);
    const cards = room.cards();
    expect(cards.map((card) => card.children[0]?.textContent)).toEqual(['Message 1', 'Message 2']);
    expect(cards.every((card) => card.textContent.includes(BEDSIDE.text))).toBe(true);
    const inspect = (i: number): void => {
      const found = cards[i]?.all().find((node) => node.textContent === BEDSIDE.inspect);
      found?.click();
    };
    inspect(0);
    expect(room.message()).toBe(BEDSIDE.invalid);
    expect(room.line()?.parent).toBe(cards[0]);
    expect(room.line()?.scrolled).toBe(1);
    expect(cards[0]?.dataset.seal).toBe('invalid');
    inspect(0);
    expect(events).toEqual([['seal-checked', { i: 0, valid: false }]]);
    inspect(1);
    expect(room.message()).toBe(BEDSIDE.valid);
    expect(room.line()?.parent).toBe(cards[1]);
    expect(events).toEqual([
      ['seal-checked', { i: 0, valid: false }],
      ['seal-checked', { i: 1, valid: true }],
      ['notes-done', { slept: false }],
    ]);
    expect(room.left()).toBe(0);
  });

  it('offers “Sleep on it” after half a minute, which ends the notes and the room', () => {
    vi.useFakeTimers();
    const events = hear('seal-checked', 'notes-done');
    const room = openRoom('friday-bedroom', 1);
    vi.advanceTimersByTime((BEDSIDE.sleepS - 1) * 1000);
    expect(room.has(BEDSIDE.sleep)).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(room.host.lastElementChild?.textContent).toBe(BEDSIDE.sleep);
    expect(room.host.lastElementChild?.scrolled).toBe(1);
    room.button(BEDSIDE.sleep).click();
    expect(events).toEqual([['notes-done', { slept: true }]]);
    expect(room.left()).toBe(1);
  });
});

describe('the week 6 secret in the rooms', () => {
  const rudi = /\brudi\b/i;

  it('names Rudi in no room, station or encounter the player sees', () => {
    vi.useFakeTimers();
    for (const room of INTERIORS) {
      const words = [room.name, ...room.stations.flatMap((s) => [s.label, s.detail])];
      for (const text of words) expect(text, room.id).not.toMatch(rudi);
      for (const station of [0, 1]) {
        const open = openRoom(room.id, station);
        // Every button once, as a player would press it.
        for (const button of open.host.all().filter((node) => node.tag === 'button')) {
          button.click();
        }
        vi.advanceTimersByTime(BEDSIDE.sleepS * 1000);
        for (const node of open.host.all()) {
          const shown = [node.own, ...node.attrs.values(), ...Object.values(node.dataset)];
          for (const text of shown) expect(text, `${room.id} ${station}`).not.toMatch(rudi);
        }
      }
    }
  });

  it('keeps his name out of the strings of interiors/, but for the built art key', () => {
    const dir = join(__dirname, '../src/interiors');
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.ts'))) {
      const code = readFileSync(join(dir, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|\s)\/\/.*$/gm, '$1')
        .replaceAll("'rooms-rudi-note'", "''");
      expect(code, file).not.toMatch(rudi);
    }
  });
});

describe('the words of the heist', () => {
  it('keeps every line short and in the house terms', () => {
    const lines = [MARKET, SHIPPING, DAWN, CRATE, BANK, BEDSIDE].flatMap((table) =>
      Object.values(table).flatMap((value) =>
        typeof value === 'string' ? [value] : Array.isArray(value) ? value : []));
    lines.push(servingLine(1), servingLine(BANK.waitS));
    expect(lines.length).toBeGreaterThan(40);
    for (const line of lines) {
      expect(line.length, line).toBeLessThanOrEqual(90);
      expect(line, line).not.toMatch(/blockchain|crypto|NIP-?\d|BOLT ?\d|\[|placeholder/i);
      expect(line, line).not.toMatch(/rudi|submarine|balloon/i);
    }
  });
});

const hasWorld = existsSync(join(REAL_WORLD_DIR, 'meta.json'));

describe.skipIf(!hasWorld)('the heist’s places in the baked world', () => {
  let walkable: (x: number, z: number) => boolean;
  let free: (x: number, z: number, m: number) => boolean;
  let markers: { x: number; z: number }[];

  beforeAll(async () => {
    const world = await loadWorld('real:/', dirFetch(REAL_WORLD_DIR, 'real:/'));
    applyLandmarkSites(world);
    const grid = gridFromWorld(world);
    const piers = createPierIndex(planWorldPiers(world, grid), (x, z) => heightAt(grid, x, z));
    const footprints = createFootprintIndex(world.buildings);
    walkable = (x, z) => isWalkable(grid, x, z) || piers.contains(x, z);
    free = (x, z, m) => !footprints.blocks(x, z, m);
    const ground = markerGround(grid, world.buildings, world.features.trees);
    markers = world.locations.filter((l) => l.nr === 4 || l.nr === 6)
      .map((location) => placeMarker(location, ground));
  }, 60000);

  it('stands the stall, the vendor, the flags, the crate and BrainOrb on free ground', () => {
    const start = crateStart();
    const spots = { MARKET_STALL, VENDOR_SPOT, TOURIST_FLAGS, CRATE_AT, DAWN_BRAINORB,
      CRATE_FRONT: start, AT_COUNTER };
    for (const [name, spot] of Object.entries(spots)) {
      expect(walkable(spot.x, spot.z), name).toBe(true);
      expect(free(spot.x, spot.z, CONFIG.player.radiusM * 2), name).toBe(true);
    }
    // The props keep clear of the places' light pillars.
    expect(markers).toHaveLength(2);
    for (const spot of [MARKET_STALL, CRATE_AT]) {
      const nearest = Math.min(...markers.map((m) => Math.hypot(m.x - spot.x, m.z - spot.z)));
      expect(nearest).toBeGreaterThan(4);
    }
  });

  it('starts a reload at the crate within reach of E, looking at it', () => {
    const start = crateStart();
    const dx = CRATE_AT.x - start.x;
    const dz = CRATE_AT.z - start.z;
    const m = Math.hypot(dx, dz);
    expect(m).toBeLessThan(CRATE.useM);
    expect((-Math.sin(start.yaw) * dx - Math.cos(start.yaw) * dz) / m).toBeGreaterThan(0.99);
  });

  it('keeps the vendor a step behind his counter and the market a short walk from place 6', () => {
    expect(Math.hypot(VENDOR_SPOT.x - MARKET_STALL.x, VENDOR_SPOT.z - MARKET_STALL.z))
      .toBeCloseTo(0.75, 2);
    expect(W1_NPCS.find((npc) => npc.id === 'coffee-vendor')?.placeNr).toBe(6);
  });
});
