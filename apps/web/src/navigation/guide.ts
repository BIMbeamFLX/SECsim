/**
 * The guide in the world: a chevron floating ahead of the player along the route (GTA style) and
 * a route line on the road a few dozen metres ahead. Two draw calls, both depth-tested and unlit
 * (the same colour day and night), no shadows. Geometry is rewritten at most 15 times a second.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
  RGBAFormat,
  Shape,
  SRGBColorSpace,
  type Scene,
} from 'three';
import { type Manoeuvre, pointAt, type Route } from './route';

/** Tunables of the guide. */
export const GUIDE_LOOK = {
  colour: 0xff9a1f,
  edgeColour: 0x7a3300,
  /** The chevron floats this far ahead along the route and this high, per mode, metres. */
  aheadM: { ride: 10, foot: 5 },
  heightM: { ride: 1.2, foot: 0.25 },
  /** Size of the chevron, metres (tip to back), per mode. */
  sizeM: { ride: 1.0, foot: 0.75 },
  /** On the scooter it floats this much farther ahead per m/s, up to aheadExtraMaxM, metres. */
  aheadPerMps: 0.25,
  aheadExtraMaxM: 5,
  /** It points at the route this far beyond itself, metres. */
  aimM: 7,
  /**
   * It starts turning into the next turn this far before the corner (from the chevron),
   * metres, and this many seconds ahead at speed, whichever is more: readable at 60 km/h.
   */
  previewM: 30,
  previewS: 2.6,
  /** It never floats closer than this to the rider (it would clip the scooter), metres. */
  clearAheadM: 5,
  /** Front edge tilted up towards the camera, radians. */
  tiltRad: { ride: 0.42, foot: 0 },
  /** Turn rate of the smoothed heading, 1/s. */
  turnRate: 7,
  bobM: 0.07,
  /** No chevron when less than this of the route is left, metres (the beacon takes over). */
  hideBelowM: 16,
  /** Route line: from this far ahead to this far, metres, sampled every stepM. */
  lineFromM: 5,
  lineToM: 60,
  lineStepM: 2,
  lineHalfWidthM: 0.42,
  lineLiftM: 0.14,
  /** Length of one chevron of the line texture, metres. */
  lineRepeatM: 4.0,
  /** Redraws per second of the geometry. */
  rate: 15,
} as const;

/** Ground height under a point, near a height hint (decks and bridges). */
export type GroundAt = (x: number, z: number, yHint: number) => number;

/** State the guide draws each frame. */
export interface GuideFrame {
  route: Route | null;
  progressM: number;
  mode: 'ride' | 'foot';
  /** Player position (y is the ground hint), heading (0 looks +z) and speed, m/s. */
  x?: number;
  y: number;
  z?: number;
  heading?: number;
  speed?: number;
  /** The route lies behind the scooter: the chevron floats ahead and points back, no line. */
  turnAround?: boolean;
  /** The next manoeuvre, so the chevron leans into it early. */
  next?: Manoeuvre | null;
  /** Show at all (no cinematic, no beat, HUD shown). */
  visible: boolean;
  /** Show the route line too (the setting). */
  line: boolean;
  /** 0 at night, 1 by day: unlit colours are dimmed at night so they do not glare. */
  daylight?: number;
}

/** Brightness of the unlit guide colours by daylight (0 night, 1 day). */
export function guideBrightness(daylight: number): { arrow: number; line: number } {
  const d = Math.min(Math.max(daylight, 0), 1);
  return { arrow: 0.72 + 0.28 * d, line: 0.5 + 0.4 * d };
}

/** Heading of the route at s, radians (0 looks +z), from a short chord around s. */
function routeHeading(route: Pick<Route, 'points' | 's'>, s: number, span: number): number {
  const a = pointAt(route, s);
  const b = pointAt(route, s + span);
  return Math.atan2(b.x - a.x, b.z - a.z);
}

const smooth = (t: number): number => {
  const c = Math.min(Math.max(t, 0), 1);
  return c * c * (3 - 2 * c);
};

/**
 * Where the chevron floats and where it points. Pure. It sits ahead along the route, leans
 * into the next turn from previewM before the corner, never sits on the rider, and when the
 * route lies behind the scooter it floats ahead of it pointing back (a U-turn arrow).
 */
export function chevronPose(
  route: Pick<Route, 'points' | 's' | 'length'>,
  frame: Pick<GuideFrame, 'progressM' | 'mode' | 'x' | 'z' | 'heading' | 'speed' | 'turnAround'
    | 'next'>,
): { x: number; z: number; heading: number } {
  const mode = frame.mode;
  const speed = Math.abs(frame.speed ?? 0);
  const ahead = GUIDE_LOOK.aheadM[mode] + (mode === 'ride'
    ? Math.min(speed * GUIDE_LOOK.aheadPerMps, GUIDE_LOOK.aheadExtraMaxM)
    : 0);
  const known = frame.x !== undefined && frame.z !== undefined && frame.heading !== undefined;
  const px = frame.x ?? 0;
  const pz = frame.z ?? 0;
  const ph = frame.heading ?? 0;
  if (known && frame.turnAround) {
    const x = px + Math.sin(ph) * ahead;
    const z = pz + Math.cos(ph) * ahead;
    const back = pointAt(route, frame.progressM + 10);
    return { x, z, heading: Math.atan2(back.x - x, back.z - z) };
  }
  const aheadS = frame.progressM + ahead;
  let at = pointAt(route, aheadS);
  let heading = routeHeading(route, aheadS, GUIDE_LOOK.aimM);
  const next = frame.next;
  if (next && next.kind !== 'arrive') {
    const toCorner = next.s - aheadS;
    const preview = Math.max(GUIDE_LOOK.previewM, speed * GUIDE_LOOK.previewS);
    if (toCorner > 0 && toCorner < preview) {
      const approach = routeHeading(route, next.s - 10, 9);
      const k = smooth(1 - toCorner / preview);
      heading = approach - k * (next.angleDeg * Math.PI) / 180;
    }
  }
  if (known && mode === 'ride') {
    // Behind or on the rider (a route that bends back, a fresh reroute): float ahead instead.
    const along = (at.x - px) * Math.sin(ph) + (at.z - pz) * Math.cos(ph);
    if (along < 0 || Math.hypot(at.x - px, at.z - pz) < GUIDE_LOOK.clearAheadM) {
      at = { x: px + Math.sin(ph) * ahead, z: pz + Math.cos(ph) * ahead };
      const aim = pointAt(route, aheadS + GUIDE_LOOK.aimM);
      heading = Math.atan2(aim.x - at.x, aim.z - at.z);
    }
  }
  return { x: at.x, z: at.z, heading };
}

/** The guide meshes. */
export interface Guide {
  readonly object: Group;
  update(dt: number, frame: GuideFrame): void;
  /** For tests and the debug API: what is drawn. */
  state(): { arrow: boolean; lineVertices: number; heading: number };
  dispose(): void;
}

/** Chevron outline pointing +y in its plane, 1 m from tip to back. */
function chevronShape(): Shape {
  const shape = new Shape();
  shape.moveTo(0, 0.62);
  shape.lineTo(0.62, -0.02);
  shape.lineTo(0.62, -0.38);
  shape.lineTo(0, 0.2);
  shape.lineTo(-0.62, -0.38);
  shape.lineTo(-0.62, -0.02);
  shape.closePath();
  return shape;
}

/** Chevron solid: caps bright, sides dark (vertex colours), lying flat, tip towards +z. */
export function buildChevronGeometry(): BufferGeometry {
  const geometry = new ExtrudeGeometry(chevronShape(), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
  });
  // Lay it down: shape y becomes +z (forward), the extrusion hangs below y = 0; then centre it.
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, 0.09, -0.12);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  const colours = new Float32Array(normals.count * 3);
  const bright = new Color(GUIDE_LOOK.colour);
  const edge = new Color(GUIDE_LOOK.edgeColour);
  for (let i = 0; i < normals.count; i += 1) {
    const ny = normals.getY(i);
    const c = ny > 0.5 ? bright : ny < -0.5 ? edge : edge.clone().lerp(bright, 0.25);
    colours.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Texture of the route line: spaced orange chevrons pointing along +v,
 * outlined dark so they read on pale paving. Generated, no canvas.
 */
export function buildLineTexture(width = 32, height = 64): DataTexture {
  const data = new Uint8Array(width * height * 4);
  const bright = new Color(GUIDE_LOOK.colour);
  const dark = new Color(GUIDE_LOOK.edgeColour);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height;
      const across = Math.abs(u - 0.5) * 2;
      // Chevron band: f rises towards the tip at the centre line.
      const f = v + across * 0.14;
      const band = f > 0.48 && f < 0.56;
      const rim = !band && f > 0.455 && f < 0.585;
      const edgeFade = Math.min(1, (1 - across) * 5);
      let colour = bright;
      let alpha = 0;
      if (band) alpha = 1;
      else if (rim) {
        colour = dark;
        alpha = 0.85;
      }
      const i = (y * width + x) * 4;
      data[i] = Math.round(colour.r ** (1 / 2.2) * 255);
      data[i + 1] = Math.round(colour.g ** (1 / 2.2) * 255);
      data[i + 2] = Math.round(colour.b ** (1 / 2.2) * 255);
      data[i + 3] = Math.round(alpha * edgeFade * 255);
    }
  }
  const texture = new DataTexture(data, width, height, RGBAFormat);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Number of samples of the route line. */
export const LINE_SAMPLES =
  Math.floor((GUIDE_LOOK.lineToM - GUIDE_LOOK.lineFromM) / GUIDE_LOOK.lineStepM) + 1;

/**
 * Vertices of the route line from `fromS` to `toS` along the route: two per sample (left,
 * right), with uv (across, along in repeats) and an alpha that fades in and out. Pure.
 */
export function lineStrip(
  route: Pick<Route, 'points' | 's' | 'length'>,
  fromS: number,
  toS: number,
  ground: (x: number, z: number) => number,
): { positions: number[]; uvs: number[]; alphas: number[]; count: number } {
  const positions: number[] = [];
  const uvs: number[] = [];
  const alphas: number[] = [];
  const end = Math.min(toS, route.length);
  const start = Math.min(fromS, end);
  let count = 0;
  const step = GUIDE_LOOK.lineStepM;
  const half = GUIDE_LOOK.lineHalfWidthM;
  for (let s = start; s <= end + 1e-6 && count < LINE_SAMPLES; s += step) {
    const p = pointAt(route, s);
    const a = pointAt(route, s - 1.5);
    const b = pointAt(route, s + 1.5);
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    const length = Math.hypot(dx, dz) || 1;
    dx /= length;
    dz /= length;
    // Left of the direction of travel (x east, z south): (dz, -dx).
    const lx = dz * half;
    const lz = -dx * half;
    const leftY = ground(p.x + lx, p.z + lz) + GUIDE_LOOK.lineLiftM;
    const rightY = ground(p.x - lx, p.z - lz) + GUIDE_LOOK.lineLiftM;
    positions.push(p.x + lx, leftY, p.z + lz, p.x - lx, rightY, p.z - lz);
    const v = s / GUIDE_LOOK.lineRepeatM;
    uvs.push(0, v, 1, v);
    // The stretch right ahead of the scooter stays faint: it fills the screen in a narrow street.
    const fadeIn = Math.min(1, 0.15 + (s - start) / 12);
    const fadeOut = Math.min(1, (toS - s) / 14, (route.length - s) / 4);
    const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
    alphas.push(alpha, alpha);
    count += 1;
  }
  return { positions, uvs, alphas, count };
}

/** Build the guide; its meshes stay in the scene (empty when off), so no program links late. */
export function createGuide(scene: Scene, groundAt: GroundAt): Guide {
  const object = new Group();
  object.name = 'navigation-guide';

  const arrowMaterial = new MeshBasicMaterial({
    name: 'nav-chevron',
    vertexColors: true,
    toneMapped: false,
    fog: false,
  });
  const arrow = new Mesh(buildChevronGeometry(), arrowMaterial);
  arrow.name = 'nav-chevron';
  arrow.castShadow = false;
  arrow.receiveShadow = false;
  arrow.renderOrder = 3;
  object.add(arrow);

  const lineGeometry = new BufferGeometry();
  const positions = new Float32Array(LINE_SAMPLES * 2 * 3);
  const uvs = new Float32Array(LINE_SAMPLES * 2 * 2);
  const colours = new Float32Array(LINE_SAMPLES * 2 * 4).fill(1);
  lineGeometry.setAttribute('position', new BufferAttribute(positions, 3));
  lineGeometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  lineGeometry.setAttribute('color', new BufferAttribute(colours, 4));
  const indices: number[] = [];
  for (let i = 0; i + 1 < LINE_SAMPLES; i += 1) {
    const o = i * 2;
    indices.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  }
  lineGeometry.setIndex(indices);
  lineGeometry.setDrawRange(0, 0);
  const lineTexture = buildLineTexture();
  const lineMaterial = new MeshBasicMaterial({
    name: 'nav-route-line',
    map: lineTexture,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const line = new Mesh(lineGeometry, lineMaterial);
  line.name = 'nav-route-line';
  line.frustumCulled = false;
  line.castShadow = false;
  line.receiveShadow = false;
  line.renderOrder = 2;
  object.add(line);
  scene.add(object);

  let heading = 0;
  let headingSet = false;
  let clock = 0;
  let sinceDraw = Infinity;
  let shownArrow = false;
  let lineVertices = 0;
  // The chevron keeps its mesh visible: hidden by a zero draw range instead of `visible`, so the
  // shader warm-up links its program with the rest of the scene.
  const arrowIndexCount = arrow.geometry.index?.count ?? arrow.geometry.getAttribute('position').count;
  const hideArrow = (): void => {
    arrow.geometry.setDrawRange(0, 0);
    shownArrow = false;
  };
  hideArrow();

  return {
    object,
    update(dt: number, frame: GuideFrame): void {
      clock += dt;
      sinceDraw += dt;
      const route = frame.route;
      const left = route ? route.length - frame.progressM : 0;
      if (!route || !frame.visible || left < GUIDE_LOOK.hideBelowM) {
        hideArrow();
        if (lineVertices > 0) {
          lineGeometry.setDrawRange(0, 0);
          lineVertices = 0;
        }
        headingSet = false;
        return;
      }
      const glow = guideBrightness(frame.daylight ?? 1);
      arrowMaterial.color.setScalar(glow.arrow);
      lineMaterial.color.setScalar(glow.line);
      const mode = frame.mode;
      const pose = chevronPose(route, frame);
      const at = pose;
      const want = pose.heading;
      if (!headingSet) {
        heading = want;
        headingSet = true;
      } else {
        const delta = Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
        heading += delta * Math.min(1, dt * GUIDE_LOOK.turnRate);
      }
      const ground = groundAt(at.x, at.z, frame.y);
      const size = GUIDE_LOOK.sizeM[mode];
      arrow.position.set(
        at.x,
        ground + GUIDE_LOOK.heightM[mode] + Math.sin(clock * 3) * GUIDE_LOOK.bobM,
        at.z,
      );
      arrow.rotation.set(0, 0, 0);
      arrow.rotation.order = 'YXZ';
      arrow.rotation.y = heading;
      arrow.rotation.x = -GUIDE_LOOK.tiltRad[mode];
      arrow.scale.setScalar(size);
      if (!shownArrow) {
        arrow.geometry.setDrawRange(0, arrowIndexCount);
        shownArrow = true;
      }

      // Turning around: the line lies behind the scooter and would only point down the screen.
      if (!frame.line || frame.turnAround) {
        if (lineVertices > 0) {
          lineGeometry.setDrawRange(0, 0);
          lineVertices = 0;
        }
        return;
      }
      if (sinceDraw < 1 / GUIDE_LOOK.rate && lineVertices > 0) return;
      sinceDraw = 0;
      const strip = lineStrip(
        route,
        frame.progressM + GUIDE_LOOK.lineFromM,
        frame.progressM + GUIDE_LOOK.lineToM,
        (x, z) => groundAt(x, z, frame.y),
      );
      positions.set(strip.positions);
      uvs.set(strip.uvs);
      for (let i = 0; i < strip.alphas.length; i += 1) colours[i * 4 + 3] = strip.alphas[i];
      lineGeometry.getAttribute('position').needsUpdate = true;
      lineGeometry.getAttribute('uv').needsUpdate = true;
      lineGeometry.getAttribute('color').needsUpdate = true;
      lineVertices = strip.count * 2;
      lineGeometry.setDrawRange(0, Math.max(strip.count - 1, 0) * 6);
    },
    state() {
      return { arrow: shownArrow, lineVertices, heading };
    },
    dispose(): void {
      object.removeFromParent();
      arrow.geometry.dispose();
      arrowMaterial.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      lineTexture.dispose();
    },
  };
}
