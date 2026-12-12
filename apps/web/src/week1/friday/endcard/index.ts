/**
 * Week 1's end card (docs/W1-DEMO-SPEC.md section 4, row 26). When `week-end` starts, the
 * week's receipt opens over the night in the next frame, once (flag `end-card`); while the
 * step runs, E at the flat door opens it again. Continue (E or Enter) ends the step: the story
 * reaches free time, week 1 counts in the quest log, its cursor moves to week 2's Demo Day, the
 * sky goes to 09:00 and a toast says "Week 2 begins." Stay (Esc) closes the card and keeps the
 * hold. While open, the card hears every key first (capture on the window) and keeps it from
 * the HUD's Esc, the walk and Friday's second key. A build made with VITE_DEMO_END=w1 ends the
 * beta here: no Continue, Stay alone.
 *
 * The context has no wallet state (spec 6.2), so the money row reads the wallet's save; every
 * row comes from that save and the week 1 flags, both persisted, never from this session.
 */
import { demoEndsAfterWeek1 } from '../../../buildFlags';
import { DAYS } from '../../../calendar/days';
import { readStored } from '../../../collectibles/store';
import { tableSlot } from '../../../table/model';
import { timesWord } from '../../../flat/logic';
import type { HeistHaul } from '../../../lockin/rooms/w1.heist';
import {
  dayTally,
  fillLine,
  formatEur,
  parseWalletSave,
  type WalletState,
} from '../../../wallet/logic';
import type { W1Flags } from '../../flags';
import type { EndCardState, Week1Context } from '../../types';
import type { KeyTarget } from '../keys';
import { CARD_REACH_M, flatDoorAt } from '../notes';
import { END_CARD } from './lines.data';
import { createEndCardView, type EndCardView } from './view';

/** The step of the end card. */
export const END_STEP = 'week-end';
/** The sky hour after Continue: week 2's first morning. */
export const MORNING_HOURS = 9;
/** Seconds after the card opens in which keys do nothing: the E that opened it, a held E. */
export const CALM_S = 0.4;
/** Seconds the toast "Week 2 begins." stays. */
export const TOAST_S = 4;
/** The wallet's save (wallet/index.ts writes it on every change; quests/saves.data.ts). */
export const WALLET_KEY = 'secsim.wallet.v1';

/** Keys that press the card's first button: Continue, or Stay in a beta build. */
const PRESS = new Set(['KeyE', 'Enter', 'NumpadEnter']);
/** Sats with thousands grouped, as the wallet strip writes them, without the unit. */
const GROUPED = new Intl.NumberFormat('en-GB');
/**
 * The card hears keys before the window's other listeners. An options object, not `true`:
 * Node's EventTarget (the tests) removes a listener added with `true` only by the object.
 */
const CAPTURE: AddEventListenerOptions = { capture: true };

/** The week 1 flags the rows read. */
export type FlagReader = Pick<W1Flags, 'has'>;

/** What the heist brought, from the week 1 flags, as game.ts hands it to the lock-in. */
export function haulOf(flags: FlagReader): HeistHaul {
  const coffee = flags.has('coffee-nephew')
    ? 'nephew'
    : flags.has('coffee') || flags.has('coffee-box')
      ? 'box'
      : null;
  return { coffee, adapters: flags.has('adapters'), ticket: flags.has('ticket') };
}

/** The week in money, Sunday to Friday. */
export interface WeekTally {
  satsSpent: number;
  cardUses: number;
  bankCutCents: number;
}

/**
 * The day tallies of the week summed. A day's bank cut already counts every day before it, so
 * the week's cut is the largest of them, not their sum.
 */
export function weekTally(state: WalletState | null): WeekTally {
  const week: WeekTally = { satsSpent: 0, cardUses: 0, bankCutCents: 0 };
  if (!state) return week;
  for (const day of DAYS) {
    const tally = dayTally(state, day);
    week.satsSpent += tally.satsSpent;
    week.cardUses += tally.cardUses;
    week.bankCutCents = Math.max(week.bankCutCents, tally.bankCutCents);
  }
  return week;
}

/** The receipt rows: the money, the haul, the seals, the photo, the demo. */
export function endCardRows(wallet: WalletState | null, flags: FlagReader): string[] {
  const week = weekTally(wallet);
  const haul = haulOf(flags);
  const slot = tableSlot(flags);
  const { items, sealParts } = END_CARD;
  const notice = flags.has('notice')
    ? [sealParts.notice]
    : flags.has('notice-lgtm')
      ? [sealParts.noticeLgtm]
      : [];
  const seals = [...notice, ...(flags.has('seal-valid') ? [sealParts.messages] : [])];
  const photo = flags.has('ticket-photo') ? END_CARD.photoFiled : END_CARD.photo;
  return [
    fillLine(END_CARD.money, {
      sats: GROUPED.format(week.satsSpent),
      cards: timesWord(week.cardUses),
      cut: formatEur(week.bankCutCents),
    }),
    fillLine(END_CARD.haul, {
      coffee: haul.coffee === null ? items.coffee.missing : items.coffee[haul.coffee],
      adapters: haul.adapters ? items.adapters.fetched : items.adapters.missing,
      ticket: haul.ticket ? items.ticket.fetched : items.ticket.missing,
    }),
    seals.length > 0 ? fillLine(END_CARD.seals, { seals: seals.join(', ') }) : END_CARD.noSeals,
    ...(flags.has('photo') ? [photo] : []),
    slot ? fillLine(END_CARD.table, { slot }) : END_CARD.demo,
  ];
}

/** The dim lines under the receipt: the footer, and in a beta build the end of the beta. */
export function endCardFooter(beta: boolean): string[] {
  return beta ? [END_CARD.footer, END_CARD.beta] : [END_CARD.footer];
}

/** What the card uses of the week 1 context. */
export type EndCardContext = Pick<
  Week1Context,
  'container' | 'story' | 'flags' | 'player' | 'flatDoor' | 'setTime'
>;

/** What the card needs beyond the context; tests replace the browser's parts. */
export interface EndCardOptions {
  /** Where keys are heard, in the capture phase: the window in the game; null hears none. */
  keys: KeyTarget | null;
  /** A steady clock in milliseconds. */
  now: () => number;
  /** The card on screen; default the DOM card where a document exists, else none. */
  view?: EndCardView | null;
  /** The wallet as saved now; default the wallet's save in localStorage. */
  wallet?: () => WalletState | null;
  /** True in a build that ends after week 1; default VITE_DEMO_END=w1. */
  beta?: boolean;
}

/** The end card as Friday's part drives it. */
export interface EndCard {
  /** One frame: true while the card is open, or when E at the door opened it. */
  update(dt: number, interact: boolean): boolean;
  prompt(): string | null;
  /** Debug: the card and its rows; null with the card closed off its step. */
  state(): EndCardState | null;
  /** Continue: true if it ended the step (never in a beta build). */
  advance(): boolean;
  /** Stay: true if it closed the card. */
  stay(): boolean;
  dispose(): void;
}

/** The wallet as its save holds it now; null without a save. */
function savedWallet(): WalletState | null {
  return parseWalletSave(readStored(WALLET_KEY));
}

/** The end card over the week 1 context. */
export function createEndCard(ctx: EndCardContext, options: EndCardOptions): EndCard {
  const beta = options.beta ?? demoEndsAfterWeek1();
  const wallet = options.wallet ?? savedWallet;
  const view =
    options.view !== undefined
      ? options.view
      : typeof document === 'undefined'
        ? null
        : createEndCardView(ctx.container);
  let open = false;
  let openedAt = 0;
  let offer = false;
  /** The step started and the card has not shown yet: it opens in the part's next frame. */
  let due = false;

  const active = (): boolean => ctx.story.objective() === END_STEP;
  const rows = (): string[] => [...endCardRows(wallet(), ctx.flags), ...endCardFooter(beta)];

  function onKey(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.ctrlKey || key.metaKey || key.altKey) return;
    // Nothing behind the card hears a key while it is open: not the HUD's Esc, not the walk.
    key.preventDefault();
    key.stopImmediatePropagation();
    if (key.repeat || options.now() - openedAt < CALM_S * 1000) return;
    if (key.code === 'Escape') stay();
    else if (PRESS.has(key.code)) {
      if (beta) stay();
      else advance();
    }
  }

  function show(): boolean {
    if (open || !active()) return false;
    open = true;
    openedAt = options.now();
    ctx.flags.set('end-card');
    const model = {
      title: END_CARD.title,
      rows: endCardRows(wallet(), ctx.flags),
      footer: endCardFooter(beta),
      beta,
    };
    view?.show(model, { onContinue: advance, onStay: stay });
    options.keys?.addEventListener('keydown', onKey, CAPTURE);
    return true;
  }

  function close(): void {
    if (!open) return;
    open = false;
    options.keys?.removeEventListener('keydown', onKey, CAPTURE);
    view?.hide();
  }

  function advance(): boolean {
    if (beta || !active() || !ctx.story.complete(END_STEP)) return false;
    close();
    ctx.setTime(MORNING_HOURS);
    view?.toast(END_CARD.toast.title, END_CARD.toast.note, TOAST_S);
    return true;
  }

  function stay(): boolean {
    if (!open) return false;
    close();
    return true;
  }

  // The card opens by itself once; a reload on the step finds it behind the door. Any other
  // start (Continue, a jump, a cheat) closes it.
  const offStart = ctx.story.onStart((id) => {
    due = id === END_STEP && !ctx.flags.has('end-card');
    if (id !== END_STEP) close();
  });

  return {
    update(dt: number, interact: boolean): boolean {
      view?.update(dt);
      offer = false;
      // A frame after the start, so the rows see the arrival's swap the hub books first then
      // (?step=week-end, a reload on the step).
      if (due) {
        due = false;
        show();
      }
      if (open) return true;
      if (!active()) return false;
      const at = flatDoorAt(ctx);
      const me = ctx.player();
      offer = at !== null && !me.riding && Math.hypot(me.x - at.x, me.z - at.z) <= CARD_REACH_M;
      return offer && interact && show();
    },
    prompt: () => (offer && !open ? END_CARD.door : null),
    state: () => (open || active() ? { open, rows: rows() } : null),
    advance,
    stay,
    dispose(): void {
      offStart();
      close();
      view?.dispose();
    },
  };
}
