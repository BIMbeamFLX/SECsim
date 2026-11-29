/**
 * CDE view 'structure': the project at a glance. The ISO 19650 CDE states as git (work in
 * progress, shared, published, archived), the pipeline, modules, documents, recent commits
 * and the index for bots. Route '#/structure/<section?>', or '#/structure/module/<path>' to
 * mark a module row.
 */
import './structure.css';
import { fileText, getIndex, type CdeIndex, type ModuleInfo } from '../api';
import { fmtInt, h } from '../dom';
import { parseRoute } from '../router';
import { refHref } from '../story';
import { loreFileHref } from './open-checks';
import { moduleHref, pipelineDiagram } from './structure-diagram';

let sortBy: 'name' | 'size' = 'name';
let lastJump: string | undefined;
let savedScroll = 0;
/** Path -> why CLAUDE.md names it, parsed once per page from CLAUDE.md's first lines. */
let canonDocs: Promise<Map<string, string>> | null = null;

/** Render the structure view into `root`. */
export function render(root: HTMLElement, args: string[]): () => void {
  const index = getIndex();
  const jumpKey = args.join('/');
  const jump = jumpKey !== lastJump ? jumpKey : '';
  lastJump = jumpKey;
  const selected = args[0] === 'module' ? args.slice(1).join('/') : '';
  const diagram = pipelineDiagram(index);
  const docsHost = h('div', {}, docsTable(index, null));
  root.append(
    statesPanel(index),
    h('section', { class: 'cde-panel', id: 'cde-structure-pipeline' },
      h('div', { class: 'cde-panel__title', text: '~/secsim $ how it fits together' }),
      diagram.el),
    modulesPanel(index, selected),
    h('section', { class: 'cde-panel', id: 'cde-structure-docs' },
      h('div', { class: 'cde-panel__title', text: '~/secsim $ ls *.md docs/**/*.md' }), docsHost),
    commitsPanel(index),
    botsPanel(index),
  );
  const onScroll = () => (savedScroll = root.scrollTop);
  root.addEventListener('scroll', onScroll);
  const place = () => {
    const el = selected
      ? root.querySelector('.cde-structure-mod.is-selected')
      : jump ? root.querySelector(`#cde-structure-${CSS.escape(jump)}`) : null;
    if (jump && el) el.scrollIntoView({ block: selected ? 'center' : 'start' });
    else root.scrollTop = savedScroll;
  };
  requestAnimationFrame(place);

  let alive = true;
  canonDocs ??= readCanonDocs();
  void canonDocs.then((marks) => {
    if (alive) docsHost.replaceChildren(docsTable(index, marks));
  });
  return () => {
    alive = false;
    diagram.dispose();
    root.removeEventListener('scroll', onScroll);
    // A tab switch is a fresh visit: the next '#/structure/<arg>' jumps again, from the top.
    if (parseRoute(location.hash).view !== 'structure') {
      lastJump = undefined;
      savedScroll = 0;
    }
  };
}

// --------------------------------------------------------------------------------- states

function column(title: string, note: string, ...body: (Node | string)[]): HTMLElement {
  return h('div', { class: 'cde-structure-state' },
    h('div', { class: 'cde-structure-state__head' },
      h('span', { class: 'cde-structure-state__title', text: title }),
      h('span', { class: 'cde-muted', text: note })),
    h('div', { class: 'cde-structure-state__body' }, ...body));
}

function statesPanel(index: CdeIndex): HTMLElement {
  const { git } = index;
  const current = git.branch;
  const wip = git.branches.filter((b) => b.ahead > 0);
  // An older index (hosted build of an older CDE) has no git.main.
  const main = git.main ? { name: git.main.ref, ...git.main } : null;
  const here = (name: string) => name === current;
  const branchRow = (b: CdeIndex['git']['branches'][number]) => h('li', {
    class: `cde-structure-branch${here(b.name) ? ' is-current' : ''}`,
    title: b.subject,
  },
  h('span', { class: 'cde-structure-branch__name' },
    here(b.name) ? h('span', { class: 'cde-badge cde-badge--ok', text: 'head' }) : '',
    b.name),
  h('span', { class: 'cde-muted cde-structure-branch__meta' },
    `${b.date} · +${b.ahead}`, b.behind ? ` −${b.behind}` : ''),
  h('span', { class: 'cde-muted cde-structure-branch__subject', text: b.subject }));

  const dirty = h('details', { class: 'cde-structure-dirty' },
    h('summary', {},
      h('span', {
        class: git.dirty.length ? 'cde-warn' : 'cde-ok', text: `${git.dirty.length} uncommitted`,
      }),
      h('span', { class: 'cde-muted', text: ' files' })),
    h('ul', { class: 'cde-structure-list' }, ...git.dirty.map((row) => h('li', {},
      h('span', { class: 'cde-copper', text: row.slice(0, 2) }), ` ${row.slice(3)}`))));

  const prs = git.prs;
  const shared = !prs
    ? [h('p', { class: 'cde-muted', text: 'GitHub not reachable when the index was built.' })]
    : prs.length === 0 ? [h('p', { class: 'cde-muted', text: 'No open pull requests.' })]
      : [h('ul', { class: 'cde-structure-list' }, ...prs.map((p) => h('li', {
        class: here(p.branch) ? 'is-current' : '',
      },
      h('a', { href: p.url, target: '_blank', rel: 'noopener', text: `#${p.number} ${p.title}` }),
      p.draft ? h('span', { class: 'cde-badge', text: 'draft' }) : '',
      h('div', { class: 'cde-muted cde-mono', text: p.branch }))))];

  const published = main
    ? [h('div', { class: 'cde-structure-main' },
      h('span', { class: 'cde-structure-branch__name' },
        here(main.name) ? h('span', { class: 'cde-badge cde-badge--ok', text: 'head' }) : '',
        main.name),
      h('span', { class: 'cde-muted cde-mono', text: `${main.hash} · ${main.date}` }),
      h('p', { class: 'cde-prose cde-structure-main__subject', text: main.subject }))]
    : [h('p', { class: 'cde-muted', text: 'No main branch in this checkout.' })];

  const archived = git.tags.length
    ? [h('ul', { class: 'cde-structure-list' }, ...git.tags.map((t) => h('li', { text: t })))]
    : [h('p', { class: 'cde-muted', text: 'No tags yet.' })];

  return h('section', { class: 'cde-panel', id: 'cde-structure-states' },
    h('div', { class: 'cde-panel__title', text: '~/secsim $ git — CDE states (ISO 19650)' }),
    h('div', { class: 'cde-structure-states' },
      column('Work in progress', `feature branches ahead of main · ${wip.length}`,
        h('ul', { class: 'cde-structure-list cde-structure-branches' }, ...wip.map(branchRow)),
        dirty),
      column('Shared', `open pull requests · ${prs ? prs.length : '?'}`, ...shared),
      column('Published', 'merged to main', ...published),
      column('Archived', `tags · ${git.tags.length}`, ...archived)));
}

// -------------------------------------------------------------------------------- modules

function loreOf(index: CdeIndex, m: ModuleInfo): string[] {
  return index.lore.map((f) => f.file).filter((file) => {
    if (!file.startsWith(`${m.path}/`)) return false;
    // The root module holds only the files directly in src/.
    return m.path !== 'apps/web/src' || !file.slice(m.path.length + 1).includes('/');
  });
}

function moduleRow(index: CdeIndex, m: ModuleInfo, max: number, selected: string) {
  const lore = loreOf(index, m);
  const pct = max ? (100 * m.lines) / max : 0;
  const tests = m.tests.length
    ? h('details', { class: 'cde-structure-tests' },
      h('summary', { text: String(m.tests.length) }),
      h('ul', { class: 'cde-structure-list' }, ...m.tests.map((t) => h('li', { text: t }))))
    : h('span', { class: 'cde-warn', text: '0' });
  return h('tr', {
    class: `cde-structure-mod${m.path === selected ? ' is-selected' : ''}`,
    id: `cde-structure-mod-${m.path}`,
  },
  h('td', {}, h('a', { class: 'cde-mono', href: moduleHref(m.path), text: m.path })),
  h('td', { class: 'cde-structure-mod__doc', text: m.doc || '—' }),
  h('td', { class: 'cde-structure-num', text: fmtInt(m.files) }),
  h('td', {}, h('div', { class: 'cde-structure-lines' },
    h('span', { class: 'cde-structure-bar' },
      h('span', { class: 'cde-structure-bar__fill', style: `width: ${pct.toFixed(2)}%` })),
    h('span', { class: 'cde-structure-num', text: fmtInt(m.lines) }))),
  h('td', {}, tests),
  h('td', {}, ...lore.map((file) => h('a', {
    class: 'cde-structure-lore', href: loreFileHref(file), title: file,
    text: file.slice(m.path.length + 1),
  }))));
}

function modulesPanel(index: CdeIndex, selected: string): HTMLElement {
  const max = Math.max(0, ...index.modules.map((m) => m.lines));
  const host = h('div', {});
  const draw = () => {
    const sorted = [...index.modules].sort((a, b) => sortBy === 'size'
      ? b.lines - a.lines : a.path.localeCompare(b.path));
    host.replaceChildren(...(['client', 'tools'] as const).map((area) => {
      const mods = sorted.filter((m) => m.area === area);
      const lines = mods.reduce((sum, m) => sum + m.lines, 0);
      return h('div', {},
        h('h3', {}, area === 'client' ? 'client · apps/web/src' : 'tools',
          h('span', {
            class: 'cde-muted', text: ` ${mods.length} modules · ${fmtInt(lines)} lines`,
          })),
        h('table', { class: 'cde-table cde-structure-mods' },
          h('thead', {}, h('tr', {}, ...['module', 'header', 'files', 'lines', 'tests', 'lore']
            .map((t) => h('th', { text: t })))),
          h('tbody', {}, ...mods.map((m) => moduleRow(index, m, max, selected)))));
    }));
  };
  const sortBtn = (key: 'name' | 'size') => h('button', {
    class: `cde-btn cde-btn--small${sortBy === key ? ' cde-btn--primary' : ''}`, type: 'button',
    text: key,
    onclick: () => {
      sortBy = key;
      for (const b of toolbar.querySelectorAll('button')) {
        b.classList.toggle('cde-btn--primary', b.textContent === key);
      }
      draw();
    },
  });
  const toolbar = h('div', { class: 'cde-toolbar' },
    h('span', { class: 'cde-copper', text: 'sort' }), sortBtn('name'), sortBtn('size'),
    h('span', { class: 'cde-muted', text: `bars share one scale: ${fmtInt(max)} lines = full` }));
  draw();
  return h('section', { class: 'cde-panel', id: 'cde-structure-modules' },
    h('div', { class: 'cde-panel__title', text: '~/secsim $ ls apps/web/src tools' }),
    toolbar, host);
}

// ------------------------------------------------------------------------------ documents

/**
 * The documents CLAUDE.md names in its first lines (before the first '## '), each with the
 * words that name it: 'read first', 'then', 'follow', 'open questions'; CLAUDE.md 'wins'.
 */
async function readCanonDocs(): Promise<Map<string, string>> {
  const marks = new Map<string, string>();
  let text = '';
  try {
    text = await fileText('CLAUDE.md');
  } catch {
    return marks;
  }
  const head = text.split(/\r?\n## /)[0];
  let role = 'named';
  for (const m of head.matchAll(/\b(Read|then|follow|open questions)\b|`([^`]+\.md)`/g)) {
    if (m[1]) role = m[1] === 'Read' ? 'read first' : m[1] === 'then' ? 'read then' : m[1];
    else if (m[2] && !marks.has(m[2])) marks.set(m[2], role);
  }
  if (/CLAUDE\.md wins/.test(head)) marks.set('CLAUDE.md', 'wins');
  return marks;
}

function docsTable(index: CdeIndex, marks: Map<string, string> | null): HTMLElement {
  const order = ['wins', 'read first', 'read then', 'follow', 'open questions'];
  const rank = (path: string) => {
    const mark = marks?.get(path);
    return mark === undefined ? order.length + 1 : order.indexOf(mark) + 1 || order.length;
  };
  const docs = [...index.docs]
    .sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path));
  return h('div', {},
    h('p', { class: 'cde-muted' }, `${index.docs.length} documents. `,
      marks ? `${marks.size} marked as CLAUDE.md's first lines name them.`
        : 'Reading CLAUDE.md for the authoritative ones…'),
    h('table', { class: 'cde-table cde-structure-docs' },
      h('thead', {}, h('tr', {}, ...['canon', 'title', 'path', 'lines', 'last commit']
        .map((t) => h('th', { text: t })))),
      h('tbody', {}, ...docs.map((d) => {
        const mark = marks?.get(d.path);
        return h('tr', { class: mark ? 'cde-structure-doc--canon' : '' },
          h('td', {}, mark ? h('span', { class: 'cde-badge cde-badge--count', text: mark }) : ''),
          h('td', {}, h('a', { href: refHref(`doc:${d.path}`), text: d.title })),
          h('td', { class: 'cde-muted cde-mono', text: d.path }),
          h('td', { class: 'cde-structure-num', text: fmtInt(d.lines) }),
          h('td', { class: 'cde-muted', text: d.updated || 'not committed' }));
      }))));
}

// -------------------------------------------------------------------------- commits, bots

function commitsPanel(index: CdeIndex): HTMLElement {
  return h('section', { class: 'cde-panel', id: 'cde-structure-commits' },
    h('div', {
      class: 'cde-panel__title', text: `~/secsim $ git log -${index.git.commits.length}`,
    }),
    h('table', { class: 'cde-table' },
      h('tbody', {}, ...index.git.commits.map((c) => h('tr', {},
        h('td', { class: 'cde-accent cde-mono', text: c.hash }),
        h('td', { class: 'cde-muted', text: c.date }),
        h('td', { class: 'cde-copper', text: c.author }),
        h('td', { text: c.subject }))))));
}

function botsPanel(index: CdeIndex): HTMLElement {
  const url = new URL('./__cde/index.json', location.href).href;
  const row = (label: string, value: Node | string) => h('tr', {},
    h('th', { scope: 'row', text: label }), h('td', {}, value));
  return h('section', { class: 'cde-panel', id: 'cde-structure-bots' },
    h('div', { class: 'cde-panel__title', text: '~/secsim $ for bots' }),
    h('table', { class: 'cde-table cde-structure-bots' },
      h('tbody', {},
        row('index', h('a', { class: 'cde-mono', href: url, target: '_blank', text: url })),
        row('command', h('code', { class: 'cde-mono', text: 'node scripts/cde.ts index' })),
        row('in', h('span', { class: 'cde-mono', text: 'apps/web (CDE_PUBLIC: asset folder)' })),
        row('built', h('span', { title: index.generatedAt, text: index.generatedAt })),
        row('mode', index.writable ? 'local, writable' : 'hosted, read-only'),
        row('handbook', h('a', { href: refHref('doc:docs/CDE.md'), text: 'docs/CDE.md' })))));
}
