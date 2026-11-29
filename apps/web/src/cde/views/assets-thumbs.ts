/**
 * Lazy model thumbnails of the assets grid: one hidden shared renderer draws each model once,
 * one at a time, when its card scrolls into view. Results are cached by path in memory as
 * data URLs for this page's life; files over MAX_BYTES are skipped.
 */
import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import {
  addNeutralLight, disposeObject, fitCamera, groundModel, loadGltf, setupRenderer,
} from '../viewer';

/** Models larger than this get no thumbnail. */
export const MAX_BYTES = 12e6;
const W = 192;
const H = 144;

/** Cached result: a data URL, or an error message. */
const cache = new Map<string, { url?: string; error?: string }>();

interface Job {
  path: string;
  url: string;
  img: HTMLImageElement;
  note: HTMLElement;
}

let renderer: WebGLRenderer | null = null;
let scene: Scene | null = null;
let freeLight: (() => void) | null = null;
const camera = new PerspectiveCamera(35, W / H, 0.01, 100);
const queue: Job[] = [];
let busy = false;
let observer: IntersectionObserver | null = null;
const jobs = new WeakMap<Element, Job>();

function show(job: Job): void {
  const hit = cache.get(job.path);
  if (!hit) return;
  if (hit.url) {
    job.img.src = hit.url;
    job.img.hidden = false;
    job.note.textContent = '';
  } else {
    job.note.textContent = hit.error ?? 'no preview';
  }
}

function ensureRenderer(): { renderer: WebGLRenderer; scene: Scene } {
  if (!renderer || !scene) {
    renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    setupRenderer(renderer);
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    scene = new Scene();
    freeLight = addNeutralLight(scene, renderer);
  }
  return { renderer, scene };
}

async function draw(job: Job): Promise<void> {
  const { renderer: r, scene: s } = ensureRenderer();
  try {
    const gltf = await loadGltf(job.url);
    const model = gltf.scene;
    s.add(model);
    const size = groundModel(model);
    fitCamera(camera, size, new Vector3());
    r.render(s, camera);
    cache.set(job.path, { url: r.domElement.toDataURL('image/webp', 0.8) });
    s.remove(model);
    disposeObject(model);
  } catch (error) {
    cache.set(job.path, { error: `no preview: ${(error as Error).message || error}` });
  }
}

/** Set by stopThumbs while a draw runs; the pump frees the renderer when it ends. */
let stopped = false;

function freeRenderer(): void {
  freeLight?.();
  freeLight = null;
  renderer?.dispose();
  renderer?.forceContextLoss();
  renderer = null;
  scene = null;
}

async function pump(): Promise<void> {
  if (busy) return;
  busy = true;
  stopped = false;
  while (queue.length > 0) {
    const job = queue.shift() as Job;
    if (!job.img.isConnected) continue;
    if (!cache.has(job.path)) {
      job.note.textContent = 'rendering…';
      await draw(job);
    }
    show(job);
  }
  busy = false;
  if (stopped) freeRenderer();
}

/** Ask for a thumbnail of `path` into `img`; it renders once `img`'s card is on screen. */
export function thumb(card: HTMLElement, path: string, url: string, bytes: number,
  img: HTMLImageElement, note: HTMLElement): void {
  const job: Job = { path, url, img, note };
  if (bytes > MAX_BYTES) {
    note.textContent = 'over 12 MB: no preview';
    return;
  }
  if (cache.has(path)) {
    show(job);
    return;
  }
  observer ??= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const found = jobs.get(e.target);
      observer?.unobserve(e.target);
      if (found) {
        stopped = false;
        queue.push(found);
        void pump();
      }
    }
  }, { rootMargin: '200px' });
  jobs.set(card, job);
  observer.observe(card);
}

/** Drop queued and observed work (before the grid is rebuilt); renderer and cache stay. */
export function resetThumbs(): void {
  queue.length = 0;
  observer?.disconnect();
  observer = null;
}

/** Drop queued work and free the shared renderer (after a running draw); the cache stays. */
export function stopThumbs(): void {
  resetThumbs();
  if (busy) stopped = true;
  else freeRenderer();
}
