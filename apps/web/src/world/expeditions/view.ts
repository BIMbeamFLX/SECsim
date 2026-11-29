import {
  Color,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Texture,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ASSET_BASE } from '../../assets';
import { addStoryFigure } from '../../npc/storyFigures';
import { LOGBOOK } from '../../quests/logbook.data';
import { earlySites } from './early';
import { batchScenery } from './kit';
import { skyDome } from './atmosphere';
import { lateSites } from './late';
import type { ExpeditionSite, Stop, Week } from './types';
import './view.css';

export function chapterSites(week: Week): readonly ExpeditionSite[] {
  return week === 1 || week === 2 || week === 3 ? earlySites(week) : lateSites(week);
}

function nearbyAction(stop: Stop, x: number, z: number): Stop {
  return stop.alternatives?.reduce((near, alternative) =>
    Math.hypot(x-alternative.x,z-alternative.z) < Math.hypot(x-near.x,z-near.z) ? alternative : near, stop) ?? stop;
}

export function walk(
  site: ExpeditionSite,
  x: number,
  z: number,
  yaw: number,
  forward: number,
  side: number,
  dt: number,
): [number, number] {
  const [left, right, far, near] = site.bounds;
  const distance =
    ((site.vehicle === 'jetski' ? 28 : 4.8) * dt) / Math.max(1, Math.hypot(forward, side));
  return [
    Math.max(
      left,
      Math.min(right, x + distance * (side * Math.cos(yaw) - forward * Math.sin(yaw))),
    ),
    Math.max(far, Math.min(near, z - distance * (forward * Math.cos(yaw) + side * Math.sin(yaw)))),
  ];
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
function release(world: Group) {
  const resources = new Set<{ dispose: () => void }>();
  // Roster anchors own their loaded skeletons and release them on removal.
  const children = [...world.children];
  world.clear();
  for (const child of children)
    child.traverse((node) => {
      const m = node as Mesh;
      if (m instanceof InstancedMesh) resources.add(m);
      if (m.geometry) resources.add(m.geometry);
      if (m.material)
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          resources.add(mat);
          for (const value of Object.values(mat))
            if (value instanceof Texture) resources.add(value);
        }
    });
  resources.forEach((resource) => resource.dispose());
}

/** A bounded, on-demand field visit. Returning to the phone disposes this renderer. */
export function mountExpedition(host: HTMLElement, week: Week, onExit: () => void): () => void {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new Scene(),
    world = new Group(),
    camera = new PerspectiveCamera(62, 1, 0.08, 3000);
  const skyLight = new HemisphereLight(0xf3f4f7, 0x747883, 1.8);
  const sun = new DirectionalLight(0xfff2d8, 2.1);
  sun.position.set(-5, 8, 6);
  scene.add(world, skyLight, sun);
  const route = chapterSites(week);
  let index = 0,
    stopIndex = 0,
    site = route[0],
    x = 0,
    z = 0,
    yaw = 0,
    pitch = -0.13,
    finished = false;
  const root = element('section'),
    frame = element('div'),
    title = element('h3'),
    detail = element('p');
  const hint = element('p'),
    result = element('p'),
    pad = element('div'),
    actions = element('div');
  const use = element('button'),
    next = element('button', 'Next location'),
    exit = element('button', LOGBOOK.back);
  root.className = 'exp-visit';
  frame.className = 'exp-frame';
  pad.className = 'exp-pad';
  actions.className = 'exp-actions';
  result.setAttribute('role', 'status');
  hint.className = 'exp-hint';
  result.className = 'exp-result';
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute(
    'aria-label',
    '3D field visit. WASD moves, arrows turn, E interacts. Drag to look.',
  );
  frame.append(renderer.domElement);
  actions.append(use, next, exit);
  root.append(title, detail, frame, hint, pad, actions, result);
  host.append(root);
  const clear = new AbortController(),
    opts = { signal: clear.signal },
    keys = new Set<string>();
  const keypress = (key: string) => (keys.has(key) ? 1 : 0);
  let ski: Group | undefined, sub: Group | undefined;
  let siteStart = 0,
    quietStart: number | undefined;
  let starLayers: Object3D[] = [];
  let waterShader: ShaderMaterial | undefined;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const enter = () => {
    release(world);
    world.userData = { elapsed: 0 };
    siteStart = performance.now();
    quietStart = undefined;
    site = route[index];
    site.build(world);
    starLayers = world.children.filter((node) => node.name === 'stars');
    batchScenery(world);
    const alpine =
      !!world.getObjectByName('terrain-arieiro') ||
      !!world.getObjectByName('terrain-ruivo') ||
      !!world.getObjectByName('terrain-ridge');
    skyDome(world, site.sky, !!site.night, alpine);
    waterShader = (world.getObjectByName('surface-water') as Mesh | undefined)?.material as
      | ShaderMaterial
      | undefined;
    if (waterShader) waterShader.uniforms.horizon.value.setHex(site.sky);
    [x, z] = site.spawn;
    yaw = 0;
    pitch = alpine ? 0.025 : -0.075;
    stopIndex = 0;
    finished = false;
    keys.clear();
    ski = world.getObjectByName('jet-ski') as Group | undefined;
    sub = world.getObjectByName('submarine') as Group | undefined;
    title.textContent = site.title;
    detail.textContent = site.detail;
    result.textContent = '';
    scene.background = new Color(site.sky);
    const wideHorizon = alpine || site.vehicle || world.getObjectByName('bay-rooftops');
    scene.fog = new FogExp2(site.sky, wideHorizon ? 0.00046 : 0.0022);
    for (const [id, file] of [
      ['three-master', 'models/world/funchal-carrack/lod1.glb'],
      ['launch-taxi', 'assets/models/vehicles/taxi/lod1.glb'],
      ['bank-yacht', 'assets/models/harbour/yacht_large/lod0_256.glb'],
    ]) {
      const standIn = world.getObjectByName(id);
      if (!standIn) continue;
      void new GLTFLoader()
        .setMeshoptDecoder(MeshoptDecoder)
        .loadAsync(ASSET_BASE + file)
        .then((asset) => {
          if (!standIn.parent) {
            release(asset.scene);
            return;
          }
          asset.scene.position.copy(standIn.position);
          asset.scene.rotation.copy(standIn.rotation);
          if (site.id === 'deck-monitor') asset.scene.position.y = -3.58;
          world.add(asset.scene);
          standIn.removeFromParent();
          release(standIn as Group);
        })
        .catch(() => {
          /* The field silhouette remains in place if the kit is offline. */
        });
    }
    if (site.id === 'masthead') addStoryFigure(world, 'bowline', -3.1, 0, -5);
    skyLight.intensity = site.night ? 1.0 : 1.8;
    sun.intensity = site.night ? 1.45 : 2.1;
    sun.color.set(site.night ? 0xc5d4ef : 0xfff2d8);
    use.hidden = false;
    use.disabled = true;
    use.textContent = site.stops[0].label;
    next.hidden = !site.optional || index + 1 >= route.length;
    renderer.domElement.focus({ preventScroll: true });
  };
  function interact() {
    const stage = site.stops[stopIndex];
    if (!stage) return;
    const stop = nearbyAction(stage,x,z);
    if (stop.ready?.(world) === false || Math.hypot(stop.x - x, stop.z - z) > 3.2) return;
    result.textContent = stop.activate?.(world) ?? stop.result;
    stopIndex++;
    if (stopIndex === site.stops.length) {
      finished = true;
      use.hidden = true;
      next.hidden = index + 1 >= route.length;
      hint.textContent = '';
      if (site.quietSeconds) {
        quietStart = performance.now();
        detail.textContent = '';
      }
      (next.hidden ? exit : next).focus({ preventScroll: true });
    }
  }
  use.addEventListener('click', interact, opts);
  next.addEventListener(
    'click',
    () => {
      if ((finished || site.optional) && index + 1 < route.length) {
        index++;
        enter();
      }
    },
    opts,
  );
  exit.addEventListener('click', onExit, opts);
  const handled = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'KeyE',
  ]);
  const setKey = (event: KeyboardEvent, down: boolean) => {
    if (
      !handled.has(event.code) ||
      (!root.contains(document.activeElement) && !keys.has(event.code))
    )
      return;
    event.stopPropagation();
    event.preventDefault();
    if (down) keys.add(event.code);
    else keys.delete(event.code);
    if (down && !event.repeat && event.code === 'KeyE') interact();
  };
  window.addEventListener('keydown', (e) => setKey(e, true), { ...opts, capture: true });
  window.addEventListener('keyup', (e) => setKey(e, false), { ...opts, capture: true });
  window.addEventListener('blur', () => keys.clear(), opts);
  for (const [label, key] of [
    ['Turn left', 'ArrowLeft'],
    ['Forward', 'KeyW'],
    ['Turn right', 'ArrowRight'],
    ['Back', 'KeyS'],
  ]) {
    const btn = element('button', label);
    btn.addEventListener(
      'pointerdown',
      (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        keys.add(key);
      },
      opts,
    );
    btn.addEventListener('lostpointercapture', () => keys.delete(key), opts);
    pad.append(btn);
  }
  const canvas = renderer.domElement;
  let lastX = 0,
    lastY = 0;
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({ preventScroll: true });
      lastX = e.clientX;
      lastY = e.clientY;
    },
    opts,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      yaw -= (e.clientX - lastX) * 0.007;
      pitch = Math.max(-0.85, Math.min(1.1, pitch - (e.clientY - lastY) * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
    },
    opts,
  );
  const resize = new ResizeObserver(() => {
    const w = Math.max(1, frame.clientWidth),
      h = Math.max(1, frame.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  resize.observe(frame);
  enter();
  let previous = performance.now(),
    raf = 0,
    disposed = false;
  const tick = (now: number) => {
    if (disposed) return;
    const dt = Math.min((now - previous) / 1000, 0.09);
    previous = now;
    const elapsed = Math.max(0, (now - siteStart) / 1000);
    world.userData.elapsed = elapsed;
    site.update?.(world, elapsed, reducedMotion);
    if (quietStart !== undefined && site.quietSeconds) {
      const rest = (now - quietStart) / 1000;
      if (!reducedMotion)
        for (const layer of starLayers)
          layer.rotation.y = (Math.min(rest, site.quietSeconds) * 2 * Math.PI) / 86164;
      if (rest > 3 && rest < site.quietSeconds && result.textContent) result.textContent = '';
      if (rest >= site.quietSeconds) {
        result.textContent = 'Four minutes on the ridge. The mast is still standing.';
        quietStart = undefined;
      }
    }
    yaw += (keypress('ArrowLeft') - keypress('ArrowRight')) * dt * 1.65;
    const forward =
      Math.max(keypress('ArrowUp'), keypress('KeyW')) -
      Math.max(keypress('ArrowDown'), keypress('KeyS'));
    [x, z] = walk(site, x, z, yaw, forward, keypress('KeyD') - keypress('KeyA'), dt);
    if (site.vehicle && ski) {
      ski.position.set(x, 0, z);
      ski.rotation.y = yaw;
    }
    if (sub?.userData.surfacing) {
      sub.position.y = Math.min(-0.2, sub.position.y + dt * 0.95);
      if (sub.position.y >= -0.2 && !sub.userData.hatchOpen) {
        sub.userData.hatchOpen = true;
        addStoryFigure(sub, 'rudi', 1.2, 2.98, 0);
        result.textContent =
          "Rudi: “Is the mesh up? Then listen to the water. I'm surfacing. Bring the box.”";
      }
    }
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, yaw, 0);
    camera.position.set(x, site.vehicle ? 1.4 : 1.65, z);
    if (site.cameraOffset) {
      const [dx,dy,dz] = site.cameraOffset(world,elapsed,reducedMotion);
      camera.position.x+=dx;
      camera.position.y+=dy;
      camera.position.z+=dz;
    }
    if (!finished) {
      const stop = nearbyAction(site.stops[stopIndex],x,z),
        m = Math.hypot(stop.x - x, stop.z - z);
      const instruction = stop.label + ' · ' + Math.ceil(m) + ' m';
      const ready = stop.ready?.(world) !== false;
      if (hint.textContent !== (ready ? instruction : ''))
        hint.textContent = ready ? instruction : '';
      use.hidden = !ready;
      if (use.textContent !== stop.label) use.textContent = stop.label;
      use.disabled = !ready || m > 3.2;
    }
    if (waterShader && !reducedMotion) waterShader.uniforms.time.value += dt;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    clear.abort();
    resize.disconnect();
    release(world);
    renderer.dispose();
    renderer.forceContextLoss();
    root.remove();
  };
}
