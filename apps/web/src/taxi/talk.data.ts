/**
 * CONVINCE! as data: every line of the taxi persuasion in one editable file (docs/ARRIVAL-V3.md,
 * section 5). Felix refines these later. Senhor Tó is an invented local without likeness; he wins
 * the jokes. Banks, fees and "Thursday" are the target; no written accent, no broken English.
 * Only "sats" and "Lightning" are terms here; the winning answers use no protocol words, and the
 * jargon answers are the joke on the player. Every line stays at 100 characters or fewer.
 */
import { DRIVER } from './data';

/** One spoken line. */
export interface TalkLine {
  speaker: string;
  text: string;
}

/** One answer to an objection. */
export interface TalkAnswer {
  text: string;
  /** Letters of the TAXI sign it lights: 2 for an everyday picture, 1 for anything else. */
  letters: 1 | 2;
  /** Tó's reply. */
  reply: string;
}

/** One objection with its three answers; the first answer is the everyday one. */
export interface TalkObjection {
  ask: string;
  answers: readonly [TalkAnswer, TalkAnswer, TalkAnswer];
}

const YOU = 'YOU';

/** Tunables and lines of the talk. */
export const TALK = {
  driver: DRIVER,
  /** The roof sign: one letter per lit step; all four mean yes. */
  sign: 'TAXI',
  /** Seconds without an answer before the everyday answer is picked for the player. */
  timeoutS: 20,
  /** A line stays at least this long, seconds, plus perCharS for every character. */
  lineMinS: 1.8,
  perCharS: 0.045,
  opening: [
    { speaker: DRIVER, text: 'Card or cash.' },
    { speaker: YOU, text: 'Sats? Lightning?' },
    {
      speaker: DRIVER,
      text: 'Lightning is for storms. My nephew says that word. My nephew also says he is a DJ.',
    },
  ] as readonly TalkLine[],
  objections: [
    {
      ask: 'Card takes a minute. Cash takes no minute. Why your thing?',
      answers: [
        {
          text: 'Card takes a cut. Sats arrive whole.',
          letters: 2,
          reply: 'My bank once charged me for the letter explaining the charge.',
        },
        {
          text: "It's cash, but it fits through a phone.",
          letters: 1,
          reply: 'I’ve got a coin in the seat rail. Can it get that out?',
        },
        {
          text: 'A layer-two network of payment channels.',
          letters: 1,
          reply: 'Senhor, my meter understood that better.',
        },
      ],
    },
    {
      ask: 'And when do I see it? Card money comes Thursday.',
      answers: [
        {
          text: 'Now. Before you close the boot.',
          letters: 2,
          reply: 'Then I can pay for Monday’s petrol on Monday. Imagine that.',
        },
        {
          text: 'I’ll show you the green tick on my phone.',
          letters: 1,
          reply: 'Your phone says you paid. Mine says whether I can buy petrol.',
        },
        {
          text: 'In a few seconds. Give or take twenty-one.',
          letters: 1,
          reply: 'Fine. I’ll start the meter twenty-one seconds early.',
        },
      ],
    },
    {
      ask: "Euros I know. The bank tells me what they're worth.",
      answers: [
        {
          text: 'And who prints more euros? Not you.',
          letters: 2,
          reply: 'My bread cost one euro. Now two. Same bread.',
        },
        {
          text: 'Which bought more bread, your first fare or your last?',
          letters: 2,
          reply: 'First fare, six rolls. Today, four. Same hill. Same bakery.',
        },
        {
          text: 'Half the Old Town takes it.',
          letters: 1,
          reply: 'Half the Old Town also takes poncha at ten in the morning.',
        },
      ],
    },
  ] as readonly TalkObjection[],
  /** After the third objection the sign is never left dark. */
  gift: { speaker: DRIVER, text: 'The last letter is a gift.' } as TalkLine,
  /** The funny shortcut: his nephew's sticker on the rear window. */
  sticker: {
    button: 'Point at the sticker',
    lines: [
      { speaker: YOU, text: 'Your rear window says "Lightning here".' },
      { speaker: DRIVER, text: 'That sticker? My nephew. I thought it was a parking permit.' },
    ] as readonly TalkLine[],
  },
  /**
   * The yes. The player swapped on Sunday, so nobody says "you have zero". CONVINCE! runs on
   * the first call, which may be any ride of week 1, so it names no place (PROPOSAL, W1 spec
   * row 13).
   */
  yes: [
    { speaker: DRIVER, text: 'Fine. Sats. Where to?' },
    { speaker: YOU, text: 'Where the pin says. I will point.' },
    { speaker: DRIVER, text: 'Pointing is free. Waiting is not. Get in.' },
  ] as readonly TalkLine[],
} as const;

/** HUD words of the talk panel. */
export const TALK_UI = {
  title: 'CONVINCE!',
  /** {s} is the seconds left before the everyday answer is picked. */
  timer: '{s} s',
  keys: '1 2 3 · answer   Esc · point at the sticker   Space · next line',
  stickerKey: 'Esc',
} as const;

/** Every paid ride (C3); {sats} and {fee} are filled in. Tó's lines are in data.ts. */
export const RIDE_PAID = {
  receipt: 'Paid {sats} sats · fee {fee} sat',
  /** Above the balance: never stuck. */
  trusted: 'Pay next time, Senhor. I know where you live. I drove you there.',
  toastTitle: 'Unlocked: taxi (P)',
  toastNote: 'P calls one, anywhere you have been. Sats only.',
} as const;
