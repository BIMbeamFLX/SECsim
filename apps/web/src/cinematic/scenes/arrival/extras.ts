/**
 * Props of the v2 arrival (INTRO.md chapter 7), built beside the v1 props without changing
 * them: the suitcase turns orange (the only saturated thing since the packing panel) and gets
 * a cable end that wags like a tail and the table tennis bat's handle out of the tape (s20,
 * s23); a lone bowler circles the belt, unclaimed (s20); the cardboard sign on the easel that
 * nobody holds carries the player's seal, no name (s22); a small box on the antenna crate shows
 * the node gag [F].
 */
import {
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  type Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three';
import { type Art2dKey, withArt2d } from '../../../art2d';
import { RING_NOTCHES, type SealGlyph, sealGlyph } from '../../engine/glyph';
import { lineText } from '../../script/text';
import { hatGeometry } from '../office/grey';
import type { Kit } from './kit';
import { SUITCASE, type Suitcase } from './props';

/** Colour of the suitcase shell in v1 and the orange it becomes. */
export const SUITCASE_BLUE = 0x4f6f8f;
export const SUITCASE_ORANGE = 0xd8742a;
/** Ink of the player's seal (the purple of Nostr in INTRO.md section 6.2). */
const SEAL_PURPLE = '#7a3ee0';

/** The dressed suitcase: its wagging cable end. */
export interface DressedSuitcase {
  /** Wag the cable tail at a time in seconds (amplitude 0 holds it still). */
  wag(t: number, amplitude?: number): void;
}

/**
 * Turn the shell orange, add a cable end that sticks out like a tail and the handle of the
 * table tennis bat out of the tape. Returns the tail's animation.
 */
export function dressSuitcase(kit: Kit, suitcase: Suitcase): DressedSuitcase {
  suitcase.object.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as MeshStandardMaterial;
    if (material.color?.getHex() === SUITCASE_BLUE) material.color.setHex(SUITCASE_ORANGE);
  });
  const { width, height, depth } = SUITCASE;
  const tail = new Group();
  tail.name = 'suitcase-cable-tail';
  tail.position.set(width / 2, height * 0.36, depth * 0.1);
  suitcase.object.add(tail);
  const curve = new CatmullRomCurve3([
    new Vector3(0, 0, 0),
    new Vector3(0.06, 0.02, 0.01),
    new Vector3(0.12, 0.07, 0.03),
    new Vector3(0.15, 0.13, 0.02),
  ]);
  const black = kit.material({ color: 0x141414, roughness: 0.5 });
  kit.mesh(tail, new TubeGeometry(curve, 16, 0.006, 6, false), black);
  kit.mesh(tail, new CylinderGeometry(0.011, 0.011, 0.03, 8), black, 0.15, 0.14, 0.02)
    .rotation.z = -0.3;
  const bat = new Group();
  bat.name = 'suitcase-bat-handle';
  bat.position.set(-width * 0.22, height + 0.005, 0);
  bat.rotation.z = 0.35;
  suitcase.object.add(bat);
  kit.mesh(bat, new CylinderGeometry(0.014, 0.016, 0.11, 10),
    kit.material({ color: 0xb98a55, roughness: 0.7 }), 0, 0.05, 0);
  kit.mesh(bat, new CylinderGeometry(0.075, 0.075, 0.012, 20).rotateX(Math.PI / 2),
    kit.material({ color: 0xc0392b, roughness: 0.6 }), 0, 0.15, 0);
  return {
    wag(t: number, amplitude = 1): void {
      tail.rotation.set(0, 0.35 * amplitude * Math.sin(t * 7), 0.2 * amplitude * Math.sin(t * 5));
    },
  };
}

/** A bowler alone, the size of the Grey Gentlemen's, grey and unlit. */
export function createBeltBowler(kit: Kit): Mesh {
  const material = kit.material({ color: 0xffffff, vertexColors: true, roughness: 0.85 });
  const mesh = kit.mesh(new Group(), hatGeometry(), material);
  mesh.removeFromParent();
  mesh.name = 'belt-bowler';
  mesh.visible = false;
  return mesh;
}

/** Paint a seal glyph on a 2D canvas, the same picture as sealSvg (viewBox scaled to r). */
export function paintSeal(
  g: CanvasRenderingContext2D,
  glyph: SealGlyph,
  ink: string,
  cx: number,
  cy: number,
  r: number,
): void {
  const k = r / 50;
  g.save();
  g.translate(cx - 50 * k, cy - 50 * k);
  g.scale(k, k);
  g.strokeStyle = ink;
  g.fillStyle = ink;
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(50, 50, 46, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(50, 50, 35, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 4;
  glyph.ring.forEach((on, i) => {
    if (!on) return;
    const a = (i / RING_NOTCHES) * Math.PI * 2;
    g.beginPath();
    g.moveTo(50 + Math.sin(a) * 37.5, 50 - Math.cos(a) * 37.5);
    g.lineTo(50 + Math.sin(a) * 43, 50 - Math.cos(a) * 43);
    g.stroke();
  });
  const cell = 9;
  const x0 = 50 - (cell * 5) / 2;
  glyph.cells.forEach((row, rr) =>
    row.forEach((on, c) => {
      if (on) g.fillRect(x0 + c * cell, x0 + rr * cell, cell - 1, cell - 1);
    }),
  );
  g.restore();
}

/** The cardboard sign on the easel: the player's seal in purple, no name; redrawn on a change. */
export interface SealSign {
  readonly mesh: Mesh;
  /** Draw the seal of a seed (the player's from SEAL!, or the default after a skip). */
  setSeal(seed: string): void;
}

/** The painted cardboard of the sign (ORDERS-b4.md `b4-ar-cardboard`), its centre empty. */
export const SEAL_SIGN_ART = 'airport-cardboard-sheet' satisfies Art2dKey;

/** Build the sign, 0.5 x 0.36 m, facing +z. */
export function createSealSign(kit: Kit): SealSign {
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  let texture: CanvasTexture | null = null;
  if (canvas) {
    canvas.width = 384;
    canvas.height = 276;
    texture = kit.track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
  }
  const material = kit.material({
    color: texture ? 0xffffff : 0xc9a777,
    map: texture,
    roughness: 0.95,
    side: DoubleSide,
  });
  const mesh = kit.mesh(new Group(), new PlaneGeometry(0.5, 0.36), material);
  mesh.removeFromParent();
  mesh.name = 'gigi-seal-sign';
  mesh.visible = false;
  let drawn = '';
  let cardboard: CanvasImageSource | null = null;
  /** The cardboard (painted, or the code's plain card) and the purple seal in its centre. */
  const paint = (): void => {
    const g = canvas?.getContext('2d');
    if (!canvas || !texture || !g || drawn === '') return;
    if (cardboard) {
      g.drawImage(cardboard, 0, 0, canvas.width, canvas.height);
    } else {
      g.fillStyle = '#c9a777';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.strokeStyle = 'rgba(90, 60, 30, 0.35)';
      g.lineWidth = 10;
      g.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
    }
    paintSeal(g, sealGlyph(drawn), SEAL_PURPLE, canvas.width / 2, canvas.height / 2, 104);
    texture.needsUpdate = true;
  };
  if (canvas) {
    void withArt2d(SEAL_SIGN_ART, (_url, image) => {
      cardboard = image;
      paint();
    });
  }
  return {
    mesh,
    setSeal(seed: string): void {
      if (!canvas || !texture || seed === drawn) return;
      drawn = seed;
      paint();
    },
  };
}

/** The small box on the antenna crate whose display says the node is 87 % synced [F]. */
export function createNodeBox(kit: Kit): Group {
  const group = new Group();
  group.name = 'trailer-node-box';
  const body = kit.material({ color: 0xe8e6e0, roughness: 0.5 });
  // A four-sided cylinder turned by 45 degrees is a box with its faces on the axes.
  const shell = kit.mesh(group, new CylinderGeometry(0.11, 0.11, 0.16, 4, 1), body, 0, 0.08, 0);
  shell.rotation.y = Math.PI / 4;
  const screen = kit.canvas(256, 96, (g) => {
    g.fillStyle = '#10261a';
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#7ef29a';
    g.font = '700 30px ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(lineText('arrival.s22.node'), 128, 50, 240);
  });
  const display = kit.mesh(group, new PlaneGeometry(0.15, 0.056),
    kit.material({ color: 0xffffff, map: screen, emissive: 0x2a8a45, emissiveIntensity: 0.4 }),
    0, 0.09, 0.079);
  display.castShadow = false;
  return group;
}
