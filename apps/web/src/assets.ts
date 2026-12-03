/**
 * Where the binary assets are served from. Every model, texture, sky and world file is read
 * relative to the asset base: `assets/` (pipeline output, see tools/assets), `models/` (the few
 * files still in git) and the baked world data (`world/`, `world-airport/`, `world-collage/`).
 * Code-shipped files such as `credits.json` and the `?world=fixture` data stay with the app.
 *
 * The base is VITE_ASSET_BASE at build time (an absolute URL of a CDN or server, or a path),
 * else the app's own base, so a local checkout serves everything from `public/`.
 *
 * In the browser both bases are resolved once against the document, so every URL built from
 * them is absolute. A relative base ('./', 'game/') would otherwise resolve against whatever
 * reads it: inside a CSS custom property (`--art: url(...)`) that is the stylesheet in
 * `assets/`, and the browser would ask for `assets/assets/art2d/...`.
 */

/** A base made absolute against the document URL, when there is one; ends with a slash. */
export function absoluteBase(base: string, documentUrl: string | undefined): string {
  const slashed = base.endsWith('/') ? base : `${base}/`;
  if (!documentUrl) return slashed;
  try {
    return new URL(slashed, documentUrl).href;
  } catch {
    return slashed;
  }
}

/**
 * Asset base from a configured value and the app base; always ends with a slash, and is
 * absolute when the document URL is given.
 */
export function resolveAssetBase(
  configured: string | undefined,
  appBase: string,
  documentUrl?: string,
): string {
  return absoluteBase(configured?.trim() || appBase || './', documentUrl);
}

/** The document URL of this page, or undefined outside a browser (tests, workers). */
function documentUrl(): string | undefined {
  return typeof document === 'undefined' ? undefined : document.baseURI;
}

/** The app base (index.html, credits.json, the world fixture), absolute in the browser. */
export const APP_BASE = absoluteBase(import.meta.env.BASE_URL || './', documentUrl());

/** The asset base of this build, absolute in the browser. */
export const ASSET_BASE = resolveAssetBase(
  import.meta.env.VITE_ASSET_BASE,
  import.meta.env.BASE_URL,
  documentUrl(),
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
