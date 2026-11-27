/**
 * Every text of the opening cinematic, in one file for Felix to edit: speech and thought
 * balloons, announcements, captions, sound words, signs on props, phone screens, zine pages,
 * minigame words, holds and the buttons of the overlay. Each line has a stable key (shots,
 * sets and tests name lines only by key), a type, a speaker (or null) and a note with its
 * context. Change `text` and nothing else: reading times come from the text length
 * (script/reading.ts), balloons grow with it (script/layout.ts), and a shot whose text grows
 * grows with it. Quotes live in script/quotes.ts with their sources.
 *
 * Rules the tests check (INTRO.md rules 1.9 to 1.11): every key unique; every text inside the
 * limit of its type; "Timechain", never the b-word, and no text contains the letters
 * "crypto"; no NIP or BOLT numbers, no hex, English only.
 */
import type { QuoteSlotId } from './quotes';

/** What kind of text a line is; decides its lettering and its layout limit. */
export type LineType =
  | 'balloon'
  | 'thought'
  | 'pa'
  | 'whisper'
  | 'muffled'
  | 'napkin'
  | 'caption'
  | 'quote'
  | 'source'
  | 'label'
  | 'phone'
  | 'zine'
  | 'card'
  | 'sfx'
  | 'verb'
  | 'sign'
  | 'hold'
  | 'hint'
  | 'subtitle'
  | 'ui';

/**
 * How a line is timed in its shot: 'seq' (default) after the line before; 'with-previous'
 * together with it; 'glance' needs no reading time (signs, sound words, tags); 'pre' in the
 * pre-roll of a minigame; 'play' the one short line allowed while the player acts;
 * 'variant:<name>' only in that result variant.
 */
export type LineMode = 'seq' | 'with-previous' | 'glance' | 'pre' | 'play' | `variant:${string}`;

/** One intro text. */
export interface LineDef {
  /** Stable key, e.g. 'office.s05.manager'; shots and sets refer to it. */
  readonly key: string;
  readonly type: LineType;
  /** Who says it, in capitals ('MANAGER'); the set resolves it to a head anchor. */
  readonly speaker: string | null;
  /** The words on screen. `{name}` is filled in at runtime (see sample). */
  readonly text: string;
  readonly mode?: LineMode;
  /** A quote slot that replaces this text once its wording is filled in (quotes.ts). */
  readonly slot?: QuoteSlotId;
  /**
   * A quote slot this line gives way to: once that slot is filled, the line is not shown (the
   * riddle's other lines and its credit go when the Momo quote takes the card).
   */
  readonly yieldsTo?: QuoteSlotId;
  /** Longest value of every `{name}` in text, for the layout and reading checks. */
  readonly sample?: Readonly<Record<string, string>>;
  /** Context for Felix: shot, who, where, why. */
  readonly note: string;
}

/** All lines, in order of appearance (chapters 1 to 7, then carry-overs and the overlay). */
export const LINES = [

  // ===== Chapter 1 · FLOOR 4 ========================================

  // c00 · The riddle
  { key: 'card.c00.riddle.1', type: 'caption', speaker: null,
    slot: 'quote.momo.q2',
    text: 'Everyone has some.',
    note: 'c00 The riddle: narrator box.' },
  { key: 'card.c00.riddle.2', type: 'caption', speaker: null,
    yieldsTo: 'quote.momo.q2',
    text: 'Nobody can make more.',
    note: 'c00 The riddle: narrator box.' },
  { key: 'card.c00.riddle.3', type: 'caption', speaker: null,
    yieldsTo: 'quote.momo.q2',
    text: 'And someone is stealing it.',
    note: 'c00 The riddle: narrator box.' },
  { key: 'card.c00.credit', type: 'source', speaker: null, mode: 'glance',
    yieldsTo: 'quote.momo.q2',
    text: 'after Michael Ende, Momo (1973)',
    note: 'c00 The riddle: small source line (the quote brings its own once Q2 is filled).' },
  { key: 'card.c00.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'TICK.',
    note: 'c00 The riddle: sound word drawn in the picture.' },

  // s01 · Floor 4. Monday.
  { key: 'office.s01.sfx.1', type: 'sfx', speaker: null, mode: 'glance',
    text: 'BZZT',
    note: 's01 Floor 4. Monday.: sound word drawn in the picture.' },
  { key: 'office.s01.sfx.2', type: 'sfx', speaker: null, mode: 'glance',
    text: 'BZZZT',
    note: 's01 Floor 4. Monday.: sound word drawn in the picture.' },
  { key: 'office.s01.cap', type: 'caption', speaker: null,
    text: 'Floor 4. Monday. Again.',
    note: 's01 Floor 4. Monday.: narrator box.' },
  { key: 'hold.clockin', type: 'hold', speaker: null, mode: 'glance',
    text: 'Clocking in ...',
    note: 's01 Floor 4. Monday.: loading hold line over the frozen page. Shown only while s01 '
          + 'holds for the studio sets, over the frozen c00 page.' },
  { key: 'hold.clockin.sub', type: 'hold', speaker: null, mode: 'glance',
    text: 'The Time-Savings Bank thanks you for your patience.',
    note: 's01 Floor 4. Monday.: loading hold line over the frozen page. Hold sub-line (D3).' },

  // s02 · Everybody is saving it
  { key: 'office.s02.cap', type: 'caption', speaker: null,
    text: 'Nobody here has time. Everybody is saving it.',
    note: 's02 Everybody is saving it: narrator box.' },
  { key: 'office.s02.sign.plaque', type: 'sign', speaker: null, mode: 'glance',
    text: 'TIME-SAVINGS BANK · BRANCH 384',
    note: 's02 Everybody is saving it: text on a prop, read at a glance.' },
  { key: 'office.s02.poster', type: 'sign', speaker: null, mode: 'glance',
    slot: 'quote.momo.q3',
    text: 'SAVED TIME EARNS INTEREST.*',
    note: 's02 Everybody is saving it: text on a prop, read at a glance. Slot quote.momo.q3 '
          + "(Fusi's shop sign) replaces this line once filled in." },
  { key: 'office.s02.poster.fine', type: 'sign', speaker: null, mode: 'glance',
    yieldsTo: 'quote.momo.q3',
    text: '*Paid in time you will never see.',
    note: 's02 Everybody is saving it: fine print of the fallback poster; the Momo sign carries '
          + 'its source line here instead.' },
  { key: 'office.s02.sign.pillar', type: 'sign', speaker: null, mode: 'glance',
    text: 'Floor 4 · Synergy Zone',
    note: 's02 Everybody is saving it: text on a prop, read at a glance.' },
  { key: 'office.s02.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'tik tik tik',
    note: 's02 Everybody is saving it: sound word drawn in the picture.' },

  // s03 · Nine o'clock
  { key: 'office.s03.sfx.tick', type: 'sfx', speaker: null, mode: 'glance',
    text: 'TICK.',
    note: "s03 Nine o'clock: sound word drawn in the picture." },
  { key: 'office.s03.sfx.lift', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KA-DING',
    note: "s03 Nine o'clock: sound word drawn in the picture." },
  { key: 'office.s03.sfx.pop', type: 'sfx', speaker: null, mode: 'glance',
    text: 'POP POP POP',
    note: "s03 Nine o'clock: sound word drawn in the picture." },
  { key: 'office.s03.cap', type: 'caption', speaker: null,
    text: 'The Grey Gentlemen. Nobody ever notices them.',
    note: "s03 Nine o'clock: narrator box." },

  // s05 · Circle back
  { key: 'office.s05.board', type: 'sign', speaker: null, mode: 'glance',
    text: 'TIME SAVED THIS QUARTER',
    note: 's05 Circle back: text on a prop, read at a glance.' },
  { key: 'office.s05.manager', type: 'muffled', speaker: 'MANAGER',
    text: "Great energy. Let's circle back on circling back.",
    note: 's05 Circle back: speech balloon behind glass, dashed.' },
  { key: 'office.s05.colleague', type: 'muffled', speaker: 'COLLEAGUE',
    text: 'Can we make that recurring?',
    note: 's05 Circle back: speech balloon behind glass, dashed.' },

  // s05b · The switch
  { key: 'office.s05b.scarf', type: 'balloon', speaker: 'SCARF',
    text: 'What if we just… built the thing?',
    note: 's05b The switch: speech balloon.' },
  { key: 'office.s05b.switch', type: 'sign', speaker: null, mode: 'glance',
    text: 'VOICE',
    note: 's05b The switch: text on a prop, read at a glance.' },
  { key: 'office.s05b.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'CLICK',
    note: 's05b The switch: sound word drawn in the picture.' },
  { key: 'office.s05b.monitor', type: 'sign', speaker: null, mode: 'glance',
    text: 'ACCOUNT SUSPENDED · Reason: reasons.',
    note: 's05b The switch: text on a prop, read at a glance.' },
  { key: 'office.s05b.cap', type: 'caption', speaker: null,
    text: 'Your voice. Their light switch.',
    note: 's05b The switch: narrator box.' },

  // s05c · Pizza Monday
  { key: 'office.s05c.box', type: 'sign', speaker: null, mode: 'glance',
    text: 'Q3 BONUS POOL',
    note: 's05c Pizza Monday: text on a prop, read at a glance.' },
  { key: 'office.s05c.manager', type: 'balloon', speaker: 'MANAGER',
    text: 'Good news: more slices for everyone!',
    note: 's05c Pizza Monday: speech balloon.' },
  { key: 'office.s05c.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'BRRRRR',
    note: 's05c Pizza Monday: sound word drawn in the picture. Unexplained nod for OGs (money '
          + 'printer meme). Never explained.' },
  { key: 'office.s05c.colleague', type: 'balloon', speaker: 'COLLEAGUE',
    text: 'Mine is see-through.',
    note: 's05c Pizza Monday: speech balloon.' },

  // mg1 · DECLINE! (play)
  { key: 'mg1.verb', type: 'verb', speaker: null, mode: 'glance',
    text: 'DECLINE!',
    note: 'mg1 DECLINE! (play): minigame verb in sound-word lettering.' },
  { key: 'hold.mg1', type: 'hold', speaker: null, mode: 'glance',
    text: 'Your minutes are being processed ...',
    note: 'mg1 DECLINE! (play): hold line over the frozen calendar while the world still loads; '
          + 'the game takes no input until loading is quiet.' },
  { key: 'mg1.sender', type: 'label', speaker: null, mode: 'glance',
    text: 'from: Time-Savings Bank',
    note: 'mg1 DECLINE! (play): handwritten label with a pointer line.' },
  { key: 'mg1.card.1', type: 'card', speaker: null, mode: 'glance',
    text: 'Late lunch (optional) (mandatory)',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.card.2', type: 'card', speaker: null, mode: 'glance',
    text: 'Pre-sync for the sync',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.card.3', type: 'card', speaker: null, mode: 'glance',
    text: 'Align on alignment',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.card.4', type: 'card', speaker: null, mode: 'glance',
    text: 'Time audit: you',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.card.5', type: 'card', speaker: null, mode: 'glance',
    text: 'Deposit your idle minutes · 4% interest*',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.card.5.fine', type: 'card', speaker: null, mode: 'glance',
    text: '*paid in time you will never see',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.card.6', type: 'card', speaker: null, mode: 'glance',
    text: 'Post-sync debrief',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.card.7', type: 'card', speaker: null, mode: 'glance',
    text: 'Q3 synergy deck: final_FINAL_v7',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.card.8', type: 'card', speaker: null, mode: 'glance',
    text: 'Are you joining the 5 pm?',
    note: 'mg1 DECLINE! (play): calendar invitation card.' },
  { key: 'mg1.accept', type: 'sign', speaker: null, mode: 'glance',
    text: 'ACCEPT',
    note: 'mg1 DECLINE! (play): the big grey button on every invitation card.' },
  { key: 'mg1.stamp.mandatory', type: 'sign', speaker: null, mode: 'glance',
    text: 'MANDATORY',
    note: "mg1 DECLINE! (play): stamp on the lunch card when its cross is first clicked under "
          + 'reduced motion (instead of the dodge); the second click declines it.' },
  { key: 'mg1.sfx.decline', type: 'sfx', speaker: null, mode: 'glance',
    text: 'FWIP',
    note: 'mg1 DECLINE! (play): sound word drawn in the picture.' },
  { key: 'mg1.sfx.flower', type: 'sfx', speaker: null, mode: 'glance',
    text: 'PLINK',
    note: 'mg1 DECLINE! (play): sound word drawn in the picture.' },
  { key: 'mg1.sfx.accept', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KA-CHUNK',
    note: 'mg1 DECLINE! (play): sound word drawn in the picture.' },
  { key: 'mg1.sfx.tick', type: 'sfx', speaker: null, mode: 'glance',
    text: 'TICK',
    note: 'mg1 DECLINE! (play): sound word drawn in the picture.' },

  // mg1r · DECLINE! (result)
  { key: 'mg1.result.none', type: 'caption', speaker: null, mode: 'variant:none',
    text: 'Accepted. Accepted. Accepted.',
    note: 'mg1r DECLINE! (result): narrator box.' },
  { key: 'mg1.result.some', type: 'caption', speaker: null, mode: 'variant:some',
    text: '{minutes} minutes kept. The bank sends a survey.',
    sample: { minutes: '240' },
    note: 'mg1r DECLINE! (result): narrator box. {minutes} = 30 × declined cards, n = 1..8; '
          + 'the checks use the longest value (240).' },

  // s07 · Unusual colour
  { key: 'office.s07.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'BZZZT',
    note: 's07 Unusual colour: sound word drawn in the picture. Orange lettering.' },
  { key: 'office.s07.it', type: 'label', speaker: null,
    text: 'IT notice: unusual colour detected on Floor 4.',
    note: 's07 Unusual colour: handwritten label with a pointer line.' },

  // s08 · The note
  { key: 'phone.s08.from', type: 'phone', speaker: null,
    text: 'New note from yo',
    note: 's08 The note: phone screen text.' },
  { key: 'phone.s08.seal', type: 'sign', speaker: null, mode: 'glance',
    text: '…c0ffee',
    note: 's08 The note: text on a prop, read at a glance. Seal glyph from a fixed throwaway '
          + 'seed; name open (question 1).' },
  { key: 'phone.s08.text', type: 'phone', speaker: null,
    text: 'yoyo, you are in, yo. come to madeira.',
    note: 's08 The note: phone screen text. Felix (2026-11-26): the sender is "yo".' },
  { key: 'phone.s08.button', type: 'sign', speaker: null, mode: 'glance',
    text: "I'm in",
    note: 's08 The note: text on a prop, read at a glance.' },
  { key: 'office.s08.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KHHK-KHHK',
    note: 's08 The note: sound word drawn in the picture.' },

  // s08b · Seal: genuine
  { key: 'phone.s08b.seal', type: 'phone', speaker: null,
    text: 'Sender: yo. Seal: genuine.',
    note: 's08b Seal: genuine: phone screen text.' },
  { key: 'office.s08b.cap', type: 'caption', speaker: null,
    text: 'A seal? On a note? Who does that?',
    note: 's08b Seal: genuine: narrator box. A question, no definition: npub is explained in week 1 (lock-in KEY wall).' },
  { key: 'phone.s08b.ticket', type: 'phone', speaker: null, mode: 'glance',
    text: 'ticket · Madeira',
    note: 's08b Seal: genuine: phone screen text.' },
  { key: 'phone.s08b.zine', type: 'phone', speaker: null, mode: 'glance',
    text: 'zine #0 · printing on Floor 4',
    note: 's08b Seal: genuine: phone screen text.' },
  { key: 'office.s08b.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KA-CHUNK',
    note: 's08b Seal: genuine: sound word drawn in the picture.' },

  // s09 · Out of office
  { key: 'office.s09.sfx.chair', type: 'sfx', speaker: null, mode: 'glance',
    text: 'WHIRRR',
    note: 's09 Out of office: sound word drawn in the picture.' },
  { key: 'office.s09.screen', type: 'sign', speaker: null, mode: 'glance',
    text: 'Auto reply set: Out of office. Possibly forever.',
    note: 's09 Out of office: text on a prop, read at a glance.' },
  { key: 'office.s09.manager', type: 'balloon', speaker: 'MANAGER',
    text: 'Are you joining the 5 pm?',
    note: 's09 Out of office: speech balloon. Tail leaves the panel towards the meeting room.' },
  { key: 'office.s09.badge', type: 'label', speaker: null,
    text: 'BADGE 384 · DEACTIVATED',
    note: 's09 Out of office: handwritten label with a pointer line.' },
  { key: 'office.s09.sfx.beep', type: 'sfx', speaker: null, mode: 'glance',
    text: 'BEEP',
    note: 's09 Out of office: sound word drawn in the picture.' },
  { key: 'office.s09.sfx.doors', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KLONK',
    note: 's09 Out of office: sound word drawn in the picture.' },

  // s09b · Field guide
  { key: 'zine.back.title', type: 'zine', speaker: null, mode: 'glance',
    text: 'FIELD GUIDE',
    note: 's09b Field guide: zine page text.' },
  { key: 'zine.back.1', type: 'zine', speaker: null,
    text: "They 'save' your time.",
    note: 's09b Field guide: zine page text.' },
  { key: 'zine.back.2', type: 'zine', speaker: null, mode: 'with-previous',
    text: 'They print more money.',
    note: 's09b Field guide: zine page text.' },
  { key: 'zine.back.3', type: 'zine', speaker: null, mode: 'with-previous',
    text: 'They read your postcards.',
    note: 's09b Field guide: zine page text.' },
  { key: 'zine.back.4', type: 'zine', speaker: null, mode: 'with-previous',
    text: 'They hold the off switch.',
    note: 's09b Field guide: zine page text.' },
  { key: 'zine.back.foot', type: 'zine', speaker: null, mode: 'with-previous',
    text: 'Grey Gentlemen: not people. Habits.',
    note: 's09b Field guide: zine page text.' },

  // s09c · Who sent it?
  { key: 'zine.cover.seal', type: 'sign', speaker: null, mode: 'glance',
    text: '…c0ffee',
    note: 's09c Who sent it?: text on a prop, read at a glance.' },
  { key: 'office.s09c.cap', type: 'caption', speaker: null,
    text: 'No name. Just a seal. Who sent it?',
    note: 's09c Who sent it?: narrator box.' },
  { key: 'office.s09c.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'DING',
    note: 's09c Who sent it?: sound word drawn in the picture.' },

  // ===== Chapter 2 · PACKING ========================================

  // s10 · PACK! (an animation, no input; no caption: Felix 2026-11-26)
  { key: 'pack.tag.cables', type: 'sign', speaker: null, mode: 'glance',
    text: '14',
    note: 's10 PACK!: tag on the knot of cables, painted on the prop.' },
  { key: 'pack.tag.bat', type: 'sign', speaker: null, mode: 'glance',
    text: 'MANDATORY',
    note: 's10 PACK!: tag on the table tennis bat, painted on the prop.' },
  { key: 'pack.tag.antenna', type: 'sign', speaker: null, mode: 'glance',
    text: 'FOR LATER',
    note: 's10 PACK!: tag on the antenna, painted on the prop.' },
  { key: 'pack.sfx.knot', type: 'sfx', speaker: null, mode: 'glance',
    text: 'SPROING',
    note: 's10 PACK!: sound word where the knot of cables springs open.' },
  { key: 'pack.sfx.sit', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KA-CHUNK!',
    note: 's10 PACK!: sound word where the player lands on the lid.' },
  { key: 'pack.sfx.tape', type: 'sfx', speaker: null, mode: 'glance',
    text: 'RRRIP',
    note: 's10 PACK!: sound word where the tape goes round.' },

  // ===== Chapter 3 · THE GATE ========================================

  // s11 · Annoyingly nice
  { key: 'cabin.s11.pilot.1', type: 'pa', speaker: 'PILOT',
    text: 'Weather at destination: annoyingly nice.',
    note: 's11 Annoyingly nice: announcement balloon, jagged, tail to the speaker grille.' },
  { key: 'cabin.s11.attendant', type: 'pa', speaker: 'ATTENDANT',
    text: 'Reminder: your laptop is not a flotation device.',
    note: 's11 Annoyingly nice: announcement balloon, jagged, tail to the speaker grille.' },
  { key: 'cabin.s11.brochure.1', type: 'sign', speaker: null, mode: 'glance',
    text: 'TIME-SAVINGS BANK · Save time while you fly.',
    note: 's11 Annoyingly nice: the cover of the brochure in seat 2C, read at a glance.' },
  { key: 'cabin.s11.brochure.2', type: 'sign', speaker: null,
    text: 'NEW: Time Futures. 2× yield!*',
    note: 's11p Seat pocket: the product page of the bank brochure, drawn in its inset and timed '
          + 'for reading. Invented product, no ticker. Check the name against real tokens before '
          + 'release.' },
  { key: 'cabin.s11.brochure.fine', type: 'sign', speaker: null, mode: 'with-previous',
    text: '*Rug pull at 17:00.',
    note: 's11p Seat pocket: fine print under the product, read with it.' },
  { key: 'cabin.s11.safety', type: 'sign', speaker: null,
    text: 'In case of loss of cabin pressure, secure your own seed phrase before assisting others.',
    note: 's11p Seat pocket: the safety card, timed for reading. From GAME-DESIGN.md §8.' },
  { key: 'cabin.s11.seed', type: 'sign', speaker: null, mode: 'glance',
    text: 'this · is · not · a · seed · never · type · yours · into · a · game · ok',
    note: 's11 Annoyingly nice: text on a prop, read at a glance. Twelve joke words: visibly not '
          + 'a seed.' },

  // s11b · gm
  { key: 'cabin.s11b.gm', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'gm!',
    note: 's11b gm: speech balloon.' },
  { key: 'cabin.s11b.think', type: 'thought', speaker: 'PLAYER', mode: 'with-previous',
    text: "It's 4 pm.",
    note: 's11b gm: thought balloon.' },
  { key: 'cabin.s11b.state', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'gm is a state of mind.',
    note: 's11b gm: speech balloon.' },
  { key: 'cabin.s11b.metoo', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Unknown npub? Me too.',
    note: 's11b gm: speech balloon.' },
  { key: 'cabin.s11b.shirt', type: 'sign', speaker: null, mode: 'glance',
    text: 'This T-shirt is export-restricted',
    note: 's11b gm: text on a prop, read at a glance. Nod to the 1990s export fights over '
          + 'encryption, without naming them; side gag.' },

  // s11c · Permission
  { key: 'cabin.s11c.delay', type: 'pa', speaker: 'PILOT',
    text: "Small delay. We're waiting for permission to leave.",
    note: 's11c Permission: announcement balloon, jagged, tail to the speaker grille.' },
  { key: 'cabin.s11c.story', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Permission? Ha. Story time.',
    note: 's11c Permission: speech balloon.' },

  // zine Z0 · Cover
  { key: 'zine.z0.title', type: 'zine', speaker: null,
    text: "PEOPLE WHO DIDN'T ASK",
    note: 'zine page Z0 Cover: zine page text.' },
  { key: 'zine.z0.sub', type: 'zine', speaker: null, mode: 'glance',
    text: 'zine #0 · copy freely',
    note: 'zine page Z0 Cover: zine page text.' },

  // zine Z1 · 1992
  { key: 'zine.z1.text', type: 'zine', speaker: null,
    text: '1992: a mailing list. Codes, privacy, arguing.',
    note: 'zine page Z1 1992: zine page text.' },
  { key: 'zine.z1.stamp', type: 'zine', speaker: null, mode: 'with-previous',
    slot: 'quote.manifesto.motto',
    text: "THEY DON'T ASK. THEY WRITE CODE.",
    note: 'zine page Z1 1992: zine page text. Slot quote.manifesto.motto can replace the stamp '
          + 'once its wording is filled in.' },
  { key: 'zine.z1.margin', type: 'sign', speaker: null, mode: 'glance',
    text: 'still true',
    note: 'zine page Z1 1992: text on a prop, read at a glance.' },

  // zine Z2 · 1993
  { key: 'zine.z2.text', type: 'zine', speaker: null,
    slot: 'quote.manifesto.opening',
    text: "1993: a manifesto. Private isn't secret.",
    note: 'zine page Z2 1993: zine page text. Slot quote.manifesto.opening can replace the '
          + "second sentence (source line 'A Cypherpunk's Manifesto, 1993')." },
  { key: 'zine.z2.door', type: 'zine', speaker: null, mode: 'with-previous',
    text: 'You close the bathroom door. Not to hide a crime.',
    note: 'zine page Z2 1993: zine page text.' },

  // zine Z3 · Middlemen
  { key: 'zine.z3.text', type: 'zine', speaker: null,
    text: 'Old digital cash: one company in the middle.',
    note: 'zine page Z3 Middlemen: zine page text.' },
  { key: 'zine.z3.boats', type: 'zine', speaker: null, mode: 'with-previous',
    text: "One bridge can be closed. A thousand boats can't.",
    note: 'zine page Z3 Middlemen: zine page text.' },
  { key: 'zine.z3.doors', type: 'sign', speaker: null, mode: 'glance',
    text: 'CLOSED 1998 · CLOSED 2001 · CLOSED 2009',
    note: 'zine page Z3 Middlemen: text on a prop, read at a glance. Years only: DigiCash '
          + 'bankrupt 1998, Flooz closed 2001, e-gold transfers stopped 2009. No company names.' },

  // zine Z4 · 2008
  { key: 'zine.z4.text', type: 'zine', speaker: null,
    text: 'Halloween 2008: Bitcoin. Nine pages from a pseudonym.',
    note: 'zine page Z4 2008: zine page text.' },
  { key: 'zine.z4.pumpkin', type: 'balloon', speaker: 'PUMPKIN', mode: 'with-previous',
    text: 'Who wrote it?',
    note: 'zine page Z4 2008: speech balloon.' },
  { key: 'zine.z4.answer', type: 'zine', speaker: null, mode: 'with-previous',
    text: "Nobody knows. Don't trust the author. Verify the math.",
    note: 'zine page Z4 2008: zine page text.' },
  { key: 'zine.z4.margin', type: 'sign', speaker: null, mode: 'glance',
    text: 'tiny coins. ask on Monday.',
    note: "zine page Z4 2008: the neighbour's margin note; explains the sats of s19 for "
          + 'newcomers.' },

  // zine Z5 · 2020
  { key: 'zine.z5.text', type: 'zine', speaker: null,
    text: '2020: Nostr. Same trick, for voices.',
    note: 'zine page Z5 2020: zine page text.' },
  { key: 'zine.z5.rule', type: 'zine', speaker: null, mode: 'with-previous',
    text: 'No boss. No bank. Just notes.',
    note: 'zine page Z5 2020: zine page text. Keeps LZ3 for players who skip chapter 4 with N.' },
  { key: 'zine.z5.colours', type: 'sign', speaker: null, mode: 'glance',
    text: 'orange = money · purple = voices',
    note: "zine page Z5 2020: the neighbour's margin note: the two colours of the culture." },
  { key: 'zine.z5.small', type: 'zine', speaker: null, mode: 'glance',
    text: '(it is an acronym. of course it is.)',
    note: 'zine page Z5 2020: zine page text. The expansion of the name, small print (from the '
          + 'protocol README).' },

  // zine Z6 · Your turn
  { key: 'zine.z6.text', type: 'zine', speaker: null,
    text: 'Side effects: hyperfocus, too many AI agents, building web5.',
    note: 'zine page Z6 Your turn: zine page text.' },
  { key: 'zine.z6.stamp', type: 'zine', speaker: null, mode: 'with-previous',
    text: 'YOUR TURN.',
    note: 'zine page Z6 Your turn: zine page text.' },
  { key: 'zine.z6.margin', type: 'sign', speaker: null, mode: 'glance',
    text: "(we don't talk about web 4)",
    note: 'zine page Z6 Your turn: text on a prop, read at a glance.' },

  // ===== Chapter 4 · SEAT 4A ========================================

  // s12 · Above the grey
  { key: 'sky.s12.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'VRRRMMM',
    note: 's12 Above the grey: sound word drawn in the picture.' },
  { key: 'sky.s12.permission', type: 'pa', speaker: 'PILOT',
    text: 'Good news: we have permission.',
    note: 's12 Above the grey: announcement balloon, jagged, tail to the speaker grille.' },
  { key: 'sky.s12.cute', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Cute.',
    note: 's12 Above the grey: speech balloon.' },

  // s13 · Thinner slices
  { key: 'cabin.s13.tin', type: 'sign', speaker: null, mode: 'glance',
    text: '21,000,000 · EVER',
    note: 's13 Thinner slices: text on a prop, read at a glance.' },
  { key: 'cabin.s13.pizza', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Printing money bakes no pizza. It just cuts your slice thinner.',
    note: 's13 Thinner slices: speech balloon.' },
  { key: 'cabin.s13.ask', type: 'balloon', speaker: 'PLAYER',
    text: 'And Bitcoin?',
    note: 's13 Thinner slices: speech balloon.' },
  { key: 'cabin.s13.fixed', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Twenty-one million. Ever. The tin says so.',
    note: "s13 Thinner slices: speech balloon. Writer's note: the cap is a rule every node "
          + 'checks; the supply ends just below 21 million.' },

  // mg3 · STACK! (play) · v2 (round 22): stack on the beat, the cabin copies, cheat, NOPE.
  { key: 'mg3.pre.b', type: 'balloon', speaker: 'NEIGHBOUR', mode: 'pre',
    text: "It's basically a bl—",
    note: 'mg3 STACK! (pre-roll): subtitle. The BEEEP cuts him off.' },
  { key: 'mg3.pre.beep', type: 'sfx', speaker: null, mode: 'glance',
    text: 'BEEEP',
    note: 'mg3 STACK! (pre-roll): HUD sound word by the neighbour; a biscuit drops into the jar.' },
  { key: 'mg3.pre.jar', type: 'sign', speaker: null, mode: 'glance',
    text: 'B-WORD JAR',
    note: 'mg3 STACK! (pre-roll): HUD tag on the glass jar on his tray. The only place the '
          + 'b-word appears.' },
  { key: 'mg3.pre.habit', type: 'balloon', speaker: 'NEIGHBOUR', mode: 'pre',
    text: 'Old habit. Timechain.',
    note: 'mg3 STACK! (pre-roll): subtitle. The OG corrects himself, never the player (INTRO '
          + 'rule; GAME-DESIGN.md:331). The camera swings into the aisle: the cabin holds copies.' },
  { key: 'mg3.ledger', type: 'sign', speaker: null, mode: 'glance',
    text: 'THE WHY COMES THURSDAY',
    note: 'mg3 STACK! (play): HUD tag on the hovering biscuit until the first one lands. A tag, '
          + 'not a pre-roll caption, since Felix cut the slow start (2026-11-26, "less is '
          + 'more"); it primes, it does not define: the ledger is explained in week 1.' },
  { key: 'mg3.hint.keys', type: 'hint', speaker: null, mode: 'glance',
    text: 'Click / tap / Enter',
    note: 'mg3 STACK! (play): the keys in the HUD key-hint chip, before the verb.' },
  { key: 'mg3.hint.stack', type: 'hint', speaker: null, mode: 'glance',
    text: 'Stack',
    note: 'mg3 STACK! (play): verb of the key-hint chip until the first landing (and for 3 s).' },
  { key: 'mg3.label', type: 'sign', speaker: null, mode: 'glance',
    text: 'TIMECHAIN',
    note: 'mg3 STACK! (play): HUD tag under the tower.' },
  { key: 'mg3.entry', type: 'sign', speaker: null, mode: 'glance',
    text: '4A → 4B: 2 peanuts',
    note: 'mg3 STACK! (play): HUD tag on the first biscuit for 1.5 s after it lands: a biscuit '
          + 'is a payment.' },
  { key: 'mg3.grade.perfect', type: 'sfx', speaker: null, mode: 'glance',
    text: 'PERFECT',
    note: 'mg3 STACK! (play): HUD sound word by the tower when a drop hits the beat; a streak '
          + 'adds "×n". The tower stays straight.' },
  { key: 'mg3.grade.good', type: 'sfx', speaker: null, mode: 'glance',
    text: 'GOOD',
    note: 'mg3 STACK! (play): HUD sound word for a drop a little off the beat.' },
  { key: 'mg3.grade.ok', type: 'sfx', speaker: null, mode: 'glance',
    text: 'WONKY',
    note: 'mg3 STACK! (play): HUD sound word for a drop far off the beat; it lands crooked and '
          + 'the tower leans. Never a fail.' },
  { key: 'mg3.sfx.first', type: 'sfx', speaker: null, mode: 'glance',
    text: 'TICK. TOCK. NEXT BLOCK.',
    note: 'mg3 STACK! (play): HUD sound word over the tower, first landing only.' },
  { key: 'mg3.dare', type: 'whisper', speaker: 'NEIGHBOUR', mode: 'play',
    text: 'Psst. Pay yourself.',
    note: 'mg3 STACK! (play): subtitle, whispered, while he holds out the gold biscuit. Open for '
          + 'Felix: or "Now cheat. Swap the bottom one."' },
  { key: 'mg3.hint.swap', type: 'hint', speaker: null, mode: 'glance',
    text: 'Swap',
    note: 'mg3 STACK! (play): verb of the key-hint chip during the dare.' },
  { key: 'mg3.entry.gold', type: 'sign', speaker: null, mode: 'glance',
    text: '4B → 4A: 999 peanuts',
    note: 'mg3 STACK! (play): HUD tag on the gold biscuit: the fake pays the player 999 peanuts '
          + '(s13: "Nobody can print more").' },

  // mg3r · STACK! (result)
  { key: 'mg3.b.reply', type: 'balloon', speaker: 'NEIGHBOUR', mode: 'glance',
    text: 'Worth a try.',
    note: 'mg3r STACK! (result): subtitle while his tower slides, only when the neighbour swapped '
          + '(idle, skip or timeout). Timed by the game (stack.ts STACK_RESULT_LINES).' },
  { key: 'mg3.cabin.nope', type: 'sfx', speaker: null, mode: 'glance',
    text: 'NOPE.',
    note: 'mg3r STACK! (result): big HUD title while the whole cabin lifts its copies.' },
  { key: 'mg3.gag.0', type: 'balloon', speaker: 'PASSENGER', mode: 'glance',
    text: 'Mine says two peanuts.',
    note: 'mg3r STACK! (result): one of six seeded gag lines of the cabin after NOPE.' },
  { key: 'mg3.gag.1', type: 'balloon', speaker: 'PASSENGER', mode: 'glance',
    text: 'Row eight also says two.',
    note: 'mg3r STACK! (result): seeded gag line.' },
  { key: 'mg3.gag.2', type: 'balloon', speaker: 'PASSENGER', mode: 'glance',
    text: 'Let me compare. ... Nope.',
    note: 'mg3r STACK! (result): seeded gag line.' },
  { key: 'mg3.gag.3', type: 'balloon', speaker: 'PASSENGER', mode: 'glance',
    text: 'I ate one. Still says two.',
    note: 'mg3r STACK! (result): seeded gag line, a kid.' },
  { key: 'mg3.gag.4', type: 'balloon', speaker: 'PASSENGER', mode: 'glance',
    text: 'Wha? Nope.',
    note: 'mg3r STACK! (result): seeded gag line, just woken up.' },
  { key: 'mg3.gag.5', type: 'balloon', speaker: 'PASSENGER', mode: 'glance',
    text: "Can't see. Assuming nope.",
    note: 'mg3r STACK! (result): seeded gag line, back row.' },
  { key: 'mg3.result.verify', type: 'sfx', speaker: null, mode: 'glance',
    text: "DON'T TRUST. VERIFY.",
    note: 'mg3r STACK! (result): big HUD title when the copy is passed forward. The only time '
          + 'the phrase is shown big in the intro.' },
  { key: 'mg3.result.say', type: 'balloon', speaker: 'NEIGHBOUR', mode: 'glance',
    text: 'Why did nobody take his gold biscuit?',
    note: 'mg3r STACK! (result): subtitle over the rebuilt tower. A question, no definition: '
          + "the block is explained in week 1 (Felix 2026-11-26). Writer's note: in reality nodes reject the fake block; nothing "
          + 'collapses, and the true chain simply carries on. Strictly only the first joint '
          + 'breaks; everything above is invalid because it builds on it.' },
  // s14a · Roll your own
  { key: 'cabin.s14a.roll', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Not your keys, not your cookies. Roll your own.',
    note: "s14a Roll your own: speech balloon. The only form of the 'not your keys' motto in the "
          + 'intro (biscuit variant).' },
  { key: 'cabin.s14a.stone', type: 'label', speaker: null,
    text: 'STONE: keep it. Never lend it.',
    note: "s14a Roll your own: handwritten label with a pointer line to the seal stone (Felix, "
          + "2026-11-26: a stone engraved '600 000 000 000' and 'www.600.wtf', art/stone.ts)." },
  { key: 'cabin.s14a.seal', type: 'label', speaker: null, mode: 'with-previous',
    text: 'PRINT: show it to anyone.',
    note: 's14a Roll your own: handwritten label with a pointer line.' },

  // mg4 · SEAL! (play)
  { key: 'mg4.verb.roll', type: 'verb', speaker: null, mode: 'glance',
    text: 'ROLL!',
    note: 'mg4 SEAL! (play): minigame verb in sound-word lettering.' },
  { key: 'mg4.sfx.dice', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KLAKKLAKKLAK',
    note: 'mg4 SEAL! (play): sound word drawn in the picture.' },
  { key: 'mg4.issued', type: 'caption', speaker: null, mode: 'play',
    text: 'Nobody issued it.',
    note: 'mg4 SEAL! (play): narrator box.' },
  { key: 'mg4.bank', type: 'napkin', speaker: null, mode: 'play',
    text: 'Lend us your stone? Just to verify.',
    note: 'mg4 SEAL! (play): handwritten napkin. The bank asks for the seal stone; never lend it. '
          + 'At most 38 characters, so its reading time stays within SEAL_BANK_READ_S.' },
  { key: 'mg4.bank.from', type: 'sign', speaker: null, mode: 'glance',
    text: '— Time-Savings Bank',
    note: 'mg4 SEAL! (play): text on a prop, read at a glance.' },
  { key: 'mg4.bank.ok', type: 'sign', speaker: null, mode: 'glance',
    text: 'OK',
    note: "mg4 SEAL! (play): the box to tick on the bank's napkin; clicking it gives the same "
          + "gag as ignoring it (the neighbour's hand slaps the napkin away)." },
  { key: 'mg4.sfx.nope', type: 'sfx', speaker: null, mode: 'glance',
    text: 'NOPE.',
    note: 'mg4 SEAL! (play): sound word drawn in the picture.' },
  { key: 'mg4.verb.seal', type: 'verb', speaker: null, mode: 'glance',
    text: 'SEAL!',
    note: 'mg4 SEAL! (play): minigame verb in sound-word lettering.' },
  { key: 'mg4.napkin', type: 'napkin', speaker: null, mode: 'glance',
    text: 'gm',
    note: 'mg4 SEAL! (play): handwritten napkin.' },
  { key: 'mg4.sfx.stamp', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KA-THUNK',
    note: 'mg4 SEAL! (play): sound word drawn in the picture.' },
  { key: 'mg4.route.relay', type: 'sign', speaker: null, mode: 'glance',
    text: 'RELAY',
    note: 'mg4 SEAL! (play): small tag over each of the three route panels: the hands that pass '
          + 'the note on are relays (the word the zine used, Z5).' },
  { key: 'mg4.route.trolley', type: 'sign', speaker: null, mode: 'glance',
    text: 'NO NOTES.',
    note: 'mg4 SEAL! (play): text on a prop, read at a glance.' },
  { key: 'mg4.route.trolley.bank', type: 'sign', speaker: null, mode: 'glance',
    text: 'Time-Savings Bank catering',
    note: 'mg4 SEAL! (play): the trolley that refuses the note belongs to the bank.' },
  { key: 'mg4.route.fake', type: 'napkin', speaker: null, mode: 'glance',
    text: 'gn',
    note: 'mg4 SEAL! (play): handwritten napkin.' },
  { key: 'mg4.sfx.crack', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KRRK',
    note: 'mg4 SEAL! (play): sound word drawn in the picture.' },
  { key: 'mg4.route.broken', type: 'label', speaker: null, mode: 'glance',
    text: 'seal broken',
    note: 'mg4 SEAL! (play): handwritten label with a pointer line.' },
  { key: 'mg4.tag', type: 'sign', speaker: null, mode: 'glance',
    text: 'M. HORA',
    note: 'mg4 SEAL! (play): name tag of the crew member at the cockpit door, on the route that '
          + 'delivers (in Momo, Master Hora keeps time for everyone). Never explained.' },

  // mg4r · SEAL! (result)
  { key: 'mg4.result.pa', type: 'pa', speaker: 'PILOT',
    text: 'Cockpit says gm, row four.',
    note: 'mg4r SEAL! (result): announcement balloon, jagged, tail to the speaker grille.' },
  { key: 'mg4.result.cap', type: 'caption', speaker: null,
    text: 'Refused once. Faked once. Delivered anyway.',
    note: 'mg4r SEAL! (result): narrator box.' },
  { key: 'mg4.result.say', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Seal held. The faker sulks.',
    note: "mg4r SEAL! (result): speech balloon. 'Same kind of key', never 'the same key' (key "
          + 'reuse would be an anti-pattern).' },

  // ===== Chapter 5 · APPROACH ========================================

  // s14 · Local time
  { key: 'cabin.s14.upright', type: 'pa', speaker: 'ATTENDANT',
    text: 'Please return your Timechain to the upright position.',
    note: 's14 Local time: announcement balloon, jagged, tail to the speaker grille. Spoken over '
          + 'the closed shade, before it opens; the neighbour straightens his tower.' },
  { key: 'cabin.s14.sfx.shade', type: 'sfx', speaker: null, mode: 'glance',
    text: 'SHHK',
    note: 's14 Local time: sound word drawn in the picture.' },
  { key: 'cabin.s14.pa', type: 'pa', speaker: 'PILOT',
    text: 'We begin our descent. Local time: yours.',
    note: 's14 Local time: announcement balloon, jagged, tail to the speaker grille.' },
  { key: 'cabin.s14.sfx.beat', type: 'sfx', speaker: null, mode: 'glance',
    text: 'tk · tk · tss',
    note: 's14 Local time: sound word drawn in the picture.' },

  // s15 · A pirate ship?
  { key: 'sky.s15.ask', type: 'balloon', speaker: 'PASSENGER',
    text: 'Is that a pirate ship?',
    note: 's15 A pirate ship?: speech balloon.' },
  { key: 'sky.s15.normal', type: 'balloon', speaker: 'NEIGHBOUR',
    text: "It's Madeira. Probably normal.",
    note: 's15 A pirate ship?: speech balloon.' },
  { key: 'sky.s15.ours', type: 'whisper', speaker: 'NEIGHBOUR',
    text: 'Ours.',
    note: 's15 A pirate ship?: whisper balloon, small and dashed.' },

  // ===== Chapter 6 · TOUCHDOWN ========================================

  // s16 · Crosswind
  { key: 'cabin.s16.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'WHOOOSH',
    note: 's16 Crosswind: sound word drawn in the picture.' },
  { key: 'cabin.s16.pa', type: 'pa', speaker: 'PILOT',
    text: 'Bit of wind. Please hold on to your coffee.',
    note: 's16 Crosswind: announcement balloon, jagged, tail to the speaker grille.' },

  // s17 · Short final
  { key: 'sky.s17.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'VRRRAAAM',
    note: 's17 Short final: sound word drawn in the picture.' },

  // s18 · Touchdown
  { key: 'sky.s18.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'SKREEE!',
    note: 's18 Touchdown: sound word drawn in the picture.' },

  // s19 · The clap
  { key: 'cabin.s19.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'CLAP CLAP CLAP',
    note: 's19 The clap: sound word drawn in the picture.' },
  { key: 'cabin.s19.ask', type: 'balloon', speaker: 'PLAYER',
    text: 'Do we clap?',
    note: 's19 The clap: speech balloon. Today the neighbour asks; the newcomer asking fits '
          + 'better (question 6).' },
  { key: 'cabin.s19.sats', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Can I clap in sats?',
    note: 's19 The clap: speech balloon. From GAME-DESIGN.md §3.' },
  { key: 'cabin.s19.pilot', type: 'pa', speaker: 'PILOT',
    text: "Thank you. I'm here all week.",
    note: 's19 The clap: announcement balloon, jagged, tail to the speaker grille.' },

  // s19b · See you on deck
  { key: 'cabin.s19b.agents', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'My AI agents saved me six hours.',
    note: 's19b See you on deck: speech balloon.' },
  { key: 'cabin.s19b.where', type: 'balloon', speaker: 'PLAYER',
    text: 'Where did they go?',
    note: 's19b See you on deck: speech balloon.' },
  { key: 'cabin.s19b.deck', type: 'balloon', speaker: 'NEIGHBOUR',
    text: 'Good question. See you on deck.',
    note: 's19b See you on deck: speech balloon.' },
  { key: 'cabin.s19b.think', type: 'thought', speaker: 'PLAYER', mode: 'with-previous',
    text: 'Deck?',
    note: 's19b See you on deck: thought balloon.' },

  // ===== Chapter 7 · PICKUP ========================================

  // s20 · Unclaimed
  { key: 'arrival.s20.sign.arrivals', type: 'sign', speaker: null, mode: 'glance',
    text: 'Arrivals',
    note: 's20 and s21: the sign over the terminal doors (a canvas on the facade).' },
  { key: 'arrival.s20.sign.belt', type: 'sign', speaker: null, mode: 'glance',
    text: 'Baggage',
    note: 's20 Unclaimed: the sign over the belt, next to its number 3.' },
  { key: 'arrival.s20.sign.welcome', type: 'sign', speaker: null, mode: 'glance',
    text: 'Welcome to Madeira',
    note: 's20 Unclaimed: poster on the back wall of the baggage hall.' },
  { key: 'arrival.s20.sign.bank', type: 'sign', speaker: null, mode: 'glance',
    text: 'Time-Savings Bank',
    note: 's20 Unclaimed: lit ad on the back wall; the invented bank of chapter 1 is here too.' },
  { key: 'arrival.s20.sign.bankline', type: 'sign', speaker: null, mode: 'glance',
    text: 'We saved you a seat.',
    note: 's20 Unclaimed: the line under the bank ad.' },
  { key: 'arrival.s20.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'CLONK… CLONK…',
    note: 's20 Unclaimed: sound word drawn in the picture.' },
  { key: 'arrival.s20.last', type: 'caption', speaker: null,
    text: 'It came last. Of course.',
    note: 's20 Unclaimed: narrator box.' },
  { key: 'arrival.s20.hat', type: 'caption', speaker: null,
    text: 'Unclaimed.',
    note: 's20 Unclaimed: narrator box.' },

  // s21 · Doors
  { key: 'arrival.s21.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'FSSSH',
    note: 's21 Doors: sound word drawn in the picture.' },
  { key: 'arrival.s21.cap', type: 'caption', speaker: null,
    text: 'Madeira, 17:30. Nobody asks about the 5 pm.',
    note: 's21 Doors: narrator box.' },

  // s22 · The sign
  { key: 'arrival.s22.crate', type: 'sign', speaker: null, mode: 'glance',
    text: 'FOR LATER',
    note: 's22 The sign: text on a prop, read at a glance.' },
  { key: 'arrival.s22.espresso', type: 'sign', speaker: null, mode: 'glance',
    text: 'ESPRESSO ON BOARD',
    note: 's22 The sign: text on a prop, read at a glance.' },
  { key: 'arrival.s22.node', type: 'sign', speaker: null, mode: 'glance',
    text: 'node · 87 % synced',
    note: 's22 The sign: text on a prop, read at a glance. GAME-DESIGN.md gag marked [F]: needs '
          + "Felix's review." },
  { key: 'arrival.s22.welcome', type: 'balloon', speaker: 'GIGI',
    text: 'GM.',
    note: 's22 The sign: speech balloon. Felix (2026-11-26): Gigi greets with GM first.' },
  { key: 'arrival.s22.seal', type: 'balloon', speaker: 'GIGI',
    text: 'Follow the white rabbit. The rabbit hole is deep.',
    note: 's22 The sign: speech balloon. Variant after a skip of chapter 4 is not needed: the '
          + "default result of mg4 also delivers 'gm'." },
  { key: 'arrival.s22.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'KLING',
    note: 's22 The sign: sound word drawn in the picture.' },

  // s23 · Essentials
  { key: 'arrival.s23.cables', type: 'balloon', speaker: 'GIGI',
    text: "Fourteen cables? You'll fit right in.",
    note: 's23 Essentials: speech balloon.' },
  { key: 'arrival.s23.essentials', type: 'balloon', speaker: 'GIGI',
    text: 'Essentials first. Antennas are for later.',
    note: 's23 Essentials: speech balloon.' },
  { key: 'arrival.s23.ship', type: 'balloon', speaker: 'GIGI',
    text: 'Friday is Demo Day. Ship something.',
    note: 's23 Essentials: speech balloon.' },

  // mg5 · CATCH! (play)
  { key: 'mg5.pre', type: 'balloon', speaker: 'GIGI', mode: 'pre',
    text: 'You drive. I navigate.',
    note: "mg5 CATCH! (play): speech balloon. Existing line. 'Never hand your keys to anyone. "
          + "Except now.' stays at the flat key in the game (objectives/data.ts, move-in), so it "
          + 'is not used twice.' },
  { key: 'mg5.verb', type: 'verb', speaker: null, mode: 'glance',
    text: 'CATCH!',
    note: 'mg5 CATCH! (play): minigame verb in sound-word lettering.' },
  { key: 'mg5.sfx.hit', type: 'sfx', speaker: null, mode: 'glance',
    text: 'SNAP!',
    note: 'mg5 CATCH! (play): sound word drawn in the picture.' },
  { key: 'mg5.sfx.miss', type: 'sfx', speaker: null, mode: 'glance',
    text: 'PLINK',
    note: 'mg5 CATCH! (play): sound word drawn in the picture.' },
  { key: 'mg5.miss', type: 'balloon', speaker: 'GIGI', mode: 'play',
    text: 'Self-custody takes practice.',
    note: 'mg5 CATCH! (play): speech balloon. Only after a miss, while the key is fished out of '
          + 'the cup; the window closes >= 2.6 s before the shot ends.' },

  // mg5r · CATCH! (result)
  { key: 'mg5.result.fob', type: 'caption', speaker: null,
    text: 'No hands. Island time.',
    note: 'mg5r CATCH! (result): narrator box.' },
  { key: 'arrival.s24.navigator', type: 'balloon', speaker: 'GIGI',
    text: "I'm a terrible navigator.",
    note: 'mg5r CATCH! (result): speech balloon.' },

  // s25a · The other left
  { key: 'arrival.s25a.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'VRRRM',
    note: 's25a The other left: sound word drawn in the picture.' },
  { key: 'arrival.s25a.left', type: 'balloon', speaker: 'GIGI',
    text: 'Left. No. The other left.',
    note: 's25a The other left: speech balloon.' },
  { key: 'arrival.s25a.maps', type: 'balloon', speaker: 'GIGI',
    text: 'That is why we have maps.',
    note: "s25a The other left: speech balloon. Unexplained nod to the 'Maps' weeks "
          + '(GAME-DESIGN.md §3); [F].' },

  // s25b · Arguing
  { key: 'arrival.s25b.arguing', type: 'balloon', speaker: 'GIGI',
    text: 'Last one in. The others are already arguing.',
    note: 's25b Arguing: speech balloon.' },

  // s25c · Much later
  { key: 'arrival.s25c.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'BONK — CLATTER',
    note: 's25b/s25c Much later: sound word at the bump, where the antenna jumps out of the '
          + 'crate (the side panel s25b); s25c shows it lying on the road in an insert.' },
  { key: 'arrival.s25c.later', type: 'balloon', speaker: 'GIGI',
    text: 'That one was for much later.',
    note: 's25c Much later: speech balloon.' },
  { key: 'arrival.s25c.priorities', type: 'balloon', speaker: 'GIGI',
    text: 'Priorities.',
    note: 's25c Much later: speech balloon. GAME-DESIGN.md node gag [F].' },

  // s26 · Time is life
  { key: 'arrival.s26.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'FWOOSH',
    note: 's26 Time is life: sound word drawn in the picture.' },

  // s26b · Same seal
  { key: 'arrival.s26b.sfx', type: 'sfx', speaker: null, mode: 'glance',
    text: 'BZZZT',
    note: 's26b Same seal: sound word drawn in the picture.' },
  { key: 'arrival.s26b.note', type: 'phone', speaker: null,
    text: 'gm',
    note: 's26b Same seal: phone screen text.' },
  { key: 'arrival.s26b.same', type: 'caption', speaker: null,
    text: 'Same seal. No name.',
    note: 's26b Same seal: narrator box.' },
  { key: 'arrival.s26b.cohort', type: 'caption', speaker: null,
    text: 'Six weeks. Twenty-one builders. One pirate ship.',
    note: 's26b Same seal: narrator box.' },

  // s27 · Handover
  { key: 'arrival.s27.flat', type: 'subtitle', speaker: 'GIGI',
    text: 'Flat is up in the old town. Mind the trailer.',
    note: 's27 Handover: game subtitle after the handover.' },
  { key: 'arrival.s27.hint', type: 'hint', speaker: null, mode: 'glance',
    text: 'W A S D to ride',
    note: 's27 Handover: gameplay hint.' },
  { key: 'arrival.s27.goal', type: 'sign', speaker: null, mode: 'glance',
    text: 'Your flat',
    note: 's27 Handover: name on the goal beacon over the flat (the game draws it).' },
  { key: 'arrival.s27.blocker', type: 'subtitle', speaker: 'GIGI',
    text: 'The flat is the other way. The arrow knows.',
    note: 'After the handover: Gigi, when the player rides away from the bay (soft blocker).' },

  // ===== Holds of the world shots ============================================================
  { key: 'hold.tunnel', type: 'hold', speaker: null, mode: 'glance',
    text: 'Long tunnel.',
    note: 's26 Time is life: hold line while the bay world is not ready behind the tunnel.' },

  // ===== Signs and screens of the office set ==================================================
  { key: 'office.screen.calendar.title', type: 'sign', speaker: null, mode: 'glance',
    text: 'Calendar · Today',
    note: "Office: window title of the calendar on the player's monitor." },
  { key: 'office.screen.mail.title', type: 'sign', speaker: null, mode: 'glance',
    text: 'Mail · Settings',
    note: "Office s09: window title of the auto reply on the player's monitor." },
  { key: 'office.screen.sheet.title', type: 'sign', speaker: null, mode: 'glance',
    text: 'KPI tracker final_FINAL_v7',
    note: "Office: window title on the colleagues' spreadsheet monitors (background)." },
  { key: 'office.screen.deck.title', type: 'sign', speaker: null, mode: 'glance',
    text: 'Q3 synergy deck',
    note: "Office: title on the colleagues' slide monitors (background)." },
  { key: 'office.screen.deck.sub', type: 'sign', speaker: null, mode: 'glance',
    text: 'Flat is the new up',
    note: "Office: subtitle of the slide deck on the colleagues' monitors (background)." },
  { key: 'office.screen.it.title', type: 'sign', speaker: null, mode: 'glance',
    text: 'IT NOTICE',
    note: "Office s07: banner title on the player's monitor; the readable text is office.s07.it." },
  { key: 'office.s05.board.axis', type: 'sign', speaker: null, mode: 'glance',
    text: 'Q1 Q2 Q3 Q4',
    note: 'Office s05: axis labels under the whiteboard chart, one word per quarter.' },
  { key: 'office.s05.board.note', type: 'sign', speaker: null, mode: 'glance',
    text: 'synergy!',
    note: 'Office s05: scribble next to the arrow that went sideways.' },
  { key: 'office.kitchen.coffee', type: 'sign', speaker: null, mode: 'glance',
    text: 'Out of order. Since forever.',
    note: 'Office: note on the coffee machine; one sentence per line on the sign.' },
  { key: 'office.lift.floor', type: 'sign', speaker: null, mode: 'glance',
    text: '4',
    note: 'Office: floor number in the lift display (s09b counts down from it).' },
  { key: 'office.dress.bank', type: 'sign', speaker: null, mode: 'glance',
    text: 'TIME-SAVINGS BANK',
    note: "Office set dressing: the invented bank's name at the foot of its posters." },
  { key: 'office.dress.poster.banked', type: 'sign', speaker: null, mode: 'glance',
    text: 'TIME SAVED IS TIME BANKED.',
    note: 'Office set dressing: bank poster on the wall over the printer (s08b, s09).' },
  { key: 'office.dress.poster.count', type: 'sign', speaker: null, mode: 'glance',
    text: 'EVERY MINUTE COUNTS. WE COUNT THEM.',
    note: "Office set dressing: the bank's banner over the main aisle (s01, s02); one sentence "
          + 'per line.' },
  { key: 'office.dress.poster.pillar', type: 'sign', speaker: null, mode: 'glance',
    text: 'LUNCH IS A LOAN.',
    note: 'Office set dressing: bank poster on the third pillar, above the water cooler (s01, '
          + 's02); short, so it reads from the aisle.' },
  { key: 'office.dress.cooler', type: 'sign', speaker: null, mode: 'glance',
    text: 'WATER BREAK · 90 seconds. The bank is counting.',
    note: 'Office set dressing: laminated note taped to the water cooler in the aisle (s02); the '
          + 'first part is the heading.' },
  { key: 'office.dress.poster.idle', type: 'sign', speaker: null, mode: 'glance',
    text: 'IDLE HANDS EARN NO INTEREST.',
    note: 'Office set dressing: bank poster in the meeting room next to the whiteboard (s05).' },
  { key: 'office.dress.printer', type: 'sign', speaker: null, mode: 'glance',
    text: 'PRINTER · Waiting is idle time. Please wait faster.',
    note: 'Office set dressing: note taped to the wall over the printer (s08b); the first part '
          + 'is the heading.' },
  { key: 'office.dress.pizza', type: 'sign', speaker: null, mode: 'glance',
    text: 'PIZZA MONDAY · One slice per head. Heads are counted.',
    note: 'Office set dressing: note on the kitchen cabinet over the pizza and a copy on the '
          + 'counter next to the box (s05c); the first part is the heading.' },

  // ===== Overlay: start screen, buttons, holds ================================================
  { key: 'ui.gate.title', type: 'ui', speaker: null, mode: 'glance',
    text: 'SEC SIMULATOR',
    note: 'Start screen title; the key press here unlocks the sound.' },
  { key: 'ui.gate.press', type: 'ui', speaker: null, mode: 'glance',
    text: 'Press any key to start',
    note: 'Start screen prompt.' },
  { key: 'ui.keys', type: 'ui', speaker: null, mode: 'glance',
    text: 'Esc or hold Space · N next chapter',
    note: 'Small key hint next to the skip button.' },
  { key: 'ui.sound.on', type: 'ui', speaker: null, mode: 'glance',
    text: 'Sound: on',
    note: 'Sound button while the sound plays.' },
  { key: 'ui.sound.off', type: 'ui', speaker: null, mode: 'glance',
    text: 'Sound: off',
    note: 'Sound button while muted.' },
  { key: 'ui.skip', type: 'ui', speaker: null, mode: 'glance',
    text: 'Skip intro',
    note: 'Skip button, bottom right; skips everything and lands in the end state.' },
  { key: 'ui.next', type: 'ui', speaker: null, mode: 'glance',
    text: 'next chapter ▸',
    note: 'Small tab in the control row under the page (or N): jumps to the start of the next '
          + 'chapter.' },
  { key: 'ui.next.label', type: 'ui', speaker: null, mode: 'glance',
    text: 'Next chapter (N)',
    note: 'Accessible name of the next tab for screen readers.' },
  { key: 'ui.zine.hint', type: 'ui', speaker: null, mode: 'glance',
    text: 'click or ▸ next page · ◂ back',
    note: 'Zine pages at the gate: small hint at the bottom of the sheet; the pages also turn by '
          + 'themselves after their reading time.' },
  { key: 'ui.zine.prev', type: 'ui', speaker: null, mode: 'glance',
    text: '◂',
    note: 'Zine viewer after the intro (__secsim.intro.zine()): button to the page before.' },
  { key: 'ui.zine.prev.label', type: 'ui', speaker: null, mode: 'glance',
    text: 'Previous page',
    note: 'Zine viewer: accessible name of the button to the page before.' },
  { key: 'ui.zine.next', type: 'ui', speaker: null, mode: 'glance',
    text: '▸',
    note: 'Zine viewer: button to the next page (a click on the page or the right arrow too).' },
  { key: 'ui.zine.next.label', type: 'ui', speaker: null, mode: 'glance',
    text: 'Next page',
    note: 'Zine viewer: accessible name of the button to the next page.' },
  { key: 'ui.zine.close', type: 'ui', speaker: null, mode: 'glance',
    text: 'Close',
    note: 'Zine viewer: closes it (Esc too).' },
  { key: 'ui.skipgame', type: 'ui', speaker: null, mode: 'glance',
    text: 'skip game ▸',
    note: 'Orange tab in the control row while a panel is playable: ends the minigame with its '
          + 'default result.' },
  { key: 'ui.hold.loading', type: 'ui', speaker: null, mode: 'glance',
    text: 'Loading ...',
    note: 'Hold line while a set loads and its shot names no hold of its own.' },
  { key: 'ui.hold.island', type: 'ui', speaker: null, mode: 'glance',
    text: 'Loading the island ...',
    note: 'Hold line while the game world is not loaded yet (also after a skip).' },
  { key: 'ui.slate.placeholder', type: 'ui', speaker: null, mode: 'glance',
    text: 'placeholder set',
    note: 'Debug slate on a shot whose set did not load.' },
] as const satisfies readonly LineDef[];

/** Key of any line in LINES. */
export type LineKey = (typeof LINES)[number]['key'];

/** Lines by key. */
export const LINE_BY_KEY: ReadonlyMap<string, LineDef> = new Map(
  LINES.map((item: LineDef) => [item.key, item]),
);

/** True if a line with this key exists. */
export function hasLine(key: string): key is LineKey {
  return LINE_BY_KEY.has(key);
}

/** The line of a key; throws on an unknown key, so a typo fails loudly in tests. */
export function line(key: LineKey | string): LineDef {
  const found = LINE_BY_KEY.get(key);
  if (!found) throw new Error(`Unknown intro line: ${key}`);
  return found;
}

/** Fill `{name}` placeholders; missing values stay as written. */
export function fillTemplate(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);
}
