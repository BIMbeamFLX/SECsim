/**
 * Tuesday, one kilo of coffee at the Market Hall (docs/W1-DEMO-SPEC.md row 15, section 3.3). The
 * vendor, his counter and the tourists' little flags stand there while the step runs (rule 0.5).
 * They go at the part's first frame after another step started, never at that start itself: the
 * next step starts while the evening cut still fades out over the market, and the hub runs no
 * part under a cut, so they go once the player stands at the flat door. E at the counter: he
 * points the tourists to the stall with the little flags, then sells to the one who shows the
 * orange fob, or to anyone who just wants the coffee. With the scooter parked within 12 m the
 * bag rides in its cargo box (cargo.ts) and stays there through Friday (3.3), each morning on
 * the scooter the flat parked at its door; without one his nephew delivers. A quick mesh relay
 * follows the sale. It can finish on its own and never adds a delivery leg.
 */
import { PRICES } from '../../wallet/prices.data';
import type { Week1Context } from '../types';
import { VENDOR_ART } from './badge';
import { type Cargo, createCargo } from './cargo';
import { installCoffeeMill } from './coffee-mill';
import { MARKET, VENDOR } from './lines.data';
import { createMarketRelay, type MarketRelay } from './market-relay';
import { MARKET_STALL, TOURIST_FLAGS, VENDOR_SPOT } from './places';
import { buildCoffeeStall, buildTouristFlags, type HeistProp } from './props';
import type { LineQueue } from './talk';
import { type HeistPiece, type KeyTarget, placeAt, playerTo, solidBox, windowKeys } from './world';

/** The story step the vendor ends. */
export const MARKET_STEP = 'market-coffee';

/** The vendor's NPC id (npc/data.ts, hidden until a part shows him). */
export const VENDOR_ID = 'coffee-vendor';

/** Days the bag rides in the box: from the market until Friday's coffee machine. */
export const BAG_DAYS: readonly string[] = ['tuesday', 'wednesday', 'thursday', 'friday'];

/** Seconds between two looks for a scooter to put the bag back on (after a reload). */
const RESTORE_EVERY_S = 0.5;

/** Half extents of the counter's solid box, metres. */
const COUNTER_HALF = [0.75, 0.46, 0.33] as const;

/** Where the sale stands: nothing asked yet, the vendor's question open, or sold. */
export type MarketPhase = 'idle' | 'choice' | 'sold';

/** The market as the heist drives it. */
export interface Market extends HeistPiece {
  /**
   * Buy as the counter does: with the fob or without, the bag in the box (true), with the
   * nephew (false) or as the parked scooter decides (undefined). False if it is not the step
   * or the coffee is bought.
   */
  buy(how?: { fob?: boolean; box?: boolean }): boolean;
  /** The sale, and what stands: the vendor, the stall with its flags, the bag in the box. */
  state(): { phase: MarketPhase; vendor: boolean; stall: boolean; bag: boolean };
}

/** What the market can be given instead of the game's own (tests). */
export interface MarketOptions {
  keys?: KeyTarget | null;
  cargo?: Cargo;
}

/** The coffee stall, its vendor, the tourists' flags and the cargo box. */
export function createMarket(
  ctx: Week1Context,
  queue: LineQueue,
  options: MarketOptions = {},
): Market {
  /** The counter, its solid box and the flags while they stand; null otherwise. */
  let stall: {
    counter: HeistProp;
    pennants: ReturnType<typeof buildTouristFlags>;
    mill: ReturnType<typeof installCoffeeMill>;
    unsolid: () => void;
  } | null = null;
  // Where the vehicles say the bag rides (spec 3.3): a scooter's rack or the trailer it tows.
  const cargo = options.cargo ?? createCargo(ctx.scene, ctx.cargoAnchor);
  const keys = options.keys === undefined ? windowKeys() : options.keys;

  let phase: MarketPhase = 'idle';
  // A fresh sale gets the teaser after the vendor finishes. A restored sale goes straight on.
  let relay: MarketRelay | 'pending' | null = null;
  /** True while this part shows the vendor; it hides only the vendor it showed. */
  let staged = false;
  let stagedTried = false;
  /** Another step has started: the stall and the vendor go at the part's first frame after. */
  let takeDownDue = false;
  let restoreS = 0;
  /** The story day the bag last looked for the scooter at the flat door; null: not yet. */
  let homeDay: string | null = null;
  let hinted = false;

  const active = (): boolean => ctx.story.objective() === MARKET_STEP;

  function clearRelay(): void {
    if (relay && relay !== 'pending') relay.dispose();
    relay = null;
  }

  const off = ctx.story.onStart((id) => {
    clearRelay();
    if (id === MARKET_STEP) {
      takeDownDue = false;
      phase = ctx.flags.has('coffee') ? 'sold' : 'idle';
      stagedTried = false;
      raiseStall();
      return;
    }
    closeChoice();
    // Not here: a cut may still fade out over the market (see the header).
    takeDownDue = stall !== null || staged;
  });

  /** The stall down and the vendor hidden again, if this part showed him. */
  function takeDown(): void {
    takeDownDue = false;
    lowerStall();
    if (!staged) return;
    staged = false;
    ctx.npcs.setHidden(VENDOR_ID, true);
  }

  /** The counter with its solid box and the tourists' flags: they stand while the step runs. */
  function raiseStall(): void {
    if (stall) return;
    const counter = buildCoffeeStall();
    const pennants = buildTouristFlags();
    const unsolid = solidBox(ctx, MARKET_STALL, placeAt(ctx, counter.object, MARKET_STALL),
      COUNTER_HALF);
    placeAt(ctx, pennants.object, TOURIST_FLAGS);
    stall = { counter, pennants, mill: installCoffeeMill(counter.object), unsolid };
  }

  /** Take the stall down: its box out of the physics world, the counter and flags freed. */
  function lowerStall(): void {
    if (!stall) return;
    stall.unsolid();
    stall.counter.dispose();
    stall.pennants.dispose();
    stall = null;
  }

  /** A third opt-in basket includes the after-hours joke at the shared flat. */
  function onKey(event: Event): void {
    const key = event as KeyboardEvent;
    if (phase !== 'choice' || key.repeat || key.ctrlKey || key.metaKey || key.altKey) return;
    const fob = key.code === 'Digit1' || key.code === 'Numpad1';
    const ofen = key.code === 'Digit3' || key.code === 'Numpad3';
    if (!fob && !ofen && key.code !== 'Digit2' && key.code !== 'Numpad2') return;
    key.preventDefault();
    key.stopImmediatePropagation();
    sell(fob, undefined, ofen);
  }

  function openChoice(): void {
    phase = 'choice';
    keys?.addEventListener('keydown', onKey, true);
  }

  function closeChoice(): void {
    if (phase !== 'choice') return;
    phase = 'idle';
    keys?.removeEventListener('keydown', onKey, true);
  }

  /**
   * The sale: the vendor answers the choice at once, then the bag goes where it rides. His face
   * follows the fob: approving once he has seen it, unimpressed if it stays in the pocket.
   */
  function sell(fob: boolean, box?: boolean, ofen = false): void {
    closeChoice();
    phase = 'sold';
    stall?.mill.grind();
    if (ofen) {
      ctx.wallet.pay('coffee + Ofen', PRICES.coffeeBag.value + PRICES.ofen.value);
      ctx.flags.set('ofen');
    } else ctx.wallet.pay('coffee', PRICES.coffeeBag.value);
    ctx.flags.set('coffee');
    const at = ctx.player();
    const boxed = box ?? (!at.riding && cargo.near(at.x, at.z, MARKET.boxM));
    if (!ctx.flags.has('coffee-box') && !ctx.flags.has('coffee-nephew')) {
      ctx.flags.set(boxed ? 'coffee-box' : 'coffee-nephew');
    }
    const lines: string[] = [];
    if (fob) lines.push(MARKET.fob);
    if (ofen) lines.push(MARKET.ofen);
    if (boxed) {
      // Without a scooter in reach (a debug call), the bag goes on the first one that comes.
      // Until the next morning it stays on the scooter it was loaded onto, not the flat's.
      homeDay = ctx.story.day();
      cargo.load(at.x, at.z, MARKET.boxM);
      lines.push(MARKET.box);
    } else {
      lines.push(MARKET.nephew);
    }
    const face = fob ? VENDOR_ART.approving : VENDOR_ART.unimpressed;
    lines.forEach((line, i) =>
      i === 0 ? queue.now(VENDOR, line, face) : queue.say(VENDOR, line, face));
    if (boxed && !hinted) {
      hinted = true;
      queue.say('', MARKET.hint);
    }
    relay = 'pending';
  }

  /** The vendor at his counter, once a run of the step. */
  function stage(): void {
    if (stagedTried) return;
    stagedTried = true;
    staged = ctx.npcs.moveTo(VENDOR_ID, VENDOR_SPOT.x, VENDOR_SPOT.z, VENDOR_SPOT.facing) &&
      ctx.npcs.setHidden(VENDOR_ID, false);
  }

  const bagRides = (): boolean =>
    ctx.flags.has('coffee-box') && BAG_DAYS.includes(ctx.story.day()) &&
    !ctx.story.passed('week-end');

  /**
   * The bag rides while its days last. Each new day it goes onto the scooter at the flat door,
   * which the flat parked there before the day began (wake); with none there it stays where it
   * rides, and after a reload it waits for a scooter to come near.
   */
  function keepBag(dt: number): void {
    if (!bagRides()) {
      if (cargo.loaded) cargo.unload();
      return;
    }
    const day = ctx.story.day();
    if (day !== homeDay) {
      homeDay = day;
      const door = ctx.flatDoor();
      if (door && cargo.load(door.x, door.z, MARKET.boxM)) return;
    }
    if (cargo.loaded) return;
    restoreS -= Math.max(dt, 0);
    if (restoreS > 0) return;
    restoreS = RESTORE_EVERY_S;
    const at = ctx.player();
    cargo.load(at.x, at.z, MARKET.boxM);
  }

  return {
    update(dt: number, interact: boolean): boolean {
      keepBag(dt);
      if (takeDownDue) takeDown();
      if (!active()) return false;
      // Staged at the step's start; here too, should the step have begun before this part.
      raiseStall();
      stage();
      stall?.mill.tick(dt);
      if (playerTo(ctx, TOURIST_FLAGS) < 40) stall?.pennants.tick(dt);
      if (phase === 'sold') {
        if (queue.busy) return false;
        if (relay === 'pending') relay = createMarketRelay(ctx.container, ctx.flags.has('coffee-box'));
        const handled = relay !== null;
        if (!relay || relay.update(dt, interact)) {
          clearRelay();
          ctx.story.complete(MARKET_STEP);
        }
        return handled;
      }
      const at = ctx.player();
      const toStall = playerTo(ctx, MARKET_STALL);
      if (phase === 'choice' && (at.riding || toStall > MARKET.leaveM)) closeChoice();
      const reach = phase === 'choice' ? MARKET.leaveM : MARKET.useM;
      if (!interact || at.riding || toStall > reach) return false;
      if (phase === 'idle') {
        queue.say(VENDOR, MARKET.tourists, VENDOR_ART.unimpressed);
        openChoice();
      } else {
        sell(true);
      }
      return true;
    },
    prompt(): string | null {
      if (!active() || ctx.player().riding) return null;
      // Reserve E while the relay is visible, including near the Market Hall taxi rank.
      if (relay && relay !== 'pending') return relay.prompt;
      const toStall = playerTo(ctx, MARKET_STALL);
      if (phase === 'choice') return toStall <= MARKET.leaveM ? MARKET.choice : null;
      return phase === 'idle' && toStall <= MARKET.useM ? MARKET.prompt : null;
    },
    buy(how: { fob?: boolean; box?: boolean } = {}): boolean {
      if (!active() || phase === 'sold') return false;
      if (phase === 'idle') queue.say(VENDOR, MARKET.tourists, VENDOR_ART.unimpressed);
      sell(how.fob === true, how.box);
      return true;
    },
    state: () => ({ phase, vendor: staged, stall: stall !== null, bag: cargo.loaded }),
    dispose(): void {
      off();
      clearRelay();
      closeChoice();
      takeDown();
      cargo.dispose();
    },
  };
}
