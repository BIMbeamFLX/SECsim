/**
 * The kick rental at the Lido gate (TECH-WALK section 3, W1-DEMO-SPEC row 9): the parked kicks
 * of RENTAL_ROW as one instanced draw, leaning on their stands, beside the rental's stand (Felix,
 * 2026-12-11: "build a stand in front of it"): a white kiosk with a sea-green band, a wooden
 * counter top, a canopy with an orange and white valance and a warm lamp strip under it, and on
 * the canopy the enamel plate of b6-mw-rental (white, a sea-green band, a kick and a bolt) with
 * the price written in code in its blank field. Until the plate loads, and for good when it
 * fails, the code paints a plain white plate with the band. The rental takes the kick nearest the
 * player out of the row and puts it back on reset. The counter is one fixed box (`solids`); the
 * kicks have no colliders. Draws: kicks 1, kiosk 1, plate 1, lamp 1.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  type CanvasTexture,
  Color,
  Float32BufferAttribute,
  FrontSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Art2dKey } from '../../art2d';
import { KICK } from '../../vehicles/config';
import { KICK_COLORS, kickGeometry, kickMaterial } from '../../vehicles/kick';
import { RENTAL_COUNTER, rentalSpots } from '../../walk/rental';
import { RENTAL_ROW, type RentalRowDef } from '../../walk/walk.data';
import { PRICES } from '../../wallet/prices.data';
import { paintedTexture } from '../painted';
import type { SolidBox } from './solids';

/** The enamel plate of the rental (ORDERS-b6, VERDICTS-b6.md:34). */
export const RENTAL_ART: Art2dKey = 'world-kick-rental';

/** Canvas of the plate, pixels: the 2:1 of the 0.8 x 0.4 m board, as the taxi rank's. */
export const RENTAL_CANVAS = { width: 256, height: 128 } as const;

/** What the plate says: the price, and the joke under it. */
export const RENTAL_SIGN = {
  price: `${PRICES.eScooter.value} sats`,
  note: 'NO FORMS',
} as const;

/** The plate on the canopy, metres: its size and its middle above the ground. */
const BOARD = { widthM: 0.8, heightM: 0.4, atM: 2.6 } as const;
/** Each face stands this far off the plate's middle, so the two never fight. */
const FACE_OUT_M = 0.012;

/**
 * The kiosk, metres, in its own frame (x across, z out of the counter's front): the counter
 * (RENTAL_COUNTER), the canopy over it at CANOPY.atM, the valance hanging from its front edge.
 */
export const STAND = {
  canopy: { widthM: 1.8, depthM: 1.2, atM: 2.3, outM: 0.15 },
  valanceM: 0.22,
  stripes: 6,
  colors: { body: KICK_COLORS.white, band: KICK_COLORS.green, wood: 0x7a4e2c, post: 0x2b2d31,
    orange: 0xf7931a },
  /** The warm strip under the canopy's front: readable at night without a real light. */
  lamp: { color: 0xffd9a0, intensity: 1.6 },
} as const;

/** A box of the kiosk in one colour, moved into place. */
function block(
  size: [number, number, number],
  at: [number, number, number],
  color: number,
): BufferGeometry {
  const geometry = new BoxGeometry(...size).translate(...at);
  const c = new Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) colors.set([c.r, c.g, c.b], i * 3);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

/** The kiosk's boxes in its own frame, one geometry: counter, band, top, posts, canopy, valance. */
export function standGeometry(): BufferGeometry {
  const { halfWidthM: hw, halfDepthM: hd, topM } = RENTAL_COUNTER;
  const { canopy, valanceM, stripes, colors: C } = STAND;
  const postX = hw - 0.04;
  const front = canopy.outM + canopy.depthM / 2;
  const parts = [
    block([hw * 2, topM - 0.05, hd * 2], [0, (topM - 0.05) / 2, 0], C.body),
    block([hw * 2 + 0.02, 0.12, hd * 2 + 0.02], [0, 0.72, 0], C.band),
    block([hw * 2 + 0.1, 0.05, hd * 2 + 0.1], [0, topM - 0.025, 0.03], C.wood),
    // A sats sticker on the counter's front, right of the middle.
    block([0.2, 0.2, 0.01], [0.38, 0.42, hd + 0.006], C.orange),
  ];
  for (const x of [-postX, postX]) {
    const rise = canopy.atM - topM;
    parts.push(block([0.07, canopy.atM, 0.07], [x, canopy.atM / 2, -hd + 0.04], C.post));
    parts.push(block([0.06, rise, 0.06], [x, (canopy.atM + topM) / 2, hd - 0.05], C.post));
  }
  const roof: [number, number, number] = [canopy.widthM, 0.06, canopy.depthM];
  parts.push(block(roof, [0, canopy.atM + 0.03, canopy.outM], C.body));
  const stripe = canopy.widthM / stripes;
  for (let i = 0; i < stripes; i += 1) {
    const x = -canopy.widthM / 2 + stripe * (i + 0.5);
    parts.push(block([stripe, valanceM, 0.02], [x, canopy.atM - valanceM / 2, front],
      i % 2 === 0 ? C.orange : C.body));
  }
  for (const x of [-canopy.widthM / 2, canopy.widthM / 2]) {
    const side: [number, number, number] = [0.02, valanceM, canopy.depthM];
    parts.push(block(side, [x, canopy.atM - valanceM / 2, canopy.outM], C.orange));
  }
  const geometry = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The counter's fixed box on the ground at height groundY. */
export function standSolid(row: RentalRowDef, groundY: number): SolidBox {
  const { halfWidthM, halfDepthM, topM } = RENTAL_COUNTER;
  return {
    centre: [row.stand.x, groundY + topM / 2, row.stand.z],
    half: [halfWidthM, topM / 2, halfDepthM],
    yaw: row.stand.yaw,
  };
}

/**
 * Paint the plate: the enamel picture with the price in its blank right field, or, until it
 * loads and when it fails, a white plate with the green band and the same words.
 */
export function paintRentalSign(
  g: CanvasRenderingContext2D,
  image: CanvasImageSource | null,
): void {
  const { width: w, height: h } = RENTAL_CANVAS;
  if (image) {
    g.drawImage(image, 0, 0, w, h);
  } else {
    g.fillStyle = '#f2f0ea';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a9d8f';
    g.fillRect(0, h * 0.84, w, h * 0.1);
  }
  // The field right of the pictogram: the right 65 % of the plate.
  const cx = w * 0.66;
  g.fillStyle = '#1d1e21';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${Math.round(h * 0.34)}px system-ui, sans-serif`;
  g.fillText(RENTAL_SIGN.price, cx, h * 0.38, w * 0.6);
  g.font = `bold ${Math.round(h * 0.15)}px system-ui, sans-serif`;
  g.fillText(RENTAL_SIGN.note, cx, h * 0.64, w * 0.6);
}

/** The rental at the gate. */
export interface RentalRow {
  readonly object: Group;
  /** Kicks still parked. */
  parked(): number;
  /** Distance from (x, z) to the nearest parked kick, metres; Infinity when none is left. */
  nearestM(x: number, z: number): number;
  /** Take the parked kick nearest (x, z) out of the row; false when none is left. */
  take(x: number, z: number): boolean;
  /** Every kick back in the row. */
  reset(): void;
  /** The counter's fixed box: install it with installSolids, out of the camera's rays. */
  readonly solids: readonly SolidBox[];
  dispose(): void;
}

/** The rental row on the ground of heightAt; add `object` to the scene. */
export function createRentalRow(
  heightAt: (x: number, z: number) => number,
  row: RentalRowDef = RENTAL_ROW,
): RentalRow {
  const object = new Group();
  object.name = 'walk:rental';
  const spots = rentalSpots(row);
  let parked = spots.map((_, i) => i);

  const geometry = kickGeometry();
  const material = kickMaterial();
  const kicks = new InstancedMesh(geometry, material, spots.length);
  kicks.name = 'walk:rental-kicks';
  kicks.castShadow = true;
  kicks.receiveShadow = true;
  object.add(kicks);
  const place = new Object3D();
  place.rotation.order = 'YXZ';
  const matrix = new Matrix4();
  /** Write the parked kicks into the instances: each leans on its stand, a little askew. */
  const draw = (): void => {
    parked.forEach((index, slot) => {
      const spot = spots[index];
      place.position.set(spot.x, heightAt(spot.x, spot.z), spot.z);
      place.rotation.set(0, row.yaw + (index % 2 === 0 ? 0.04 : -0.05), KICK.park.leanRad);
      place.updateMatrix();
      kicks.setMatrixAt(slot, matrix.copy(place.matrix));
    });
    kicks.count = parked.length;
    kicks.instanceMatrix.needsUpdate = true;
    kicks.computeBoundingSphere();
  };
  draw();

  const { stand } = row;
  const ground = heightAt(stand.x, stand.z);
  const standMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const standGeo = standGeometry();
  const kiosk = new Mesh(standGeo, standMaterial);
  kiosk.name = 'walk:rental-stand';
  kiosk.position.set(stand.x, ground, stand.z);
  kiosk.rotation.y = stand.yaw;
  kiosk.castShadow = true;
  kiosk.receiveShadow = true;
  object.add(kiosk);

  const { canopy, lamp } = STAND;
  const front = canopy.outM + canopy.depthM / 2;
  const lampGeometry = new BoxGeometry(canopy.widthM - 0.3, 0.03, 0.05);
  const lampMaterial = new MeshStandardMaterial({
    color: lamp.color,
    emissive: lamp.color,
    emissiveIntensity: lamp.intensity,
  });
  const strip = new Mesh(lampGeometry, lampMaterial);
  strip.name = 'walk:rental-lamp';
  strip.position.set(0, canopy.atM - 0.03, front - 0.12);
  kiosk.add(strip);

  const texture: CanvasTexture | null = paintedTexture(
    RENTAL_ART,
    RENTAL_CANVAS.width,
    RENTAL_CANVAS.height,
    paintRentalSign,
  );
  // A faint glow of its own picture: the lamp strip "lights" the plate at night.
  const boardMaterial = new MeshStandardMaterial({
    color: texture ? 0xffffff : KICK_COLORS.white,
    map: texture,
    emissive: texture ? 0xffffff : 0x000000,
    emissiveMap: texture,
    emissiveIntensity: 0.25,
    roughness: 0.5,
    side: FrontSide,
  });
  // Both faces in one geometry: one draw for the plate, read from the route and from behind.
  const boardGeometry = mergeGeometries(
    [0, Math.PI].map((turn) =>
      new PlaneGeometry(BOARD.widthM, BOARD.heightM)
        .rotateY(turn)
        .translate(Math.sin(turn) * FACE_OUT_M, 0, Math.cos(turn) * FACE_OUT_M),
    ),
    false,
  );
  const board = new Mesh(boardGeometry, boardMaterial);
  board.name = 'walk:rental-plate';
  // Upright on the canopy's front edge, above the valance.
  board.position.set(0, BOARD.atM, front - 0.03);
  kiosk.add(board);
  const solids = [standSolid(row, ground)];

  return {
    object,
    solids,
    parked: () => parked.length,
    nearestM(x: number, z: number): number {
      let best = Infinity;
      for (const index of parked) {
        best = Math.min(best, Math.hypot(spots[index].x - x, spots[index].z - z));
      }
      return best;
    },
    take(x: number, z: number): boolean {
      if (parked.length === 0) return false;
      let pick = parked[0];
      for (const index of parked) {
        const d = Math.hypot(spots[index].x - x, spots[index].z - z);
        if (d < Math.hypot(spots[pick].x - x, spots[pick].z - z)) pick = index;
      }
      parked = parked.filter((index) => index !== pick);
      draw();
      return true;
    },
    reset(): void {
      if (parked.length === spots.length) return;
      parked = spots.map((_, i) => i);
      draw();
    },
    dispose(): void {
      object.removeFromParent();
      kicks.dispose();
      geometry.dispose();
      material.dispose();
      standGeo.dispose();
      standMaterial.dispose();
      lampGeometry.dispose();
      lampMaterial.dispose();
      boardGeometry.dispose();
      boardMaterial.dispose();
      texture?.dispose();
    },
  };
}
