/**
 * What the mesh draws in the world, in six draw calls: one instanced set of boxes (antennas,
 * perch markers, crates, the carried antenna, the ghost, gm dots), one set of glow discs, the
 * strings, the preview strings, one ping ring and a handful of why-not signs. Buffers are
 * rewritten on events (plant, pick up, preview tick); per frame only the carried antenna, the
 * dots and the ring move. Unlit materials: no shadows, no light-dependent programs.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  RingGeometry,
  type Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { FEEL } from './feel.data';
import type { NodeStatus } from './network';
import type { SightState, Vec3 } from './sight';

/** One antenna to draw. */
export interface NodeDraw {
  tip: Vec3;
  /** Height the mount stands on. */
  baseY: number;
  status: NodeStatus;
  flipped: boolean;
  onPerch: boolean;
}

/** One string between two points. */
export interface StringDraw {
  from: Vec3;
  to: Vec3;
  state: SightState;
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

/** Everything the mesh shows in the scene. */
export interface MeshView {
  setNodes(nodes: readonly NodeDraw[]): void;
  setStrings(strings: readonly StringDraw[]): void;
  setPerches(perches: readonly PerchDraw[]): void;
  setCrates(crates: readonly CrateDraw[]): void;
  setPreview(ghost: GhostDraw | null, strings: readonly StringDraw[]): void;
  setSigns(signs: readonly SignDraw[]): void;
  /** The antenna on the carrier's back; null hides it. */
  setCarried(at: Vec3 | null, heading?: number, wobble?: number): void;
  setDots(points: readonly Vec3[]): void;
  /** Roll a ring out from a point. */
  ring(at: Vec3, radiusM: number, seconds: number): void;
  /** Animate the ring; viewport in CSS pixels for the string width. */
  update(dt: number, viewport: { width: number; height: number }): void;
  setVisible(visible: boolean): void;
  /** Objects in the scene and instances in use, for the budget check. */
  stats(): { drawables: number; boxes: number; strings: number; preview: number };
  dispose(): void;
}

/** Fixed slots at the start of the box buffer that move per frame. */
const SLOT = { carried: 0, dots: 2, ghost: 18, static: 22 } as const;
const DOT_CAP = SLOT.ghost - SLOT.dots;
const BOX_CAP = SLOT.static + FEEL.nodeCap * 2 + 2 + 40 + 2 * 12;
const SEGMENT_CAP = FEEL.stringCap * 4;
const PREVIEW_CAP = 160;
const SIGN_FONT = '600 34px system-ui, sans-serif';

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
  const head = FEEL.headM;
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
  return [
    { x: tip.x, y: tip.y - length / 2, z: tip.z, sx: FEEL.mastWidthM, sy: length, sz: FEEL.mastWidthM, colour: 0x2b2b2b },
    { x: tip.x, y: tip.y, z: tip.z, sx: head, sy: head, sz: head, rx: 0.78, ry: 0.78, colour },
  ];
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

/** Small pictogram left of a sign's words. */
function drawGlyph(context: CanvasRenderingContext2D, kind: SignDraw['kind'], x: number, y: number): void {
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

function signTexture(sign: SignDraw): { texture: CanvasTexture; aspect: number } {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return { texture: new CanvasTexture(canvas), aspect: 1 };
  context.font = SIGN_FONT;
  const glyph = 64;
  canvas.width = Math.ceil(context.measureText(sign.text).width) + glyph + 40;
  canvas.height = 76;
  context.font = SIGN_FONT;
  context.fillStyle = '#f4ecdb';
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, 16);
  context.fill();
  const tone = sign.kind === 'note' ? '#f7931a' : '#c2272d';
  context.fillStyle = tone;
  context.fillRect(0, canvas.height - 8, canvas.width, 8);
  context.strokeStyle = tone;
  context.lineWidth = 5;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  drawGlyph(context, sign.kind, 42, canvas.height / 2 - 4);
  context.fillStyle = '#0d1017';
  context.textBaseline = 'middle';
  context.fillText(sign.text, glyph + 14, canvas.height / 2 - 3);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return { texture, aspect: canvas.width / canvas.height };
}

function lineSet(capacity: number, widthPx: number): {
  mesh: LineSegments2;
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
  });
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
      for (const segment of segments) {
        const { from, to } = segment;
        if (segment.state !== 'shaky') {
          push(from, to, segment.state === 'good' ? FEEL.colours.good : FEEL.colours.none);
          continue;
        }
        // A shaky string is drawn as dashes.
        const dashes = FEEL.shakyDashes;
        for (let i = 0; i < dashes; i += 1) {
          const t0 = i / dashes;
          const t1 = (i + 0.55) / dashes;
          push(
            { x: from.x + (to.x - from.x) * t0, y: from.y + (to.y - from.y) * t0, z: from.z + (to.z - from.z) * t0 },
            { x: from.x + (to.x - from.x) * t1, y: from.y + (to.y - from.y) * t1, z: from.z + (to.z - from.z) * t1 },
            FEEL.colours.shaky,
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
    fog: false,
  });
  const discs = new InstancedMesh(discGeometry, discMaterial, (FEEL.nodeCap + 1) * 2);
  discs.name = 'mesh-glow';
  discs.frustumCulled = false;
  discs.count = 0;
  root.add(discs);

  const strings = lineSet(SEGMENT_CAP, FEEL.stringPx);
  strings.mesh.name = 'mesh-strings';
  const preview = lineSet(PREVIEW_CAP, FEEL.previewPx);
  preview.mesh.name = 'mesh-preview';
  root.add(strings.mesh, preview.mesh);
  strings.write([]);
  preview.write([]);

  const ringGeometry = new RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2);
  const ringMaterial = new MeshBasicMaterial({
    color: FEEL.colours.good,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  const ringMesh = new Mesh(ringGeometry, ringMaterial);
  ringMesh.name = 'mesh-ring';
  ringMesh.visible = false;
  ringMesh.frustumCulled = false;
  root.add(ringMesh);
  let ringState: { t: number; seconds: number; radiusM: number } | null = null;

  const signGroup = new Group();
  signGroup.name = 'mesh-signs';
  root.add(signGroup);
  const signSprites: Sprite[] = [];
  const signTextures = new Map<string, { texture: CanvasTexture; aspect: number }>();
  for (let i = 0; i < FEEL.signCap; i += 1) {
    const sprite = new Sprite(
      new SpriteMaterial({ transparent: true, depthTest: true, depthWrite: false, sizeAttenuation: false, fog: false }),
    );
    sprite.visible = false;
    sprite.center.set(0.5, 0);
    signGroup.add(sprite);
    signSprites.push(sprite);
  }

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

  function flushStatic(): void {
    staticBoxes = [...nodeBoxes, ...perchBoxes, ...crateList].slice(0, BOX_CAP - SLOT.static);
    staticBoxes.forEach((box, i) => writeBox(SLOT.static + i, box));
    boxes.count = SLOT.static + staticBoxes.length;
    boxes.instanceMatrix.needsUpdate = true;
    if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
  }
  for (let i = 0; i < SLOT.static; i += 1) writeBox(i, null);
  // A colour for every slot, so the colour buffer exists before the first frame.
  for (let i = 0; i < BOX_CAP; i += 1) boxes.setColorAt(i, colour.setHex(0xffffff));
  flushStatic();

  let previewCount = 0;
  let stringCount = 0;

  return {
    setNodes(nodes): void {
      nodeBoxes = nodes.flatMap((node) =>
        antennaBoxes(node.tip, node.baseY, statusColour(node.status), node.flipped, node.onPerch),
      );
      let glow = 0;
      for (const node of nodes) {
        if (node.status !== 'onAir' && node.status !== 'gateway') continue;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(node.tip.x, node.tip.y, node.tip.z);
        dummy.scale.set(FEEL.glowRadiusM, 0.04, FEEL.glowRadiusM);
        dummy.updateMatrix();
        discs.setMatrixAt(glow, dummy.matrix);
        dummy.position.set(node.tip.x, node.tip.y + FEEL.beaconM / 2, node.tip.z);
        dummy.scale.set(FEEL.beaconWidthM, FEEL.beaconM, FEEL.beaconWidthM);
        dummy.updateMatrix();
        discs.setMatrixAt(glow + 1, dummy.matrix);
        glow += 2;
      }
      discs.count = glow;
      discs.instanceMatrix.needsUpdate = true;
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
    setCrates(crates): void {
      crateList = crates.flatMap(crateBoxes);
      flushStatic();
    },
    setPreview(ghost, list): void {
      const all = [...list];
      if (ghost) {
        const tone = ghost.empty ? FEEL.colours.idle : FEEL.colours.ghost;
        const [mast, head] = antennaBoxes(ghost.tip, ghost.baseY, tone, false, ghost.foot !== null);
        writeBox(SLOT.ghost, { ...mast, colour: tone });
        writeBox(SLOT.ghost + 1, head);
        if (ghost.foot) {
          // The riser: you stand here, the antenna goes up there.
          all.push({ from: { ...ghost.foot, y: ghost.foot.y + 1.4 }, to: ghost.tip, state: 'shaky' });
        }
      } else {
        writeBox(SLOT.ghost, null);
        writeBox(SLOT.ghost + 1, null);
      }
      boxes.instanceMatrix.needsUpdate = true;
      if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
      previewCount = preview.write(all);
    },
    setSigns(signs): void {
      signSprites.forEach((sprite, i) => {
        const sign = signs[i];
        if (!sign) {
          sprite.visible = false;
          return;
        }
        const key = `${sign.kind}:${sign.text}`;
        let entry = signTextures.get(key);
        if (!entry) {
          entry = signTexture(sign);
          signTextures.set(key, entry);
        }
        sprite.material.map = entry.texture;
        sprite.material.needsUpdate = true;
        sprite.position.set(sign.at.x, sign.at.y + 0.6, sign.at.z);
        sprite.scale.set(0.045 * entry.aspect, 0.045, 1);
        sprite.visible = true;
      });
    },
    setCarried(at, heading = 0, wobble = 0): void {
      if (!at) {
        writeBox(SLOT.carried, null);
        writeBox(SLOT.carried + 1, null);
      } else {
        const bx = at.x - Math.sin(heading) * 0.22;
        const bz = at.z - Math.cos(heading) * 0.22;
        writeBox(SLOT.carried, { x: bx, y: at.y + 1.75, z: bz, sx: 0.05, sy: 1.5, sz: 0.05, rz: wobble, rx: wobble * 0.6, colour: 0x2b2b2b });
        writeBox(SLOT.carried + 1, { x: bx - wobble * 0.75, y: at.y + 2.5, z: bz + wobble * 0.45, sx: 0.26, sy: 0.26, sz: 0.26, rx: 0.78, ry: 0.78, colour: FEEL.colours.good });
      }
      boxes.instanceMatrix.needsUpdate = true;
    },
    setDots(points): void {
      for (let i = 0; i < DOT_CAP; i += 1) {
        const point = points[i];
        writeBox(SLOT.dots + i, point ? { x: point.x, y: point.y, z: point.z, sx: FEEL.gmDotM, sy: FEEL.gmDotM, sz: FEEL.gmDotM, rx: 0.78, ry: 0.78, colour: FEEL.colours.gm } : null);
      }
      boxes.instanceMatrix.needsUpdate = true;
      if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
    },
    ring(at, radiusM, seconds): void {
      ringMesh.position.set(at.x, at.y, at.z);
      ringState = { t: 0, seconds, radiusM };
      ringMesh.visible = true;
    },
    update(dt, viewport): void {
      strings.mesh.material.resolution.set(viewport.width, viewport.height);
      preview.mesh.material.resolution.set(viewport.width, viewport.height);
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
      return { drawables: 5 + signSprites.filter((s) => s.visible).length, boxes: boxes.count, strings: stringCount, preview: previewCount };
    },
    dispose(): void {
      scene.remove(root);
      boxGeometry.dispose();
      boxMaterial.dispose();
      discGeometry.dispose();
      discMaterial.dispose();
      strings.dispose();
      preview.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
      for (const sprite of signSprites) sprite.material.dispose();
      for (const entry of signTextures.values()) entry.texture.dispose();
      signTextures.clear();
    },
  };
}
