/** Screen side of the taxi: the destination picker, the black of the cut and its caption. */
import './taxi.css';
import { TAXI_UI } from './data';
import { type Destination, pickerKeys } from './logic';

/** The taxi's DOM. */
export interface TaxiView {
  showPicker(destinations: readonly Destination[], onPick: (index: number) => void): void;
  hidePicker(): void;
  /** 0 clear .. 1 black. */
  setBlack(value: number): void;
  /** Caption over the black, or null. */
  setCaption(title: string | null, sub?: string): void;
  dispose(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent?.append(node);
  return node;
}

/** Create the taxi's panels inside the HUD container; nothing shows until asked. */
export function createTaxiView(container: HTMLElement): TaxiView {
  const black = element('div', 'taxi-black', container);
  const picker = element('div', 'hud-panel taxi-picker', container);
  picker.hidden = true;
  const caption = element('div', 'hud-panel taxi-caption', container);
  caption.hidden = true;

  return {
    showPicker(destinations, onPick): void {
      picker.replaceChildren();
      element('h3', 'taxi-title', picker).textContent = TAXI_UI.title;
      const list = element('ul', 'taxi-list', picker);
      destinations.forEach((destination, i) => {
        const item = element('li', 'taxi-item', list);
        if (destination.tag === 'goal') item.classList.add('is-goal');
        element('span', 'ui-key', item).textContent = String(i + 1);
        element('span', 'taxi-name', item).textContent = destination.name;
        if (destination.tag) {
          element('span', 'taxi-tag', item).textContent =
            destination.tag === 'goal' ? TAXI_UI.goalTag : TAXI_UI.homeTag;
        }
        item.addEventListener('click', () => onPick(i));
      });
      element('div', 'taxi-keys', picker).textContent = TAXI_UI.keys.replace(
        '{keys}',
        pickerKeys(destinations.length),
      );
      picker.hidden = false;
    },
    hidePicker(): void {
      picker.hidden = true;
    },
    setBlack(value: number): void {
      black.style.opacity = String(Math.min(Math.max(value, 0), 1));
    },
    setCaption(title, sub): void {
      caption.hidden = title === null;
      caption.replaceChildren();
      if (title === null) return;
      element('b', '', caption).textContent = title;
      if (sub) caption.append(sub);
    },
    dispose(): void {
      black.remove();
      picker.remove();
      caption.remove();
    },
  };
}
