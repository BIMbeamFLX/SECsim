import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  MeshBasicMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three';
import { CONFIG } from '../../config';
import type { Layer, WorldContext } from '../context';

const MARKER_COLOUR = 0xf7931a;
const LABEL_FONT = '600 44px system-ui, -apple-system, "Segoe UI", sans-serif';
const LABEL_SCREEN_HEIGHT = 0.045;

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

/** Mission locations: a light pillar and a name plate per entry of locations.json. */
export function createMarkersLayer(): Layer {
  let group: Group | null = null;
  let pillars: InstancedMesh | null = null;
  const labels: Sprite[] = [];
  let scene: WorldContext['scene'] | null = null;
  return {
    name: 'markers',
    async init(ctx: WorldContext): Promise<void> {
      const locations = ctx.data.locations;
      group = new Group();
      group.name = 'markers';

      const { pillarHeightM, pillarRadiusM, labelHeightM } = CONFIG.markers;
      const radius = pillarRadiusM;
      const geometry = new CylinderGeometry(radius, radius, pillarHeightM, 12, 1, true);
      geometry.translate(0, pillarHeightM / 2, 0);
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

        const { texture, aspect } = createLabelTexture(`${location.nr}  ${location.name}`);
        const sprite = new Sprite(
          new SpriteMaterial({
            map: texture,
            transparent: true,
            depthWrite: false,
            sizeAttenuation: false,
            fog: false,
          }),
        );
        sprite.name = `marker-label-${location.nr}`;
        sprite.scale.set(LABEL_SCREEN_HEIGHT * aspect, LABEL_SCREEN_HEIGHT, 1);
        sprite.position.set(location.x, ground + labelHeightM, location.z);
        sprite.renderOrder = 3;
        labels.push(sprite);
        group?.add(sprite);
      });
      pillars.instanceMatrix.needsUpdate = true;
      pillars.computeBoundingSphere();
      pillars.renderOrder = 2;
      group.add(pillars);
      scene = ctx.scene;
      scene.add(group);
    },
    dispose(): void {
      if (group) scene?.remove(group);
      for (const label of labels) {
        label.material.map?.dispose();
        label.material.dispose();
      }
      labels.length = 0;
      if (pillars) {
        pillars.geometry.dispose();
        (pillars.material as MeshBasicMaterial).dispose();
        pillars.dispose();
      }
      pillars = null;
      group = null;
    },
  };
}
