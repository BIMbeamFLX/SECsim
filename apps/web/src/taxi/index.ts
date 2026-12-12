/**
 * The taxi in the game: P (or E at a rank sign) opens the destination picker, the taxi pulls
 * up on the nearest road, a short cut that Space skips, and the player steps out at the
 * destination's arrival point, facing it. Costs the wait and 15 game minutes; no scooters, no
 * cargo. The game builds it before the shader warm-up and calls update() every frame; every
 * hook in game.ts is marked "// flow hook".
 */
import type { Scene } from 'three';
import { nearestRoadPoint } from '../cinematic/scenes/arrival/handover';
import type { Road } from '../world/format';
import { installedStage } from '../world/stage';
import { TAXI, TAXI_LINES, TAXI_UI } from './data';
import {
  along,
  approachPath,
  atLastDrop,
  createRide,
  type Destination,
  nearestPickup,
  parseTaxiSave,
  pathStart,
  type PickupSpot,
  pickupStop,
  poseOnPath,
  rankCallOffered,
  refusal,
  type RidePhase,
  type TaxiPlace,
  type TaxiPoint,
  type TaxiRefusal,
  type TaxiStop,
  taxiDestinations,
  usablePath,
  visit,
} from './logic';
import {
  createParkedTaxis,
  createRankSigns,
  createRideTaxi,
  createTaxiGeometry,
  createTaxiMaterial,
} from './model';
import { createTalk, type TalkMachine } from './talk';
import { RIDE_PAID } from './talk.data';
import { createTalkView } from './talk-view';
import { createTaxiView } from './view';

/** What the taxi needs from the game. */
export interface TaxiOptions {
  scene: Scene;
  container: HTMLElement;
  roads: readonly Road[];
  heightAt(x: number, z: number): number;
  /** Places by location number with their arrival point (where the player steps out). */
  places: readonly TaxiPlace[];
  /** The story's goal with a point, or null. */
  goal(): TaxiPlace | null;
  /** True once the story has unlocked the taxi. */
  unlocked(): boolean;
  /** True while something else owns the screen (intro, table, lock-in, talk, menu, beat). */
  blocked(): boolean;
  riding(): boolean;
  /** Put the player on foot at (x, z), the camera facing yaw. */
  place(x: number, z: number, yaw: number): boolean;
  /** Move the game clock on by minutes. */
  addMinutes(minutes: number): void;
  say(speaker: string, text: string): void;
  /**
   * Optional: the scooter route along the streets from a point to a point (src/navigation), so
   * the taxi pulls up and drives off round corners instead of through them.
   */
  route?(from: TaxiPoint, to: TaxiPoint): readonly TaxiPoint[] | null;
  /** Short notice in the prompt line, e.g. why no taxi comes. */
  notice?(text: string): void;
  storage?: Storage | null;
  /** Fare of a ride in sats (CONVINCE! comes first); 0 or absent: free. */
  fareSats?: number;
  /** Pay a fare from the wallet: paid, or Tó trusts the seal (never stuck). */
  pay?(sats: number): 'paid' | 'trusted';
  /** Lightning fee shown on the receipt, sats. */
  feeSats?: number;
  /** Open the CONVINCE! how-to card if it is due; true if it opened, then done() follows. */
  howto?(done: () => void): boolean;
  /** Item toast, e.g. "Unlocked: taxi (P)" after the first paid ride. */
  toast?(title: string, note: string): void;
}

/** Snapshot for the debug API. */
export interface TaxiDebugState {
  phase: RidePhase;
  destinations: { name: string; tag: Destination['tag']; nr: number | null }[];
  destination: string | null;
  known: number[];
  rides: number;
  ranks: { x: number; z: number }[];
  last: TaxiRefusal | null;
  /** Where a refused call points the player: the nearest pickup spot, or null. */
  guide: { x: number; z: number } | null;
  talked: boolean;
  paid: number;
  /** CONVINCE!: off, the how-to card, or the talk running. */
  talk: 'off' | 'card' | 'on';
}

/** Debug and test access, window.__secsim.taxi. */
export interface TaxiDebugApi {
  state(): TaxiDebugState;
  /** Call a taxi as P does; the refusal, or null when the picker opened. */
  call(): TaxiRefusal | null;
  /** Pick the destination at this index of the list. */
  choose(index: number): boolean;
  skip(): void;
  /** Mark a location number as known. */
  know(nr: number): void;
  /** Start CONVINCE! at once (?talk=1), as if P was pressed before the first ride. */
  talk(): boolean;
  /** Answer the asked objection (0 to 2). */
  answer(index: number): boolean;
  sticker(): boolean;
}

/** The taxi of the running game. */
export interface Taxi {
  /** One frame; true while the taxi takes the input (picker, wait, cut). */
  update(dt: number, player: TaxiPoint, interact: boolean): boolean;
  /** Hint while nothing runs, e.g. at a rank sign; null if none. */
  prompt(): string | null;
  /**
   * After a call refused for want of a road: the nearest spot a taxi can stop at, for the goal
   * chip and the route, until the player is there (or a while has passed); else null.
   */
  pickupGuide(): TaxiPoint | null;
  readonly active: boolean;
  /** Mark a place as known (the story names the flat and the cowork). */
  know(nr: number): void;
  readonly debug: TaxiDebugApi;
  dispose(): void;
}

function defaultStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** True while the taxi holds the input: from the picker until the player steps out. */
function holds(phase: RidePhase): boolean {
  return phase !== 'idle' && phase !== 'leaving';
}

/** Road point within radiusM of (x, z) on a taxi road, or null. */
function roadAt(roads: readonly Road[], x: number, z: number, radiusM: number):
  ReturnType<typeof nearestRoadPoint> {
  return nearestRoadPoint(roads, x, z, radiusM, TAXI.roadKinds);
}

/** Build the taxi: rank signs and parked taxis by the flat and the cowork, the ride taxi. */
export function createTaxi(options: TaxiOptions): Taxi {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const save = parseTaxiSave(readSave());
  const view = createTaxiView(options.container);
  const talkView = createTalkView(options.container);
  let talk: TalkMachine | null = null;
  let talkStage: 'off' | 'card' | 'on' = 'off';
  const ride = createRide({
    waitS: TAXI.waitS,
    fadeS: TAXI.fadeS,
    rideS: TAXI.rideS,
    leaveS: TAXI.leaveS,
  });

  // Only places with a road near their arrival point are destinations.
  const reachable = options.places.filter(
    (place) => roadAt(options.roads, place.x, place.z, TAXI.destinationRoadM) !== null,
  );
  const byNr = new Map(reachable.map((place) => [place.nr, place]));

  const geometry = createTaxiGeometry();
  const material = createTaxiMaterial();
  const ranks: { x: number; z: number }[] = [];
  const parked: { x: number; y: number; z: number; heading: number }[] = [];
  const signs: { x: number; y: number; z: number; yaw: number }[] = [];
  for (const nr of TAXI.rankPlaces) {
    const place = options.places.find((item) => item.nr === nr);
    const road = place ? roadAt(options.roads, place.x, place.z, TAXI.destinationRoadM) : null;
    if (!place || !road) continue;
    // Kerb side: towards the place; the taxi parks there, the sign stands a step further.
    // The car stands back along the kerb: a drop at the place looks from this road point, so a
    // car on it would put the camera into its roof.
    const side = Math.sign((place.x - road.x) * -road.dz + (place.z - road.z) * road.dx) || 1;
    const nx = -road.dz * side;
    const nz = road.dx * side;
    const heading = Math.atan2(road.dx, road.dz);
    const back = TAXI.rankCarBackM;
    const car = { x: road.x + nx * 1.6 - road.dx * back, z: road.z + nz * 1.6 - road.dz * back };
    parked.push({ ...car, y: options.heightAt(car.x, car.z), heading });
    const sign = { x: road.x + nx * 3.6 + road.dx * 3, z: road.z + nz * 3.6 + road.dz * 3 };
    signs.push({ ...sign, y: options.heightAt(sign.x, sign.z), yaw: heading + Math.PI / 2 });
    ranks.push(sign);
  }
  const parkedMesh = createParkedTaxis(geometry, material, parked, options.heightAt);
  const rankSigns = createRankSigns(signs);
  const rideTaxi = createRideTaxi(geometry, material);
  options.scene.add(parkedMesh, rankSigns.object, rideTaxi);

  let destinations: Destination[] = [];
  let lastRefusal: TaxiRefusal | null = null;
  let nearRank = false;
  let player: TaxiPoint = { x: 0, z: 0 };
  /** Where the ride taxi drives: from, to, heading, while waiting and leaving. */
  /** The taxi's short drive on screen (pull up, drive off), as a polyline. */
  let drive: TaxiPoint[] | null = null;
  /** Where the taxi picked the player up: it drives off back that way. */
  let pickup: TaxiPoint | null = null;
  /** Where the taxi last set the player down: a call there is always answered. */
  let lastDrop: TaxiPoint | null = null;
  /** After "no road here": the nearest pickup spot, and the seconds it is still shown. */
  let guide: PickupSpot | null = null;
  let guideS = 0;
  let callQueued = false;

  function readSave(): string | null {
    try {
      return storage?.getItem(TAXI.storageKey) ?? null;
    } catch {
      return null;
    }
  }
  function writeSave(): void {
    try {
      storage?.setItem(TAXI.storageKey, JSON.stringify(save));
    } catch {
      // Private windows may refuse storage; the known places last for this visit only.
    }
  }

  function known(): TaxiPlace[] {
    return save.known.flatMap((nr) => {
      const place = byNr.get(nr);
      return place ? [place] : [];
    });
  }

  function listFor(at: TaxiPoint): Destination[] {
    const goal = options.goal();
    return taxiDestinations({
      goal,
      known: known(),
      home: save.known.includes(3) ? (byNr.get(3) ?? null) : null,
      here: at,
      hereM: TAXI.hereM,
      max: TAXI.maxDestinations,
      names: TAXI_UI.placeNames,
    });
  }

  /**
   * Where a taxi stops for a pickup here: the stage's lane on its deck (world/stage, off the
   * streets), a road nearby, else the last drop-off's road.
   */
  function pickupRoad(at: TaxiPoint): TaxiStop | null {
    return pickupStop({
      at,
      lane: installedStage()?.taxiStop(at.x, at.z) ?? null,
      road: roadAt(options.roads, at.x, at.z, TAXI.pickupRoadM),
      lastDrop,
      dropM: TAXI.dropPickupM,
      roadAt: (drop) => roadAt(options.roads, drop.x, drop.z, TAXI.destinationRoadM),
    });
  }

  function refuse(reason: TaxiRefusal): TaxiRefusal {
    lastRefusal = reason;
    if (reason === 'noRoad') {
      // Say where the street is: the goal chip and the route lead to the nearest pickup spot.
      const road = roadAt(options.roads, player.x, player.z, TAXI.pickupSearchM);
      guide = nearestPickup(player, road, lastDrop, {
        roadM: TAXI.pickupRoadM,
        dropM: TAXI.dropPickupM,
      });
      guideS = TAXI.pickupGuideS;
    }
    const text = TAXI_LINES[reason];
    if (options.notice) options.notice(text);
    else options.say('TAXI', text);
    return reason;
  }

  function call(): TaxiRefusal | null {
    if (ride.phase !== 'idle') return refuse('busy');
    destinations = listFor(player);
    const reason = refusal({
      unlocked: options.unlocked() || save.rides > 0,
      riding: options.riding(),
      busy: options.blocked(),
      roadNear:
        pickupRoad(player) !== null || atLastDrop(player, lastDrop, TAXI.dropPickupM),
      destinations: destinations.length,
    });
    if (reason) return refuse(reason);
    lastRefusal = null;
    guide = null;
    if (!save.talked) {
      beginTalk();
      return null;
    }
    openPicker();
    return null;
  }

  function openPicker(): void {
    ride.pick();
    view.showPicker(destinations, (index) => choose(index));
    listen(true);
  }

  /** CONVINCE! before the first ride: the how-to card if due, then the talk. */
  function beginTalk(): void {
    talkStage = 'card';
    const start = (): void => {
      if (talkStage === 'off') return;
      talk = createTalk();
      talkStage = 'on';
      talkView.show(
        (index) => void talk?.answer(index),
        () => void talk?.sticker(),
      );
      talkView.render(talk.state);
      listen(true);
    };
    if (!options.howto?.(start)) start();
  }

  function endTalk(): void {
    talk = null;
    talkStage = 'off';
    talkView.hide();
    save.talked = true;
    writeSave();
    listen(false);
    destinations = listFor(player);
    if (destinations.length > 0) openPicker();
  }

  function payFare(): void {
    const fare = options.fareSats ?? 0;
    if (!save.talked || fare <= 0 || !options.pay) return;
    const outcome = options.pay(fare);
    save.paid += 1;
    const text =
      outcome === 'trusted'
        ? RIDE_PAID.trusted
        : RIDE_PAID.receipt
            .replace('{sats}', fare.toLocaleString('en-US'))
            .replace('{fee}', String(options.feeSats ?? 0));
    options.notice?.(text);
    if (save.paid === 1) {
      options.say(TAXI_LINES.unlocked.speaker, TAXI_LINES.unlocked.text);
      options.toast?.(RIDE_PAID.toastTitle, RIDE_PAID.toastNote);
    }
  }

  function choose(index: number): boolean {
    const destination = destinations[index];
    if (!destination || !ride.choose(destination)) return false;
    view.hidePicker();
    const stop = pickupRoad(player);
    if (stop) {
      // A staged lane has no streets: the taxi leaves the drop-off straight down its road.
      pickup = stop.staged ? null : { x: stop.x, z: stop.z };
      // Pull up along the streets, coming from the destination's side; else from behind, in
      // the direction of the segment or the lane.
      const target = stop.staged
        ? null
        : roadAt(options.roads, destination.x, destination.z, TAXI.destinationRoadM);
      const streets = target ? (options.route?.({ x: target.x, z: target.z }, stop) ?? null) : null;
      drive = approachPath(stop, streets, TAXI.approachM);
      rideTaxi.visible = true;
    }
    view.setCaption(TAXI_UI.waiting, ` · ${destination.name}`);
    return true;
  }

  function placeTaxi(t: number): void {
    const pose = drive ? poseOnPath(drive, t) : null;
    if (!pose) return;
    rideTaxi.position.set(pose.x, options.heightAt(pose.x, pose.z), pose.z);
    rideTaxi.rotation.y = pose.heading;
  }

  function cancel(): void {
    ride.cancel();
    view.hidePicker();
    listen(false);
  }

  function drop(): void {
    const destination = ride.destination;
    if (!destination) return;
    const road = roadAt(options.roads, destination.x, destination.z, TAXI.destinationRoadM);
    // Face the place from the kerb: the camera looks from the road to the arrival point.
    const from = road ? { x: road.x, z: road.z } : { x: destination.x, z: destination.z + 1 };
    const yaw = Math.atan2(from.x - destination.x, from.z - destination.z);
    options.place(destination.x, destination.z, yaw);
    lastDrop = { x: destination.x, z: destination.z };
    options.addMinutes(TAXI.rideMinutes);
    if (road) {
      const stop = { x: road.x, z: road.z };
      // Off along the streets, back towards the pickup; else straight down the segment.
      const streets = pickup ? (options.route?.(stop, pickup) ?? null) : null;
      drive = streets && usablePath(streets, TAXI.leaveM)
        ? pathStart(streets, TAXI.leaveM)
        : [stop, along(stop, { x: road.dx, z: road.dz }, TAXI.leaveM)];
      placeTaxi(0);
      rideTaxi.visible = true;
    } else {
      drive = null;
      rideTaxi.visible = false;
    }
    payFare();
    save.rides += 1;
    writeSave();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const phase = ride.phase;
    if (talkStage === 'on' && talk) {
      if (event.code.startsWith('Digit')) talk.answer(Number(event.code.slice(5)) - 1);
      else if (event.code === 'Escape') talk.sticker();
      else if (event.code === 'Space' || event.code === 'Enter') talk.next();
      else return;
    } else if (phase === 'picking') {
      if (event.code === 'Escape' || event.code === TAXI.callKey) cancel();
      else if (event.code.startsWith('Digit')) choose(Number(event.code.slice(5)) - 1);
      else return;
    } else if (phase === 'ride' && event.code === 'Space') {
      ride.skip();
    } else if (phase !== 'idle' && phase !== 'leaving') {
      // The world input does not see keys while the taxi runs.
      if (event.code !== 'Space' && event.code !== 'Escape') return;
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
  let listening = false;
  function listen(on: boolean): void {
    if (typeof window === 'undefined' || on === listening) return;
    listening = on;
    if (on) window.addEventListener('keydown', onKeyDown, true);
    else window.removeEventListener('keydown', onKeyDown, true);
  }
  const onCallKey = (event: KeyboardEvent): void => {
    if (event.code !== TAXI.callKey || event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (ride.phase === 'idle') callQueued = true;
  };
  if (typeof window !== 'undefined') window.addEventListener('keydown', onCallKey);

  function lineOfRide(): { speaker: string; text: string } {
    if (save.rides === 0) return TAXI_LINES.first;
    return TAXI_LINES.rides[(save.rides - 1) % TAXI_LINES.rides.length];
  }

  function update(dt: number, at: TaxiPoint, interact: boolean): boolean {
    player = { x: at.x, z: at.z };
    if (guide) {
      guideS -= dt;
      const there = Math.hypot(at.x - guide.x, at.z - guide.z) <= guide.reachM;
      if (there || guideS <= 0 || options.riding()) guide = null;
    }
    callQueued = callQueued && talkStage === 'off';
    if (talkStage === 'card') return true;
    if (talkStage === 'on' && talk) {
      const events = talk.step(dt);
      talkView.render(talk.state);
      if (events.some((event) => event.type === 'done')) endTalk();
      return true;
    }
    if (ride.phase === 'idle') {
      if (visit(save, reachable, at, TAXI.visitM)) writeSave();
      nearRank = ranks.some((r) => Math.hypot(r.x - at.x, r.z - at.z) <= TAXI.rankReachM);
      const asked = callQueued || (interact && nearRank && !options.riding());
      callQueued = false;
      if (asked && !options.blocked()) return call() === null;
      return false;
    }
    callQueued = false;
    if (ride.phase === 'picking') return true;
    for (const event of ride.step(dt)) {
      if (event.type === 'black') {
        const line = lineOfRide();
        options.say(line.speaker, line.text);
        view.setCaption(`Taxi · ${ride.destination?.name ?? ''}`, TAXI_UI.ride);
        rideTaxi.visible = false;
      } else if (event.type === 'drop') {
        drop();
        view.setCaption(null);
      } else if (event.type === 'gone') {
        rideTaxi.visible = false;
        drive = null;
        listen(false);
      }
    }
    if (ride.phase === 'waiting') placeTaxi(ride.phaseS / TAXI.waitS);
    if (ride.phase === 'leaving') placeTaxi(ride.phaseS / TAXI.leaveS);
    view.setBlack(ride.black);
    return holds(ride.phase);
  }

  const debug: TaxiDebugApi = {
    state(): TaxiDebugState {
      const list = ride.phase === 'picking' ? destinations : listFor(player);
      return {
        phase: ride.phase,
        destinations: list.map((d) => ({ name: d.name, tag: d.tag, nr: d.nr })),
        destination: ride.destination?.name ?? null,
        known: [...save.known],
        rides: save.rides,
        ranks: ranks.map((r) => ({ ...r })),
        last: lastRefusal,
        guide: guide ? { x: guide.x, z: guide.z } : null,
        talked: save.talked,
        paid: save.paid,
        talk: talkStage,
      };
    },
    call,
    choose,
    skip: () => ride.skip(),
    know(nr: number): void {
      if (!save.known.includes(nr)) {
        save.known.push(nr);
        writeSave();
      }
    },
    talk(): boolean {
      if (talkStage !== 'off' || ride.phase !== 'idle') return false;
      beginTalk();
      return true;
    },
    answer: (index) => talk?.answer(index) ?? false,
    sticker: () => talk?.sticker() ?? false,
  };

  return {
    update,
    prompt(): string | null {
      const offered = rankCallOffered({
        idle: talkStage === 'off' && ride.phase === 'idle',
        nearRank,
        riding: options.riding(),
        held: options.blocked(),
      });
      return offered ? TAXI_UI.rankPrompt : null;
    },
    pickupGuide: () => guide,
    get active(): boolean {
      return talkStage !== 'off' || holds(ride.phase);
    },
    know: (nr) => debug.know(nr),
    debug,
    dispose(): void {
      listen(false);
      if (typeof window !== 'undefined') window.removeEventListener('keydown', onCallKey);
      view.dispose();
      talkView.dispose();
      parkedMesh.removeFromParent();
      parkedMesh.dispose();
      rankSigns.dispose();
      rideTaxi.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
