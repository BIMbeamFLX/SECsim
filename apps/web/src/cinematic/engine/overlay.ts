/** DOM layer of the intro: canvas, fades, cinema bars, subtitles, story button, skip, gate. */
import './overlay.css';
import type { FadeColor, PromptSpec } from './types';

/** Callbacks of the overlay controls. */
export interface OverlayHandlers {
  onSkip(): void;
  onPress(): void;
  onMute(): void;
  onGate(): void;
}

/** Everything the director draws in HTML. */
export interface Overlay {
  readonly root: HTMLDivElement;
  readonly canvas: HTMLCanvasElement;
  setGate(visible: boolean): void;
  setStudioVisible(visible: boolean): void;
  setFade(color: FadeColor, alpha: number): void;
  setLetterbox(amount: number): void;
  setSubtitle(subtitle: { speaker: string | null; text: string } | null): void;
  setHint(text: string | null): void;
  setSlate(text: string | null): void;
  setHold(text: string | null): void;
  setProgress(fraction: number): void;
  setPrompt(prompt: PromptSpec | null, pressed: boolean): void;
  setSkipHold(fraction: number): void;
  /** Hide the skip and sound buttons and the progress line (after the handover). */
  setControlsVisible(visible: boolean): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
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

/** Build the overlay inside a container (usually document.body). */
export function createOverlay(container: HTMLElement, handlers: OverlayHandlers): Overlay {
  const root = document.createElement('div');
  root.className = 'cin';
  root.dataset.cinematic = 'intro';
  const canvas = element('canvas', 'cin-canvas', root);
  const fade = element('div', 'cin-fade', root);
  element('div', 'cin-bar cin-bar-top', root);
  element('div', 'cin-bar cin-bar-bottom', root);
  const slate = element('div', 'cin-slate', root);
  const subtitle = element('div', 'cin-subtitle', root);
  subtitle.setAttribute('role', 'status');
  subtitle.setAttribute('aria-live', 'polite');
  const speaker = element('span', 'cin-speaker', subtitle);
  const line = element('span', 'cin-line', subtitle);
  const hint = element('div', 'cin-hint', root);
  const hold = element('div', 'cin-hold', root);
  const holdText = element('div', 'cin-hold-text', hold);
  element('div', 'cin-hold-line', hold);

  const phone = element('div', 'cin-phone', root);
  phone.setAttribute('role', 'dialog');
  const phoneFrom = element('div', 'cin-phone-from', phone);
  const phoneText = element('p', 'cin-phone-text', phone);
  const phoneButton = element('button', 'cin-phone-button', phone);
  phoneButton.type = 'button';
  phoneButton.addEventListener('click', () => handlers.onPress());

  const progress = element('div', 'cin-progress', root);
  const controls = element('div', 'cin-controls', root);
  element('span', 'cin-keys', controls, 'Esc or hold Space');
  const mute = element('button', 'cin-button', controls, 'Sound: on');
  mute.type = 'button';
  mute.addEventListener('click', () => handlers.onMute());
  const skip = element('button', 'cin-button', controls);
  skip.type = 'button';
  const skipFill = element('span', 'cin-skip-fill', skip);
  element('span', 'cin-skip-label', skip, 'Skip intro');
  skip.addEventListener('click', () => handlers.onSkip());

  const gate = element('div', 'cin-gate', root);
  element('div', 'cin-gate-title', gate, 'SEC SIMULATOR');
  element('div', 'cin-gate-press', gate, 'Press any key to start');
  gate.addEventListener('pointerdown', () => handlers.onGate());

  for (const node of [slate, subtitle, hint, hold, phone, gate]) node.hidden = true;
  container.append(root);

  let lastSubtitle = '';
  let lastPrompt: PromptSpec | null = null;

  return {
    root,
    canvas,
    setGate(visible: boolean): void {
      gate.hidden = !visible;
    },
    setStudioVisible(visible: boolean): void {
      canvas.hidden = !visible;
    },
    setFade(color: FadeColor, alpha: number): void {
      fade.style.background = color === 'white' ? '#fff' : '#000';
      fade.style.opacity = String(Math.min(Math.max(alpha, 0), 1));
    },
    setLetterbox(amount: number): void {
      root.style.setProperty('--cin-lb', amount.toFixed(3));
    },
    setSubtitle(value): void {
      const key = value ? `${value.speaker ?? ''}|${value.text}` : '';
      if (key === lastSubtitle) return;
      lastSubtitle = key;
      subtitle.hidden = value === null;
      speaker.hidden = !value?.speaker;
      speaker.textContent = value?.speaker ? `${value.speaker.toUpperCase()}:` : '';
      line.textContent = value?.text ?? '';
    },
    setHint(text: string | null): void {
      hint.hidden = text === null;
      if (text !== null && hint.textContent !== text) hint.textContent = text;
    },
    setSlate(text: string | null): void {
      slate.hidden = text === null;
      if (text !== null && slate.textContent !== text) slate.textContent = text;
    },
    setHold(text: string | null): void {
      hold.hidden = text === null;
      if (text !== null && holdText.textContent !== text) holdText.textContent = text;
    },
    setProgress(fraction: number): void {
      progress.style.transform = `scaleX(${Math.min(Math.max(fraction, 0), 1).toFixed(4)})`;
    },
    setPrompt(prompt: PromptSpec | null, pressed: boolean): void {
      phone.hidden = prompt === null;
      if (prompt && prompt !== lastPrompt) {
        phoneFrom.textContent = prompt.from;
        phoneText.textContent = prompt.text;
        phoneButton.textContent = prompt.button;
      }
      lastPrompt = prompt;
      phoneButton.disabled = pressed;
    },
    setSkipHold(fraction: number): void {
      skipFill.style.transform = `scaleX(${Math.min(Math.max(fraction, 0), 1).toFixed(3)})`;
    },
    setControlsVisible(visible: boolean): void {
      controls.hidden = !visible;
      progress.hidden = !visible;
    },
    setMuted(muted: boolean): void {
      mute.textContent = muted ? 'Sound: off' : 'Sound: on';
    },
    dispose(): void {
      root.remove();
    },
  };
}
