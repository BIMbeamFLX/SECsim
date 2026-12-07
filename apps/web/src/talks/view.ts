/**
 * Talk overlay DOM: a 16:9 slide card, the game's subtitle box for the current line, choice
 * buttons, the Builder fold (closed by default) and the key hints. Pattern of lockin/view.ts,
 * without the comic look.
 */
import './talks.css';
import { ART2D, withArt2d } from '../art2d';
import { artSvg, SLIDE_ART } from './art';
import pitchUrl from './wepeace-pitch.ogg?url';
import { type ArtId, type LineBeat, UI } from './mapsky.data';

export interface TalkViewModel {
  pitchAvailable: boolean;
  card: string;
  /** "Slide 3 / 8". */
  count: string;
  screen: { title: string; sub?: string; art: ArtId };
  /** Skip card lines instead of the slide; null in the talk. */
  best: LineBeat[] | null;
  line: LineBeat | null;
  choice: { prompt: string; options: string[] } | null;
  builder: { open: boolean; text: string; confidence: string } | null;
}

export interface TalkViewHandlers {
  onNext(): void;
  onPrev(): void;
  onNextSlide(): void;
  onChoose(index: number): void;
  onBuilder(): void;
  onSkip(): void;
  onLeave(): void;
}

export interface TalkView {
  readonly root: HTMLElement;
  togglePitch(): void;
  render(model: TalkViewModel): void;
  dispose(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function keyCap(label: string): HTMLElement {
  return el('span', 'ui-key', label);
}

/**
 * The painted picture of a slide with its words set over it in HTML, or null for art without a
 * picture. The picture keeps its 4:3 shape at the width of the art column.
 */
export function slidePicture(id: ArtId, url: string): HTMLElement | null {
  const picture = SLIDE_ART[id];
  if (!picture) return null;
  const frame = el('div', 'tk-pic');
  frame.dataset.art = id;
  const image = el('img', '');
  image.src = url;
  image.alt = '';
  image.width = ART2D[picture.key].width;
  image.height = ART2D[picture.key].height;
  image.draggable = false;
  frame.append(image);
  for (const label of picture.labels) {
    const word = el('span', `tk-pic-label is-${label.tone}`, label.text);
    if (label.align === 'start') word.classList.add('is-start');
    if (label.size) word.classList.add(`is-${label.size}`);
    word.style.left = `${label.x}%`;
    word.style.top = `${label.y}%`;
    frame.append(word);
  }
  return frame;
}

/** Build the overlay in container; container gets tk-open while it lives. */
export function createTalkView(container: HTMLElement, on: TalkViewHandlers): TalkView {
  const root = el('div', 'tk-root');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const stage = el('div', 'tk-stage');
  const strip = el('div', 'tk-strip');
  const card = el('span', '');
  const count = el('span', '');
  strip.append(card, count);

  const slide = el('div', 'tk-slide');
  slide.addEventListener('click', () => on.onNext());
  const text = el('div', 'tk-text');
  const title = el('h2', 'tk-title');
  const sub = el('p', 'tk-sub');
  text.append(title, sub);
  const art = el('div', 'tk-art');
  const best = el('ol', 'tk-best');
  const foot = el('div', 'tk-foot');
  const brand = el('b', '', 'MAPSKY');
  foot.append(brand, el('span', '', 'CONFIDENTIAL · DO NOT FORK'));

  const builder = el('div', 'tk-builder');
  const builderButton = el('button', '', UI.builderLabel);
  builderButton.type = 'button';
  builderButton.addEventListener('click', () => on.onBuilder());
  const builderText = el('p', '');
  builder.append(builderButton, builderText);

  const say = el('div', 'hud-panel hud-say tk-say');
  const name = el('span', 'hud-say-name');
  const line = el('span', 'tk-line');
  say.append(name, line);
  say.addEventListener('click', () => on.onNext());

  const choices = el('div', 'tk-choices');

  const nav = el('div', 'tk-nav');
  const navButton = (label: string, action: () => void): HTMLButtonElement => {
    const button = el('button', '', label);
    button.type = 'button';
    button.addEventListener('click', action);
    return button;
  };
  const prev = navButton('‹ Slide', () => on.onPrev());
  const next = navButton('Slide ›', () => on.onNextSlide());
  const skip = navButton('Skip', () => on.onSkip());
  const leave = navButton('Leave', () => on.onLeave());
  let recording: HTMLAudioElement | null = null;
  const listenLabel = 'Play the 30s pitch (R)';
  function stopPitch(): void {
    if (recording) {
      recording.pause();
      recording = null;
    }
    root.classList.remove('tk-playing');
    listen.textContent = listenLabel;
  }
  function togglePitch(): void {
    if (listen.hidden) return;
    if (recording) { stopPitch(); return; }
    const take = new Audio(pitchUrl);
    recording = take;
    // The recording has its own words: the slide's written beats wait until it stops.
    root.classList.add('tk-playing');
    listen.textContent = 'Stop pitch (R)';
    take.onended = () => { if (recording === take) stopPitch(); };
    void take.play().catch(() => {
      if (recording !== take) return;
      stopPitch();
      listen.textContent = 'Retry pitch (R)';
    });
  }
  const listen = navButton(listenLabel, togglePitch);
  nav.append(listen, prev, next, skip, leave);

  const keys = el('div', 'tk-keys');
  for (const [cap, label] of UI.keys) {
    const item = el('span', '');
    item.append(keyCap(cap), document.createTextNode(` ${label}`));
    keys.append(item);
  }

  stage.append(strip, slide, builder, say, choices, nav, keys);
  root.append(stage);
  container.append(root);
  container.classList.add('tk-open');

  let shownArt: ArtId | null = null;
  let shownChoices = '';

  return {
    root,
    togglePitch,
    render(model: TalkViewModel): void {
      listen.hidden = !model.pitchAvailable;
      if (!model.pitchAvailable && recording) stopPitch();
      card.textContent = model.card;
      count.textContent = model.count;
      root.setAttribute('aria-label', model.screen.title);
      if (model.best) {
        slide.replaceChildren(best, foot);
        best.replaceChildren(
          ...[UI.skipTitle, ...model.best].map((item, i) => {
            const li = el('li', '');
            if (typeof item === 'string') li.append(el('b', '', item));
            else li.textContent = item.speaker ? `${item.speaker}: “${item.text}”` : item.text;
            if (i === 0) li.style.fontWeight = '800';
            return li;
          }),
        );
        shownArt = null;
      } else {
        if (slide.firstChild !== text) slide.replaceChildren(text, art, foot);
        title.textContent = model.screen.title;
        sub.textContent = model.screen.sub ?? '';
        sub.hidden = !model.screen.sub;
        if (shownArt !== model.screen.art) {
          const id = model.screen.art;
          // Static markup from art.ts, no user text. It stays when the picture fails.
          art.innerHTML = artSvg(id);
          shownArt = id;
          const picture = SLIDE_ART[id];
          if (picture) {
            void withArt2d(picture.key, (url) => {
              const frame = shownArt === id && art.isConnected ? slidePicture(id, url) : null;
              if (frame) art.replaceChildren(frame);
            });
          }
        }
      }

      builder.hidden = !model.builder;
      if (model.builder) {
        builderButton.setAttribute('aria-expanded', String(model.builder.open));
        builderText.hidden = !model.builder.open;
        builderText.replaceChildren(
          document.createTextNode(model.builder.text),
          el('small', '', model.builder.confidence),
        );
      }

      const speech = model.best ? { speaker: null, text: UI.skipClose } : model.line;
      say.hidden = speech === null;
      say.classList.toggle('tk-stage-dir', speech?.speaker === null);
      name.textContent = speech?.speaker ?? '';
      line.textContent = speech?.text ?? '';

      const choiceKey = model.choice ? `${model.choice.prompt}|${model.choice.options.join('|')}` : '';
      if (choiceKey !== shownChoices) {
        shownChoices = choiceKey;
        choices.replaceChildren();
        if (model.choice) {
          choices.append(el('div', 'tk-prompt', model.choice.prompt));
          model.choice.options.forEach((label, i) => {
            const button = el('button', '');
            button.type = 'button';
            button.append(keyCap(String(i + 1)), document.createTextNode(label));
            button.addEventListener('click', () => on.onChoose(i));
            choices.append(button);
          });
          choices.append(el('div', 'tk-prompt tk-auto', UI.autoPick));
        }
      }
      choices.hidden = !model.choice;
      nav.hidden = model.best !== null;
      keys.hidden = model.best !== null;
      prev.disabled = model.best !== null;
    },
    dispose(): void {
      stopPitch();
      container.classList.remove('tk-open');
      root.remove();
    },
  };
}
