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
import { DAY_NAME, type Day } from '../calendar/days';
import { LINE_AT, ponchaLines } from './evening';
import { createPoncha, LANDINGS, limeTarget } from './poncha';
import './home.css';

/** Shared by the Sunday story and return visits from the Old Town doorway. */
export function openHome(
  host: HTMLElement, leave: () => void, party = false,
  planter?: (host: HTMLElement, refresh: () => void) => void,
  night?: { day: Day; cue: (sound: string) => void; ofen?: boolean },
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
  const drink = night && createPoncha(scene, night.day);
  const hits = drink?.hits ?? [];
  const script = night && ponchaLines(night.day, night.ofen);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mixing = false, focus = 0, seconds = -1, hit = 0, caption = -1;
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
    if (mixing) {
      camera.position.set(-4 * (1 - focus), 11, 16);
      camera.lookAt(0, .99 + focus * .21, 0);
      camera.updateMatrixWorld();
      return;
    }
    const x = zoom ? pos.x : 0, z = zoom ? pos.z : 0;
    camera.position.set(x + 3, 16.95, z + 14);
    camera.lookAt(x, .95, z);
    camera.updateMatrixWorld();
  }
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    const half = mixing ? Math.max(1.52 - .6 * focus, (2.1 - 1.28 * focus) * h / w)
      : zoom ? Math.max(2.65, 3 * h / w) : Math.max(5.15, 7.1 * h / w);
    camera.top = half; camera.bottom = -half; camera.right = half * w / h; camera.left = -camera.right;
    camera.updateProjectionMatrix(); aim();
    if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio()) ||
        renderer.domElement.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
    }
    draw();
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
    next.textContent = party && i === 2 && turn === lines.length ? finish : 'E · Next line';
  }
  function use() {
    if (intro) return;
    if (mixing) { advance(); return; }
    const near = stations.findIndex(s => Math.hypot(pos.x - s.x, pos.z - s.z) < 1.25);
    if (near < 0) { line.textContent = 'Choose a room below or walk up to the table.'; return; }
    if (party && near === 2 && last === 2 && turn === stations[2].lines.length) {
      leave(); return;
    }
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
  const finish = night?.day === 'friday' ? 'Read the messages' : 'Go to bed';
  const exit = button(party ? finish : 'Leave flat', leave);
  controls.append(exit);
  const action = button('E · Stir poncha', use);
  const round = document.createElement('nav');
  const skip = button(finish, leave);
  const hint = document.createElement('div');
  hint.className = 'poncha-hint';
  hint.setAttribute('role', 'status');
  const guesses = document.createElement('div');
  guesses.className = 'poncha-guesses';
  let pick = -1;
  function choose(i: number) {
    if (!mixing || seconds >= 0) return;
    pick = i;
    predictions.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
    hint.textContent = `You picked the ${LANDINGS[i].toLowerCase()}. Press E or tap Stir.`;
  }
  const predictions = LANDINGS.map((target, i) => button(`${i + 1} · ${target}`, () => choose(i)));
  guesses.append(...predictions);
  function describe() {
    if (!night || !script) return;
    line.textContent = script[caption + 1];
    guesses.hidden = caption >= 0;
    if (caption < 0) {
      hint.textContent = 'Where will the lime stop? Pick 1–3 or tap a target, then stir with E.';
      if (pick >= 0) choose(pick);
    } else if (caption < 2) {
      hint.textContent = 'Watch the lime. Press E to advance at any time.';
    } else {
      const target = limeTarget(night.day);
      const verdict = pick < 0 ? 'Lime landed' : pick === target ? 'You called it!' : 'Close!';
      hint.textContent = `${verdict} · ${LANDINGS[target]} · ${caption + 1} / ${LINE_AT.length}`;
    }
  }
  round.hidden = true;
  round.append(hint, guesses, skip, action);
  bar.append(round);
  function advance() {
    if (caption === LINE_AT.length - 1) { leave(); return; }
    if (seconds < 0) night?.cue('WHISK');
    seconds = LINE_AT[caption + 1];
    play(0);
  }
  function play(dt: number) {
    if (!night || !drink || seconds < 0) return;
    const animate = seconds <= LINE_AT[2];
    seconds += dt;
    const motion = seconds * .68;
    while (hit < hits.length && motion >= hits[hit]) {
      night.cue('GLASS');
      hit++;
    }
    if (caption + 1 < LINE_AT.length && seconds >= LINE_AT[caption + 1]) {
      caption++;
      describe();
      const ended = caption === LINE_AT.length - 1;
      action.textContent = ended ? 'E · ' + finish : 'E · Next';
      skip.hidden = ended;
    }
    if (animate || !dt) {
      const t = Math.max(0, Math.min(1, motion / .86, (5.2 - motion) / .95));
      focus = reduced ? 0 : t * t * (3 - 2 * t);
      drink.step(reduced ? 6 : motion);
      resize();
    }
  }
  function ready() {
    intro = false;
    if (night) {
      mixing = true;
      pos.set(1.37, 0, .82);
      player.rotation.y = -2.1;
      header.firstChild!.textContent = 'OLD TOWN   /   ' + DAY_NAME[night.day] + ' night';
      lens.hidden = true;
      const roam = button('Look around', () => {
        mixing = !mixing;
        round.hidden = !mixing;
        controls.hidden = lens.hidden = mixing;
        roam.textContent = mixing ? 'Look around' : 'Back to poncha';
        keys.clear();
        path = [];
        if (mixing) {
          pos.set(1.37, 0, .82);
          player.rotation.y = -2.1;
          describe();
        } else line.textContent = 'Walk with WASD or tap a room. Stay as long as you like.';
        resize();
      });
      header.append(roam);
      controls.hidden = true;
      round.hidden = false;
      describe();
      resize();
      return;
    }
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
    if (mixing || intro) return;
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2((e.clientX - b.left) * 2 / b.width - 1,
      1 - (e.clientY - b.top) * 2 / b.height), camera);
    const at = ray.ray.intersectPlane(ground, new Vector3());
    if (at) go(at.x, at.z);
  };
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.code === 'Tab' ||
        (e.code === 'Space' && (!mixing || e.target instanceof HTMLButtonElement)) ||
        (e.code === 'Enter' && e.target instanceof HTMLButtonElement)) return;
    if (e.type === 'keyup') { keys.delete(e.code); return; }
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.repeat) return;
    if (mixing && /^(Digit|Numpad)[123]$/.test(e.code)) choose(Number(e.code.at(-1)) - 1);
    else if ((e.code === 'Escape' || e.code === 'Space') && !intro) leave();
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
    const elapsed = (now - then) / 1000;
    then = now;
    if (mixing) { if (!document.hidden) play(Math.min(elapsed, .25)); return; }
    const dt = Math.min(.05, elapsed);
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
      avatar.dispose(); release.forEach(fn => fn()); drink?.dispose(); house.dispose();
      sun.dispose(); lamp.dispose(); renderer.dispose(); renderer.forceContextLoss(); root.remove();
    },
  };
}
