/**
 * Every how-to-play text of the game in one file (Felix, 2026-11-26: "We must explain all games
 * first."), so the cards, the menu's Games tab, the Controls tab and the guided first run of the
 * antenna game can be rewritten without touching code. {name} marks a value the code fills in.
 *
 * House rules: one sentence goal, three steps, the principle in everyday words (no protocol
 * numbers), self-irony only. Every card can be skipped at once (K), and nothing ever blocks on
 * it: learning stays optional for OGs.
 */
import type { IconName } from './icons';
import { HOWTO_ICONS } from './iconSlots';

/** Id of a game that explains itself. */
export type HowtoId =
  | 'levada'
  | 'mesh'
  | 'pingpong'
  | 'notices'
  | 'lockin'
  | 'decline'
  | 'catch'
  | 'seal'
  | 'bench'
  | 'convince';

/** Which tiny picture of the core idea the card draws (ui/howto-diagrams.ts). */
export type DiagramId = HowtoId;

/** One numbered step: the key caps to press (may be empty) and what happens. */
export interface HowtoStep {
  keys: readonly string[];
  text: string;
}

/** A control of the game, for the menu's Controls tab. */
export interface HowtoControl {
  keys: readonly string[];
  label: string;
}

/** One game's card. */
export interface HowtoEntry {
  title: string;
  /** Where and when the game comes up, a few words. */
  where: string;
  icon: IconName;
  /** One sentence: what you are trying to do. */
  goal: string;
  steps: readonly [HowtoStep, HowtoStep, HowtoStep];
  /** Caption under the picture: the principle the game teaches, in everyday words. */
  idea: string;
  /** Labels inside the picture, short. */
  diagram: Readonly<Record<string, string>>;
  /** Every key the game listens to; the Controls tab lists them under the title. */
  controls: readonly HowtoControl[];
  /** True once the game shows the card before its first play. False: data only, for now. */
  wired: boolean;
  /** Part of the intro film: the card pauses the film while it is open. */
  intro?: boolean;
}

/** Every game, in the order of the Games tab. */
export const HOWTO_IDS: readonly HowtoId[] = [
  'levada',
  'mesh',
  'pingpong',
  'notices',
  'lockin',
  'bench',
  'decline',
  'seal',
  'catch',
  'convince',
];

export const HOWTO: Readonly<Record<HowtoId, HowtoEntry>> = {
  levada: {
    title: 'The levada', where: 'The phone · Games', icon: HOWTO_ICONS.levada,
    goal: 'Leave one measure of water on each terrace.',
    steps: [
      { keys: [], text: 'Open a sluice to send one measure downhill.' },
      { keys: [], text: 'Watch which terrace gains water.' },
      { keys: [], text: 'Too much at the bottom? Refill the spring and try again.' },
    ],
    idea: 'An empty terrace has nothing to send.',
    diagram: {},
    controls: [{ keys: ['Enter'], label: 'Open the selected sluice' }],
    wired: true,
  },
  mesh: {
    title: 'First Light: antennas',
    where: 'The bay, from the cowork courtyard',
    icon: HOWTO_ICONS.firstLight,
    goal: 'Plant antennas where they can see each other, until four places of the bay hear the cowork.',
    steps: [
      { keys: ['E'], text: 'Take an antenna from the crate in the cowork courtyard.' },
      {
        keys: ['Q'],
        text: 'Hold Q to aim. Orange line: two antennas see each other. Red: something blocks, the sign says why.',
      },
      { keys: ['Q'], text: 'Let go of Q to plant it. Hold X next to it to pick it up again. Nothing is lost.' },
    ],
    idea: 'Radio never goes through hills or houses. Go high: stand below a diamond on a roof, Q puts it up there.',
    diagram: { see: 'they see each other', block: 'Hill.' },
    controls: [
      { keys: ['E'], label: 'Take an antenna at a crate' },
      { keys: ['Q'], label: 'Hold to see what it would hear, release to plant' },
      { keys: ['R'], label: 'Add a mast section, or turn a fallen antenna upright' },
      { keys: ['X'], label: 'Hold to pick an antenna up again' },
      { keys: ['B'], label: 'Say gm on the channel' },
      { keys: ['Tab'], label: 'Survey card and Builder notebook' },
      { keys: ['K'], label: 'Skip the guided first run' },
    ],
    wired: true,
  },
  pingpong: {
    // needs Pablo's release
    title: 'Table tennis with Pablo',
    where: 'The table in the cowork courtyard',
    icon: HOWTO_ICONS.pingpong,
    goal: 'First match: first to 3, win by 2. Mandatory, obviously.',
    steps: [
      { keys: ['Space'], text: 'The first serve waits for you. It hits the orange tape.' },
      {
        keys: ['A', 'D'],
        text: 'Move with keys or mouse. Line up your paddle and it hits automatically.',
      },
      // needs Pablo's release
      { keys: ['1', '2', '3'], text: 'Rematches go to 7. Pick how hard Pablo plays (chill, cohort, Demo Day).' },
    ],
    idea: 'The tape kicks the ball sideways. Use the edge of your paddle to aim wide.',
    diagram: { you: 'you', pablo: 'Pablo' },
    controls: [
      { keys: ['A', 'D'], label: 'Move the paddle (arrow keys and mouse work too)' },
      { keys: ['Space'], label: 'Serve or start. Retry a loss, continue a story win' },
      { keys: ['1', '2', '3'], label: 'Pick the difficulty in the lobby' },
      { keys: ['M'], label: 'Sound on or off' },
      { keys: ['Esc'], label: 'Leave the table' },
    ],
    wired: true,
  },
  notices: {
    title: 'Who changed the time?',
    where: 'Wednesday · Cowork courtyard',
    icon: HOWTO_ICONS.seal,
    goal: 'Find the fake 06:00 summons before the cat wins by default.',
    steps: [
      { keys: ['Click'], text: 'Open Captain’s notices. Compare Monday with the new notices.' },
      { keys: ['Click'], text: 'Check a seal. Did the captain sign these exact words?' },
      { keys: ['Click'], text: 'Spot a different key or changed words. Go back to BrainOrb.' },
    ],
    idea: 'Anyone can copy a photo. Change the time and the signature check fails.',
    diagram: { seal: '18:00', broken: '06:00' },
    controls: [{ keys: ['Click'], label: 'Open the notices, compare names or check a seal' }],
    wired: true,
  },
  lockin: {
    title: 'Lock-in: Proof of Coffee',
    where: 'Friday · Cowork annex',
    icon: HOWTO_ICONS.lockin,
    goal: 'Unlock the coffee cart. Three lamps check the payment, ledger and new coins.',
    steps: [
      { keys: ['A', 'D'], text: 'Turn to the west wall. Click your fob, then your box.' },
      { keys: ['1–6'], text: 'Pick an item from your bag, then click where it goes, or click a second item to combine them.' },
      { keys: ['S'], text: 'Sandwich can play for you. Press S to take over, then H for a hint.' },
    ],
    idea: 'A lamp checks a fingerprint. Same text in, same print out: lamp on. One letter changed: a stranger, lamp off.',
    diagram: { a: 'Hello', b: 'Cello', lamp: 'lamps' },
    controls: [
      { keys: ['A', 'D'], label: 'Turn to the next wall (arrow keys too)' },
      { keys: ['Click'], label: 'Look closer, use, press' },
      { keys: ['1–6'], label: 'Pick an item from the bag' },
      { keys: ['H'], label: 'A hint' },
      { keys: ['S'], label: 'Take the mouse back from Sandwich' },
      { keys: ['P'], label: 'Pause or resume the agent' },
      { keys: ['Enter'], label: 'Next move during the agent’s turn' },
      { keys: ['Space'], label: 'Skip the agent’s turn or hold to reveal objects' },
      { keys: ['Tab'], label: 'Move the focus; E or Enter presses it' },
      { keys: ['Up', 'Down'], label: 'Turn a dial' },
      { keys: ['Esc'], label: 'Back, and out to the courtyard' },
    ],
    wired: true,
  },
  bench: {
    title: 'Bench Day',
    where: 'The long table in the hacker corner',
    icon: HOWTO_ICONS.bench,
    goal: 'Get two radios on the bench talking, crawl a web page across, then mark what really ran.',
    steps: [
      { keys: ['E'], text: 'Open the bench at the long table in the hacker corner.' },
      { keys: [], text: 'Each step shows its own keys at the bottom. The crawl keeps going while you walk around.' },
      { keys: ['Z'], text: 'Bored or stuck? Z: the beanbag. The card still notes who did what.' },
    ],
    idea: 'A slow radio is still a road. Small pages arrive; big decks take the afternoon.',
    diagram: { a: 'radio', b: 'radio', page: 'page' },
    controls: [
      { keys: ['E'], label: 'Open the bench' },
      { keys: ['Z'], label: 'The beanbag shortcut' },
      { keys: ['Esc'], label: 'Leave the bench (the crawl keeps going)' },
    ],
    wired: true,
  },
  decline: {
    title: 'DECLINE!',
    where: 'The grey office, intro',
    icon: HOWTO_ICONS.decline,
    goal: 'Say no to the Time-Savings Bank before its meetings eat your afternoon.',
    steps: [
      { keys: ['Click'], text: 'Click the small orange cross on a meeting card.' },
      { keys: ['Enter'], text: 'Or press Enter: it declines the oldest card.' },
      { keys: [], text: 'A card nobody touches accepts itself. KA-CHUNK, half an hour gone.' },
    ],
    idea: 'Your time is yours. Saying no keeps it.',
    diagram: { card: 'Sync about syncs', flower: 'yours again' },
    controls: [
      { keys: ['Click'], label: 'Decline a card' },
      { keys: ['Enter'], label: 'Decline the oldest card' },
    ],
    wired: true,
    intro: true,
  },
  seal: {
    title: 'SEAL!',
    where: 'The plane, intro',
    icon: HOWTO_ICONS.seal,
    goal: 'Give your seal stone a pattern of your own, stamp your note, and never lend the stone.',
    steps: [
      { keys: ['Click'], text: 'Roll the die: the blank face of your stone gets a pattern nobody issued.' },
      { keys: [], text: 'The bank asks to borrow your stone. Just to verify you. NOPE.' },
      { keys: ['Click'], text: 'Stamp the gm napkin (or Enter). Watch the copies travel.' },
    ],
    idea: 'You make your own seal. Helpers only carry the note; change one word and the seal cracks.',
    diagram: { seal: 'gm', broken: 'gn' },
    controls: [
      { keys: ['Click'], label: 'Roll, seal' },
      { keys: ['Enter'], label: 'The same as a click' },
    ],
    wired: true,
    intro: true,
  },
  catch: {
    title: 'CATCH!',
    where: 'The flat door, Sunday',
    icon: HOWTO_ICONS.catch,
    goal: 'Catch the flat key Franchovy throws you.',
    steps: [
      { keys: [], text: 'Watch the key fly. An orange ring shrinks around your hand.' },
      { keys: ['Click'], text: 'Click (or Enter) while the key is inside the ring. SNAP.' },
      { keys: [], text: 'Too early and the key takes a bath in Franchovy’s espresso. On time: SNAP.' },
    ],
    idea: 'You hold your own key. It takes practice.',
    diagram: { ring: 'now!' },
    controls: [
      { keys: ['Click'], label: 'Catch' },
      { keys: ['Enter'], label: 'The same as a click' },
    ],
    // Not part of the intro film since arrival v3: the game plays it at the flat door.
    wired: true,
  },
  convince: {
    title: 'CONVINCE!',
    where: 'The taxi rank, Monday',
    icon: HOWTO_ICONS.convince,
    goal: 'He takes card or cash. Talk him into sats.',
    steps: [
      { keys: [], text: 'Senhor Tó has three objections. Each one comes with three answers.' },
      { keys: ['1', '2', '3'], text: 'Pick an answer. Everyday words light two letters of his TAXI sign.' },
      { keys: ['Esc'], text: 'Or point at the sticker on his rear window. He says yes in the end.' },
    ],
    idea: 'Money that arrives whole, now, person to person.',
    diagram: { sign: 'TAXI' },
    controls: [
      { keys: ['1', '2', '3'], label: 'Answer' },
      { keys: ['Esc'], label: 'Point at the sticker' },
      { keys: ['Space'], label: 'Next line' },
    ],
    wired: true,
  },
};

/** Words of the card and the Games tab. */
export const HOWTO_UI = {
  kicker: 'How to play',
  play: 'Got it, play',
  skip: 'Skip all cards (OG)',
  skipNote: 'K: no more how-to cards (the menu turns them on again)',
  close: 'Close',
  replay: 'Guided first run again',
  gamesLead:
    'Every game explains itself once, before its first play. Here you can read any card again. ' +
    'Learning is optional: OGs skip with K.',
  cardsRow: 'How-to cards',
  cardsNote: 'Show a card before the first play of each game.',
  resetRow: 'Seen cards',
  resetNote: 'Show every card again, as for a newcomer.',
  reset: 'Show all again',
  resetDone: 'Done. Every card shows again.',
  soon: 'coming soon',
  /** Under a game of the Games tab that waits for its week (quests/gates.ts). */
  opensIn: 'Opens in week {n}',
  idea: 'The idea',
  controls: 'Keys',
  /** Under the steps, in the intro: the film waits. */
  paused: 'The film waits for you · Esc skips the intro',
} as const;

/**
 * Who speaks a line of the guided first run: BitBlitBoi, the debugger who traces it to the wire.
 * The guide was Gigi's until 2026-12-10; it moved so no invented coaching sits in his mouth.
 */
export type Coach = 'BitBlitBoi';

/** One step of the guided first run of the antenna game: who says it, the line, the keys. */
export interface GuideLine {
  who: Coach;
  text: string;
  keys: readonly string[];
}

/**
 * The guided first run of First Light (mesh/tutorial.ts holds the step machine). One line each,
 * said by BitBlitBoi; the goal chip points at the target of the step.
 */
export const MESH_GUIDE = {
  crate: {
    who: 'BitBlitBoi',
    text: 'Antennas live in the crate in the cowork courtyard. I counted them. Twice. Follow the arrow, top left.',
    keys: [],
  },
  take: {
    who: 'BitBlitBoi',
    text: 'Press E: one antenna on your back. It wobbles. Not a bug. I checked.',
    keys: ['E'],
  },
  roof: {
    who: 'BitBlitBoi',
    text: 'Walk to the light beam by the cowork. You stand there, the antenna goes up on the roof. Radio loves height.',
    keys: [],
  },
  aim: {
    who: 'BitBlitBoi',
    text: 'Hold Q and look up. An orange line to the cowork antenna: they see each other. Red: something is in the way.',
    keys: ['Q'],
  },
  plant: { who: 'BitBlitBoi', text: 'See the orange line? Let go of Q. Plant it.', keys: ['Q'] },
  onair: {
    who: 'BitBlitBoi',
    text: 'On air! Your antenna talks to the cowork one. I tried to trace the wire. There is no wire.',
    keys: [],
  },
  fail: {
    who: 'BitBlitBoi',
    text: 'Now break one on purpose: take another, plant it in the street behind the cowork. The arrow knows.',
    keys: ['E', 'Q'],
  },
  pickup: {
    who: 'BitBlitBoi',
    text: 'Red, no line. The sign over it says why. Hold X next to it to take it back. Nothing is ever lost.',
    keys: ['X'],
  },
  goal: {
    who: 'BitBlitBoi',
    text: "Last job: put {names} on air, par {par}. The arrow, top left, points to the nearest. I'll read the logs.",
    keys: [],
  },
} as const satisfies Record<string, GuideLine>;

/** Extra words of the guided run. */
export const GUIDE_UI = {
  kicker: 'Guided first run',
  step: 'Step {n} of {total}',
  skip: 'K: skip the tour',
  next: 'Enter: next',
  /** The plant of the roof step did not go on air. */
  notYet: 'Not on air yet. Hold X to pick it up and try higher, on the cowork roof.',
  /** The deliberate failure went on air anyway. */
  onAirAnyway: 'On air anyway. Show-off. Hold X, pick it up, try where the arrow points.',
  crateTarget: 'Antenna crate',
  roofTarget: 'Cowork roof',
  laneTarget: 'Street behind the cowork',
  /** After the tour the Bay channel box is quiet outside play; the survey card says what next. */
  done: 'Tour done. Tab opens the survey card. It says what next.',
  skipped: 'Tour skipped. Tab opens the survey card. It says what next.',
  /** The coach's note under the pickup step: what the sign says, in the HUD where it is readable. */
  signSays: 'The sign says: “{sign}”',
  /** Cards were turned off before the antenna game: a hint where the tour lives. */
  offHint: 'How-to cards are off. Menu, Games tab: the guided antenna run is there.',
  /** The goal chip during the tour. */
  stakeTarget: 'Your red antenna',
  onAirTarget: 'Your antenna on the cowork roof',
} as const;

/**
 * The line under the Bay channel box during the guided run: what to do right now, in plain
 * words. While Q is held the box shows what the preview sees instead (mesh/lines.data.ts).
 */
export const GUIDE_NEXT = {
  crate: 'Next: walk to the antenna crate, the arrow top left points there',
  take: 'Next: press E at the crate, take an antenna',
  roof: 'Next: walk to the light beam by the cowork (arrow top left)',
  aim: 'Next: hold Q and look for the orange line',
  plant: 'Next: let go of Q to plant it',
  onair: 'Next: Enter, or wait a moment',
  failTake: 'Next: take another antenna at the crate (E)',
  failCarry: 'Next: carry it to the street behind the cowork (arrow), hold Q, let go',
  pickup: 'Next: stand next to the red antenna and hold X',
  goal: 'Next: Enter, or wait a moment',
  /** A correction asked for X. */
  note: 'Next: hold X next to that antenna, pick it up',
} as const;
