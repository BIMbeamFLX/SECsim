/**
 * The week 1 hub (docs/W1-DEMO-SPEC.md 6.1): the parts of the week in one fixed order, Monday
 * (the Walk, then the barbecue), the heist, Friday. Every beat action reaches every part, never
 * first-true-wins. The hub itself stages Gigi's kick-off while its step runs (kickoff/stage.ts),
 * runs the day cut ("day-cut": the evening at the flat door), shows each step's help line once
 * after the player was free that long on the step (no beat, nothing holding the input), and
 * books the arrival's swap once the story is past the ride. A part releases only what it
 * staged, and only while it still holds it.
 */
import { EVENING, isDay } from '../calendar/days';
import { createDayCut, type CutScreen } from '../calendar/cut';
import { stageKickoff } from '../kickoff/stage';
import { OBJECTIVES } from '../objectives/data';
import { KICKOFF_STEP } from '../talks/gates';
import { createTaxiView } from '../taxi/view';
import { isW1Flag } from './flags';
import { createFriday } from './friday';
import { createHeist } from './heist';
import { createMonday } from './monday';
import { w1Events } from './events';
import type { Week1Context, Week1DebugApi, Week1Part, Week1Spot } from './types';

export type { Week1Context, Week1DebugApi, Week1Part } from './types';

/** Seconds on one step before its help line shows, unless the step names its own. */
export const HELP_AFTER_S = 60;

/** The help line of each step that has one (ObjectiveDef.help). */
const HELP = new Map(
  OBJECTIVES.flatMap((def) => (def.help ? [[def.id, def.help] as const] : [])),
);

/** What the hub needs beyond the parts' context. */
export interface Week1HubOptions {
  /** Book the arrival's swap if none exists (wallet.arrive). */
  arrive(day: string): void;
  /** Show a step's help line: who says it and the line. */
  help(by: string, line: string): void;
  /** True while a story beat plays: the help clock waits. */
  scripted(): boolean;
  /** Flags to set at boot (?flags=, QA only); unknown names are ignored. */
  flags?: readonly string[];
  /** What a cut draws on; default a taxi view of its own in the HUD. */
  screen?: CutScreen;
  /** Where Space is heard to end a cut early; default window, none without one. */
  keys?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
}

/** The hub as the game sees it. */
export interface Week1 {
  /**
   * One frame; true while a cut or a part holds the input or took this E. `held`: something
   * outside week 1 holds the input this frame (a talk, the lock-in, the match, the taxi, a
   * card), so the help clock waits.
   */
  update(dt: number, interact: boolean, held: boolean): boolean;
  /** The first part's prompt, or null. */
  prompt(): string | null;
  /** A beat action to the hub and every part; true if any handled it. */
  act(action: string): boolean;
  /** A part's chip line that replaces the objective's, or null. */
  chip(): string | null;
  readonly debug: Week1DebugApi;
  dispose(): void;
}

/** The parts' context without what the hub adds: the cut and the events. */
export type Week1Ports = Omit<Week1Context, 'cut' | 'events'>;

/** Build the hub and its parts over the game's ports. */
export function createWeek1(ports: Week1Ports, options: Week1HubOptions): Week1 {
  // The cut draws on a taxi view of its own: the taxi's fade and caption, not its ride.
  const view = options.screen ? null : createTaxiView(ports.container, true);
  const dayCut = createDayCut({
    screen: options.screen ?? view ?? { setBlack() {}, setCaption() {} },
    setTime: (hours) => ports.setTime(hours),
    placePlayer: (x, z, yaw) => ports.placePlayer(x, z, yaw),
  });
  const ctx: Week1Context = {
    ...ports,
    cut: (shot) => dayCut.run(shot),
    events: w1Events,
  };
  for (const flag of options.flags ?? []) if (isW1Flag(flag)) ctx.flags.set(flag);

  // Set up the courtyard at wake-up. The annex welcome must not reset any actors in view.
  let assembled = false;
  const offKickoff = ctx.story.onStart((id) => {
    if (id === KICKOFF_STEP && assembled) {
      // A jump into the talk can hide the two flatmates. Keep their reserved seats.
      ctx.npcs.setHidden('brainorb', false);
      ctx.npcs.setHidden('franchovy', false);
      return;
    }
    const walkingIn = id === 'go-to-cowork';
    assembled = walkingIn || id === KICKOFF_STEP;
    stageKickoff(ctx.npcs, assembled, walkingIn);
  });
  const monday = createMonday(ctx);
  const heist = createHeist(ctx);
  const friday = createFriday(ctx);
  const parts: readonly Week1Part[] = [monday, heist, friday];

  let skip = false;
  const keys = options.keys === undefined
    ? (typeof window === 'undefined' ? null : window)
    : options.keys;
  /**
   * Space ends a cut early: a fresh press, and only once the cut has drawn a frame. The story's
   * own listener runs first on the same press and may start a cut by skipping its beat; that
   * press must not end the cut too.
   */
  const onKey = (event: Event): void => {
    const key = event as KeyboardEvent;
    if (key.code !== 'Space' || key.repeat || key.ctrlKey || key.metaKey || key.altKey) return;
    if (dayCut.skippable) skip = true;
  };
  keys?.addEventListener('keydown', onKey);

  let arrived = false;
  /**
   * Once the story is past the ride, the swap the intro's handover books (spec, critic change
   * 11): without the intro (?intro=0, ?step=) the wallet would hold no sats. The wallet books
   * it only once, so a save that has it keeps its own.
   */
  function arrive(): void {
    if (arrived || !ctx.story.passed('ride-to-flat')) return;
    arrived = true;
    options.arrive('sunday');
  }

  let helpFor: string | null = null;
  let helpS = 0;
  const helped = new Set<string>();
  /**
   * The help line of the step, once, after its wait on the same step. Only time the player is
   * free counts: a talk, the room or the match may end the step, so its help must not pop up
   * in the middle of them and be used up there.
   */
  function updateHelp(dt: number, free: boolean): void {
    const id = ctx.story.objective();
    if (id !== helpFor) {
      helpFor = id;
      helpS = 0;
    }
    const help = id === null ? undefined : HELP.get(id);
    if (!help || id === null || helped.has(id) || !free) return;
    helpS += Math.max(dt, 0);
    if (helpS < (help.afterS ?? HELP_AFTER_S)) return;
    helped.add(id);
    options.help(help.by, help.line);
  }

  /** "day-cut": the evening of the step's day, at the flat door. */
  function eveningCut(): boolean {
    const door: Week1Spot | null = ctx.flatDoor();
    const day = ctx.story.day();
    if (!door) {
      ctx.setTime(EVENING.hours);
      return true;
    }
    const caption = isDay(day) ? EVENING.caption(day) : '';
    void dayCut.run({ caption, hours: EVENING.hours, ...door });
    return true;
  }

  return {
    update(dt: number, interact: boolean, held: boolean): boolean {
      arrive();
      const skipNow = skip;
      skip = false;
      if (dayCut.update(dt, skipNow)) return true;
      let mine = false;
      for (const part of parts) mine = part.update(dt, interact && !mine) || mine;
      updateHelp(dt, !held && !mine && !options.scripted());
      return mine;
    },
    prompt(): string | null {
      if (dayCut.active) return null;
      for (const part of parts) {
        const line = part.prompt();
        if (line !== null) return line;
      }
      return null;
    },
    act(action: string): boolean {
      let handled = action === 'day-cut' && eveningCut();
      if (action === 'annex-cut') {
        const walk = OBJECTIVES.find((step) => step.id === 'to-lido');
        if (walk?.startAt && walk.hours !== undefined) {
          void dayCut.run({ ...walk.startAt, hours: walk.hours, caption: 'Coffee break', holdS: 0.75 });
          handled = true;
        }
      }
      for (const part of parts) handled = part.act(action) || handled;
      return handled;
    },
    chip(): string | null {
      for (const part of parts) {
        const line = part.chip?.() ?? null;
        if (line !== null) return line;
      }
      return null;
    },
    debug: {
      state: () => ({
        objective: ctx.story.objective(),
        day: ctx.story.day(),
        flags: [...ctx.flags.list()],
        cutting: dayCut.active,
        helped: [...helped],
        stubs: parts.flatMap((part) => part.stubs ?? []),
      }),
      flags: () => [...ctx.flags.list()],
      set: (flag) => isW1Flag(flag) && ctx.flags.set(flag),
      clear(flag): boolean {
        if (!isW1Flag(flag)) return false;
        ctx.flags.clear(flag);
        return true;
      },
      reset: () => ctx.flags.reset(),
      monday: monday.debug,
      heist: heist.debug,
      friday: friday.debug,
    },
    dispose(): void {
      offKickoff();
      keys?.removeEventListener('keydown', onKey);
      for (const part of parts) part.dispose();
      dayCut.dispose();
      view?.dispose();
    },
  };
}
