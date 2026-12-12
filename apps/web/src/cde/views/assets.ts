/**
 * CDE view 'assets', route #/assets/<path segments?> or #/assets/:credits. Every file below
 * the asset base with its facts, a 3D or media preview, its NPC users and its board items.
 */
import './assets.css';
import { getIndex, type AssetFile, type CdeIndex } from '../api';
import { fmtBytes, fmtInt, h } from '../dom';
import { href } from '../router';
import { boardBadge } from '../widgets';
import { renderCredits } from './assets-credits';
import { assetDetail, assetUrl } from './assets-detail';
import {
  extOf, filterAssets, folderOf, folders, nameOf, summary, type AssetFilter, type AssetSort,
} from './assets-model';
import { resetThumbs, stopThumbs, thumb } from './assets-thumbs';

const CREDITS = ':credits';

const filter: AssetFilter = {
  kind: '', folder: '', text: '', rigged: false, animated: false, noLicence: false, sort: 'name',
};
let mode: 'table' | 'grid' = 'table';
let listScroll = 0;

/** Table rows per index object, so a selection change does not rebuild 900 rows. */
type Rows = Map<string, HTMLTableRowElement>;
const rowCache = new WeakMap<CdeIndex, { mark: string; rows: Rows }>();

/** Open asset board items; a hosted edit changes the board in place, so rows check it. */
function boardMark(index: CdeIndex): string {
  return index.board.filter((b) => b.ref?.startsWith('asset:') && b.status === 'open')
    .map((b) => b.id).join(',');
}

function assetHref(path: string): string {
  return href('assets', ...path.split('/'));
}

function num(n: number | undefined): string {
  return n === undefined ? '' : fmtInt(n);
}

/** The row cache of this index, emptied when the open asset board items changed. */
function rowsOf(index: CdeIndex): Map<string, HTMLTableRowElement> {
  const mark = boardMark(index);
  let cached = rowCache.get(index);
  if (!cached || cached.mark !== mark) {
    cached = { mark, rows: new Map() };
    rowCache.set(index, cached);
  }
  return cached.rows;
}

function rowOf(rows: Map<string, HTMLTableRowElement>, a: AssetFile): HTMLTableRowElement {
  let tr = rows.get(a.path);
  if (!tr) {
    const g = a.glb;
    tr = h('tr', { dataset: { path: a.path } },
      h('td', { class: 'cde-assets-name' },
        h('a', { href: assetHref(a.path), text: nameOf(a.path), title: a.path }),
        boardBadge(`asset:${a.path}`)),
      h('td', { class: 'cde-copper', text: folderOf(a.path) }),
      h('td', { class: 'cde-assets-num', text: fmtBytes(a.bytes) }),
      h('td', { class: 'cde-assets-num', text: g ? num(g.triangles) : '' }),
      h('td', {
        class: 'cde-assets-num cde-assets-opt', text: g && g.joints ? String(g.joints) : '',
      }),
      h('td', { class: 'cde-assets-opt', text: g ? g.clips.join(', ') : '' }),
      h('td', { class: 'cde-assets-num cde-assets-opt', text: g ? String(g.textures) : '' }),
    );
    rows.set(a.path, tr);
  }
  return tr;
}

function card(a: AssetFile, selected: boolean): HTMLElement {
  const img = h('img', { alt: '', hidden: true });
  const note = h('span', { class: 'cde-muted' });
  const pic = h('div', { class: 'cde-assets-thumb' }, img, note);
  const el = h('a', {
    class: selected ? 'cde-card cde-assets-card is-selected' : 'cde-card cde-assets-card',
    href: assetHref(a.path), title: a.path,
  }, pic,
  h('div', { class: 'cde-assets-card-name', text: nameOf(a.path) }),
  h('div', { class: 'cde-muted' }, `${folderOf(a.path)} · ${fmtBytes(a.bytes)}`,
    a.glb ? ` · ${fmtInt(a.glb.triangles)} tris` : '',
    a.glb && a.glb.joints ? ` · ${a.glb.joints}j` : ''));
  const ext = extOf(a.path);
  if (ext === 'glb') thumb(el, a.path, assetUrl(a.path), a.bytes, img, note);
  else if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = assetUrl(a.path);
    img.hidden = false;
  } else note.textContent = `.${ext}`;
  return el;
}

function summaryRow(index: CdeIndex, refill: () => void): HTMLElement {
  const sum = summary(index.assets);
  const total = index.assets.reduce((s, a) => s + a.bytes, 0);
  const chip = (kind: string, label: string, n: number, bytes: number) => {
    const b = h('button', {
      class: filter.kind === kind ? 'cde-btn cde-btn--small cde-btn--primary'
        : 'cde-btn cde-btn--small',
      type: 'button', title: kind ? `Show only ${kind}` : 'Show all kinds',
    }, `${label} ${fmtInt(n)} · ${fmtBytes(bytes)}`);
    b.addEventListener('click', () => {
      filter.kind = kind;
      refill();
    });
    return b;
  };
  return h('div', { class: 'cde-toolbar cde-assets-summary' },
    chip('', 'all', index.assets.length, total),
    [...sum].sort((a, b) => b[1].n - a[1].n).map(([k, v]) => chip(k, k, v.n, v.bytes)));
}

/** Render the assets view into `root`. */
export function render(root: HTMLElement, args: string[]): () => void {
  const index = getIndex();
  const disposers: (() => void)[] = [];
  const credits = args[0] === CREDITS;
  const selectedPath = credits ? '' : args.join('/');
  const selected = index.assets.find((a) => a.path === selectedPath) ?? null;

  const tabs = h('div', { class: 'cde-toolbar cde-assets-tabs' },
    h('a', {
      class: credits ? 'cde-btn' : 'cde-btn cde-btn--primary', href: href('assets'),
      text: `files ${fmtInt(index.assets.length)}`,
    }),
    h('a', {
      class: credits ? 'cde-btn cde-btn--primary' : 'cde-btn', href: href('assets', CREDITS),
      text: 'credits',
    }));
  if (credits) {
    root.append(tabs);
    disposers.push(renderCredits(root));
    return () => disposers.forEach((d) => d());
  }

  const summaryBox = h('div');
  const count = h('span', { class: 'cde-muted cde-assets-count' });
  const list = h('div', { class: 'cde-assets-list' });
  const detail = h('div', { class: 'cde-assets-detailpane' });

  const refill = () => {
    summaryBox.replaceChildren(summaryRow(index, refill));
    kindSel.value = filter.kind;
    fill();
  };

  const fill = () => {
    const shown = filterAssets(index.assets, filter);
    const bytes = shown.reduce((s, a) => s + a.bytes, 0);
    count.textContent = `${fmtInt(shown.length)} of ${fmtInt(index.assets.length)} · `
      + fmtBytes(bytes);
    if (mode === 'table') {
      const cache = rowsOf(index);
      const rows = shown.map((a) => {
        const tr = rowOf(cache, a);
        tr.classList.toggle('is-selected', a.path === selectedPath);
        return tr;
      });
      list.replaceChildren(h('table', { class: 'cde-table cde-assets-table' },
        h('thead', null, h('tr', null,
          h('th', { text: 'name' }), h('th', { text: 'folder' }),
          h('th', { class: 'cde-assets-num', text: 'size' }),
          h('th', { class: 'cde-assets-num', text: 'tris' }),
          h('th', { class: 'cde-assets-num cde-assets-opt', text: 'joints' }),
          h('th', { class: 'cde-assets-opt', text: 'clips' }),
          h('th', { class: 'cde-assets-num cde-assets-opt', text: 'tex' }))),
        h('tbody', null, rows)));
    } else {
      resetThumbs();
      list.replaceChildren(h('div', { class: 'cde-assets-grid' },
        shown.map((a) => card(a, a.path === selectedPath))));
    }
    if (shown.length === 0) list.append(h('p', { class: 'cde-muted', text: 'No file matches.' }));
  };

  const kindSel = h('select', { class: 'cde-input', title: 'Kind' },
    h('option', { value: '', text: 'all kinds' }),
    [...summary(index.assets).keys()].sort().map((k) => h('option', { value: k, text: k })));
  kindSel.value = filter.kind;
  kindSel.addEventListener('change', () => {
    filter.kind = kindSel.value;
    refill();
  });
  const folderSel = h('select', { class: 'cde-input', title: 'Folder' },
    h('option', { value: '', text: 'all folders' }),
    folders(index.assets).map(([f, n]) => h('option', { value: f, text: `${f} (${n})` })));
  folderSel.value = filter.folder;
  folderSel.addEventListener('change', () => {
    filter.folder = folderSel.value;
    fill();
  });
  const search = h('input', {
    class: 'cde-input cde-assets-search', type: 'search', placeholder: 'search path or clip…',
    value: filter.text,
  });
  search.addEventListener('input', () => {
    filter.text = search.value;
    fill();
  });
  const check = (label: string, key: 'rigged' | 'animated' | 'noLicence', title: string) => {
    const box = h('input', { type: 'checkbox', checked: filter[key] });
    box.addEventListener('change', () => {
      filter[key] = box.checked;
      fill();
    });
    return h('label', { class: 'cde-assets-check', title }, box, ` ${label}`);
  };
  const sortSel = h('select', { class: 'cde-input', title: 'Sort' },
    (['name', 'size', 'triangles'] as AssetSort[])
      .map((s) => h('option', { value: s, text: `sort: ${s}` })));
  sortSel.value = filter.sort;
  sortSel.addEventListener('change', () => {
    filter.sort = sortSel.value as AssetSort;
    fill();
  });
  const modeBtn = h('button', {
    class: 'cde-btn', type: 'button', text: mode === 'table' ? 'grid' : 'table',
    title: 'Switch between table and thumbnail grid',
  });
  modeBtn.addEventListener('click', () => {
    mode = mode === 'table' ? 'grid' : 'table';
    modeBtn.textContent = mode === 'table' ? 'grid' : 'table';
    list.scrollTop = 0;
    fill();
  });

  if (selected) {
    const d = assetDetail(selected);
    detail.append(d.el);
    disposers.push(d.dispose);
  } else {
    detail.append(h('div', { class: 'cde-prose cde-muted cde-assets-empty' },
      selectedPath ? `No asset at ${selectedPath} in the index.`
        : 'Pick a file to see its preview, facts, users and board.'));
  }

  root.append(
    tabs,
    summaryBox,
    h('div', { class: 'cde-toolbar' }, kindSel, folderSel, search,
      check('rigged', 'rigged', 'GLB with a skin (joints > 0)'),
      check('animated', 'animated', 'GLB with animation clips'),
      check('no licence note', 'noLicence', 'GLB whose asset.copyright is empty'),
      sortSel, modeBtn, count),
    h('div', { class: 'cde-assets-body' }, list, detail),
  );
  refill();
  list.addEventListener('scroll', () => (listScroll = list.scrollTop), { passive: true });
  requestAnimationFrame(() => {
    list.scrollTop = listScroll;
    const sel = list.querySelector<HTMLElement>('.is-selected');
    if (sel && (sel.offsetTop < list.scrollTop
      || sel.offsetTop > list.scrollTop + list.clientHeight)) {
      sel.scrollIntoView({ block: 'center' });
    }
  });
  return () => {
    stopThumbs();
    disposers.forEach((d) => d());
  };
}
