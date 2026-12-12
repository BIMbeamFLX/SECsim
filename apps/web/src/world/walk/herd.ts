/**
 * The cruise herd in the world (TECH-WALK section 6, walk/herd.ts): CC0 crowd figures
 * (public/assets/models/crowd, Quaternius) stand where stepHerd puts them. The herd is grey,
 * each figure its grey by its slot id (cinematic/extras.ts extraGrey), hair and shoes darker as
 * the cabin's grey passengers (EXTRAS.fixedShade): a plain grey material would draw the faceted
 * hair as foil. Who speaks keeps its colours, as the intro's extras do: the guide and the gags'
 * tourists; the sunburnt one is red. The front six of the herd animate; the others hold one idle
 * frame. The guide holds a paddle, a selfie a stick. Until the figures have loaded, and for good
 * when they fail, nothing stands there: the block and the lines still work.
 */
import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type Bone,
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  type SkinnedMesh,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ASSET_BASE } from '../../assets';
import { extraGrey } from '../../cinematic/extras';
import { EXTRAS } from '../../cinematic/extras.data';
import { GAG_SLOTS, HERD_SLOTS, type HerdFigure } from '../../walk/herd';
import {
  checkFigureManifest,
  CROWD_DIR,
  type FigureManifest,
  hexToLinear,
  pickTints,
} from '../layers/crowd/library';
import { paintedTexture } from '../painted';

/** The crowd figure of every slot (crowd/manifest.json; all have idle, walk and wave). */
export const HERD_LOOKS: Readonly<Record<string, string>> = {
  // The guide.
  'herd-0': 'hiker_f',
  'herd-1': 'beach_m',
  'herd-2': 'sundress_f',
  'herd-3': 'hiker_m',
  'herd-4': 'blouse_f',
  'herd-5': 'tee_m',
  'herd-6': 'sundress_f',
  'herd-7': 'beach_m',
  'herd-8': 'hiker_m',
  'herd-9': 'blouse_f',
  'herd-10': 'tee_m',
  'herd-11': 'beach_m',
  'selfie-0': 'tee_m',
  'selfie-1': 'sundress_f',
  'sunburn-0': 'beach_m',
};

/** Who keeps its colours: who speaks (the guide) and the gags' tourists. */
export const HERD_COLOUR: ReadonlySet<string> = new Set([
  'herd-0',
  'selfie-0',
  'selfie-1',
  'sunburn-0',
]);

/** Skin of the sunburnt tourist, sRGB: "Lobster by dinner". */
export const SUNBURN_SKIN = '#d9705a';

/** The props, metres. */
export const HERD_PROPS = {
  /** The guide's paddle: stick length, plate, the words on it (a group number, no brand). */
  paddle: { stickM: 1.3, plateW: 0.42, plateH: 0.3, words: ['GROUP', '7'] },
  /** The selfie stick: length, the way it points (figure space, forward +z), the phone. */
  stick: { lengthM: 0.9, dir: [0, 0.6, 0.8] as const, phone: [0.07, 0.14, 0.012] as const },
  /** Crossfade between clips, seconds. */
  fadeS: 0.25,
  /**
   * Figures farther than this from the player are not drawn, metres: the herd blocks a 2 m way
   * on the cliff path, so it only matters within sight of the bend before it.
   */
  drawM: 70,
} as const;

/** Ground height at a point, near a height hint, metres. */
export type GroundAt = (x: number, z: number, yHint?: number) => number;

/** The herd's figures in the world. */
export interface HerdView {
  readonly object: Group;
  /** Start loading the figures once; they show from the first frame after they are in. */
  preload(): void;
  /**
   * Draw this frame's figures (stepHerd's figures) within HERD_PROPS.drawM of `from`; every
   * other one hides. Only the animated front figures cast a shadow: the held back rows do not.
   */
  show(figures: readonly HerdFigure[], dt: number, from?: { x: number; z: number }): void;
  hide(): void;
  dispose(): void;
}

/** A loaded crowd figure: its scene, clips and manifest. */
interface Source {
  scene: Object3D;
  clips: AnimationClip[];
  manifest: FigureManifest;
}

/** One standing figure. */
interface Body {
  object: Object3D;
  mixer: AnimationMixer;
  actions: Map<string, AnimationAction>;
  clip: string | null;
  /** False once the held idle frame is posed: no more mixer updates. */
  posed: boolean;
  y: number | undefined;
  prop: Object3D | null;
  /** Its meshes, for the shadow switch, and whether they cast one now. */
  meshes: Mesh[];
  shadow: boolean;
}

/** Region of every vertex: 0 fixed (hair, shoes), 1 top, 2 bottom, 3 skin. */
function regions(geometry: BufferGeometry): number[] {
  const region = geometry.getAttribute('_region');
  const count = geometry.getAttribute('position').count;
  return Array.from({ length: count }, (_, i) =>
    region ? Math.min(Math.max(Math.round(region.getX(i) * 4), 0), 3) : 1,
  );
}

/**
 * Vertex colours of a figure: a grey one gets the shade of its region (the material carries the
 * grey), a coloured one its own colours times the tints of `seed` (skin as given).
 */
export function figureColours(
  geometry: BufferGeometry,
  tints: readonly (readonly [number, number, number])[] | null,
): Float32Array {
  const source = tints ? geometry.getAttribute('color') : null;
  const slots = regions(geometry);
  const out = new Float32Array(slots.length * 3);
  slots.forEach((slot, i) => {
    const tint = tints ? tints[slot] : null;
    const base = source ? [source.getX(i), source.getY(i), source.getZ(i)] : [1, 1, 1];
    for (let c = 0; c < 3; c += 1) {
      out[i * 3 + c] = tint ? base[c] * tint[c] : slot === 0 ? EXTRAS.fixedShade : 1;
    }
  });
  return out;
}

/** Linear tints by region (fixed, top, bottom, skin) of a coloured figure. */
function tintsOf(manifest: FigureManifest, id: string): [number, number, number][] {
  const seed = [...id].reduce((sum, ch) => sum * 31 + ch.charCodeAt(0), 7) >>> 0;
  const tints = pickTints(manifest, seed);
  const skin = id === 'sunburn-0' ? hexToLinear(SUNBURN_SKIN) : tints.skin;
  return [[1, 1, 1], tints.top, tints.bottom, skin];
}

const UP = new Vector3(0, 1, 0);

/** Paint the paddle's plate: yellow, the group number large. */
function paintPaddle(g: CanvasRenderingContext2D): void {
  const { width: w, height: h } = g.canvas;
  g.fillStyle = '#f2c230';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#1d1e21';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const [small, big] = HERD_PROPS.paddle.words;
  g.font = `bold ${Math.round(h * 0.2)}px system-ui, sans-serif`;
  g.fillText(small, w / 2, h * 0.2);
  g.font = `bold ${Math.round(h * 0.62)}px system-ui, sans-serif`;
  g.fillText(big, w / 2, h * 0.62);
}

/** The props' shared parts. */
function createProps() {
  const stickMaterial = new MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.5 });
  const phoneMaterial = new MeshStandardMaterial({ color: 0x15161a, roughness: 0.3 });
  const plateTexture = paintedTexture(null, 256, 184, paintPaddle);
  const plateMaterial = new MeshStandardMaterial({
    color: plateTexture ? 0xffffff : 0xf2c230,
    map: plateTexture,
    roughness: 0.6,
    side: DoubleSide,
  });
  const { paddle, stick } = HERD_PROPS;
  const paddleStick = new CylinderGeometry(0.012, 0.012, paddle.stickM, 6);
  paddleStick.translate(0, paddle.stickM / 2 - 0.1, 0);
  const plate = new PlaneGeometry(paddle.plateW, paddle.plateH);
  plate.translate(0, paddle.stickM - 0.1 + paddle.plateH / 2 - 0.05, 0);
  const selfieStick = new CylinderGeometry(0.008, 0.008, stick.lengthM, 5);
  selfieStick.translate(0, stick.lengthM / 2, 0);
  const phone = new BoxGeometry(...stick.phone);
  phone.translate(0, stick.lengthM + stick.phone[1] / 2 - 0.02, 0);
  const geometries = [paddleStick, plate, selfieStick, phone];
  const materials: Material[] = [stickMaterial, phoneMaterial, plateMaterial];
  return {
    paddle(): Object3D {
      const group = new Group();
      group.name = 'walk:herd-paddle';
      group.add(new Mesh(paddleStick, stickMaterial), new Mesh(plate, plateMaterial));
      return group;
    },
    selfie(): Object3D {
      const group = new Group();
      group.name = 'walk:herd-selfie-stick';
      group.add(new Mesh(selfieStick, stickMaterial), new Mesh(phone, phoneMaterial));
      // Up and forward, away from the face.
      const dir = new Vector3(...stick.dir).normalize();
      group.quaternion.setFromUnitVectors(UP, dir);
      const holder = new Group();
      holder.add(group);
      return holder;
    },
    dispose(): void {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      plateTexture?.dispose();
    },
  };
}

/**
 * Hang a prop on the figure's right wrist, upright in the figure's frame for the pose it has now,
 * at the figure's scale: it then follows the hand.
 */
function holdInHand(figure: Object3D, prop: Object3D): void {
  const wrist = (figure.getObjectByName('WristR') ?? figure.getObjectByName('Wrist.R')) as
    | Bone
    | undefined;
  if (!wrist) {
    prop.position.set(0.25, 0.95, 0.1);
    figure.add(prop);
    return;
  }
  figure.updateMatrixWorld(true);
  const rootQ = figure.getWorldQuaternion(new Quaternion());
  const wristQ = wrist.getWorldQuaternion(new Quaternion());
  const scale = wrist.getWorldScale(new Vector3()).x / figure.getWorldScale(new Vector3()).x;
  prop.quaternion.copy(wristQ.invert().multiply(rootQ));
  prop.scale.setScalar(1 / scale);
  wrist.add(prop);
}

/** The herd's figures over a ground function; add `object` to the scene. */
export function createHerdView(groundAt: GroundAt, baseUrl: string = ASSET_BASE): HerdView {
  const object = new Group();
  object.name = 'walk:herd';
  object.visible = false;
  const bodies = new Map<string, Body>();
  const geometries: BufferGeometry[] = [];
  const materials = new Map<string, MeshStandardMaterial>();
  const props = createProps();
  let loading: Promise<void> | null = null;
  let disposed = false;

  /** The shared material of a grey, or the white one of the coloured figures. */
  function materialOf(key: number | 'colour'): MeshStandardMaterial {
    const name = String(key);
    let material = materials.get(name);
    if (!material) {
      material = new MeshStandardMaterial({
        color: key === 'colour' ? 0xffffff : key,
        vertexColors: true,
        roughness: EXTRAS.roughness,
        metalness: EXTRAS.metalness,
        side: DoubleSide,
      });
      material.name = `walk-herd-${name}`;
      materials.set(name, material);
    }
    return material;
  }

  async function loadSource(loader: GLTFLoader, name: string): Promise<Source | null> {
    try {
      const folder = `${baseUrl}${CROWD_DIR}${name}/`;
      const response = await fetch(`${folder}manifest.json`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const manifest = checkFigureManifest(await response.json());
      const gltf = await loader.loadAsync(`${folder}lod0.glb`);
      return { scene: gltf.scene, clips: gltf.animations, manifest };
    } catch (error) {
      console.warn(`walk herd figure ${name} skipped:`, error);
      return null;
    }
  }

  /** One figure of a slot from its source: own colours or the herd's shaded grey. */
  function build(id: string, source: Source, greyGeometry: Map<Source, BufferGeometry>): Body {
    const figure = cloneSkinned(source.scene);
    figure.name = `walk:herd-${id}`;
    const meshes: Mesh[] = [];
    figure.traverse((node) => {
      const mesh = node as SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      meshes.push(mesh);
      if (HERD_COLOUR.has(id)) {
        const geometry = mesh.geometry.clone();
        geometry.setAttribute(
          'color',
          new BufferAttribute(figureColours(mesh.geometry, tintsOf(source.manifest, id)), 3),
        );
        geometries.push(geometry);
        mesh.geometry = geometry;
        mesh.material = materialOf('colour');
        return;
      }
      let grey = greyGeometry.get(source);
      if (!grey) {
        grey = mesh.geometry.clone();
        grey.setAttribute('color', new BufferAttribute(figureColours(mesh.geometry, null), 3));
        geometries.push(grey);
        greyGeometry.set(source, grey);
      }
      mesh.geometry = grey;
      mesh.material = materialOf(extraGrey(id));
    });
    const mixer = new AnimationMixer(figure);
    const actions = new Map(source.clips.map((clip) => [clip.name, mixer.clipAction(clip)]));
    actions.get('idle')?.play();
    mixer.update(0);
    const act = [...HERD_SLOTS, ...GAG_SLOTS].find((slot) => slot.id === id)?.act;
    const prop = act === 'guide' ? props.paddle() : act === 'selfie' ? props.selfie() : null;
    if (prop) holdInHand(figure, prop);
    figure.visible = false;
    object.add(figure);
    return {
      object: figure,
      mixer,
      actions,
      clip: 'idle',
      posed: false,
      y: undefined,
      prop,
      meshes,
      shadow: true,
    };
  }

  async function load(): Promise<void> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const names = [...new Set(Object.values(HERD_LOOKS))];
    const sources = await Promise.all(names.map((name) => loadSource(loader, name)));
    if (disposed) return;
    const byName = new Map(names.map((name, i) => [name, sources[i]]));
    const greyGeometry = new Map<Source, BufferGeometry>();
    for (const [id, name] of Object.entries(HERD_LOOKS)) {
      const source = byName.get(name);
      if (source) bodies.set(id, build(id, source, greyGeometry));
    }
    // The sources' own geometry and material are not drawn: every figure has its own.
    for (const source of new Set(byName.values())) {
      source?.scene.traverse((node) => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        (mesh.material as Material).dispose();
      });
    }
  }

  /** Switch a figure to a clip, crossfading from the one it plays. */
  function play(body: Body, clip: string): void {
    if (body.clip === clip) return;
    const next = body.actions.get(clip) ?? body.actions.get('idle');
    const last = body.clip ? body.actions.get(body.clip) : undefined;
    if (!next) return;
    next.reset().play();
    if (last && last !== next) next.crossFadeFrom(last, HERD_PROPS.fadeS, false);
    body.clip = clip;
  }

  return {
    object,
    preload(): void {
      if (typeof document === 'undefined') return;
      loading ??= load().catch((error: unknown) => {
        console.warn('walk herd skipped:', error);
      });
    },
    show(figures: readonly HerdFigure[], dt: number, from?: { x: number; z: number }): void {
      const shown = new Set<string>();
      for (const figure of figures) {
        const body = bodies.get(figure.id);
        if (!body) continue;
        if (from && Math.hypot(figure.x - from.x, figure.z - from.z) > HERD_PROPS.drawM) continue;
        shown.add(figure.id);
        if (body.shadow !== figure.animated) {
          body.shadow = figure.animated;
          for (const mesh of body.meshes) mesh.castShadow = figure.animated;
        }
        body.y = groundAt(figure.x, figure.z, body.y);
        body.object.position.set(figure.x, body.y, figure.z);
        body.object.rotation.y = figure.yaw;
        body.object.visible = true;
        if (body.prop) body.prop.visible = figure.prop !== null;
        if (figure.animated) {
          play(body, figure.clip);
          body.mixer.update(dt);
          body.posed = false;
        } else if (!body.posed) {
          // One idle frame, held: no skinning work per frame for the back rows.
          play(body, 'idle');
          body.mixer.update(HERD_PROPS.fadeS);
          body.posed = true;
        }
      }
      for (const [id, body] of bodies) {
        if (!shown.has(id)) body.object.visible = false;
      }
      object.visible = shown.size > 0;
    },
    hide(): void {
      object.visible = false;
      for (const body of bodies.values()) body.object.visible = false;
    },
    dispose(): void {
      disposed = true;
      for (const body of bodies.values()) body.mixer.stopAllAction();
      bodies.clear();
      object.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials.values()) material.dispose();
      props.dispose();
    },
  };
}
