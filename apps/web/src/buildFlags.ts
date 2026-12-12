/**
 * Build flags, read once from Vite's env (compliance F14). Cheats (Settings > Cheats: jump to
 * any week, play any phone game, start the outings) are for us, not for beta testers: they
 * open later weeks and the locked week 6 early. They show only in a dev build (`vite`) or in a
 * build made with VITE_CHEATS=1. The demo end (VITE_DEMO_END=w1) stops the week 1 beta at its
 * end card: week 2 is not cleared for the beta yet (compliance F08, F14, F18).
 */

/** The part of `import.meta.env` the flags read. */
export interface BuildEnv {
  readonly DEV?: boolean;
  readonly VITE_CHEATS?: string;
  readonly VITE_DEMO_END?: string;
}

/** True when this build may show the Cheats section: a dev build, or VITE_CHEATS=1. */
export function cheatsEnabled(env: BuildEnv = import.meta.env): boolean {
  return env.DEV === true || env.VITE_CHEATS === '1';
}

/**
 * True when this build ends after week 1 (VITE_DEMO_END=w1): week 1's end card offers no
 * Continue, only "Stay on Friday". A dev build follows the flag too, so the end can be tried.
 */
export function demoEndsAfterWeek1(env: BuildEnv = import.meta.env): boolean {
  return env.VITE_DEMO_END === 'w1';
}
