/**
 * Long work in slices between frames: a generator yields where it may pause, runInSlices runs
 * it for a few milliseconds at a time and hands the main thread back in between, so another
 * quality tier keeps rendering smoothly meanwhile.
 */

/** Main thread time one slice may take, milliseconds. */
export const SLICE_MS = 6;
/**
 * Slice length while the layers are being built: no frame of the world is drawn then (the
 * loading screen covers it, or setQuality pauses the frames), so slices may be long and
 * only the progress bar needs a paint now and then.
 */
export const BUILD_SLICE_MS = 100;

let building = 0;

/** Mark the layers as being built (true) or done (false); calls nest. */
export function setBuildingLayers(on: boolean): void {
  building = Math.max(0, building + (on ? 1 : -1));
}

/** Slice length runInSlices uses by default now. */
export function defaultSliceMs(): number {
  return building > 0 ? BUILD_SLICE_MS : SLICE_MS;
}

/**
 * Hand the main thread back to the browser once: it may render a frame meanwhile. A message
 * task, not setTimeout, which browsers hold back by 4 ms or more once timeouts nest: over the
 * hundreds of slices of a tile plan that cost about a second of load time.
 */
export function yieldToBrowser(): Promise<void> {
  if (typeof MessageChannel === 'undefined') {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

/** Run steps to the end at once and return the result. */
export function runToEnd<T>(steps: Generator<unknown, T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/**
 * Run steps in slices of about sliceMs, pausing in between; resolves with the result. clock
 * and pause are injectable for tests.
 */
export async function runInSlices<T>(
  steps: Generator<unknown, T>,
  sliceMs = defaultSliceMs(),
  clock: () => number = () => performance.now(),
  pause: () => Promise<void> = yieldToBrowser,
): Promise<T> {
  let start = clock();
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (clock() - start >= sliceMs) {
      await pause();
      start = clock();
    }
  }
}
