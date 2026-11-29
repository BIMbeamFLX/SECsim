/**
 * The flat's front door: a stone surround, a green painted leaf that swings open, a warm lit
 * hall behind it, a lamp and an orange key box. Origin at the wall base, +z out of the wall.
 */
import { BoxGeometry, Color, Float32BufferAttribute, Group, type Object3D } from 'three';
import { createKit, type Kit } from '../cinematic/scenes/arrival/kit';
import { mergeStaticMeshes } from '../cinematic/scenes/arrival/merge';
import { BITCOIN_ORANGE } from '../vehicles/logo';

/** Door size, metres. */
export const DOOR = { width: 1.1, height: 2.22, swingRad: 1.75 } as const;

/** A door that can be opened. */
export interface FlatDoor {
  readonly object: Group;
  /** Start the swing; it runs over openS seconds in update(). */
  open(): void;
  /** 0 closed, 1 open. */
  readonly openness: number;
  update(dt: number): void;
  dispose(): void;
}

function box(kit: Kit, parent: Object3D, size: [number, number, number],
  at: [number, number, number], material: ReturnType<Kit['material']>): void {
  kit.mesh(parent, new BoxGeometry(...size), material, ...at);
}

/** Build the door, closed; openS is the swing time. */
export function createFlatDoor(openS: number): FlatDoor {
  const kit = createKit();
  const object = new Group();
  object.name = 'flat-door';
  const stone = kit.material({ vertexColors: true, roughness: 0.94 });
  function basalt(w: number, h: number, d: number, x: number, y: number, shade: number): void {
    const geometry = new BoxGeometry(w, h, d);
    const colour = new Color(shade);
    const colours = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colours.length; i += 3) colour.toArray(colours, i);
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
    kit.mesh(object, geometry, stone, x, y, d / 2);
  }
  const paint = kit.material({ color: 0x2f5d46, roughness: 0.55 });
  const panel = kit.material({ color: 0x264c39, roughness: 0.6 });
  const brass = kit.material({ color: 0xc9a54a, roughness: 0.35, metalness: 0.8 });
  const hall = kit.material({ color: 0x2a1a10, emissive: 0xffa860, emissiveIntensity: 0.45 });
  const lamp = kit.material({ color: 0xffd9a0, emissive: 0xffc070, emissiveIntensity: 2.2 });
  const keyBox = kit.material({ color: BITCOIN_ORANGE, roughness: 0.5 });
  const { width, height } = DOOR;

  box(kit, object, [width + 0.04, height + 0.02, 0.02], [0, height / 2, 0.015], hall);
  const shades = [0x575451, 0x64605d, 0x524f50, 0x605b57, 0x595655, 0x625e5b];
  const courseH = (height - 0.12) / shades.length;
  for (const side of [-1, 1]) {
    const x = side * (width / 2 + 0.09);
    basalt(0.16, height - 0.12, 0.10, x, (height + 0.12) / 2, 0x444143);
    for (let row = 0; row < shades.length; row++) {
      const index = side < 0 ? row : shades.length - 1 - row;
      basalt(0.18, courseH - 0.014, 0.18 + (index % 3) * 0.006,
        x, 0.12 + (row + 0.5) * courseH, shades[index]);
    }
  }
  basalt(width + 0.40, 0.16, 0.22, 0, height + 0.08, 0x5e5855);
  basalt(width + 0.48, 0.045, 0.27, 0, height + 0.1825, 0x69635e);
  basalt(width + 0.4, 0.12, 0.4, 0, 0.06, 0x65605c);
  const lampX = -width / 2 - 0.36;
  box(kit, object, [0.18, 0.24, 0.14], [lampX, height - 0.12, 0.1], lamp);
  basalt(0.23, 0.045, 0.20, lampX, height + 0.02, 0x474548);
  box(kit, object, [0.14, 0.18, 0.08], [width / 2 + 0.36, 1.25, 0.04], keyBox);
  mergeStaticMeshes(object, (geometry) => kit.track(geometry));

  const hinge = new Group();
  hinge.name = 'flat-door-leaf';
  hinge.position.set(-width / 2, 0.12, 0.1);
  box(kit, hinge, [width, height - 0.12, 0.05], [width / 2, (height - 0.12) / 2, 0], paint);
  for (const y of [0.62, 1.5]) {
    box(kit, hinge, [width * 0.7, 0.62, 0.02], [width / 2, y, 0.03], panel);
  }
  box(kit, hinge, [0.03, 0.14, 0.05], [width - 0.12, 1.05, 0.05], brass);
  box(kit, hinge, [0.105, 0.018, 0.025], [width - 0.1575, 1.08, 0.085], brass);
  mergeStaticMeshes(hinge, (geometry) => kit.track(geometry));
  object.add(hinge);

  let openness = 0;
  let opening = false;
  return {
    object,
    open(): void {
      opening = true;
    },
    get openness(): number {
      return openness;
    },
    update(dt: number): void {
      if (!opening || openness >= 1) return;
      openness = Math.min(openness + dt / Math.max(openS, 1e-3), 1);
      const eased = openness * openness * (3 - 2 * openness);
      hinge.rotation.y = -DOOR.swingRad * eased;
    },
    dispose(): void {
      object.removeFromParent();
      kit.dispose();
    },
  };
}
