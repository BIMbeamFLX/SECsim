import { hasHomePlanter } from './models';
import { readStored, safeStorage, writeStored } from '../collectibles/store';
import { createCourier } from './courier';
import { paintNoticeCard, paintRudiNote, stampRudiNote } from './papers';
import { emitW1 } from '../week1/events';
import { readW1 } from '../week1/flags';
import { type BankCounter, type BankExchange, createBankCounter } from '../week1/heist/bank';
import '../week1/heist/heist.css';
import { BANK, BEDSIDE, DAWN, TUTOR } from '../week1/heist/lines.data';
import { createDawnBoard, DAWN_CARDS } from '../week1/heist/notices';

const courier = createCourier();

/** The room's own way out (interiors/index.ts); a stop that sends the player out presses it. */
export const LEAVE_LABEL = 'Leave interior';

/** Milliseconds the bank's display shows its lunch before everyone is sent out. */
export const LUNCH_MS = 1500;

/**
 * Leave the room the way its own button does; nothing happens outside a room, or once the
 * room is closed (its exit runs once).
 */
function leaveRoom(host: HTMLElement): void {
  if (!host.isConnected) return;
  const siblings = [...(host.parentElement?.children ?? [])] as HTMLElement[];
  siblings.find((node) => node.textContent === LEAVE_LABEL)?.click();
}

/** Bring a line of an encounter into view: the encounter sits below the room's picture. */
function reveal(node: Element | null | undefined): void {
  node?.scrollIntoView?.({ block: 'nearest' });
}

/** One visit at the bank's ticket machine: its counter, the bank's words, its display. */
interface BankVisit {
  counter: BankCounter;
  said: string;
  /** Absent until the first scan. Retain checked drawers across visits to the bell. */
  opened?: Set<number>;
  /** Writes the display while the machine's station shows it. */
  show: (text: string) => void;
}

/** One visit at the bedside: the messages whose seal was inspected, and whether it is done. */
interface BedsideVisit {
  checked: Set<number>;
  done: boolean;
}

/** What "seal-checked" carries: message i, and whether its seal fits the key. */
export interface SealChecked {
  i: number;
  valid: boolean;
}

/** What "notes-done" carries: true if "Sleep on it" ended it before both seals were seen. */
export interface NotesDone {
  slept: boolean;
}

/**
 * The visits of the open rooms, by their encounter host: kept across a room's stations, while
 * a room opened again gets a host, and a visit, of its own.
 */
const bankVisits = new WeakMap<HTMLElement, BankVisit>();
const bedsideVisits = new WeakMap<HTMLElement, BedsideVisit>();

/** True if Monday's grey gentleman took the player's picture (the stored week 1 flags). */
function photographed(): boolean {
  return readW1(safeStorage()).flags.includes('photo');
}

/** The visit at this room's ticket machine; a new one on the first look. */
function bankVisit(host: HTMLElement): BankVisit {
  let visit = bankVisits.get(host);
  if (!visit) {
    const counter = createBankCounter({ emit: emitW1, photo: photographed });
    visit = { counter, said: '', show: () => {} };
    bankVisits.set(host, visit);
  }
  return visit;
}

/**
 * The wait at the machine, a second at a time while the island stands still: the display
 * moves, and after 20 s the counter goes to lunch and sends everyone out. A room closed with
 * the ticket in hand counts as kept and gone.
 */
function waitAtBank(host: HTMLElement, visit: BankVisit): void {
  const timer = setInterval(() => {
    const { counter } = visit;
    if (!host.isConnected) {
      clearInterval(timer);
      counter.leave();
      return;
    }
    if (counter.tick(1)) visit.show(counter.display());
    if (counter.phase !== 'gone') return;
    clearInterval(timer);
    setTimeout(() => leaveRoom(host), LUNCH_MS);
  }, 1000);
}

/** The second scan and a hand-pulled drawer share the same slip and the same queue. */
function bankDrawers(ticket: HTMLElement, visit: BankVisit, message: HTMLElement): void {
  const scan = document.createElement('button');
  scan.type = 'button';
  scan.className = 'ui-button';
  scan.textContent = BANK.scan;
  ticket.append(scan);

  function show(opened: Set<number>): void {
    const cabinet = document.createElement('div');
    cabinet.className = 'bank-drawers';
    cabinet.setAttribute('role', 'group');
    cabinet.setAttribute('aria-label', 'Open a drawer');
    ticket.append(cabinet, message);

    const drawers = new Map<number, HTMLButtonElement>();
    const open = (number: number) => {
      if (visit.counter.phase !== 'waiting' || opened.has(27) || opened.has(number)) return;
      opened.add(number);
      update();
    };
    scan.textContent = BANK.deeper;
    scan.onclick = () => open(27);
    for (let n = 21; n <= 30; n++) {
      const drawer = document.createElement('button');
      drawer.type = 'button';
      drawer.setAttribute('aria-label', `Drawer ${n}`);
      const label = document.createElement('span');
      label.textContent = String(n);
      drawer.append(label);
      drawer.onclick = () => open(n);
      drawers.set(n, drawer);
      cabinet.append(drawer);
    }
    function update(): void {
      const found = opened.has(27);
      scan.disabled = found;
      for (const [n, drawer] of drawers) {
        drawer.disabled = found || opened.has(n);
        if (opened.has(n)) drawer.dataset.open = n === 27 ? 'slip' : 'empty';
      }
      if (found) {
        message.className = 'bank-slip';
        message.textContent = BANK.slip;
        const signal = document.createElement('small');
        signal.textContent = BANK.signal;
        ticket.append(signal);
      } else if (opened.size === 0) message.textContent = BANK.empty;
      else if (opened.size === 1) {
        message.textContent = 'LGTM: “A letter!” You shake the empty envelope. “Air mail.”';
      } else {
        const last = [...opened].at(-1);
        message.textContent = `Drawer ${last} · Empty envelope. LGTM stops counting letters.`;
      }
      reveal(ticket.parentElement?.lastElementChild);
    }
    update();
  }
  if (visit.opened) show(visit.opened);
  else scan.onclick = () => {
    if (visit.counter.phase !== 'waiting') return;
    visit.opened = new Set();
    show(visit.opened);
  };
}

/** The visit at this room's messages; a new one on the first look. */
function bedsideVisit(host: HTMLElement): BedsideVisit {
  let visit = bedsideVisits.get(host);
  if (!visit) bedsideVisits.set(host, (visit = { checked: new Set(), done: false }));
  return visit;
}

/** The messages are done: both seals seen, or slept on; told once a visit. */
function notesDone(visit: BedsideVisit, slept: boolean): void {
  if (visit.done) return;
  visit.done = true;
  const data: NotesDone = { slept };
  emitW1('notes-done', data);
}

/** A seal inspected: told once per message and visit; both seen, the messages are done. */
function sealChecked(visit: BedsideVisit, i: number, valid: boolean): void {
  if (visit.checked.has(i)) return;
  visit.checked.add(i);
  const data: SealChecked = { i, valid };
  emitW1('seal-checked', data);
  if (visit.checked.size === 2) notesDone(visit, false);
}

/** Put the playable paper and phone interactions beside their physical counterparts. */
export function inspectEncounter(host: HTMLElement, id: string, station: number, refresh: () => void) {
  host.replaceChildren();
  const message = document.createElement('p');
  message.setAttribute('aria-live', 'polite');
  const say = (s: string) => { message.textContent = s; };
  /** Say it under the paper that was checked, in view, not below a stack of tall cards. */
  const tell = (at: HTMLElement, s: string) => {
    at.append(message);
    say(s);
    reveal(message);
  };
  function paper(label: string, words: string) {
    const item = document.createElement('article'), heading = document.createElement('strong');
    heading.textContent = label;
    item.append(heading, document.createElement('br'), words);
    host.append(item);
    return item;
  }
  function action(label: string, click: () => void, parent: HTMLElement = host) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ui-button'; btn.textContent = label; btn.onclick = click;
    parent.append(btn);
  }
  if (hasHomePlanter(id) && station === 0) {
    const seed = readStored('secsim.farmer.seed');
    if (seed === 'carried') action('Plant Farmer’s seed on the windowsill', () => {
      if (writeStored('secsim.farmer.seed', 'planted')) {
        refresh(); inspectEncounter(host, id, station, refresh);
      } else say('The seed stays with you. Your browser could not save the planting.');
    });
    if (seed === 'planted') paper('Windowsill planter', 'Two small leaves in the terracotta pot.');
  } else if (id === 'dawn-courtyard' && station === 1) {
    // The 06:00 board (week1/heist/notices.ts): what is found here reaches the heist as events.
    // Each card shows under his name and picture; its words are marked where they are written.
    const board = createDawnBoard();
    const result = document.createElement('div');
    const verdict = (card: HTMLElement, lines: string[]) => {
      tell(card, lines.join(' '));
      if (!board.found) return;
      card.append(result);
      reveal(result);
    };
    action('Back to BrainOrb', () => leaveRoom(host), result);
    // Keep the signed evidence intact and distinguish it from the current timetable.
    const update = document.createElement('p');
    update.textContent = 'Archive. The match has since moved to Friday at 13:00.';
    host.append(update);
    DAWN_CARDS.forEach((note, i) => {
      const card = paper(note.label, note.text);
      action('Compare name and picture', () => verdict(card, board.compare(i)), card);
      // needs Gigi's release
      action('Check Gigi’s seal', () => {
        card.dataset.seal = note.id === 'gigi' || note.id === 'shipping' ? 'valid' : 'invalid';
        verdict(card, board.seal(i));
      }, card);
      paintNoticeCard(card, note.signer);
    });
    // A minute at the board, and LGTM checks the seals; not once the visitor has left it.
    setTimeout(() => {
      if (!message.isConnected || board.found) return;
      say(board.wait().join(' '));
      reveal(message);
      message.parentElement?.append(result);
      reveal(result);
    }, DAWN.lgtmS * 1000);
  } else if (id === 'fiat-bank' && station === 0) {
    // Thursday's number (week1/heist/bank.ts): the ticket and the wait reach the heist as events.
    const visit = bankVisit(host);
    const { counter } = visit;
    if (counter.phase === 'machine') {
      const tutor = paper(TUTOR.name, TUTOR.hello);
      const quote = document.createElement('div');
      action(TUTOR.why, () => tell(tutor, TUTOR.lesson), tutor);
      action(TUTOR.offer, () => {
        message.remove();
        quote.replaceChildren(TUTOR.quote);
        action(TUTOR.buy, () => {
          if (!quote.isConnected || counter.phase !== 'machine') return;
          const reply: BankExchange = (receipt) => {
            quote.replaceChildren();
            if (receipt === 'closed') return tell(tutor, TUTOR.closed);
            if (receipt === 'already') return tell(tutor, TUTOR.used);
            tell(tutor, receipt ? TUTOR.sold : TUTOR.short);
          };
          emitW1('bank-exchange', reply);
        }, quote);
        action(TUTOR.decline, () => {
          quote.replaceChildren();
          tell(tutor, TUTOR.kept);
        }, quote);
        reveal(quote);
      }, tutor);
      tutor.append(quote);
      const machine = paper(BANK.machine, BANK.machineWords);
      action(BANK.take, () => {
        const lines = counter.take();
        if (!lines) return;
        visit.said = lines.map((line) => `${BANK.speaker}: ${line}`).join(' ');
        waitAtBank(host, visit);
        inspectEncounter(host, id, station, refresh);
        // The display, the way out and the bank's words: in view below the room's picture.
        reveal(host.lastElementChild);
      }, machine);
    } else {
      const ticket = paper(BANK.ticket, BANK.ticketWords);
      ticket.className = 'w1-ticket';
      const display = paper(BANK.display, '');
      const screen = document.createElement('span');
      screen.className = 'heist-bank-display';
      display.append(screen);
      visit.show = (text) => { screen.textContent = text; };
      visit.show(counter.display());
      // Kept at any time; after lunch it is the way out that was coming anyway.
      action(BANK.keep, () => {
        counter.leave();
        leaveRoom(host);
      });
      say(visit.said);
      bankDrawers(ticket, visit, message);
    }
  } else if (id === 'fiat-bank' && station === 1) {
    action(BANK.bell, () => say(BANK.bellLine));
  } else if (id === 'friday-bedroom' && station === 1) {
    // Two copies of one message, unsigned: the seals say which one its sender wrote (spec 0.6).
    const visit = bedsideVisit(host);
    [false, true].forEach((authentic, i) => {
      const card = paper(`${BEDSIDE.title} ${i + 1}`, BEDSIDE.text);
      action(BEDSIDE.inspect, () => {
        card.dataset.seal = authentic ? 'valid' : 'invalid';
        stampRudiNote(card, authentic);
        tell(card, authentic ? BEDSIDE.valid : BEDSIDE.invalid);
        sealChecked(visit, i, authentic);
      }, card);
      paintRudiNote(card);
    });
    // Half a minute at the messages, and sleep becomes a way out: the seals can wait.
    setTimeout(() => {
      if (!message.isConnected) return;
      action(BEDSIDE.sleep, () => {
        notesDone(visit, true);
        leaveRoom(host);
      });
      reveal(host.lastElementChild);
    }, BEDSIDE.sleepS * 1000);
  } else if (id === 'courier-hatch' && station === 0) {
    const offer = paper('Fresh account? Free.', 'Same name. Same picture. Zero followers.');
    action('Try the fresh account', () => say('“Who’s this?” Neither BrainOrb nor Shadrach follows the new key.'), offer);
    action('Keep my key', () => say('Both still follow you. Take your signed invitation to the harbour by hand.'), offer);
  } else if (id === 'courier-hatch' && station === 1) {
    action('Pack the barbecue invitation', () => say(courier.collect('invitation')));
    action('Pack “BBQ cancelled”', () => say(courier.collect('cancellation')));
  } else if (id === 'harbour-drop') {
    if (station === 0) {
      const state = courier.state();
      paper('Delivery tray', { empty: 'No capsule. Pickup at the Lido courier hatch.',
        cancellation: 'BBQ cancelled. Signed, you. Probably.', invitation: 'Friday barbecue invitation.',
        delivered: 'Friday barbecue invitation, received by Shadrach.' }[state]);
    } else action('Check the capsule seal', () => say(courier.receive()));
  }
  if (host.childElementCount && !message.parentElement) host.append(message);
}
