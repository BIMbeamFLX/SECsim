import type { WorldData, WorldLocation } from '../world/format';

/** Values shown in the HUD each frame. */
export interface HudState {
  x: number;
  y: number;
  z: number;
  speed: number;
  fps: number;
  seaLevel: number;
}

/** Heads-up display: nearest location, altitude, FPS and data credits. */
export interface Hud {
  update(state: HudState): void;
  dispose(): void;
}

const OSM_CREDIT = '© OpenStreetMap contributors';
const UPDATE_INTERVAL_MS = 200;

/** Nearest location to (x, z) with its distance in metres, or null without locations. */
export function nearestLocation(
  locations: readonly WorldLocation[],
  x: number,
  z: number,
): { location: WorldLocation; distance: number } | null {
  let best: { location: WorldLocation; distance: number } | null = null;
  for (const location of locations) {
    const distance = Math.hypot(location.x - x, location.z - z);
    if (!best || distance < best.distance) best = { location, distance };
  }
  return best;
}

/** Credit line: OpenStreetMap first, then every other source of meta.sources. */
export function creditLine(data: WorldData): string {
  const others = data.meta.sources
    .filter((source) => !/openstreetmap/i.test(`${source.name} ${source.attribution}`))
    .map((source) => `${source.attribution || source.name} (${source.license})`);
  return [OSM_CREDIT, ...new Set(others)].join(' · ');
}

function formatDistance(metres: number): string {
  return metres >= 1000 ? `${(metres / 1000).toFixed(2)} km` : `${Math.round(metres)} m`;
}

/** Create the HUD inside the given container element. */
export function createHud(container: HTMLElement, data: WorldData): Hud {
  const status = document.createElement('div');
  status.className = 'hud-panel hud-status';
  const help = document.createElement('div');
  help.className = 'hud-panel hud-help';
  help.textContent = 'WASD / arrows: walk · Shift: sprint\nDrag or L: look · Wheel: zoom';
  const credits = document.createElement('div');
  credits.className = 'hud-panel hud-credits';
  credits.textContent = creditLine(data);
  container.replaceChildren(status, help, credits);
  let lastUpdate = -Infinity;

  return {
    update(state: HudState): void {
      const now = performance.now();
      if (now - lastUpdate < UPDATE_INTERVAL_MS) return;
      lastUpdate = now;
      const nearest = nearestLocation(data.locations, state.x, state.z);
      const place = nearest
        ? `${nearest.location.nr} ${nearest.location.name} · ${formatDistance(nearest.distance)}`
        : 'no locations';
      status.textContent = [
        `Nearest: ${place}`,
        `Altitude: ${(state.y - state.seaLevel).toFixed(1)} m`,
        `Speed: ${state.speed.toFixed(1)} m/s`,
        `FPS: ${Math.round(state.fps)}`,
      ].join('\n');
    },
    dispose(): void {
      container.replaceChildren();
    },
  };
}
