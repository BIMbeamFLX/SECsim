import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
  type Object3D,
  type Texture,
  type PerspectiveCamera,
} from 'three';
import { CONFIG } from '../../config';
import { buildBeamGeometry, createBeamMesh } from '../../render/beam';
import {
  createSightState,
  pickSightTests,
  SIGHT_MARGIN_M,
  type SightState,
  stepSight,
} from '../../render/sight';
import { markerGround } from '../../player/shore';
import type { Layer, WorldContext } from '../context';
import { placeMarker } from './landmarks/places';
import { UI_FONT_STACK } from '../../fonts';

const MARKER_COLOUR = 0xf7931a;
const LABEL_FONT = `600 44px ${UI_FONT_STACK}`;
const LABEL_SCREEN_HEIGHT = 0.045;
const RING_SEGMENTS = 48;
/** Gap kept between two name plates on screen, in NDC units. */
const LABEL_GAP = 0.01;
/** Plates grow to this factor up close... */
const LABEL_SCALE_NEAR = 1.15;
/** ...and shrink to this one far away, so near places read first. */
const LABEL_SCALE_FAR = 0.7;
/** Camera distance up to which a plate has its near size, metres. */
const LABEL_NEAR_M = 150;
/** Camera distance from which a plate has its far size, metres. */
const LABEL_FAR_M = 2500;
/** Buildings closer than this to a location's axis can lift its plate, metres. */
const LABEL_CLEAR_RADIUS_M = 14;
/** Clearance kept between a plate and the roof under it, metres. */
const LABEL_CLEARANCE_M = 4;

/** Key in scene.userData under which the location numbers with hidden labels are kept. */
const SUPPRESSED_KEY = 'suppressedMarkerLabels';

/** Hide the name plates of these location numbers, e.g. while a goal beacon names the place. */
export function setSuppressedMarkerLabels(scene: Object3D, nrs: readonly number[]): void {
  scene.userData[SUPPRESSED_KEY] = [...nrs];
}

/** Location numbers whose name plates are hidden; empty by default. */
export function suppressedMarkerLabels(scene: Object3D): readonly number[] {
  const value: unknown = scene.userData[SUPPRESSED_KEY];
  return Array.isArray(value) ? value.filter((nr): nr is number => typeof nr === 'number') : [];
}

/** Strength of a pillar, 0..1, for the camera's horizontal distance to its axis. */
export function pillarFade(distance: number, hideM: number, showM: number): number {
  if (distance <= hideM) return 0;
  if (distance >= showM) return 1;
  const t = (distance - hideM) / (showM - hideM);
  return t * t * (3 - 2 * t);
}

/**
 * Strength of a pillar, 0..1, for the camera's horizontal distance to its axis: gone up close
 * (pillarFade), full in the middle range, faded out far away so a distant place does not draw
 * a line across the view.
 */
export function pillarStrength(
  distance: number,
  cfg: { pillarHideM: number; pillarShowM: number; pillarFarM: number; pillarGoneM: number },
): number {
  const near = pillarFade(distance, cfg.pillarHideM, cfg.pillarShowM);
  return near * (1 - pillarFade(distance, cfg.pillarFarM, cfg.pillarGoneM));
}

/**
 * Half width of a pillar at a camera distance, metres, and the factor on its opacity: the core
 * keeps its width in metres until it would drop below minPx on screen; from there it keeps
 * minPx and fades by the same ratio, so a far pillar thins to a soft trace, never a hard line.
 */
export function pillarWidth(
  distance: number,
  radiusM: number,
  metresPerPx: number,
  minPx: number,
): { halfWidth: number; alpha: number } {
  const halfWidth = Math.max(radiusM, (minPx / 2) * metresPerPx * Math.max(distance, 1));
  return { halfWidth, alpha: radiusM / halfWidth };
}

/** Ribbon geometry of the pillars: one quad per axis base (the shared light beam). */
export const buildPillarGeometry = buildBeamGeometry;

/** Size factor of a name plate for its camera distance: larger near, smaller far. */
export function labelScale(distance: number): number {
  const lo = Math.log(LABEL_NEAR_M);
  const hi = Math.log(LABEL_FAR_M);
  const t = Math.min(Math.max((Math.log(Math.max(distance, 1)) - lo) / (hi - lo), 0), 1);
  const s = t * t * (3 - 2 * t);
  return LABEL_SCALE_NEAR + (LABEL_SCALE_FAR - LABEL_SCALE_NEAR) * s;
}

/**
 * Height of a name plate above the ground at the axis: at least minM, and clear of the roofs
 * of buildings whose footprint comes within radiusM of the axis, so a depth-tested plate is
 * not swallowed by the very building it names.
 */
export function labelLiftM(
  axis: { x: number; z: number },
  buildings: readonly { ring: readonly (readonly [number, number])[]; height_m: number }[],
  heightAt: (x: number, z: number) => number,
  minM: number,
  radiusM = LABEL_CLEAR_RADIUS_M,
  clearanceM = LABEL_CLEARANCE_M,
): number {
  const ground = heightAt(axis.x, axis.z);
  let lift = minM;
  for (const building of buildings) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of building.ring) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const dx = Math.max(minX - axis.x, 0, axis.x - maxX);
    const dz = Math.max(minZ - axis.z, 0, axis.z - maxZ);
    if (Math.hypot(dx, dz) > radiusM) continue;
    let base = Infinity;
    for (const [x, z] of building.ring) base = Math.min(base, heightAt(x, z));
    lift = Math.max(lift, base + building.height_m + clearanceM - ground);
  }
  return lift;
}

/** Whether a plate's rectangle reaches into the frame (NDC), so its sight line is worth a ray. */
export function labelOnScreen(rect: LabelRect | null): boolean {
  return (
    rect !== null &&
    Math.abs(rect.x) < 1 + rect.halfWidth &&
    Math.abs(rect.y) < 1 + rect.halfHeight
  );
}

/** Screen rectangle of a name plate in NDC: centre, half extents and camera distance. */
export interface LabelRect {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  distance: number;
}

/** Which plates to show: nearer plates win, a farther plate overlapping a shown one is hidden. */
export function declutterLabels(rects: readonly (LabelRect | null)[], gap = 0): boolean[] {
  const order = rects
    .map((rect, i) => ({ rect, i }))
    .filter((entry): entry is { rect: LabelRect; i: number } => entry.rect !== null)
    .sort((a, b) => a.rect.distance - b.rect.distance);
  const shown: LabelRect[] = [];
  const visible = rects.map(() => false);
  for (const { rect, i } of order) {
    const clash = shown.some(
      (other) =>
        Math.abs(other.x - rect.x) < other.halfWidth + rect.halfWidth + gap &&
        Math.abs(other.y - rect.y) < other.halfHeight + rect.halfHeight + gap,
    );
    if (clash) continue;
    shown.push(rect);
    visible[i] = true;
  }
  return visible;
}

/** Ground ring geometry around each centre, draped on the terrain; colour fades to the edges. */
export function buildRingGeometry(
  centres: readonly { x: number; z: number }[],
  heightAt: (x: number, z: number) => number,
  radiusM: number,
  widthM: number,
  liftM: number,
): BufferGeometry {
  const radii = [radiusM - widthM / 2, radiusM, radiusM + widthM / 2];
  const strength = [0, 1, 0];
  const perRing = RING_SEGMENTS * radii.length;
  const positions = new Float32Array(centres.length * perRing * 3);
  const colours = new Float32Array(centres.length * perRing * 3);
  const indices: number[] = [];
  centres.forEach((centre, c) => {
    const base = c * perRing;
    for (let s = 0; s < RING_SEGMENTS; s += 1) {
      const angle = (s / RING_SEGMENTS) * Math.PI * 2;
      radii.forEach((radius, r) => {
        const x = centre.x + Math.cos(angle) * radius;
        const z = centre.z + Math.sin(angle) * radius;
        const v = (base + s * radii.length + r) * 3;
        positions.set([x, heightAt(x, z) + liftM, z], v);
        colours.fill(strength[r], v, v + 3);
      });
      const next = (s + 1) % RING_SEGMENTS;
      for (let r = 0; r < radii.length - 1; r += 1) {
        const a = base + s * radii.length + r;
        const b = base + next * radii.length + r;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Render a name plate into a canvas texture; returns the texture and its aspect ratio. */
function createLabelTexture(text: string): { texture: CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context unavailable for marker labels');
  context.font = LABEL_FONT;
  const padding = 28;
  canvas.width = Math.ceil(context.measureText(text).width) + padding * 2;
  canvas.height = 80;
  context.font = LABEL_FONT;
  context.fillStyle = 'rgba(8, 14, 24, 0.78)';
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, 18);
  context.fill();
  context.fillStyle = '#f7931a';
  context.fillRect(0, canvas.height - 8, canvas.width, 8);
  context.fillStyle = '#ffffff';
  context.textBaseline = 'middle';
  context.fillText(text, padding, canvas.height / 2 - 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return { texture, aspect: canvas.width / canvas.height };
}

/** Material of a name plate: constant size on screen, hidden by walls and buildings. */
export function createLabelMaterial(map: Texture | null): SpriteMaterial {
  return new SpriteMaterial({
    map,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    sizeAttenuation: false,
    fog: false,
  });
}

/** NDC rectangle of a constant-size sprite, or null when it lies behind the camera. */
function labelRect(sprite: Sprite, camera: PerspectiveCamera, view: Vector3): LabelRect | null {
  view.copy(sprite.position).applyMatrix4(camera.matrixWorldInverse);
  if (view.z > -camera.near) return null;
  const distance = view.length();
  view.applyMatrix4(camera.projectionMatrix);
  const projection = camera.projectionMatrix.elements;
  return {
    x: view.x,
    y: view.y,
    halfWidth: (projection[0] * sprite.scale.x) / 2,
    halfHeight: (projection[5] * sprite.scale.y) / 2,
    distance,
  };
}

/**
 * Mission locations per entry of locations.json: a soft, depth-tested light pillar that fades
 * out while the camera is near and again far away, a ring on the ground for close range, and a
 * name plate that walls and buildings hide (Felix 2026-11-21): depth-tested, and faded out
 * whole while the static world blocks the line of sight to it (render/sight.ts), so no plate
 * shows half or through a wall. It is lifted clear of the roofs at its axis and sized by
 * distance.
 * The axis stands on open ground in front of the place (placeMarker), never in a building or
 * in the water.
 */
export function createMarkersLayer(): Layer {
  let group: Group | null = null;
  let pillars: Mesh<BufferGeometry, ShaderMaterial> | null = null;
  let ring: Mesh | null = null;
  const labelGroup = new Group();
  const labels: Sprite[] = [];
  const aspects: number[] = [];
  const labelReach: number[] = [];
  const labelNrs: number[] = [];
  const axes: { x: number; z: number }[] = [];
  const fades: number[] = [];
  const sights: SightState[] = [];
  let sightCursor = 0;
  const view = new Vector3();
  let scene: WorldContext['scene'] | null = null;
  return {
    name: 'markers',
    async init(ctx: WorldContext): Promise<void> {
      const locations = ctx.data.locations;
      const cfg = CONFIG.markers;
      group = new Group();
      group.name = 'markers';
      labelGroup.name = 'marker-labels';

      const placeGround = markerGround(ctx.grid, ctx.data.buildings, ctx.data.features.trees);
      const bases: { x: number; y: number; z: number }[] = [];
      const ringCentres: { x: number; z: number }[] = [];
      const flatDoor = ctx.scene.getObjectByName('flat-door');
      locations.forEach((location) => {
        // The OSM point may lie inside the building it names or in the water: stand in front.
        // The apartment has a modelled entrance. Its old ground circle enclosed the taxi rank.
        const entrance = location.nr === 3 ? flatDoor : undefined;
        const axis = entrance?.position ?? placeMarker(location, placeGround);
        if (!entrance) ringCentres.push(axis);
        const ground = ctx.heightAt(axis.x, axis.z);
        bases.push({ x: axis.x, y: ground, z: axis.z });
        axes.push(axis);
        fades.push(1);
        sights.push(createSightState());

        const { texture, aspect } = createLabelTexture(`${location.nr}  ${location.name}`);
        const sprite = new Sprite(createLabelMaterial(texture));
        sprite.name = `marker-label-${location.nr}`;
        sprite.scale.set(LABEL_SCREEN_HEIGHT * aspect, LABEL_SCREEN_HEIGHT, 1);
        const lift = labelLiftM(axis, ctx.data.buildings, ctx.heightAt, cfg.labelHeightM);
        sprite.position.set(axis.x, ground + lift, axis.z);
        sprite.renderOrder = 10;
        labels.push(sprite);
        aspects.push(aspect);
        labelReach.push(1);
        labelNrs.push(location.nr);
        labelGroup.add(sprite);
      });
      // Depth-tested like the plates: hills and buildings hide the pillar. Premultiplied
      // blending keeps the orange orange over the sky (additive light turned it pink and white).
      pillars = createBeamMesh(bases, {
        heightM: cfg.pillarHeightM,
        radiusM: cfg.pillarRadiusM,
        minPx: cfg.pillarMinPx,
        opacity: 0.65,
        shortenM: [cfg.pillarFarM * 0.5, cfg.pillarGoneM],
      });
      pillars.name = 'marker-pillars';
      pillars.frustumCulled = false;
      pillars.renderOrder = 2;
      group.add(pillars);

      ring = new Mesh(
        buildRingGeometry(ringCentres, ctx.heightAt, cfg.ringRadiusM, cfg.ringWidthM, cfg.ringLiftM),
        new MeshBasicMaterial({
          color: new Color(MARKER_COLOUR),
          vertexColors: true,
          transparent: true,
          blending: AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -4,
        }),
      );
      ring.name = 'marker-rings';
      ring.renderOrder = 2;
      group.add(ring, labelGroup);
      scene = ctx.scene;
      scene.add(group);
    },
    update(dt: number, ctx: WorldContext): void {
      if (!pillars) return;
      const camera = ctx.camera;
      // A goal beacon stands where a suppressed place is: its pillar goes with its label.
      const suppressed = suppressedMarkerLabels(ctx.scene);
      const strength = pillars.geometry.getAttribute('aStrength') as BufferAttribute;
      let changed = false;
      axes.forEach((axis, i) => {
        const distance = Math.hypot(camera.position.x - axis.x, camera.position.z - axis.z);
        const hidden = suppressed.includes(labelNrs[i]);
        const fade = hidden ? 0 : pillarStrength(distance, CONFIG.markers);
        if (fade === fades[i]) return;
        fades[i] = fade;
        for (let k = 0; k < 4; k += 1) strength.setX(i * 4 + k, fade);
        changed = true;
      });
      if (changed) strength.needsUpdate = true;

      labelGroup.visible = !ctx.labelsHidden;
      if (!labelGroup.visible) return;
      camera.updateMatrixWorld();
      const rects = labels.map((sprite, i) => {
        const distance = camera.position.distanceTo(sprite.position);
        labelReach[i] = 1 - pillarFade(distance, LABEL_NEAR_M, CONFIG.markers.pillarGoneM);
        if (labelReach[i] === 0 || suppressed.includes(labelNrs[i])) return null;
        const size = LABEL_SCREEN_HEIGHT * labelScale(distance);
        sprite.scale.set(size * aspects[i], size, 1);
        return labelRect(sprite, camera, view);
      });
      // Line of sight: a few plates per frame, in turn; a plate behind a wall fades out whole
      // and gives its place on screen to the ones in view.
      const turn = pickSightTests(rects.map(labelOnScreen), sightCursor);
      sightCursor = turn.cursor;
      const blocked: (boolean | null)[] = labels.map(() => null);
      for (const i of turn.picked) {
        blocked[i] = ctx.physics.sightBlocked(camera.position, labels[i].position, SIGHT_MARGIN_M);
      }
      labels.forEach((sprite, i) => {
        sprite.material.opacity = labelReach[i] * stepSight(sights[i], blocked[i], dt);
      });
      const shown = declutterLabels(
        rects.map((rect, i) => (sights[i].shown || sights[i].opacity > 0 ? rect : null)),
        LABEL_GAP,
      );
      labels.forEach((sprite, i) => {
        sprite.visible = shown[i] && sprite.material.opacity > 0;
      });
    },
    dispose(): void {
      if (group) scene?.remove(group);
      for (const label of labels) {
        label.material.map?.dispose();
        label.material.dispose();
        labelGroup.remove(label);
      }
      labels.length = 0;
      aspects.length = 0;
      labelReach.length = 0;
      labelNrs.length = 0;
      axes.length = 0;
      fades.length = 0;
      sights.length = 0;
      if (pillars) {
        pillars.geometry.dispose();
        pillars.material.dispose();
      }
      if (ring) {
        ring.geometry.dispose();
        (ring.material as MeshBasicMaterial).dispose();
      }
      pillars = null;
      ring = null;
      group = null;
    },
  };
}
