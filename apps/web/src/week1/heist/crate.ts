/**
 * Wednesday 07:00, the crate on the mole (docs/W1-DEMO-SPEC.md row 18, section 3.4). E at the
 * crate opens the dial panel, which explains itself before the first try. The code from Gigi's
 * signed shipping notice opens it; BrainOrb's hour gets Shadrach's look; a bica buys Shadrach's
 * copy of the notice; and after two wrong codes, or a minute after the panel first opened, LGTM
 * tries all hundred and says why two digits are no lock. Every way is a right way: the flags
 * say which one it was. Once the lid is up and the lines are said, the step ends. The crate
 * stands on the mole only while its step runs (rule 0.5): from Thursday on the adapters are
 * Friday's, on the lock-in's bench, not under an open lid at the harbour. It goes at the part's
 * first frame after another step started, never at that start itself: the next step starts
 * while the evening cut still fades out over the mole, and the hub runs no part under a cut, so
 * the crate goes once the player stands at the flat door.
 */
import { PRICES } from '../../wallet/prices.data';
import type { W1Flag } from '../flags';
import type { Week1Context } from '../types';
import { createDialView, type DialView } from './dial';
import { CRATE } from './lines.data';
import { CRATE_AT } from './places';
import { buildCrate, type CrateProp } from './props';
import type { LineQueue } from './talk';
import { type HeistPiece, type KeyTarget, placeAt, playerTo, solidBox, windowKeys } from './world';

/** The story step the crate ends. */
export const CRATE_STEP = 'harbour-crate';

/** What a code does at the lock. */
export type DialResult = 'open' | 'decoy' | 'wrong' | 'short';

/** How the crate opened. */
export type CrateWay = 'code' | 'bica' | 'lgtm';

/** The flag of each way in. */
export const WAY_FLAGS: Readonly<Record<CrateWay, W1Flag>> = {
  code: 'adapters-code',
  bica: 'adapters-bica',
  lgtm: 'adapters-lgtm',
};

/** Half extents of the crate's solid box, metres. */
const CRATE_HALF = [0.46, 0.33, 0.33] as const;

/** What a code does: too short, the code, BrainOrb's decoy, or any other. */
export function dialResult(code: string): DialResult {
  const digits = code.replace(/\D/g, '');
  if (digits.length < CRATE.digits) return 'short';
  if (digits === CRATE.code) return 'open';
  return digits === CRATE.decoy ? 'decoy' : 'wrong';
}

/** True once LGTM steps in: enough wrong codes, or the minute since the panel first opened. */
export function lgtmDue(fails: number, sinceOpenS: number | null): boolean {
  return fails >= CRATE.lgtmFails || (sinceOpenS !== null && sinceOpenS >= CRATE.lgtmS);
}

/** What the crate tells the debug API and the tests. */
export interface CrateState {
  phase: 'locked' | 'solving' | 'open';
  panel: boolean;
  digits: string;
  note: string;
  fails: number;
  /** Seconds since the panel first opened; null before. */
  sinceOpenS: number | null;
}

/** The crate as the heist drives it. */
export interface Crate extends HeistPiece {
  /** Try a code as E at the panel does; false if the crate is not the step or not locked. */
  dial(code: string): boolean;
  /** Pay Shadrach a bica; false if the crate is not the step or not locked. */
  bica(): boolean;
  state(): CrateState;
}

/** What the crate can be given instead of the page's own (tests). */
export interface CrateOptions {
  keys?: KeyTarget | null;
  view?: DialView;
}

/** The crate on the mole, its lid, its lock and its panel. */
export function createCrate(
  ctx: Week1Context,
  queue: LineQueue,
  options: CrateOptions = {},
): Crate {
  /** The crate and its solid box while it stands on the mole; null otherwise. */
  let crate: { prop: CrateProp; unsolid: () => void } | null = null;
  const keys = options.keys === undefined ? windowKeys() : options.keys;
  let view: DialView | null = options.view ?? null;

  let phase: CrateState['phase'] = ctx.flags.has('adapters') ? 'open' : 'locked';
  let panel = false;
  let digits = '';
  let note = '';
  let fails = 0;
  let sinceOpenS: number | null = null;
  /** Shadrach's nudge about the board, once a run of the step. */
  let nudged = false;
  /** Another step has started: the crate goes at the part's first frame after. */
  let lowerDue = false;

  const off = ctx.story.onStart((id) => {
    if (id !== CRATE_STEP) {
      // Not here: a cut may still fade out over the mole (see the header).
      lowerDue = crate !== null;
      return;
    }
    lowerDue = false;
    phase = ctx.flags.has('adapters') ? 'open' : 'locked';
    fails = 0;
    sinceOpenS = null;
    nudged = false;
    raise();
  });

  /** The crate on the mole with its solid box, its lid as the flag says. */
  function raise(): void {
    if (crate) return;
    const prop = buildCrate();
    const unsolid = solidBox(ctx, CRATE_AT, placeAt(ctx, prop.object, CRATE_AT), CRATE_HALF);
    prop.setOpen(ctx.flags.has('adapters'), true);
    crate = { prop, unsolid };
  }

  /** The crate off the mole: its box out of the physics world, the prop freed. */
  function lower(): void {
    lowerDue = false;
    if (!crate) return;
    crate.unsolid();
    crate.prop.dispose();
    crate = null;
  }

  function render(): void {
    if (panel) (view ??= createDialView(ctx.container)).show({ digits, note });
  }

  function onKey(event: Event): void {
    const key = event as KeyboardEvent;
    if (!panel || key.ctrlKey || key.metaKey || key.altKey) return;
    // The panel owns the keyboard: no move, no menu, no taxi under it. Key-ups still pass.
    key.preventDefault();
    key.stopImmediatePropagation();
    if (key.repeat) return;
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(key.code)?.[1];
    if (digit !== undefined) {
      digits = digits.length >= CRATE.digits ? digit : digits + digit;
      note = '';
      render();
    } else if (key.code === 'Backspace') {
      digits = digits.slice(0, -1);
      render();
    } else if (key.code === 'KeyE' || key.code === 'Enter' || key.code === 'NumpadEnter') {
      tryCode(digits);
    } else if (key.code === 'KeyB') {
      bica();
    } else if (key.code === 'Escape') {
      closePanel();
    }
  }

  function openPanel(): void {
    panel = true;
    digits = '';
    note = '';
    sinceOpenS ??= 0;
    keys?.addEventListener('keydown', onKey, true);
    render();
    if (!nudged && !ctx.flags.has('shipping')) {
      nudged = true;
      queue.say('SHADRACH', CRATE.unread);
    }
  }

  function closePanel(): void {
    if (!panel) return;
    panel = false;
    keys?.removeEventListener('keydown', onKey, true);
    view?.hide();
  }

  /** The lid comes up: the flags, the caption; the step ends once the lines are said. */
  function solve(way: CrateWay): void {
    phase = 'open';
    ctx.flags.set('adapters');
    if (!Object.values(WAY_FLAGS).some((flag) => ctx.flags.has(flag))) {
      ctx.flags.set(WAY_FLAGS[way]);
    }
    crate?.prop.setOpen(true);
    closePanel();
    queue.now('', CRATE.open);
  }

  /** LGTM tries all hundred codes, then the lid comes up. */
  function lgtm(): void {
    phase = 'solving';
    closePanel();
    crate?.prop.scan();
    queue.say('LGTM', CRATE.lgtm);
    queue.then(() => solve('lgtm'));
  }

  function tryCode(code: string): boolean {
    if (phase !== 'locked') return false;
    const result = dialResult(code);
    if (result === 'short') {
      note = CRATE.short;
      render();
      return true;
    }
    if (result === 'open') {
      digits = code;
      render();
      solve('code');
      return true;
    }
    fails += 1;
    crate?.prop.reject();
    digits = '';
    note = result === 'decoy' ? '' : CRATE.wrong;
    render();
    if (result === 'decoy') queue.now('SHADRACH', CRATE.decoyLine);
    if (lgtmDue(fails, null)) lgtm();
    return true;
  }

  function bica(): boolean {
    if (phase !== 'locked') return false;
    phase = 'solving';
    ctx.wallet.pay('bica', PRICES.bica.value);
    closePanel();
    queue.now('SHADRACH', CRATE.bica);
    queue.say('SHADRACH', CRATE.bicaCode);
    queue.then(() => solve('bica'));
    return true;
  }

  const active = (): boolean => ctx.story.objective() === CRATE_STEP;

  return {
    update(dt: number, interact: boolean): boolean {
      if (lowerDue) lower();
      if (!active()) {
        closePanel();
        return false;
      }
      // Raised at the step's start; here too, should the step have begun before this part.
      raise();
      // The lid follows the flag, also when it is set or cleared from outside.
      crate?.prop.setOpen(ctx.flags.has('adapters'));
      crate?.prop.tick(dt);
      if (phase === 'locked' && ctx.flags.has('adapters')) phase = 'open';
      if (phase === 'open') {
        // Open already (just now, or before a reload): the step ends once nothing is said.
        if (!queue.busy) ctx.story.complete(CRATE_STEP);
        return false;
      }
      if (sinceOpenS !== null) sinceOpenS += Math.max(dt, 0);
      const toCrate = playerTo(ctx, CRATE_AT);
      const atCrate = panel || toCrate <= CRATE.lgtmNearM;
      if (phase === 'locked' && atCrate && lgtmDue(0, sinceOpenS)) lgtm();
      if (panel) return true;
      if (interact && phase === 'locked' && !ctx.player().riding && toCrate <= CRATE.useM) {
        openPanel();
        return true;
      }
      return false;
    },
    prompt(): string | null {
      if (panel || phase !== 'locked' || !active() || ctx.player().riding) return null;
      return playerTo(ctx, CRATE_AT) <= CRATE.useM ? CRATE.prompt : null;
    },
    dial: (code) => active() && tryCode(code),
    bica: () => active() && bica(),
    state: () => ({ phase, panel, digits, note, fails, sinceOpenS }),
    dispose(): void {
      off();
      closePanel();
      view?.dispose();
      lower();
    },
  };
}
