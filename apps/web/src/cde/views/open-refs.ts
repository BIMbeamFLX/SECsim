/** Shared data of the open view: place names and readable labels for refs. */
import type { CdeIndex } from '../api';
import { h } from '../dom';
import type { Person } from '../sources';
import { refHref, type Story } from '../story';
import { placeLabel } from '../widgets';

/** What a ref label needs to know. */
export interface RefContext {
  index: CdeIndex;
  story: Story | null;
  people: readonly Person[];
  places: ReadonlyMap<number, string>;
}

export { loadPlaces } from '../widgets';

/** Kind of a ref: the part before the first ':'. */
export function refKind(ref: string): string {
  const at = ref.indexOf(':');
  return at < 0 ? ref : ref.slice(0, at);
}

/** A readable name for a ref: unit title, character, file name, place, doc heading. */
export function refLabel(ref: string, ctx: RefContext): string {
  const kind = refKind(ref);
  const rest = ref.slice(kind.length + 1);
  const unit = ctx.story?.byRef.get(ref);
  if (unit) return unit.title;
  switch (kind) {
    case 'npc':
      return ctx.people.find((p) => p.id === rest)?.name ?? rest;
    case 'asset':
      return rest.slice(rest.lastIndexOf('/') + 1);
    case 'place':
      return /^\d+$/.test(rest) ? placeLabel(Number(rest), ctx.places) : ref;
    case 'doc': {
      const hash = rest.indexOf('#');
      const path = hash < 0 ? rest : rest.slice(0, hash);
      const file = path.slice(path.lastIndexOf('/') + 1);
      return hash < 0 ? file : `${file} › ${rest.slice(hash + 1)}`;
    }
    case 'canon':
      return `CLAUDE.md:${rest}`;
    default:
      return ref;
  }
}

/** A link to what a ref is about, with its readable label; plain text when no view shows it. */
export function refLink(ref: string, ctx: RefContext): HTMLElement {
  const target = refHref(ref);
  const label = refLabel(ref, ctx);
  return target
    ? h('a', { class: 'cde-open-ref', href: target, title: ref, text: label })
    : h('span', { class: 'cde-open-ref cde-muted', title: ref, text: label });
}
