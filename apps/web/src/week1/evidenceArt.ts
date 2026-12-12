import { cssUrl } from '../art2d';

// Vite only fingerprints installed illustrations. A source checkout can play without the pack.
const pictures = import.meta.glob<string>('./art/*.webp', {
  eager: true, import: 'default', query: '?url&no-inline',
});
export const scarf = pictures['./art/scarf.webp'];

/** Provide locally installed illustrations to every scene in this game, including the end card. */
export function installEvidenceArt(container: HTMLElement): void {
  for (const [path, url] of Object.entries(pictures)) {
    const name = path.slice('./art/'.length, -'.webp'.length);
    container.style.setProperty('--w1-' + name, cssUrl(url));
    container.style.setProperty('--w1-' + name + '-label', 'none');
  }
}
