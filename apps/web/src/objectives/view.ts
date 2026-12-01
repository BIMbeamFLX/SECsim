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
  update(dt: number): void;
  /** Seconds the current subtitle still shows; 0 when the box is empty. */
  speakingS(): number;
  dispose(): void;
}

/** Create the subtitle and toast panels in the HUD's bottom and top slots. */
export function createStoryView(container: HTMLElement, hud: CompactHud): StoryView {
  const subtitle = document.createElement('div');
  subtitle.className = 'hud-panel hud-say';
  subtitle.hidden = true;
  const speaker = document.createElement('b');
  speaker.className = 'hud-say-name';
  const line = document.createElement('span');
  subtitle.append(speaker, line);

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
    say(name: string, text: string, seconds: number): void {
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
    update(dt: number): void {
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
