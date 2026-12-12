/**
 * DOM layer of the intro: canvas, comic stage (pages and lettering), fades, cinema bars,
 * subtitles, phone screens, skip and next-chapter controls, the hold line and the start
 * screen. Every word comes from script/lines.ts.
 */
import './overlay.css';
import { drawSovengLogo } from '../../world/soveng-logo';
import { useStartGateArt } from './gate-art';
import { lineText } from '../script/text';
import type { Subtitle } from './timeline';
import type { FadeColor } from './types';

/** Callbacks of the overlay controls. */
export interface OverlayHandlers {
  onSkip(): void;
  onPress(): void;
  onMute(): void;
  onGate(): void;
  onNext(): void;
  /** The small "skip ▸" tab of a playable panel: ends the minigame with its default. */
  onSkipGame(): void;
}

/** A phone screen as the overlay shows it, texts resolved. */
export interface PhoneScreen {
  from: string;
  text: string;
  /** Button text, or null for a screen without one. */
  button: string | null;
  /** Seal glyph (SVG markup) and its tag, or null. */
  seal: { svg: string; tag: string; checked: boolean } | null;
  chips: readonly string[];
}

/** Everything the director draws in HTML. */
export interface Overlay {
  readonly root: HTMLDivElement;
  readonly canvas: HTMLCanvasElement;
  /** Container of the comic page and lettering, above the canvas, below the controls. */
  readonly stage: HTMLDivElement;
  setGate(visible: boolean): void;
  setStudioVisible(visible: boolean): void;
  setFade(color: FadeColor, alpha: number): void;
  setLetterbox(amount: number): void;
  setSubtitle(subtitle: Subtitle | null): void;
  /** Keep the subtitle box this many CSS pixels above the bottom edge (over a row of tiles). */
  setSubtitleLift(px: number): void;
  setHint(text: string | null): void;
  setSlate(text: string | null): void;
  /** A frozen hold leaves the last studio page under the message. */
  setHold(text: string | null, sub?: string | null, frozen?: boolean): void;
  /** A moving picture over the black of a hold, run by CSS on the compositor (null: none). */
  setHoldArt(name: 'tunnel' | null): void;
  setProgress(fraction: number): void;
  setPrompt(screen: PhoneScreen | null, pressed: boolean): void;
  setSkipHold(fraction: number): void;
  /** Show the small "next ▸" tab (chapter jump) or hide it. */
  setNextVisible(visible: boolean): void;
  /** Show the small "skip ▸" tab of a playable panel or hide it. */
  setSkipGameVisible(visible: boolean): void;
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

/** Lamps per row of the tunnel hold picture, and seconds one lamp takes from far to near. */
const TUNNEL_LAMPS = 5;
const TUNNEL_LAMP_S = 1.1;

/** Build the overlay inside a container (usually document.body). */
export function createOverlay(container: HTMLElement, handlers: OverlayHandlers): Overlay {
  const root = document.createElement('div');
  root.className = 'cin';
  root.dataset.cinematic = 'intro';
  const canvas = element('canvas', 'cin-canvas', root);
  const stage = element('div', 'cin-stage', root);
  const fade = element('div', 'cin-fade', root);
  const holdArt = element('div', 'cin-hold-art', root);
  holdArt.setAttribute('aria-hidden', 'true');
  let holdArtName: string | null = null;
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
  const holdSub = element('div', 'cin-hold-sub', hold);
  element('div', 'cin-hold-line', hold);

  const phone = element('div', 'cin-phone', root);
  phone.setAttribute('role', 'dialog');
  const phoneFrom = element('div', 'cin-phone-from', phone);
  const phoneSeal = element('div', 'cin-phone-seal', phone);
  const phoneText = element('p', 'cin-phone-text', phone);
  const phoneChips = element('div', 'cin-phone-chips', phone);
  const phoneButton = element('button', 'cin-phone-button', phone);
  phoneButton.type = 'button';
  phoneButton.addEventListener('click', () => handlers.onPress());

  const progress = element('div', 'cin-progress', root);
  // One row in the bottom page margin, so no control lies on a panel or its words.
  const controls = element('div', 'cin-controls', root);
  element('span', 'cin-keys', controls, lineText('ui.keys'));
  const skipGame = element('button', 'cin-next cin-skipgame', controls, lineText('ui.skipgame'));
  skipGame.type = 'button';
  skipGame.addEventListener('click', () => handlers.onSkipGame());
  const next = element('button', 'cin-next', controls, lineText('ui.next'));
  next.type = 'button';
  next.setAttribute('aria-label', lineText('ui.next.label'));
  next.addEventListener('click', () => handlers.onNext());
  const mute = element('button', 'cin-button', controls, lineText('ui.sound.on'));
  mute.type = 'button';
  mute.addEventListener('click', () => handlers.onMute());
  const skip = element('button', 'cin-button', controls);
  skip.type = 'button';
  const skipFill = element('span', 'cin-skip-fill', skip);
  element('span', 'cin-skip-label', skip, lineText('ui.skip'));
  skip.addEventListener('click', () => handlers.onSkip());

  const gate = element('div', 'cin-gate', root);
  const mark = element('canvas', 'cin-gate-logo', gate);
  mark.width = mark.height = 384;
  const ink = mark.getContext('2d');
  if (ink) drawSovengLogo(ink, 192, 192, 376, '#f6f5ed');
  const title = element('div', 'cin-gate-title', gate);
  title.setAttribute('aria-label', 'SECsim Alumni Beta');
  title.append(lineText('ui.gate.title') + ' ');
  element('span', 'cin-gate-edition', title, 'Alumni Beta');
  element('div', 'cin-gate-press', gate, lineText('ui.gate.press'));
  gate.addEventListener('pointerdown', () => handlers.onGate());
  void useStartGateArt(gate);

  for (const node of [slate, subtitle, hint, hold, phone, gate, next, skipGame]) node.hidden = true;
  // A mouse press never leaves the focus on a button: a later Enter belongs to the intro
  // (a minigame, the phone, a zine page), not to the button clicked a chapter ago.
  root.addEventListener('mousedown', (event) => {
    if (event.target instanceof Element && event.target.closest('button')) event.preventDefault();
  });
  container.append(root);

  let lastSubtitle = '';
  let lastLift = '';
  let lastScreen = '';

  return {
    root,
    canvas,
    stage,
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
      const key = value ? `${value.speaker ?? ''}|${value.text}|${value.parts?.length ?? 0}` : '';
      if (key === lastSubtitle) return;
      lastSubtitle = key;
      subtitle.hidden = value === null;
      speaker.hidden = !value?.speaker;
      speaker.textContent = value?.speaker ?? '';
      const parts = value?.parts;
      if (!parts) {
        line.textContent = value?.text ?? '';
        return;
      }
      // Several speakers at once: one row each, the name as a small tag before the words.
      line.replaceChildren(
        ...parts.map((part) => {
          const row = document.createElement('span');
          row.className = 'cin-sub-row';
          if (part.speaker) {
            const who = document.createElement('span');
            who.className = 'cin-sub-who';
            who.textContent = part.speaker;
            row.append(who);
          }
          row.append(part.text);
          return row;
        }),
      );
    },
    setSubtitleLift(px): void {
      const text = px > 0 ? `${Math.round(px)}px` : '';
      if (text === lastLift) return;
      lastLift = text;
      if (text) root.style.setProperty('--cin-sub-lift', text);
      else root.style.removeProperty('--cin-sub-lift');
    },
    setHint(text: string | null): void {
      hint.hidden = text === null;
      if (text !== null && hint.textContent !== text) hint.textContent = text;
    },
    setSlate(text: string | null): void {
      slate.hidden = text === null;
      if (text !== null && slate.textContent !== text) slate.textContent = text;
    },
    setHold(text: string | null, sub: string | null = null, frozen = false): void {
      hold.hidden = text === null;
      hold.classList.toggle('cin-hold-frozen', frozen);
      if (text !== null && holdText.textContent !== text) holdText.textContent = text;
      holdSub.hidden = !sub;
      if (sub && holdSub.textContent !== sub) holdSub.textContent = sub;
    },
    setHoldArt(name: 'tunnel' | null): void {
      if (name === holdArtName) return;
      holdArtName = name;
      holdArt.classList.toggle('cin-hold-art-on', name !== null);
      if (name === null) return;
      holdArt.replaceChildren();
      holdArt.dataset.art = name;
      // Lamps rush out of the vanishing point on both walls and the ceiling; the road's dashes
      // come up from below. Every motion is a transform or opacity animation (compositor).
      for (const side of ['l', 'r', 'c']) {
        for (let i = 0; i < TUNNEL_LAMPS; i += 1) {
          const lamp = element('div', `cin-tunnel-lamp cin-tunnel-${side}`, holdArt);
          lamp.style.animationDelay = `${(-i * TUNNEL_LAMP_S) / TUNNEL_LAMPS}s`;
        }
      }
      for (let i = 0; i < TUNNEL_LAMPS; i += 1) {
        const dash = element('div', 'cin-tunnel-dash', holdArt);
        dash.style.animationDelay = `${(-i * TUNNEL_LAMP_S) / TUNNEL_LAMPS}s`;
      }
    },
    setProgress(fraction: number): void {
      progress.style.transform = `scaleX(${Math.min(Math.max(fraction, 0), 1).toFixed(4)})`;
    },
    setPrompt(screen: PhoneScreen | null, pressed: boolean): void {
      phone.hidden = screen === null;
      if (!screen) {
        lastScreen = '';
        return;
      }
      const key =
        `${screen.from}|${screen.text}|${screen.button ?? ''}|${screen.seal?.checked}|` +
        screen.chips.join('|');
      if (key !== lastScreen) {
        lastScreen = key;
        phoneFrom.textContent = screen.from;
        phoneText.textContent = screen.text;
        phoneSeal.hidden = screen.seal === null;
        phoneSeal.classList.toggle('cin-phone-seal-checked', screen.seal?.checked === true);
        phoneSeal.innerHTML = screen.seal
          ? `${screen.seal.svg}<span class="cin-phone-tag"></span>`
          : '';
        const tag = phoneSeal.querySelector('.cin-phone-tag');
        if (tag && screen.seal) tag.textContent = screen.seal.tag;
        phoneChips.replaceChildren(
          ...screen.chips.map((chip) => {
            const node = document.createElement('span');
            node.className = 'cin-phone-chip';
            node.textContent = chip;
            return node;
          }),
        );
        phoneChips.hidden = screen.chips.length === 0;
        phoneButton.hidden = screen.button === null;
        phone.classList.toggle('cin-phone-side', screen.button === null);
        phoneButton.textContent = screen.button ?? '';
      }
      phoneButton.disabled = pressed;
    },
    setSkipHold(fraction: number): void {
      skipFill.style.transform = `scaleX(${Math.min(Math.max(fraction, 0), 1).toFixed(3)})`;
    },
    setNextVisible(visible: boolean): void {
      next.hidden = !visible;
    },
    setSkipGameVisible(visible: boolean): void {
      skipGame.hidden = !visible;
    },
    setControlsVisible(visible: boolean): void {
      controls.hidden = !visible;
      progress.hidden = !visible;
      if (!visible) {
        next.hidden = true;
        skipGame.hidden = true;
      }
    },
    setMuted(muted: boolean): void {
      mute.textContent = lineText(muted ? 'ui.sound.off' : 'ui.sound.on');
    },
    dispose(): void {
      root.remove();
    },
  };
}
