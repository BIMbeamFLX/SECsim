/**
 * The bench in the world HUD: a progress chip in the notice slot next to the mesh chip, so the
 * crawl shows while the player walks the cowork, and the notebook page as rows shaped like the
 * mesh notebook's NotebookRow. The rows are generated from mesh/bench.data.ts.
 */
import { BENCH, BENCH_KEYS, type BenchKey, type Fact, type FactConfidence, PENDING } from '../mesh/bench.data';
import { icon } from '../ui/icons';
import { BENCH_CHIP_ICON } from '../ui/iconSlots';
import { hudSlot } from '../ui/slots';
import { FEEL } from './feel.data';
import { type BenchState, isDry, measuredHere, minutesLeft, minutesToRefill, progress } from './logic';
import { fill, NOTEBOOK_WORDS, UI } from './lines.data';

/** One row of the bench notebook, shaped like the mesh notebook's rows. */
export interface BenchNotebookRow {
  key: BenchKey;
  say: string;
  term: string;
  value: string;
  source: string;
  confidence: FactConfidence;
  /** 'pending felix-bot confirmation' until he confirms; null otherwise. */
  review: string | null;
}

/** The notebook groups in page order; open questions last. */
export const NOTEBOOK_GROUPS = ['fips868', 'fips24', 'rules', 'testBalloon', 'open'] as const;

function valueText(fact: Fact<unknown>): string {
  const v = fact.value;
  const shown = Array.isArray(v)
    ? v.map((n) => (typeof n === 'number' ? n.toLocaleString('en-US') : String(n))).join(' and ')
    : typeof v === 'boolean'
      ? v
        ? 'yes'
        : 'no'
      : v === null
        ? 'not known yet'
        : String(v);
  const text = fact.unit === 'text' || fact.unit === 'flag' || v === null ? shown : `${shown} ${fact.unit}`;
  // A raw air rate never stands alone as a number.
  return fact.isThroughput === false ? `${text}, raw air rate` : text;
}

/** The notebook rows of one group, in file order. */
export function notebookRows(group: (typeof NOTEBOOK_GROUPS)[number]): BenchNotebookRow[] {
  return BENCH_KEYS.filter((key) => key.startsWith(`${group}.`) && !key.endsWith('.claim')).map((key) => {
    const fact: Fact<unknown> = BENCH[key];
    const words = NOTEBOOK_WORDS[key];
    return {
      key,
      say: words.say,
      term: words.term,
      value: valueText(fact),
      source: fact.basis,
      confidence: fact.confidence,
      review: fact.review === PENDING ? PENDING : null,
    };
  });
}

/** Pings of a round answered after this many seconds of the round. */
export function pingsDone(pingS: number): number {
  const all = BENCH['fips868.pingGate'].value;
  return Math.min(Math.floor((pingS / FEEL.pingRoundS.value) * all), all);
}

/** Text of the progress chip; the world HUD adds the lab-bench tag to a running file. */
export function chipText(state: BenchState, tagged = true): string {
  const tag = tagged ? fill(UI.chip.tag) : '';
  const values = { pct: Math.floor(progress(state) * 100), min: minutesLeft(state) };
  switch (state.step) {
    case 'antenna':
      return UI.chip.antenna;
    case 'handshake':
      return UI.chip.handshake;
    case 'ping':
      return state.pingS === null ? UI.chip.session : fill(UI.chip.ping, { done: pingsDone(state.pingS) });
    case 'crawl':
      if (state.sneakernetS !== null) return UI.chip.sneakernet;
      if (state.waitS !== null) return fill(UI.chip.waiting, { min: Math.ceil(state.waitS / FEEL.waitRealSPerMin.value) });
      if (isDry(state)) return fill(UI.chip.dry, { min: minutesToRefill(state) });
      if (!measuredHere(state.lanes.link)) return fill(UI.chip.notMeasured);
      if (state.rekeyS > 0) return UI.chip.rekey;
      if (state.file === 'deck') return fill(UI.chip.deck, values) + tag;
      if (state.file === 'menu') return fill(UI.chip.menu, values) + tag;
      return UI.chip.session;
    case 'ssh':
      return UI.chip.ssh;
    case 'hundred':
      return fill(UI.chip.hundred, { sent: state.gate?.sent ?? state.bestGate });
    case 'card':
      return fill(UI.chip.card, { stuck: Object.values(state.card).filter(Boolean).length });
    default:
      return UI.chip.done;
  }
}

/** The bench chip in the HUD notice slot. */
export interface BenchHud {
  /** Show or hide the chip; text only changes the DOM when it differs. */
  set(text: string | null): void;
  readonly text: string | null;
  dispose(): void;
}

/** Create the chip; it stays hidden until the bench has something to report. */
export function createBenchHud(container: HTMLElement): BenchHud {
  const chip = document.createElement('div');
  chip.className = 'hud-panel bench-chip';
  chip.hidden = true;
  hudSlot(container, 'notice').append(chip);
  let shown: string | null = null;
  return {
    set(text): void {
      if (text === shown) return;
      shown = text;
      chip.hidden = text === null;
      if (text !== null) chip.replaceChildren(icon(BENCH_CHIP_ICON, { size: 's', lead: true }), text);
    },
    get text(): string | null {
      return shown;
    },
    dispose(): void {
      chip.remove();
    },
  };
}
