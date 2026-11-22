/**
 * Comic pages of the studio stage (INTRO.md section 6.3): the page area inside a paper margin,
 * panels with ink frames and paper gutters, round panels, panels that appear one after another,
 * still panels captured once from the canvas, DOM panels, and the transition of a leaving page
 * (cut, slide, grow, break, turn, crossfade; reduced motion: a 0.4 s crossfade). The layout
 * maths at the top is pure and tested in Node.
 */
import './page.css';
import type {
  PanelContent,
  PanelLook,
  PanelShape,
  PanelSpec,
  PaletteId,
  Transition,
} from './types';

/** A rectangle in CSS pixels, origin top left. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A panel laid out on the screen. */
export interface PanelBox {
  id: string;
  rect: Rect;
  shape: PanelShape;
  content: PanelContent;
  borderless: boolean;
  appearS: number;
  stillAtS: number;
  look?: PanelLook;
  /** Name under which a copy of this live panel is kept, and when. */
  keep?: string;
  keepAtS?: number;
  /** Name of a kept copy this still panel shows. */
  from?: string;
}

/** Id of the pseudo panel that is the whole page area (captions between panels). */
export const PAGE_PANEL = 'page';
/** Aspect of a WIDE panel, the v1 letterbox. */
export const WIDE_ASPECT = 2.39;
/** Seconds of the transition of a leaving page. */
export const TRANSITION_S = 0.55;
/** Seconds of the crossfade that replaces moving transitions under reduced motion. */
export const REDUCED_TRANSITION_S = 0.4;

/** Margin of the page in CSS pixels for a viewport. */
export function pageMargin(width: number, height: number): number {
  return Math.max(10, Math.round(Math.min(width, height) * 0.035));
}

/** Frame width of panels in CSS pixels: 3 px at 1080 lines, 2 px at 720. */
export function frameWidth(height: number): number {
  return Math.max(2, Math.round(height / 360));
}

/** The page area inside the margin. */
export function pageArea(width: number, height: number): Rect {
  const m = pageMargin(width, height);
  return { x: m, y: m, width: Math.max(width - 2 * m, 1), height: Math.max(height - 2 * m, 1) };
}

/** Screen rectangle of a panel spec. */
export function panelRect(spec: PanelSpec, width: number, height: number): Rect {
  const area = pageArea(width, height);
  if (spec.rect === 'splash') return { x: 0, y: 0, width, height };
  let rect: Rect;
  if (spec.rect === 'full') rect = area;
  else if (spec.rect === 'wide') {
    const h = Math.min(area.height, area.width / WIDE_ASPECT);
    rect = { x: area.x, y: area.y + (area.height - h) / 2, width: area.width, height: h };
  } else {
    const [x, y, w, h] = spec.rect;
    rect = {
      x: area.x + x * area.width,
      y: area.y + y * area.height,
      width: w * area.width,
      height: h * area.height,
    };
  }
  if (spec.shape === 'round') {
    const size = Math.min(rect.width, rect.height);
    return {
      x: rect.x + (rect.width - size) / 2,
      y: rect.y + (rect.height - size) / 2,
      width: size,
      height: size,
    };
  }
  return rect;
}

/** Lay out the panels of a shot; without panels one borderless panel over the screen (v1). */
export function layoutPanels(
  panels: readonly PanelSpec[] | undefined,
  width: number,
  height: number,
): PanelBox[] {
  const list = panels ?? [{ id: 'main', rect: 'splash', borderless: true }];
  return list.map((spec) => ({
    id: spec.id,
    rect: panelRect(spec, width, height),
    shape: spec.shape ?? 'rect',
    content: spec.content ?? 'live',
    borderless: spec.borderless ?? spec.rect === 'splash',
    appearS: spec.appear ?? 0,
    stillAtS: spec.stillAt ?? 0,
    look: spec.look,
    keep: spec.keep,
    keepAtS: spec.keep ? (spec.keepAt ?? 0) : undefined,
    from: spec.from,
  }));
}

/**
 * Where a panel is while the comic dissolves (s26b): it slides towards the nearer side edge
 * until it is off the screen at k = 1. Pure, for the dissolve test.
 */
export function slideOut(rect: Rect, viewportWidth: number, k: number): Rect {
  const t = Math.min(Math.max(k, 0), 1);
  if (t === 0) return rect;
  const centre = rect.x + rect.width / 2;
  const left = centre < viewportWidth / 2;
  const distance = left ? rect.x + rect.width + 8 : viewportWidth - rect.x + 8;
  const eased = t * t * (3 - 2 * t);
  return { ...rect, x: rect.x + (left ? -1 : 1) * distance * eased };
}

/** WebGL viewport (device pixels, origin bottom left) of a CSS rectangle. */
export function deviceRect(
  rect: Rect,
  viewportHeight: number,
  ratio: number,
): { x: number; y: number; width: number; height: number } {
  return {
    x: Math.round(rect.x * ratio),
    y: Math.round((viewportHeight - rect.y - rect.height) * ratio),
    width: Math.max(1, Math.round(rect.width * ratio)),
    height: Math.max(1, Math.round(rect.height * ratio)),
  };
}

/** Number of live panels a layout renders at a local time. */
export function livePanelsAt(panels: readonly PanelBox[], localS: number): number {
  return panels.filter((panel) => panel.content === 'live' && localS >= panel.appearS).length;
}

/**
 * The transition that runs: moving ones become a crossfade under reduced motion. A match cut
 * (a shape carried over the gutter: the last grey zine page into the cloud deck, the leaning
 * cups into the runway) dissolves the shape across, so it is a crossfade too.
 */
export function effectiveTransition(kind: Transition | undefined, reduced: boolean): Transition {
  const value = kind ?? 'cut';
  if (value === 'cut') return 'cut';
  if (value === 'match') return 'crossfade';
  return reduced ? 'crossfade' : value;
}

/** A copy of a region of a canvas (CSS rectangle, device ratio), or null without a 2D context. */
export function cropCanvas(
  source: HTMLCanvasElement,
  rect: Rect | null,
  ratio = 1,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  const sx = rect ? Math.round(rect.x * ratio) : 0;
  const sy = rect ? Math.round(rect.y * ratio) : 0;
  canvas.width = Math.max(1, rect ? Math.round(rect.width * ratio) : source.width);
  canvas.height = Math.max(1, rect ? Math.round(rect.height * ratio) : source.height);
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.drawImage(source, sx, sy, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Paper colour of a palette as CSS. */
export const PAPER_CSS: Readonly<Record<PaletteId, string>> = {
  card: '#141414',
  noir: '#efebe3',
  pack: '#efebe3',
  gate: '#e9edf0',
  zine: '#f2efe6',
  flight: '#f4f1ea',
  madeira: '#fff6e5',
};

/** One panel on screen: its frame and its content layers. */
interface PanelView {
  frame: HTMLDivElement;
  still: HTMLCanvasElement | null;
  dom: HTMLElement | null;
}

/** The DOM layer of the pages. */
export interface Page {
  readonly root: HTMLDivElement;
  /** Show the panels of a shot (keyed, so the same shot keeps its frames). */
  show(key: string, panels: readonly PanelBox[], palette: PaletteId, interactive: boolean): void;
  /** Reveal panels whose appear time has come. */
  reveal(localS: number): void;
  /** Hide all frames (v1 look or the world stage). */
  hide(): void;
  /** Put a captured still into a panel (null clears it). */
  setStill(id: string, still: HTMLCanvasElement | null): void;
  /** Put a DOM element into a panel (null clears it); the same element is kept. */
  setDom(id: string, element: HTMLElement | null): void;
  /** Copy a canvas region into a still for a panel (right after it was drawn). */
  capture(id: string, source: HTMLCanvasElement, rect: Rect, ratio: number): void;
  /** Start the transition of the page that just left; `snapshot` is its look at the cut. */
  leave(kind: Transition, reduced: boolean, snapshot: HTMLElement | null): void;
  dispose(): void;
}

/** Build the page layer inside the overlay root, under the lettering. */
export function createPage(parent: HTMLElement): Page {
  const root = document.createElement('div');
  root.className = 'cin-page';
  const panelsLayer = document.createElement('div');
  panelsLayer.className = 'cin-page-panels';
  const leaving = document.createElement('div');
  leaving.className = 'cin-page-leaving';
  panelsLayer.hidden = true;
  root.append(panelsLayer, leaving);
  parent.append(root);
  let currentKey = '';
  let views = new Map<string, PanelView>();
  let boxes: readonly PanelBox[] = [];
  let leaveTimer: ReturnType<typeof setTimeout> | null = null;

  function clearPanels(): void {
    for (const view of views.values()) view.frame.remove();
    views = new Map();
  }

  function setStill(id: string, still: HTMLCanvasElement | null): void {
    const view = views.get(id);
    if (!view || view.still === still) return;
    view.still?.remove();
    view.still = still;
    if (still) {
      still.className = 'cin-panel-still';
      view.frame.prepend(still);
    }
  }

  return {
    root,
    show(key, panels, palette, interactive): void {
      panelsLayer.hidden = false;
      root.style.setProperty('--cin-paper', PAPER_CSS[palette]);
      root.dataset.palette = palette;
      if (key === currentKey) {
        for (const box of panels) {
          const view = views.get(box.id);
          if (view) place(view.frame, box);
        }
        boxes = panels;
        return;
      }
      currentKey = key;
      clearPanels();
      boxes = panels;
      for (const box of panels) {
        const frame = document.createElement('div');
        frame.className = 'cin-panel';
        frame.dataset.panel = box.id;
        frame.classList.toggle('cin-panel-round', box.shape === 'round');
        frame.classList.toggle('cin-panel-borderless', box.borderless);
        frame.classList.toggle('cin-panel-live', box.content === 'live');
        frame.classList.toggle('cin-panel-play', interactive);
        frame.classList.toggle('cin-panel-soft', box.look === 'soft');
        frame.classList.toggle('cin-panel-thought', box.look === 'thought');
        frame.hidden = box.appearS > 0;
        place(frame, box);
        panelsLayer.append(frame);
        views.set(box.id, { frame, still: null, dom: null });
      }
    },
    reveal(localS): void {
      for (const box of boxes) {
        const view = views.get(box.id);
        if (view) view.frame.hidden = localS < box.appearS;
      }
    },
    hide(): void {
      // Only the panels go: a leaving page keeps turning over whatever comes next.
      panelsLayer.hidden = true;
      currentKey = '';
      clearPanels();
      boxes = [];
    },
    setStill,
    setDom(id, element): void {
      const view = views.get(id);
      if (!view || view.dom === element) return;
      view.dom?.remove();
      view.dom = element;
      if (element) {
        element.classList.add('cin-panel-dom');
        view.frame.append(element);
      }
    },
    capture(id, source, rect, ratio): void {
      const canvas = cropCanvas(source, rect, ratio);
      if (canvas) setStill(id, canvas);
    },
    leave(kind, reduced, snapshot): void {
      const effect = effectiveTransition(kind, reduced);
      if (leaveTimer) clearTimeout(leaveTimer);
      leaving.replaceChildren();
      if (effect === 'cut' || !snapshot) return;
      snapshot.classList.add('cin-leave', `cin-leave-${effect}`);
      leaving.append(snapshot);
      const seconds = effect === 'crossfade' && reduced ? REDUCED_TRANSITION_S : TRANSITION_S;
      snapshot.style.animationDuration = `${seconds}s`;
      leaveTimer = setTimeout(() => {
        leaving.replaceChildren();
        leaveTimer = null;
      }, seconds * 1000 + 50);
    },
    dispose(): void {
      if (leaveTimer) clearTimeout(leaveTimer);
      root.remove();
    },
  };
}

function place(frame: HTMLDivElement, box: PanelBox): void {
  const { x, y, width, height } = box.rect;
  frame.style.left = `${x.toFixed(1)}px`;
  frame.style.top = `${y.toFixed(1)}px`;
  frame.style.width = `${width.toFixed(1)}px`;
  frame.style.height = `${height.toFixed(1)}px`;
}
