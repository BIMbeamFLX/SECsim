/**
 * Credits sub-tab of the assets view: the game's credits.json as a searchable table. The file
 * names no asset paths, so no row is mapped to a file.
 */
import { GAME } from '../api';
import { fmtInt, h } from '../dom';

/** One entry of credits.json (assets or data). */
interface Credit {
  kind?: string;
  title: string;
  author?: string;
  author_url?: string;
  attribution?: string;
  license: string;
  license_url?: string;
  source: string;
  support_url?: string;
  support_label?: string;
  used_as: string;
  changes?: string;
}

interface Credits {
  note?: string;
  assets: Credit[];
  data: Credit[];
}

let credits: Promise<Credits> | null = null;
const state = { q: '', kind: '' };

function load(): Promise<Credits> {
  credits ??= fetch(`${GAME}credits.json`, { cache: 'no-store' }).then(async (res) => {
    if (!res.ok) throw new Error(`credits.json: HTTP ${res.status}`);
    const json = (await res.json()) as Partial<Credits>;
    return { note: json.note, assets: json.assets ?? [], data: json.data ?? [] };
  });
  credits.catch(() => (credits = null));
  return credits;
}

function link(text: string | undefined, url: string | undefined): Node | string {
  if (!text) return '';
  if (!url || !/^https?:\/\//.test(url)) return text;
  return h('a', { href: url, target: '_blank', rel: 'noopener', text });
}

function row(c: Credit, section: string): HTMLTableRowElement {
  return h('tr', null,
    h('td', { class: 'cde-copper', text: c.kind ?? section }),
    h('td', null, link(c.title, c.source)),
    h('td', null, link(c.author ?? c.attribution, c.author_url)),
    h('td', null, link(c.license, c.license_url)),
    h('td', { class: 'cde-prose cde-assets-credit-text' }, c.used_as,
      c.changes ? h('div', { class: 'cde-muted', text: c.changes }) : '',
      c.support_url ? h('div', null, link(c.support_label ?? 'support', c.support_url)) : ''),
  );
}

function text(c: Credit): string {
  return [c.kind, c.title, c.author, c.attribution, c.license, c.source, c.used_as, c.changes]
    .filter(Boolean).join(' ').toLowerCase();
}

/** Render the credits table into `root`; returns a dispose function. */
export function renderCredits(root: HTMLElement): () => void {
  let alive = true;
  const body = h('div', { class: 'cde-assets-credits' },
    h('p', { class: 'cde-muted', text: 'loading credits.json…' }));
  root.append(body);
  load().then((c) => {
    if (!alive) return;
    const all = [
      ...c.assets.map((x) => ({ c: x, s: 'asset' })),
      ...c.data.map((x) => ({ c: x, s: 'data' })),
    ];
    const kinds = [...new Set(all.map((x) => x.c.kind ?? x.s))].sort();
    const tbody = h('tbody');
    const count = h('span', { class: 'cde-muted' });
    const fill = () => {
      const q = state.q.trim().toLowerCase();
      const hits = all.filter((x) => (!state.kind || (x.c.kind ?? x.s) === state.kind)
        && (!q || text(x.c).includes(q)));
      tbody.replaceChildren(...hits.map((x) => row(x.c, x.s)));
      count.textContent = `${fmtInt(hits.length)} of ${fmtInt(all.length)} entries`
        + ` (${c.assets.length} assets, ${c.data.length} data sources)`;
    };
    const search = h('input', {
      class: 'cde-input', type: 'search', placeholder: 'search credits…', value: state.q,
    });
    search.addEventListener('input', () => {
      state.q = search.value;
      fill();
    });
    const kind = h('select', { class: 'cde-input', title: 'Kind' },
      h('option', { value: '', text: 'all kinds' }),
      kinds.map((k) => h('option', { value: k, text: k, selected: k === state.kind })));
    kind.addEventListener('change', () => {
      state.kind = kind.value;
      fill();
    });
    body.replaceChildren(
      h('div', { class: 'cde-toolbar' }, search, kind, count),
      h('p', {
        class: 'cde-muted',
        text: 'From credits.json (the game\'s Credits & data sources). It lists sources, not '
          + 'files: no entry is mapped to an asset path.',
      }),
      h('table', { class: 'cde-table' },
        h('thead', null, h('tr', null, ...['kind', 'title', 'author', 'licence', 'used as']
          .map((t) => h('th', { text: t })))),
        tbody),
    );
    fill();
  }, (error: Error) => {
    if (alive) body.replaceChildren(h('div', { class: 'cde-card cde-error', text: error.message }));
  });
  return () => {
    alive = false;
  };
}
