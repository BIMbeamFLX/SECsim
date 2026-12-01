/**
 * Where the binary assets are served from. Every model, texture, sky and world file is read
 * relative to the asset base: `assets/` (pipeline output, see tools/assets), `models/` (the few
 * files still in git) and the baked world data (`world/`, `world-airport/`, `world-collage/`). Code-shipped files such as
 * `credits.json` stay with the app.
 *
 * The base is VITE_ASSET_BASE at build time (an absolute URL of a CDN or server, or a path),
 * else the app's own base, so a local checkout serves everything from `public/`.
 */

/** Asset base from a configured value and the app base; always ends with a slash. */
export function resolveAssetBase(configured: string | undefined, appBase: string): string {
  const base = configured?.trim() || appBase || './';
  return base.endsWith('/') ? base : `${base}/`;
}

/** The asset base of this build. */
export const ASSET_BASE = resolveAssetBase(
  import.meta.env.VITE_ASSET_BASE,
  import.meta.env.BASE_URL,
);

/** Roster figures and the player figure, installed by tools/assets/own.json. */
export const ROSTER_DIR = 'assets/models/roster/';
/**
 * The Meshy story figures (Rudi, Bowline, Mapsky, Sicher, Graca, Avo, Maxi, Senhor To, Racoodni),
 * installed by tools/assets/story_meshy.py: rigged humans with idle, walk and run, a static raccoon.
 */
export const STORY_DIR = 'assets/models/story/';
/**
 * The player figure "Builder" with the fabric face wrap (char_builder_wrap.py), below the asset
 * base. Its source, roster/builder.glb with the old void face, stays installed.
 */
export const BUILDER_FILE = `${ROSTER_DIR}builder-wrap.glb`;
/**
 * Gigi with 1024 px textures for the intro's close-ups (roster game build, about 26k triangles),
 * below the asset base; the 512 px `models/gigi.glb` in git is the fallback.
 */
export const GIGI_FILE = `${ROSTER_DIR}gigi.glb`;
/** Gigi in git (512 px), used where the asset folder is missing. */
export const GIGI_FALLBACK_FILE = 'models/gigi.glb';
