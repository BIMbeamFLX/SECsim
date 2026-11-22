import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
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
import { markerGround } from '../../player/shore';
import type { Layer, WorldContext } from '../context';
import { placeMarker } from './landmarks/places';

const MARKER_COLOUR = 0xf7931a;
const LABEL_FONT = '600 44px system-ui, -apple-system, "Segoe UI", sans-serif';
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
 * a line across the view (a far place is still named by its plate).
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

/** Pillar: vertical ribbons that turn to the camera, soft across and fading with height. */
const PILLAR_VERTEX = /* glsl */ `
#include <common>
attribute vec2 aCorner;
attribute float aStrength;
uniform float uHeight;
uniform float uRadius;
uniform float uMetresPerPx;
uniform float uMinPx;
varying vec2 vCorner;
varying float vAlpha;
void main() {
  vec3 axis = position + vec3(0.0, aCorner.y * uHeight, 0.0);
  vec2 toCamera = cameraPosition.xz - axis.xz;
  float distance = max(length(toCamera), 1.0);
  vec2 dir = toCamera / distance;
  float halfWidth = max(uRadius, 0.5 * uMinPx * uMetresPerPx * distance);
  vec3 world = axis + vec3(dir.y, 0.0, -dir.x) * aCorner.x * halfWidth;
  vCorner = aCorner;
  vAlpha = aStrength * uRadius / halfWidth;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const PILLAR_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uOpacity;
varying vec2 vCorner;
varying float vAlpha;
void main() {
  float across = exp(-vCorner.x * vCorner.x * 3.5);
  float up = 1.0 - vCorner.y;
  float height = up * sqrt(up);
  float foot = smoothstep(0.0, 0.015, vCorner.y);
  float alpha = uOpacity * vAlpha * across * height * foot;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(uColour, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Ribbon geometry: one quad per axis base; strength per vertex, updated per frame. */
export function buildPillarGeometry(
  bases: readonly { x: number; y: number; z: number }[],
): BufferGeometry {
  const corners = [-1, 0, 1, 0, 1, 1, -1, 1];
  const positions = new Float32Array(bases.length * 12);
  const cornerData = new Float32Array(bases.length * 8);
  const strength = new Float32Array(bases.length * 4).fill(1);
  const indices: number[] = [];
  bases.forEach((base, i) => {
    for (let k = 0; k < 4; k += 1) positions.set([base.x, base.y, base.z], (i * 4 + k) * 3);
    cornerData.set(corners, i * 8);
    const o = i * 4;
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('aCorner', new BufferAttribute(cornerData, 2));
  geometry.setAttribute('aStrength', new BufferAttribute(strength, 1));
  geometry.setIndex(indices);
  return geometry;
}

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
 * name plate that walls and buildings hide (depth-tested, Felix 2026-11-21), lifted clear of the roofs at its axis and sized by distance.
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
  const labelNrs: number[] = [];
  const axes: { x: number; z: number }[] = [];
  const fades: number[] = [];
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
      locations.forEach((location) => {
        // The OSM point may lie inside the building it names or in the water: stand in front.
        const axis = placeMarker(location, placeGround);
        const ground = ctx.heightAt(axis.x, axis.z);
        bases.push({ x: axis.x, y: ground, z: axis.z });
        axes.push(axis);
        fades.push(1);

        const { texture, aspect } = createLabelTexture(`${location.nr}  ${location.name}`);
        const sprite = new Sprite(createLabelMaterial(texture));
        sprite.name = `marker-label-${location.nr}`;
        sprite.scale.set(LABEL_SCREEN_HEIGHT * aspect, LABEL_SCREEN_HEIGHT, 1);
        const lift = labelLiftM(axis, ctx.data.buildings, ctx.heightAt, cfg.labelHeightM);
        sprite.position.set(axis.x, ground + lift, axis.z);
        sprite.renderOrder = 10;
        labels.push(sprite);
        aspects.push(aspect);
        labelNrs.push(location.nr);
        labelGroup.add(sprite);
      });
      // Depth-tested like the plates: hills and buildings hide the pillar. Normal blending keeps
      // the orange orange over the sky (additive light turned it pink and white).
      pillars = new Mesh(
        buildPillarGeometry(bases),
        new ShaderMaterial({
          vertexShader: PILLAR_VERTEX,
          fragmentShader: PILLAR_FRAGMENT,
          uniforms: {
            uColour: { value: new Color(MARKER_COLOUR) },
            uOpacity: { value: 0.8 },
            uHeight: { value: cfg.pillarHeightM },
            uRadius: { value: cfg.pillarRadiusM },
            uMetresPerPx: { value: 0.001 },
            uMinPx: { value: cfg.pillarMinPx },
          },
          transparent: true,
          depthTest: true,
          depthWrite: false,
          side: DoubleSide,
        }),
      );
      pillars.name = 'marker-pillars';
      pillars.frustumCulled = false;
      pillars.renderOrder = 2;
      group.add(pillars);

      ring = new Mesh(
        buildRingGeometry(axes, ctx.heightAt, cfg.ringRadiusM, cfg.ringWidthM, cfg.ringLiftM),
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
    update(_dt: number, ctx: WorldContext): void {
      if (!pillars) return;
      const camera = ctx.camera;
      // World size of one pixel per metre of distance, for the minimum width on screen.
      const height = Math.max(ctx.renderer.domElement.height, 1);
      pillars.material.uniforms.uMetresPerPx.value =
        (2 * Math.tan((camera.fov * Math.PI) / 360)) / (height * camera.zoom);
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
      labels.forEach((sprite, i) => {
        const size = LABEL_SCREEN_HEIGHT * labelScale(camera.position.distanceTo(sprite.position));
        sprite.scale.set(size * aspects[i], size, 1);
      });
      const shown = declutterLabels(
        labels.map((sprite, i) =>
          suppressed.includes(labelNrs[i]) ? null : labelRect(sprite, camera, view),
        ),
        LABEL_GAP,
      );
      labels.forEach((sprite, i) => {
        sprite.visible = shown[i];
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
      labelNrs.length = 0;
      axes.length = 0;
      fades.length = 0;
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
