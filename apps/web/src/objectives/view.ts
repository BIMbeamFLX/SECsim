/** Screen side of the story: subtitles with the speaker's name and short item toasts. */
import { icon } from '../ui/icons';
import { TOAST_ICONS } from '../ui/iconSlots';
import { hudSlot } from '../ui/slots';
import type { StoryUi, ToastKind } from './director';

/** The compact switch of the HUD the story drives. */
export interface CompactHud {
  setCompact(compact: boolean, quietS?: number): void;
}

/** DOM output of the story; update() runs the timers. */
export interface StoryView extends StoryUi {
  update(dt: number, canAdvance: boolean): void;
  /** Seconds the current subtitle still shows; 0 when the box is empty. */
  speakingS(): number;
  dispose(): void;
}

/** Create the subtitle and toast panels in the HUD's bottom and top slots. */
export function createStoryView(
  container: HTMLElement,
  hud: CompactHud,
  onReply: (index: 0 | 1) => void,
): StoryView {
  const subtitle = document.createElement('div');
  subtitle.className = 'hud-panel hud-say';
  subtitle.hidden = true;
  const speaker = document.createElement('b');
  speaker.className = 'hud-say-name';
  const line = document.createElement('span');
  const slip = document.createElement('div');
  slip.className = 'story-evidence';
  slip.hidden = true;
  const choices = document.createElement('div');
  choices.className = 'story-choices';
  choices.hidden = true;
  const buttons = ([0, 1] as const).map((index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => onReply(index));
    choices.append(button);
    return button;
  });
  const keys = document.createElement('small');
  keys.className = 'story-keys';
  keys.hidden = true;
  subtitle.append(speaker, slip, line, choices, keys);

  const toast = document.createElement('div');
  toast.className = 'hud-panel hud-toast';
  toast.hidden = true;
  const title = document.createElement('div');
  title.className = 'hud-toast-title';
  const note = document.createElement('div');
  note.className = 'hud-toast-note';
  toast.append(title, note);
  // The line sits above the prompt of the bottom stack, the toast in the top one.
  hudSlot(container, 'bottom').prepend(subtitle);
  hudSlot(container, 'top').append(toast);

  let subtitleS = 0;
  let toastS = 0;

  return {
    ask(name, text, replies, evidence): void {
      slip.hidden = !evidence;
      slip.replaceChildren();
      if (evidence) {
        slip.dataset.proof = evidence;
        const rows = evidence === 'bakery' ? [
          ['VOUCHER 01', 'TILL', 'PHONE'],
          ['Mon · Order', '08:59:39', '09:00:00'],
          ['Expires', '09:00:00', 'EXPIRED'],
        ] : [
          ['SAME EVENT', 'WITNESS', 'PHONE'],
          ['Mon · Till', '08:59:39', '09:00:00'],
          ['Tue · Tin', '08:32:00', '08:32:21'],
          ['Fri · Mug tap', '18:30:00', '18:30:21'],
        ];
        for (const value of rows.flat()) {
          const cell = document.createElement('span');
          cell.textContent = value;
          slip.append(cell);
        }
      }
      speaker.textContent = name;
      line.textContent = text;
      for (const [i, button] of buttons.entries()) {
        const key = document.createElement('kbd');
        key.textContent = String(i + 1);
        button.replaceChildren(key, replies[i].label);
      }
      subtitleS = Infinity;
      choices.hidden = false;
      subtitle.hidden = false;
      keys.textContent = 'Space · Skip scene';
      keys.hidden = false;
    },
    dismiss(): void {
      subtitleS = 0;
      subtitle.hidden = choices.hidden = keys.hidden = slip.hidden = true;
    },
    say(name: string, text: string, seconds: number): void {
      if (!choices.hidden) return;
      speaker.textContent = name;
      line.textContent = text;
      subtitle.hidden = false;
      subtitleS = seconds;
    },
    toast(heading: string, detail: string, seconds: number, kind?: ToastKind): void {
      title.replaceChildren(icon(kind ? TOAST_ICONS[kind] : 'spark', { lead: true }), heading);
      note.textContent = detail;
      toast.hidden = false;
      toastS = seconds;
    },
    speakingS: () => Math.max(subtitleS, 0),
    setCompact(compact: boolean, quietS: number): void {
      hud.setCompact(compact, quietS);
    },
    update(dt: number, canAdvance: boolean): void {
      if (!subtitle.hidden && choices.hidden && keys.hidden === canAdvance) {
        keys.hidden = !canAdvance;
        if (canAdvance) keys.textContent = 'E · Next     Space · Skip scene';
      }
      if (subtitleS > 0) {
        subtitleS -= dt;
        if (subtitleS <= 0) subtitle.hidden = true;
      }
      if (toastS > 0) {
        toastS -= dt;
        if (toastS <= 0) toast.hidden = true;
      }
    },
    dispose(): void {
      subtitle.remove();
      toast.remove();
    },
  };
}
