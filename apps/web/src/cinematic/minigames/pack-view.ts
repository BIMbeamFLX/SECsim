/**
 * PACK! view: the things on the bed drawn in ink over the frozen top view, a 6 x 4 grid laid
 * exactly over the open suitcase (its corners come from the set as anchors), drag and drop or a
 * click, the bin, the pocket and the door at the edges, the knot that springs, the keys that
 * hop out, the antenna that gets its note and the lid that will not close.
 */
import './pack.css';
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
  targetBoxes,
  tilt,
  type Word,
  wordLayer,
} from './draw';
import {
  knotSprung,
  PACK_COLS,
  PACK_HOP_S,
  PACK_ORDER,
  PACK_ROWS,
  PACK_RULES,
  PACK_SIZE,
  PACK_SPRING_S,
  type PackItemId,
  type PackResult,
  type PackState,
} from './pack';
import type { GameView, MinigameDef, MinigameInput, ViewFrame } from './types';

/** Grid of the case in percent of the panel when the set gives no anchors. */
const FALLBACK_GRID = { x: 38, y: 43, w: 25, h: 33 } as const;

/** Where each thing lies on the bed, in cells from the grid's top left (left, right, below). */
const BED_SPOT: Readonly<Record<PackItemId, { col: number; row: number; rot: number }>> = {
  laptop: { col: -4.4, row: -0.4, rot: -6 },
  shirt: { col: -3.3, row: 2.0, rot: 4 },
  keys: { col: -1.35, row: 2.75, rot: -12 },
  cables: { col: -1.3, row: 0.4, rot: 10 },
  laptop2: { col: 6.5, row: -0.5, rot: 5 },
  adapter: { col: 6.7, row: 2.0, rot: -4 },
  bat: { col: 8.1, row: 1.8, rot: 14 },
  antenna: { col: -0.4, row: 4.35, rot: -2 },
};

/** Ink drawings of the things, one viewBox unit per cell hundredth. */
function itemSvg(id: PackItemId, sprung: boolean): string {
  const { w, h } = PACK_SIZE[id];
  const vw = w * 100;
  const vh = h * 100;
  const stroke = `stroke="${INK}" stroke-width="7" stroke-linejoin="round"`;
  let body = '';
  switch (id) {
    case 'laptop':
    case 'laptop2':
      body =
        `<rect x="10" y="10" width="${vw - 20}" height="${vh - 20}" rx="14" fill="#3a3d43" ` +
        `${stroke}/>` +
        `<rect x="34" y="30" width="${vw - 68}" height="${vh - 60}" rx="8" fill="#4a4d54"/>` +
        `<circle cx="${vw / 2}" cy="${vh / 2}" r="17" fill="${ORANGE}" stroke="${INK}" ` +
        'stroke-width="5"/>' +
        (id === 'laptop2'
          ? `<rect x="${vw - 120}" y="22" width="70" height="44" rx="4" fill="#9fd36b" ` +
            `${stroke}/>`
          : '');
      break;
    case 'shirt':
      body =
        `<path d="M40 30h40l20 22 20-22h40l30 40-34 24v86H44V94L10 70z" fill="#6f9fd0" ` +
        `${stroke}/>` +
        `<path d="M80 30q20 30 40 0" fill="none" ${stroke}/>`;
      break;
    case 'cables': {
      const size = sprung ? 1 : 0.5;
      const loops = Array.from({ length: 9 }, (_, i) => {
        const r = (sprung ? 70 : 34) - i * (sprung ? 5 : 2.5);
        const cx = 100 + Math.cos(i * 2.1) * 18 * size;
        const cy = 100 + Math.sin(i * 1.7) * 18 * size;
        return `<ellipse cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${r.toFixed(0)}" ` +
          `ry="${(r * 0.72).toFixed(0)}" transform="rotate(${i * 37} ${cx.toFixed(0)} ` +
          `${cy.toFixed(0)})" fill="none" stroke="${i % 4 === 0 ? PAPER : INK}" ` +
          'stroke-width="6"/>';
      }).join('');
      const plug = sprung
        ? `<rect x="150" y="18" width="26" height="34" rx="4" fill="${PAPER}" ${stroke}/>` +
          `<rect x="14" y="150" width="34" height="24" rx="4" fill="${ORANGE}" ${stroke}/>`
        : '';
      body = loops + plug;
      break;
    }
    case 'adapter':
      body = Array.from({ length: 4 }, (_, i) =>
        `<rect x="${18 + (i % 2) * 8}" y="${16 + i * 44}" width="62" height="40" rx="6" ` +
        `fill="${PAPER}" ${stroke}/><path d="M38 ${30 + i * 44}v12M58 ${30 + i * 44}v12" ` +
        `stroke="${INK}" stroke-width="6"/>`,
      ).join('');
      break;
    case 'bat':
      body =
        `<rect x="40" y="128" width="22" height="64" rx="8" fill="#b88a5a" ${stroke}/>` +
        `<ellipse cx="50" cy="70" rx="42" ry="58" fill="#c63a2e" ${stroke}/>`;
      break;
    case 'keys':
      body =
        `<circle cx="38" cy="36" r="20" fill="none" ${stroke}/>` +
        `<path d="M52 50l30 30m-12-4l8-8m4 20l8-8" fill="none" stroke="#c9a227" ` +
        'stroke-width="11" stroke-linecap="round"/>' +
        `<rect x="10" y="56" width="44" height="34" rx="4" fill="#9a9893" ${stroke}/>`;
      break;
    case 'antenna':
      body =
        `<rect x="10" y="36" width="70" height="30" rx="6" fill="#3a3d43" ${stroke}/>` +
        `<path d="M78 51H${vw - 18}" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>` +
        `<circle cx="${vw - 18}" cy="51" r="11" fill="${ORANGE}" stroke="${INK}" ` +
        'stroke-width="5"/>';
      break;
  }
  return (
    `<svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none" aria-hidden="true">` +
    `${body}</svg>`
  );
}

/** Tag text of an item, if it has one. */
const TAG: Partial<Record<PackItemId, string>> = {
  laptop2: 'mg2.tag.laptop2',
  cables: 'mg2.tag.cables',
  bat: 'mg2.tag.bat',
};

interface ItemView {
  node: HTMLDivElement;
  sprung: boolean;
}

interface Drag {
  id: PackItemId;
  pointer: number;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  /** Viewport top left of the thing when the drag began. */
  left: number;
  top: number;
}

/** Build the PACK! view. */
export function createPackView(
  send: (input: MinigameInput) => void,
  reducedMotion: boolean,
): GameView<PackState> {
  const root = el('div', 'mg-view mg-pack');
  root.classList.toggle('mg-reduced', reducedMotion);
  const grid = el('div', 'pk-grid', root);
  for (let i = 0; i < PACK_COLS * PACK_ROWS; i += 1) el('div', 'pk-cell', grid);
  const lid = el('div', 'pk-lid', root);
  art('pk-bin', root,
    `<svg viewBox="0 0 80 100" aria-hidden="true"><path d="M8 18h64l-8 78H16z" fill="#85827c" ` +
    `stroke="${INK}" stroke-width="5"/><path d="M4 18h72" stroke="${INK}" stroke-width="7" ` +
    `stroke-linecap="round"/><path d="M28 32v52M40 32v52M52 32v52" stroke="${INK}" ` +
    'stroke-width="3" opacity=".5"/></svg>');
  art('pk-pocket', root,
    `<svg viewBox="0 0 120 90" aria-hidden="true"><path d="M6 4h108v46q-54 44-108 0z" ` +
    `fill="#4a6280" stroke="${INK}" stroke-width="5"/><path d="M14 12h92" stroke="#c9a227" ` +
    'stroke-width="3" stroke-dasharray="7 6"/></svg>');
  art('pk-door', root,
    `<svg viewBox="0 0 60 400" preserveAspectRatio="none" aria-hidden="true">` +
    `<rect x="6" y="0" width="54" height="400" fill="#6b5a48" stroke="${INK}" stroke-width="6"/>` +
    `<circle cx="18" cy="210" r="7" fill="#c9a227" stroke="${INK}" stroke-width="3"/></svg>`);
  const badge = el('div', 'pk-badge', root);
  el('span', 'pk-badge-num', badge, lineText('mg2.tag.badge'));
  const views = new Map<PackItemId, ItemView>();
  for (const id of PACK_ORDER) {
    const node = art(`pk-item pk-${id}`, root, itemSvg(id, false));
    node.dataset.target = `item:${id}`;
    node.classList.add('mg-hit');
    const tagKey = TAG[id];
    if (tagKey) el('span', 'mg-tag pk-tag', node, lineText(tagKey));
    views.set(id, { node, sprung: false });
  }
  const note = el('div', 'mg-tag pk-note', root, lineText('mg2.tag.antenna'));
  const words = wordLayer(root);
  let drag: Drag | null = null;
  /** Grid rectangle in percent of the panel, and the panel size in pixels. */
  let gx: number = FALLBACK_GRID.x;
  let gy: number = FALLBACK_GRID.y;
  let gw: number = FALLBACK_GRID.w;
  let gh: number = FALLBACK_GRID.h;
  let pw = 1;
  let ph = 1;

  const cellW = (): number => gw / PACK_COLS;
  const cellH = (): number => gh / PACK_ROWS;

  /** End a drag: a short press without moving is a click, else a drop on the cell below. */
  function release(event: PointerEvent): void {
    const current = drag;
    if (!current || current.pointer !== event.pointerId) return;
    drag = null;
    window.removeEventListener('pointermove', follow, true);
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', cancel, true);
    const dx = event.clientX - current.x0;
    const dy = event.clientY - current.y0;
    if (Math.hypot(dx, dy) <= 8) {
      send({ kind: 'press', target: `item:${current.id}` });
      return;
    }
    // Cell under the dropped thing's top left corner, half a cell in, so it snaps.
    const panel = root.getBoundingClientRect();
    const px = ((current.left + dx - panel.left) / Math.max(panel.width, 1)) * 100;
    const py = ((current.top + dy - panel.top) / Math.max(panel.height, 1)) * 100;
    const col = (px - gx) / cellW() + 0.5;
    const row = (py - gy) / cellH() + 0.5;
    send({ kind: 'drop', target: `item:${current.id}`, x: col, y: row });
  }

  function follow(event: PointerEvent): void {
    if (!drag || drag.pointer !== event.pointerId) return;
    drag.dx = event.clientX - drag.x0;
    drag.dy = event.clientY - drag.y0;
  }

  function cancel(): void {
    drag = null;
    window.removeEventListener('pointermove', follow, true);
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', cancel, true);
  }

  // Drag with the pointer followed on the window, so a fast hand never loses the thing. The
  // rules hear which thing the pointer is on: the helping hand leaves that one alone.
  for (const id of PACK_ORDER) {
    const node = (views.get(id) as ItemView).node;
    node.addEventListener('pointerenter', () => {
      if (!drag) send({ kind: 'hover', target: `item:${id}` });
    });
    node.addEventListener('pointerleave', () => {
      if (!drag) send({ kind: 'hover', target: 'item:' });
    });
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (node.classList.contains('pk-done') || drag) return;
      send({ kind: 'hover', target: `item:${id}` });
      const box = node.getBoundingClientRect();
      drag = {
        id,
        pointer: event.pointerId,
        x0: event.clientX,
        y0: event.clientY,
        dx: 0,
        dy: 0,
        left: box.left,
        top: box.top,
      };
      window.addEventListener('pointermove', follow, true);
      window.addEventListener('pointerup', release, true);
      window.addEventListener('pointercancel', cancel, true);
    });
  }

  function place(node: HTMLElement, x: number, y: number, w: number, h: number, rot: number) {
    node.style.left = `${x.toFixed(2)}%`;
    node.style.top = `${y.toFixed(2)}%`;
    node.style.width = `${w.toFixed(2)}%`;
    node.style.height = `${h.toFixed(2)}%`;
    const transform = `rotate(${rot.toFixed(1)}deg)`;
    if (node.style.transform !== transform) node.style.transform = transform;
  }

  function bedRect(id: PackItemId): { x: number; y: number; w: number; h: number } {
    const spot = BED_SPOT[id];
    const size = PACK_SIZE[id];
    const small = id === 'cables' ? 0.5 : 1;
    return {
      x: gx + spot.col * cellW(),
      y: gy + spot.row * cellH(),
      w: size.w * cellW() * small,
      h: size.h * cellH() * small,
    };
  }

  return {
    element(panelId: string): HTMLElement | null {
      return panelId === 'main' ? root : null;
    },
    draw(state: PackState, frame: ViewFrame, role): void {
      pw = Math.max(frame.width, 1);
      ph = Math.max(frame.height, 1);
      const a = frame.project('CASE_A');
      const b = frame.project('CASE_B');
      if (a && b) {
        gx = (Math.min(a.x, b.x) / pw) * 100;
        gy = (Math.min(a.y, b.y) / ph) * 100;
        gw = (Math.abs(b.x - a.x) / pw) * 100;
        gh = (Math.abs(b.y - a.y) / ph) * 100;
      }
      grid.style.left = `${gx.toFixed(2)}%`;
      grid.style.top = `${gy.toFixed(2)}%`;
      grid.style.width = `${gw.toFixed(2)}%`;
      grid.style.height = `${gh.toFixed(2)}%`;
      // The result shot films the closed case from the side: no drawn things there.
      show(root, role !== 'result');
      if (role === 'result') return;
      const t = state.t;
      const playing = role === 'play' && !frame.holding;
      flag(root, 'pk-live', playing);
      const sprung = knotSprung(state);
      for (const item of state.items) {
        const view = views.get(item.id) as ItemView;
        const node = view.node;
        const since = t - item.at;
        const move = reducedMotion ? 1 : ramp(0, 0.22, since);
        const from = bedRect(item.id);
        flag(node, 'pk-done', item.fate !== 'bed');
        // The keys leave for the pocket; everything else stays in view (also after a replay).
        show(node, item.fate !== 'pocket' || since < PACK_HOP_S + 0.62);
        flag(node, 'pk-auto', item.auto && item.fate !== 'bed');
        if (item.id === 'cables' && view.sprung !== (sprung && item.fate === 'case')) {
          view.sprung = sprung && item.fate === 'case';
          const svg = node.querySelector('svg');
          if (svg) svg.outerHTML = itemSvg('cables', view.sprung);
        }
        if (item.fate === 'bed') {
          const dragged = drag?.id === item.id ? drag : null;
          const dx = dragged ? (dragged.dx / pw) * 100 : 0;
          const dy = dragged ? (dragged.dy / ph) * 100 : 0;
          place(node, from.x + dx, from.y + dy, from.w, from.h, BED_SPOT[item.id].rot);
          flag(node, 'pk-dragging', dragged !== null);
          continue;
        }
        flag(node, 'pk-dragging', false);
        const size = PACK_SIZE[item.id];
        const cellX = gx + item.col * cellW();
        const cellY = gy + item.row * cellH();
        if (item.fate === 'case') {
          let w = size.w * cellW();
          let h = size.h * cellH();
          let x = cellX;
          let y = cellY;
          if (item.id === 'cables') {
            // Lands as a small knot in one cell, then SPROING over all four.
            const open = reducedMotion ? 1 : ramp(PACK_SPRING_S, PACK_SPRING_S + 0.18, since);
            const k = sprung ? open : 0;
            const pop = reducedMotion ? 1 : 1 + 0.12 * Math.sin(Math.min(k, 1) * Math.PI);
            w = (cellW() + (w - cellW()) * k) * pop;
            h = (cellH() + (h - cellH()) * k) * pop;
          }
          if (item.squeezed) {
            x += cellW() * 0.3;
            y -= cellH() * 0.2;
          }
          const rot = item.squeezed ? 9 : 0;
          place(node, from.x + (x - from.x) * move, from.y + (y - from.y) * move, w, h, rot);
          continue;
        }
        if (item.fate === 'pocket') {
          // Into the case, hop out (BOING), the keys fly to the pocket.
          const hop = since - PACK_HOP_S;
          if (hop < 0) {
            place(node, from.x + (cellX - from.x) * move, from.y + (cellY - from.y) * move,
              cellW(), cellH(), 0);
          } else {
            const k = reducedMotion ? 1 : ramp(0, 0.55, hop);
            const tx = 89;
            const ty = 86;
            const arc = reducedMotion ? 0 : Math.sin(Math.PI * k) * 22;
            place(node, cellX + (tx - cellX) * k, cellY + (ty - cellY) * k - arc, cellW() * 0.9,
              cellH() * 0.9, k * 340);
          }
          continue;
        }
        // The antenna: SLAP, a note, then it leans by the door.
        const k = reducedMotion ? 1 : ramp(0.25, 0.7, since);
        const lean = { x: 79, y: 49 };
        place(node, from.x + (lean.x - from.x) * k, from.y + (lean.y - from.y) * k,
          size.w * cellW(), cellH(), -2 + (-72 + 2) * k);
      }
      // The badge drops into the bin.
      const keys = state.items.find((entry) => entry.id === 'keys');
      const hopAt = state.keysAt !== null ? state.keysAt + PACK_HOP_S : null;
      show(badge, hopAt !== null && t >= hopAt);
      if (hopAt !== null && keys) {
        const k = reducedMotion ? 1 : ramp(0, 0.45, t - hopAt);
        const from = { x: gx + keys.col * cellW(), y: gy + keys.row * cellH() };
        const to = { x: 6.5, y: 80 };
        badge.style.left = `${(from.x + (to.x - from.x) * k).toFixed(2)}%`;
        badge.style.top = `${(from.y + (to.y - from.y) * k * k).toFixed(2)}%`;
        badge.style.transform = `rotate(${(k * -28).toFixed(0)}deg)`;
      }
      const antenna = state.items.find((entry) => entry.id === 'antenna');
      show(note, antenna?.fate === 'door');
      if (antenna?.fate === 'door') {
        const k = reducedMotion ? 1 : ramp(0.25, 0.7, t - antenna.at);
        note.style.left = `${(gx + 1 + (77 - gx - 1) * k).toFixed(2)}%`;
        note.style.top = `${(gy + gh + 6 + (42 - gy - gh - 6) * k).toFixed(2)}%`;
      }
      // The lid: swings over the case, KA-CHUNK, bounces back: NOPE.
      show(lid, state.lidAt !== null);
      if (state.lidAt !== null) {
        const s = t - state.lidAt;
        const close = reducedMotion ? 1 : ramp(0, 0.22, s);
        const bounce = reducedMotion ? 0.3 : ramp(0.24, 0.42, s) * 0.32;
        const k = close - bounce;
        lid.style.left = `${gx.toFixed(2)}%`;
        lid.style.top = `${gy.toFixed(2)}%`;
        lid.style.width = `${gw.toFixed(2)}%`;
        lid.style.height = `${gh.toFixed(2)}%`;
        lid.style.transform = `scaleY(${Math.max(k, 0.02).toFixed(3)})`;
      }
      const list: Word[] = [];
      const kinds = ['sproing', 'boing', 'bonk', 'slap', 'lid'];
      for (const event of recent(state.events, t, 0.9, kinds)) {
        const id = `e${event.n}`;
        const rot = tilt(id);
        if (event.kind === 'sproing') {
          const cables = state.items.find((entry) => entry.id === 'cables');
          const x = gx + ((cables?.col ?? 0) + 1) * cellW();
          const y = gy + (cables?.row ?? 0) * cellH();
          list.push({ id, text: lineText('mg2.sfx.knot'), x, y, rotateDeg: rot });
        } else if (event.kind === 'boing') {
          const x = gx + gw * 0.2;
          list.push({ id, text: lineText('mg2.sfx.keys'), x, y: gy - 4, rotateDeg: rot });
        } else if (event.kind === 'bonk') {
          if (t - event.at > 0.4) {
            const text = lineText('mg2.sfx.bin');
            list.push({ id, text, x: 9, y: 72, className: 'mg-sfx-small', rotateDeg: rot });
          }
        } else if (event.kind === 'slap') {
          list.push({ id, text: lineText('mg2.sfx.note'), x: gx + gw * 0.5, y: gy + gh + 10,
            className: 'mg-sfx-orange', rotateDeg: rot });
        } else if (event.kind === 'lid') {
          list.push({ id, text: lineText('mg2.sfx.lid'), x: gx + gw / 2, y: gy - 6,
            rotateDeg: rot });
        }
      }
      words.set(role === 'play' ? list : []);
    },
    targets() {
      return targetBoxes(root);
    },
    dispose(): void {
      cancel();
      words.clear();
      root.remove();
    },
  };
}

/** PACK! as the frame runs it. */
export const PACK_GAME: MinigameDef<PackState, PackResult> = {
  rules: PACK_RULES,
  createView: createPackView,
  apply: (results) => results,
  sound(event): SfxName | null {
    switch (event.kind) {
      case 'pack':
        return 'click';
      case 'sproing':
        return 'sproing';
      case 'boing':
        return 'boing';
      case 'bonk':
        return 'bonk';
      case 'slap':
        return 'slap';
      case 'lid':
        return 'chunk';
      case 'nope':
        return 'nope';
      case 'squeeze':
        return 'crunch';
      default:
        return null;
    }
  },
};
