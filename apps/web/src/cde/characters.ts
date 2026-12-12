import { PEOPLE, SPEAKER_ALIASES } from './people.data';
import type { Person } from './sources';

export type Character = Pick<Person, 'id' | 'name' | 'consent'>;

/** Keep named cast members, including registered handles whose spelling matches the id. */
export function writerCast(people: readonly (Character & Pick<Person, 'def'>)[]): Character[] {
  const cast: Character[] = people.filter(p => p.def || Object.hasOwn(PEOPLE, p.id)
    || p.name !== p.id);
  if (!cast.some(p => p.id === 'scarf')) cast.push({ id: 'scarf', name: 'Scarf', consent: '' });
  return cast.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/** An explicit broken link must never open someone else's editor. */
export function selectCharacter(cast: readonly Character[], requested = 'scarf') {
  const id = Object.hasOwn(SPEAKER_ALIASES, requested) ? SPEAKER_ALIASES[requested] : requested;
  return cast.find(p => p.id === id);
}

/** Character notes live in ordinary Markdown sections headed by the display name. */
export const CHARACTER_BOOK = 'docs/CHARACTERS.md';

function section(source: string, name: string) {
  if (!name.trim() || /[\r\n]/.test(name)) throw Error('Invalid character name.');
  const headings = [...source.matchAll(/^##[ \t]+(.+?)\r?$/gm)];
  const found = headings.filter(h => h[1].trim() === name);
  if (found.length > 1) throw Error('This name appears twice. Check the character book under Details → All text.');
  if (!found.length) return null;
  const heading = found[0];
  const start = heading.index! + heading[0].trimEnd().length;
  const end = headings[headings.indexOf(heading) + 1]?.index ?? source.length;
  const raw = source.slice(start, end);
  const text = raw.trim();
  return { text, start: start + raw.indexOf(text) };
}

/** The current note, or an empty editor for a character without a section yet. */
export function characterLore(source: string, name: string): string {
  return section(source, name)?.text ?? '';
}

/** Merge a note into the latest book without clobbering changes to any other character. */
export function reviseLore(source: string, name: string, original: string, value: string): string {
  const current = section(source, name);
  if ((current?.text ?? '') !== original) {
    throw Error('This character changed. Copy your draft before discarding it and reopening the lore.');
  }
  if (!value.trim() || /^\s*#{1,2}(?:\s|$)/m.test(value)) {
    throw Error('Enter a character note without a title or another character heading.');
  }
  const nl = source.includes('\r\n') ? '\r\n' : '\n';
  const text = value.trim().replace(/\r?\n/g, nl);
  if (!current) {
    const separator = source.endsWith('\n') ? nl : nl + nl;
    return source + separator + '## ' + name + nl + nl + text + nl;
  }
  const before = source.slice(0, current.start);
  const after = source.slice(current.start + current.text.length);
  return before + (current.text ? '' : nl + nl) + text + after;
}
