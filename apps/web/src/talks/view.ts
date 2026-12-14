/**
 * Talk overlay DOM: a 16:9 slide card, the game's subtitle box for the current line (with the
 * speaker's voice tag while their own recorded clip plays; on the skip card every voiced line
 * carries the tag, lit on the line that speaks; while the talk's recording plays, its captions instead), choice buttons, the
 * Builder fold (closed by default) and the key hints. Pattern of lockin/view.ts, without the
 * comic look. One view shows one talk: its card, footer and recording are fixed.
 */
import './talks.css';
import { ART2D, withArt2d } from '../art2d';
import { artSvg, slideArt } from './art';
import { captionAt } from './captions';
import { UI } from './talks.data';
import type { ArtId, AudioCaption, LineBeat, TalkDef, TalkId } from './types';

export interface TalkViewModel {
  autoplay: boolean;
  /** True while the talk's recording may play here (audioPlayable): its button and R. */
  audioAvailable: boolean;
  /** "Slide 3 / 8". */
  count: string;
  screen: { title: string; sub?: string; art: ArtId };
  /** Skip card lines instead of the slide; null in the talk. */
  best: LineBeat[] | null;
  /** On the skip card: the index in best of the line whose clip really plays; null otherwise. */
  bestSpeaking: number | null;
  /**
   * On the skip card: per line, the voice tag its clip shows while it plays, or null when the
   * line has no clip that may play; null in the talk.
   */
  bestTags: (string | null)[] | null;
  line: LineBeat | null;
  /** The voice tag (VOICE_TAG) while the line's clip really plays; null otherwise. */
  voice: string | null;
  choice: { prompt: string; options: string[] } | null;
  /** source: "Source: <url>", or null for a note without one. */
  builder: { open: boolean; text: string; confidence: string; source: string | null } | null;
}

export interface TalkViewHandlers {
  onNext(): void;
  onPrev(): void;
  onNextSlide(): void;
  onChoose(index: number): void;
  onBuilder(): void;
  onAutoplay(): void;
  onHighlights(): void;
  onSkip(): void;
  onLeave(): void;
  /** The talk's recording starts (R or its button): a voice clip must not play under it. */
  onRecording(): void;
}

export interface TalkView {
  readonly root: HTMLElement;
  /** Play or stop the talk's recording (R); nothing while its button is hidden. */
  toggleAudio(): void;
  /** Stop the talk's recording if it plays: a voice clip starts. */
  stopAudio(): void;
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
 * The painted picture of a talk's slide with its words set over it in HTML, or null for art the
 * talk has no picture for. The picture keeps its 4:3 shape at the width of the art column.
 */
export function slidePicture(talk: TalkId, id: ArtId, url: string): HTMLElement | null {
  const picture = slideArt(talk, id);
  if (!picture) return null;
  const frame = el('div', 'tk-pic');
  frame.dataset.art = id;
  const image = el('img', '');
  // Same CORS mode as loadArt2d's preload, so the browser reuses that copy instead of fetching
  // the file again: without it the frame stays blank over a slow line until the second copy.
  image.crossOrigin = 'anonymous';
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

/** Build the overlay of one talk in container; container gets tk-open while it lives. */
export function createTalkView(
  container: HTMLElement,
  on: TalkViewHandlers,
  talk: TalkDef,
): TalkView {
  const root = el('div', 'tk-root');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const stage = el('div', 'tk-stage');
  const strip = el('div', 'tk-strip');
  const card = el('span', '', talk.card);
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
  foot.append(el('b', '', talk.footer.brand), el('span', '', talk.footer.note));

  const builder = el('div', 'tk-builder');
  const builderButton = el('button', '', UI.builderLabel);
  builderButton.type = 'button';
  builderButton.addEventListener('click', () => on.onBuilder());
  const builderText = el('p', '');
  builder.append(builderButton, builderText);

  const say = el('div', 'hud-panel hud-say tk-say');
  const name = el('span', 'hud-say-name');
  const voice = el('span', 'tk-voice');
  const line = el('span', 'tk-line');
  say.append(name, voice, line);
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
  const play = navButton('Play full talk · P', on.onAutoplay);
  const highlights = navButton('Highlights', on.onHighlights);
  const skip = navButton(talk.id === 'kickoff' ? 'Skip talk · S' : 'Skip', on.onSkip);
  const leave = navButton('Leave', () => on.onLeave());
  const audio = talk.audio ?? null;
  let recording: HTMLAudioElement | null = null;
  /** The talk's own line for the subtitle box, kept while a recording's captions cover it. */
  let shown: { speech: { speaker: string | null; text: string } | null; voice: string } = {
    speech: null,
    voice: '',
  };
  /** The caption the recording speaks now; null while none or nothing plays. */
  let heard: AudioCaption | null = null;
  /**
   * The subtitle box. While the recording plays it shows only the recording's words (the slide's
   * beats say other words); between two captions it keeps its place, empty.
   */
  function paintSay(): void {
    const speech = recording ? heard : shown.speech;
    say.hidden = !recording && speech === null;
    say.classList.toggle('tk-silent', recording !== null && heard === null);
    say.classList.toggle('tk-stage-dir', speech?.speaker === null);
    name.textContent = speech?.speaker ?? '';
    voice.textContent = recording ? '' : shown.voice;
    line.textContent = speech?.text ?? '';
  }
  /** Show the caption heard timeS seconds into the recording, if it changed. */
  function hear(timeS: number): void {
    const now = audio ? captionAt(audio.captions, timeS) : null;
    if (now === heard) return;
    heard = now;
    paintSay();
  }
  function stopAudio(): void {
    if (recording) {
      recording.pause();
      recording = null;
    }
    heard = null;
    paintSay();
    listen.textContent = audio?.label.play ?? '';
  }
  function toggleAudio(): void {
    if (!audio || listen.hidden) return;
    if (recording) { stopAudio(); return; }
    // Never two voices at once: the voice under the line stops first.
    on.onRecording();
    const take = new Audio(audio.url);
    recording = take;
    heard = captionAt(audio.captions, 0);
    paintSay();
    listen.textContent = audio.label.stop;
    take.ontimeupdate = () => { if (recording === take) hear(take.currentTime); };
    take.onended = () => { if (recording === take) stopAudio(); };
    void take.play().catch(() => {
      if (recording !== take) return;
      stopAudio();
      listen.textContent = audio.label.retry;
    });
  }
  const listen = navButton(audio?.label.play ?? '', toggleAudio);
  listen.hidden = true;
  nav.append(listen, prev, next);
  if (talk.id === 'kickoff') nav.append(play, highlights);
  nav.append(skip, leave);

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
    toggleAudio,
    stopAudio(): void {
      if (recording) stopAudio();
    },
    render(model: TalkViewModel): void {
      play.textContent = model.autoplay ? 'Manual · P' : 'Play full talk · P';
      play.setAttribute('aria-pressed', String(model.autoplay));
      listen.hidden = !audio || !model.audioAvailable;
      if (listen.hidden && recording) stopAudio();
      // The skip card is no slide: no slide counter over it.
      count.textContent = model.count;
      count.hidden = model.best !== null;
      root.setAttribute('aria-label', model.screen.title);
      if (model.best) {
        slide.replaceChildren(best, foot);
        best.replaceChildren(
          ...[UI.skipTitle, ...model.best].map((item, i) => {
            const li = el('li', '');
            if (typeof item === 'string') li.append(el('b', '', item));
            else li.textContent = item.speaker ? `${item.speaker}: “${item.text}”` : item.text;
            if (i === 0) li.style.fontWeight = '800';
            // Every line whose clip may play carries the voice tag; it lights up on the line whose
            // clip plays, as the subtitle box does, and stays dim while the line is silent.
            const tag = i > 0 ? model.bestTags?.[i - 1] : null;
            if (tag) {
              const chip = el('span', 'tk-voice', tag);
              chip.classList.toggle('tk-quiet', i - 1 !== model.bestSpeaking);
              li.append(chip);
            }
            return li;
          }),
        );
        shownArt = null;
      } else {
        if (slide.firstChild !== text) slide.replaceChildren(text, art, foot);
        title.textContent = model.screen.title;
        sub.textContent = model.screen.sub ?? '';
        sub.hidden = !model.screen.sub;
        // The picture can arrive after the question. Hide both renderers until the
        // recorded answer, even with audio off. Revisiting the choice resets the reveal.
        if (shownArt !== model.screen.art || model.choice) {
          art.classList.toggle('tk-guess', model.screen.art === 'kickoff-rice');
        }
        if (model.line?.voice === 'gigi-quintillion') art.classList.remove('tk-guess');
        if (shownArt !== model.screen.art) {
          const id = model.screen.art;
          // Static markup from art.ts, no user text. It stays when the picture fails.
          art.innerHTML = artSvg(id);
          shownArt = id;
          const picture = slideArt(talk.id, id);
          if (picture) {
            void withArt2d(picture.key, (url) => {
              const frame = shownArt === id && art.isConnected ? slidePicture(talk.id, id, url) : null;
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
          ...(model.builder.source ? [el('small', '', model.builder.source)] : []),
        );
      }

      shown = {
        speech: model.best ? { speaker: null, text: UI.skipClose } : model.line,
        voice: model.best ? '' : (model.voice ?? ''),
      };
      paintSay();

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
      stopAudio();
      container.classList.remove('tk-open');
      root.remove();
    },
  };
}
