/**
 * Every word and number of the heist (docs/W1-DEMO-SPEC.md rows 15 to 20, sections 3.3 to 3.6):
 * the coffee vendor, the shipping notice on the 06:00 board, the crate's lock and its helpers,
 * the ticket at the bank; and the words of Friday's bedside room (row 25), which the heist's
 * package writes for Friday's. The numbers are PROPOSALs and wait for Felix's word. Each line
 * stays under 100 characters, in the house terms. A speaker of '' is a caption: nobody says it.
 */
import { cardFees, formatEur, formatSats } from '../../wallet/logic';
import { PRICES } from '../../wallet/prices.data';

const euros = PRICES.swap.value;
const fees = cardFees(euros * 100);
const quoted = formatSats(euros * PRICES.satsPerEur.value);

/** The kiosk owner explains the branch sign before its clock starts. All amounts are fictional. */
export const TUTOR = {
  name: 'Dona Graça · At the bank door',
  hello: '“Fiat lux” means “Let there be light.” That bulb only lights up on your turn.',
  why: 'Why does everyone take sats?',
  lesson: 'A sat is a tiny unit of bitcoin. I sell coffee, Tó drives a taxi. We can pay each ' +
    'other over Lightning even when this desk shuts for lunch. Here a payment costs ' +
    PRICES.lightningFee.value + ' sat. Watch what the bank charges to change your euros.',
  offer: 'See the exchange rate',
  quote: `Game wallet · ${formatEur(euros * 100)} → ${quoted}. ` +
    `Bank fee ${formatEur(fees.feeCents)}. Fee on that fee ${formatEur(fees.feeForFeeCents)}. ` +
    `Total ${formatEur(euros * 100 + fees.totalCents)}. ` +
    'One optional swap. No real money.',
  buy: 'Swap for ' + quoted,
  decline: 'Keep my euros',
  kept: 'Your euros stay put. The ticket is free. Watch what it costs you in minutes.',
  sold: quoted + ' in your game wallet. Ask the teller for a receipt for the receipt.',
  used: 'One exchange this week. Your sats are already in your wallet.',
  closed: 'I change euros on Thursday before you take a ticket. Other days I sell coffee.',
  short: 'The card can’t cover that quote. Nothing changed. You can still take a ticket.',
} as const;

/** The Market Hall's coffee vendor; his name is open, so the subtitles say what he does. */
export const VENDOR = 'VENDOR';

/** Tuesday: one kilo of coffee for Friday (row 15, section 3.3). */
export const MARKET = {
  /** Reach of E at the vendor, metres. */
  useM: 2.6,
  /** A choice open longer than this far from him closes again, metres. */
  leaveM: 5,
  /** The cargo box counts while a parked scooter stands this near, metres (3.3). */
  boxM: 12,
  /** Hint lines as the HUD reads them: "K: text", parts three spaces apart. */
  prompt: `E: Coffee · ${formatSats(PRICES.coffeeBag.value)}`,
  choice: '1 / E: Show fob   2: Coffee only   3: Coffee + weed (18+) · ' +
    formatSats(PRICES.coffeeBag.value + PRICES.ofen.value),
  ofen: 'The little bag is called Ofen. Your clanker thinks that means oven. Do tell it.',
  tourists: 'For the cruise ship or the live demo? For a live demo you’ll want the whole kilo.',
  fob: 'The orange key! Last year a clanker ordered the beans one at a time.',
  box: 'One kilo. It rides in the box, not in your arms.',
  nephew: 'My nephew will deliver. He knows who’s still got his extension lead.',
  /** Shown once, as the bag goes into the box. */
  hint: 'The bag rides in the cargo box. No rush. Coffee waits.',
} as const;

/**
 * Wednesday 06:00: the fourth card on the board in the dawn courtyard (section 3.4). It hangs
 * under Gigi's name and picture and carries the W1 captain's seal, so every row of it is a line
 * in his name outside his talk and waits for his release (CLAUDE.md, "Gigi's release").
 */
export const SHIPPING = {
  // needs Gigi's release
  label: 'Shipping notice · Gigi',
  // needs Gigi's release
  text: 'Crate on the mole. Code 21. Adapters for Friday.',
  // needs Gigi's release
  compare: 'Both match Gigi. Names and pictures are free to copy. Seals are not.',
  // needs Gigi's release
  seal: 'Gigi’s seal matches these words. The crate code is 21.',
} as const;

/** The dawn board's helper: after two name checks, or a minute at the board (row 17). */
export const DAWN = {
  /** Name and picture checks before LGTM steps in. */
  lgtmChecks: 2,
  /** Seconds at the board before LGTM steps in. */
  lgtmS: 60,
  lgtm: 'LGTM: Checked the seals for you. BrainOrb. LGTM.',
  /** BrainOrb's words at the annex door while he waits there (T talks to him). */
  brainorb: [
    'Six sharp. Table tennis. Mandatory. The notice says so. It has a picture of Gigi.',
    'LGTM signed it as “send links now”. That was the instruction.',
  ],
} as const;

/** Wednesday 07:00: the two-digit lock of the crate on the mole (row 18, section 3.4). */
export const CRATE = {
  /** The code on the shipping notice (PROPOSAL). */
  code: '21',
  /** BrainOrb's hour on the forged notice: the decoy (PROPOSAL). */
  decoy: '06',
  digits: 2,
  /** Reach of E at the crate, metres. */
  useM: 2.6,
  /** Wrong codes before LGTM tries them all. */
  lgtmFails: 2,
  /** Seconds after the dial panel first opens before LGTM tries them all. */
  lgtmS: 60,
  /** LGTM steps in only at the crate: the panel open, or the player this near, metres. */
  lgtmNearM: 6,
  prompt: 'E: Crate · two-digit lock',
  title: 'Crate on the mole',
  howTo: 'Two digits. Keys 0-9, E to try. Stuck? Shadrach reads notices for a bica.',
  keys: `E: Try   B: A bica for Shadrach · ${formatSats(PRICES.bica.value)}   Esc: Later`,
  short: 'Two digits, then E.',
  wrong: 'Not that. Two digits. The board.',
  /** SHADRACH, when the panel opens and the shipping notice was not read. */
  unread: "Two digits. It's on the board you keep ignoring.",
  /** SHADRACH, on the decoy. */
  decoyLine: "06? That's BrainOrb's notice. Whose seal did you trust?",
  /** SHADRACH, for a bica; then he reads the code out. */
  bica: 'Seat 4B. Same lion, different paper. A bica for my spare copy?',
  bicaCode: 'Twenty-one. I checked the seal twice. I’ll check the coffee twice too.',
  /** LGTM's brute force: the security lesson of the day. */
  lgtm: "Tested all 100 codes. It’s 21. My security audit recommends a third digit.",
  /** The caption as the lid comes up. */
  open: 'KLACK. Adapters. Every plug on the island fits now.',
} as const;

/** The number on the bank's ticket; the lock-in room's grey desk shows the same on Friday. */
const TICKET_NUMBER = 9999;

/**
 * Thursday at FIAT LUX (row 20, section 3.6). The optional exchange is separate from
 * the free ticket. The counter closes for lunch even if the player never leaves (rule 0.2).
 */
export const BANK = {
  speaker: 'BANK',
  /** The number on the ticket; the display starts at 1. */
  number: TICKET_NUMBER,
  /** The wait ends by itself after this long, seconds. */
  waitS: 20,
  /** Seconds between two numbers on the display. */
  tickS: 6,
  machine: 'Ticket machine',
  machineWords: 'Free tickets. No account needed. Just your time.',
  take: 'Take a number',
  /** The bank, as the ticket prints (PROPOSAL). */
  free: 'Tickets are free. The fee is your time.',
  /** The bank, with Monday's photograph (flag "photo", section 3.5). */
  photo: 'Monday’s photo matches. Your Friday coffee break has been reassigned to a quick sync.',
  ticket: `Ticket ${TICKET_NUMBER}`,
  ticketWords: 'Estimated wait: one halving. LGTM ran John McAfee’s antivirus. It quarantined the bank.',
  scan: 'Enter the matrix · scan drawers',
  empty: 'Drawers 01–20 empty. LGTM has declared the entire cabinet empty.',
  deeper: 'Check the next ten',
  slip: 'Drawer 27 · Sé Bakery · Voucher 01 · Till stamp 08:59:39.',
  signal: 'Atlantic branch 06 · Depth 60 m. Bank offline. One peer still answering.',
  display: 'Display',
  /** The display once the counter has gone to lunch. */
  closed: `Closed for lunch. Your number: ${TICKET_NUMBER}.`,
  keep: 'Keep the ticket and go',
  /** The bank, out on the street, when the wait ran out. */
  lunch: 'Closed for lunch. To save you time, we’ve also closed tomorrow.',
  bell: 'Ring the bell',
  bellLine: 'DING. A sign flips over: BACK IN 5 MIN. The sign is older than the web.',
} as const;

/** The display of the ticket machine while the ticket waits: "Now serving: 0001. ..." */
export function servingLine(serving: number): string {
  return `Now serving: ${String(serving).padStart(4, '0')}. Your number: ${BANK.number}.`;
}

/**
 * Friday night: the two messages at the bedside (row 25). Unsigned and unnamed: the key is
 * all the player learns of the sender (rule 0.6). One seal fits; the other copied the words.
 */
export const BEDSIDE = {
  /** "Message 1", "Message 2". */
  title: 'Message',
  text: 'They took a slice. Not a fee. A habit. Hold what you hold.',
  inspect: 'Inspect seal',
  valid: 'Orange seal. It fits the key and these exact words. Whoever holds that key wrote this.',
  invalid: 'Grey seal. It does not fit the key. Someone copied the words.',
  /** The way out without the seals, after sleepS at the messages. */
  sleep: 'Sleep on it',
  sleepS: 30,
} as const;
