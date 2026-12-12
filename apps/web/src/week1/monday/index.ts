/**
 * Monday of week 1 (docs/W1-DEMO-SPEC.md 6.1): the Walk (lido.ts, P3b) and then the barbecue
 * (bbq.ts, P3a), in that order. Every action reaches both; an E taken by the Walk is not offered
 * to the barbecue in the same frame. Neither package edits this file.
 */
import type { MondayDebug, Week1Context, Week1Part } from '../types';
import { createBbq } from './bbq';
import { createLido } from './lido';

/** Monday: the Walk, then the barbecue. */
export function createMonday(ctx: Week1Context): Week1Part & { readonly debug: MondayDebug } {
  const lido = createLido(ctx);
  const bbq = createBbq(ctx);
  const parts: readonly Week1Part[] = [lido, bbq];
  return {
    stubs: parts.flatMap((part) => part.stubs ?? []),
    update(dt: number, interact: boolean): boolean {
      let held = false;
      for (const part of parts) held = part.update(dt, interact && !held) || held;
      return held;
    },
    prompt: () => lido.prompt() ?? bbq.prompt(),
    act(action: string): boolean {
      let handled = false;
      for (const part of parts) handled = part.act(action) || handled;
      return handled;
    },
    chip: () => lido.chip?.() ?? bbq.chip?.() ?? null,
    debug: { ...lido.debug, ...bbq.debug },
    dispose(): void {
      for (const part of parts) part.dispose();
    },
  };
}
