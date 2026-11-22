/**
 * STACK! view: the player's tray close up over the frozen cabin panel, the biscuit tower with
 * scribbled entries and orange notches, the biscuit swinging on its string, the neighbour's
 * coffee, the b-word jar and the 21,000,000 tin; below, five small panels with the trays of
 * the row behind, each keeping the same tower. The result shot lets the swapped tower slide
 * apart, holds up the copies and rebuilds the true tower from one of them.
 */
import './stack.css';
import type { SfxName } from '../engine/types';
import { lineText } from '../script/text';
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
  tilt,
  type Word,
  wordLayer,
} from './draw';
import {
  STACK_FALL_S,
  STACK_RULES,
  type StackResult,
  type StackState,
  swingX,
} from './stack';
import type { GameView, MinigameDef, MinigameInput, ViewFrame } from './types';

/** Copy panels of the row behind. */
export const COPY_PANELS = ['c1', 'c2', 'c3', 'c4', 'c5'] as const;
/** Copies whose passengers hold their tray up in the result. */
const HOLDERS: Readonly<Record<string, string>> = { c2: 'PASSENGER A', c4: 'PASSENGER B' };

/** Tower geometry in percent of the main panel. */
const TOWER = { x: 46, base: 80, width: 9.5, height: 5.2 } as const;
const MAX_SHOWN = 12;

/** A biscuit as SVG: body, scribbled entry, orange notch on top and the bump below. */
function biscuitSvg(shiny: boolean, broken: boolean): string {
  const fill = shiny ? '#e9eef5' : '#c8975a';
  const edge = shiny ? '#8fb3d9' : '#9a6a35';
  return (
    '<svg viewBox="0 0 120 56" preserveAspectRatio="none" aria-hidden="true">' +
    `<path d="M8 14h44l8 9 8-9h44v34H68l-8-8-8 8H8z" fill="${fill}" stroke="${INK}" ` +
    'stroke-width="4" stroke-linejoin="round"/>' +
    `<path d="M14 18h36M74 18h32" stroke="${edge}" stroke-width="4"/>` +
    `<path d="M20 31q8-6 14 0t14 0 14 0M66 33q7-5 13 0t13 0" fill="none" stroke="${INK}" ` +
    'stroke-width="2.4" opacity=".7"/>' +
    `<path d="M52 14l8 9 8-9" fill="none" stroke="${shiny ? '#c63a2e' : ORANGE}" ` +
    'stroke-width="6" stroke-linejoin="round"/>' +
    (shiny
      ? `<path d="M22 6l4 6M30 4v6M98 6l-4 6" stroke="${INK}" stroke-width="3"/>`
      : '') +
    (broken
      ? `<path d="M48 2l24 24M72 2L48 26" stroke="#c63a2e" stroke-width="6" ` +
        'stroke-linecap="round"/>'
      : '') +
    '</svg>'
  );
}

/** One copy panel: seat back, tray and a little tower. */
interface CopyView {
  root: HTMLDivElement;
  tray: HTMLDivElement;
  stack: HTMLDivElement;
  shown: number;
}

/** Build the STACK! view. */
export function createStackView(
  send: (input: MinigameInput) => void,
  reducedMotion: boolean,
): GameView<StackState> {
  const root = el('div', 'mg-view mg-veil mg-stack');
  root.classList.toggle('mg-reduced', reducedMotion);
  // Anywhere in the panel lets the biscuit go.
  const pad = el('div', 'sk-pad', root);
  target(pad, 'drop', send);
  const jar = el('div', 'sk-jar', root);
  art('sk-jar-art', jar,
    `<svg viewBox="0 0 100 130" aria-hidden="true"><rect x="22" y="4" width="56" height="16" ` +
    `rx="4" fill="#85827c" stroke="${INK}" stroke-width="4"/><path d="M14 22h72v96q0 8-8 8H22` +
    `q-8 0-8-8z" fill="rgb(220 235 245 / 55%)" stroke="${INK}" stroke-width="4"/>` +
    `<rect x="30" y="98" width="40" height="12" rx="3" fill="#c8975a" stroke="${INK}" ` +
    'stroke-width="3"/></svg>');
  el('span', 'mg-sign sk-jar-label', jar, lineText('mg3.pre.jar'));
  const jarBiscuit = art('sk-jar-biscuit', root, biscuitSvg(false, false));
  art('sk-cup', root,
    `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 30h62l-6 56q-1 8-9 8H29q-8 0` +
    `-9-8z" fill="${PAPER}" stroke="${INK}" stroke-width="4"/><ellipse cx="45" cy="31" rx="31" ` +
    `ry="8" fill="#3b2516" stroke="${INK}" stroke-width="4"/><path d="M76 44q18 0 16 16t-20 14" ` +
    `fill="none" stroke="${INK}" stroke-width="5"/></svg>`);
  const tin = el('div', 'sk-tin', root);
  el('span', 'sk-tin-label', tin, lineText('cabin.s13.tin'));
  el('div', 'sk-tray', root);
  const string = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  string.setAttribute('class', 'sk-string');
  string.setAttribute('viewBox', '0 0 100 100');
  string.setAttribute('preserveAspectRatio', 'none');
  root.append(string);
  const swinging = art('sk-biscuit sk-swing', root, biscuitSvg(false, false));
  const tower: HTMLDivElement[] = [];
  for (let i = 0; i < MAX_SHOWN; i += 1) {
    const node = art('sk-biscuit', root, biscuitSvg(false, false));
    node.hidden = true;
    tower.push(node);
  }
  const shiny = art('sk-biscuit sk-shiny', root, biscuitSvg(true, false));
  shiny.hidden = true;
  target(shiny, 'swap', send);
  // Payments written on the biscuits: the tower is a ledger (readable before the first drop).
  const entry = el('span', 'mg-tag sk-entry', root, lineText('mg3.entry'));
  const entry2 = el('span', 'mg-tag sk-entry sk-entry-2', root, lineText('mg3.entry.2'));
  const label = el('span', 'mg-sign sk-label', root, lineText('mg3.label'));
  const words = wordLayer(root);
  const copies = new Map<string, CopyView>();
  for (const id of COPY_PANELS) {
    const copy = el('div', 'mg-view sk-copy');
    copy.dataset.copy = id;
    el('div', 'sk-copy-seat', copy);
    const trayNode = el('div', 'sk-copy-tray', copy);
    const stack = el('div', 'sk-copy-stack', trayNode);
    if (HOLDERS[id]) el('div', 'sk-copy-hands', trayNode);
    copies.set(id, { root: copy, tray: trayNode, stack, shown: -1 });
  }

  function towerY(i: number): number {
    return TOWER.base - (i + 1) * TOWER.height;
  }

  function placeBiscuit(node: HTMLElement, x: number, y: number, rot = 0): void {
    node.style.left = `${(TOWER.x + x * TOWER.width - TOWER.width / 2).toFixed(2)}%`;
    node.style.top = `${y.toFixed(2)}%`;
    node.style.width = `${TOWER.width.toFixed(2)}%`;
    node.style.height = `${TOWER.height.toFixed(2)}%`;
    const transform = rot === 0 ? '' : `rotate(${rot.toFixed(1)}deg)`;
    if (node.style.transform !== transform) node.style.transform = transform;
  }

  function drawCopies(count: number, held: number): void {
    for (const [id, copy] of copies) {
      if (copy.shown !== count) {
        copy.shown = count;
        copy.stack.replaceChildren(
          ...Array.from({ length: Math.min(count, MAX_SHOWN) }, () =>
            art('sk-copy-biscuit', copy.stack, biscuitSvg(false, false)),
          ),
        );
      }
      const lift = HOLDERS[id] ? held : 0;
      copy.tray.style.transform = lift > 0 ? `translateY(${(-lift * 120).toFixed(1)}%)` : '';
      flag(copy.root, 'sk-held', lift > 0.5);
    }
  }

  function drawTower(state: StackState, localS: number, role: string): void {
    const t = state.t;
    const count = Math.min(state.tower.length, MAX_SHOWN);
    const swapped = state.phase === 'swapped' || role === 'result';
    // Result: CRUNCH, the notches above the shiny one no longer fit and the tower slides.
    const crunch = role === 'result' ? (reducedMotion ? 1 : ramp(0.05, 0.9, localS)) : 0;
    const rebuild = role === 'result' ? ramp(2.8, 4.6, localS) : 0;
    for (let i = 0; i < MAX_SHOWN; i += 1) {
      const node = tower[i];
      const biscuit = state.tower[i];
      if (!biscuit || i >= count) {
        show(node, false);
        continue;
      }
      // The bottom one is swapped for the shiny one, drawn separately.
      if (i === 0 && swapped && rebuild < 1) {
        show(node, false);
        continue;
      }
      let x = biscuit.x;
      let y = towerY(i);
      let rot = 0;
      if (crunch > 0 && i > 0) {
        // Rebuilt from a copy: biscuit by biscuit, bottom up.
        const back = ramp(i / count, (i + 1) / count, rebuild);
        const side = i % 2 === 0 ? 1 : -1;
        const out = crunch * (1 - back);
        x += side * out * (0.6 + i * 0.12);
        y += out * (i * 2.4);
        rot = side * out * (12 + i * 5);
      }
      const landed = t - biscuit.at;
      const settle = role === 'play' && !reducedMotion && landed >= 0 && landed < 0.12;
      placeBiscuit(node, x, y - (settle ? 0.8 : 0), rot);
      show(node, true);
    }
    show(shiny, swapped && rebuild < 1);
    flag(shiny, 'sk-glow', state.phase === 'dare' && role === 'play');
    if (state.phase === 'dare' && role === 'play') {
      show(shiny, true);
      shiny.innerHTML = biscuitSvg(false, false);
    } else if (swapped) {
      shiny.innerHTML = biscuitSvg(true, crunch > 0.2);
    }
    if (!shiny.hidden) placeBiscuit(shiny, state.tower[0]?.x ?? 0, towerY(0));
    // The entries sit on two biscuits of the tower from the start, so the pre-roll can say
    // what a biscuit is; they go with the crunch.
    const tags: [HTMLElement, number][] = [
      [entry, 4],
      [entry2, 1],
    ];
    for (const [tag, at] of tags) {
      const biscuit = state.tower[at];
      show(tag, biscuit !== undefined && crunch < 0.2);
      if (biscuit) {
        tag.style.left = `${(TOWER.x + biscuit.x * TOWER.width + TOWER.width * 0.62).toFixed(2)}%`;
        tag.style.top = `${(towerY(at) + 0.4).toFixed(2)}%`;
      }
    }
    label.style.top = `${(towerY(Math.max(count, 5)) - 6).toFixed(2)}%`;
  }

  return {
    element(panelId: string): HTMLElement | null {
      if (panelId === 'main') return root;
      return copies.get(panelId)?.root ?? null;
    },
    anchor(panelId: string, id: string): { x: number; y: number; r: number } | null {
      const copy = copies.get(panelId);
      if (!copy || HOLDERS[panelId] !== id) return null;
      const tray = copy.tray.getBoundingClientRect();
      const box = copy.root.getBoundingClientRect();
      // The passenger is below the panel edge, holding the tray up.
      return { x: tray.left - box.left + tray.width * 0.7, y: box.height + 10, r: 6 };
    },
    draw(state: StackState, frame: ViewFrame, role): void {
      const t = state.t;
      const local = frame.localS;
      const playing = role === 'play' && !frame.holding;
      flag(root, 'sk-live', playing && state.phase !== 'swapped');
      show(pad, playing && state.phase === 'stack');
      // Pre-roll: "It's basically a bl-", BEEEP, a biscuit into the jar; the tin comes over.
      const pre = role === 'play' && local < frame.preRollS;
      const jarDrop = ramp(2.0, 2.45, local);
      show(jar, role === 'play' && local < frame.preRollS + 1.2);
      show(jarBiscuit, pre && local > 1.9 && jarDrop < 1);
      jarBiscuit.style.top = `${(30 + jarDrop * 34).toFixed(2)}%`;
      const tinIn = role === 'setup' ? 0 : reducedMotion ? 1 : ramp(3.6, 4.2, local);
      const away = 1 - (role === 'play' ? tinIn : 1);
      tin.style.transform = `translateX(${(away * 160).toFixed(0)}%)`;
      drawTower(state, local, role);
      // The swinging biscuit and its string, or the one falling.
      const swingOn = playing && state.phase === 'stack' && !pre;
      const fall = state.falling;
      let bx = 0;
      let by = 18;
      if (fall) {
        const k = Math.min((t - fall.at) / STACK_FALL_S, 1);
        bx = fall.x;
        const landY = fall.hit ? towerY(state.tower.length) : TOWER.base + 4;
        by = 18 + (landY - 18) * k * k;
        if (!fall.hit) bx = fall.x + (3.4 - fall.x) * k * k;
      } else if (swingOn && t >= state.swingAt) {
        bx = swingX(state, t);
      }
      const visible = swingOn && (fall !== null || t >= state.swingAt);
      show(swinging, visible);
      string.style.display = visible && !fall ? '' : 'none';
      if (visible) {
        placeBiscuit(swinging, bx, by, fall ? 0 : bx * 6);
        const sx = TOWER.x + bx * TOWER.width;
        string.innerHTML =
          `<path d="M${TOWER.x} 0L${sx.toFixed(2)} ${(by + 1).toFixed(2)}" stroke="${INK}" ` +
          'stroke-width="0.35" vector-effect="non-scaling-stroke"/>';
      }
      const held = role === 'result' ? ramp(0.3, 0.8, local) * (1 - ramp(5.0, 5.6, local)) : 0;
      drawCopies(state.tower.length, held);
      const list: Word[] = [];
      if (pre && local > 2.0 && local < 2.9) {
        const text = lineText('mg3.pre.beep');
        list.push({ id: 'beep', text, x: 16, y: 44, className: 'mg-sfx-small', rotateDeg: -5 });
      }
      if (role === 'play') {
        for (const event of recent(state.events, t, 0.9, ['first', 'land', 'swap'])) {
          const id = `e${event.n}`;
          const y = towerY(state.tower.length) - 4;
          if (event.kind === 'first') {
            list.push({ id, text: lineText('mg3.sfx.first'), x: 70, y: 20,
              className: 'mg-sfx-orange', rotateDeg: -4 });
          } else if (event.kind === 'land') {
            list.push({ id, text: lineText('mg3.sfx.drop'), x: TOWER.x + 12, y,
              className: 'mg-sfx-small', rotateDeg: tilt(id) });
          } else {
            list.push({ id, text: lineText('mg3.sfx.swap'), x: TOWER.x - 12, y: TOWER.base - 2,
              className: 'mg-sfx-orange', rotateDeg: tilt(id) });
          }
        }
      }
      if (role === 'result' && local < 1.4) {
        list.push({ id: 'crunch', text: lineText('mg3.sfx.crunch'), x: TOWER.x + 16, y: 42,
          rotateDeg: 6 });
      }
      words.set(list);
    },
    targets() {
      return targetBoxes(root);
    },
    dispose(): void {
      words.clear();
      root.remove();
      for (const copy of copies.values()) copy.root.remove();
    },
  };
}

/** STACK! as the frame runs it. */
export const STACK_GAME: MinigameDef<StackState, StackResult> = {
  rules: STACK_RULES,
  createView: createStackView,
  apply: (results, result) => ({ ...results, towerHeight: result.towerHeight }),
  sound(event): SfxName | null {
    switch (event.kind) {
      case 'first':
        return 'ding';
      case 'land':
        return 'tok';
      case 'miss':
        return 'plink';
      case 'drop':
      case 'drop-auto':
        return 'whoosh';
      case 'dare':
        return 'pop';
      case 'swap':
        return 'snap';
      default:
        return null;
    }
  },
};
