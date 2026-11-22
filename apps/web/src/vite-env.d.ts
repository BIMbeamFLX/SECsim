/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Asset base URL (CDN or server); empty or unset serves assets from the app base. */
  readonly VITE_ASSET_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
