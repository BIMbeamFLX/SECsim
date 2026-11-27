/** Pure parts of the Sunday evening at the flat: the day card's lines. No DOM, no three.js. */
import { type DayTally, fillLine, formatEur } from '../wallet/logic';
import { DAY_CARD } from './lines.data';

/** Card uses in words: "never", "once", "twice", "3 times". */
export function timesWord(n: number): string {
  return DAY_CARD.times[n] ?? fillLine(DAY_CARD.manyTimes, { n });
}

/** What was paid in sats, grouped in order of first use: "taxi ×2, poncha". */
export function paidList(paid: readonly string[]): string {
  if (paid.length === 0) return DAY_CARD.nothing;
  const counts = new Map<string, number>();
  for (const what of paid) counts.set(what, (counts.get(what) ?? 0) + 1);
  return [...counts].map(([what, n]) => (n > 1 ? `${what} ×${n}` : what)).join(', ');
}

/** The day card: the day's name, then one line each for the card, the bank's cut and sats. */
export function dayCardLines(day: string, tally: DayTally): { title: string; rows: string[] } {
  return {
    title: DAY_CARD.days[day] ?? day,
    rows: [
      fillLine(DAY_CARD.card, { cards: timesWord(tally.cardUses) }),
      fillLine(DAY_CARD.cut, { cut: formatEur(tally.bankCutCents) }),
      fillLine(DAY_CARD.sats, { sats: paidList(tally.paidInSats) }),
    ],
  };
}
