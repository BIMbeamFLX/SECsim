/**
 * STACK! v2 view: thin DOM over the live 3D cabin (the cabin set draws the tower, the copies
 * and the gold fake from the game state, scenes/cabin/stack-pose.ts). Here only what the HUD
 * shows: one hit target over the whole panel, the orange beat ring on the hovering biscuit, tags
 * on the props (TIMECHAIN, the payment, the gold one's 999 peanuts, the B-WORD JAR), the key
 * hints, and in the result the big HUD titles NOPE. and DON'T TRUST. VERIFY. Words from lines.ts.
 */
import './stack.css';
import { lineText } from '../script/text';
import { el, flag, show, target, targetBoxes } from './draw';
import {
  beatAt,
  beatS,
  nearestBeat,
  STACK_FIRST_BEAT_S,
  STACK_MAX_SEMITONES,
  STACK_RULES,
  type StackResult,
  type StackState,
  stackResultLines,
} from './stack';
import type { GameView, MinigameDef, MinigameInput, SfxPlay, ViewFrame } from './types';

const SVG = 'http://www.w3.org/2000/svg';

/** Seconds into mg3r of its two HUD titles. */
export const STACK_TITLES = { nope: [2.3, 4.5], verify: [5.0, 8.4] } as const;
/** Seconds of the mg3 pre-roll beats drawn here: the BEEEP and the jar's tag. */
const PRE = { beep: [2.0, 2.9], jar: [1.9, 4.6] } as const;

/** Build the STACK! view. */
export function createStackView(
  send: (input: MinigameInput) => void,
  reducedMotion: boolean,
): GameView<StackState> {
  const root = el('div', 'mg-view mg-stack');
  root.classList.toggle('mg-reduced', reducedMotion);
  // One input for the whole game: anywhere on the panel.
  const pad = el('div', 'sk-pad', root);
  target(pad, 'tap', send);
  const ring = document.createElementNS(SVG, 'svg');
  ring.setAttribute('class', 'sk-ring');
  ring.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS(SVG, 'circle');
  circle.setAttribute('fill', 'none');
  ring.append(circle);
  root.append(ring);
  const label = el('span', 'mg-tag sk-tag sk-label', root, lineText('mg3.label'));
  const entry = el('span', 'mg-tag sk-tag', root, lineText('mg3.entry'));
  const gold = el('span', 'mg-tag sk-tag sk-gold', root, lineText('mg3.entry.gold'));
  const jar = el('span', 'mg-tag sk-tag', root, lineText('mg3.pre.jar'));
  const first = el('span', 'mg-sfx mg-sfx-orange sk-first', root, lineText('mg3.sfx.first'));
  const beep = el('span', 'mg-sfx sk-beep', root, lineText('mg3.pre.beep'));
  const hint = el('div', 'sk-hint', root);
  el('span', 'sk-keys', hint, lineText('mg3.hint.keys'));
  const verb = el('span', 'sk-verb', hint, '');
  const nope = el('div', 'sk-title sk-nope', root, lineText('mg3.cabin.nope'));
  const verify = el('div', 'sk-title sk-verify', root, lineText('mg3.result.verify'));
  for (const node of [label, entry, gold, jar, first, beep, nope, verify, hint]) show(node, false);
  let shownVerb = '';

  /** Put a node at a projected anchor, offset in pixels; hides it without one. */
  function at(node: HTMLElement, spot: { x: number; y: number; r: number } | null, dx: number,
    dy: number, visible: boolean): void {
    show(node, visible && spot !== null);
    if (!visible || !spot) return;
    node.style.left = `${(spot.x + dx).toFixed(1)}px`;
    node.style.top = `${(spot.y + dy).toFixed(1)}px`;
  }

  function drawRing(state: StackState, frame: ViewFrame, playing: boolean): void {
    const spot = playing && state.phase === 'stack' && !state.falling ? frame.project('STACK_HELD') : null;
    ring.style.display = spot ? '' : 'none';
    if (!spot) return;
    const p = state.t;
    const beat = beatS(state.reduced);
    const r = Math.max(spot.r, 10);
    const lastPerfect = state.events.some(
      (event) => event.kind === 'land' && event.target?.startsWith('perfect') && p - event.at < 0.25,
    );
    // The ring closes onto the biscuit over the beat before the next one (no ring before it).
    const next = p < STACK_FIRST_BEAT_S ? 0 : nearestBeat(p + beat / 2, state.reduced);
    const k = Math.min(Math.max(1 - (beatAt(next, state.reduced) - p) / beat, 0), 1);
    const radius = reducedMotion ? r * 1.25 : r * (3 - 2 * k);
    circle.setAttribute('cx', spot.x.toFixed(1));
    circle.setAttribute('cy', spot.y.toFixed(1));
    circle.setAttribute('r', radius.toFixed(1));
    circle.setAttribute('stroke', lastPerfect ? '#ffffff' : '#f7931a');
    circle.setAttribute('stroke-width', lastPerfect ? '5' : '3');
    circle.setAttribute('opacity', reducedMotion ? (0.3 + 0.7 * k).toFixed(2) : '1');
  }

  return {
    element(panelId: string): HTMLElement | null {
      return panelId === 'main' ? root : null;
    },
    draw(state: StackState, frame: ViewFrame, role): void {
      const local = frame.localS;
      const playing = role === 'play' && !frame.holding && local >= frame.preRollS;
      const t = state.t;
      flag(root, 'sk-live', playing && state.phase !== 'swapped');
      show(pad, playing && state.phase !== 'swapped');
      drawRing(state, frame, playing);
      const pre = role === 'play' && local < frame.preRollS;
      at(jar, frame.project('STACK_JAR'), 0, -26, pre && local >= PRE.jar[0] && local < PRE.jar[1]);
      at(beep, frame.project('NEIGHBOUR'), 0, -40, pre && local >= PRE.beep[0] && local < PRE.beep[1]);
      at(label, frame.project('STACK_BASE'), 0, 22, playing);
      const landed = state.tower[0]?.at ?? null;
      const fresh = landed !== null && t - landed < 1.5;
      at(entry, frame.project('STACK_TOP'), 60, 0, playing && fresh && state.phase === 'stack');
      at(first, frame.project('STACK_TOP'), 0, -48, playing && landed !== null && t - landed < 1.2);
      at(gold, frame.project('STACK_GOLD'), -40, -30, playing && state.phase === 'dare');
      // Key hints: the HUD chip with the keys and the verb of the moment.
      const keys = role === 'play' ? STACK_RULES.lines(state) : [];
      const hintKey = keys.find((key) => key.startsWith('mg3.hint.')) ?? null;
      show(hint, playing && hintKey !== null);
      if (hintKey && hintKey !== shownVerb) {
        shownVerb = hintKey;
        verb.textContent = lineText(hintKey);
      }
      const result = role === 'result';
      show(nope, result && local >= STACK_TITLES.nope[0] && local < STACK_TITLES.nope[1]);
      show(verify, result && local >= STACK_TITLES.verify[0] && local < STACK_TITLES.verify[1]);
    },
    targets() {
      return targetBoxes(root);
    },
    dispose(): void {
      root.remove();
    },
  };
}

/** STACK! as the frame runs it. */
export const STACK_GAME: MinigameDef<StackState, StackResult> = {
  rules: STACK_RULES,
  createView: createStackView,
  apply: (results, result) => ({ ...results, towerHeight: result.towerHeight }),
  resultLines: (final, localS) => stackResultLines(final, localS),
  sound(event): SfxPlay | null {
    switch (event.kind) {
      case 'beat':
        return { name: 'tick', gain: 0.6 };
      case 'land': {
        const [grade, streak] = (event.target ?? 'ok:0').split(':');
        const step = grade === 'perfect' ? Math.min(Number(streak) || 0, STACK_MAX_SEMITONES) : 0;
        return { name: 'tok', semitones: step };
      }
      case 'first':
        return { name: 'ding' };
      case 'echo':
        return { name: 'tok', semitones: -5, gain: 0.25 };
      case 'dare':
        return { name: 'pop' };
      case 'swap':
        return { name: 'whoosh' };
      default:
        return null;
    }
  },
};
