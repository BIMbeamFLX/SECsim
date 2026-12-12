/**
 * The words of Friday's part (docs/W1-DEMO-SPEC.md rows 24 and 25): the prompts at the grill
 * and at the flat door, and the captions of the cuts to the grill and into the night. PROPOSAL
 * wording, English, at most 100 characters a line. The poncha's price comes from the wallet's
 * data file.
 */
import { PRICES } from '../../wallet/prices.data';

/** A sats amount as the prompts write it: "3,000 sats". */
const sats = (value: number): string => `${value.toLocaleString('en-US')} sats`;

/** Every line Friday's part shows. */
export const FRIDAY_LINES = {
  /** At Zé: the skewer ends the barbecue. Free, as Zé tells after: a PROPOSAL value. */
  skewer: 'E · Grab a skewer',
  /** At Zé: the side offer, paid in sats, and the skewer with it. */
  poncha: `2 · Poncha · ${sats(PRICES.poncha.value)}`,
  /** At the flat door at night: the bedroom with the two messages. */
  read: 'E · Read the messages',
  /** At the flat door, after a while: the shortcut past the seals. */
  sleepOnIt: '2 · Sleep on it',
  /** Over the black of the cut from the show at the annex wall to the grill. */
  bbqCaption: "Friday · 18:30 · grill o'clock",
  /** Over the black of the cut from the barbecue to the flat door. */
  cutCaption: 'Friday · late',
} as const;
