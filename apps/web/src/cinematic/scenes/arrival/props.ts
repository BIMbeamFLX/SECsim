/** Props of act 4: the taped suitcase, the scooter key, palms and the goal beacon. */
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createBeamMesh } from '../../../render/beam';
import { iconImage, type IconPaint, loadIconImage } from '../../../ui/iconCanvas';
import { BEACON_ICON } from '../../../ui/iconSlots';
import type { Rng } from '../../../util/random';
import { BITCOIN_ORANGE } from '../../../vehicles/logo';
import type { Kit } from './kit';
import { mergeStaticMeshes } from './merge';

/** Hard-shell suitcase held shut with tape; origin at the bottom centre, +z is the front. */
export interface Suitcase {
  readonly object: Group;
  /** Telescopic handle: 0 retracted, 1 out. */
  setHandle(out: number): void;
}

/** Outer size of the suitcase, metres. */
export const SUITCASE = { width: 0.44, height: 0.66, depth: 0.27 } as const;

/** Build the suitcase. */
export function createSuitcase(kit: Kit): Suitcase {
  const { width, height, depth } = SUITCASE;
  const object = new Group();
  object.name = 'suitcase';
  const shell = kit.material({ color: 0x4f6f8f, roughness: 0.45, metalness: 0.1 });
  const dark = kit.material({ color: 0x1d1f22, roughness: 0.6 });
  const tape = kit.material({ color: 0xa9adb2, roughness: 0.75, metalness: 0.25 });
  const wheelY = 0.035;
  const bodyH = height - wheelY;
  const midY = wheelY + bodyH / 2;
  // Moulded shell: rounded edges, two halves with a zip seam, raised ribs and corner caps.
  kit.mesh(object, new RoundedBoxGeometry(width, bodyH, depth, 3, 0.045), shell, 0, midY, 0);
  for (const x of [-0.12, 0, 0.12]) {
    for (const z of [-1, 1]) {
      kit.mesh(object, new RoundedBoxGeometry(0.03, bodyH - 0.1, 0.012, 2, 0.005), shell, x,
        midY, z * (depth / 2 + 0.002));
    }
  }
  kit.mesh(object, new RoundedBoxGeometry(width + 0.006, 0.018, depth + 0.006, 2, 0.008), dark,
    0, midY, 0);
  for (const x of [-1, 1]) {
    for (const y of [wheelY + 0.03, height - 0.03]) {
      for (const z of [-1, 1]) {
        kit.mesh(object, new RoundedBoxGeometry(0.07, 0.07, 0.07, 2, 0.022), dark,
          x * (width / 2 - 0.025), y, z * (depth / 2 - 0.025));
      }
    }
  }
  // Spinner wheels in their housings, a carry handle on top.
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    kit.mesh(object, new CylinderGeometry(0.025, 0.025, 0.02, 14).rotateZ(Math.PI / 2), dark,
      x * (width / 2 - 0.04), wheelY - 0.01, z * (depth / 2 - 0.04));
    kit.mesh(object, new RoundedBoxGeometry(0.05, 0.03, 0.05, 2, 0.01), dark,
      x * (width / 2 - 0.04), wheelY + 0.012, z * (depth / 2 - 0.04));
  }
  kit.mesh(object, new TorusGeometry(0.06, 0.012, 6, 14, Math.PI), dark, 0, height + 0.002, 0);
  // Tape: two bands around the waist, one over the top, wrinkled ends.
  for (const y of [0.24, 0.47]) {
    kit.mesh(object, new BoxGeometry(width + 0.012, 0.05, depth + 0.012), tape, 0, y, 0)
      .rotation.z = y > 0.3 ? 0.04 : -0.03;
  }
  kit.mesh(object, new BoxGeometry(0.05, height - wheelY + 0.012, depth + 0.012), tape, 0.03,
    wheelY + (height - wheelY) / 2, 0).rotation.z = 0.06;
  kit.mesh(object, new BoxGeometry(0.06, 0.012, 0.05), tape, 0.18, 0.5, depth / 2 + 0.008)
    .rotation.z = 0.5;

  const handle = new Group();
  handle.name = 'suitcase-handle';
  handle.position.set(0, height, -depth / 2 + 0.04);
  object.add(handle);
  for (const x of [-0.13, 0.13]) {
    kit.mesh(handle, new CylinderGeometry(0.008, 0.008, 0.5, 6), dark, x, -0.22, 0);
  }
  kit.mesh(handle, new BoxGeometry(0.3, 0.03, 0.03), dark, 0, 0.03, 0);
  // One draw call per material for the shell, caps and wheels; the handle slides.
  handle.userData.keep = true;
  mergeStaticMeshes(object, (geometry) => kit.track(geometry));
  return {
    object,
    setHandle(out: number): void {
      handle.position.y = height + Math.min(Math.max(out, 0), 1) * 0.42;
    },
  };
}

/** The scooter key with an orange fob; origin at the ring, about 0.16 m long. */
export function createKey(kit: Kit): Group {
  const key = new Group();
  key.name = 'scooter-key';
  const metal = kit.material({ color: 0xd8d2c0, roughness: 0.3, metalness: 0.9 });
  const fob = kit.material({ color: BITCOIN_ORANGE, roughness: 0.45 });
  kit.mesh(key, new TorusGeometry(0.016, 0.003, 6, 16), metal);
  kit.mesh(key, new BoxGeometry(0.04, 0.03, 0.012), fob, 0, -0.035, 0);
  kit.mesh(key, new CylinderGeometry(0.022, 0.022, 0.012, 16).rotateX(Math.PI / 2), fob, 0,
    -0.06, 0);
  kit.mesh(key, new BoxGeometry(0.028, 0.03, 0.008), metal, 0.03, 0, 0);
  kit.mesh(key, new BoxGeometry(0.06, 0.012, 0.004), metal, 0.075, 0, 0);
  return key;
}

/** A frond: a tapered, drooping ribbon folded along its rib, in the frond's own frame. */
function frondGeometry(length: number, width: number, droop: number): BufferGeometry {
  const steps = 10;
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const s = i / steps;
    const along = s * length;
    const y = -droop * s * s * length;
    const half = width * Math.sin(Math.PI * Math.min(s * 1.15, 1)) * (1 - s * 0.5);
    positions.push(-half, y - half * 0.25, along, 0, y, along, half, y - half * 0.25, along);
    if (i < steps) {
      const a = i * 3;
      const b = a + 3;
      index.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A palm of about heightM; trunk lean and frond angles come from rng. */
export function createPalm(kit: Kit, rng: Rng, heightM: number): Group {
  const palm = new Group();
  palm.name = 'palm';
  const bark = kit.material({ color: 0x8b7559, roughness: 0.95 });
  const leaf = kit.material({ color: 0x47702f, roughness: 0.75, side: DoubleSide });
  const trunk = new Object3D();
  trunk.rotation.set(rng.range(-0.1, 0.1), rng.range(0, Math.PI * 2), rng.range(-0.1, 0.1));
  palm.add(trunk);
  const segments = 6;
  const segment = heightM / segments;
  for (let i = 0; i < segments; i += 1) {
    const r = 0.17 - i * 0.012;
    kit.mesh(trunk, new CylinderGeometry(r * 0.9, r, segment * 1.02, 9), bark, 0,
      segment * (i + 0.5), 0);
  }
  const crown = new Object3D();
  crown.position.set(0, heightM, 0);
  trunk.add(crown);
  const count = 11;
  const frond = kit.track(frondGeometry(2.4, 0.42, 0.55));
  for (let i = 0; i < count; i += 1) {
    const pivot = new Object3D();
    pivot.rotation.order = 'YXZ';
    pivot.rotation.y = (i / count) * Math.PI * 2 + rng.range(-0.2, 0.2);
    pivot.rotation.x = -rng.range(0.05, 0.6);
    crown.add(pivot);
    kit.mesh(pivot, frond, leaf).castShadow = true;
  }
  return palm;
}

/**
 * Goal beacon: a bright column, a ground ring and a name plate. All three are depth-tested:
 * walls and buildings hide them (Felix 2026-11-21 and 2026-11-26); the HUD goal chip keeps
 * pointing the way.
 */
export interface Beacon {
  readonly object: Group;
  /** Height of the name plate above the beacon's foot, metres. */
  readonly plateHeightM: number;
  /**
   * Pulse; with the camera's horizontal distance the column fades out when close, and a spot
   * beacon fades out entirely when far (beaconRangeFade). plateStrength (0..1) scales the name
   * plate: 0 while the line of sight to it is blocked or labels are hidden.
   */
  update(elapsedS: number, cameraDistanceM?: number, plateStrength?: number): void;
}

/** Column strength for a camera distance: gone inside 4 ring radii, full beyond 10. */
export function beaconFade(distanceM: number, ringM: number): number {
  const t = Math.min(Math.max((distanceM - ringM * 4) / (ringM * 6), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Beacons at least this tall are town waypoints (flat, cowork): seen from any distance, with
 * the label high above the roofs. Their label is depth-tested like every other, metres.
 */
export const WAYPOINT_HEIGHT_M = 50;

/**
 * A spot beacon (lower than WAYPOINT_HEIGHT_M, e.g. the table tennis table) is a local cue:
 * its label and column fade out between these camera distances, so it never floats over the
 * bay seen from the sea. Metres, horizontal.
 */
export const SPOT_BEACON_RANGE = { nearM: 90, farM: 140 } as const;

/** Strength 0..1 of a beacon seen from distanceM: town waypoints always 1, spots fade far. */
export function beaconRangeFade(distanceM: number, heightM: number): number {
  if (heightM >= WAYPOINT_HEIGHT_M) return 1;
  const { nearM, farM } = SPOT_BEACON_RANGE;
  const t = Math.min(Math.max((farM - distanceM) / (farM - nearM), 0), 1);
  return t * t * (3 - 2 * t);
}

/** The beacon plate's mark: the ship's wheel in Bitcoin orange (ui/iconSlots.ts). */
export const BEACON_MARK: IconPaint = { colour: BITCOIN_ORANGE, stroke: 2.2 };

/** Draw the 512x112 name plate of a beacon: the wheel at the left once decoded, then the name. */
export function drawBeaconPlate(
  ctx: CanvasRenderingContext2D,
  label: string,
  wheel: CanvasImageSource | null,
): void {
  ctx.clearRect(0, 0, 512, 112);
  ctx.fillStyle = 'rgba(8, 14, 24, 0.82)';
  ctx.beginPath();
  ctx.roundRect(0, 0, 512, 112, 24);
  ctx.fill();
  ctx.fillStyle = BITCOIN_ORANGE;
  ctx.fillRect(0, 100, 512, 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 58px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (wheel) {
    ctx.drawImage(wheel, 22, 16, 68, 68);
    ctx.fillText(label, 300, 52, 392);
  } else {
    ctx.fillText(label, 256, 52, 480);
  }
}

/** Build the goal beacon for a label; heightM is the column height, ringM the ring radius. */
export function createBeacon(kit: Kit, label: string, heightM = 220, ringM = 6,
  groundOffset: (x: number, z: number) => number = () => 0): Beacon {
  const object = new Group();
  object.name = 'goal-beacon';
  // The same soft light column as the place pillars, wider: warm orange, fading upward.
  const core = createBeamMesh([{ x: 0, y: 0, z: 0 }], {
    heightM,
    radiusM: ringM * 0.4,
    minPx: 7,
    shortenM: [700, 3000],
    fall: [0.9, 4],
  });
  core.name = 'goal-beacon-column';
  kit.track(core.geometry);
  const column = kit.track(core.material);
  object.add(core);
  const ringMaterial = kit.track(
    new MeshBasicMaterial({
      color: BITCOIN_ORANGE,
      transparent: true,
      opacity: 0.8,
      side: DoubleSide,
      depthWrite: false,
      fog: false,
    }),
  );
  const halfWidth = Math.min(0.075, ringM * 0.035);
  const geometry = new RingGeometry(ringM - halfWidth, ringM + halfWidth, 40).rotateX(-Math.PI / 2);
  const vertices = geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, groundOffset(vertices.getX(i), vertices.getZ(i)));
  }
  const ring = kit.mesh(object, geometry, ringMaterial, 0, 0.08, 0);
  ring.name = 'goal-beacon-ring';
  ring.castShadow = false;
  ring.receiveShadow = false;
  const texture = kit.canvas(512, 112, (ctx) => drawBeaconPlate(ctx, label, iconImage(BEACON_ICON, BEACON_MARK)));
  // The ship's wheel decodes once; the plate is drawn again with it (words only until then).
  if (texture && !iconImage(BEACON_ICON, BEACON_MARK)) {
    void loadIconImage(BEACON_ICON, BEACON_MARK).then((wheel) => {
      const canvas = texture.image as HTMLCanvasElement | undefined;
      const ctx = canvas?.getContext?.('2d');
      if (!wheel || !ctx) return;
      drawBeaconPlate(ctx, label, wheel);
      texture.needsUpdate = true;
    });
  }
  let plate: Sprite | null = null;
  const plateHeightM = Math.min(heightM * 0.45, 90);
  if (texture) {
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    const sprite = new Sprite(
      kit.track(
        new SpriteMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
          // No label shows through walls (Felix, 2026-11-21 and 2026-11-26): a town waypoint
          // stands high above the roofs instead, and the HUD goal chip points the way.
          depthTest: true,
          sizeAttenuation: false,
          fog: false,
        }),
      ),
    );
    sprite.scale.set(0.05 * (512 / 112), 0.05, 1);
    sprite.position.y = plateHeightM;
    sprite.renderOrder = 4;
    object.add(sprite);
    plate = sprite;
  }
  return {
    object,
    plateHeightM,
    update(elapsedS: number, cameraDistanceM = Infinity, plateStrength = 1): void {
      const range = beaconRangeFade(cameraDistanceM, heightM);
      const fade = beaconFade(cameraDistanceM, ringM) * range;
      column.uniforms.uOpacity.value = (0.88 + 0.12 * Math.sin(elapsedS * 2.4)) * fade;
      core.visible = fade > 0.01;
      ring.visible = range > 0.01;
      if (plate) {
        plate.material.opacity = range * plateStrength;
        plate.visible = plate.material.opacity > 0.01;
      }
      ringMaterial.opacity = range * (0.63 + 0.12 * Math.sin(elapsedS * 2.4));
    },
  };
}
