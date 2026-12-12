/**
 * CATCH! view, drawn over the world: an orange ring that shrinks around the player's hand (its
 * anchor comes from the arrival set and follows the 3D throw), a round inset with the espresso
 * after a miss, and in the result shot an inset of the key in the hand: the painted open hand
 * with the flat key on its orange fob (a pocket watch without hands in the code drawing). The
 * game's own CATCH! at the flat door (flat/catch.ts) shares the cup.
 */
import './catch.css';
import { type Art2dKey, art2dUrl, loadArt2d } from '../../art2d';
import type { SfxName } from '../engine/types';
import { lineText } from '../script/text';
import {
  CATCH_RULES,
  type CatchResult,
  type CatchState,
  inWindow,
  ringRadius,
} from './catch';
import {
  art,
  el,
  flag,
  INK,
  ORANGE,
  PAPER,
  ramp,
  recent,
  show,
  target,
  targetBoxes,
  type Word,
  wordLayer,
} from './draw';
import type { GameView, MinigameDef, MinigameInput, ViewFrame } from './types';

/** The painted espresso (Franchovy's): coffee still, and splashing as the key drops in. */
export const CUP_ART = {
  calm: 'catch-cup-calm',
  splash: 'catch-cup-splash',
} as const satisfies Record<string, Art2dKey>;

/** Seconds the painted cup splashes after the miss; then the key lies still in the calm cup. */
export const CUP_SETTLE_S = 0.6;

/** The cup's pictures by state, once both have loaded. */
export type CupPictures = Readonly<Record<keyof typeof CUP_ART, string>>;

/** Load both cup pictures; null when either fails, so the cup stays one drawing. */
export async function loadCupArt(): Promise<CupPictures | null> {
  const [calm, splash] = await Promise.all([loadArt2d(CUP_ART.calm), loadArt2d(CUP_ART.splash)]);
  if (!calm || !splash) return null;
  return { calm: art2dUrl(CUP_ART.calm), splash: art2dUrl(CUP_ART.splash) };
}

/**
 * The cup `since` seconds after the miss. The painted cup splashes first, then settles into the
 * calm cup with the key in it, which stays until the inset closes; the code cup grows its splash
 * in quarters over 0.25 s. Reduced motion shows the settled cup at once.
 */
export function cupAt(since: number, pictures: CupPictures | null, reduced: boolean): string {
  if (!pictures) return cupSvg(reduced ? 0 : Math.round(ramp(0, 0.25, since) * 4) / 4);
  const url = !reduced && since < CUP_SETTLE_S ? pictures.splash : pictures.calm;
  return `<img src="${url.replace(/"/g, '&quot;')}" alt="">`;
}

/** The espresso with the key in it, as SVG (the fallback of the painted cup). */
function cupSvg(splash: number): string {
  const drops = splash > 0
    ? `<path d="M40 30q-8-${(14 * splash).toFixed(0)}-2-${(22 * splash).toFixed(0)}M60 28q6-` +
      `${(16 * splash).toFixed(0)} 0-${(24 * splash).toFixed(0)}" fill="none" stroke="#3b2516" ` +
      'stroke-width="5" stroke-linecap="round"/>'
    : '';
  return (
    '<svg viewBox="0 0 100 100" aria-hidden="true">' +
    `<ellipse cx="50" cy="86" rx="40" ry="8" fill="${PAPER}" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M20 40h60l-6 38q-2 8-10 8H36q-8 0-10-8z" fill="${PAPER}" stroke="${INK}" ` +
    'stroke-width="4"/>' +
    `<ellipse cx="50" cy="41" rx="30" ry="7" fill="#3b2516" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M80 50q14 0 12 12t-16 10" fill="none" stroke="${INK}" stroke-width="5"/>` +
    `<path d="M44 34l10-18m-4 6l6 3m-4-9l6 3" stroke="#c9a227" stroke-width="5" ` +
    'stroke-linecap="round"/>' +
    `<circle cx="58" cy="12" r="7" fill="none" stroke="${INK}" stroke-width="4"/>` +
    drops +
    '</svg>'
  );
}

/** The painted key in the open hand (`b3-mc-fob`): dry after a catch, dripping after a miss. */
export const FOB_ART = {
  dry: 'catch-fob-dry',
  wet: 'catch-fob-wet',
} as const satisfies Record<string, Art2dKey>;

/** The fob's pictures by state, once both have loaded. */
export type FobPictures = Readonly<Record<keyof typeof FOB_ART, string>>;

/** Load both fob pictures; null when either fails, so dry and wet stay one kind of drawing. */
export async function loadFobArt(): Promise<FobPictures | null> {
  const [dry, wet] = await Promise.all([loadArt2d(FOB_ART.dry), loadArt2d(FOB_ART.wet)]);
  if (!dry || !wet) return null;
  return { dry: art2dUrl(FOB_ART.dry), wet: art2dUrl(FOB_ART.wet) };
}

/** The key in the hand, dry or wet: the painted hand, or the code's watch fob. */
export function fobArt(wet: boolean, pictures: FobPictures | null): string {
  if (!pictures) return fobSvg(wet);
  const url = wet ? pictures.wet : pictures.dry;
  return `<img src="${url.replace(/"/g, '&quot;')}" alt="">`;
}

/** Espresso on the key after a miss: drips from the fob and a puddle in the palm. */
const WET =
  '<path d="M40 66q-2 8 2 12q4-4 2-12z M70 68q-2 9 2 13q4-4 2-13z M88 54q-2 7 2 10q4-3 2-10z" ' +
  `fill="#3b2516" stroke="${INK}" stroke-width="2"/>` +
  '<ellipse cx="44" cy="84" rx="16" ry="4" fill="#3b2516" opacity=".85"/>' +
  '<path d="M44 30q8-6 18-4M70 24q6 2 10 8" fill="none" stroke="#3b2516" stroke-width="4" ' +
  'stroke-linecap="round"/>';

/**
 * The key in the hand; its fob is a round watch face without hands. After a miss the key came
 * out of Franchovy's espresso: it drips (jury 2026-11-22: a miss deserves its own picture).
 */
function fobSvg(wet = false): string {
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const p = (r: number): string =>
      `${(62 + Math.sin(a) * r).toFixed(1)} ${(40 - Math.cos(a) * r).toFixed(1)}`;
    return `<path d="M${p(19)}L${p(23)}" stroke="${INK}" stroke-width="2.5"/>`;
  }).join('');
  return (
    '<svg viewBox="0 0 120 100" aria-hidden="true">' +
    `<path d="M4 86q20-20 40-18l30 4q10 2 8 10t-12 8H30q-14 6-26 2z" fill="#e0b48c" ` +
    `stroke="${INK}" stroke-width="4"/>` +
    `<path d="M46 70l14-24" stroke="#c9a227" stroke-width="7" stroke-linecap="round"/>` +
    `<circle cx="62" cy="40" r="27" fill="${ORANGE}" stroke="${INK}" stroke-width="4"/>` +
    `<circle cx="62" cy="40" r="22" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>` +
    `${ticks}<circle cx="62" cy="40" r="2.5" fill="${INK}"/>` +
    `<circle cx="62" cy="10" r="5" fill="none" stroke="${INK}" stroke-width="3"/>` +
    (wet ? WET : '') +
    '</svg>'
  );
}

/** Build the CATCH! view. */
export function createCatchView(
  send: (input: MinigameInput) => void,
  reducedMotion: boolean,
): GameView<CatchState> {
  const root = el('div', 'mg-view mg-catch');
  root.classList.toggle('mg-reduced', reducedMotion);
  const pad = el('div', 'mc-pad', root);
  target(pad, 'catch', send);
  const ring = el('div', 'mc-ring', root);
  const cup = el('div', 'mc-inset mc-cup', root);
  const cupNode = art('mc-inset-art', cup, cupAt(0, null, true));
  let cupPictures: CupPictures | null = null;
  const fob = el('div', 'mc-inset mc-fob', root);
  const fobNode = art('mc-inset-art', fob, fobArt(false, null));
  let fobPictures: FobPictures | null = null;
  let fobWet: boolean | null = false;
  const words = wordLayer(root);
  let cupShown = '';
  void loadCupArt().then((pictures) => {
    cupPictures = pictures;
    cupShown = '';
  });
  void loadFobArt().then((pictures) => {
    fobPictures = pictures;
    fobWet = null;
  });

  return {
    element(panelId: string): HTMLElement | null {
      return panelId === 'main' ? root : null;
    },
    draw(state: CatchState, frame: ViewFrame, role): void {
      const t = state.t;
      const play = role === 'play';
      const flying = play && !frame.holding && frame.localS >= frame.preRollS;
      const hand = frame.project('HAND');
      const x = hand?.x ?? frame.width * 0.55;
      const y = hand?.y ?? frame.height * 0.55;
      show(pad, flying && state.phase === 'flying');
      show(ring, flying && state.phase === 'flying');
      if (!ring.hidden) {
        const r = ringRadius(t, reducedMotion);
        ring.style.left = `${(x - r).toFixed(1)}px`;
        ring.style.top = `${(y - r).toFixed(1)}px`;
        ring.style.width = `${(2 * r).toFixed(1)}px`;
        ring.style.height = `${(2 * r).toFixed(1)}px`;
        flag(ring, 'mc-now', inWindow(state));
      }
      // After a miss: the espresso with the key in it, until the line has been read.
      const missed = play && state.missAt !== null;
      show(cup, missed);
      if (missed) {
        const html = cupAt(t - (state.missAt ?? 0), cupPictures, reducedMotion);
        if (html !== cupShown) {
          cupShown = html;
          cupNode.innerHTML = html;
        }
      }
      // Result: the key in the hand on its fob; wet after a miss.
      show(fob, role === 'result');
      const wet = role === 'result' && frame.results.caught === false;
      if (wet !== fobWet) {
        fobWet = wet;
        fobNode.innerHTML = fobArt(wet, fobPictures);
      }
      fob.style.opacity = role === 'result' ? ramp(0.1, 0.5, frame.localS).toFixed(2) : '1';
      const list: Word[] = [];
      if (play) {
        for (const event of recent(state.events, t, 0.9, ['snap', 'catch', 'plink'])) {
          const id = `e${event.n}`;
          if (event.kind === 'plink') {
            const text = lineText('mg5.sfx.miss');
            list.push({ id, text, x: 16, y: 60, className: 'mg-sfx-small', rotateDeg: -6 });
          } else {
            list.push({
              id,
              text: lineText('mg5.sfx.hit'),
              x: (x / Math.max(frame.width, 1)) * 100 + 4,
              y: (y / Math.max(frame.height, 1)) * 100 - 9,
              className: 'mg-sfx-orange',
              rotateDeg: -7,
            });
          }
        }
      }
      words.set(list);
    },
    targets() {
      return targetBoxes(root);
    },
    dispose(): void {
      words.clear();
      root.remove();
    },
  };
}

/** CATCH! as the frame runs it. */
export const CATCH_GAME: MinigameDef<CatchState, CatchResult> = {
  rules: CATCH_RULES,
  createView: createCatchView,
  apply: (results, result) => ({ ...results, caught: result.caught }),
  sound(event): SfxName | null {
    switch (event.kind) {
      case 'snap':
      case 'catch':
        return 'snap';
      case 'plink':
        return 'plink';
      default:
        return null;
    }
  },
};
