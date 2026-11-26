/**
 * THE one data file of the bench (docs/FIPS-RADIO-MISSION.md, section 10): every fact felix-bot
 * measured on his lab bench on 2026-11-10, the EU radio rules he stated, and the open questions.
 * The bench, its claim card and its notebook read these values; a correction changes this file
 * only. Game tuning lives in bench/feel.data.ts, the duty-cycle percentages in rules.data.ts.
 *
 * Every measured fact is marked `review: 'pending felix-bot confirmation'`: two of his reports
 * on the 2026-11-10 bench disagree, and he has not said which one holds. When he confirms a value,
 * set its review to 'confirmed'; the notebook and the claim card drop the tag by themselves.
 *
 * Nothing of the finale belongs here.
 */

/** How far a fact can be trusted. */
export type FactConfidence = 'measured' | 'rule' | 'placeholder';

/** The three stickers of the claim card. */
export type Claim = 'running' | 'not-yet' | 'predicted';

/** Review mark of a measured fact until felix-bot has confirmed it. */
export const PENDING = 'pending felix-bot confirmation' as const;

/** Review state of a measured fact. */
export type Review = typeof PENDING | 'confirmed';

/** The bench day of the measurements. */
export const BENCH_DAY = '2026-11-10' as const;

/** One fact with its provenance. Code reads `value`; the notebook reads the rest. */
export interface Fact<T> {
  value: T;
  unit: string;
  /** Where the value comes from, for felix-bot and the docs; never shown. */
  source: string;
  /** Where the value comes from in player words: the notebook's Source column. */
  basis: string;
  confidence: FactConfidence;
  measuredOn: typeof BENCH_DAY | null;
  by: 'felix-bot' | null;
  /** The claim card answer this fact stands for, if any. */
  claim: Claim | null;
  /** Measured facts: pending until felix-bot confirms; null for rules and open flags. */
  review: Review | null;
  /** Only for rates: false says the value is never a speed that arrives. */
  isThroughput?: false;
}

const BENCH_SRC = `felix-bot bench report ${BENCH_DAY}, relayed by FLX 2026-11-26; two reports disagree, pending`;
const RULE_SRC = 'EU radio rule as stated by felix-bot (ERC Rec 70-03), relayed by FLX 2026-11-26';
const OPEN_SRC = 'open question to felix-bot, docs/FIPS-RADIO-MISSION.md section 12';

function measured<T>(value: T, unit: string, extra: Partial<Fact<T>> = {}): Fact<T> {
  return {
    value,
    unit,
    source: BENCH_SRC,
    basis: 'measured on the bench',
    confidence: 'measured',
    measuredOn: BENCH_DAY,
    by: 'felix-bot',
    claim: null,
    review: PENDING,
    ...extra,
  };
}

function law<T>(value: T, unit: string, extra: Partial<Fact<T>> = {}): Fact<T> {
  return {
    value,
    unit,
    source: RULE_SRC,
    basis: 'EU radio rules',
    confidence: 'rule',
    measuredOn: null,
    by: 'felix-bot',
    claim: null,
    review: null,
    ...extra,
  };
}

function open<T>(value: T, unit: string): Fact<T> {
  return {
    value,
    unit,
    source: OPEN_SRC,
    basis: 'not known yet',
    confidence: 'placeholder',
    measuredOn: null,
    by: null,
    claim: null,
    review: null,
  };
}

/** Every fact by key. Keys are stable: code, tests, the notebook and felix-bot refer to them. */
export const BENCH = {
  // 868 MHz band: FIPS ran end to end between two boards on one lab bench.
  'fips868.bandLabel': measured('868 MHz', 'text'),
  'fips868.rateMbps': measured(0.007, 'Mb/s', {
    isThroughput: false,
    basis: 'measured on the bench, end to end, wall clock',
  }),
  'fips868.freqMHz': measured(868.1, 'MHz'),
  'fips868.region': measured('EU-868', 'text'),
  'fips868.profile': measured('FLRC-650', 'text'),
  'fips868.airPacketB': measured(128, 'B'),
  'fips868.txDbm': measured(14, 'dBm'),
  'fips868.session': measured('initiator+responder', 'text'),
  'fips868.pingGate': measured(50, 'pings each way'),
  'fips868.lossPct': measured(0, '%'),
  'fips868.rekey': measured(true, 'flag'),
  'fips868.httpSizesB': measured([131072, 1048576] as readonly number[], 'B'),
  'fips868.httpExact': measured('3/3', 'transfers'),
  'fips868.httpStatus': measured(200, 'HTTP status'),
  'fips868.ssh': measured('exit 0', 'text'),
  'fips868.claim': measured<Claim>('running', 'sticker', { claim: 'running' }),

  // 2.4 GHz band: short runs pass, the strict gate does not.
  'fips24.bandLabel': measured('2.4 GHz', 'text'),
  'fips24.variantB': measured(511, 'B'),
  'fips24.passed': measured(20, 'packets of 20, each way'),
  'fips24.gatePackets': measured(100, 'packets'),
  'fips24.gateErrors': measured(0, 'errors allowed'),
  'fips24.gateStatus': measured('fails', 'text'),
  'fips24.rawAirMbps': measured(2.6, 'Mb/s', {
    isThroughput: false,
    basis: 'raw air rate of the radio, not what arrives',
  }),
  'fips24.claim': measured<Claim>('not-yet', 'sticker', { claim: 'not-yet' }),

  // The one test balloon: geometry proven, radio path asymmetric, not tested end to end.
  'testBalloon.rxBand': measured('2.4 GHz', 'text'),
  'testBalloon.txBand': measured('433 MHz', 'text'),
  'testBalloon.tcxoPpm': measured(0.5, 'ppm'),
  'testBalloon.budgetFactor': measured('50-60x', 'inside the frequency budget'),
  'testBalloon.supercapJ': measured(24.1, 'J'),
  'testBalloon.burstsPerDay': measured(1, 'per day'),
  'testBalloon.daylightOnly': measured(true, 'flag'),
  'testBalloon.claim': measured<Claim>('predicted', 'sticker', {
    claim: 'predicted',
    basis: 'the sums work; nobody tried the whole trip',
  }),

  // EU radio rules of the two lanes; the percentages are airtime.* in rules.data.ts.
  'rules.benchBand': law('868.0-868.6', 'MHz'),
  'rules.islandMHz': law(869.525, 'MHz', { basis: 'Meshtastic EU_868 default channel' }),
  'rules.windowS': law(3600, 's'),
  'rules.perTransmitter': law(true, 'flag'),

  // Open questions; null means nobody knows yet.
  'open.rateIsDutyBound': open<boolean | null>(null, 'flag'),
  'open.fastLaneTested': open(false, 'flag'),
  'open.sshAirtimeS': open<number | null>(null, 's'),
} as const satisfies Record<string, Fact<unknown>>;

/** Key of a bench fact. */
export type BenchKey = keyof typeof BENCH;

/** All fact keys, in file order. */
export const BENCH_KEYS = Object.keys(BENCH) as BenchKey[];

/** Rows of the claim card, in order, with the fact that holds the right sticker. */
export const CLAIM_ROWS = [
  { id: 'fips868', fact: 'fips868.claim' },
  { id: 'fips24', fact: 'fips24.claim' },
  { id: 'testBalloon', fact: 'testBalloon.claim' },
] as const satisfies readonly { id: string; fact: BenchKey }[];

/** Id of a claim card row. */
export type ClaimRow = (typeof CLAIM_ROWS)[number]['id'];

/** The right sticker of a row, read from the data. */
export function claimOf(row: ClaimRow): Claim {
  const entry = CLAIM_ROWS.find((r) => r.id === row);
  if (!entry) throw new Error(`unknown claim row ${row}`);
  return BENCH[entry.fact].value;
}

/** True if any fact of this group (key prefix) still waits for felix-bot. */
export function groupPending(prefix: string): boolean {
  return BENCH_KEYS.some((key) => key.startsWith(`${prefix}.`) && BENCH[key].review === PENDING);
}
