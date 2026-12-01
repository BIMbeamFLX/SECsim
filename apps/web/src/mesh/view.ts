/**
 * What the mesh draws in the world, in at most six draw calls: one instanced set of boxes
 * (antennas, perch markers, crates, the carried antenna, the ghost, gm dots), one set of glow
 * discs, the strings, the preview strings, one ping ring and one mesh for all why-not signs
 * (an atlas). The through-wall flash after a working plant never shows with a preview: a
 * flash clears the preview, any new preview ends the flash. Buffers
 * are rewritten on events (plant, pick up, preview tick) and only the changed slots go to the
 * GPU; per frame only the carried antenna (while carried), the dots and the ring move. Unlit
 * materials: no shadows, no light-dependent programs.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  type InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  type Scene,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { FEEL } from './feel.data';
import type { NodeStatus } from './network';
import { RULES } from './rules.data';
import type { SightState, Vec3 } from './sight';
import { UI_FONT_STACK } from '../fonts';
import { iconImage, type IconPaint, loadIconImages } from '../ui/iconCanvas';
import type { IconName } from '../ui/icons';
import { SIGN_GLYPH_ICONS } from '../ui/iconSlots';

/** One antenna to draw. */
export interface NodeDraw {
  tip: Vec3;
  /** Height the mount stands on. */
  baseY: number;
  status: NodeStatus;
  flipped: boolean;
  onPerch: boolean;
  /** False keeps the mast but drops its halo and beam (see nodeGlows in tutorial.ts). */
  glow?: boolean;
}

/**
 * One string between two points; riser is the neutral helper line from the feet to a perch, cut
 * the dashed red rest of a broken string, from where it is blocked to where it wanted to go.
 */
export interface StringDraw {
  from: Vec3;
  to: Vec3;
  state: SightState | 'riser' | 'cut';
}

/** A free perch. */
export interface PerchDraw {
  tip: Vec3;
  trap: boolean;
}

/** A crate of antennas. */
export interface CrateDraw {
  at: Vec3;
  stock: number;
  /** A beacon over the crate shows a new player where the loop starts. */
  beacon: boolean;
}

/** A why-not sign in the world. */
export interface SignDraw {
  at: Vec3;
  text: string;
  kind: 'hill' | 'roof' | 'far' | 'low' | 'flipped' | 'note';
}

/** The ghost antenna while aiming. */
export interface GhostDraw {
  tip: Vec3;
  baseY: number;
  /** Where the carrier stands, if not under the tip: a riser is drawn from there. */
  foot: Vec3 | null;
  empty: boolean;
}

/** Draw calls and buffer uploads of the mesh, for the budget check. */
export interface MeshViewStats {
  /** Draw calls the mesh adds this frame. */
  drawables: number;
  boxes: number;
  strings: number;
  preview: number;
  /** GPU uploads of the box matrices and colours since start. */
  uploads: { matrix: number; colour: number };
}

/** Everything the mesh shows in the scene. */
export interface MeshView {
  setNodes(nodes: readonly NodeDraw[]): void;
  setStrings(strings: readonly StringDraw[]): void;
  setPerches(perches: readonly PerchDraw[]): void;
  setCrates(crates: readonly CrateDraw[]): void;
  /** A light beam over a spot on the ground (the guided run's next stop); null hides it. */
  setSpot(at: Vec3 | null): void;
  setPreview(ghost: GhostDraw | null, strings: readonly StringDraw[]): void;
  setSigns(signs: readonly SignDraw[]): void;
  /** The antenna on the carrier's back; null hides it. */
  setCarried(at: Vec3 | null, heading?: number, wobble?: number): void;
  setDots(points: readonly Vec3[]): void;
  /** Show new strings for a moment through roofs and walls, so a link seen from below snaps in. */
  flash(strings: readonly StringDraw[], seconds: number): void;
  /** Roll a ring out from a point. */
  ring(at: Vec3, radiusM: number, seconds: number): void;
  /** Animate the ring; viewport in CSS pixels for the string width. */
  update(dt: number, viewport: { width: number; height: number }): void;
  setVisible(visible: boolean): void;
  /** Objects in the scene and instances in use, for the budget check. */
  stats(): MeshViewStats;
  dispose(): void;
}

/** Fixed slots at the start of the box buffer that move per frame. */
const SLOT = { carried: 0, dots: 2, ghost: 18, static: 22 } as const;
const DOT_CAP = SLOT.ghost - SLOT.dots;
const BOX_CAP = SLOT.static + FEEL.nodeCap * 6 + 2 + 40 + 2 * 12;
const SEGMENT_CAP = FEEL.stringCap * 4;
const PREVIEW_CAP = 160;
const FLASH_CAP = 48;
const SIGN_FONT = `600 34px ${UI_FONT_STACK}`;
/** Sign atlas: one row per sign slot. */
const SIGN_ATLAS_PX = 1024;
const SIGN_ROW_PX = 80;
const SIGN_GAP_PX = 4;
/** Screen height of a sign, as the old sprite scale. */
const SIGN_SIZE = 0.056;
/** Floats per box matrix and per box colour. */
const MATRIX_FLOATS = 16;
const COLOUR_FLOATS = 3;

interface Box {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rx?: number;
  ry?: number;
  rz?: number;
  colour: number;
}

function statusColour(status: NodeStatus): number {
  const c = FEEL.colours;
  if (status === 'gateway') return c.gateway;
  if (status === 'onAir') return c.good;
  if (status === 'bakery') return c.bakery;
  if (status === 'flipped') return c.none;
  if (status === 'outOfHops' || status === 'island') return c.shaky;
  return c.idle;
}

/** Boxes of one antenna: mast and a diamond head; a flipped one droops from its foot. */
function antennaBoxes(tip: Vec3, baseY: number, colour: number, flipped: boolean, onPerch: boolean): Box[] {
  const length = onPerch ? FEEL.mastM : Math.max(tip.y - baseY, 0.6);
  // A stake is seen from a few metres away, a perch from across the bay.
  const head = onPerch ? FEEL.headM : FEEL.stakeHeadM;
  if (flipped) {
    // Folded over: the head hangs beside the mount, just above the floor it points at.
    const footY = tip.y - length;
    const fold = length * 0.7;
    const dx = 0.75;
    const dy = 0.35 - fold;
    const droop = Math.hypot(dx, dy);
    const lean = Math.atan2(dx, dy);
    const w = FEEL.mastWidthM;
    return [
      { x: tip.x + dx / 2, y: footY + fold + dy / 2, z: tip.z, sx: w, sy: droop, sz: w, rz: -lean, colour: 0x3a3a3a },
      { x: tip.x + dx, y: footY + 0.35, z: tip.z, sx: head, sy: head, sz: head, rx: 0.78, ry: 0.78, colour },
    ];
  }
  // A tall stake mast is thicker and banded at every section, so it reads as a mast.
  const tall = !onPerch && length > FEEL.mastBandFromM;
  const w = tall ? FEEL.mastTallWidthM : FEEL.mastWidthM;
  const out: Box[] = [
    { x: tip.x, y: tip.y - length / 2, z: tip.z, sx: w, sy: length, sz: w, colour: 0x2b2b2b },
    { x: tip.x, y: tip.y, z: tip.z, sx: head, sy: head, sz: head, rx: 0.78, ry: 0.78, colour },
  ];
  if (tall) {
    for (let y = baseY + RULES['mount.mastSectionM'].value; y < tip.y - head; y += RULES['mount.mastSectionM'].value) {
      out.push({ x: tip.x, y, z: tip.z, sx: w * 2.4, sy: 0.14, sz: w * 2.4, colour });
    }
    // Feet of the tripod.
    out.push({ x: tip.x, y: baseY + 0.05, z: tip.z, sx: 1.1, sy: 0.08, sz: 0.12, colour: 0x2b2b2b });
    out.push({ x: tip.x, y: baseY + 0.05, z: tip.z, sx: 0.12, sy: 0.08, sz: 1.1, colour: 0x2b2b2b });
  }
  return out;
}

function crateBoxes(crate: CrateDraw): Box[] {
  const { x, y, z } = crate.at;
  const c = FEEL.colours;
  const boxes: Box[] = [
    { x, y: y + 0.3, z, sx: 0.9, sy: 0.6, sz: 0.7, colour: c.crate },
    { x, y: y + 0.12, z, sx: 0.93, sy: 0.07, sz: 0.73, colour: c.crateDark },
    { x, y: y + 0.5, z, sx: 0.93, sy: 0.07, sz: 0.73, colour: c.crateDark },
  ];
  for (let i = 0; i < Math.min(crate.stock, 6); i += 1) {
    const ax = x - 0.3 + (i % 3) * 0.3;
    const az = z - 0.15 + Math.floor(i / 3) * 0.3;
    const tilt = ((i * 37) % 7) * 0.05 - 0.15;
    boxes.push({ x: ax, y: y + 1.05, z: az, sx: 0.05, sy: 1.1, sz: 0.05, rz: tilt, colour: 0x2b2b2b });
    boxes.push({ x: ax - tilt * 0.55, y: y + 1.6, z: az, sx: 0.2, sy: 0.2, sz: 0.2, rx: 0.78, ry: 0.78, colour: c.good });
  }
  return boxes;
}

/** Ink of a sign: orange for a note, red for a warning. */
export function signTone(kind: SignDraw['kind']): string {
  return kind === 'note' ? '#f7931a' : '#c2272d';
}

/** The icon of a sign kind and its paint in the sign's ink (ui/iconSlots.ts). */
export function signGlyph(kind: SignDraw['kind']): { icon: IconName; paint: IconPaint } {
  return { icon: SIGN_GLYPH_ICONS[kind], paint: { colour: signTone(kind), stroke: 2.4 } };
}

/** Every sign glyph, for decoding them all at once. */
export const SIGN_GLYPHS = (['hill', 'roof', 'far', 'low', 'flipped', 'note'] as const).map(signGlyph);

/** Shown size of a glyph in the atlas row, pixels. */
const GLYPH_PX = 46;

/** Small pictogram left of a sign's words: the icon once decoded, else the code drawing. */
function drawGlyph(context: CanvasRenderingContext2D, kind: SignDraw['kind'], x: number, y: number): void {
  const { icon, paint } = signGlyph(kind);
  const image = iconImage(icon, paint);
  if (image) {
    context.drawImage(image, x - GLYPH_PX / 2, y - GLYPH_PX / 2, GLYPH_PX, GLYPH_PX);
    return;
  }
  context.beginPath();
  if (kind === 'hill') {
    context.moveTo(x - 20, y + 14);
    context.lineTo(x - 4, y - 14);
    context.lineTo(x + 4, y - 2);
    context.lineTo(x + 10, y - 9);
    context.lineTo(x + 22, y + 14);
    context.closePath();
    context.fill();
  } else if (kind === 'roof') {
    context.moveTo(x - 20, y);
    context.lineTo(x, y - 16);
    context.lineTo(x + 20, y);
    context.lineTo(x + 14, y);
    context.lineTo(x + 14, y + 15);
    context.lineTo(x - 14, y + 15);
    context.lineTo(x - 14, y);
    context.closePath();
    context.fill();
  } else if (kind === 'far') {
    context.moveTo(x - 20, y);
    context.lineTo(x + 20, y);
    context.moveTo(x - 12, y - 8);
    context.lineTo(x - 20, y);
    context.lineTo(x - 12, y + 8);
    context.moveTo(x + 12, y - 8);
    context.lineTo(x + 20, y);
    context.lineTo(x + 12, y + 8);
    context.stroke();
  } else if (kind === 'low') {
    context.moveTo(x, y - 14);
    context.lineTo(x, y + 12);
    context.moveTo(x - 10, y + 2);
    context.lineTo(x, y + 13);
    context.lineTo(x + 10, y + 2);
    context.moveTo(x - 16, y + 16);
    context.lineTo(x + 16, y + 16);
    context.stroke();
  } else if (kind === 'flipped') {
    context.arc(x, y, 13, 0.6, Math.PI * 1.7);
    context.stroke();
    context.beginPath();
    context.moveTo(x + 5, y - 17);
    context.lineTo(x + 14, y - 9);
    context.lineTo(x + 3, y - 5);
    context.closePath();
    context.fill();
  } else {
    context.arc(x, y, 7, 0, Math.PI * 2);
    context.fill();
  }
}

/**
 * Draw one sign into its row of the atlas. Returns the share of the atlas width it uses and
 * its aspect; a sign wider than the atlas is squeezed into it.
 */
function drawSign(context: CanvasRenderingContext2D, row: number, sign: SignDraw): { u: number; aspect: number } {
  const top = row * SIGN_ROW_PX;
  context.clearRect(0, top, SIGN_ATLAS_PX, SIGN_ROW_PX);
  context.font = SIGN_FONT;
  const glyph = 64;
  const width = Math.ceil(context.measureText(sign.text).width) + glyph + 40;
  const squeeze = Math.min(1, SIGN_ATLAS_PX / width);
  context.save();
  context.translate(0, top);
  context.scale(squeeze, 1);
  context.fillStyle = '#f4ecdb';
  context.beginPath();
  context.roundRect(0, 0, width, SIGN_ROW_PX - SIGN_GAP_PX, 16);
  context.fill();
  const height = SIGN_ROW_PX - SIGN_GAP_PX;
  const tone = signTone(sign.kind);
  context.fillStyle = tone;
  context.fillRect(0, height - 8, width, 8);
  context.strokeStyle = tone;
  context.lineWidth = 5;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  drawGlyph(context, sign.kind, 42, height / 2 - 4);
  context.fillStyle = '#0d1017';
  context.textBaseline = 'middle';
  context.fillText(sign.text, glyph + 14, height / 2 - 3);
  context.restore();
  return { u: (width * squeeze) / SIGN_ATLAS_PX, aspect: width / height };
}

/** Billboards of a fixed screen size, like a Sprite without size attenuation, one draw call. */
const SIGN_VERTEX = [
  'attribute vec2 corner;',
  'attribute vec2 size;',
  'varying vec2 vUv;',
  'void main() {',
  '  vUv = uv;',
  '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
  '  mv.xy += corner * size * -mv.z;',
  '  gl_Position = projectionMatrix * mv;',
  '}',
].join('\n');
const SIGN_FRAGMENT = [
  'uniform sampler2D map;',
  'varying vec2 vUv;',
  'void main() {',
  '  gl_FragColor = texture2D(map, vUv);',
  '  if (gl_FragColor.a < 0.01) discard;',
  '  #include <tonemapping_fragment>',
  '  #include <colorspace_fragment>',
  '}',
].join('\n');

function lineSet(capacity: number, widthPx: number, xray = false): {
  mesh: LineSegments2;
  material: LineMaterial;
  write(segments: readonly StringDraw[]): number;
  dispose(): void;
} {
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(new Float32Array(capacity * 6));
  geometry.setColors(new Float32Array(capacity * 6));
  geometry.instanceCount = 0;
  const material = new LineMaterial({
    linewidth: widthPx,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    depthTest: !xray,
  });
  if (xray) material.fog = false;
  const mesh = new LineSegments2(geometry, material);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  const positions = geometry.attributes.instanceStart as unknown as {
    data: { array: Float32Array; needsUpdate: boolean };
  };
  const colours = geometry.attributes.instanceColorStart as unknown as {
    data: { array: Float32Array; needsUpdate: boolean };
  };
  const colour = new Color();
  return {
    mesh,
    material,
    write(segments): number {
      const p = positions.data.array;
      const c = colours.data.array;
      let count = 0;
      const push = (a: Vec3, b: Vec3, hex: number): void => {
        if (count >= capacity) return;
        p.set([a.x, a.y, a.z, b.x, b.y, b.z], count * 6);
        colour.setHex(hex, SRGBColorSpace);
        c.set([colour.r, colour.g, colour.b, colour.r, colour.g, colour.b], count * 6);
        count += 1;
      };
      const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => ({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      });
      for (const segment of segments) {
        const { from, to } = segment;
        if (segment.state === 'riser') {
          // Neutral short dots: a helper, not a link.
          const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
          const dots = Math.max(4, Math.min(24, Math.round(length / 0.8)));
          for (let i = 0; i < dots; i += 1) {
            push(lerp(from, to, i / dots), lerp(from, to, (i + 0.22) / dots), FEEL.colours.riser);
          }
          continue;
        }
        if (segment.state !== 'shaky' && segment.state !== 'cut') {
          push(from, to, segment.state === 'good' ? FEEL.colours.good : FEEL.colours.none);
          continue;
        }
        // A shaky string is drawn as dashes; so is the cut rest of a broken one, in red.
        const tone = segment.state === 'cut' ? FEEL.colours.none : FEEL.colours.shaky;
        const dashes = FEEL.shakyDashes;
        for (let i = 0; i < dashes; i += 1) {
          const t0 = i / dashes;
          const t1 = (i + 0.55) / dashes;
          push(
            { x: from.x + (to.x - from.x) * t0, y: from.y + (to.y - from.y) * t0, z: from.z + (to.z - from.z) * t0 },
            { x: from.x + (to.x - from.x) * t1, y: from.y + (to.y - from.y) * t1, z: from.z + (to.z - from.z) * t1 },
            tone,
          );
        }
      }
      positions.data.needsUpdate = true;
      colours.data.needsUpdate = true;
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      return count;
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Build the scene objects of the mesh. */
export function createMeshView(scene: Scene): MeshView {
  const root = new Group();
  root.name = 'mesh';
  scene.add(root);

  const boxGeometry = new BoxGeometry(1, 1, 1);
  const boxMaterial = new MeshBasicMaterial({ color: 0xffffff });
  const boxes = new InstancedMesh(boxGeometry, boxMaterial, BOX_CAP);
  boxes.name = 'mesh-boxes';
  boxes.instanceMatrix.setUsage(DynamicDrawUsage);
  boxes.frustumCulled = false;
  boxes.castShadow = false;
  root.add(boxes);

  // One unit cylinder serves both glow shapes: a flat halo and a thin beacon above the node.
  const discGeometry = new CylinderGeometry(1, 1, 1, 24, 1, false);
  const discMaterial = new MeshBasicMaterial({
    color: FEEL.colours.good,
    transparent: true,
    opacity: FEEL.glowOpacity,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
    fog: false,
  });
  const discs = new InstancedMesh(discGeometry, discMaterial, (FEEL.nodeCap + 1) * 2 + 1);
  discs.name = 'mesh-glow';
  discs.frustumCulled = false;
  discs.count = 0;
  root.add(discs);

  const strings = lineSet(SEGMENT_CAP, FEEL.stringPx);
  strings.mesh.name = 'mesh-strings';
  // The preview draws through roofs and walls: from the street or under a roof the line it
  // shows is the whole lesson, and the follow camera rarely sees the roof it runs over.
  const preview = lineSet(PREVIEW_CAP, FEEL.previewPx, true);
  preview.mesh.name = 'mesh-preview';
  preview.mesh.renderOrder = 10;
  const flashSet = lineSet(FLASH_CAP, FEEL.flashPx, true);
  flashSet.mesh.name = 'mesh-flash';
  flashSet.mesh.renderOrder = 10;
  root.add(strings.mesh, preview.mesh, flashSet.mesh);
  strings.write([]);
  preview.write([]);
  flashSet.write([]);
  let flashState: { t: number; seconds: number } | null = null;

  const ringGeometry = new RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2);
  const ringMaterial = new MeshBasicMaterial({
    color: FEEL.colours.good,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  const ringMesh = new Mesh(ringGeometry, ringMaterial);
  ringMesh.name = 'mesh-ring';
  ringMesh.visible = false;
  ringMesh.frustumCulled = false;
  root.add(ringMesh);
  let ringState: { t: number; seconds: number; radiusM: number } | null = null;

  // Every sign is a quad of one mesh with one atlas texture: one draw call for all of them.
  const signCanvas = document.createElement('canvas');
  signCanvas.width = SIGN_ATLAS_PX;
  signCanvas.height = SIGN_ROW_PX * FEEL.signCap;
  const signContext = signCanvas.getContext('2d');
  const signTexture = new CanvasTexture(signCanvas);
  signTexture.colorSpace = SRGBColorSpace;
  signTexture.minFilter = LinearFilter;
  signTexture.generateMipmaps = false;
  const signGeometry = new BufferGeometry();
  const signCorners = [-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1];
  const signIndex: number[] = [];
  for (let i = 0; i < FEEL.signCap; i += 1) {
    const v = i * 4;
    signIndex.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  const signAt = new Float32Array(FEEL.signCap * 12);
  const signSize = new Float32Array(FEEL.signCap * 8);
  const signUv = new Float32Array(FEEL.signCap * 8);
  signGeometry.setIndex(signIndex);
  signGeometry.setAttribute('position', new BufferAttribute(signAt, 3));
  signGeometry.setAttribute('size', new BufferAttribute(signSize, 2));
  signGeometry.setAttribute('uv', new BufferAttribute(signUv, 2));
  signGeometry.setAttribute(
    'corner',
    new BufferAttribute(new Float32Array(Array.from({ length: FEEL.signCap }, () => signCorners).flat()), 2),
  );
  const signMaterial = new ShaderMaterial({
    uniforms: { map: { value: signTexture } },
    vertexShader: SIGN_VERTEX,
    fragmentShader: SIGN_FRAGMENT,
    transparent: true,
    // A why-not sign stands where a string is blocked, often inside the wall that blocks it:
    // it draws on top, or the player never reads it.
    depthTest: false,
    depthWrite: false,
  });
  const signMesh = new Mesh(signGeometry, signMaterial);
  signMesh.name = 'mesh-signs';
  signMesh.renderOrder = 11;
  signMesh.frustumCulled = false;
  signMesh.visible = false;
  root.add(signMesh);
  /** What each atlas row holds, so a sign is drawn again only when its words change. */
  const signRows: (string | null)[] = Array.from({ length: FEEL.signCap }, () => null);
  const signLayout: { u: number; aspect: number }[] = signRows.map(() => ({ u: 1, aspect: 1 }));
  let signKey = '';
  // Once the glyph icons decode, every sign is drawn again with them at the next setSigns.
  loadIconImages(
    SIGN_GLYPHS.map((glyph) => [glyph.icon, glyph.paint] as const),
    () => {
      signRows.fill(null);
      signKey = '';
      if (lastSigns.length > 0) setSigns(lastSigns);
    },
  );
  /** The signs shown last, drawn again once the glyphs have decoded. */
  let lastSigns: readonly SignDraw[] = [];

  const dummy = new Object3D();
  const colour = new Color();
  let staticBoxes: Box[] = [];
  let nodeBoxes: Box[] = [];
  let perchBoxes: Box[] = [];
  let crateList: Box[] = [];

  function writeBox(index: number, box: Box | null): void {
    if (!box) {
      dummy.position.set(0, -9999, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0, 0, 0);
    } else {
      dummy.position.set(box.x, box.y, box.z);
      dummy.rotation.set(box.rx ?? 0, box.ry ?? 0, box.rz ?? 0);
      dummy.scale.set(box.sx, box.sy, box.sz);
      boxes.setColorAt(index, colour.setHex(box.colour));
    }
    dummy.updateMatrix();
    boxes.setMatrixAt(index, dummy.matrix);
  }

  // Only the slots that changed go to the GPU: [from, to) per buffer, reset after the upload.
  const dirty = { matrix: { from: Infinity, to: -1 }, colour: { from: Infinity, to: -1 } };
  /** Uploads of the box buffers since start, for the budget check. */
  const uploads = { matrix: 0, colour: 0 };
  function markBoxes(from: number, to: number, colours: boolean): void {
    const mark = (range: { from: number; to: number }, attribute: InstancedBufferAttribute, floats: number): void => {
      range.from = Math.min(range.from, from);
      range.to = Math.max(range.to, to);
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(range.from * floats, (range.to - range.from) * floats);
      attribute.needsUpdate = true;
    };
    mark(dirty.matrix, boxes.instanceMatrix, MATRIX_FLOATS);
    if (colours && boxes.instanceColor) mark(dirty.colour, boxes.instanceColor, COLOUR_FLOATS);
  }

  function flushStatic(): void {
    staticBoxes = [...nodeBoxes, ...perchBoxes, ...crateList].slice(0, BOX_CAP - SLOT.static);
    staticBoxes.forEach((box, i) => writeBox(SLOT.static + i, box));
    boxes.count = SLOT.static + staticBoxes.length;
    markBoxes(SLOT.static, boxes.count, true);
  }
  for (let i = 0; i < SLOT.static; i += 1) writeBox(i, null);
  // A colour for every slot, so the colour buffer exists before the first frame.
  for (let i = 0; i < BOX_CAP; i += 1) boxes.setColorAt(i, colour.setHex(0xffffff));
  boxes.instanceMatrix.onUpload(() => {
    uploads.matrix += 1;
    dirty.matrix.from = Infinity;
    dirty.matrix.to = -1;
  });
  boxes.instanceColor?.onUpload(() => {
    uploads.colour += 1;
    dirty.colour.from = Infinity;
    dirty.colour.to = -1;
  });
  flushStatic();
  let carriedShown = false;
  let ghostShown = false;

  let lastNodes: readonly NodeDraw[] = [];
  let beacons: Vec3[] = [];
  /** A beam over a spot on the ground the guided run sends the player to. */
  let spot: Vec3 | null = null;

  /** Halo and beacon of every node on air, then the crate beacon. */
  function writeGlows(): void {
    let glow = 0;
    const put = (x: number, y: number, z: number, sx: number, sy: number): void => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, y, z);
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();
      discs.setMatrixAt(glow, dummy.matrix);
      glow += 1;
    };
    for (const node of lastNodes) {
      if (node.glow === false || (node.status !== 'onAir' && node.status !== 'gateway')) continue;
      // A low stake gets a small halo: a big one at head height fills the follow camera.
      const halo = node.onPerch ? FEEL.glowRadiusM : Math.min(FEEL.glowRadiusM, Math.max(FEEL.glowMinM, (node.tip.y - node.baseY) * 0.4));
      put(node.tip.x, node.tip.y, node.tip.z, halo, 0.04);
      put(node.tip.x, node.tip.y + FEEL.beaconM / 2, node.tip.z, FEEL.beaconWidthM, FEEL.beaconM);
    }
    for (const at of [...beacons, ...(spot ? [spot] : [])].slice(0, 1)) {
      put(at.x, at.y + FEEL.crateBeaconM / 2, at.z, FEEL.crateBeaconWidthM, FEEL.crateBeaconM);
    }
    discs.count = glow;
    discs.instanceMatrix.needsUpdate = true;
  }

  let previewCount = 0;
  let stringCount = 0;


  function setSigns(signs: readonly SignDraw[]): void {
    const shown = signs.slice(0, FEEL.signCap);
    const key = shown.map((sign) => `${sign.kind}:${sign.text}@${sign.at.x},${sign.at.y},${sign.at.z}`).join('|');
    if (key === signKey) return;
    signKey = key;
    let redrawn = false;
    for (let i = 0; i < FEEL.signCap; i += 1) {
      const sign = shown[i];
      const words = sign ? `${sign.kind}:${sign.text}` : null;
      if (sign && words !== signRows[i] && signContext) {
        signLayout[i] = drawSign(signContext, i, sign);
        signRows[i] = words;
        redrawn = true;
      }
      const { u, aspect } = signLayout[i];
      const v0 = 1 - ((i + 1) * SIGN_ROW_PX - SIGN_GAP_PX) / signCanvas.height;
      const v1 = 1 - (i * SIGN_ROW_PX) / signCanvas.height;
      for (let k = 0; k < 4; k += 1) {
        const at = sign?.at ?? { x: 0, y: -9999, z: 0 };
        signAt.set([at.x, at.y + 0.6, at.z], (i * 4 + k) * 3);
        signSize.set(sign ? [SIGN_SIZE * aspect, SIGN_SIZE] : [0, 0], (i * 4 + k) * 2);
        signUv.set([signCorners[k * 2] < 0 ? 0 : u, signCorners[k * 2 + 1] > 0 ? v1 : v0], (i * 4 + k) * 2);
      }
    }
    if (redrawn) signTexture.needsUpdate = true;
    for (const name of ['position', 'size', 'uv']) signGeometry.attributes[name].needsUpdate = true;
    signMesh.visible = shown.length > 0;
  }

  return {
    setNodes(nodes): void {
      nodeBoxes = nodes.flatMap((node) =>
        antennaBoxes(node.tip, node.baseY, statusColour(node.status), node.flipped, node.onPerch),
      );
      lastNodes = nodes;
      writeGlows();
      flushStatic();
    },
    setStrings(list): void {
      stringCount = strings.write(list);
    },
    setPerches(perches): void {
      perchBoxes = perches.flatMap((perch) => {
        const tone = perch.trap ? FEEL.colours.bakery : FEEL.colours.perch;
        const { x, y, z } = perch.tip;
        return [
          { x, y: y - 0.5, z, sx: 0.07, sy: 1, sz: 0.07, colour: tone },
          { x, y, z, sx: 0.34, sy: 0.34, sz: 0.34, rx: 0.78, ry: 0.78, colour: tone },
        ];
      });
      flushStatic();
    },
    setSpot(at): void {
      if (at === spot || (at && spot && at.x === spot.x && at.y === spot.y && at.z === spot.z)) return;
      spot = at ? { ...at } : null;
      writeGlows();
    },
    setCrates(crates): void {
      crateList = crates.flatMap(crateBoxes);
      beacons = crates.filter((crate) => crate.beacon).map((crate) => crate.at);
      writeGlows();
      flushStatic();
    },
    setPreview(ghost, list): void {
      const all = [...list];
      // A new aim or a broken string of a newer plant ends the flash of the last plant: the
      // two never cost a draw call together.
      if ((ghost || list.length > 0) && flashState) {
        flashState = null;
        flashSet.write([]);
      }
      if (ghost) {
        const tone = ghost.empty ? FEEL.colours.idle : FEEL.colours.ghost;
        const [mast, head] = antennaBoxes(ghost.tip, ghost.baseY, tone, false, ghost.foot !== null);
        writeBox(SLOT.ghost, { ...mast, colour: tone });
        writeBox(SLOT.ghost + 1, head);
        if (ghost.foot) {
          // The riser: you stand here, the antenna goes up there.
          const end = { ...ghost.tip, y: ghost.tip.y - FEEL.headM * 0.5 };
          all.push({ from: { ...ghost.foot, y: ghost.foot.y + 1.4 }, to: end, state: 'riser' });
        }
      } else if (ghostShown) {
        writeBox(SLOT.ghost, null);
        writeBox(SLOT.ghost + 1, null);
      }
      // Clearing a ghost that is not there touches no buffer.
      if (ghost || ghostShown) markBoxes(SLOT.ghost, SLOT.ghost + 2, true);
      ghostShown = ghost !== null;
      previewCount = preview.write(all);
    },
    setSigns(signs): void {
      lastSigns = signs;
      setSigns(signs);
    },
    setCarried(at, heading = 0, wobble = 0): void {
      if (!at) {
        // Hidden stays hidden without touching the buffer: this is called every frame.
        if (!carriedShown) return;
        carriedShown = false;
        writeBox(SLOT.carried, null);
        writeBox(SLOT.carried + 1, null);
        markBoxes(SLOT.carried, SLOT.carried + 2, false);
        return;
      }
      const bx = at.x - Math.sin(heading) * 0.22;
      const bz = at.z - Math.cos(heading) * 0.22;
      writeBox(SLOT.carried, { x: bx, y: at.y + 1.75, z: bz, sx: 0.05, sy: 1.5, sz: 0.05, rz: wobble, rx: wobble * 0.6, colour: 0x2b2b2b });
      writeBox(SLOT.carried + 1, { x: bx - wobble * 0.75, y: at.y + 2.5, z: bz + wobble * 0.45, sx: 0.26, sy: 0.26, sz: 0.26, rx: 0.78, ry: 0.78, colour: FEEL.colours.good });
      markBoxes(SLOT.carried, SLOT.carried + 2, !carriedShown);
      carriedShown = true;
    },
    setDots(points): void {
      for (let i = 0; i < DOT_CAP; i += 1) {
        const point = points[i];
        writeBox(SLOT.dots + i, point ? { x: point.x, y: point.y, z: point.z, sx: FEEL.gmDotM, sy: FEEL.gmDotM, sz: FEEL.gmDotM, rx: 0.78, ry: 0.78, colour: FEEL.colours.gm } : null);
      }
      markBoxes(SLOT.dots, SLOT.dots + DOT_CAP, true);
    },
    flash(list, seconds): void {
      // The flash replaces the broken string an older plant may have left in the preview.
      if (list.length > 0) previewCount = preview.write([]);
      flashSet.write(list);
      flashState = list.length > 0 ? { t: 0, seconds } : null;
      flashSet.material.opacity = 1;
    },
    ring(at, radiusM, seconds): void {
      ringMesh.position.set(at.x, at.y, at.z);
      ringState = { t: 0, seconds, radiusM };
      ringMesh.visible = true;
    },
    update(dt, viewport): void {
      strings.mesh.material.resolution.set(viewport.width, viewport.height);
      preview.mesh.material.resolution.set(viewport.width, viewport.height);
      if (flashState) {
        flashSet.material.resolution.set(viewport.width, viewport.height);
        flashState.t += dt;
        const k = flashState.t / flashState.seconds;
        // Full for the first half, then fade; a quick pulse reads as "just happened".
        const pulse = 0.75 + 0.25 * Math.cos(flashState.t * 9);
        flashSet.material.opacity = Math.max(0, Math.min(1, 2 - 2 * k)) * pulse;
        if (k >= 1) {
          flashState = null;
          flashSet.write([]);
        }
      }
      if (!ringState) return;
      ringState.t += dt;
      const k = Math.min(ringState.t / ringState.seconds, 1);
      const eased = 1 - (1 - k) * (1 - k);
      const radius = Math.max(eased * ringState.radiusM, 0.5);
      ringMesh.scale.set(radius, 1, radius);
      ringMaterial.opacity = 0.85 * (1 - k);
      if (k >= 1) {
        ringState = null;
        ringMesh.visible = false;
      }
    },
    setVisible(visible): void {
      root.visible = visible;
    },
    stats() {
      const drawn = [boxes, strings.mesh, preview.mesh, flashSet.mesh, ringMesh, signMesh].filter((item) => item.visible);
      return {
        drawables: drawn.length + (discs.count > 0 ? 1 : 0),
        boxes: boxes.count,
        strings: stringCount,
        preview: previewCount,
        uploads: { ...uploads },
      };
    },
    dispose(): void {
      scene.remove(root);
      boxGeometry.dispose();
      boxMaterial.dispose();
      discGeometry.dispose();
      discMaterial.dispose();
      strings.dispose();
      preview.dispose();
      flashSet.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
      signGeometry.dispose();
      signMaterial.dispose();
      signTexture.dispose();
    },
  };
}
