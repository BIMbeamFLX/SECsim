import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import { CONFIG } from '../../config';
import type { Layer, WorldContext } from '../context';

const MARKER_COLOUR = 0xf7931a;
const LABEL_FONT = '600 44px system-ui, -apple-system, "Segoe UI", sans-serif';
const LABEL_SCREEN_HEIGHT = 0.045;
const RING_SEGMENTS = 48;
/** Gap kept between two name plates on screen, in NDC units. */
const LABEL_GAP = 0.01;

/** Strength of a pillar, 0..1, for the camera's horizontal distance to its axis. */
export function pillarFade(distance: number, hideM: number, showM: number): number {
  if (distance <= hideM) return 0;
  if (distance >= showM) return 1;
  const t = (distance - hideM) / (showM - hideM);
  return t * t * (3 - 2 * t);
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
 * Mission locations per entry of locations.json: a light pillar that fades out while the camera
 * is near, a ring on the ground for close range, and a name plate drawn over the scene.
 */
export function createMarkersLayer(): Layer {
  let group: Group | null = null;
  let pillars: InstancedMesh | null = null;
  let ring: Mesh | null = null;
  const labelGroup = new Group();
  const labels: Sprite[] = [];
  const axes: { x: number; z: number }[] = [];
  const fades: number[] = [];
  const shade = new Color();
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

      const geometry = new CylinderGeometry(
        cfg.pillarRadiusM,
        cfg.pillarRadiusM,
        cfg.pillarHeightM,
        12,
        1,
        true,
      );
      geometry.translate(0, cfg.pillarHeightM / 2, 0);
      const material = new MeshBasicMaterial({
        color: new Color(MARKER_COLOUR),
        transparent: true,
        opacity: 0.22,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      });
      pillars = new InstancedMesh(geometry, material, locations.length);
      pillars.name = 'marker-pillars';
      const matrix = new Matrix4();
      locations.forEach((location, i) => {
        const ground = ctx.heightAt(location.x, location.z);
        pillars?.setMatrixAt(i, matrix.makeTranslation(location.x, ground, location.z));
        pillars?.setColorAt(i, shade.setScalar(1));
        axes.push({ x: location.x, z: location.z });
        fades.push(1);

        const { texture, aspect } = createLabelTexture(`${location.nr}  ${location.name}`);
        const sprite = new Sprite(
          new SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            sizeAttenuation: false,
            fog: false,
          }),
        );
        sprite.name = `marker-label-${location.nr}`;
        sprite.scale.set(LABEL_SCREEN_HEIGHT * aspect, LABEL_SCREEN_HEIGHT, 1);
        sprite.position.set(location.x, ground + cfg.labelHeightM, location.z);
        sprite.renderOrder = 10;
        labels.push(sprite);
        labelGroup.add(sprite);
      });
      pillars.instanceMatrix.needsUpdate = true;
      pillars.computeBoundingSphere();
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
      const { pillarHideM, pillarShowM } = CONFIG.markers;
      const camera = ctx.camera;
      let changed = false;
      axes.forEach((axis, i) => {
        const distance = Math.hypot(camera.position.x - axis.x, camera.position.z - axis.z);
        const fade = pillarFade(distance, pillarHideM, pillarShowM);
        if (fade === fades[i]) return;
        fades[i] = fade;
        pillars?.setColorAt(i, shade.setScalar(fade));
        changed = true;
      });
      if (changed && pillars.instanceColor) pillars.instanceColor.needsUpdate = true;

      labelGroup.visible = !ctx.labelsHidden;
      if (!labelGroup.visible) return;
      camera.updateMatrixWorld();
      const shown = declutterLabels(
        labels.map((sprite) => labelRect(sprite, camera, view)),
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
      axes.length = 0;
      fades.length = 0;
      if (pillars) {
        pillars.geometry.dispose();
        (pillars.material as MeshBasicMaterial).dispose();
        pillars.dispose();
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
