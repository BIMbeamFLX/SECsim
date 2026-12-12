/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Asset base URL (CDN or server); empty or unset serves assets from the app base. */
  readonly VITE_ASSET_BASE?: string;
  /** '1' shows Settings > Cheats in a production build too (src/buildFlags.ts). */
  readonly VITE_CHEATS?: string;
  /** 'w1' ends the build after week 1: the end card offers no Continue (src/buildFlags.ts). */
  readonly VITE_DEMO_END?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
