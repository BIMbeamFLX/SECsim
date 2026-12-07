/**
 * Every icon of the game in one registry: name -> inline SVG, drawn in the current text
 * colour and sized by the --ui-icon-* tokens (style.css). The drawings come from open-source
 * libraries (icons.manifest.json, built by scripts/build-icons.mjs): Lucide for the interface,
 * Phosphor duotone for the tech stack pictograms and the two filled marks Lucide lacks (table
 * tennis, compass rose), and the game's own drawings where no library has the glyph (the
 * parrot). No icon font, nothing loaded at runtime.
 */
import './icons.css';
import { ICON_DATA, type IconData } from './icons.data';

/** Name of an icon in the registry. */
export type IconName = keyof typeof ICON_DATA;

/** Size step of an icon: s 14 px, m 20 px, l 26 px, xl 44 px. */
export type IconSize = 's' | 'm' | 'l' | 'xl';

/** How an icon is drawn. */
export interface IconOptions {
  size?: IconSize;
  /** The icon leads a text: keep a small gap after it. */
  lead?: boolean;
  /** The icon follows a text: keep a small gap before it. */
  trail?: boolean;
}

/**
 * Root attributes per library: Lucide is stroked on a 24 grid, Phosphor filled on 256. The
 * game's own icons (icons/own/) follow the Lucide grid.
 */
const ROOT: Record<IconData['lib'], string> = {
  lucide:
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"',
  phosphor: 'viewBox="0 0 256 256" fill="currentColor"',
  own:
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"',
};

/** All icon names. */
export const ICON_NAMES = Object.keys(ICON_DATA) as IconName[];

/** True for the name of an icon in the registry. */
export function isIconName(value: unknown): value is IconName {
  return typeof value === 'string' && Object.hasOwn(ICON_DATA, value);
}

/** Library data of an icon (which library, its name there). */
export function iconSource(name: IconName): IconData {
  return ICON_DATA[name];
}

/**
 * The SVG markup of an icon. An unknown name throws: a missing icon must fail the build or the
 * test, never draw something else in silence.
 */
export function iconSvg(name: IconName, options: IconOptions = {}): string {
  if (!isIconName(name)) throw new Error(`Unknown icon "${String(name)}"`);
  const data: IconData = ICON_DATA[name];
  const classes = ['ui-icon', `is-${options.size ?? 'm'}`, `ui-icon-${data.lib}`];
  if (options.lead) classes.push('is-lead');
  if (options.trail) classes.push('is-trail');
  return (
    `<svg class="${classes.join(' ')}" data-icon="${name}" ${ROOT[data.lib]} ` +
    `aria-hidden="true" focusable="false">${data.body}</svg>`
  );
}

/** An icon as an element, for append() and prepend(). */
export function icon(name: IconName, options: IconOptions = {}): SVGSVGElement {
  const holder = document.createElement('template');
  holder.innerHTML = iconSvg(name, options);
  return holder.content.firstElementChild as SVGSVGElement;
}
