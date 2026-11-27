/**
 * Game tuning of the bench, never physics: how the crawl, the hourglass and the Hundred feel.
 * Every value here is a placeholder [P] (docs/FIPS-RADIO-MISSION.md, section 10.1); facts live
 * in mesh/bench.data.ts and the duty-cycle percentages in mesh/rules.data.ts.
 */

/** One tunable with a note why it has this value. */
export interface Tune<T> {
  value: T;
  unit: string;
  note: string;
}

const tune = <T>(value: T, unit: string, note: string): Tune<T> => ({ value, unit, note });

export const FEEL = {
  // The crawl. The HUD always shows true minutes; only the bench clock runs faster for the deck.
  clockFactor: tune(3, 'real s per shown min', 'deck: 20 shown minutes in about one real minute'),
  pingRoundS: tune(5, 's', 'one 50/50 round, both ways, as flying dots'),
  rekeyPauseS: tune(1.4, 's', 'the one beat the bar stops while the keys change'),
  standupAt: tune(0.5, 'share of the deck', 'LGTM starts the standup right after the rekey'),
  sneakernetS: tune(6, 'real s', 'Franchovy on the scooter; shown as sneakernetMin'),
  sneakernetMin: tune(2, 'min', 'what the HUD promises for the USB stick'),
  waitRealSPerMin: tune(0.5, 'real s per shown min', 'waiting out the hour'),

  // Airtime cost model: what a byte costs on the air.
  rawKbps: tune(650, 'kb/s', 'read from the profile name FLRC-650; felix-bot to confirm'),
  overhead: tune(1.0, 'factor', 'file bytes to air bytes; felix-bot to confirm'),
  pingPackets: tune(400, 'packets', 'two rounds, 50 out and 50 back, each way'),
  sshBytes: tune(4096, 'B', 'handshake and session of one login; felix-bot to replace'),
  sshS: tune(5, 's', 'the login crawls this long on screen'),

  // LGTM's standup.
  agents: tune(14, 'agents', "BrainOrb's agents, all on board R"),
  messagesPerAgent: tune(2, 'messages', 'hello, and one ack for everybody else'),

  // Patience before a helper steps in; nothing ever hard-blocks.
  lgtmHelpsS: tune(14, 's', 'idle at the boards: LGTM powers them up for you'),
  autoHandshakeS: tune(10, 's', 'the hands find each other by themselves'),
  idleTypeS: tune(8, 's', 'uptime types itself'),
  typeCharS: tune(0.07, 's', 'auto-typing speed'),
  exitStampS: tune(2.5, 's', 'the exit 0 stamp stays on the terminal before the Hundred'),
  uptimeDays: tune(3, 'days', "board R's uptime"),
  shadrachAfterWrong: tune(2, 'tries', 'wrong stickers before Shadrach fills the card'),

  // Room gags while the files crawl: share of the file at which each line plays, in order.
  banter: {
    menu: tune([0.12, 0.3, 0.48, 0.66, 0.84] as const, 'share of the menu', 'one gag about every 30 s'),
    deck: tune([0.18, 0.34, 0.7, 0.88] as const, 'share of the deck', 'around the rekey and the standup'),
  },

  // The Hundred.
  gate: {
    beatS: tune(0.6, 's', 'one 511-byte packet per beat: a run is about a minute'),
    windowU: tune(10, 'needle units', 'half width of the green window'),
    trimRateU: tune(32, 'units per s', 'how fast a held key turns one trim'),
    stepBaseU: tune(4, 'units', 'drift step of each arrow at packet 21'),
    stepGrowU: tune(0.25, 'units per packet', 'the boards warm up; fair bot passes about 5 % at 60 and 144 Hz'),
    warnS: tune(1.2, 's', 'every event shows this long before it hits'),
    holds: tune(5, 'holds', 'Space skips one beat; at most this many per run'),
    eventFrom: tune(24, 'beat', 'first beat an event may hit'),
    eventTo: tune(96, 'beat', 'last beat an event may start'),
    extraEvents: tune(2, 'events', 'events besides the microwave, picked by the seed'),
    lgtmJumpU: tune(22, 'units', 'LGTM optimises the trim'),
    botReactionS: tune(0.25, 's', 'the fairness bot of the tests'),
  },
} as const;

/** Events of the Hundred: what interferes and for how many beats. */
export const GATE_EVENTS = {
  microwave: { beats: 3 },
  cat: { beats: 2 },
  speaker: { beats: 1 },
  lgtm: { beats: 1 },
  wifi: { beats: 1 },
} as const;

/** Kind of a gate event. */
export type GateEventKind = keyof typeof GATE_EVENTS;

/** LGTM's agents, in mute order; each one gets a plea. */
export const AGENT_IDS = [
  'rubber-duck',
  'standup-bot',
  'synergy',
  'yes-and',
  'ten-x',
  'emoji',
  'todo',
  'refactor-all',
  'vibe-check',
  'merge-conflict',
  'pager',
  'docs',
  'hallucinator',
  'sprint-planner',
] as const;
