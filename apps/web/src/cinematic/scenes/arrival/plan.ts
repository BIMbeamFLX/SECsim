/**
 * The arrival handover for a running game: computed once per host from its roads, locations
 * and ground, then applied by the director (shot 26 start, or a skip) and the arrival set.
 */
import type { Road, WorldLocation } from '../../../world/format';
import type { HandoverHooks, WorldHost } from '../../engine/types';
import {
  type ArrivalHandover,
  applyHandoverWorld,
  arrivalHandover,
  type HandoverTarget,
  startPlay,
} from './handover';

/** A world host that also offers the world data and the handover hooks of the game. */
export interface ArrivalWorldHost extends WorldHost {
  readonly data: { readonly roads: readonly Road[]; readonly locations: readonly WorldLocation[] };
  readonly handoverTarget: HandoverTarget;
}

/** True if the host can take the arrival handover (trailer, goal, Gigi). */
export function isArrivalHost(host: WorldHost): host is ArrivalWorldHost {
  const candidate = host as Partial<ArrivalWorldHost>;
  return candidate.data !== undefined && candidate.handoverTarget !== undefined;
}

const plans = new WeakMap<WorldHost, ArrivalHandover | null>();

/** The handover for this host, or null if its world lacks the spawn road or the goal. */
export function arrivalPlan(host: WorldHost): ArrivalHandover | null {
  if (plans.has(host)) return plans.get(host) ?? null;
  let plan: ArrivalHandover | null = null;
  if (isArrivalHost(host)) {
    try {
      plan = arrivalHandover({
        roads: host.data.roads,
        locations: host.data.locations,
        heightAt: (x, z) => host.heightAt(x, z),
      });
    } catch {
      plan = null;
    }
  }
  plans.set(host, plan);
  return plan;
}

/** Director hooks that stage and start play with the arrival handover. */
export function arrivalHooks(): HandoverHooks {
  return {
    stage(host: WorldHost): boolean {
      const plan = arrivalPlan(host);
      if (!plan || !isArrivalHost(host)) return false;
      try {
        applyHandoverWorld(host.handoverTarget, plan);
        return true;
      } catch {
        return false;
      }
    },
    play(host: WorldHost, skipped: boolean): boolean {
      const plan = arrivalPlan(host);
      if (!plan || !isArrivalHost(host)) return false;
      const target = host.handoverTarget;
      // On a natural end the intro overlay shows the hint and Gigi's line itself.
      const quiet: HandoverTarget = { ...target, showHint: () => {}, say: () => {} };
      try {
        startPlay(skipped ? target : quiet, plan);
        return true;
      } catch {
        return false;
      }
    },
  };
}
