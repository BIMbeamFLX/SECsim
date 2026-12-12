import { sandwichMask } from '../lockin/sandwich';
import './evidence.css';

/** Read down one column for the phone, across one slip for the same event. */
export const SLIPS = [
  ['bakery', 'MON · BAKERY', '08:59:39', '09:00:00'],
  ['tin', 'TUE · TIN', '08:32:00', '08:32:21'],
  ['mugs', 'FRI · TAP', '18:30:00', '18:30:21'],
] as const;

function clue(parent: HTMLElement, cls: string, words = ''): HTMLElement {
  const node = document.createElement('div');
  node.className = cls;
  node.textContent = words;
  parent.append(node);
  return node;
}

/** Let the player read the physical evidence before choosing an answer. */
export function showClues(
  host: HTMLElement, kind: 'calendar' | 'clocks' | 'bakery' | 'guide' | 'cat',
  retry: boolean,
): void {
  if (kind === 'guide' || kind === 'cat') return;
  if (kind === 'calendar') {
    clue(host, 'w1-snap', 'YOUR PHOTO');
    clue(host, 'w1-snap', 'BANK COPY');
    return;
  }
  if (kind === 'bakery') {
    const order = clue(host, 'w1-order');
    clue(order, '', 'SÉ BAKERY · VOUCHER 01');
    clue(order, '', 'PAID  ' + SLIPS[0][2]);
    const phone = clue(host, 'w1-time');
    clue(phone, '', 'EXPIRED');
    clue(phone, '', SLIPS[0][3]);
    return;
  }
  const box = clue(host, 'w1-bolo');
  box.dataset.count = retry ? 'two' : 'one';
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', retry
    ? 'Sandwich is asleep on a box with two bolos.' : 'Sandwich is asleep on a single bolo.');
  const nap = clue(box, 'w1-nap');
  nap.innerHTML = sandwichMask('ZZZ');
  clue(box, 'w1-lid', retry ? 'KEEP THE SPARE · D.L.' : 'RESERVED · D.L.');
  const row = clue(host, 'w1-replay');
  for (const [id, title, clock, phone] of SLIPS) {
    const paper = clue(row, 'w1-paper ' + id);
    clue(paper, 'w1-stamp', title);
    clue(paper, 'w1-pair', 'LOCAL ' + clock);
    clue(paper, 'w1-pair', 'PHONE ' + phone);
  }
  // needs Pablo's release
  clue(host, 'w1-lcd', 'TUE · PABLO’S CONSOLE   ' + SLIPS[1][2] + '   ·   SYNCED TO TIN');
}
