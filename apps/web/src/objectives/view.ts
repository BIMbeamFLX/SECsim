/** Screen side of the story: subtitles with the speaker's name and short item toasts. */
import type { StoryUi } from './director';

/** The compact switch of the HUD the story drives. */
export interface CompactHud {
  setCompact(compact: boolean, quietS?: number): void;
}

/** DOM output of the story; update() runs the timers. */
export interface StoryView extends StoryUi {
  update(dt: number): void;
  dispose(): void;
}

const ORANGE = '#f7931a';

/** Create the subtitle and toast panels inside the HUD container. */
export function createStoryView(container: HTMLElement, hud: CompactHud): StoryView {
  const subtitle = document.createElement('div');
  subtitle.className = 'hud-panel';
  subtitle.style.cssText =
    'left:50%;bottom:120px;transform:translateX(-50%);display:none;white-space:normal;' +
    'max-width:min(680px,86vw);text-align:center;font-size:16px;line-height:1.35';
  const speaker = document.createElement('b');
  speaker.style.color = ORANGE;
  const line = document.createElement('span');
  subtitle.append(speaker, line);

  const toast = document.createElement('div');
  toast.className = 'hud-panel';
  toast.style.cssText =
    'left:50%;top:16%;transform:translateX(-50%);display:none;white-space:normal;' +
    `text-align:center;border-bottom:3px solid ${ORANGE};padding:8px 16px`;
  const title = document.createElement('div');
  title.style.cssText = 'font-weight:700;font-size:17px';
  const note = document.createElement('div');
  note.style.cssText = 'opacity:0.85;font-size:13px';
  toast.append(title, note);
  container.append(subtitle, toast);

  let subtitleS = 0;
  let toastS = 0;

  return {
    say(name: string, text: string, seconds: number): void {
      speaker.textContent = name === '' ? '' : `${name}: `;
      line.textContent = text;
      subtitle.style.display = '';
      subtitleS = seconds;
    },
    toast(heading: string, detail: string, seconds: number): void {
      title.textContent = heading;
      note.textContent = detail;
      toast.style.display = '';
      toastS = seconds;
    },
    setCompact(compact: boolean, quietS: number): void {
      hud.setCompact(compact, quietS);
    },
    update(dt: number): void {
      if (subtitleS > 0) {
        subtitleS -= dt;
        if (subtitleS <= 0) subtitle.style.display = 'none';
      }
      if (toastS > 0) {
        toastS -= dt;
        if (toastS <= 0) toast.style.display = 'none';
      }
    },
    dispose(): void {
      subtitle.remove();
      toast.remove();
    },
  };
}
