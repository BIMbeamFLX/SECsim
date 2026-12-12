import type { HeistHaul } from '../lockin/rooms/w1.heist';
import type { TapeSlot } from '../minigames/pingpong/tape';
import { SLOTS, tableLink } from './model';
import { soundDemo } from './soundDemo';
import { mountTable } from './portable';
import './workshop.css';

interface WorkshopOptions {
  stage: 'build' | 'show' | 'replay';
  slot: TapeSlot;
  muted: boolean;
  haul?: HeistHaul;
  onClose(): void;
  onCoffee(): void;
  onComplete(slot: TapeSlot): void;
}

/** A short break with Scarf. The only real transfers are an explicit copy or download. */
export function mountWorkshop(container: HTMLElement, options: WorkshopOptions): () => void {
  const build = options.stage === 'build';
  const replay = options.stage === 'replay';
  let slot = options.slot;
  const previous = document.activeElement;
  const root = document.createElement('div');
  root.className = 'stt-workshop';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'stt-title');
  root.dataset.stage = options.stage;

  function add<K extends keyof HTMLElementTagNameMap>(
    parent: HTMLElement, tag: K, name: string, content = '',
  ) {
    const el = document.createElement(tag);
    el.className = name;
    el.textContent = content;
    parent.append(el);
    return el;
  }
  const sheet = add(root, 'section', 'stt-sheet');
  const copy = add(sheet, 'div', 'stt-copy');
  const top = add(copy, 'div', 'stt-row');
  add(top, 'span', 'stt-time', build ? 'FRI 08:30  /  WORKSHOP'
    : replay ? 'OPEN TABLE  /  FREE PLAY' : 'FRI 14:00  /  DEMO DAY');
  const close = add(top, 'button', 'stt-text', 'Close · Esc');
  close.onclick = options.onClose;
  const title = add(copy, 'h2', '', 'Steal the Table');
  title.id = 'stt-title';
  const chat = add(copy, 'div', 'stt-chat');
  chat.setAttribute('aria-live', 'polite');
  const who = add(chat, 'b', '', 'SCARF  /  OFFICE CHAT');
  const line = add(chat, 'p', '', build
    ? 'Dude. I’m at work. I opened your game and now I’m at work. Can you send JUST the table?'
    : 'It fits on my phone. Even the dodgy bit of tape. Did you leave that in on purpose?');
  const intro = line.textContent;
  const instruction = add(copy, 'p', 'stt-task', build
    ? 'Pick a tape spot. Serve once to test the bounce.'
    : replay ? 'Play a round or take a copy home.' : 'Show the crowd one serve. Watch the tape.');
  const right = add(sheet, 'div', 'stt-board');
  const board = add(right, 'div', 'stt-host');
  const rack = add(copy, 'div', 'stt-row stt-rack');
  const picks: HTMLButtonElement[] = [];
  const shareStatus = add(copy, 'div', 'stt-status');
  shareStatus.setAttribute('role', 'status');
  const actions = add(copy, 'div', 'stt-actions');
  const next = add(actions, 'button', 'stt-go');
  next.onclick = () => options.onComplete(slot);
  const haul = options.haul;
  if (build) {
    for (const [i, position] of SLOTS.entries()) {
      const button = add(rack, 'button', 'stt-key', (i + 1) + '  ' + position);
      button.onclick = () => select(position);
      picks.push(button);
    }
    const alt = add(actions, 'button', 'stt-text', 'Optional escape room · Proof of Coffee');
    alt.onclick = options.onCoffee;
    add(right, 'div', 'stt-kit', [
      haul?.coffee === 'nephew' ? 'Coffee via nephew' : haul?.coffee ? 'Market coffee' : 'Borrowed coffee',
      haul?.adapters ? 'Projector plugged in' : 'Borrowed adapter',
      haul?.ticket ? 'Still waiting · #9999' : 'No ticket',
    ].join('   /   '));
  } else {
    actions.append(soundDemo());
    const url = tableLink(document.baseURI, slot);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const download = add(rack, 'a', 'stt-key', 'Save offline HTML');
    download.href = url;
    download.download = 'steal-the-table-' + slot + '.html';
    const copyLink = add(rack, 'button', 'stt-key', local ? 'Copy local link' : 'Copy link');
    const fallback = add(copy, 'input', 'stt-url');
    fallback.readOnly = true;
    fallback.value = url;
    fallback.setAttribute('aria-label', 'Table link');
    fallback.hidden = true;
    shareStatus.textContent = local ? 'Share the file. The link only works on this device.'
      : 'One file. Touch or keys. No account needed.';
    copyLink.onclick = async () => {
      try {
        await navigator.clipboard.writeText(url);
        shareStatus.textContent = local ? 'Local link copied. Send the HTML to play elsewhere.' : 'Link copied.';
      } catch {
        if (!root.isConnected) return;
        fallback.hidden = false;
        fallback.select();
        shareStatus.textContent = 'Select and copy this link.';
      }
    };
    add(right, 'div', 'stt-kit', 'TOUCH + KEYS   /   ' + slot.toUpperCase() + ' TAPE   /   LOCAL PLAY');
  }
  container.append(root);
  let dispose: (() => void) | undefined;
  let ready = false;
  function select(position: TapeSlot) {
    if (dispose && slot === position) {
      board.querySelector('canvas')?.focus();
      return;
    }
    dispose?.();
    slot = position;
    root.dataset.tape = slot;
    ready = replay;
    next.disabled = !ready;
    next.textContent = replay ? 'E  ·  Back to the courtyard' : 'Serve to continue';
    for (const [i, pick] of picks.entries()) {
      pick.setAttribute('aria-pressed', String(SLOTS[i] === position));
    }
    if (build) {
      who.textContent = 'SCARF  /  OFFICE CHAT';
      line.textContent = intro;
      instruction.textContent = 'Pick a tape spot. Serve once to test the bounce.';
      shareStatus.textContent = '';
    }
    dispose = mountTable(board, position, {
      muted: options.muted,
      practice: build,
      onBounce() {
        if (ready) return;
        ready = true;
        next.disabled = false;
        if (build) {
          who.textContent = 'LGTM  /  COMPATIBILITY CHECK';
          line.textContent = '“Gamepad required.” Scarf replies, “I have a thumb.”';
          instruction.textContent = 'Keep this bounce and let Scarf play by touch.';
          shareStatus.textContent = 'Same tape for the courtyard match at 13:00.';
          next.textContent = 'E  ·  Enable touch & play';
        } else {
          line.textContent = 'That hit the edge btw. The boss just asked for the file. He’s losing 2–0.';
          instruction.textContent = 'LGTM wants to post your score to the office chat.';
          next.textContent = 'E  ·  Decline & head to the BBQ';
        }
      },
    });
  }
  select(slot);

  function keys(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.code;
    if (key === 'Tab') {
      const all = Array.from(root.querySelectorAll<HTMLElement>(
        'button:enabled, a[href], canvas, input',
      )).filter((el) => !el.hidden);
      const i = all.indexOf(document.activeElement as HTMLElement);
      all[(i + (event.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    } else if (key === 'Escape') {
      if (!event.repeat) options.onClose();
    } else if (key === 'KeyE') {
      if (!event.repeat && !next.disabled) next.click();
    } else if (build && /^Digit[1-3]$/.test(key)) {
      if (!event.repeat) select(SLOTS[Number(key.slice(-1)) - 1]);
    } else if (key === 'Space' || key === 'Enter' ||
      ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(key)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  window.addEventListener('keydown', keys, true);
  return () => {
    window.removeEventListener('keydown', keys, true);
    dispose?.();
    root.remove();
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
  };
}
