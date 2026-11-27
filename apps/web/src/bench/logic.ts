/**
 * Bench Day as a pure step machine (docs/FIPS-RADIO-MISSION.md, section 5): steps 1 to 7,
 * every shortcut as an edge, the crawl and the hourglass on a bench clock. No DOM, no time of
 * its own: reduce() takes the player's actions, tick() the seconds. Numbers come from
 * mesh/bench.data.ts (facts), mesh/rules.data.ts (duty cycles) and feel.data.ts (tuning).
 */
import { BENCH, type Claim, claimOf, CLAIM_ROWS, type ClaimRow } from '../mesh/bench.data';
import { RULES } from '../mesh/rules.data';
import { AGENT_IDS, FEEL } from './feel.data';
import { createGate, FREE_PACKETS, GATE_PACKETS, type GateInput, type GateOver, gateRng, type GateState, stepGate } from './gate';
import { BANTER, type LineId, type SpokenLine, spoken } from './lines.data';

/** The seven steps, then done. */
export type Step = 'antenna' | 'handshake' | 'ping' | 'crawl' | 'ssh' | 'hundred' | 'card' | 'done';
export const STEPS: readonly Step[] = ['antenna', 'handshake', 'ping', 'crawl', 'ssh', 'hundred', 'card', 'done'];

/** The two lanes of the 868 MHz band. */
export type Lane = 'bench' | 'island';

/** Shortcuts the player can take; the store remembers which. */
export type Shortcut =
  | 'plug'
  | 'crate'
  | 'autoHands'
  | 'beanbag'
  | 'skipBench'
  | 'sneakernet'
  | 'wait'
  | 'mute'
  | 'moveChat'
  | 'autoType'
  | 'shipProven'
  | 'certificate'
  | 'logOffer'
  | 'shadrachCard';

/** One file of the crawl. */
export type CrawlFile = 'menu' | 'deck';

/** Where the SSH login stands. */
export type SshPhase = 'login' | 'prompt' | 'uptime' | 'exit' | 'done';

/** Everything the bench remembers. */
export interface BenchState {
  step: Step;
  /** Shown seconds since the player sat down; runs fast during the deck. */
  clockS: number;
  /** Real seconds in the current step without progress, for the helpers. */
  idleS: number;
  // Step 1
  antennaL: boolean;
  antennaR: boolean;
  spareFound: boolean;
  smoked: number;
  // Step 2
  called: boolean;
  missed: number;
  // Step 3 and the second ping round of the crawl
  pingS: number | null;
  // Step 4
  file: CrawlFile | null;
  bytes: number;
  menuDone: boolean;
  rekeyed: boolean;
  rekeyS: number;
  secondPing: boolean;
  /** Room gags of the current file already past. */
  banter: number;
  standup: boolean;
  /** Bench clock when the hourglass ran dry, or null. */
  dryAt: number | null;
  waitS: number | null;
  hourRolled: boolean;
  sneakernetS: number | null;
  footFile: boolean;
  lanes: { link: Lane; chat: Lane };
  muted: number;
  /** Airtime board R really spent on each lane, seconds, with the bench clock. */
  spends: Record<Lane, { t: number; s: number }[]>;
  // Step 5
  ssh: SshPhase;
  sshS: number;
  typed: string;
  // Step 6
  gate: GateState | null;
  gateRuns: number;
  bestGate: number;
  lastGate: GateOver | null;
  microwaveAsked: boolean;
  gamePassed: boolean;
  // Step 7
  card: Record<ClaimRow, Claim | null>;
  wrong: number;
  filledBy: 'player' | 'shadrach' | null;
  shortcuts: Shortcut[];
}

/** What the player can do. */
export type BenchAction =
  | { type: 'antenna'; board: 'L' | 'R' }
  | { type: 'crate' }
  | { type: 'power' }
  | { type: 'plug' }
  | { type: 'call' }
  | { type: 'answer' }
  | { type: 'ping' }
  | { type: 'send' }
  | { type: 'chatLane'; lane: Lane }
  | { type: 'linkLane'; lane: Lane }
  | { type: 'mute'; n: number }
  | { type: 'wait' }
  | { type: 'sneakernet' }
  | { type: 'beanbag' }
  | { type: 'key'; char: string }
  | { type: 'enter' }
  | { type: 'gate' }
  | { type: 'microwaveOff' }
  | { type: 'certificate' }
  | { type: 'logOffer' }
  | { type: 'shipProven' }
  | { type: 'whiteboard' }
  | { type: 'sticker'; row: ClaimRow; sticker: Claim };

/** Result of an action or a tick: the new state and what is said. */
export interface Outcome {
  state: BenchState;
  lines: SpokenLine[];
}

// ---------------------------------------------------------------- arithmetic on the data

const [MENU_B, DECK_B] = BENCH['fips868.httpSizesB'].value;
/** End-to-end rate on the bench, bytes per shown second. */
export const RATE_BPS = (BENCH['fips868.rateMbps'].value * 1e6) / 8;
const WINDOW_S = BENCH['rules.windowS'].value;

/** Shown seconds a transfer of this size takes end to end on the bench. */
export function transferS(bytes: number): number {
  return bytes / RATE_BPS;
}

/** Airtime of these bytes at the raw rate, seconds [A on P]. */
export function airtimeS(bytes: number): number {
  return (bytes * 8 * FEEL.overhead.value) / (FEEL.rawKbps.value * 1000);
}

/** Airtime of the ping rounds: every packet is one air packet. */
export function pingAirtimeS(): number {
  return airtimeS(FEEL.pingPackets.value * BENCH['fips868.airPacketB'].value);
}

/** Airtime of the whole link session: menu, deck, pings and the SSH login. */
export function linkTotalS(): number {
  return airtimeS(MENU_B) + airtimeS(DECK_B) + pingAirtimeS() + airtimeS(FEEL.sshBytes.value);
}

/** Airtime of one agent's part of the standup. */
export function agentS(): number {
  return FEEL.messagesPerAgent.value * RULES['airtime.messageS'].value;
}

/** Airtime of the standup with n agents muted. */
export function chatS(muted: number): number {
  return Math.max(FEEL.agents.value - muted, 0) * agentS();
}

/** Duty cycle of a lane, percent, from rules.data.ts. */
export function lanePct(lane: Lane): number {
  return lane === 'bench' ? RULES['airtime.busyBandPct'].value : RULES['airtime.dutyCyclePct'].value;
}

/** Airtime budget of a lane per window, seconds. */
export function budgetS(lane: Lane): number {
  return (lanePct(lane) / 100) * WINDOW_S;
}

/** Sub-band text of a lane. */
export function laneBand(lane: Lane): string {
  return lane === 'bench' ? BENCH['rules.benchBand'].value : RULES['airtime.subBand'].value;
}

/** Fewest agents to mute so the link and the standup fit the bench lane together. */
export function minMutes(): number {
  for (let n = 0; n <= FEEL.agents.value; n += 1) {
    if (linkTotalS() + chatS(n) <= budgetS('bench') + 1e-9) return n;
  }
  return FEEL.agents.value;
}

/** True if the link runs where felix-bot measured it: the bench lane at 868.1 MHz. */
export function measuredHere(lane: Lane): boolean {
  return lane === 'bench';
}

/** A rolling airtime ledger: what one transmitter spent on one lane in the last window. */
export interface Hourglass {
  readonly budgetS: number;
  spend(t: number, s: number): boolean;
  used(t: number): number;
  left(t: number): number;
  fits(t: number, s: number): boolean;
}

/** An hourglass for a lane; spend() refuses airtime that would overflow the window. */
export function createHourglass(lane: Lane, windowS = WINDOW_S): Hourglass {
  const budget = budgetS(lane);
  const spends: { t: number; s: number }[] = [];
  const used = (t: number): number => spends.filter((e) => e.t > t - windowS).reduce((sum, e) => sum + e.s, 0);
  return {
    budgetS: budget,
    used,
    left: (t) => Math.max(budget - used(t), 0),
    fits: (t, s) => used(t) + s <= budget + 1e-9,
    spend(t, s): boolean {
      if (used(t) + s > budget + 1e-9) return false;
      spends.push({ t, s });
      return true;
    },
  };
}

/** Airtime a state's ledger shows for a lane now. */
export function spentS(state: BenchState, lane: Lane): number {
  return state.spends[lane].filter((e) => e.t > state.clockS - WINDOW_S).reduce((sum, e) => sum + e.s, 0);
}

/** Planned airtime of this hour on a lane: the link's reserve and the standup if it is there. */
export function demandS(state: Pick<BenchState, 'lanes' | 'muted' | 'standup' | 'hourRolled'>, lane: Lane): number {
  const link = state.lanes.link === lane ? linkTotalS() : 0;
  const chat = state.standup && !state.hourRolled && state.lanes.chat === lane ? chatS(state.muted) : 0;
  return link + chat;
}

/** A lane of board R that cannot carry this hour's plan, or null. */
export function dryLane(state: BenchState): Lane | null {
  if (state.hourRolled || !state.standup) return null;
  const lanes: Lane[] = [state.lanes.link, state.lanes.link === 'bench' ? 'island' : 'bench'];
  return lanes.find((lane) => demandS(state, lane) > budgetS(lane) + 1e-9) ?? null;
}

/**
 * True if any lane of board R is over its budget: the law silences the transmitter, so the
 * deck stops too. Moving the link away from an over-full lane does not dodge the rule.
 */
export function isDry(state: BenchState): boolean {
  return dryLane(state) !== null;
}

/** Whole minutes until the hour rolls over, counted from the first transmission. */
export function minutesToRefill(state: BenchState): number {
  const first = Math.min(...state.spends.bench.map((e) => e.t), ...state.spends.island.map((e) => e.t), state.clockS);
  return Math.max(Math.ceil((first + WINDOW_S - state.clockS) / 60), 1);
}

/** Bytes of the file now crawling. */
export function fileBytes(file: CrawlFile): number {
  return file === 'menu' ? MENU_B : DECK_B;
}

/** Share of the current file that arrived, 0 to 1. */
export function progress(state: BenchState): number {
  return state.file ? Math.min(state.bytes / fileBytes(state.file), 1) : state.menuDone ? 1 : 0;
}

/** Shown minutes left for the current file, rounded up. */
export function minutesLeft(state: BenchState): number {
  if (!state.file) return 0;
  return Math.ceil(transferS(fileBytes(state.file) - state.bytes) / 60);
}

// ---------------------------------------------------------------- the machine

/** A bench nobody sat at yet. */
export function createBench(): BenchState {
  return {
    step: 'antenna',
    clockS: 0,
    idleS: 0,
    antennaL: false,
    antennaR: false,
    spareFound: false,
    smoked: 0,
    called: false,
    missed: 0,
    pingS: null,
    file: null,
    bytes: 0,
    menuDone: false,
    rekeyed: false,
    rekeyS: 0,
    secondPing: false,
    banter: 0,
    standup: false,
    dryAt: null,
    waitS: null,
    hourRolled: false,
    sneakernetS: null,
    footFile: false,
    lanes: { link: 'bench', chat: 'bench' },
    muted: 0,
    spends: { bench: [], island: [] },
    ssh: 'login',
    sshS: 0,
    typed: '',
    gate: null,
    gateRuns: 0,
    bestGate: 0,
    lastGate: null,
    microwaveAsked: false,
    gamePassed: false,
    card: { fips868: null, fips24: null, testBalloon: null },
    wrong: 0,
    filledBy: null,
    shortcuts: [],
  };
}

function copy(state: BenchState): BenchState {
  return {
    ...state,
    lanes: { ...state.lanes },
    spends: { bench: [...state.spends.bench], island: [...state.spends.island] },
    card: { ...state.card },
    shortcuts: [...state.shortcuts],
  };
}

function used(state: BenchState, shortcut: Shortcut): void {
  if (!state.shortcuts.includes(shortcut)) state.shortcuts.push(shortcut);
}

function spend(state: BenchState, lane: Lane, s: number): void {
  if (s > 0) state.spends[lane].push({ t: state.clockS, s });
}

function go(state: BenchState, step: Step, lines: SpokenLine[]): void {
  state.step = step;
  state.idleS = 0;
  if (step === 'ssh') {
    state.ssh = 'login';
    state.sshS = 0;
    state.typed = '';
    lines.push(spoken('sys.sshLogin'));
  }
  if (step === 'hundred') lines.push(spoken('L11'), spoken('L12'));
  if (step === 'card') lines.push(spoken('L17'));
}

function say(lines: SpokenLine[], ...ids: LineId[]): void {
  for (const id of ids) lines.push(spoken(id));
}

/** The command the player types at board R's prompt. */
export function expectedCommand(phase: SshPhase): string | null {
  return phase === 'prompt' ? 'uptime' : phase === 'uptime' ? 'exit' : null;
}

/** Fill the card the way Shadrach does: from the data. */
function fillCard(state: BenchState, lines: SpokenLine[]): void {
  for (const row of CLAIM_ROWS) state.card[row.id] = claimOf(row.id);
  state.filledBy = 'shadrach';
  used(state, 'shadrachCard');
  say(lines, 'sys.shadrachFills', 'L18');
  state.step = 'done';
}

/** True if every row carries its right sticker. */
export function cardComplete(card: Record<ClaimRow, Claim | null>): boolean {
  return CLAIM_ROWS.every((row) => card[row.id] === claimOf(row.id));
}

/** Apply one action; anything that does not fit the step changes nothing. */
export function reduce(before: BenchState, action: BenchAction): Outcome {
  const state = copy(before);
  const lines: SpokenLine[] = [];
  const out = (): Outcome => ({ state, lines });

  // The beanbag works from anywhere before the card: at the boards it skips the whole bench.
  if (action.type === 'beanbag') {
    if (state.step === 'crawl') {
      used(state, 'beanbag');
      finishCrawl(state, lines, 'sys.beanbag');
    } else if (state.step !== 'card' && state.step !== 'done') {
      used(state, 'skipBench');
      say(lines, 'sys.skipBench');
      state.step = 'card';
      fillCard(state, lines);
    }
    return out();
  }

  switch (state.step) {
    case 'antenna':
      return antenna(state, action, lines);
    case 'handshake':
      if (action.type === 'call') {
        state.called = true;
        say(lines, 'sys.called');
      } else if (action.type === 'answer') {
        if (!state.called) {
          state.missed += 1;
          say(lines, 'sys.missed');
        } else {
          say(lines, 'sys.session');
          go(state, 'ping', lines);
        }
      }
      return out();
    case 'ping':
      if (action.type === 'ping' && state.pingS === null) {
        state.pingS = 0;
        say(lines, 'cap.pablo');
      }
      return out();
    case 'crawl':
      return crawl(state, action, lines);
    case 'ssh':
      return ssh(state, action, lines);
    case 'hundred':
      return hundred(state, action, lines);
    case 'card':
      if (action.type === 'sticker') {
        if (state.card[action.row] === claimOf(action.row)) return out();
        if (claimOf(action.row) === action.sticker) {
          state.card[action.row] = action.sticker;
          say(lines, 'sys.stuck');
          if (cardComplete(state.card)) {
            state.filledBy = 'player';
            say(lines, 'L18');
            state.step = 'done';
          }
        } else {
          state.wrong += 1;
          lines.push(spoken(`peel.${action.row}.${action.sticker}` as LineId));
          if (state.wrong >= FEEL.shadrachAfterWrong.value) fillCard(state, lines);
        }
      }
      return out();
    default:
      return out();
  }
}

function antenna(state: BenchState, action: BenchAction, lines: SpokenLine[]): Outcome {
  const out = (): Outcome => ({ state, lines });
  if (action.type === 'antenna') {
    state.idleS = 0;
    if (action.board === 'L' && !state.antennaL) {
      state.antennaL = true;
      say(lines, 'sys.antennaOn');
    } else if (action.board === 'R' && !state.antennaR) {
      if (state.spareFound) {
        state.antennaR = true;
        say(lines, 'sys.antennaOn');
      } else say(lines, 'cap.racoodni');
    }
  } else if (action.type === 'crate') {
    if (!state.spareFound) {
      state.spareFound = true;
      used(state, 'crate');
      say(lines, 'sys.crate');
    }
  } else if (action.type === 'power') {
    power(state, lines, null);
  } else if (action.type === 'plug') {
    used(state, 'plug');
    state.antennaL = true;
    state.antennaR = true;
    state.spareFound = true;
    say(lines, 'sys.plugged');
    power(state, lines, 'L1');
  }
  return out();
}

function power(state: BenchState, lines: SpokenLine[], smokeLine: LineId | null): void {
  if (state.antennaL && state.antennaR) {
    say(lines, 'sys.powered');
    go(state, 'handshake', lines);
    return;
  }
  state.smoked += 1;
  say(lines, 'sys.smoke');
  // BitBlitBoi said L1 when the player sat down; he repeats it only after the second puff.
  if (smokeLine) say(lines, smokeLine);
  else if (state.smoked > 1) say(lines, 'L1');
  state.idleS = 0;
}

function finishCrawl(state: BenchState, lines: SpokenLine[], why: LineId): void {
  if (!state.menuDone) spend(state, state.lanes.link, airtimeS(MENU_B));
  spend(state, state.lanes.link, airtimeS(state.file === 'deck' ? DECK_B - state.bytes : DECK_B));
  state.menuDone = true;
  state.file = null;
  state.bytes = 0;
  state.dryAt = null;
  state.waitS = null;
  state.sneakernetS = null;
  say(lines, why);
  go(state, 'ssh', lines);
}

function crawl(state: BenchState, action: BenchAction, lines: SpokenLine[]): Outcome {
  const out = (): Outcome => ({ state, lines });
  switch (action.type) {
    case 'send':
      if (state.file === null && !state.menuDone) {
        state.file = 'menu';
        state.bytes = 0;
        state.banter = 0;
        say(lines, 'L4');
      } else if (state.file === null && state.menuDone) {
        state.file = 'deck';
        state.bytes = 0;
        state.banter = 0;
        say(lines, 'feed.L20');
      }
      return out();
    case 'sneakernet':
      if (state.sneakernetS === null) {
        state.sneakernetS = FEEL.sneakernetS.value;
        used(state, 'sneakernet');
        say(lines, 'sys.sneakernet', 'L21');
      }
      return out();
    case 'chatLane':
      if (state.lanes.chat !== action.lane) {
        state.lanes.chat = action.lane;
        if (action.lane === 'island') {
          used(state, 'moveChat');
          say(lines, 'L9', 'feed.L19');
        } else say(lines, 'sys.chatBack');
        settle(state, lines);
      }
      return out();
    case 'linkLane':
      if (state.lanes.link !== action.lane) {
        state.lanes.link = action.lane;
        if (action.lane === 'island') say(lines, 'sys.notMeasured', 'L22');
        else say(lines, 'sys.measuredAgain');
        settle(state, lines);
      }
      return out();
    case 'mute': {
      const n = Math.round(Math.min(Math.max(action.n, 0), FEEL.agents.value));
      if (n === state.muted) return out();
      for (let i = state.muted; i < n; i += 1) lines.push(spoken(`plea.${AGENT_IDS[i]}` as LineId));
      state.muted = n;
      if (n > 0) used(state, 'mute');
      settle(state, lines);
      return out();
    }
    case 'wait':
      if (state.dryAt !== null && state.waitS === null) {
        state.waitS = minutesToRefill(state) * FEEL.waitRealSPerMin.value;
        used(state, 'wait');
        say(lines, 'sys.waiting');
      }
      return out();
    default:
      return out();
  }
}

/** After a lane or mute change: board R talks again if the plan fits. */
function settle(state: BenchState, lines: SpokenLine[]): void {
  if (state.dryAt !== null && !isDry(state)) {
    state.dryAt = null;
    state.waitS = null;
    say(lines, 'sys.airBack');
  } else if (state.dryAt === null && isDry(state)) {
    state.dryAt = state.clockS;
    lines.push(spoken('sys.dry', { min: minutesToRefill(state) }));
  }
}

function ssh(state: BenchState, action: BenchAction, lines: SpokenLine[]): Outcome {
  const out = (): Outcome => ({ state, lines });
  const want = expectedCommand(state.ssh);
  if (!want) return out();
  if (action.type === 'key') {
    const char = action.char.slice(0, 1);
    if (char === '\b') state.typed = state.typed.slice(0, -1);
    else if (state.typed.length < 24 && /^[ -~]$/.test(char)) state.typed += char;
    state.idleS = 0;
  } else if (action.type === 'enter') {
    runCommand(state, lines);
  }
  return out();
}

function runCommand(state: BenchState, lines: SpokenLine[], auto = false): void {
  const typed = state.typed.trim();
  state.typed = '';
  state.idleS = 0;
  if (state.ssh === 'prompt') {
    if (typed !== 'uptime') {
      say(lines, typed === '' ? 'sys.emptyCommand' : 'sys.notFound');
      return;
    }
    state.ssh = 'uptime';
    // Franchovy only praises the typing if the player typed.
    say(lines, 'sys.uptime', 'L16', auto ? 'L15.auto' : 'L15');
  } else if (state.ssh === 'uptime') {
    if (typed !== 'exit') {
      say(lines, typed === '' ? 'sys.emptyCommand' : 'sys.notFound');
      return;
    }
    state.ssh = 'done';
    state.sshS = 0;
    spend(state, state.lanes.link, airtimeS(FEEL.sshBytes.value));
    say(lines, 'sys.exit0');
  }
}

function hundred(state: BenchState, action: BenchAction, lines: SpokenLine[]): Outcome {
  const out = (): Outcome => ({ state, lines });
  const running = state.gate !== null && state.gate.over === null;
  switch (action.type) {
    case 'gate':
      if (!running) {
        state.gateRuns += 1;
        forgetGateRng(gateSeed(state));
        state.gate = createGate(gateSeed(state), state.microwaveAsked);
        state.lastGate = null;
        say(lines, 'sys.gateRules');
      }
      return out();
    case 'microwaveOff':
      if (!state.microwaveAsked && !running) {
        state.microwaveAsked = true;
        say(lines, 'sys.microwaveOff');
      }
      return out();
    case 'certificate':
      if (!running) {
        used(state, 'certificate');
        say(lines, 'L5', 'L6', 'sys.notAccepted');
      }
      return out();
    case 'logOffer':
      if (!running) {
        used(state, 'logOffer');
        say(lines, 'sys.logOffer', 'L13', 'sys.deleted');
      }
      return out();
    case 'shipProven':
      if (!running) {
        used(state, 'shipProven');
        state.gate = null;
        say(lines, 'sys.shipProven');
        go(state, 'card', lines);
      }
      return out();
    case 'whiteboard':
      if (!running && state.lastGate !== null) {
        state.gate = null;
        say(lines, 'sys.whiteboard');
        go(state, 'card', lines);
      }
      return out();
    default:
      return out();
  }
}

/** Seed of the next run, shown on the receipt. */
export function gateSeed(state: Pick<BenchState, 'gateRuns'>): string {
  return `bench-${state.gateRuns}`;
}

/** Advance the bench by dt real seconds; gate input only matters in the Hundred. */
export function tick(before: BenchState, dt: number, gateInput?: GateInput, gateRngFor?: (seed: string) => ReturnType<typeof gateRng>): Outcome {
  const state = copy(before);
  const lines: SpokenLine[] = [];
  const step = Math.max(dt, 0);
  state.idleS += step;
  switch (state.step) {
    case 'antenna':
      // LGTM "helps" an idle player by powering the boards first.
      if (state.idleS > FEEL.lgtmHelpsS.value && (!state.antennaL || !state.antennaR) && state.smoked === 0) {
        power(state, lines, 'L2');
      }
      break;
    case 'handshake':
      if (state.idleS > FEEL.autoHandshakeS.value) {
        used(state, 'autoHands');
        state.called = true;
        say(lines, 'sys.autoHands', 'sys.session');
        go(state, 'ping', lines);
      }
      break;
    case 'ping':
      if (state.pingS !== null) {
        state.pingS += step;
        state.clockS += step;
        if (state.pingS >= FEEL.pingRoundS.value) {
          state.pingS = null;
          spend(state, state.lanes.link, pingAirtimeS() / 2);
          say(lines, 'L3');
          go(state, 'crawl', lines);
        }
      }
      break;
    case 'crawl':
      crawlTick(state, step, lines);
      break;
    case 'ssh':
      sshTick(state, step, lines);
      break;
    case 'hundred':
      if (state.gate && !state.gate.over) {
        const rng = (gateRngFor ?? gateRngCache)(state.gate.seed);
        state.gate = stepGate(state.gate, gateInput ?? { sender: 0, receiver: 0, hold: false }, step, rng);
        if (state.gate.over) endGate(state, state.gate.over, lines);
      }
      break;
    default:
      break;
  }
  return { state, lines };
}

const rngs = new Map<string, ReturnType<typeof gateRng>>();
/** One drift stream per seed for the life of the page; a new run gets a new seed. */
function gateRngCache(seed: string): ReturnType<typeof gateRng> {
  let rng = rngs.get(seed);
  if (!rng) {
    rng = gateRng(seed);
    rngs.set(seed, rng);
  }
  return rng;
}

/** Forget the cached drift stream of a seed (a reset replays it from the start). */
export function forgetGateRng(seed: string): void {
  rngs.delete(seed);
}

function endGate(state: BenchState, over: GateOver, lines: SpokenLine[]): void {
  state.lastGate = over;
  state.bestGate = Math.max(state.bestGate, over.sent);
  forgetGateRng(state.gate?.seed ?? '');
  if (over.passed) {
    state.gamePassed = true;
    say(lines, 'sys.gamePass');
  } else {
    const values = gateValues(over);
    lines.push(spoken(over.cause === 'sender' || over.cause === 'receiver' ? 'sys.gateDrift' : `cause.${over.cause}` as LineId, values));
    lines.push(spoken('sys.gateFail', values));
    say(lines, 'L14');
    // Out of holds against the noise: the way out is the microwave, and someone says so.
    const drift = over.cause === 'sender' || over.cause === 'receiver';
    if (!drift && !state.microwaveAsked && (state.gate?.holdsLeft ?? 0) === 0) say(lines, 'sys.askMicrowave');
    if (state.gateRuns === 2) say(lines, 'cap.walk');
  }
}

/** Values the gate lines fill in. */
export function gateValues(over: GateOver): Record<string, string | number> {
  return {
    packet: over.packet ?? over.sent,
    by: over.outBy,
    sent: over.sent,
    gate: GATE_PACKETS,
    free: FREE_PACKETS,
    side: `${over.trimmed ? 'your own ' : ''}${over.cause === 'sender' ? 'sender' : 'receiver'} ${over.trimmed ? 'trim' : 'drift'}`,
  };
}

function crawlTick(state: BenchState, step: number, lines: SpokenLine[]): void {
  if (state.sneakernetS !== null) {
    state.sneakernetS -= step;
    if (state.sneakernetS <= 0) {
      state.footFile = true;
      finishCrawl(state, lines, 'sys.footFile');
    }
    return;
  }
  if (state.waitS !== null) {
    state.waitS -= step;
    state.clockS += step * (60 / FEEL.waitRealSPerMin.value);
    if (state.waitS <= 0) {
      state.hourRolled = true;
      state.waitS = null;
      say(lines, 'sys.hourRolled');
      settle(state, lines);
    }
    return;
  }
  if (!state.file) return;
  if (state.rekeyS > 0) {
    state.rekeyS -= step;
    if (state.rekeyS <= 0) {
      state.pingS = 0;
      state.secondPing = true;
    }
    return;
  }
  if (state.pingS !== null) {
    state.pingS += step;
    if (state.pingS >= FEEL.pingRoundS.value) {
      state.pingS = null;
      spend(state, state.lanes.link, pingAirtimeS() / 2);
      say(lines, 'sys.secondPing');
      // Right after the rekey LGTM's standup goes out through board R.
      state.standup = true;
      if (isDry(state)) {
        state.dryAt = state.clockS;
        say(lines, 'L8');
        lines.push(spoken('sys.dry', { min: minutesToRefill(state) }));
        say(lines, 'L10');
      } else say(lines, state.lanes.chat === 'island' ? 'feed.L19' : 'sys.standupFits');
    }
    return;
  }
  if (state.dryAt !== null) return;
  // The menu runs in real time, the deck on the compressed clock.
  const shown = state.file === 'menu' ? step : step * (60 / FEEL.clockFactor.value);
  const total = fileBytes(state.file);
  const before = state.bytes;
  state.bytes = Math.min(state.bytes + RATE_BPS * shown, total);
  state.clockS += shown;
  spend(state, state.lanes.link, airtimeS(state.bytes - before));
  banter(state, lines);
  if (state.file === 'deck' && !state.rekeyed && state.bytes >= total * FEEL.standupAt.value) {
    state.rekeyed = true;
    state.rekeyS = FEEL.rekeyPauseS.value;
    say(lines, 'sys.rekey', 'L7');
    return;
  }
  if (state.bytes >= total) {
    if (state.file === 'menu') {
      state.menuDone = true;
      state.file = null;
      state.bytes = 0;
      say(lines, 'sys.menuDone');
    } else {
      finishCrawl(state, lines, 'sys.deckDone');
    }
  }
}

/** The room gag whose share of the file just passed; after a resume only the newest one. */
function banter(state: BenchState, lines: SpokenLine[]): void {
  if (!state.file) return;
  const shares = FEEL.banter[state.file].value;
  const ids = BANTER[state.file];
  const share = state.bytes / fileBytes(state.file);
  let due: LineId | null = null;
  while (state.banter < shares.length && share >= shares[state.banter]) {
    due = ids[state.banter] ?? null;
    state.banter += 1;
  }
  if (due) say(lines, due);
}

function sshTick(state: BenchState, step: number, lines: SpokenLine[]): void {
  if (state.ssh === 'login') {
    state.sshS += step;
    state.clockS += step;
    if (state.sshS >= FEEL.sshS.value) {
      state.ssh = 'prompt';
      state.idleS = 0;
      say(lines, 'sys.sshIn');
    }
    return;
  }
  if (state.ssh === 'done') {
    // The stamp lands and stays a moment; then the 2.4 GHz box.
    state.sshS += step;
    if (state.sshS >= FEEL.exitStampS.value) go(state, 'hundred', lines);
    return;
  }
  const want = expectedCommand(state.ssh);
  if (!want) return;
  // Idle at the prompt: the command types itself, one letter at a time, then Enter.
  if (state.idleS > FEEL.idleTypeS.value) {
    if (!want.startsWith(state.typed)) state.typed = '';
    const next = want.slice(0, state.typed.length + 1);
    state.typed = next;
    state.idleS = FEEL.idleTypeS.value - FEEL.typeCharS.value;
    if (state.typed === want) {
      used(state, 'autoType');
      state.idleS = 0;
      runCommand(state, lines, true);
    }
  }
}

/** Every action the step offers now, shortcuts included; the tests walk these. */
export function actionsFor(state: BenchState): BenchAction[] {
  const all: BenchAction[] = [];
  if (state.step !== 'card' && state.step !== 'done') all.push({ type: 'beanbag' });
  switch (state.step) {
    case 'antenna':
      all.push({ type: 'antenna', board: 'L' }, { type: 'antenna', board: 'R' }, { type: 'crate' }, { type: 'power' }, { type: 'plug' });
      break;
    case 'handshake':
      all.push({ type: 'call' }, { type: 'answer' });
      break;
    case 'ping':
      all.push({ type: 'ping' });
      break;
    case 'crawl':
      all.push(
        { type: 'send' },
        { type: 'sneakernet' },
        { type: 'chatLane', lane: state.lanes.chat === 'bench' ? 'island' : 'bench' },
        { type: 'linkLane', lane: state.lanes.link === 'bench' ? 'island' : 'bench' },
        { type: 'mute', n: minMutes() },
        { type: 'mute', n: minMutes() - 1 },
        { type: 'wait' },
      );
      break;
    case 'ssh':
      all.push({ type: 'key', char: 'x' }, { type: 'enter' });
      break;
    case 'hundred':
      all.push(
        { type: 'gate' },
        { type: 'microwaveOff' },
        { type: 'certificate' },
        { type: 'logOffer' },
        { type: 'shipProven' },
        { type: 'whiteboard' },
      );
      break;
    case 'card':
      for (const row of CLAIM_ROWS) {
        for (const sticker of ['running', 'not-yet', 'predicted'] as const) all.push({ type: 'sticker', row: row.id, sticker });
      }
      break;
    default:
      break;
  }
  return all;
}
