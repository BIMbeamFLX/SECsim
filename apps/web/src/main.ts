import './style.css';
import { APP_BASE, ASSET_BASE } from './assets';
import { createTheme, themeSource } from './audio/theme';
import { startIntro } from './cinematic';
import { safeStorage } from './collectibles/store';
import { CONFIG } from './config';
import { installDebugApi, parseUrlOptions } from './debug';
import { installUiFonts, within } from './fonts';
import { createGame } from './game';
import { autoStartTier } from './render/autoQuality';
import { detectGpu } from './render/gpu';
import { storeAutoTier, storedAutoTier, storedQuality } from './ui/menu';
import { createLoadingProgress, useLoadingArt } from './ui/progress';
import { loadWorld, worldBaseUrl } from './world/load';

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

async function start(): Promise<void> {
  const overlay = requireElement<HTMLDivElement>('overlay');
  void useLoadingArt(overlay);
  // Inter and Chakra Petch, preloaded from the asset base; the system font stands in until then.
  const fonts = installUiFonts(document, ASSET_BASE);
  const params = new URLSearchParams(window.location.search);
  const options = parseUrlOptions(window.location.search);
  // The address wins, then the tier chosen in the menu. With neither the game decides: it
  // starts on the tier that fits the GPU (or the one it settled on last time) and adapts.
  const manual = options.autoQuality ? null : (options.quality ?? storedQuality());
  const gpu = detectGpu().gpu;
  const quality = manual ?? autoStartTier(gpu, storedAutoTier(), CONFIG.defaultQuality);
  // The theme streams from Wavlake once a key or click unlocks the sound (src/audio).
  const theme = createTheme({
    assetBaseUrl: ASSET_BASE,
    storage: safeStorage(),
    source: themeSource(window.location.search),
    muted: params.get('audio') === '0',
  });
  (window as unknown as { __secsimTheme?: unknown }).__secsimTheme = theme;
  const intro = await startIntro({
    search: window.location.search,
    assetBaseUrl: ASSET_BASE,
    quality,
    theme,
  }).catch(() => null);
  if (intro) overlay.classList.add('hidden');
  try {
    const data = await loadWorld(worldBaseUrl(window.location.search, ASSET_BASE, APP_BASE));
    // Name tags and place labels are drawn once onto canvases: give the fonts a moment first.
    await within(fonts, 1500);
    const game = await createGame(
      requireElement<HTMLCanvasElement>('scene'),
      requireElement<HTMLDivElement>('hud'),
      data,
      quality,
      {
        layers: options.layers ?? undefined,
        hours: options.hours ?? undefined,
        photo: options.photo ?? undefined,
        post: options.post,
        passersby: options.passersby,
        stats: options.stats || undefined,
        assetBaseUrl: ASSET_BASE,
        appBaseUrl: APP_BASE,
        onProgress: createLoadingProgress(overlay),
        autoQuality: manual === null,
        renderScale: options.renderScale ?? undefined,
        onAutoTier: (tier) => storeAutoTier(`${gpu}:${tier}`),
        theme,
      },
    );
    if (data.roads.some(road => road.id === 'w1475010060')) {
      const walk = new URLSearchParams(window.location.search).get('walk');
      if (walk === 'waterfront') game.teleportTo(-328.64, 1532.61);
      if (walk === 'harbour-tunnel') game.teleportTo(-55, 1756.26);
    }
    if (options.hideHud) game.hideHud(true);
    installDebugApi(game, intro?.api);
    intro?.attachWorld(game.cinematicHost());
    overlay.classList.add('hidden');
  } catch (error) {
    intro?.dispose();
    overlay.classList.remove('hidden');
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
