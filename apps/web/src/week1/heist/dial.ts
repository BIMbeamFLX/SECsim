/**
 * The crate's dial panel (docs/W1-DEMO-SPEC.md 3.4): a DOM overlay over the HUD with the title,
 * the how-to line before anything else, the two digit wheels, a line of feedback and the keys.
 * Only the view: the crate (crate.ts) owns the keys and the lock. It is built on its first show,
 * so a game that never opens it never touches the page.
 */
import './heist.css';
import { parseHints } from '../../ui/controls';
import { keyCaps } from '../../ui/keycaps';
import { CRATE } from './lines.data';

/** What the panel shows. */
export interface DialModel {
  /** The digits entered so far, at most CRATE.digits. */
  digits: string;
  /** Feedback on the last try, '' before the first. */
  note: string;
}

/** The panel as the crate drives it. */
export interface DialView {
  /** Show the panel with this state (opens it if it was closed). */
  show(model: DialModel): void;
  hide(): void;
  dispose(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}

/** The panel in the HUD container. */
export function createDialView(container: HTMLElement): DialView {
  let root: HTMLElement | null = null;
  let wheels: HTMLElement[] = [];
  let note: HTMLElement | null = null;

  function build(): HTMLElement {
    const panel = el('section', 'hud-panel heist-dial', container);
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', CRATE.title);
    el('h3', 'heist-dial-title', panel, CRATE.title);
    el('p', 'heist-dial-how', panel, CRATE.howTo);
    const row = el('div', 'heist-dial-wheels', panel);
    wheels = Array.from({ length: CRATE.digits }, () => el('span', 'heist-dial-wheel', row));
    note = el('p', 'heist-dial-note', panel);
    note.setAttribute('aria-live', 'polite');
    const keys = el('div', 'heist-dial-keys', panel);
    for (const part of parseHints(CRATE.keys)) {
      const hint = el('span', 'hud-hint', keys);
      if (part.key !== null) hint.append(...keyCaps(part.key.split(' / ')));
      hint.append(part.text);
    }
    return panel;
  }

  return {
    show(model: DialModel): void {
      root ??= build();
      root.hidden = false;
      wheels.forEach((wheel, i) => {
        wheel.textContent = model.digits[i] ?? '·';
        wheel.classList.toggle('is-set', i < model.digits.length);
      });
      if (note) note.textContent = model.note;
    },
    hide(): void {
      if (root) root.hidden = true;
    },
    dispose(): void {
      root?.remove();
      root = null;
    },
  };
}
