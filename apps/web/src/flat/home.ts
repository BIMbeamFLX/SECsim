import {
  DirectionalLight, Group, HemisphereLight, OrthographicCamera, Plane,
  PointLight, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { loadInteriorPlayer } from '../interiors/cast';
import { NPCS } from '../npc/data';
import { mountRosterFigure } from '../npc/rosterFigures';
import { canWalkHome, createHouse } from './house';
import { readStored } from '../collectibles/store';
import { stations } from './home.data';
import { homePath } from './path';
import './home.css';

/** Shared by the Sunday story and return visits from the Old Town doorway. */
export function openHome(
  host: HTMLElement, leave: () => void, party = false,
  planter?: (host: HTMLElement, refresh: () => void) => void,
) {
  const renderer = new WebGLRenderer({alpha: true, antialias: true, powerPreference: 'low-power'});
  const root = document.createElement('section');
  root.className = 'flat-home';
  const header = document.createElement('header'), bar = document.createElement('footer');
  const line = document.createElement('p'), controls = document.createElement('nav');
  line.setAttribute('role', 'status');
  header.textContent = party ? 'OLD TOWN   /   Housewarming' : 'OLD TOWN   /   Shared flat';
  function button(label: string, action: () => void) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.onclick = action;
    return b;
  }
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Walk with WASD, arrows or a tap. E to inspect.');
  bar.append(line, controls);
  root.append(header, canvas, bar);
  host.append(root);
  document.exitPointerLock?.();
  canvas.focus({preventScroll: true});
  const scene = new Scene(), camera = new OrthographicCamera(-7, 7, 5, -5, .1, 60);
  const house = createHouse(), player = new Group();
  const sun = new DirectionalLight(0xffddae, 2.1), lamp = new PointLight(0xffb25c, 4, 6);
  lamp.position.set(0, 2.4, 0);
  sun.position.set(-4, 8, 5); sun.castShadow = true;
  Object.assign(sun.shadow.camera, {left: -8, right: 8, top: 8, bottom: -8, near: .1, far: 24});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = .02;
  renderer.shadowMap.enabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  scene.add(house.object, player, sun, lamp, new HemisphereLight(0xfff1dd, 0xc39078, 1.8));
  const pos = player.position;
  pos.set(0, 0, 3.3);
  player.rotation.y = Math.PI;
  let closed = false, frame = 0, zoom = false;
  function draw() { if (!closed) renderer.render(scene, camera); }
  const avatar = loadInteriorPlayer(player, draw);
  const release = (['franchovy', 'brainorb'] as const).map((id, i) => {
    const npc = NPCS.find(n => n.id === id);
    return mountRosterFigure(scene, {
      id, x: i ? 1.05 : -1.05, y: npc?.hoverM ?? 0, z: -.72,
      yaw: (i ? -.65 : .65) + (npc?.modelYawRad ?? 0),
      heightM: npc?.heightM ?? 1.68, maxWidthM: 1,
    }, draw);
  });
  function aim() {
    const x = zoom ? pos.x : 0, z = zoom ? pos.z : 0;
    camera.position.set(x + 3, 16.95, z + 14);
    camera.lookAt(x, .95, z);
    camera.updateMatrixWorld();
  }
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const half = zoom ? Math.max(2.65, 3 * h / w) : Math.max(5.15, 7.1 * h / w);
    camera.top = half; camera.bottom = -half; camera.right = half * w / h; camera.left = -camera.right;
    camera.updateProjectionMatrix(); aim(); renderer.setSize(w, h, false); draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas); resize();
  const lens = button('Closer', () => {
    zoom = !zoom; lens.textContent = zoom ? 'Whole flat' : 'Closer'; resize();
  });
  header.append(lens);
  const keys = new Set<string>();
  let path: ReturnType<typeof homePath> = [], destination = -1, last = -1, turn = 0;
  let intro = party;
  function inspect(i: number) {
    if (intro) return;
    if (last !== i) turn = 0;
    last = i;
    const lines = stations[i].lines;
    line.textContent = lines[turn++ % lines.length];
    next.textContent = party && i === 2 ? 'Sleep' : 'Next line';
  }
  function use() {
    if (intro) return;
    const near = stations.findIndex(s => Math.hypot(pos.x - s.x, pos.z - s.z) < 1.25);
    if (near < 0) { line.textContent = 'Choose a room below or walk up to the table.'; return; }
    if (party && near === 2 && last === 2) { leave(); return; }
    inspect(near);
  }
  const next = button('E · Inspect', use);
  function go(x: number, z: number, station = -1) {
    path = homePath(pos.x, pos.z, x, z);
    destination = station;
    if (!path.length && station >= 0) use();
  }
  for (const [i, s] of stations.entries()) controls.append(button(s.name, () => go(s.x, s.z, i)));
  controls.append(next);
  const exit = button(party ? 'Go to bed' : 'Leave flat', leave);
  controls.append(exit);
  function ready() {
    intro = false;
    controls.hidden = false;
    line.textContent = party ? 'FRANCHOVY   ·   Welcome home. Have a seat, or check out the laptops.' :
      'Walk with WASD or tap the floor. Pick a room to look around.';
  }
  if (party) { controls.hidden = true; line.textContent = 'Three plates. One spare key.'; }
  else {
    ready();
    if (planter) {
      const slot = document.createElement('div');
      bar.prepend(slot);
      const refresh = () => {
        house.setPlanted(readStored('secsim.farmer.seed') === 'planted');
        draw();
      };
      planter(slot, refresh);
      refresh();
    }
  }
  const ray = new Raycaster(), ground = new Plane(new Vector3(0, 1, 0), 0);
  canvas.onclick = e => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2((e.clientX - b.left) * 2 / b.width - 1,
      1 - (e.clientY - b.top) * 2 / b.height), camera);
    const at = ray.ray.intersectPlane(ground, new Vector3());
    if (at) go(at.x, at.z);
  };
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab' || e.code === 'Space' ||
        (e.code === 'Enter' && e.target instanceof HTMLButtonElement)) return;
    if (e.type === 'keyup') { keys.delete(e.code); return; }
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape' && !intro) leave();
    else if (e.code === 'KeyE' || e.code === 'Enter') use();
    else keys.add(e.code);
  }
  const blur = () => keys.clear();
  window.addEventListener('keydown', key, true);
  window.addEventListener('keyup', key, true);
  window.addEventListener('blur', blur);
  let then = performance.now(), moving = false;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(.05, (now - then) / 1000); then = now;
    const down = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    let dx = down('KeyD','ArrowRight') - down('KeyA','ArrowLeft');
    let dz = down('KeyS','ArrowDown') - down('KeyW','ArrowUp');
    if (dx || dz) { path = []; destination = -1; }
    else if (path.length) { dx = path[0].x - pos.x; dz = path[0].z - pos.z; }
    else {
      if (moving) { avatar.step(.12, 0); draw(); moving = false; }
      return;
    }
    const distance = Math.hypot(dx, dz), amount = Math.min(1, dt * 2.85 / (distance || 1));
    dx *= amount; dz *= amount;
    if (canWalkHome(pos.x + dx, pos.z + dz)) { pos.x += dx; pos.z += dz; }
    else if (path.length) { path = []; destination = -1; }
    else if (canWalkHome(pos.x + dx, pos.z)) pos.x += dx;
    else if (canWalkHome(pos.x, pos.z + dz)) pos.z += dz;
    if (path.length && amount === 1) {
      path.shift();
      if (!path.length && destination >= 0) inspect(destination);
    }
    moving = true;
    player.rotation.y = Math.atan2(dx, dz);
    avatar.step(dt, 2.85); if (zoom) aim(); draw();
  }
  frame = requestAnimationFrame(tick);
  return {
    ready,
    say(by: string, text: string) { line.textContent = by + '   ·   ' + text; },
    dispose() {
      if (closed) return;
      closed = true; cancelAnimationFrame(frame); observer.disconnect();
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key, true);
      window.removeEventListener('blur', blur);
      avatar.dispose(); release.forEach(fn => fn()); house.dispose();
      sun.dispose(); lamp.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.remove();
    },
  };
}
