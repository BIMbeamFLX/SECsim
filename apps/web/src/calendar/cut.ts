/**
 * The day cut: fade to black, a caption over the black, the sky's hour and the player's new
 * place, then fade back in. It draws on the taxi's black and caption (taxi/view.ts), so a cut
 * looks like a taxi ride. While it runs it holds the input; Space ends it at once, but only
 * once it has drawn a frame: the Space that skipped the beat whose action started the cut must
 * not end the cut too. The week 1 hub runs "day-cut" with EVENING (days.ts) and the flat door;
 * the Monday and Friday cuts pass their own caption, hour and point.
 */
import type { TaxiView } from '../taxi/view';

/** What a cut draws on: the taxi view's black and caption. */
export type CutScreen = Pick<TaxiView, 'setBlack' | 'setCaption'>;

/** One cut: the caption, the sky hour after it, where the player stands and looks. */
export interface CutShot {
  caption: string;
  hours: number;
  x: number;
  z: number;
  /** Camera yaw at the new place (forward is -sin, -cos). */
  yaw: number;
  /** Seconds of black with the caption; default CUT.holdS. */
  holdS?: number;
}

/** Timing of a cut, seconds. */
export const CUT = {
  /** Fade to black and back. */
  fadeS: 0.45,
  /** Black with the caption. */
  holdS: 1.6,
} as const;

/** Part of a cut: fading out, black with the caption, fading in. */
export type CutPhase = 'out' | 'hold' | 'in';

/** A cut `t` seconds in: its phase, the black (0 clear, 1 black), the caption; null once over. */
export function cutFrame(
  t: number,
  holdS: number = CUT.holdS,
  fadeS: number = CUT.fadeS,
): { phase: CutPhase; black: number; caption: boolean } | null {
  if (t < fadeS) return { phase: 'out', black: Math.max(t, 0) / fadeS, caption: false };
  if (t < fadeS + holdS) return { phase: 'hold', black: 1, caption: true };
  if (t < 2 * fadeS + holdS) {
    return { phase: 'in', black: 1 - (t - fadeS - holdS) / fadeS, caption: false };
  }
  return null;
}

/** What a cut needs from the game. */
export interface CutPorts {
  screen: CutScreen;
  setTime(hours: number): void;
  placePlayer(x: number, z: number, yaw: number): void;
}

/** A running day cut. */
export interface DayCut {
  readonly active: boolean;
  /** True once the running cut has drawn a frame: from then on Space may end it. */
  readonly skippable: boolean;
  /** Start a cut; resolves once the screen is clear. A cut still running is finished first. */
  run(shot: CutShot): Promise<void>;
  /**
   * One frame; `skip` (Space) ends a skippable cut at once and is ignored before its first
   * frame. True while the cut holds the input.
   */
  update(dt: number, skip: boolean): boolean;
  dispose(): void;
}

/** The day cut over these ports; nothing shows until run(). */
export function createDayCut(ports: CutPorts): DayCut {
  let shot: CutShot | null = null;
  let t = 0;
  let placed = false;
  /** The running cut has drawn a frame. */
  let drawn = false;
  let done: (() => void) | null = null;

  /** The clock and the place change once, in the black (or at a skip). */
  function place(): void {
    if (!shot || placed) return;
    placed = true;
    ports.setTime(shot.hours);
    ports.placePlayer(shot.x, shot.z, shot.yaw);
  }

  function finish(): void {
    place();
    ports.screen.setBlack(0);
    ports.screen.setCaption(null);
    shot = null;
    const resolve = done;
    done = null;
    resolve?.();
  }

  return {
    get active(): boolean {
      return shot !== null;
    },
    get skippable(): boolean {
      return shot !== null && drawn;
    },
    run(next: CutShot): Promise<void> {
      if (shot) finish();
      shot = next;
      t = 0;
      placed = false;
      drawn = false;
      ports.screen.setBlack(0);
      return new Promise((resolve) => {
        done = resolve;
      });
    },
    update(dt: number, skip: boolean): boolean {
      if (!shot) return false;
      if (skip && drawn) {
        finish();
        return true;
      }
      t += Math.max(dt, 0);
      const frame = cutFrame(t, shot.holdS ?? CUT.holdS);
      if (!frame) {
        finish();
        return true;
      }
      if (frame.phase !== 'out') place();
      ports.screen.setBlack(frame.black);
      ports.screen.setCaption(frame.caption ? shot.caption : null);
      drawn = true;
      return true;
    },
    dispose(): void {
      if (shot) finish();
    },
  };
}
