import './style.css';
import { APP_BASE, ASSET_BASE } from './assets';
import { createTheme, themeSource } from './audio/theme';
import { startIntro } from './cinematic';
import { safeStorage } from './collectibles/store';
import { CONFIG } from './config';
import { installDebugApi, parseUrlOptions } from './debug';
import { installUiFonts, within } from './fonts';
import { replaySession } from './util/gameStorage';
import { createGame } from './game';
import { installGamepad } from './player/gamepad';
import { installPadNotice } from './ui/padNotice';
import { detectGpu } from './render/gpu';
import { planQuality, type QualityPlan, takeGameTier } from './render/introQuality';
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
  // Controllers press the game's keys from the first screen on (player/gamepad.ts).
  installGamepad();
  installPadNotice();
  void useLoadingArt(overlay);
  // Inter and Chakra Petch, preloaded from the asset base; the system font stands in until then.
  const fonts = installUiFonts(document, ASSET_BASE);
  const params = new URLSearchParams(window.location.search);
  // Never fall through to the persistent game if an embedded replay lost its host.
  if (params.has('replay') && window.parent !== window && !replaySession) {
    overlay.textContent = 'Reopen this mission from the logbook.';
    return;
  }
  const options = parseUrlOptions(window.location.search);
  // The address wins, then the tier chosen in the menu. With neither the game decides: it
  // starts on the tier that fits the GPU (or the one it settled on last time) and adapts.
  // The intro always plays on high with nothing adapting; the game takes its tier after it.
  const gpu = detectGpu().gpu;
  const planNow = (): QualityPlan =>
    planQuality({
      url: options.quality,
      urlAuto: options.autoQuality,
      stored: storedQuality(),
      gpu,
      storedAuto: storedAutoTier(),
      fallback: CONFIG.defaultQuality,
    });
  const plan = planNow();
  // The theme streams from Wavlake once a key or click unlocks the sound (src/audio).
  const theme = createTheme({
    assetBaseUrl: ASSET_BASE,
    storage: safeStorage(),
    source: themeSource(window.location.search),
    muted: params.get('audio') === '0',
  });
  (window as unknown as { __secsimTheme?: unknown }).__secsimTheme = theme;
  const intro = replaySession ? null : await startIntro({
    search: window.location.search,
    assetBaseUrl: ASSET_BASE,
    quality: plan.intro,
    theme,
  }).catch(() => null);
  if (intro) overlay.classList.add('hidden');
  // Load behind the fixed 21 s opening and the office. The first minigame waits for warm-up.
  const due = intro ? await intro.worldDue : { skipped: true };
  try {
    const data = await loadWorld(worldBaseUrl(window.location.search, ASSET_BASE, APP_BASE));
    // Name tags and place labels are drawn once onto canvases: give the fonts a moment first.
    await within(fonts, 1500);
    // While the intro plays, the world it borrows renders on the intro's tier at full scale. A
    // skip before the build starts (Esc on the riddle card while the world downloads, the
    // common case) builds it once, straight on the game's own tier: the tier is chosen here,
    // not at the key. A skip during the build still rebuilds once for the game's tier.
    const skipped = intro === null || due.skipped || intro.api.state().skipped;
    const onIntroTier = !skipped;
    const gamePlan = onIntroTier ? plan.game : planNow().game;
    const quality = onIntroTier ? plan.intro : gamePlan.quality;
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
        autoQuality: onIntroTier ? false : gamePlan.auto,
        renderScale: options.renderScale ?? undefined,
        onAutoTier: (tier) => storeAutoTier(`${gpu}:${tier}`),
        theme,
        // calendar hook: ?step=<objective id> starts the story there; ?flags= is for QA, cheats only.
        step: replaySession?.step ?? options.step,
        flags: options.flags,
      },
    );
    if (replaySession) {
      replaySession.dispose = () => {
        game.dispose();
        theme.dispose();
      };
    }
    if (data.roads.some(road => road.id === 'w1475010060')) {
      const walk = new URLSearchParams(window.location.search).get('walk');
      if (walk === 'waterfront') game.teleportTo(-328.64, 1532.61);
      if (walk === 'harbour-tunnel') game.teleportTo(-55, 1756.26);
    }
    if (options.hideHud) game.hideHud(true);
    installDebugApi(game, intro?.api);
    // The game takes its own tier in the tunnel's black before the bay, or when a skip is asked
    // for; the intro holds on the black until it is built, so no stall reaches the player. It
    // gets that tier ready ahead from the arrival on.
    intro?.attachWorld({
      ...game.cinematicHost(),
      prepareTier: () => void game.prepareQuality(planNow().game.quality),
      takeTier: () => void takeGameTier(game, planNow),
    });
    overlay.classList.add('hidden');
  } catch (error) {
    intro?.dispose();
    overlay.classList.remove('hidden');
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    overlay.replaceChildren(
      document.createTextNode(`World could not be loaded.\n${message}\n\n`),
    );
    if (!replaySession && params.get('world') !== 'fixture') {
      const link = document.createElement('a');
      link.href = '?world=fixture';
      link.textContent = 'Open the synthetic fixture world instead';
      overlay.append(link);
    }
    throw error;
  }
}

void start();
