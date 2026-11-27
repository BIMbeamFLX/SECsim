/**
 * Monday barbecue at the Câmara de Lobos harbour (docs/ARRIVAL-V3.md C10 to C15, V3-6). The chef
 * is DECIDED as a new local; name, figure and lines are a PROPOSAL (STORY-BIBLE §4.18,
 * WRITING-GUIDE "Zé Espetada"). All lines in one editable file. Placeholder figure until a model
 * exists.
 */

export type BbqSpeaker = 'ze' | 'pablo' | 'flx600' | 'tourist';

export interface BbqLine {
  readonly who: BbqSpeaker;
  readonly text: string;
}

/** Chef, PROPOSAL: José Freitas, called Zé Espetada. */
export const CHEF = {
  name: 'Zé Espetada',
  fullName: 'José Freitas',
  confidence: 'proposal',
} as const;

/** C10: arriving at the grill. */
export const GRILL_BEAT: readonly BbqLine[] = [
  { who: 'ze', text: 'Smoke on the hill means food. Oldest network on the island.' },
  { who: 'ze', text: 'Poncha? Cash, sats or a story.' },
];

/** C10: after the poncha is paid. */
export const PONCHA_PAID: BbqLine = {
  who: 'ze',
  text: 'Laurel stick, salt, fire. Version one. Never needed an update.',
};

/** C11: Pablo at the folding table. */
export const PABLO_TABLE: BbqLine = {
  who: 'pablo',
  text: 'Table tennis is mandatory. Even at a barbecue. First to 3.',
};

/** C13: after the win; FLX600's badly timed joke follows from the npc/flx.data.ts pool. */
export const WON_BEAT: readonly BbqLine[] = [
  { who: 'pablo', text: "You're in. Friday is Demo Day. Ship something." },
  { who: 'pablo', text: 'Now eat. Zé gets offended if you leave hungry.' },
];

/** C13: the FLX600 hook, one line, then the free evening. */
export const FLX_HOOK: BbqLine = {
  who: 'flx600',
  text: 'Great match. In South Tyrol we lose quietly and blame the weather.',
};

/** C14: free evening extras, one per E at the grill, then the tourist gag. */
export const EVENING_LINES: readonly BbqLine[] = [
  { who: 'ze', text: 'You want the recipe? Watch me. Then it is yours. Nobody can take it back.' },
  { who: 'tourist', text: 'Fishing village. Done. Next.' },
];

/** Objective chip texts; the chip is never empty. */
export const CHIPS = {
  grill: 'Follow the smoke',
  poncha: 'Grab a poncha',
  pablo: 'Beat Pablo once',
  evening: 'Free evening · P: taxi home',
  sleep: 'Bed · E: sleep',
  tomorrow: 'Tomorrow: antenna run with Gigi',
} as const;

/** Story goals that open only from a given day of the cohort (Monday = 1). */
export const DAY_GATES: Readonly<Record<string, number>> = {
  'hear-pitch': 2,
  'lock-in': 4,
};
