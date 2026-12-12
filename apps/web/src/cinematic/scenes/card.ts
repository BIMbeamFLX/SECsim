/**
 * The opening ledger. The same dial returns above the lift and in DECLINE!
 * Only transforms move, so the counters still step during a world upload.
 */
import { withArt2d } from '../../art2d';
import type { Rng } from '../../util/random';
import { TICK_PHASE_S } from '../engine/timeline';
import type { CinematicContext, CinematicScene, SceneFactory } from '../engine/types';
import { lineText } from '../script/text';
import { clockHands, clockMinutes, clockSeconds } from './office/layout';
import { clockFace } from './office/screens';

const GRAIN_PX = 160;

function part(parent: HTMLElement, name: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'cin-card-' + name;
  parent.append(el);
  return el;
}

/** One strip per account, each row exactly one tick high. */
function account(parent: HTMLElement, duration: number, bank: boolean): HTMLElement {
  const panel = part(parent, bank ? 'bank' : 'yours');
  const label = part(panel, 'label');
  label.textContent = lineText(bank ? 'card.c00.account' : 'card.c00.yours');
  const reel = part(part(panel, 'balance'), 'reel');
  reel.textContent = Array.from({ length: duration + 1 }, (_, i) =>
    '00:' + String(bank ? i : duration - i).padStart(2, '0')).join('\n');
  return label;
}

function clock(parent: HTMLElement, duration: number): void {
  const dial = part(parent, 'clock');
  const { canvas, g } = clockFace(512);
  dial.append(canvas);
  // Optional: never wait for a texture before the first frame.
  void withArt2d('intro-office-clock', (_, image) => {
    g.drawImage(clockFace(512, image).canvas, 0, 0);
  });
  const hands = clockHands(clockMinutes('s01', 0));
  part(dial, 'hour').style.transform = 'rotate(' + hands.hour + 'rad)';
  part(dial, 'minute').style.transform = 'rotate(' + hands.minute + 'rad)';
  const end = clockSeconds('s01', 0);
  dial.style.setProperty('--from', (end - duration) * 6 + 'deg');
  dial.style.setProperty('--to', end * 6 + 'deg');
  part(dial, 'hand');
  part(dial, 'pin');
}

/** A grain tile as a data URL: static noise, so it never moves (reduced motion included). */
function grainTile(rng: Rng): string {
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_PX;
  canvas.height = GRAIN_PX;
  const g = canvas.getContext('2d');
  if (!g) return '';
  const image = g.createImageData(GRAIN_PX, GRAIN_PX);
  for (let i = 0; i < GRAIN_PX * GRAIN_PX; i += 1) {
    const v = 16 + Math.floor(rng.next() * 26);
    image.data[i * 4] = v;
    image.data[i * 4 + 1] = v;
    image.data[i * 4 + 2] = v;
    image.data[i * 4 + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

export const createScene: SceneFactory = (): CinematicScene => {
  let page: HTMLDivElement | null = null;
  let lastS = -1;
  let sync = true;
  let reveal: ((timeS: number) => void) | null = null;
  return {
    id: 'card',
    camera: null,
    async init(ctx: CinematicContext): Promise<void> {
      page = document.createElement('div');
      page.className = 'cin-card';
      page.style.backgroundImage = 'url(' + grainTile(ctx.rng('grain')) + ')';
      const duration = ctx.shots[0].durationS;
      page.style.setProperty('--ticks', String(duration));
      const ledger = part(page, 'ledger');
      ledger.setAttribute('aria-hidden', 'true');
      ledger.style.setProperty('--phase', (TICK_PHASE_S - 1) + 's');
      // The playable cut ends on the invitation. Keep the ledger in the archival cut.
      if (!ctx.shots[0].sfx?.some(sound => sound.name === 'stamp')) {
        ledger.style.gridTemplateColumns = 'var(--dial)';
        ledger.style.justifyContent = 'center';
        clock(ledger, duration);
        return;
      }
      account(ledger, duration, false);
      clock(ledger, duration);
      const recipient = account(ledger, duration, true);
      const stamp = part(page, 'stamp');
      stamp.hidden = true;
      stamp.textContent = lineText('card.c00.stamp');
      const at = (key: string) => ctx.shots[0].cues.find(cue => cue.key === key)!.atS;
      const bankAt = at('card.c00.bank');
      const stampAt = at('card.c00.stamp');
      reveal = timeS => {
        if ((timeS >= bankAt) !== (lastS >= bankAt)) {
          recipient.textContent = lineText(timeS >= bankAt ? 'card.c00.bank' : 'card.c00.account');
        }
        if ((timeS >= stampAt) !== (lastS >= stampAt)) stamp.hidden = timeS < stampAt;
      };
    },
    update(timeS: number, dt: number): void {
      if (!page) return;
      reveal?.(timeS);
      if (timeS < lastS || dt === 0 || timeS - lastS > 0.25) sync = true;
      // The director mounts the page after its first update. Anchor only the three
      // stepped transforms to film time once they have a document timeline.
      if (sync && page.isConnected) {
        const motions = page.querySelector('.cin-card-ledger')!.getAnimations({ subtree: true });
        for (const motion of motions) motion.currentTime = timeS * 1000;
        sync = motions.length === 0;
      }
      lastS = timeS;
    },
    page: () => page,
    dispose(): void {
      page?.remove();
      page = null;
      reveal = null;
      lastS = -1;
      sync = true;
    },
  };
};
