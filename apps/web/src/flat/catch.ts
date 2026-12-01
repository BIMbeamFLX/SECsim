/**
 * CATCH! at the flat door (docs/ARRIVAL-V3.md B2): the intro's rules (cinematic/minigames/
 * catch.ts) in the game's HUD look. A hint says what to do first, then an orange ring shrinks
 * around the player; E or a click inside the glow is SNAP!, too early is PLINK, Franchovy's
 * line and an inset of his espresso with the key splashing in. Nobody acts: the fob lands in
 * the hand anyway. It never fails. Afterwards a short inset shows the key in the open hand,
 * dry after a catch, dripping after a miss.
 */
import '../cinematic/minigames/catch.css';
import './flat.css';
import {
  CATCH_RULES,
  type CatchState,
  inWindow,
  ringRadius,
} from '../cinematic/minigames/catch';
import {
  cupArt,
  type CupPictures,
  fobArt,
  type FobPictures,
  loadCupArt,
  loadFobArt,
} from '../cinematic/minigames/catch-view';
import { ramp } from '../cinematic/minigames/draw';
import type { MinigameInput } from '../cinematic/minigames/types';
import { lineText } from '../cinematic/script/text';
import { hudSlot } from '../ui/slots';
import { createRng } from '../util/random';
import { CATCH_LINES } from './lines.data';

/** Seconds the hint shows before the fob flies (the guided first run). */
export const CATCH_LEAD_S = 1.2;

/** Seconds the key-in-hand inset stays after the catch. */
export const CATCH_FOB_S = 1.8;

/** What CATCH! needs from the game. */
export interface FlatCatchOptions {
  container: HTMLElement;
  /** The player's hand on screen, CSS pixels; null when off screen. */
  anchor(): { x: number; y: number } | null;
  say(speaker: string, text: string): void;
  /** The fob is in the hand; caught is false after an early press. */
  onDone(caught: boolean): void;
}

/** The running CATCH!. */
export interface FlatCatch {
  readonly active: boolean;
  open(): boolean;
  /** One frame; true while the game holds the input. */
  update(dt: number, interact: boolean): boolean;
  /** Debug: the rules' state, or null while closed. */
  state(): CatchState | null;
  dispose(): void;
}

/** Build CATCH!; nothing shows until open(). */
export function createFlatCatch(options: FlatCatchOptions): FlatCatch {
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const root = document.createElement('div');
  root.className = 'flat-catch';
  root.hidden = true;
  const ring = document.createElement('div');
  ring.className = 'mc-ring';
  const word = document.createElement('div');
  word.className = 'flat-catch-word';
  // After a miss: Franchovy's espresso with the key in it (the painted cup, or the code cup).
  const cup = document.createElement('div');
  cup.className = 'mc-inset mc-cup';
  cup.hidden = true;
  const cupNode = document.createElement('div');
  cupNode.className = 'mc-inset-art';
  cup.append(cupNode);
  let cupPictures: CupPictures | null = null;
  let cupShown = '';
  void loadCupArt().then((pictures) => {
    cupPictures = pictures;
    cupShown = '';
  });
  root.append(ring, word, cup);
  // After the catch: the key in the open hand, dry or dripping (the painted hand, or the code
  // fob). It lives outside root, so it outlasts the game by CATCH_FOB_S.
  const fob = document.createElement('div');
  fob.className = 'mc-inset mc-fob flat-catch-fob';
  fob.hidden = true;
  const fobNode = document.createElement('div');
  fobNode.className = 'mc-inset-art';
  fob.append(fobNode);
  let fobPictures: FobPictures | null = null;
  void loadFobArt().then((pictures) => {
    fobPictures = pictures;
  });
  let fobTimer = 0;
  const hideFob = (): void => {
    window.clearTimeout(fobTimer);
    fob.hidden = true;
  };
  const showFob = (wet: boolean): void => {
    hideFob();
    fobNode.innerHTML = fobArt(wet, fobPictures);
    fob.hidden = false;
    fobTimer = window.setTimeout(hideFob, CATCH_FOB_S * 1000);
  };
  const hint = document.createElement('div');
  hint.className = 'hud-panel hud-prompt flat-catch-hint';
  hint.hidden = true;
  const keys = document.createElement('kbd');
  keys.className = 'ui-key';
  keys.textContent = CATCH_LINES.keys;
  const how = document.createElement('span');
  how.textContent = CATCH_LINES.how;
  hint.append(keys, how);
  options.container.append(root, fob);
  hudSlot(options.container, 'bottom').append(hint);

  let state: CatchState | null = null;
  let leadS = 0;
  let wordS = 0;
  let pressed = false;
  let said = false;
  const press = (): void => {
    pressed = true;
  };
  root.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    press();
  });
  const onKey = (event: KeyboardEvent): void => {
    if (!state || event.repeat) return;
    if (event.code === 'KeyE' || event.code === 'Enter') press();
  };
  window.addEventListener('keydown', onKey);

  function close(): void {
    root.hidden = true;
    cup.hidden = true;
    hint.hidden = true;
    state = null;
  }

  function draw(): void {
    if (!state) return;
    const at = options.anchor() ?? { x: window.innerWidth * 0.5, y: window.innerHeight * 0.55 };
    const flying = state.phase === 'flying';
    ring.hidden = !flying;
    const r = ringRadius(state.t, reduced);
    ring.style.left = `${(at.x - r).toFixed(1)}px`;
    ring.style.top = `${(at.y - r).toFixed(1)}px`;
    ring.style.width = `${(2 * r).toFixed(1)}px`;
    ring.style.height = `${(2 * r).toFixed(1)}px`;
    ring.classList.toggle('mc-now', inWindow(state));
    word.hidden = wordS <= 0 && !flying;
    word.style.left = `${at.x.toFixed(1)}px`;
    word.style.top = `${(at.y - r - 28).toFixed(1)}px`;
    // The splash grows in quarters over 0.25 s, as in the intro's view.
    const missed = state.missAt !== null;
    cup.hidden = !missed;
    if (missed) {
      const splash = reduced ? 0 : Math.round(ramp(0, 0.25, state.t - (state.missAt ?? 0)) * 4);
      const html = cupArt(splash / 4, cupPictures);
      if (html !== cupShown) {
        cupShown = html;
        cupNode.innerHTML = html;
      }
    }
  }

  return {
    get active(): boolean {
      return state !== null;
    },
    open(): boolean {
      if (state) return false;
      hideFob();
      state = CATCH_RULES.init(createRng('flat-catch'), reduced);
      leadS = CATCH_LEAD_S;
      wordS = 0;
      pressed = false;
      said = false;
      word.textContent = lineText('mg5.verb');
      word.classList.remove('is-miss');
      root.hidden = false;
      hint.hidden = false;
      draw();
      return true;
    },
    update(dt: number, interact: boolean): boolean {
      if (!state) return false;
      const inputs: MinigameInput[] = [];
      // A press during the hint is not early: the fob has not left Franchovy's hand yet.
      if ((pressed || interact) && leadS <= 0) inputs.push({ kind: 'press', target: 'catch' });
      pressed = false;
      if (leadS > 0) {
        leadS -= dt;
        draw();
        return true;
      }
      const seen = state.events.length;
      state = CATCH_RULES.step(state, dt, inputs);
      for (const event of state.events.slice(seen)) {
        wordS = 0.9;
        word.textContent = lineText(event.kind === 'plink' ? 'mg5.sfx.miss' : 'mg5.sfx.hit');
        word.classList.toggle('is-miss', event.kind === 'plink');
      }
      wordS = Math.max(wordS - dt, 0);
      if (state.missAt !== null && !said) {
        said = true;
        options.say('FRANCHOVY', lineText('mg5.miss'));
      }
      if (state.phase !== 'flying') hint.hidden = true;
      draw();
      if (CATCH_RULES.done(state)) {
        const caught = CATCH_RULES.result(state).caught;
        close();
        showFob(!caught);
        options.onDone(caught);
      }
      return true;
    },
    state: () => state,
    dispose(): void {
      window.removeEventListener('keydown', onKey);
      hideFob();
      root.remove();
      fob.remove();
      hint.remove();
    },
  };
}
