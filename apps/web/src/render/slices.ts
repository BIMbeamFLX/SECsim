/**
 * Long work in slices between frames: a generator yields where it may pause, runInSlices runs
 * it for a few milliseconds at a time and hands the main thread back in between, so another
 * quality tier keeps rendering smoothly meanwhile.
 */

/** Main thread time one slice may take, milliseconds. */
export const SLICE_MS = 6;

/** Hand the main thread back to the browser once: it may render a frame meanwhile. */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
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
  sliceMs = SLICE_MS,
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
