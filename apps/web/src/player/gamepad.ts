/**
 * Controller support. A pad's buttons press the same keys the keyboard does (synthetic key
 * events on the window), so every screen that listens for a key works with a controller
 * without knowing about it. The sticks add what keys cannot: analog steering, camera look
 * and zoom, read by player/input.ts each frame. In a dialog the d-pad moves the focus and A
 * presses the focused button.
 */

/** One key a pad button stands for. */
export interface PadKey {
  readonly key: string;
  readonly code: string;
}

/** Buttons and axes of a pad in the W3C "standard" layout; button values 0 to 1. */
export interface PadSnapshot {
  readonly buttons: readonly number[];
  readonly axes: readonly number[];
}

/** What the sticks add on top of the keys, per frame. */
export interface PadAnalog {
  /** Left stick, -1 to 1; 0 inside the dead zone. Y is 1 for forwards. */
  moveX: number;
  moveY: number;
  /** Look delta in pixels, like a mouse drag. */
  lookX: number;
  lookY: number;
  /** Whole zoom steps: positive = zoom out. */
  zoom: number;
}

/** Result of one pad frame. */
export interface PadStep {
  readonly held: ReadonlySet<string>;
  readonly down: readonly PadKey[];
  readonly up: readonly PadKey[];
  readonly analog: PadAnalog;
  /** Left over zoom fraction, to pass into the next step. */
  readonly zoomRest: number;
}

const K = (key: string, code: string): PadKey => ({ key, code });

/** Standard-layout button index to key. A = interact, B = back, X = talk, Y = Space. */
export const PAD_BUTTONS: Readonly<Record<number, PadKey>> = {
  0: K('e', 'KeyE'),
  1: K('Escape', 'Escape'),
  2: K('t', 'KeyT'),
  3: K(' ', 'Space'),
  4: K('1', 'Digit1'),
  5: K('2', 'Digit2'),
  7: K('Shift', 'ShiftLeft'),
  8: K('m', 'KeyM'),
  9: K('Escape', 'Escape'),
  10: K('j', 'KeyJ'),
  11: K('3', 'Digit3'),
  12: K('ArrowUp', 'ArrowUp'),
  13: K('ArrowDown', 'ArrowDown'),
  14: K('ArrowLeft', 'ArrowLeft'),
  15: K('ArrowRight', 'ArrowRight'),
};

/** Left trigger: while held, the right stick zooms instead of looking. */
export const ZOOM_MODIFIER_BUTTON = 6;

const STICK_KEYS = {
  up: K('w', 'KeyW'),
  down: K('s', 'KeyS'),
  left: K('a', 'KeyA'),
  right: K('d', 'KeyD'),
} as const;

const BY_CODE = new Map<string, PadKey>(
  [...Object.values(PAD_BUTTONS), ...Object.values(STICK_KEYS)].map((k) => [k.code, k]),
);

/** Stick travel ignored around the centre. */
export const DEAD_ZONE = 0.18;
/** A stick direction counts as a key press above PRESS and stays pressed down to RELEASE. */
const STICK_PRESS = 0.55;
const STICK_RELEASE = 0.35;
const BUTTON_PRESS = 0.5;
/** Camera turn at full right-stick deflection, in mouse-drag pixels per second. */
export const LOOK_PX_PER_S = 620;
/** Zoom steps per second at full deflection with the left trigger held. */
export const ZOOM_STEPS_PER_S = 9;

/** Stick value with the dead zone cut out and the rest rescaled to 0..1. */
export function deadZone(value: number, zone = DEAD_ZONE): number {
  const size = Math.abs(value);
  if (!(size > zone)) return 0;
  return Math.sign(value) * Math.min(1, (size - zone) / (1 - zone));
}

/** One frame: which keys the pad holds now, which went down or up, and the stick extras. */
export function stepPad(
  prev: ReadonlySet<string>, snap: PadSnapshot, dt: number, zoomRest = 0,
): PadStep {
  const held = new Set<string>();
  for (const [index, key] of Object.entries(PAD_BUTTONS)) {
    if ((snap.buttons[Number(index)] ?? 0) > BUTTON_PRESS) held.add(key.code);
  }
  const lx = snap.axes[0] ?? 0;
  const ly = snap.axes[1] ?? 0;
  const stick = (value: number, key: PadKey): void => {
    if (value > (prev.has(key.code) ? STICK_RELEASE : STICK_PRESS)) held.add(key.code);
  };
  stick(-ly, STICK_KEYS.up);
  stick(ly, STICK_KEYS.down);
  stick(-lx, STICK_KEYS.left);
  stick(lx, STICK_KEYS.right);

  const down: PadKey[] = [];
  const up: PadKey[] = [];
  for (const code of held) if (!prev.has(code)) down.push(BY_CODE.get(code) as PadKey);
  for (const code of prev) if (!held.has(code)) up.push(BY_CODE.get(code) as PadKey);

  const rx = deadZone(snap.axes[2] ?? 0);
  const ry = deadZone(snap.axes[3] ?? 0);
  const zooming = (snap.buttons[ZOOM_MODIFIER_BUTTON] ?? 0) > BUTTON_PRESS;
  // Squared response: fine aim near the centre, full speed at the rim.
  const curve = (v: number): number => v * Math.abs(v);
  let rest = zooming ? zoomRest + ry * ZOOM_STEPS_PER_S * dt : 0;
  const zoom = Math.trunc(rest);
  rest -= zoom;
  return {
    held,
    down,
    up,
    analog: {
      moveX: deadZone(lx),
      moveY: -deadZone(ly) || 0,
      lookX: zooming ? 0 : curve(rx) * LOOK_PX_PER_S * dt,
      lookY: zooming ? 0 : curve(ry) * LOOK_PX_PER_S * dt,
      zoom,
    },
    zoomRest: rest,
  };
}

/** Where a focus move goes in a list of n entries from index i (-1 = nothing focused). */
export function focusStep(index: number, count: number, back: boolean): number {
  if (count <= 0) return -1;
  if (index < 0) return back ? count - 1 : 0;
  return (index + (back ? -1 : 1) + count) % count;
}

const ZERO: PadAnalog = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, zoom: 0 };
const pending: PadAnalog = { ...ZERO };
let connected = false;

/** True while a controller is plugged in and has been used. */
export function padConnected(): boolean {
  return connected;
}

/** Stick input since the last call (look and zoom add up; move is the latest). */
export function consumePadAnalog(): PadAnalog {
  const out = { ...pending };
  pending.lookX = 0;
  pending.lookY = 0;
  pending.zoom = 0;
  return out;
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), '
  + 'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const DIALOGS = '[role="dialog"], dialog[open]';
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const REPEAT_DELAY_S = 0.4;
const REPEAT_EVERY_S = 0.13;

function visible(el: Element): boolean {
  const html = el as HTMLElement;
  if (html.hidden || !html.isConnected) return false;
  const rect = html.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = getComputedStyle(html);
  return style.visibility !== 'hidden' && style.display !== 'none';
}

/** The dialog the controller steers: the focused one, else the last visible one. */
function openDialog(doc: Document): Element | null {
  const own = doc.activeElement?.closest(DIALOGS);
  if (own && visible(own)) return own;
  const all = [...doc.querySelectorAll(DIALOGS)].filter(visible);
  return all[all.length - 1] ?? null;
}

function moveFocus(doc: Document, back: boolean): boolean {
  const dialog = openDialog(doc);
  if (!dialog) return false;
  const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
  const next = focusStep(items.indexOf(doc.activeElement as HTMLElement), items.length, back);
  if (next < 0) return false;
  items[next]?.focus();
  return true;
}

/** A on a focused button, link or checkbox of an open dialog presses it. */
function pressFocused(doc: Document): boolean {
  const el = doc.activeElement;
  if (!(el instanceof HTMLElement) || !el.closest(DIALOGS) || !visible(el)) return false;
  if (!el.matches('button, a[href], input[type="checkbox"], input[type="radio"], [role="button"]')) {
    return false;
  }
  el.click();
  return true;
}

/** Handle of the running controller bridge. */
export interface GamepadBridge {
  dispose(): void;
}

/**
 * Start polling controllers. Call once at boot: the start screen, the intro and every
 * minigame get the pad through the key events.
 */
export function installGamepad(win: Window = window): GamepadBridge {
  const doc = win.document;
  let held: ReadonlySet<string> = new Set();
  let zoomRest = 0;
  let last = performance.now();
  let frame = 0;
  const repeat = new Map<string, number>();
  const clicked = new Set<string>();

  const send = (type: 'keydown' | 'keyup', key: PadKey, isRepeat = false): void => {
    const target = doc.activeElement instanceof HTMLElement ? doc.activeElement : win;
    target.dispatchEvent(new KeyboardEvent(type, {
      key: key.key, code: key.code, bubbles: true, cancelable: true, repeat: isRepeat,
      shiftKey: key.code === 'ShiftLeft' && type === 'keydown',
    }));
  };
  const press = (key: PadKey, isRepeat: boolean): void => {
    if (key.code === 'KeyE' && !isRepeat && pressFocused(doc)) {
      clicked.add(key.code);
      return;
    }
    send('keydown', key, isRepeat);
    // The walking keys always claim the arrows, so an open dialog decides, not the event.
    if (ARROWS.has(key.code)) moveFocus(doc, key.code === 'ArrowUp' || key.code === 'ArrowLeft');
  };
  const releaseAll = (): void => {
    for (const code of held) if (!clicked.delete(code)) send('keyup', BY_CODE.get(code) as PadKey);
    held = new Set();
    repeat.clear();
    Object.assign(pending, ZERO);
  };

  const tick = (): void => {
    frame = win.requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const pad = [...(win.navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
    if (!pad || doc.visibilityState === 'hidden') {
      if (held.size > 0 || connected) releaseAll();
      connected = false;
      return;
    }
    const step = stepPad(held, {
      buttons: pad.buttons.map((b) => b.value), axes: pad.axes,
    }, dt, zoomRest);
    connected = true;
    zoomRest = step.zoomRest;
    held = step.held;
    for (const key of step.up) {
      repeat.delete(key.code);
      if (!clicked.delete(key.code)) send('keyup', key);
    }
    for (const key of step.down) {
      press(key, false);
      if (ARROWS.has(key.code)) repeat.set(key.code, REPEAT_DELAY_S);
    }
    for (const [code, left] of repeat) {
      const rest = left - dt;
      if (rest > 0) repeat.set(code, rest);
      else {
        repeat.set(code, REPEAT_EVERY_S);
        press(BY_CODE.get(code) as PadKey, true);
      }
    }
    pending.moveX = step.analog.moveX;
    pending.moveY = step.analog.moveY;
    pending.lookX += step.analog.lookX;
    pending.lookY += step.analog.lookY;
    pending.zoom += step.analog.zoom;
  };
  frame = win.requestAnimationFrame(tick);

  return {
    dispose(): void {
      win.cancelAnimationFrame(frame);
      releaseAll();
      connected = false;
    },
  };
}
