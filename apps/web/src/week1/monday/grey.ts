/**
 * The grey gentleman at Monday's barbecue (docs/W1-DEMO-SPEC.md 3.5): a man in grey 6 m from
 * Franchovy's grill table, a camera at his chest. Franchovy's beat "slip" runs the action
 * "photo", so the moment is the beat's, not a timer's: a white flash of 0.12 s and the sound
 * word CLICK, then he turns, walks off to the alley and fades out at its mouth, as grey
 * gentlemen do in Momo when their time runs out. The flyer's toast is the barbecue's (bbq.ts).
 * No dialogue: he never says a word.
 *
 * Built in code from the office's Grey Gentleman (cinematic/scenes/office/grey.ts, after Ende's
 * Momo: faceless, coat, bowler, briefcase), with a camera added: one mesh, vertex colours.
 * The flash and the word are HUD elements; without a document (tests) only the figure moves.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  type Scene,
} from 'three';
import { standingGeometry } from '../../cinematic/scenes/office/grey';
import { merge } from '../../cinematic/scenes/office/kit';
import { STAGE, STAGE_SPOTS } from '../../world/stage/data';

/** Timing and pace of the photograph, seconds and metres. */
export const GREY = {
  /** The white flash. */
  flashS: 0.12,
  /** The word CLICK stays this long, its last third fading. */
  wordS: 0.9,
  /** He lowers the camera and turns away this long after the flash. */
  turnS: 0.7,
  /** Walking pace, m/s. */
  paceMps: 1.5,
  /** Over his last metres to the alley he fades out. */
  fadeM: 3,
  /** Bob of his walk: height, metres, and steps per second. */
  bobM: 0.035,
  stepsPerS: 1.9,
} as const;

/** Where he is in the scene. */
export type GreyState = 'hidden' | 'waiting' | 'leaving' | 'gone';

/** The grey gentleman of the barbecue. */
export interface GreyGentleman {
  readonly state: GreyState;
  /** Stand him at his spot, shown; nothing once he has left. */
  show(): void;
  /** The photograph: the flash, CLICK, then he leaves. Nothing unless he waits at his spot. */
  photo(): boolean;
  /** Take him out of the scene; he comes back on show() unless he has left. */
  hide(): void;
  update(dt: number): void;
  dispose(): void;
}

/** Paint every vertex of a geometry one colour (the office figure's vertex colours). */
function tinted(geometry: BufferGeometry, hex: number): BufferGeometry {
  const c = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) colours.set([c.r, c.g, c.b], i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

/** The office figure with a camera at his chest, facing +z, feet on y = 0. */
function figureGeometry(): BufferGeometry {
  const body = new BoxGeometry(0.16, 0.1, 0.07);
  body.translate(0, 1.2, 0.2);
  const lens = new CylinderGeometry(0.034, 0.038, 0.07, 12);
  lens.rotateX(Math.PI / 2);
  lens.translate(0, 1.2, 0.27);
  const strap = new BoxGeometry(0.2, 0.012, 0.012);
  strap.rotateZ(0.9);
  strap.translate(0.05, 1.33, 0.13);
  return merge([standingGeometry(), tinted(body, 0x1d1e20), tinted(lens, 0x2b2c2f),
    tinted(strap, 0x26272a)]);
}

/** The legs of his way out: from his spot along STAGE_SPOTS.greyWay. */
const LEGS = STAGE_SPOTS.greyWay.map((to, i) => {
  const from = i === 0 ? STAGE_SPOTS.grey : STAGE_SPOTS.greyWay[i - 1];
  return { from, to, m: Math.hypot(to.x - from.x, to.z - from.z) };
});

/** Metres from his spot to the mouth of the alley, where he is gone. */
export const GREY_WAY_M = LEGS.reduce((sum, leg) => sum + leg.m, 0);

/** Where he is after walking this far along his way out; at its end once past it. */
export function leavePoint(walkedM: number): { x: number; z: number; facing: number } {
  let left = Math.max(walkedM, 0);
  for (const { from, to, m } of LEGS) {
    const facing = Math.atan2(to.x - from.x, to.z - from.z);
    if (left <= m) {
      const t = left / m;
      return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t, facing };
    }
    left -= m;
  }
  const last = LEGS[LEGS.length - 1];
  return { ...last.to, facing: Math.atan2(last.to.x - last.from.x, last.to.z - last.from.z) };
}

/** A HUD element over the whole view, or null without a document. */
function overlay(container: HTMLElement, css: string, text = ''): HTMLDivElement | null {
  if (typeof document === 'undefined' || typeof container.append !== 'function') return null;
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;pointer-events:none;opacity:0;${css}`;
  el.textContent = text;
  el.hidden = true;
  container.append(el);
  return el;
}

/** Build the grey gentleman; he joins the scene on show(). He stays on the deck. */
export function createGreyGentleman(scene: Scene, container: HTMLElement): GreyGentleman {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const mesh = new Mesh(figureGeometry(), material);
  mesh.name = 'stage:grey-gentleman';
  mesh.castShadow = true;
  const flash = overlay(container, 'inset:0;background:#fff;z-index:30');
  const word = overlay(
    container,
    'left:50%;top:36%;transform:translate(-50%,-50%) rotate(-7deg);z-index:31;' +
      'font-family:var(--ui-font-display);font-weight:700;font-size:min(14vw,96px);' +
      'letter-spacing:0.06em;color:#f6f4ef;-webkit-text-stroke:3px #17181a;' +
      'text-shadow:0 4px 0 rgb(0 0 0 / 45%)',
    'CLICK',
  );
  let state: GreyState = 'hidden';
  let left = false;
  /** Seconds since the flash; Infinity before it. */
  let sinceFlashS = Number.POSITIVE_INFINITY;
  let walkedM = 0;

  function place(x: number, z: number, facing: number, lift = 0): void {
    mesh.position.set(x, STAGE.deckY + lift, z);
    mesh.rotation.set(0, facing, 0);
  }

  function setOverlay(el: HTMLDivElement | null, opacity: number): void {
    if (!el) return;
    el.hidden = opacity <= 0;
    el.style.opacity = String(Math.max(0, Math.min(opacity, 1)));
  }

  return {
    get state(): GreyState {
      return state;
    },
    show(): void {
      if (left || state !== 'hidden') return;
      const spot = STAGE_SPOTS.grey;
      place(spot.x, spot.z, spot.facing);
      scene.add(mesh);
      state = 'waiting';
    },
    photo(): boolean {
      if (state !== 'waiting') return false;
      sinceFlashS = 0;
      walkedM = 0;
      left = true;
      state = 'leaving';
      // Transparent from here on, so the fade at the end needs no shader switch.
      material.transparent = true;
      material.needsUpdate = true;
      setOverlay(flash, 0.92);
      setOverlay(word, 1);
      return true;
    },
    hide(): void {
      scene.remove(mesh);
      if (state === 'waiting') state = 'hidden';
      else if (state === 'leaving') state = 'gone';
      setOverlay(flash, 0);
      setOverlay(word, 0);
    },
    update(dt: number): void {
      if (!Number.isFinite(sinceFlashS)) return;
      sinceFlashS += Math.max(dt, 0);
      const t = sinceFlashS;
      setOverlay(flash, t < GREY.flashS ? 0.92 * (1 - t / GREY.flashS) : 0);
      // Full, then fading over its last third.
      setOverlay(word, (GREY.wordS - t) / (GREY.wordS / 3));
      if (state === 'leaving' && t >= GREY.turnS) {
        walkedM += GREY.paceMps * Math.max(dt, 0);
        if (walkedM >= GREY_WAY_M) {
          scene.remove(mesh);
          state = 'gone';
        } else {
          const at = leavePoint(walkedM);
          const step = Math.sin(Math.PI * GREY.stepsPerS * (t - GREY.turnS));
          place(at.x, at.z, at.facing, Math.abs(step) * GREY.bobM);
          material.opacity = Math.min(1, (GREY_WAY_M - walkedM) / GREY.fadeM);
        }
      }
      // Gone and the word faded: nothing more to do.
      if (state !== 'leaving' && t >= GREY.wordS) sinceFlashS = Number.POSITIVE_INFINITY;
    },
    dispose(): void {
      scene.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
      flash?.remove();
      word?.remove();
    },
  };
}
