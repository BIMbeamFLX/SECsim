/**
 * Screen anchors: 2D tags pinned to a point in the world, drawn in the HUD above the canvas
 * (Felix, 2026-12-11: "buildings must not hide menus; better we make that 2D"). A wall never
 * covers them; they hide behind the camera and beyond their range, and stay inside the screen
 * minus the HUD's corners and bottom stack. An edge tag (a goal marker) is pinned to the
 * nearest screen edge with an arrow when its point is off screen or behind the camera. Users:
 * the goal beacon's plate (objectives/index.ts) and the NPC speech bubbles (npc/system.ts).
 * Place labels and name tags stay depth-tested in the world (Felix, 2026-11-21).
 */
import { type Camera, Vector3 } from 'three';
import './anchors.css';

/** A point in the world, metres. */
export interface AnchorPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The free part of the screen, pixels from each edge of the HUD box. */
export interface AnchorInsets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** Where a tag goes on the screen, pixels from the HUD box's top left. */
export interface AnchorPlace {
  x: number;
  y: number;
  /** True when pinned to the edge instead of standing over its point. */
  edge: boolean;
  /** Direction from the screen's middle to the point, radians (0 right, pi/2 down). */
  angle: number;
}

/** How a tag is placed. */
export interface AnchorOptions {
  /** Pin to the edge when off screen or behind the camera; otherwise hide. */
  readonly edge?: boolean;
  /** Hide beyond this distance from the camera, metres. */
  readonly maxM?: number;
}

/**
 * The HUD's slots a tag keeps clear of: the goal chip and wallet top left, the phone top
 * right, the prompt and subtitle stack at the bottom. Pixels. The top grows to the live
 * bottom of the top-left stack (KEEP_OUT_SELECTOR): the chip wraps and gains a nav line.
 */
export const ANCHOR_INSETS: AnchorInsets = { top: 112, right: 72, bottom: 150, left: 24 };

/** The HUD's top-left stack (goal chip and wallet): no tag goes under it. */
export const KEEP_OUT_SELECTOR = '.hud-top-left';

/** Space between the top-left stack and the highest tag, pixels. */
export const KEEP_OUT_GAP = 8;

/**
 * Insets for a box: a small screen keeps at least half its height free, but the top never
 * reaches into the top-left stack, whose bottom is `keepOutBottom` pixels from the top.
 */
export function insetsFor(
  width: number,
  height: number,
  insets = ANCHOR_INSETS,
  keepOutBottom = 0,
): AnchorInsets {
  const scale = Math.min(1, (height * 0.5) / (insets.top + insets.bottom));
  const side = Math.min(1, (width * 0.4) / (insets.left + insets.right));
  const top = insets.top * scale;
  return {
    top: keepOutBottom > 0 ? Math.max(top, keepOutBottom + KEEP_OUT_GAP) : top,
    right: insets.right * side,
    bottom: insets.bottom * scale,
    left: insets.left * side,
  };
}

const view = new Vector3();
const ndc = new Vector3();

/**
 * Place a world point on the screen of a camera whose matrices are current. Null when it is
 * hidden: beyond maxM, behind the camera or off the screen without `edge`. Without `edge`, a
 * point on the screen but in an inset band is returned as it is; fitTag nudges the tag clear.
 * With `edge`, a point outside the insets is pinned onto them. Fills `out` when given.
 */
export function projectAnchor(
  point: AnchorPoint,
  camera: Camera,
  box: { readonly width: number; readonly height: number },
  options: AnchorOptions = {},
  insets: AnchorInsets = insetsFor(box.width, box.height),
  out?: AnchorPlace,
): AnchorPlace | null {
  view.set(point.x, point.y, point.z).applyMatrix4(camera.matrixWorldInverse);
  if (options.maxM !== undefined && view.length() > options.maxM) return null;
  const left = insets.left;
  const right = box.width - insets.right;
  const top = insets.top;
  const bottom = box.height - insets.bottom;
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const place = out ?? { x: 0, y: 0, edge: false, angle: 0 };
  // The camera looks down its -z: a point at or behind its plane has no place on the screen.
  const behind = view.z > -1e-3;
  let dx: number;
  let dy: number;
  if (!behind) {
    ndc.copy(view).applyMatrix4(camera.projectionMatrix);
    const x = ((ndc.x + 1) / 2) * box.width;
    const y = ((1 - ndc.y) / 2) * box.height;
    const inside = options.edge
      ? x >= left && x <= right && y >= top && y <= bottom
      : x >= 0 && x <= box.width && y >= 0 && y <= box.height;
    if (inside) {
      place.x = x;
      place.y = y;
      place.edge = false;
      place.angle = Math.atan2(y - cy, x - cx);
      return place;
    }
    dx = x - cx;
    dy = y - cy;
  } else {
    // Behind: the side it lies on in the camera's frame, in the lower half ("turn round").
    dx = view.x;
    dy = Math.abs(view.y);
    if (Math.hypot(dx, dy) < 1e-6) dy = 1;
  }
  if (!options.edge) return null;
  const hx = (right - left) / 2;
  const hy = (bottom - top) / 2;
  const t = Math.min(
    Math.abs(dx) > 1e-9 ? hx / Math.abs(dx) : Infinity,
    Math.abs(dy) > 1e-9 ? hy / Math.abs(dy) : Infinity,
  );
  place.x = cx + dx * t;
  place.y = cy + dy * t;
  place.edge = true;
  place.angle = Math.atan2(dy, dx);
  return place;
}

/** v within [lo, hi]; the middle of both when they cross. */
function clampTo(v: number, lo: number, hi: number): number {
  return lo > hi ? (lo + hi) / 2 : Math.min(Math.max(v, lo), hi);
}

/**
 * Keep a placed tag's whole body inside the insets: a free tag stands on its point (body above
 * it), an edge tag centres on it. halfW and tall are the body's half width and height, pixels.
 */
export function fitTag(
  place: AnchorPlace,
  halfW: number,
  tall: number,
  box: { readonly width: number; readonly height: number },
  insets: AnchorInsets,
): AnchorPlace {
  const bottom = box.height - insets.bottom;
  place.x = clampTo(place.x, insets.left + halfW, box.width - insets.right - halfW);
  place.y = place.edge
    ? clampTo(place.y, insets.top + tall / 2, bottom - tall / 2)
    : clampTo(place.y, insets.top + tall, bottom);
  return place;
}

/** How far an edge tag's arrow sits from its centre along `angle`: just past the body, pixels. */
export function arrowReach(angle: number, halfW: number, halfH: number): number {
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));
  // Where the ray leaves the body's box, plus a gap.
  const t = Math.min(c > 1e-6 ? halfW / c : Infinity, s > 1e-6 ? halfH / s : Infinity);
  return t + 6;
}

/** One tag of the layer. */
export interface AnchorTag {
  /** The tag's element: put its content in `body`. */
  readonly el: HTMLElement;
  readonly body: HTMLElement;
  /**
   * Stand over this point at this opacity (0..1) from the next update; null hides it. The
   * layer reads the point each update: a caller may pass one object and move it.
   */
  set(point: AnchorPoint | null, opacity?: number): void;
  /** Whether the last update showed it. */
  shown(): boolean;
  remove(): void;
}

/** The layer of screen anchors in the HUD. */
export interface AnchorLayer {
  readonly root: HTMLElement;
  /** A new tag with this class name, e.g. "anchor-goal". */
  tag(className: string, options?: AnchorOptions): AnchorTag;
  /** Place every tag for the camera; call once a frame after the camera moved. */
  update(camera: Camera): void;
  dispose(): void;
}

interface TagState {
  tag: AnchorTag;
  options: AnchorOptions;
  point: AnchorPoint | null;
  opacity: number;
  visible: boolean;
  /** The body's cached half width and height, pixels; measured when shown or resized. */
  halfW: number;
  tall: number;
  /** Whether the size must be measured before placing (no ResizeObserver, or just shown). */
  measure: boolean;
}

/** Make the layer inside the HUD container (it hides with the HUD). */
export function createAnchorLayer(container: HTMLElement): AnchorLayer {
  const root = document.createElement('div');
  root.className = 'anchor-layer';
  root.setAttribute('aria-hidden', 'true');
  container.prepend(root);
  const tags = new Set<TagState>();
  const byBody = new Map<Element, TagState>();
  const observe = typeof ResizeObserver === 'function';
  // Sizes are read only when they change: never a layout read between the per-tag writes.
  const sizes = observe
    ? new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (entry.target === keepOut || entry.target === task) {
            keepOutDirty = true;
            continue;
          }
          const state = byBody.get(entry.target);
          const size = entry.borderBoxSize?.[0];
          if (!state) continue;
          if (size) {
            state.halfW = size.inlineSize / 2;
            state.tall = size.blockSize;
          } else {
            state.measure = true;
          }
        }
      })
    : null;
  let task: Element | null = null;
  let taskHeight = 0;
  let keepOut: Element | null = null;
  let keepOutDirty = true;
  let keepOutBottom = 0;
  let boxW = 0;
  let boxH = 0;
  let insets = insetsFor(0, 0);
  const box = { width: 0, height: 0 };
  const place: AnchorPlace = { x: 0, y: 0, edge: false, angle: 0 };

  function hide(state: TagState): void {
    if (!state.visible) return;
    state.visible = false;
    state.tag.el.hidden = true;
  }

  /** The bottom of the HUD's top-left stack, pixels from the container's top; 0 if none. */
  function measureKeepOut(): number {
    if (!keepOut) {
      keepOut = container.querySelector(KEEP_OUT_SELECTOR);
      if (keepOut) sizes?.observe(keepOut);
    }
    if (!keepOut) return 0;
    const rect = keepOut.getBoundingClientRect();
    if (rect.height <= 0) return 0;
    return rect.bottom - container.getBoundingClientRect().top;
  }

  return {
    root,
    tag(className: string, options: AnchorOptions = {}): AnchorTag {
      const el = document.createElement('div');
      el.className = `anchor ${className}`;
      el.hidden = true;
      const body = document.createElement('div');
      body.className = 'anchor-body';
      const arrow = document.createElement('div');
      arrow.className = 'anchor-arrow';
      el.append(body, arrow);
      root.append(el);
      const state: TagState = {
        tag: {
          el,
          body,
          set(point, opacity = 1): void {
            state.point = point;
            state.opacity = Math.min(Math.max(opacity, 0), 1);
            if (!point || state.opacity <= 0.01) hide(state);
          },
          shown: () => state.visible,
          remove(): void {
            tags.delete(state);
            byBody.delete(body);
            sizes?.unobserve(body);
            el.remove();
          },
        },
        options,
        point: null,
        opacity: 0,
        visible: false,
        halfW: 0,
        tall: 0,
        measure: true,
      };
      tags.add(state);
      byBody.set(body, state);
      sizes?.observe(body);
      return state.tag;
    },
    update(camera: Camera): void {
      if (tags.size === 0) return;
      // Reads first: the box, then the top-left stack when it changed.
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width === 0 || height === 0) {
        for (const state of tags) hide(state);
        return;
      }
      const resized = width !== boxW || height !== boxH;
      if (resized || keepOutDirty || !sizes) {
        keepOutDirty = false;
        const bottom = measureKeepOut();
        if (!task) {
          task = container.querySelector('.hud-bottom');
          if (task) sizes?.observe(task);
        }
        const stack = task?.getBoundingClientRect().height ?? 0;
        if (resized || bottom !== keepOutBottom || stack !== taskHeight) {
          taskHeight = stack;
          boxW = box.width = width;
          boxH = box.height = height;
          keepOutBottom = bottom;
          const base = insetsFor(width, height, ANCHOR_INSETS, bottom);
          // Leave room for the task, key prompt and dialogue as they wrap.
          insets = { ...base, bottom: Math.max(base.bottom, Math.min(height * 0.45, stack + 34)) };
        }
      }
      camera.updateMatrixWorld();
      for (const state of tags) {
        if (!state.point || state.opacity <= 0.01) {
          hide(state);
          continue;
        }
        if (!projectAnchor(state.point, camera, box, state.options, insets, place)) {
          hide(state);
          continue;
        }
        const { el, body } = state.tag;
        if (!state.visible) {
          el.hidden = false;
          state.visible = true;
          state.measure = true;
        }
        if (state.measure || !sizes) {
          // Once when shown (or every frame without a ResizeObserver): the observer keeps it.
          state.halfW = body.offsetWidth / 2;
          state.tall = body.offsetHeight;
          state.measure = false;
        }
        fitTag(place, state.halfW, state.tall, box, insets);
        el.classList.toggle('is-edge', place.edge);
        el.style.opacity = state.opacity.toFixed(3);
        el.style.transform = `translate(${place.x.toFixed(1)}px, ${place.y.toFixed(1)}px)`;
        if (place.edge) {
          el.style.setProperty('--anchor-angle', `${place.angle.toFixed(3)}rad`);
          const reach = arrowReach(place.angle, state.halfW, state.tall / 2);
          el.style.setProperty('--anchor-reach', `${reach.toFixed(1)}px`);
        }
      }
    },
    dispose(): void {
      sizes?.disconnect();
      tags.clear();
      byBody.clear();
      root.remove();
    },
  };
}
