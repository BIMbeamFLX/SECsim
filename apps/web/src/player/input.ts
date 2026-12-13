import { consumePadAnalog } from './gamepad';

/** Movement intent in camera space plus accumulated look and zoom deltas. */
export interface InputState {
  /** Strafe axis: -1 = left, 1 = right. */
  moveX: number;
  /** Forward axis: -1 = backwards, 1 = forwards. */
  moveY: number;
  sprint: boolean;
  /** Look delta in pixels since the last consume(). */
  lookX: number;
  lookY: number;
  /** Zoom steps since the last consume(): positive = zoom out. */
  zoom: number;
  /** True if the interact key (E or F) went down since the last consume(). */
  interact: boolean;
}

/** Keyboard and pointer input bound to one canvas. */
export interface Input {
  /** Read the current state and reset the accumulated deltas. */
  consume(): InputState;
  dispose(): void;
}

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

const INTERACT_KEYS = new Set(['KeyE', 'KeyF']);

/**
 * Attach input handling: WASD/arrows, Shift, E/F, drag or pointer lock (L), wheel. canLock
 * says whether L may lock the pointer now (not behind an open menu).
 */
export function createInput(canvas: HTMLCanvasElement, canLock?: () => boolean): Input {
  const pressed = new Set<string>();
  let lookX = 0;
  let lookY = 0;
  let zoom = 0;
  let dragging = false;
  let interact = false;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code in MOVE_KEYS) event.preventDefault();
    if (event.code === 'KeyL' && !event.repeat) {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      else if (!canLock || canLock()) void canvas.requestPointerLock();
    }
    if (INTERACT_KEYS.has(event.code) && !event.repeat) interact = true;
    pressed.add(event.code);
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    pressed.delete(event.code);
  };
  const onBlur = (): void => {
    pressed.clear();
    dragging = false;
  };
  const onPointerDown = (event: PointerEvent): void => {
    dragging = true;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  };
  const onPointerUp = (event: PointerEvent): void => {
    dragging = false;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.style.cursor = '';
  };
  const onPointerMove = (event: PointerEvent): void => {
    if (!dragging && document.pointerLockElement !== canvas) return;
    lookX += event.movementX;
    lookY += event.movementY;
  };
  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    zoom += Math.sign(event.deltaY);
  };
  const onContextMenu = (event: Event): void => event.preventDefault();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    consume(): InputState {
      let moveX = 0;
      let moveY = 0;
      for (const code of pressed) {
        const axis = MOVE_KEYS[code];
        if (!axis) continue;
        moveX += axis[0];
        moveY += axis[1];
      }
      // A controller's left stick steers by degrees; its keys (gamepad.ts) set the direction.
      const pad = consumePadAnalog();
      const analog = pad.moveX !== 0 || pad.moveY !== 0;
      const state: InputState = {
        moveX: analog ? pad.moveX : Math.sign(moveX),
        moveY: analog ? pad.moveY : Math.sign(moveY),
        sprint: pressed.has('ShiftLeft') || pressed.has('ShiftRight'),
        lookX: lookX + pad.lookX,
        lookY: lookY + pad.lookY,
        zoom: zoom + pad.zoom,
        interact,
      };
      interact = false;
      lookX = 0;
      lookY = 0;
      zoom = 0;
      return state;
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
