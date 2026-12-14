/**
 * Props of the office in intro v2 (INTRO.md chapter 1): plaque and poster on the second
 * pillar, the cold haze under the ceiling, the wall switch "VOICE" with the grey sleeve, the
 * pizza in 64 slices (one draw call) with the roller cutter shaped like a little printing
 * press, the see-through slice of the insert, the printer with the zine, the badge reader at
 * the lift, the light inside the lift car and the orange hour flowers that DECLINE! leaves by
 * the phone. Static geometry plus handles for the timeline.
 */
import {
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Matrix4,
  type Object3D,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SphereGeometry,
  type Texture,
  TorusGeometry,
  Vector3,
} from 'three';
import { createRng } from '../../../util/random';
import { boxAt, merge } from './kit';
import {
  BADGE,
  COUNTER_Y,
  DESK,
  flowerSpots,
  LIFT,
  LIFT_CAR,
  PILLARS,
  PIZZA,
  PRINTER,
  ROOM,
  SWITCH,
} from './layout';
import {
  OFFICE_ART,
  OFFICE_PRINT_ART,
  paint,
  pizzaBox,
  pizzaTop,
  plaque,
  poster,
  swapInPicture,
  switchLabel,
  toTexture,
  zineCover,
} from './screens';

/** Handles of the v2 props. */
export interface OfficeProps {
  hazeMaterial: MeshBasicMaterial;
  switchToggle: Object3D;
  sleeve: Object3D;
  pizzaWhole: Mesh;
  pizzaSliced: Mesh;
  press: Object3D;
  hands: Object3D;
  insert: Object3D;
  zine: Object3D;
  zineHand: Object3D;
  badgeDisplay: MeshBasicMaterial;
  liftLight: PointLight;
  /** Orange hour flowers by the phone (DECLINE!'s kept hours); count set per shot. */
  flowers: InstancedMesh;
  stems: InstancedMesh;
  textures: Texture[];
}

const grey = (hex: number, roughness = 0.8): MeshStandardMaterial =>
  new MeshStandardMaterial({ color: hex, roughness });

/** Plaque and poster on the south face of the second pillar, facing the aisle camera. */
function pillarSigns(root: Group, textures: Texture[], scale: number): void {
  const pillar = PILLARS[1];
  const face = pillar.z + 0.226;
  const [qw, qh] = [Math.round(512 * scale), Math.round(160 * scale)];
  const [pw, ph] = [Math.round(384 * scale), Math.round(512 * scale)];
  const plaqueTex = toTexture(plaque(qw, qh));
  const posterTex = toTexture(poster(pw, ph));
  // The painted steel plaque and hourglass poster, at the planes' own aspects (3.2 and 0.75).
  swapInPicture(OFFICE_ART.plaque, plaqueTex, (image) => plaque(qw, qh, image));
  swapInPicture(OFFICE_ART.poster, posterTex, (image) => poster(pw, ph, image));
  textures.push(plaqueTex, posterTex);
  const plate = new Mesh(
    new PlaneGeometry(0.4, 0.125),
    new MeshStandardMaterial({ map: plaqueTex, roughness: 0.35, metalness: 0.6 }),
  );
  plate.position.set(pillar.x, 1.86, face);
  plate.name = 'office-plaque';
  root.add(plate);
  const frame = new Mesh(
    new PlaneGeometry(0.4, 0.533),
    new MeshStandardMaterial({ map: posterTex, roughness: 0.7 }),
  );
  frame.position.set(pillar.x, 1.32, face);
  frame.name = 'office-poster';
  root.add(frame);
}

/** Two faint planes under the ceiling: the cold grey haze (never a lit cigar). */
function haze(root: Group, textures: Texture[]): MeshBasicMaterial {
  const p = paint(256, 256);
  const rng = createRng('intro:office:haze');
  const image = p.g.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i += 1) {
    const x = i % 256;
    const y = Math.floor(i / 256);
    const wave = 0.5 + 0.25 * Math.sin(x * 0.05 + Math.sin(y * 0.03) * 2) + 0.15 * rng.next();
    image.data[i * 4] = 220;
    image.data[i * 4 + 1] = 222;
    image.data[i * 4 + 2] = 224;
    image.data[i * 4 + 3] = Math.round(255 * Math.min(Math.max(wave, 0), 1));
  }
  p.g.putImageData(image, 0, 0);
  const tex = toTexture(p, undefined, true);
  tex.repeat.set(3, 2);
  textures.push(tex);
  const material = new MeshBasicMaterial({
    map: tex,
    color: 0xd8dadc,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    side: DoubleSide,
  });
  for (const y of [ROOM.heightM - 0.32, ROOM.heightM - 0.14]) {
    const size = new PlaneGeometry(ROOM.maxX - ROOM.minX, ROOM.maxZ - ROOM.minZ);
    const plane = new Mesh(size, material);
    plane.rotation.x = Math.PI / 2;
    plane.position.set(0, y, 0);
    plane.renderOrder = 4;
    plane.name = 'office-haze';
    root.add(plane);
  }
  return material;
}

/** Wall switch with its brass label and the grey sleeve that will reach for it. */
function wallSwitch(
  root: Group,
  textures: Texture[],
): { toggle: Object3D; sleeve: Object3D } {
  const labelTex = toTexture(switchLabel());
  textures.push(labelTex);
  swapInPicture(OFFICE_PRINT_ART.switch, labelTex, (image) => switchLabel(256, 96, image));
  const plate = new Mesh(boxAt(0.012, 0.12, 0.08), grey(0xd6d6d2, 0.5));
  plate.position.set(SWITCH.x - 0.006, SWITCH.y - 0.06, SWITCH.z);
  root.add(plate);
  const toggle = new Mesh(boxAt(0.02, 0.04, 0.022), grey(0x9c9c98, 0.4));
  toggle.position.set(SWITCH.x - 0.016, SWITCH.y - 0.02, SWITCH.z);
  root.add(toggle);
  const label = new Mesh(
    new PlaneGeometry(0.13, 0.05),
    new MeshStandardMaterial({ map: labelTex, roughness: 0.35, metalness: 0.55 }),
  );
  label.rotation.y = -Math.PI / 2;
  label.position.set(SWITCH.x - 0.004, SWITCH.y - 0.12, SWITCH.z);
  root.add(label);
  const sleeve = new Group();
  const arm = new CylinderGeometry(0.055, 0.065, 0.62, 12);
  arm.rotateZ(Math.PI / 2);
  arm.translate(-0.31, 0, 0);
  const cuff = new CylinderGeometry(0.058, 0.058, 0.04, 12);
  cuff.rotateZ(Math.PI / 2);
  cuff.translate(-0.02, 0, 0);
  const sleeveMesh = new Mesh(merge([arm, cuff]), grey(0x6b6d70, 0.85));
  const glove = new Mesh(boxAt(0.09, 0.05, 0.075, 0.04, -0.025, 0), grey(0x8e8f90, 0.7));
  const finger = new Mesh(boxAt(0.05, 0.02, 0.022, 0.1, -0.01, 0), grey(0x8e8f90, 0.7));
  sleeve.add(sleeveMesh, glove, finger);
  sleeve.name = 'office-grey-sleeve';
  sleeve.visible = false;
  root.add(sleeve);
  return { toggle, sleeve };
}

/** Flat pizza sectors with gaps between them, as triangles in the xz plane, facing up. */
function wedges(count: number, radius: number, gap: number): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const steps = 3;
  for (let i = 0; i < count; i += 1) {
    const a0 = (i / count) * Math.PI * 2 + gap / 2;
    const a1 = ((i + 1) / count) * Math.PI * 2 - gap / 2;
    for (let k = 0; k < steps; k += 1) {
      const b0 = a0 + ((a1 - a0) * k) / steps;
      const b1 = a0 + ((a1 - a0) * (k + 1)) / steps;
      const pts = [
        [0, 0],
        [Math.cos(b1) * radius, Math.sin(b1) * radius],
        [Math.cos(b0) * radius, Math.sin(b0) * radius],
      ];
      for (const [x, z] of pts) {
        positions.push(x, 0, z);
        normals.push(0, 1, 0);
        uvs.push(0.5 + x / (2 * radius), 0.5 - z / (2 * radius));
      }
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  out.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  out.computeBoundingSphere();
  return out;
}

/** One thin pizza slice: a sector of `angle` radians pointing along +x, in the xz plane. */
function sector(radius: number, angle: number): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const steps = 4;
  for (let k = 0; k < steps; k += 1) {
    const b0 = -angle / 2 + (angle * k) / steps;
    const b1 = -angle / 2 + (angle * (k + 1)) / steps;
    const pts = [
      [0, 0],
      [Math.cos(b1) * radius, Math.sin(b1) * radius],
      [Math.cos(b0) * radius, Math.sin(b0) * radius],
    ];
    for (const [x, z] of pts) {
      positions.push(x, 0, z);
      normals.push(0, 1, 0);
      uvs.push(0.5 + x / (2 * radius), 0.5 - z / (2 * radius));
    }
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(positions, 3));
  out.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  out.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  out.computeBoundingSphere();
  return out;
}

/**
 * Canvas side of the pizza top: 1024 on the high tier, where s05c shows it across the main
 * panel, 512 on medium and 256 on low.
 */
export function pizzaTopSize(quality: 'low' | 'medium' | 'high'): number {
  return quality === 'high' ? 1024 : quality === 'medium' ? 512 : 256;
}

/** Pizza on its box on the counter, whole and in 64 hair-thin slices, and the little press. */
function pizza(
  root: Group,
  textures: Texture[],
  scale: number,
  quality: 'low' | 'medium' | 'high',
): { whole: Mesh; sliced: Mesh; press: Object3D; hands: Object3D } {
  const topSize = pizzaTopSize(quality);
  const lid = Math.round(512 * scale);
  const topTex = toTexture(pizzaTop(topSize));
  const boxTex = toTexture(pizzaBox(lid, lid));
  textures.push(topTex, boxTex);
  swapInPicture(OFFICE_PRINT_ART.pizza, topTex, (image) => pizzaTop(topSize, image));
  swapInPicture(OFFICE_PRINT_ART.lid, boxTex, (image) => pizzaBox(lid, lid, image));
  const box = new Mesh(
    boxAt(0.5, 0.012, 0.5),
    [grey(0xb9ab92), grey(0xb9ab92), new MeshStandardMaterial({ map: boxTex, roughness: 0.9 })]
      .concat([grey(0xb9ab92), grey(0xb9ab92), grey(0xb9ab92)]),
  );
  box.position.set(PIZZA.x, COUNTER_Y, PIZZA.z);
  root.add(box);
  const top = new MeshStandardMaterial({ map: topTex, roughness: 0.92, color: 0xffaa52 });
  const disc = new CircleGeometry(PIZZA.radiusM, 48);
  disc.rotateX(-Math.PI / 2);
  const whole = new Mesh(disc, top);
  // Lift the cheese clear of the lid and keep a toasted edge visible after the cut.
  const crust = new Mesh(
    new CylinderGeometry(PIZZA.radiusM + 0.006, PIZZA.radiusM, 0.005, 64),
    new MeshStandardMaterial({ color: 0xb96122, roughness: 1 }),
  );
  crust.position.set(PIZZA.x, PIZZA.y + 0.0025, PIZZA.z);
  root.add(crust);
  whole.position.set(PIZZA.x, PIZZA.y + 0.006, PIZZA.z);
  whole.name = 'office-pizza-whole';
  root.add(whole);
  const sliced = new Mesh(wedges(PIZZA.slices, PIZZA.radiusM, 0.012), top);
  sliced.position.set(PIZZA.x, PIZZA.y + 0.006, PIZZA.z);
  sliced.name = 'office-pizza-64';
  sliced.visible = false;
  root.add(sliced);
  // The roller cutter is a little printing press: frame, roller, crank.
  const press = new Group();
  const frame = merge([
    boxAt(0.03, 0.09, 0.03, -0.11, 0, -0.05),
    boxAt(0.03, 0.09, 0.03, 0.11, 0, -0.05),
    boxAt(0.25, 0.025, 0.05, 0, 0.09, -0.05),
  ]);
  press.add(new Mesh(frame, grey(0x3a3c3f, 0.5)));
  const roller = new CylinderGeometry(0.035, 0.035, 0.2, 16);
  roller.rotateZ(Math.PI / 2);
  roller.translate(0, 0.035, -0.05);
  press.add(new Mesh(roller, grey(0x9da2a7, 0.3)));
  const crank = new TorusGeometry(0.035, 0.007, 6, 12);
  crank.translate(0.14, 0.11, -0.05);
  press.add(new Mesh(crank, grey(0x3a3c3f, 0.5)));
  press.name = 'office-pizza-press';
  root.add(press);
  // The manager's sleeves reach in from the north edge of the panel.
  const hands = new Group();
  for (const side of [-1, 1]) {
    const arm = new CylinderGeometry(0.045, 0.05, 0.5, 10);
    arm.rotateX(Math.PI / 2);
    arm.translate(side * 0.1, 0.12, -0.3);
    const fist = boxAt(0.06, 0.05, 0.07, side * 0.1, 0.09, -0.06);
    hands.add(new Mesh(merge([arm]), grey(0x55575a)), new Mesh(fist, grey(0x8e8f90, 0.7)));
  }
  hands.name = 'office-manager-hands';
  root.add(hands);
  return { whole, sliced, press, hands };
}

/** The insert: one slice held up against a ceiling panel; the light shines through it. */
function insert(root: Group, textures: Texture[]): Object3D {
  const p = pizzaTop(256);
  const tex = toTexture(p);
  textures.push(tex);
  swapInPicture(OFFICE_PRINT_ART.pizza, tex, (image) => pizzaTop(256, image));
  const group = new Group();
  // See-through, but solid enough to get its ink line: it writes depth.
  const slice = new Mesh(
    sector(0.34, 0.47),
    new MeshBasicMaterial({
      map: tex,
      color: new Color(0xffac55),
      transparent: true,
      opacity: 0.85,
      side: DoubleSide,
    }),
  );
  // Held up by its crust: the tip points up, the face turned to the camera below.
  const normal = new Vector3(0, -0.45, -1).normalize();
  const down = new Vector3(0, -1, 0).addScaledVector(normal, normal.y).normalize();
  const side = new Vector3().crossVectors(down, normal);
  slice.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(down, normal, side));
  slice.position.set(0, 0.17, 0);
  group.add(slice);
  const hand = new Mesh(new CapsuleGeometry(0.035, 0.08, 4, 8), grey(0x8e8f90, 0.7));
  hand.position.set(0, -0.2, 0.01);
  group.add(hand);
  const sleeve = new Mesh(new CylinderGeometry(0.045, 0.05, 0.4, 10), grey(0x4a4c4f));
  sleeve.position.set(0, -0.44, 0.03);
  group.add(sleeve);
  group.position.set(-6.0, 2.12, 4.62);
  group.name = 'office-slice-insert';
  group.visible = false;
  root.add(group);
  return group;
}

/** The printer on its cabinet, the zine it pushes out and the hand that takes it. */
function printer(
  root: Group,
  textures: Texture[],
  scale: number,
): { zine: Object3D; hand: Object3D } {
  const y = PRINTER.cabinetY;
  root.add(new Mesh(boxAt(0.62, y, 0.5, PRINTER.x, 0, PRINTER.z), grey(0x7c7f82, 0.6)));
  const body = merge([
    boxAt(0.52, 0.22, 0.42, PRINTER.x, y, PRINTER.z),
    boxAt(0.36, 0.02, 0.16, PRINTER.x, y + 0.08, PRINTER.z - 0.27),
  ]);
  root.add(new Mesh(body, grey(0xc4c6c8, 0.5)));
  root.add(new Mesh(boxAt(0.4, 0.012, 0.012, PRINTER.x, y + 0.13, PRINTER.z - 0.215),
    grey(0x222324, 0.4)));
  // The painted zine (512x720) at its own pixels on medium and high, half on low.
  const [zw, zh] = [Math.round(512 * scale), Math.round(720 * scale)];
  const coverTex = toTexture(zineCover(zw, zh));
  textures.push(coverTex);
  swapInPicture(OFFICE_PRINT_ART.zine, coverTex, (image) => zineCover(zw, zh, image));
  const pages = grey(0xe8e6df, 0.9);
  const cover = new MeshStandardMaterial({ map: coverTex, roughness: 0.8 });
  const zine = new Mesh(boxAt(0.15, 0.012, 0.21), [pages, pages, cover, pages, pages, pages]);
  zine.name = 'office-zine';
  root.add(zine);
  const hand = new Group();
  const palm = new Mesh(boxAt(0.08, 0.03, 0.1, 0, 0, 0), grey(0x8e8f90, 0.7));
  const sleeve = new CylinderGeometry(0.045, 0.05, 0.36, 10);
  sleeve.rotateX(Math.PI / 2 - 0.5);
  sleeve.translate(0, 0.08, -0.2);
  hand.add(palm, new Mesh(sleeve, grey(0x2a2c30)));
  hand.name = 'office-zine-hand';
  hand.visible = false;
  root.add(hand);
  return { zine, hand };
}

/** Badge reader beside the lift with its small display. */
function badgeReader(root: Group): MeshBasicMaterial {
  const box = boxAt(0.09, 0.13, 0.035, BADGE.x, BADGE.y - 0.065, BADGE.z);
  root.add(new Mesh(box, grey(0x2c2e31)));
  const display = new MeshBasicMaterial({ color: 0x8fa38f, toneMapped: false });
  const screen = new Mesh(new PlaneGeometry(0.06, 0.035), display);
  screen.rotation.y = Math.PI;
  screen.position.set(BADGE.x, BADGE.y + 0.02, BADGE.z - 0.019);
  root.add(screen);
  return display;
}

/** Light panel and a point light inside the lift car, so the Grey Gentlemen read in s03. */
function liftLight(root: Group): PointLight {
  const panel = new Mesh(
    new PlaneGeometry(1.2, 0.8),
    new MeshBasicMaterial({ color: 0xf2f4f6, toneMapped: false }),
  );
  panel.rotation.x = Math.PI / 2;
  panel.position.set(LIFT.x, LIFT.heightM + 0.18, (LIFT_CAR.minZ + LIFT_CAR.maxZ) / 2);
  root.add(panel);
  const light = new PointLight(0xf2f4ff, 0, 4, 1.6);
  light.position.set(LIFT.x, LIFT.heightM + 0.05, (LIFT_CAR.minZ + LIFT_CAR.maxZ) / 2);
  root.add(light);
  return light;
}

/** Build every v2 prop under root. */
export function buildProps(root: Group, quality: 'low' | 'medium' | 'high'): OfficeProps {
  const scale = quality === 'low' ? 0.5 : 1;
  const textures: Texture[] = [];
  pillarSigns(root, textures, scale);
  const hazeMaterial = haze(root, textures);
  const sw = wallSwitch(root, textures);
  const pz = pizza(root, textures, scale, quality);
  const slice = insert(root, textures);
  const pr = printer(root, textures, scale);
  const badgeDisplay = badgeReader(root);
  const light = liftLight(root);
  const bloom = hourFlowers(root);
  return {
    hazeMaterial,
    switchToggle: sw.toggle,
    sleeve: sw.sleeve,
    pizzaWhole: pz.whole,
    pizzaSliced: pz.sliced,
    press: pz.press,
    hands: pz.hands,
    insert: slice,
    zine: pr.zine,
    zineHand: pr.hand,
    badgeDisplay,
    liftLight: light,
    flowers: bloom.flowers,
    stems: bloom.stems,
    textures,
  };
}

/**
 * The kept hours of DECLINE! as small orange flowers by the phone, leaning towards it: flat
 * unlit orange, so the noir grade keeps them in colour next to the phone's glow.
 */
function hourFlowers(root: Group): { flowers: InstancedMesh; stems: InstancedMesh } {
  const spots = flowerSpots();
  const head = new SphereGeometry(0.024, 10, 6);
  head.scale(1, 0.45, 1);
  head.translate(0, 0.085, 0);
  const stem = new CylinderGeometry(0.0025, 0.003, 0.085, 5);
  stem.translate(0, 0.0425, 0);
  const flowers = new InstancedMesh(
    head,
    new MeshBasicMaterial({ color: 0xf7931a, toneMapped: false }),
    spots.length,
  );
  const stems = new InstancedMesh(stem, grey(0x2f3a2a), spots.length);
  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  spots.forEach((spot, i) => {
    e.set(spot.lean, spot.yaw, 0, 'YXZ');
    q.setFromEuler(e);
    m.compose(new Vector3(spot.x, DESK.heightM, spot.z), q, new Vector3(1, 1, 1));
    flowers.setMatrixAt(i, m);
    stems.setMatrixAt(i, m);
  });
  flowers.name = 'office-hour-flowers';
  stems.name = 'office-hour-stems';
  flowers.count = 0;
  stems.count = 0;
  flowers.frustumCulled = false;
  stems.frustumCulled = false;
  root.add(flowers, stems);
  return { flowers, stems };
}
