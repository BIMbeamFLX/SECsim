import {
  CircleGeometry, DirectionalLight, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, OrthographicCamera, Plane, PointLight, Raycaster,
  Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { readStored } from '../collectibles/store';
import { buildInterior } from './models';
import { aislePosition, type Interior, type Prop, STATION_X } from './rooms';
import { addInteriorCast, loadInteriorPlayer } from './cast';
import { loadPlanePictures, planePicturesIn } from './kit';
import { dawnBoardPicture, loadDawnBoard, roomPlaneArt } from './papers';

/** A small, on-demand render of the room. Only a moving visitor requests additional frames. */
export function createInteriorView(host: HTMLElement, room: Interior, inspect: (index: number) => void,
  onOverview: () => void) {
  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', room.name + '. Arrow keys to move. Enter to inspect the nearest station.');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  host.append(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  const scene = new Scene(), camera = new OrthographicCamera(-5, 5, 3.7, -3.7, .1, 50);
  camera.position.set(2.8, 5.7, 9.5); camera.lookAt(0, 1.08, -.08);
  const dark = room.id === 'avo-kitchen' || room.id === 'relay-window' || room.id === 'friday-bedroom';
  const dawn = room.id === 'dawn-courtyard';
  scene.add(new HemisphereLight(dawn ? 0xb4c9ee : dark ? 0xffedd3 : 0xe2eaf3, 0x918276, dark ? .50 : 1.85));
  const windowLight = new DirectionalLight(dawn ? 0xffc99f : 0xffeed6, dark ? .13 : 1.6);
  windowLight.position.set(-3, 7, 3);
  if (!dark) {
    renderer.shadowMap.enabled = true;
    windowLight.castShadow = true;
    windowLight.shadow.mapSize.set(512, 512);
    const shadow = windowLight.shadow.camera;
    Object.assign(shadow, { left: -4.3, right: 4.3, top: 4, bottom: -4, near: 2, far: 16 });
    shadow.updateProjectionMatrix();
    windowLight.shadow.normalBias = .012;
    windowLight.shadow.bias = -.0004;
  }
  scene.add(windowLight);
  const lamp = new PointLight(0xffdeae, room.id === 'cowork-cellar' ? 11 : 0, 7, 2);
  lamp.position.set(STATION_X[1], room.id === 'cowork-cellar' ? 1.8 : 1.42, -1.30);
  if (room.id === 'relay-window') {
    lamp.color.setHex(0xb58df0); lamp.position.set(STATION_X[1] - .29, 1.03, -1.14);
  }
  if (room.id === 'firmware-workbench' || room.id === 'signal-gallery') {
    lamp.position.set(STATION_X[1] + .4, 1.46, -1.55);
    lamp.color.setHex(0xffe5c8); lamp.intensity = .9;
  }
  if (room.id === 'friday-bedroom') {
    lamp.position.set(STATION_X[0] + .57, 1.48, -1.34);
    lamp.color.setHex(0xffc68a); lamp.intensity = 2.5;
  }
  scene.add(lamp);
  const activated = new Set<Prop>();
  let lookTimer = 0;
  const build = () => buildInterior(room, activated, { planted: readStored('secsim.farmer.seed') === 'planted' });
  let model = build();
  scene.add(model.root);
  // The painted notice sheets come in once their pictures have loaded.
  if (room.stations.some(s => s.prop === 'signed-board') && !dawnBoardPicture())
    void loadDawnBoard().then(ok => { if (ok && !closed) refresh(); });
  // So do the painted papers and screens of the week 2 and 3 rooms (textured planes, kit.ts).
  const planeArt = roomPlaneArt(room.stations.map(s => s.prop));
  if (!planePicturesIn(planeArt))
    void loadPlanePictures(planeArt).then(ok => { if (ok && !closed) refresh(); });
  const player = new Group();
  const foot = new Mesh(new CircleGeometry(.22, 24),
    new MeshBasicMaterial({color: 0x474337, opacity: .44, transparent: true, depthWrite: false}));
  foot.rotation.x = -Math.PI / 2; foot.position.y = .016;
  player.add(foot); player.position.z = 1.28; scene.add(player);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let target = aislePosition(0, 1.28), inspectOnArrival: number | null = null;
  let frame = 0, then = 0, closed = false;
  const draw = () => renderer.render(scene, camera);
  const cast = addInteriorCast(scene, room.id, draw);
  const avatar = loadInteriorPlayer(player, draw);
  function resize() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    const aspect = width / height, halfY = Math.max(2.88, 4.18 / aspect);
    camera.left = -halfY * aspect; camera.right = -camera.left;
    camera.top = halfY; camera.bottom = -halfY; camera.updateProjectionMatrix();
    renderer.setSize(width, height, false); draw();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host); resize();
  function overview() {
    player.visible = true;
    camera.zoom = 1;
    camera.position.set(2.8, 5.7, 9.5); camera.lookAt(0, 1.08, -.08);
    camera.updateProjectionMatrix(); draw(); onOverview();
  }
  function refresh() {
    scene.remove(model.root); model.dispose(); model = build(); scene.add(model.root); draw();
  }
  function arrive() {
    const station = inspectOnArrival;
    inspectOnArrival = null;
    if (station === null) return;
    const prop = room.stations[station].prop;
    if (['candle', 'basket', 'sensor', 'relay-board', 'parcel'].includes(prop) && !activated.has(prop)) {
      activated.add(prop);
      refresh();
      if (prop === 'candle') {
        lamp.intensity = 2.1;
        lookTimer = window.setTimeout(() => { cast.lookAtAvo(); draw(); }, 1250);
      }
      if (prop === 'relay-board') lamp.intensity = .075;
    }
    // Approach across the aisle so the player's back does not cover the working surface.
    const x = STATION_X[station];
    camera.zoom = 1.67;
    camera.position.set(x + (station ? -4.6 : 4.6), 5.2, 7.8);
    camera.lookAt(x, .96, -1.08);
    if (prop === 'candle') {
      player.visible = false;
      camera.zoom = 1.48; camera.position.set(1.4, 2.65, 7.8); camera.lookAt(1.42, 1.06, -1.16);
    }
    camera.updateProjectionMatrix();
    inspect(station);
  }
  function advance(now: number) {
    if (closed) return;
    frame = 0;
    const dt = Math.min(.055, Math.max(.001, (now - then) / 1000)); then = now;
    const dx = target.x - player.position.x, dz = target.z - player.position.z;
    const distance = Math.hypot(dx, dz), step = dt * 3.8;
    if (distance <= step || reduceMotion.matches) {
      player.position.set(target.x, 0, target.z); player.rotation.y = Math.PI;
      avatar.step(.20, 0);
      arrive();
    } else {
      player.rotation.y = Math.atan2(dx, dz);
      player.position.x += dx / distance * step; player.position.z += dz / distance * step;
      avatar.step(dt, 3.8);
      frame = requestAnimationFrame(advance);
    }
    draw();
  }
  function move(x: number, z: number, station: number | null = null) {
    if (camera.zoom > 1) overview();
    target = aislePosition(x, z); inspectOnArrival = station;
    if (!frame) { then = performance.now(); frame = requestAnimationFrame(advance); }
  }
  const visit = (i: number) => move(STATION_X[i], -.15, i);
  const floor = new Plane(new Vector3(0, 1, 0), 0);
  canvas.onpointerdown = event => {
    canvas.focus({preventScroll: true});
    const r = canvas.getBoundingClientRect(), ray = new Raycaster(), hit = new Vector3();
    ray.setFromCamera(new Vector2((event.clientX - r.left) / r.width * 2 - 1,
      1 - (event.clientY - r.top) / r.height * 2), camera);
    if (!ray.ray.intersectPlane(floor, hit) || Math.abs(hit.x) > 3.3 || hit.z > 2.15) return;
    if (hit.z < -.25) visit(hit.x < 0 ? 0 : 1);
    else move(hit.x, hit.z);
  };
  canvas.onkeydown = event => {
    const step = .36;
    switch (event.code) {
      case 'KeyA': case 'ArrowLeft': move(target.x - step, target.z); break;
      case 'KeyD': case 'ArrowRight': move(target.x + step, target.z); break;
      case 'KeyW': case 'ArrowUp': move(target.x, target.z - step); break;
      case 'KeyS': case 'ArrowDown': move(target.x, target.z + step); break;
      case 'KeyE': case 'Enter': visit(player.position.x < 0 ? 0 : 1); break;
      default: return;
    }
    event.preventDefault(); event.stopPropagation();
  };
  return { visit, overview, refresh, dispose() {
    closed = true; clearTimeout(lookTimer); cancelAnimationFrame(frame); resizeObserver.disconnect();
    cast.dispose(); avatar.dispose();
    model.dispose(); foot.geometry.dispose();
    foot.material.dispose();
    lamp.dispose(); windowLight.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
  } };
}
