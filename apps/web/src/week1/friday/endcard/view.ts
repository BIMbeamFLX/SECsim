/**
 * Week 1's end card on screen: the sleep card's dark backdrop and hud-panel over the whole
 * screen, the title, the receipt rows, the footer and the buttons, Continue (E or Enter) and
 * Stay (Esc), or Stay alone in a beta build. The header picture (ui-end-card-w1) is not drawn
 * yet: the title heads the card until the art lands with its manifest row (spec 5.1). The toast
 * "Week 2 begins." sits in the HUD's top slot in the story toast's style. index.ts holds the
 * keys; this file only draws and reports clicks.
 */
import './endcard.css';
import { icon } from '../../../ui/icons';
import { keyCaps } from '../../../ui/keycaps';
import { hudSlot } from '../../../ui/slots';
import { END_CARD } from './lines.data';

/** What the card shows. */
export interface EndCardModel {
  title: string;
  /** The receipt: money, the haul, the seals, the photo, the demo. */
  rows: readonly string[];
  /** The dim lines under the receipt. */
  footer: readonly string[];
  /** A beta build: Stay alone, and E presses it too. */
  beta: boolean;
}

/** What the buttons do. */
export interface EndCardActions {
  onContinue(): void;
  onStay(): void;
}

/** The card and its toast as index.ts drives them; a stand-in in tests. */
export interface EndCardView {
  show(model: EndCardModel, actions: EndCardActions): void;
  hide(): void;
  /** The toast in the HUD's top slot for `seconds`. */
  toast(title: string, note: string, seconds: number): void;
  update(dt: number): void;
  dispose(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A card button: its words, then the key caps that press it. */
function button(
  label: string,
  keys: readonly string[],
  primary: boolean,
  press: () => void,
): HTMLButtonElement {
  const node = el('button', primary ? 'ui-button is-primary' : 'ui-button');
  node.type = 'button';
  node.append(el('span', 'w1-endcard-label', label), ...keyCaps(keys));
  node.addEventListener('click', press);
  return node;
}

/** Build the card, hidden, over the HUD container. */
export function createEndCardView(container: HTMLElement): EndCardView {
  const root = el('div', 'w1-endcard');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', END_CARD.title);
  // A click on the card is the card's: the world below must not take it for a look or a lock.
  root.addEventListener('pointerdown', (event) => event.stopPropagation());
  const card = el('div', 'hud-panel w1-endcard-card');
  root.append(card);
  container.append(root);

  const toast = el('div', 'hud-panel hud-toast w1-endcard-toast');
  toast.hidden = true;
  const toastTitle = el('div', 'hud-toast-title');
  const toastNote = el('div', 'hud-toast-note');
  toast.append(toastTitle, toastNote);
  hudSlot(container, 'top').append(toast);
  let toastS = 0;
  let actions: EndCardActions | null = null;

  return {
    show(model, next): void {
      actions = next;
      if (document.pointerLockElement) document.exitPointerLock();
      const go = model.beta
        ? null
        : button(END_CARD.continue, ['E', 'Enter'], true, () => actions?.onContinue());
      const stay = button(END_CARD.stay, model.beta ? ['E', 'Esc'] : ['Esc'], model.beta, () =>
        actions?.onStay(),
      );
      const buttons = el('div', 'w1-endcard-buttons');
      buttons.append(...(go ? [go, stay] : [stay]));
      card.replaceChildren(
        el('div', 'w1-endcard-title', model.title),
        ...model.rows.map((row) => el('div', 'w1-endcard-row', row)),
        ...model.footer.map((line) => el('div', 'w1-endcard-footer', line)),
        buttons,
      );
      root.hidden = false;
      (go ?? stay).focus({ preventScroll: true });
    },
    hide(): void {
      actions = null;
      root.hidden = true;
    },
    toast(title, note, seconds): void {
      toastTitle.replaceChildren(icon('spark', { lead: true }), title);
      toastNote.textContent = note;
      toast.hidden = false;
      toastS = seconds;
    },
    update(dt): void {
      if (toastS <= 0) return;
      toastS -= dt;
      if (toastS <= 0) toast.hidden = true;
    },
    dispose(): void {
      root.remove();
      toast.remove();
    },
  };
}
