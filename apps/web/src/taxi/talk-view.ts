/**
 * Screen side of CONVINCE!: one HUD panel low in the middle with the TAXI roof sign, the line on
 * screen, the three answers as buttons, the sticker shortcut and the answer timer. HUD styling
 * (subtitle box, key caps), no comic balloons.
 */
import { ART2D, type Art2dKey, cssUrl, withArt2d } from '../art2d';
import { keyCaps } from '../ui/keycaps';
import { TALK, TALK_UI, type TalkObjection } from './talk.data';
import type { TalkState } from './talk';

/** The talk's DOM. */
export interface TalkView {
  show(onAnswer: (index: number) => void, onSticker: () => void): void;
  render(state: Readonly<TalkState>): void;
  hide(): void;
  readonly open: boolean;
  dispose(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

/** The painted roof sign housing, unlit (`b3-taxi-sign`): the code lights T, A, X, I in it. */
export const TAXI_SIGN_ART: Art2dKey = 'minigames-convince-taxi-sign';

/** The nephew's sticker (`b3-talk-sticker`) on the shortcut button, shown at half size. */
export const TALK_STICKER_ART: Art2dKey = 'minigames-convince-sticker';

/** The dark letter window of the painted sign, in its pixels: x, y, width, height. */
export const TAXI_SIGN_WINDOW_PX = [31, 22, 123, 21] as const;

/** The painted sign is shown at half its pixels (192x64 at 96x32). */
export const TAXI_SIGN_SCALE = 0.5;

/**
 * CSS custom properties that size the painted sign and set its letters in the window, in CSS
 * pixels: the whole box at the picture's aspect, then the window's place and size.
 */
export function taxiSignBox(): Record<string, string> {
  const file = ART2D[TAXI_SIGN_ART];
  const k = TAXI_SIGN_SCALE;
  const [x, y, width, height] = TAXI_SIGN_WINDOW_PX;
  const px = (value: number): string => `${Math.round(value * k * 100) / 100}px`;
  return {
    '--sign-w': px(file.width),
    '--sign-h': px(file.height),
    '--sign-win-x': px(x),
    '--sign-win-y': px(y),
    '--sign-win-w': px(width),
    '--sign-win-h': px(height),
  };
}

/** Create the talk panel inside the HUD container; hidden until show(). */
export function createTalkView(container: HTMLElement): TalkView {
  const root = element('div', 'hud-panel taxi-talk', container);
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', TALK_UI.title);
  root.addEventListener('pointerdown', (event) => event.stopPropagation());
  const head = element('div', 'taxi-talk-head', root);
  element('b', 'taxi-talk-title', head, TALK_UI.title);
  const sign = element('div', 'taxi-talk-sign', head);
  const letters = [...TALK.sign].map((letter) => element('span', 'taxi-talk-letter', sign, letter));
  // The painted housing once it loads; the letters stay code, lit one by one in its window.
  void withArt2d(TAXI_SIGN_ART, (url) => {
    sign.style.setProperty('--sign-art', cssUrl(url));
    for (const [name, value] of Object.entries(taxiSignBox())) sign.style.setProperty(name, value);
    sign.classList.add('has-art');
  });
  const timer = element('span', 'taxi-talk-timer', head);
  const speaker = element('div', 'taxi-talk-speaker', root);
  const text = element('div', 'taxi-talk-text', root);
  const answers = element('ol', 'taxi-talk-answers', root);
  const sticker = element('button', 'ui-button taxi-talk-sticker', root);
  sticker.type = 'button';
  sticker.append(...keyCaps([TALK_UI.stickerKey]), ` ${TALK.sticker.button}`);
  // The sticker itself between the key and the words once it loads; the words stay alone if not.
  void withArt2d(TALK_STICKER_ART, (url) => {
    const image = element('img', 'taxi-talk-sticker-art');
    image.src = url;
    image.alt = '';
    image.width = ART2D[TALK_STICKER_ART].width / 2;
    image.height = ART2D[TALK_STICKER_ART].height / 2;
    image.draggable = false;
    sticker.querySelector('.ui-key')?.after(image);
  });
  element('div', 'taxi-talk-keys', root, TALK_UI.keys);
  let asked = -1;
  let answer: (index: number) => void = () => undefined;
  sticker.addEventListener('click', () => onSticker());
  let onSticker: () => void = () => undefined;

  function fillAnswers(objection: TalkObjection | undefined): void {
    answers.replaceChildren();
    objection?.answers.forEach((item, i) => {
      const row = element('li', 'taxi-talk-answer', answers);
      const button = element('button', 'ui-button', row);
      button.type = 'button';
      button.append(...keyCaps([String(i + 1)]), ` ${item.text}`);
      button.addEventListener('click', () => answer(i));
    });
  }

  return {
    show(onAnswer, onStickerPick): void {
      answer = onAnswer;
      onSticker = onStickerPick;
      asked = -1;
      fillAnswers(undefined);
      root.hidden = false;
    },
    render(state): void {
      letters.forEach((node, i) => node.classList.toggle('is-lit', i < state.lit));
      const asking = state.phase === 'ask';
      const objection = TALK.objections[state.objection];
      if (asking && asked !== state.objection) {
        asked = state.objection;
        fillAnswers(objection);
      } else if (!asking && asked !== -1) {
        asked = -1;
        fillAnswers(undefined);
      }
      answers.hidden = !asking;
      const line = asking ? { speaker: TALK.driver, text: objection?.ask ?? '' } : state.line;
      speaker.textContent = line?.speaker ?? '';
      text.textContent = line?.text ?? '';
      timer.textContent = asking
        ? TALK_UI.timer.replace('{s}', String(Math.max(0, Math.ceil(state.leftS))))
        : '';
      sticker.hidden = state.way !== null || state.phase === 'done';
    },
    hide(): void {
      root.hidden = true;
    },
    get open(): boolean {
      return !root.hidden;
    },
    dispose(): void {
      root.remove();
    },
  };
}
