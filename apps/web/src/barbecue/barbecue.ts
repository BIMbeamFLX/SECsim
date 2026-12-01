/**
 * Monday barbecue state machine (V3-6), logic only: grill, poncha, Pablo's table, the welcome
 * match, the free evening, the ride home and sleep. Every phase has a next step and a chip; the
 * poncha never blocks (an empty wallet is trusted, see wallet pay()).
 */
import type { Art2dKey } from '../art2d';
import { pay, type WalletState } from '../wallet/logic';
import { PRICES } from '../wallet/prices.data';
import {
  CHIPS,
  DAY_GATES,
  EVENING_LINES,
  FLX_HOOK,
  GRILL_BEAT,
  PABLO_TABLE,
  PONCHA_PAID,
  WON_BEAT,
  type BbqLine,
  type BbqSpeaker,
} from './barbecue.data';

/**
 * Portrait beside a speaker's lines, like Dona Graça's on the swap (wallet/view.ts SPEAKER_ART):
 * Zé's badge (b4-ze, crew portrait framing, 160 px). Pablo has no likeness until his opt-in;
 * FLX600 and the tourist speak without one. Shown once the barbecue has a view; no scene yet.
 */
export const BBQ_SPEAKER_ART = {
  ze: 'portraits-ze',
  pablo: null,
  flx600: null,
  tourist: null,
} as const satisfies Record<BbqSpeaker, Art2dKey | null>;

export type BbqPhase = 'grill' | 'poncha' | 'pablo' | 'match' | 'evening' | 'home' | 'done';

export interface BbqState {
  phase: BbqPhase;
  wallet: WalletState;
  eveningIndex: number;
}

export type BbqEvent = 'arrive' | 'use' | 'match-won' | 'match-lost' | 'taxi' | 'sleep';

/** A fresh barbecue on the given wallet. */
export function createBarbecue(wallet: WalletState): BbqState {
  return { phase: 'grill', wallet, eveningIndex: 0 };
}

/** Advance on one event; returns the lines to say. Unknown events in a phase change nothing. */
export function stepBarbecue(s: BbqState, e: BbqEvent): BbqLine[] {
  switch (s.phase) {
    case 'grill':
      if (e !== 'arrive' && e !== 'use') return [];
      s.phase = 'poncha';
      return [...GRILL_BEAT];
    case 'poncha': {
      if (e !== 'use') return [];
      s.wallet = pay(s.wallet, 'poncha', PRICES.poncha.value, 'Monday').state;
      s.phase = 'pablo';
      return [PONCHA_PAID, PABLO_TABLE];
    }
    case 'pablo':
      if (e !== 'use') return [];
      s.phase = 'match';
      return [];
    case 'match':
      if (e !== 'match-won') return [];
      s.phase = 'evening';
      return [...WON_BEAT, FLX_HOOK];
    case 'evening': {
      if (e === 'taxi') {
        s.wallet = pay(s.wallet, 'taxi home', PRICES.taxiBay.value, 'Monday').state;
        s.phase = 'home';
        return [];
      }
      if (e !== 'use') return [];
      const line = EVENING_LINES[s.eveningIndex % EVENING_LINES.length];
      s.eveningIndex += 1;
      return line ? [line] : [];
    }
    case 'home':
      if (e !== 'sleep') return [];
      s.phase = 'done';
      return [];
    case 'done':
      return [];
  }
}

/** The objective chip for a phase; never empty. */
export function barbecueChip(phase: BbqPhase): string {
  const map: Record<BbqPhase, string> = {
    grill: CHIPS.grill,
    poncha: CHIPS.poncha,
    pablo: CHIPS.pablo,
    match: CHIPS.pablo,
    evening: CHIPS.evening,
    home: CHIPS.sleep,
    done: CHIPS.tomorrow,
  };
  return map[phase];
}

/** True when a story goal may run on this cohort day (Mapsky's pitch and the lock-in wait). */
export function goalOpenOnDay(goal: string, day: number): boolean {
  return day >= (DAY_GATES[goal] ?? 0);
}
