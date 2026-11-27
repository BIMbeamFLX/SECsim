/**
 * UI type: Inter (body, chips, key caps, numbers) and Chakra Petch Bold (titles, verbs), SIL OFL 1.1,
 * self-hosted below the asset base (tools/assets/fonts.json builds the woff2 files). Without
 * the files every stack falls back to the system font, so nothing breaks offline or on a fresh
 * checkout. The intro office keeps its own comic lettering (cinematic/engine/lettering.css).
 */

/** One self-hosted face: a variable font with the axis ranges the pipeline keeps, or a static one. */
export interface UiFontFace {
  family: string;
  /** Path below the asset base. */
  file: string;
  /** CSS font-weight range, e.g. '400 800'. */
  weight: string;
  /** CSS font-stretch range, e.g. '100% 125%'. */
  stretch: string;
}

/** Code points of the Latin subset; equal to UNICODE_RANGE in tools/assets/fonts.py. */
export const UNICODE_RANGE =
  'U+0020-007E, U+00A0-017F, U+2009-200A, U+2010-2015, U+2018-201A, U+201C-201E, U+2020-2022, U+2026, U+2030, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+20BF, U+2122, U+2190-2193, U+21E7, U+2212, U+2248, U+2260, U+2264-2265, U+25B8, U+25C2, U+2713-2715';

export const UI_FONTS: readonly UiFontFace[] = [
  { family: 'Inter', file: 'assets/fonts/inter-latin.woff2', weight: '400 800', stretch: '100%' },
  {
    family: 'Chakra Petch',
    file: 'assets/fonts/chakrapetch-latin.woff2',
    weight: '700',
    stretch: '100%',
  },
];

/** Font stack for canvas labels drawn in the world (name tags, place labels, mesh signs). */
export const UI_FONT_STACK = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** The @font-face rules for the faces below this asset base (font-display: swap). */
export function fontFaceCss(assetBase: string, faces: readonly UiFontFace[] = UI_FONTS): string {
  const base = assetBase.endsWith('/') ? assetBase : `${assetBase}/`;
  return faces
    .map(
      (face) =>
        `@font-face{font-family:'${face.family}';src:url('${base}${face.file}') format('woff2');` +
        `font-weight:${face.weight};font-stretch:${face.stretch};font-style:normal;` +
        `font-display:swap;unicode-range:${UNICODE_RANGE};}`,
    )
    .join('\n');
}

/**
 * Preload the woff2 files and declare the faces in the document head. Resolves when the faces
 * the canvas labels need are loaded, or failed (then the system font is used); never rejects.
 */
export function installUiFonts(doc: Document, assetBase: string): Promise<void> {
  const base = assetBase.endsWith('/') ? assetBase : `${assetBase}/`;
  for (const face of UI_FONTS) {
    const link = doc.createElement('link');
    link.rel = 'preload';
    link.as = 'font';
    link.type = 'font/woff2';
    link.crossOrigin = 'anonymous';
    link.href = `${base}${face.file}`;
    doc.head.append(link);
  }
  const style = doc.createElement('style');
  style.dataset.uiFonts = '';
  style.textContent = fontFaceCss(base);
  doc.head.append(style);
  const set = doc.fonts as FontFaceSet | undefined;
  if (!set) return Promise.resolve();
  return Promise.all([set.load("600 16px 'Inter'"), set.load("700 24px 'Chakra Petch'")]).then(
    () => undefined,
    () => undefined,
  );
}

/** Wait for a promise, but at most ms milliseconds. */
export function within(promise: Promise<void>, ms: number): Promise<void> {
  return Promise.race([promise, new Promise<void>((resolve) => setTimeout(resolve, ms))]);
}
