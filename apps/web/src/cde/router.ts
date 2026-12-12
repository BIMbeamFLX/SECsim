/** Hash routes of the CDE: '#/<view>/<arg>/...', each arg URI-encoded. */

/** Views in tab order; the first is the default. */
export const VIEW_NAMES = [
  'open', 'map', 'missions', 'npcs', 'assets', 'lore', 'media', 'structure', 'screenplay',
] as const;

export type ViewName = (typeof VIEW_NAMES)[number];

/** A parsed route. */
export interface Route {
  view: ViewName;
  args: string[];
}

/** Parse a hash like '#/npcs/gigi'; an unknown or empty view yields the default view. */
export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter((p) => p !== '');
  const decode = (p: string) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  };
  const [head, ...rest] = parts.map(decode);
  const view = (VIEW_NAMES as readonly string[]).includes(head) ? (head as ViewName) : 'open';
  return { view, args: view === head ? rest : [] };
}

/** The hash for a view and its args, e.g. `href('npcs', 'gigi')` -> '#/npcs/gigi'. */
export function href(view: ViewName, ...args: string[]): string {
  return `#/${[view, ...args].map(encodeURIComponent).join('/')}`;
}

/** Navigate to a path like '/npcs/gigi' or '#/npcs/gigi' (args must already be encoded). */
export function go(path: string): void {
  location.hash = `#/${path.replace(/^#?\/?/, '')}`;
}
