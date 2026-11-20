import type { WorldData, WorldLocation } from '../world/format';
import { createCreditsView } from './credits';

/** Values shown in the HUD each frame. */
export interface HudState {
  x: number;
  y: number;
  z: number;
  speed: number;
  fps: number;
  seaLevel: number;
  /** Speed of the ridden vehicle, km/h; null or absent on foot. */
  vehicleKmh?: number | null;
  /** Hint shown at the bottom centre, e.g. "E: ride scooter". */
  prompt?: string | null;
}

/** Heads-up display: nearest location, altitude, FPS and data credits. */
export interface Hud {
  update(state: HudState): void;
  /** Open or close the credits view; without an argument it toggles. */
  toggleCredits(open?: boolean): void;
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

/** Create the HUD inside the given container element; creditsUrl points at credits.json. */
export function createHud(
  container: HTMLElement,
  data: WorldData,
  creditsUrl = './credits.json',
): Hud {
  const status = document.createElement('div');
  status.className = 'hud-panel hud-status';
  const help = document.createElement('div');
  help.className = 'hud-panel hud-help';
  help.textContent =
    'WASD / arrows: walk · Shift: sprint\nDrag or L: look · Wheel: zoom\n' +
    'E: ride / leave scooter · C: credits';
  const prompt = document.createElement('div');
  prompt.className = 'hud-panel';
  Object.assign(prompt.style, {
    left: '50%',
    bottom: '14%',
    transform: 'translateX(-50%)',
    fontSize: '15px',
    display: 'none',
  });
  const credits = document.createElement('div');
  credits.className = 'hud-panel hud-credits';
  const creditsButton = document.createElement('button');
  creditsButton.type = 'button';
  creditsButton.className = 'hud-credits-button';
  creditsButton.textContent = 'Credits (C)';
  credits.append(creditLine(data), ' · ', creditsButton);
  container.replaceChildren(status, help, credits, prompt);
  const creditsView = createCreditsView(container, creditsUrl, creditLine(data));
  creditsButton.addEventListener('click', () => creditsView.toggle());
  let lastUpdate = -Infinity;
  let shownPrompt = '';

  return {
    update(state: HudState): void {
      const text = state.prompt ?? '';
      if (text !== shownPrompt) {
        shownPrompt = text;
        prompt.textContent = text;
        prompt.style.display = text === '' ? 'none' : '';
      }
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
        typeof state.vehicleKmh === 'number'
          ? `Scooter: ${Math.round(state.vehicleKmh)} km/h`
          : `Speed: ${state.speed.toFixed(1)} m/s`,
        `FPS: ${Math.round(state.fps)}`,
      ].join('\n');
    },
    toggleCredits(open?: boolean): void {
      creditsView.toggle(open);
    },
    dispose(): void {
      creditsView.dispose();
      container.replaceChildren();
    },
  };
}
