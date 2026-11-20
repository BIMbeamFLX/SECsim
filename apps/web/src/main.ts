import './style.css';
import { CONFIG, isQuality } from './config';
import { installDebugApi } from './debug';
import { createGame } from './game';
import { loadWorld, worldBaseUrl } from './world/load';

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

async function start(): Promise<void> {
  const overlay = requireElement<HTMLDivElement>('overlay');
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('quality');
  const quality = isQuality(requested) ? requested : CONFIG.defaultQuality;
  try {
    const data = await loadWorld(worldBaseUrl(window.location.search, import.meta.env.BASE_URL));
    const game = await createGame(
      requireElement<HTMLCanvasElement>('scene'),
      requireElement<HTMLDivElement>('hud'),
      data,
      quality,
    );
    installDebugApi(game);
    overlay.classList.add('hidden');
  } catch (error) {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    overlay.replaceChildren(
      document.createTextNode(`World could not be loaded.\n${message}\n\n`),
    );
    if (params.get('world') !== 'fixture') {
      const link = document.createElement('a');
      link.href = '?world=fixture';
      link.textContent = 'Open the synthetic fixture world instead';
      overlay.append(link);
    }
    throw error;
  }
}

void start();
