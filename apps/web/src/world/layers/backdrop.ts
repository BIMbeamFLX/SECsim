import type { Layer } from '../context';

/** Distant scenery (rest of the island). Intentionally empty in this phase. */
export function createBackdropLayer(): Layer {
  return {
    name: 'backdrop',
    async init(): Promise<void> {},
    dispose(): void {},
  };
}
