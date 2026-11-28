// Vite fingerprints these small portraits. Only a URL is loaded until an image is shown.
const images = import.meta.glob<string>('./portraits/*/*.webp', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});

function collection(folder: string): Map<string, string> {
  const prefix = './portraits/' + folder + '/';
  return new Map(Object.entries(images).filter(([path]) => path.startsWith(prefix))
    .map(([path, url]) => [path.slice(prefix.length, -'.webp'.length), url]));
}

const sixHundred = collection('600');
const crew = collection('crew');
export const SIX_HUNDRED_AVATARS: readonly string[] = [...sixHundred.keys()].sort();

export function sixHundredPortrait(id: string): string | undefined {
  return sixHundred.get(id);
}

/** Use a member's own 600 artwork where available and the registered cast art otherwise. */
export function participantPortrait(id: string): string | undefined {
  if (id === 'flx600') return sixHundred.get('flx');
  if (id === 'qiao-lan') return crew.get('bowline');
  if (id === 'salt-monster') return crew.get('saltmonster');
  return sixHundred.get(id) ?? crew.get(id);
}
