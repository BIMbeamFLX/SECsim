/** Screen side of the taxi: the destination picker, the black of the cut and its caption. */
import './taxi.css';
import { ART2D, type Art2dKey, withArt2d } from '../art2d';
import { icon } from '../ui/icons';
import { TAXI_TAG_ICONS } from '../ui/iconSlots';
import { TAXI_UI } from './data';
import { type Destination, pickerKeys } from './logic';

/** Senhor Tó's taxi on the bay road at dusk, at the head of the picker (shown 320x180). */
export const TAXI_RIDE_ART = 'ui-taxi-ride' satisfies Art2dKey;

/** The ride picture as an image for the head of the picker. */
export function taxiRidePicture(url: string): HTMLImageElement {
  const image = document.createElement('img');
  image.className = 'taxi-ride';
  image.src = url;
  image.alt = '';
  // Half the master: the picture is shown at 320x180 at most (taxi.css), never stretched.
  image.width = ART2D[TAXI_RIDE_ART].width / 2;
  image.height = ART2D[TAXI_RIDE_ART].height / 2;
  image.draggable = false;
  return image;
}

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
export function createTaxiView(container: HTMLElement, dayCut = false): TaxiView {
  const black = element('div', 'taxi-black', container);
  const picker = element('div', 'hud-panel taxi-picker', container);
  picker.hidden = true;
  const caption = element('div', 'hud-panel taxi-caption', container);
  caption.hidden = true;
  if (dayCut) {
    black.classList.add('day-cut-black');
    caption.classList.add('day-cut');
  }
  let shownTitle: string | null = null;
  let shownSub: string | undefined;
  // The picker keeps its plain head while the picture loads and for good when it fails.
  let ride: string | null = null;
  void withArt2d(TAXI_RIDE_ART, (url) => {
    ride = url;
    if (!picker.hidden && !picker.querySelector('.taxi-ride')) picker.prepend(taxiRidePicture(url));
  });

  return {
    showPicker(destinations, onPick): void {
      picker.replaceChildren();
      if (ride) picker.append(taxiRidePicture(ride));
      element('h3', 'taxi-title', picker).textContent = TAXI_UI.title;
      const list = element('ul', 'taxi-list', picker);
      destinations.forEach((destination, i) => {
        const item = element('li', 'taxi-item', list);
        if (destination.tag === 'goal') item.classList.add('is-goal');
        element('span', 'ui-key', item).textContent = String(i + 1);
        element('span', 'taxi-name', item).textContent = destination.name;
        if (destination.tag) {
          const tag = element('span', 'taxi-tag', item);
          tag.append(
            icon(TAXI_TAG_ICONS[destination.tag], { size: 's', lead: true }),
            destination.tag === 'goal' ? TAXI_UI.goalTag : TAXI_UI.homeTag,
          );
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
      // Day cuts share this view. Keep the nodes alive while the same shot is on screen.
      if (title === shownTitle && sub === shownSub) return;
      shownTitle = title;
      shownSub = sub;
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
