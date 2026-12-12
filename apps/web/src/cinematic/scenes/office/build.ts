/**
 * Static geometry of the office set: room shell, windows, desks, partitions, monitors, chairs,
 * meeting room, kitchenette, lift and clock. Animated parts are returned as handles.
 */
import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LatheGeometry,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  type ShaderMaterial,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  type Texture,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { withArt2d } from '../../../art2d';
import { iconImage, type IconPaint, loadIconImage } from '../../../ui/iconCanvas';
import { KITCHEN_SIGN_ICON } from '../../../ui/iconSlots';
import { createRng } from '../../../util/random';
import { lineText } from '../../script/text';
import { createRainGlass } from './glass';
import { boxAt, boxBetween, instances, merge, type Place, scaleUv } from './kit';
import {
  CLOCK,
  colleagues,
  COOLER,
  DESK,
  DESK_X,
  deskPlaces,
  DRESSING,
  KITCHEN,
  LIFT,
  MEETING,
  MEETING_SEATS,
  PILLARS,
  PLANT,
  PLAYER_DESK,
  ROOM,
  ROW_Z,
  SCARF_DESK,
  seatOf,
} from './layout';
import {
  calendarScreen,
  carpet,
  ceilingTiles,
  clockFace,
  fabric,
  greyCity,
  OFFICE_ART,
  OFFICE_PRINT_ART,
  type Paint,
  type Picture,
  paint,
  plateSign,
  SCREEN_ASPECT,
  sign,
  signLines,
  swapInPicture,
  toTexture,
  workScreen,
} from './screens';

/** Base placement of one colleague, for the head pop and idle motion. */
export interface ColleagueBase {
  torso: Place;
  head: Place;
  delay: number;
  phase: number;
}

/** Handles to everything the timeline moves. */
export interface OfficeParts {
  root: Group;
  panels: MeshBasicMaterial;
  brokenPanel: Mesh;
  glass: ShaderMaterial[];
  hourHand: Object3D;
  minuteHand: Object3D;
  liftLeft: Object3D;
  liftRight: Object3D;
  playerChair: Object3D;
  playerScreen: MeshBasicMaterial;
  /** Screen of the colleague with the scarf (s05b): work, then suspended. */
  scarfScreen: MeshBasicMaterial;
  /** Where the scarf colleague's screen is, for the lettering anchor. */
  scarfScreenAt: Vector3;
  torsos: InstancedMesh;
  heads: InstancedMesh;
  hair: InstancedMesh;
  leaves: InstancedMesh;
  leafMaterial: MeshStandardMaterial;
  phone: Object3D;
  glow: Mesh;
  mug: Object3D;
  /**
   * The meeting-room whiteboard: its canvas, texture and the painted board under the chart
   * once it has loaded (null until then, and when it fails).
   */
  whiteboard: { paint: Paint; texture: CanvasTexture; base: Picture };
  playerSeat: { x: number; z: number; yaw: number };
  managerSpot: { x: number; z: number; yaw: number };
  colleagueBase: ColleagueBase[];
  /** Head positions of the two meeting attendees (s05), for balloons and faces. */
  meetingHeads: Vector3[];
  /** Indices of the two meeting attendees in colleagueBase. */
  meetingIndices: number[];
  /** Floor places of every chair except the player's. */
  chairSlots: Place[];
  /** Textures not reachable through the scene graph. */
  textures: Texture[];
}

const MAT = {
  plaster: () => new MeshStandardMaterial({ color: 0xb2b5b7, roughness: 0.92 }),
  laminate: () => new MeshStandardMaterial({ color: 0x9c9a94, roughness: 0.55 }),
  metal: () => new MeshStandardMaterial({ color: 0x5e6266, roughness: 0.45, metalness: 0.6 }),
  dark: () => new MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.5 }),
  frame: () => new MeshStandardMaterial({ color: 0x4c5156, roughness: 0.4, metalness: 0.5 }),
  steel: () => new MeshStandardMaterial({ color: 0x9da2a7, roughness: 0.3, metalness: 0.85 }),
};

function add(parent: Object3D, mesh: Mesh, shadows = true): Mesh {
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function named(mesh: Mesh, name: string): Mesh {
  mesh.name = name;
  return mesh;
}

/** Bake neutral ambient falloff once, without an extra draw or shadow pass. */
function shade(geometry: BufferGeometry, brightness: (x: number, y: number, z: number) => number) {
  const p = geometry.attributes.position;
  const colour = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const level = brightness(p.getX(i), p.getY(i), p.getZ(i));
    colour.fill(level, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colour, 3));
  return geometry;
}

/** Soft contact under desk banks and aisle columns. Local plane Y points north. */
function carpetPlane(width: number, depth: number, scale: number): BufferGeometry {
  const cells = scale < 1 ? 1.5 : 2.5;
  const plane = new PlaneGeometry(width, depth, width * cells, depth * cells);
  const bases = [...PILLARS, COOLER, ...DRESSING.plants];
  const edge = (v: number) => Math.max(0, Math.min(1, v));
  return shade(plane, (x, y) => {
    const z = -y;
    const wall = Math.min(width / 2 - Math.abs(x), depth / 2 - Math.abs(z));
    let light = 0.52 + 0.48 * edge(wall / 0.8);
    const desk = Math.max(
      Math.min(x - DESK_X[0], DESK_X[3] - x),
      Math.min(x - DESK_X[4], DESK_X[6] - x),
    );
    for (const row of ROW_Z) {
      light *= 1 - 0.68 * edge(desk + 1.1) * edge(1.6 - Math.abs(z - row));
    }
    for (const base of bases) {
      light *= 1 - 0.76 * edge(1.32 - 1.75 * Math.hypot(x - base.x, z - base.z));
    }
    return light;
  });
}

/** Walls, pillars, sills and headers in one mesh; floor, ceiling, lift car. */
function shell(root: Group, textures: Texture[], scale: number): void {
  const { minX, maxX, minZ, maxZ, heightM: H, windowBottomM: wb, windowTopM: wt } = ROOM;
  const t = 0.2;
  const lx0 = LIFT.x - LIFT.widthM / 2 - 0.12;
  const lx1 = LIFT.x + LIFT.widthM / 2 + 0.12;
  const car = LIFT.heightM + 0.2;
  const parts: BufferGeometry[] = [
    boxBetween(minX - t, 0, minZ - t, maxX + t, wb, minZ),
    boxBetween(minX - t, wt, minZ - t, maxX + t, H, minZ),
    boxBetween(minX - t, 0, minZ, minX, wb, maxZ),
    boxBetween(minX - t, wt, minZ, minX, H, maxZ),
    boxBetween(maxX, 0, minZ, maxX + t, H, maxZ),
    boxBetween(minX - t, 0, maxZ, lx0, H, maxZ + t),
    boxBetween(lx1, 0, maxZ, maxX + t, H, maxZ + t),
    boxBetween(lx0, LIFT.heightM + 0.1, maxZ, lx1, H, maxZ + t),
    // Lift car behind the doors.
    boxBetween(LIFT.x - 0.8, 0, maxZ + 1.4, LIFT.x + 0.8, car, maxZ + 1.5),
    boxBetween(LIFT.x - 0.8, 0, maxZ + t, LIFT.x - 0.7, car, maxZ + 1.4),
    boxBetween(LIFT.x + 0.7, 0, maxZ + t, LIFT.x + 0.8, car, maxZ + 1.4),
    boxBetween(LIFT.x - 0.8, LIFT.heightM + 0.1, maxZ + t, LIFT.x + 0.8, car, maxZ + 1.4),
  ];
  for (const p of PILLARS) {
    parts.push(new BoxGeometry(0.45, H, 0.45, 1, 4, 1).translate(p.x, H / 2, p.z));
  }
  const plaster = MAT.plaster();
  plaster.vertexColors = true;
  const walls = shade(merge(parts), (_, y) => 0.47 + 0.48 * Math.min(1, y, (H - y) * 1.7));
  add(root, named(new Mesh(walls, plaster), 'office-walls'));

  const carpetTex = toTexture(carpet(Math.round(512 * scale)), undefined, true);
  carpetTex.repeat.set(maxX - minX, maxZ - minZ);
  textures.push(carpetTex);
  const floor = new Mesh(
    carpetPlane(maxX - minX, maxZ - minZ, scale),
    new MeshStandardMaterial({ map: carpetTex, roughness: 1, vertexColors: true }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  add(root, named(floor, 'office-floor'), false);

  const ceilingTex = toTexture(ceilingTiles(Math.round(256 * scale)), undefined, true);
  ceilingTex.repeat.set((maxX - minX) / 1.2, (maxZ - minZ) / 1.2);
  textures.push(ceilingTex);
  const ceiling = new Mesh(
    new PlaneGeometry(maxX - minX, maxZ - minZ),
    new MeshStandardMaterial({ map: ceilingTex, roughness: 0.95 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set((minX + maxX) / 2, H, (minZ + maxZ) / 2);
  add(root, named(ceiling, 'office-ceiling'), false);
  const carFloor = boxBetween(LIFT.x - 0.8, -0.01, maxZ, LIFT.x + 0.8, 0.0, maxZ + 1.5);
  add(root, new Mesh(carFloor, MAT.metal()), false);
}

/** Window glass with rain and the grey city, plus mullions and window boards. */
function windows(root: Group, textures: Texture[], scale: number): ShaderMaterial[] {
  const { minX, maxX, minZ, maxZ, windowBottomM: wb, windowTopM: wt, mullionStepM } = ROOM;
  const cityW = Math.round(2048 * scale);
  const cityH = Math.round(1024 * scale);
  const city = greyCity(cityW, cityH);
  const cityTex = toTexture(city, undefined, true);
  swapInPicture(OFFICE_ART.city, cityTex, (image) => greyCity(cityW, cityH, image));
  textures.push(cityTex);
  const h = wt - wb;
  // The wet skyline sits above the aisle horizon. A dark glazing tint preserves the
  // buildings against the white panels under the office's paper grade.
  const tint = { rain: 0.84, haze: 0.36, hazeColor: 0x202328 };
  const north = createRainGlass({
    view: cityTex,
    plane: {
      origin: new Vector3(-32, -16, minZ - 30),
      right: new Vector3(64, 0, 0),
      up: new Vector3(0, 32, 0),
    },
    ...tint,
  });
  const west = createRainGlass({
    view: cityTex,
    plane: {
      origin: new Vector3(minX - 30, -16, 32),
      right: new Vector3(0, 0, -64),
      up: new Vector3(0, 32, 0),
    },
    ...tint,
  });
  (west.uniforms.uUvXform.value as { z: number }).z = 0.37;
  const northGlass = new Mesh(new PlaneGeometry(maxX - minX, h), north);
  northGlass.position.set((minX + maxX) / 2, (wb + wt) / 2, minZ + 0.01);
  root.add(named(northGlass, 'office-glass-north'));
  const westGlass = new Mesh(new PlaneGeometry(maxZ - minZ, h), west);
  westGlass.rotation.y = Math.PI / 2;
  westGlass.position.set(minX + 0.01, (wb + wt) / 2, (minZ + maxZ) / 2);
  root.add(named(westGlass, 'office-glass-west'));

  const posts: Place[] = [];
  for (let x = minX; x <= maxX + 1e-6; x += mullionStepM) posts.push({ x, y: wb, z: minZ + 0.04 });
  for (let z = minZ + mullionStepM; z <= maxZ + 1e-6; z += mullionStepM) {
    posts.push({ x: minX + 0.04, y: wb, z, yaw: Math.PI / 2 });
  }
  root.add(instances(boxAt(0.07, h, 0.08), MAT.frame(), posts, 'office-mullions'));
  const boards = merge([
    boxBetween(minX, wb - 0.03, minZ, maxX, wb, minZ + 0.22),
    boxBetween(minX, wb - 0.03, minZ, minX + 0.22, wb, maxZ),
  ]);
  add(root, new Mesh(boards, MAT.laminate()));
  return [north, west];
}

/** Ceiling light panels: one material for all, one extra panel with a dying tube. */
function lights(root: Group): { panels: MeshBasicMaterial; broken: Mesh } {
  const panels = new MeshBasicMaterial({ color: 0xf2f7ff });
  const places: Place[] = [];
  for (let x = -8.4; x <= 8.5; x += 2.4) {
    for (let z = -4.8; z <= 4.9; z += 2.4) {
      if (Math.abs(x) < 0.1 && Math.abs(z - 2.4) < 0.1) continue;
      places.push({ x, y: ROOM.heightM - 0.03, z });
    }
  }
  const geometry = boxAt(0.6, 0.025, 1.2);
  const mesh = instances(geometry, panels, places, 'office-panels');
  mesh.castShadow = false;
  root.add(mesh);
  const broken = new Mesh(geometry, new MeshBasicMaterial({ color: 0xf2f7ff }));
  broken.position.set(0, ROOM.heightM - 0.03, 2.4);
  root.add(named(broken, 'office-panel-broken'));
  return { panels, broken };
}

/** Desks, partitions, monitors, keyboards and desk clutter; returns chair slots. */
function furniture(
  root: Group,
  textures: Texture[],
  scale: number,
): {
  playerScreen: MeshBasicMaterial;
  scarfScreen: MeshBasicMaterial;
  scarfScreenAt: Vector3;
  chairSlots: Place[];
  playerChairSlot: Place;
} {
  const desks = deskPlaces();
  const tops: Place[] = [];
  const legs: Place[] = [];
  const monitors: Place[] = [];
  const keyboards: Place[] = [];
  const sheets: Place[] = [];
  const slides: Place[] = [];
  const chairs: Place[] = [];
  const mugs: Place[] = [];
  const papers: Place[] = [];
  const rng = createRng('intro:office:clutter');
  let playerChairSlot: Place = { x: 0, y: 0, z: 0 };
  let playerMonitor: Place = { x: 0, y: 0, z: 0 };
  let scarfMonitor: Place = { x: 0, y: 0, z: 0 };
  desks.forEach((d, i) => {
    const yaw = d.side === 1 ? 0 : Math.PI;
    tops.push({ x: d.x, y: DESK.heightM - 0.03, z: d.z });
    legs.push({ x: d.x, y: 0, z: d.z });
    const monitor: Place = { x: d.x + 0.12, y: DESK.heightM, z: d.rowZ + d.side * 0.17, yaw };
    monitors.push(monitor);
    keyboards.push({ x: d.x + 0.1, y: DESK.heightM, z: d.rowZ + d.side * 0.55, yaw });
    const seat = seatOf(d);
    const chairYaw = seat.yaw + rng.range(-0.25, 0.25);
    const chair: Place = { x: seat.x, y: 0, z: d.rowZ + d.side * 1.05, yaw: chairYaw };
    const screen: Place = { ...monitor, y: DESK.heightM + 0.33, z: monitor.z + d.side * 0.021 };
    if (i === PLAYER_DESK) {
      playerChairSlot = { ...chair, yaw: seat.yaw };
      playerMonitor = screen;
      return;
    }
    if (i === SCARF_DESK) {
      chairs.push(chair);
      scarfMonitor = screen;
      return;
    }
    chairs.push(chair);
    (rng.chance(0.6) ? sheets : slides).push(screen);
    if (rng.chance(0.5)) {
      mugs.push({ x: d.x - 0.45 + rng.range(-0.1, 0.1), y: DESK.heightM, z: d.z + d.side * 0.1 });
    }
    if (rng.chance(0.4)) {
      const yawPaper = rng.range(-0.4, 0.4);
      papers.push({ x: d.x - 0.3, y: DESK.heightM, z: d.z, yaw: yawPaper, sy: rng.range(1, 6) });
    }
  });

  const top = boxAt(DESK.widthM, 0.03, DESK.depthM);
  root.add(instances(top, MAT.laminate(), tops, 'office-desk-tops'));
  const legGeometry = merge([
    boxAt(0.04, DESK.heightM - 0.03, DESK.depthM - 0.06, -DESK.widthM / 2 + 0.04),
    boxAt(0.04, DESK.heightM - 0.03, DESK.depthM - 0.06, DESK.widthM / 2 - 0.04),
  ]);
  root.add(instances(legGeometry, MAT.metal(), legs, 'office-desk-legs'));

  const fabricTex = toTexture(fabric(Math.round(128 * scale)), undefined, true);
  textures.push(fabricTex);
  const fabricMat = new MeshStandardMaterial({ map: fabricTex, color: 0x8f9397, roughness: 1 });
  const screens: BufferGeometry[] = [];
  const rails: BufferGeometry[] = [];
  const blocks: [number, number][] = [
    [DESK_X[0] - DESK.widthM / 2, DESK_X[3] + DESK.widthM / 2],
    [DESK_X[4] - DESK.widthM / 2, DESK_X[6] + DESK.widthM / 2],
  ];
  const ph = DESK.partitionHeightM;
  for (const rowZ of ROW_Z) {
    for (const [x0, x1] of blocks) {
      const long = boxBetween(x0, 0.02, rowZ - 0.03, x1, ph, rowZ + 0.03);
      screens.push(scaleUv(long, (x1 - x0) / 0.5, 2.5));
      rails.push(boxBetween(x0, ph, rowZ - 0.035, x1, ph + 0.025, rowZ + 0.035));
      for (let x = x0; x <= x1 + 1e-6; x += DESK.widthM) {
        const reach = DESK.depthM + 0.05;
        screens.push(boxBetween(x - 0.02, 0.02, rowZ - reach, x + 0.02, 1.1, rowZ + reach));
      }
    }
  }
  add(root, named(new Mesh(merge(screens), fabricMat), 'office-partitions'));
  add(root, new Mesh(merge(rails), MAT.frame()));

  const monitorGeometry = merge([
    boxAt(0.56, 0.35, 0.03, 0, 0.155, 0),
    boxAt(0.05, 0.2, 0.03, 0, 0.0, -0.04),
    boxAt(0.22, 0.015, 0.18, 0, 0, -0.04),
  ]);
  root.add(instances(monitorGeometry, MAT.dark(), monitors, 'office-monitors'));
  root.add(instances(boxAt(0.44, 0.02, 0.14), MAT.dark(), keyboards, 'office-keyboards'));
  // 16:10 like the screen pictures, inside the 0.56 x 0.35 bezel.
  const screenGeometry = new PlaneGeometry(0.52, 0.52 / SCREEN_ASPECT);
  const w = Math.round(512 * scale);
  const h = Math.round(320 * scale);
  const sheetTex = toTexture(workScreen('sheet', 'intro:office:sheet', w, h));
  const slideTex = toTexture(workScreen('slides', 'intro:office:slides', w, h));
  swapInPicture(OFFICE_ART.sheet, sheetTex,
    (image) => workScreen('sheet', 'intro:office:sheet', w, h, image));
  swapInPicture(OFFICE_ART.slides, slideTex,
    (image) => workScreen('slides', 'intro:office:slides', w, h, image));
  textures.push(sheetTex, slideTex);
  const screenMat = (map: Texture): MeshBasicMaterial =>
    new MeshBasicMaterial({ map, color: new Color(0.55, 0.57, 0.6) });
  const sheetMesh = instances(screenGeometry, screenMat(sheetTex), sheets, 'office-screens-sheet');
  const slideMesh = instances(screenGeometry, screenMat(slideTex), slides, 'office-screens-slide');
  sheetMesh.castShadow = false;
  slideMesh.castShadow = false;
  root.add(sheetMesh, slideMesh);
  const calW = Math.round(640 * scale);
  const calH = Math.round(400 * scale);
  const playerTex = toTexture(calendarScreen(calW, calH));
  swapInPicture(OFFICE_ART.chrome, playerTex, (image) => calendarScreen(calW, calH, image));
  textures.push(playerTex);
  const playerScreen = screenMat(playerTex);
  playerScreen.color.setRGB(0.7, 0.72, 0.75);
  const ps = new Mesh(screenGeometry, playerScreen);
  ps.position.set(playerMonitor.x, playerMonitor.y, playerMonitor.z);
  ps.rotation.y = playerMonitor.yaw ?? 0;
  root.add(named(ps, 'office-screen-player'));
  const scarfScreen = screenMat(sheetTex);
  const ss = new Mesh(screenGeometry, scarfScreen);
  ss.position.set(scarfMonitor.x, scarfMonitor.y, scarfMonitor.z);
  ss.rotation.y = scarfMonitor.yaw ?? 0;
  root.add(named(ss, 'office-screen-scarf'));
  const scarfScreenAt = new Vector3(scarfMonitor.x, scarfMonitor.y, scarfMonitor.z);

  const mugGeometry = new CylinderGeometry(0.04, 0.036, 0.1, 14);
  mugGeometry.translate(0, 0.05, 0);
  const ceramic = new MeshStandardMaterial({ color: 0xc4c4c0, roughness: 0.4 });
  root.add(instances(mugGeometry, ceramic, mugs, 'office-mugs'));
  const paper = new MeshStandardMaterial({ color: 0xd8d8d4, roughness: 0.9 });
  root.add(instances(boxAt(0.21, 0.006, 0.297), paper, papers, 'office-papers'));
  return { playerScreen, scarfScreen, scarfScreenAt, chairSlots: chairs, playerChairSlot };
}

/** Meeting room: glass walls, frosted band, posts, table, whiteboard. */
function meetingRoom(
  root: Group,
  scale: number,
): { paint: Paint; texture: CanvasTexture; base: Picture } {
  const { minX, maxZ, maxX, minZ } = MEETING;
  const H = ROOM.heightM;
  const glass = new MeshStandardMaterial({
    color: 0xc6d4dc,
    roughness: 0.05,
    metalness: 0.1,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: DoubleSide,
  });
  const panes = merge([
    boxBetween(minX - 0.01, 0, minZ, minX + 0.01, H, maxZ),
    boxBetween(minX, 0, maxZ - 0.01, maxX, H, maxZ + 0.01),
  ]);
  const paneMesh = new Mesh(panes, glass);
  paneMesh.renderOrder = 2;
  root.add(named(paneMesh, 'office-meeting-glass'));
  const band = new MeshStandardMaterial({
    color: 0xd9dde0,
    roughness: 0.6,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const bandMesh = new Mesh(
    merge([
      boxBetween(minX - 0.015, 1.25, minZ, minX + 0.015, 1.4, maxZ),
      boxBetween(minX, 1.25, maxZ - 0.015, maxX, 1.4, maxZ + 0.015),
    ]),
    band,
  );
  bandMesh.renderOrder = 3;
  root.add(bandMesh);
  const posts: BufferGeometry[] = [];
  for (let z = minZ; z <= maxZ + 1e-6; z += 1.1) {
    posts.push(boxBetween(minX - 0.03, 0, z - 0.03, minX + 0.03, H, z + 0.03));
  }
  for (let x = minX + 1.1; x <= maxX; x += 1.1) {
    posts.push(boxBetween(x - 0.03, 0, maxZ - 0.03, x + 0.03, H, maxZ + 0.03));
  }
  add(root, new Mesh(merge(posts), MAT.frame()));
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const table = merge([
    boxAt(2.4, 0.04, 1.1, cx, 0.72, cz),
    boxAt(0.08, 0.72, 0.6, cx - 0.9, 0, cz),
    boxAt(0.08, 0.72, 0.6, cx + 0.9, 0, cz),
  ]);
  add(root, new Mesh(table, MAT.laminate()));
  const wb = paint(Math.round(768 * scale), Math.round(468 * scale));
  const texture = toTexture(wb);
  const board = new Mesh(
    new PlaneGeometry(1.8, 1.1),
    new MeshStandardMaterial({ map: texture, roughness: 0.3 }),
  );
  board.position.set(maxX - 0.05, 1.45, cz);
  board.rotation.y = -Math.PI / 2;
  add(root, named(board, 'office-whiteboard'), false);
  add(root, new Mesh(boxBetween(maxX - 0.04, 0.86, cz - 0.95, maxX, 2.04, cz + 0.95), MAT.frame()));
  // The painted board base: the chart is drawn on top of it each step (office.ts).
  const whiteboard: { paint: Paint; texture: CanvasTexture; base: Picture } = {
    paint: wb,
    texture,
    base: null,
  };
  void withArt2d(OFFICE_ART.whiteboard, (_url, image) => {
    whiteboard.base = image;
  });
  return whiteboard;
}

/** Ink of the office signs on their grey plates. */
const SIGN_INK = '#2a2e33';

/** The kitchen sign's coffee cup, in the sign's ink. */
const KITCHEN_GLYPH: IconPaint = { colour: SIGN_INK, stroke: 1.75 };

/** Kitchenette next to the lift, coffee machine with its sign; the water cooler in the aisle. */
function kitchen(root: Group, textures: Texture[], scale: number): void {
  const z = ROOM.maxZ;
  const counter = merge([
    boxBetween(KITCHEN.counterMinX, 0, z - 0.62, KITCHEN.counterMaxX, 0.9, z),
    boxBetween(KITCHEN.counterMinX, 1.5, z - 0.35, KITCHEN.counterMaxX, 2.15, z),
  ]);
  add(root, new Mesh(counter, new MeshStandardMaterial({ color: 0xa4a6a7, roughness: 0.6 })));
  add(root, new Mesh(boxAt(0.38, 0.5, 0.42, KITCHEN.coffeeX, 0.9, z - 0.3), MAT.dark()));
  add(root, new Mesh(boxAt(0.22, 0.04, 0.16, KITCHEN.coffeeX, 0.9, z - 0.44), MAT.metal()));
  const coffee = signLines(lineText('office.kitchen.coffee'));
  const [noteW, noteH] = [Math.round(512 * scale), Math.round(320 * scale)];
  const note = sign(coffee, noteW, noteH);
  const coffeeSign = toTexture(note);
  textures.push(coffeeSign);
  // The painted grey plate with the coffee cup glyph (Lucide) over the words, once both are in.
  void loadIconImage(KITCHEN_SIGN_ICON, KITCHEN_GLYPH).then(() => {
    const glyph = iconImage(KITCHEN_SIGN_ICON, KITCHEN_GLYPH);
    swapInPicture(OFFICE_PRINT_ART.kitchen, coffeeSign, (image) =>
      plateSign(coffee, noteW, noteH, image, SIGN_INK, glyph));
  });
  const label = new Mesh(
    new PlaneGeometry(0.34, 0.21),
    new MeshStandardMaterial({ map: coffeeSign, roughness: 0.8 }),
  );
  label.position.set(KITCHEN.coffeeX, 1.17, z - 0.515);
  label.rotation.set(0, Math.PI, 0.07);
  root.add(label);
  const coolerBody = boxAt(0.32, 1.0, 0.32, COOLER.x, 0, COOLER.z);
  add(root, new Mesh(coolerBody, new MeshStandardMaterial({ color: 0xc8c8c6, roughness: 0.5 })));
  const bottle = new Mesh(
    new LatheGeometry([
      [0.055, -0.18], [0.12, -0.13], [0.13, -0.1], [0.14, -0.09], [0.13, -0.07],
      [0.13, 0.1], [0.14, 0.12], [0.13, 0.14], [0.13, 0.19], [0.11, 0.21], [0, 0.21],
    ].map(([r, y]) => new Vector2(r, y)), 14),
    new MeshStandardMaterial({
      color: 0x69767e, roughness: 0.16, metalness: 0.16, transparent: true, opacity: 0.82,
    }),
  );
  bottle.position.set(COOLER.x, 1.21, COOLER.z);
  root.add(bottle);
}

/** Lift doors and the wall clock above them. */
function liftAndClock(
  root: Group,
  textures: Texture[],
  scale: number,
): { left: Object3D; right: Object3D; hour: Object3D; minute: Object3D } {
  const z = ROOM.maxZ;
  const steel = MAT.steel();
  const half = LIFT.widthM / 2;
  const door = boxAt(half, LIFT.heightM, 0.04);
  const left = add(root, new Mesh(door, steel));
  const right = add(root, new Mesh(door, steel));
  left.position.set(LIFT.x - half / 2, 0, z + 0.05);
  right.position.set(LIFT.x + half / 2, 0, z + 0.05);
  const x0 = LIFT.x - half;
  const x1 = LIFT.x + half;
  const frame = merge([
    boxBetween(x0 - 0.12, 0, z - 0.03, x0, LIFT.heightM + 0.1, z),
    boxBetween(x1, 0, z - 0.03, x1 + 0.12, LIFT.heightM + 0.1, z),
    boxBetween(x0 - 0.12, LIFT.heightM, z - 0.03, x1 + 0.12, LIFT.heightM + 0.1, z),
    boxBetween(x1 + 0.25, 1.0, z - 0.02, x1 + 0.35, 1.2, z),
  ]);
  add(root, new Mesh(frame, steel));

  const dialSize = Math.round(256 * scale);
  const faceTex = toTexture(clockFace(dialSize));
  swapInPicture('intro-office-clock', faceTex, image => clockFace(dialSize, image));
  textures.push(faceTex);
  const r = CLOCK.radiusM;
  // Taper the metal housing into the glass so it catches the strip lights in the close-up.
  const rim = new Mesh(new CylinderGeometry(r + 0.018, r + 0.006, 0.05, 64), MAT.metal());
  rim.rotation.x = Math.PI / 2;
  rim.position.set(CLOCK.x, CLOCK.y, CLOCK.z);
  add(root, rim);
  const face = new Mesh(
    new CircleGeometry(r, 64),
    new MeshStandardMaterial({ map: faceTex, roughness: 0.35 }),
  );
  face.position.set(CLOCK.x, CLOCK.y, CLOCK.z - 0.027);
  face.rotation.y = Math.PI;
  root.add(face);
  const handMaterial = new MeshBasicMaterial({ color: 0x151515 });
  const hand = (length: number, width: number, dz: number): Object3D => {
    const g = new Group();
    const m = new Mesh(new PlaneGeometry(width, length), handMaterial);
    m.position.y = length / 2 - 0.02;
    g.add(m);
    g.position.set(CLOCK.x, CLOCK.y, CLOCK.z - 0.03 - dz);
    // Pivot faces the room (-z); timeline angles are negated so hands turn clockwise.
    g.rotation.y = Math.PI;
    root.add(g);
    return g;
  };
  return {
    left,
    right,
    hour: hand(r * 0.55, 0.016, 0),
    minute: hand(r * 0.85, 0.01, 0.002),
  };
}

/** Pillar sign "Floor 4 · Synergy Zone". */
function pillarSign(root: Group, textures: Texture[], scale: number): void {
  const lines = signLines(lineText('office.s02.sign.pillar'));
  const [w, h] = [Math.round(512 * scale), Math.round(256 * scale)];
  const plate = sign(lines, w, h, '#d0d2d3', SIGN_INK);
  const tex = toTexture(plate);
  textures.push(tex);
  swapInPicture(OFFICE_PRINT_ART.pillar, tex, (image) => plateSign(lines, w, h, image, SIGN_INK));
  const p = PILLARS[0];
  const mesh = new Mesh(
    new PlaneGeometry(0.42, 0.21),
    new MeshStandardMaterial({ map: tex, roughness: 0.6 }),
  );
  mesh.position.set(p.x, 1.85, p.z + 0.23);
  root.add(mesh);
}

/** Seated colleague bust facing +z: torso, shoulders, arms to the keyboard, neck. */
export function bustGeometry(): BufferGeometry {
  const torso = new CapsuleGeometry(0.15, 0.3, 4, 12);
  torso.scale(1.25, 1, 0.72);
  const shoulders = new CapsuleGeometry(0.075, 0.27, 4, 10);
  shoulders.rotateZ(Math.PI / 2);
  shoulders.translate(0, 0.19, 0);
  const arm = (side: number): BufferGeometry => {
    const g = new CapsuleGeometry(0.048, 0.3, 4, 8);
    g.rotateX(-0.55);
    g.translate(side * 0.205, 0.03, 0.08);
    return g;
  };
  const neck = new CylinderGeometry(0.045, 0.05, 0.12, 10);
  neck.translate(0, 0.3, 0);
  return merge([torso, shoulders, arm(1), arm(-1), neck]);
}

/**
 * Grey colleagues as simple seated silhouettes: bust, head, hair (three instanced meshes), the
 * desk crowd plus the two meeting attendees.
 */
function people(root: Group): {
  torsos: InstancedMesh;
  heads: InstancedMesh;
  hair: InstancedMesh;
  base: ColleagueBase[];
  meetingHeads: Vector3[];
} {
  const desks = deskPlaces();
  const list = colleagues();
  const meeting = MEETING_SEATS.map((spot, i) => ({
    torso: { x: spot.x, y: 0.8, z: spot.z, yaw: spot.yaw, pitch: 0.1 } as Place,
    head: { x: spot.x + Math.sin(spot.yaw) * 0.04, y: 1.19, z: spot.z, yaw: spot.yaw } as Place,
    delay: 0,
    phase: i * 1.7,
  }));
  const base = list.map((c) => {
    const d = desks[c.desk];
    const seat = seatOf(d);
    const s = c.size;
    const torso: Place = {
      x: seat.x,
      y: 0.8 * s,
      z: seat.z - d.side * 0.04,
      yaw: seat.yaw,
      pitch: 0.1,
      sx: s,
      sy: s,
      sz: s,
    };
    const head: Place = { x: seat.x, y: 1.19 * s, z: seat.z - d.side * 0.08, yaw: seat.yaw };
    return { torso, head, delay: c.popDelay, phase: c.phase };
  });
  base.push(...meeting);
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const headGeometry = new SphereGeometry(0.095, 18, 12);
  headGeometry.scale(0.92, 1.12, 1);
  const hairGeometry = new SphereGeometry(0.102, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  hairGeometry.scale(0.95, 1.12, 1.05);
  hairGeometry.translate(0, 0.012, -0.01);
  const torsos = instances(bustGeometry(), material, base.map((b) => b.torso), 'office-busts');
  const heads = instances(headGeometry, material, base.map((b) => b.head), 'office-heads');
  const hair = instances(hairGeometry, material, base.map((b) => b.head), 'office-hair');
  const rng = createRng('intro:office:people-colours');
  const tones = [...list.map((c) => c.tone), 0.45, 0.3];
  tones.forEach((tone, i) => {
    const shirt = rng.chance(0.3) ? 0.35 + tone * 0.3 : tone * tone * 0.5;
    torsos.setColorAt(i, new Color().setScalar(shirt));
    heads.setColorAt(i, new Color().setScalar(rng.range(0.22, 0.42)));
    hair.setColorAt(i, new Color().setScalar(rng.range(0.015, 0.12)));
  });
  for (const mesh of [torsos, heads, hair]) mesh.frustumCulled = false;
  root.add(torsos, heads, hair);
  const meetingHeads = meeting.map((m) => new Vector3(m.head.x, m.head.y, m.head.z));
  return { torsos, heads, hair, base, meetingHeads };
}

/** The plant that has given up: pot on the window board, stem, instanced leaves. */
function plant(root: Group): { leaves: InstancedMesh; material: MeshStandardMaterial } {
  const potGeometry = new CylinderGeometry(0.13, 0.1, 0.28, 20);
  potGeometry.translate(PLANT.x, PLANT.y + 0.14, PLANT.z);
  add(root, new Mesh(potGeometry, new MeshStandardMaterial({ color: 0x7d8184, roughness: 0.7 })));
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.1, 0.14, 0, 0.34);
  shape.quadraticCurveTo(-0.1, 0.14, 0, 0);
  const leafGeometry = new ShapeGeometry(shape, 6);
  leafGeometry.rotateX(-Math.PI / 2);
  const material = new MeshStandardMaterial({ color: 0x6f8a55, roughness: 0.7, side: DoubleSide });
  const leaves = new InstancedMesh(leafGeometry, material, 14);
  leaves.name = 'office-plant-leaves';
  // Instances move after the first frame: a cached bounding sphere would cull them.
  leaves.frustumCulled = false;
  leaves.castShadow = true;
  root.add(leaves);
  const stemGeometry = new CylinderGeometry(0.009, 0.013, 0.75, 6);
  stemGeometry.translate(PLANT.x, PLANT.y + 0.6, PLANT.z);
  add(root, new Mesh(stemGeometry, new MeshStandardMaterial({ color: 0x5b5f4a })));
  return { leaves, material };
}

/** Phone face down on the player's desk with its orange glow, and a mug. */
function desktop(root: Group, textures: Texture[]): { phone: Object3D; glow: Mesh; mug: Object3D } {
  const d = deskPlaces()[PLAYER_DESK];
  const body = merge([boxAt(0.075, 0.009, 0.155), boxAt(0.03, 0.003, 0.03, -0.02, 0.009, -0.05)]);
  const phoneMat = new MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.35, metalness: 0.3 });
  const phone = add(root, new Mesh(body, phoneMat));
  phone.position.set(d.x - 0.45, DESK.heightM, d.z + 0.05);
  phone.rotation.y = 0.25;
  const g = paint(128, 128);
  const gradient = g.g.createRadialGradient(64, 64, 4, 64, 64, 64);
  // A flat comic glow: saturated orange far out, so the grey grade keeps it (keepOrange).
  gradient.addColorStop(0, 'rgba(255,140,20,1)');
  gradient.addColorStop(0.55, 'rgba(255,132,16,0.95)');
  gradient.addColorStop(0.8, 'rgba(255,120,10,0.55)');
  gradient.addColorStop(1, 'rgba(255,110,0,0)');
  g.g.fillStyle = gradient;
  g.g.fillRect(0, 0, 128, 128);
  const glowTex = toTexture(g);
  textures.push(glowTex);
  // Normal blending: added light would clip to white on the pale desk and lose its colour.
  const glow = new Mesh(
    new PlaneGeometry(0.36, 0.46),
    new MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  glow.rotation.set(-Math.PI / 2, 0, 0.25);
  glow.position.set(phone.position.x, DESK.heightM + 0.006, phone.position.z);
  glow.renderOrder = 2;
  root.add(glow);
  // The mug shakes as a single mesh, including its ceramic lip, handle and coffee.
  const cup = new LatheGeometry([
    [0, 0], [0.035, 0], [0.038, 0.006], [0.042, 0.098], [0.041, 0.1],
    [0.038, 0.1], [0.037, 0.098], [0.036, 0.076],
  ].map(([r, y]) => new Vector2(r, y)), 16);
  const handle = new TorusGeometry(0.027, 0.005, 5, 10, Math.PI)
    .rotateZ(-Math.PI / 2).translate(0.039, 0.052, 0);
  const coffee = new CircleGeometry(0.0365, 16).rotateX(-Math.PI / 2).translate(0, 0.077, 0);
  const mugGeometry = merge([
    shade(cup, () => 1), shade(handle, () => 1), shade(coffee, () => 0.045),
  ]);
  const mug = add(root, new Mesh(mugGeometry, new MeshStandardMaterial({
    color: 0xc8c6c0, vertexColors: true, roughness: 0.32,
  })));
  mug.position.set(d.x + 0.48, DESK.heightM, d.z + 0.12);
  return { phone, glow, mug };
}

/** Build every static part of the office under one root. */
export function buildOffice(quality: 'low' | 'medium' | 'high'): OfficeParts {
  const scale = quality === 'low' ? 0.5 : 1;
  const root = new Group();
  root.name = 'office';
  const textures: Texture[] = [];
  shell(root, textures, scale);
  const glass = windows(root, textures, scale);
  const { panels, broken } = lights(root);
  const furn = furniture(root, textures, scale);
  const whiteboard = meetingRoom(root, scale);
  kitchen(root, textures, scale);
  const lc = liftAndClock(root, textures, scale);
  pillarSign(root, textures, scale);
  const crowd = people(root);
  const pl = plant(root);
  const top = desktop(root, textures);
  const playerChair = new Group();
  playerChair.name = 'office-player-chair';
  playerChair.position.set(furn.playerChairSlot.x, 0, furn.playerChairSlot.z);
  playerChair.rotation.y = furn.playerChairSlot.yaw ?? 0;
  root.add(playerChair);
  const cz = (MEETING.minZ + MEETING.maxZ) / 2;
  return {
    root,
    panels,
    brokenPanel: broken,
    glass,
    hourHand: lc.hour,
    minuteHand: lc.minute,
    liftLeft: lc.left,
    liftRight: lc.right,
    playerChair,
    playerScreen: furn.playerScreen,
    scarfScreen: furn.scarfScreen,
    scarfScreenAt: furn.scarfScreenAt,
    torsos: crowd.torsos,
    heads: crowd.heads,
    hair: crowd.hair,
    leaves: pl.leaves,
    leafMaterial: pl.material,
    phone: top.phone,
    glow: top.glow,
    mug: top.mug,
    whiteboard,
    playerSeat: seatOf(deskPlaces()[PLAYER_DESK]),
    managerSpot: { x: MEETING.maxX - 0.7, z: cz + 0.8, yaw: -Math.PI / 2 - 0.45 },
    colleagueBase: crowd.base,
    meetingHeads: crowd.meetingHeads,
    meetingIndices: crowd.meetingHeads.map(
      (_, i) => crowd.base.length - crowd.meetingHeads.length + i,
    ),
    chairSlots: [
      ...furn.chairSlots,
      { x: 6.9, y: 0, z: cz + 0.8, yaw: Math.PI },
      { x: 8.3, y: 0, z: cz + 0.8, yaw: Math.PI + 0.3 },
      { x: 6.9, y: 0, z: cz - 0.8, yaw: 0 },
      { x: 8.3, y: 0, z: cz - 0.8, yaw: 0.3 },
    ],
    textures,
  };
}

/** Free every geometry, material and texture below root plus the listed textures. */
export function disposeTree(root: Object3D, textures: readonly Texture[]): void {
  const materials = new Set<Material>();
  const geometries = new Set<BufferGeometry>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    geometries.add(mesh.geometry);
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      materials.add(m);
    }
    if ((mesh as InstancedMesh).isInstancedMesh) (mesh as InstancedMesh).dispose();
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) {
    for (const value of Object.values(m)) {
      if ((value as Texture | null)?.isTexture) (value as Texture).dispose();
    }
    m.dispose();
  }
  for (const t of textures) t.dispose();
  root.removeFromParent();
}
