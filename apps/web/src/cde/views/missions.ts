/**
 * CDE view 'missions', route #/missions/<ref?>: the story timeline from story.ts. Each group
 * has two lanes: the units in the game code, and the doc sections that mention the group.
 * A unit card expands into its script as a screenplay with editable lines.
 */
import './missions.css';
import { ART2D } from '../../art2d';
import { SLIDE_ART } from '../../talks/art';
import { GAME, getIndex, type CdeIndex } from '../api';
import { fmtBytes, fmtInt, h } from '../dom';
import { href } from '../router';
import { loadGame, people as peopleOf, type Person } from '../sources';
import {
  STORY_GROUPS, buildStory, refHref, voicePath, type Story, type StoryGroup, type StoryLine,
  type StoryUnit,
} from '../story';
import {
  boardBadge, boardPanel, editable, loadPlaces, personChips, placeLabel, loreLink, voiceMark,
} from '../widgets';
import { ideaRow, ideasOf } from './missions-ideas';

const GROUP_LABEL: Record<StoryGroup, string> = {
  intro: 'INTRO', sunday: 'SUNDAY', monday: 'MONDAY', tuesday: 'TUESDAY', wednesday: 'WEDNESDAY', thursday: 'THURSDAY', friday: 'FRIDAY', w1: 'W1', w2: 'W2', w3: 'W3', w4: 'W4',
  w5: 'W5', w6: 'W6', talks: 'TALKS', other: 'OTHER SCRIPTS',
};

/** What a ref prefix stands for in the game. */
const SOURCE_LABEL: Record<string, string> = {
  intro: 'intro script', obj: 'objective chain', week: 'weekly missions', talk: 'talks',
  script: 'script file',
};

// UI state that survives a re-render.
let person = '';
let place = '';
let text = '';
let onlyOpen = false;
let onlyMissingVoice = false;
const expanded = new Set<string>();
const rateOpen = new Set<string>();
let savedScroll = 0;
let lastRef: string | null = null;
/** Place names (widgets.loadPlaces), loaded once. */
let places: ReadonlyMap<number, string> | null = null;

const WORLD = 'world';

function openItems(index: CdeIndex, ref: string): number {
  return index.board.filter((b) => b.ref === ref && b.status === 'open').length;
}

function spoken(u: StoryUnit): StoryLine[] {
  return u.lines.filter((l) => l.speaker !== null);
}

function short(path: string): string {
  return path.replace(/^apps\/web\//, '');
}

function matches(index: CdeIndex, u: StoryUnit): boolean {
  if (person && ![...u.people, ...u.at, ...u.named].includes(person)) return false;
  if (place && String(u.placeNr) !== place) return false;
  if (onlyOpen && openItems(index, u.ref) === 0) return false;
  if (onlyMissingVoice) {
    const s = spoken(u);
    if (s.length === 0 || s.every((l) => l.voice)) return false;
  }
  if (text) {
    const t = text.toLowerCase();
    const hay = [u.title, u.ref, u.summary, ...u.lines.map((l) => `${l.speaker ?? ''} ${l.text}`)]
      .join('\n').toLowerCase();
    if (!hay.includes(t)) return false;
  }
  return true;
}

/** Where a group's units come from: 'objective chain · src/objectives/data.ts'. */
function sourcesOf(units: StoryUnit[]): string {
  const byKind = new Map<string, Set<string>>();
  for (const u of units) {
    const kind = u.ref.slice(0, u.ref.indexOf(':'));
    const files = byKind.get(kind) ?? new Set<string>();
    files.add(short(u.file));
    byKind.set(kind, files);
  }
  return [...byKind].map(([kind, files]) => {
    const label = SOURCE_LABEL[kind] ?? kind;
    if (files.size > 2) return `${label}s · ${files.size} files`;
    return `${label} · ${[...files].join(', ')}`;
  }).join(' + ');
}

function voiceBar(u: StoryUnit): HTMLElement | null {
  const s = spoken(u);
  if (s.length === 0) return null;
  const voiced = s.filter((l) => l.voice).length;
  const pct = Math.round((voiced / s.length) * 100);
  return h('span', {
    class: 'cde-mis-voice', title: `${voiced} of ${s.length} spoken lines have a recording`,
  },
  h('span', { class: 'cde-mis-voice__bar' },
    h('span', { class: 'cde-mis-voice__fill', style: `width: ${pct}%` })),
  h('span', { class: voiced === s.length ? 'cde-ok' : 'cde-muted', text: `${voiced}/${s.length}` }),
  ' voiced');
}

/** Count of lines whose speaker the data does not tell, linked to the media list; or null. */
function unknownCount(u: StoryUnit): HTMLElement | null {
  const n = u.lines.filter((l) => !l.known).length;
  return n ? h('a', {
    class: 'cde-warn', href: href('media', 'unknown', u.ref), text: `${n} speaker unknown`,
    title: 'Texts the data gives no speaker: check who says them before the voice work',
    onclick: (e: MouseEvent) => e.stopPropagation(),
  }) : null;
}

/** Why a line cannot be edited in place. */
function reasonOf(index: CdeIndex, l: StoryLine): string {
  const f = index.lore.find((x) => x.file === l.file);
  if (!f) return `${l.file} is not in the lore index`;
  const n = f.strings.filter((s) => s.text === l.text).length;
  if (n === 0) return `No single literal in ${short(l.file)}: built from parts or a template`;
  return `Appears ${n} times in ${short(l.file)}: edit it in the lore file view`;
}

export function screenplay(index: CdeIndex, u: StoryUnit): HTMLElement {
  if (!u.lines.length) return h('p', { class: 'cde-muted', text: 'No lines.' });
  return h('div', { class: 'cde-mis-script' }, u.lines.map((l) => {
    const isCaption = l.speaker === null;
    const s = l.s;
    const textEl = s ? editable(l.file, s)
      : h('span', { class: 'cde-prose cde-mis-fixed', text: l.text, title: reasonOf(index, l) });
    const mark = isCaption ? null : voiceMark(l.voice, voicePath(l.speaker ?? '', l.hash));
    const label = !l.known ? '?' : isCaption ? '·' : (l.speaker ?? '').toUpperCase();
    const title = l.personId ? `npc:${l.personId}`
      : !l.known ? 'Speaker unknown: the data does not say who says it (stage text, button, '
        + 'status line or a voice). Not in the voice work list.'
        : isCaption ? 'Caption, title or stage text' : '';
    return h('div', { class: isCaption ? 'cde-mis-line cde-mis-line--caption' : 'cde-mis-line' },
      h('span', { class: l.known ? 'cde-mis-speaker' : 'cde-mis-speaker cde-warn', text: label,
        title }),
      h('div', { class: 'cde-mis-text' }, textEl),
      mark ?? h('span'));
  }));
}

function unitBody(index: CdeIndex, u: StoryUnit): HTMLElement {
  const mod = index.modules.find((m) => m.path === u.module);
  // Lines from other files than the unit's own (a week's stage code in missions/games.ts).
  const others = new Map<string, number | undefined>();
  for (const l of u.lines) {
    if (l.file !== u.file && !others.has(l.file)) others.set(l.file, l.s?.line);
  }
  return h('div', { class: 'cde-mis-body' },
    u.summary ? h('p', { class: 'cde-prose cde-muted cde-mis-summary', text: u.summary }) : null,
    h('div', { class: 'cde-toolbar' },
      loreLink(u.file, u.line ?? undefined),
      ...[...others].map(([file, line]) => loreLink(file, line)),
      mod ? h('span', { class: 'cde-muted cde-mono', text: `module ${short(mod.path)}` }) : null),
    u.ref === 'obj:hear-kickoff' ? h('a', { class: 'cde-btn', href: refHref('talk:kickoff'),
      text: 'Open the kick-off script and slide art' }) : null,
    u.ref === 'talk:kickoff' ? h('div', { class: 'cde-toolbar' },
      ...Object.values(SLIDE_ART.kickoff ?? {}).map(pic => {
        const path = 'assets/' + ART2D[pic.key].path;
        return index.assets.some(a => a.path === path)
          ? h('a', { class: 'cde-btn', href: refHref('asset:' + path), text: pic.key })
          : h('span', { text: 'Missing: ' + path });
      })) : null,
    h('h4', { text: `Script (${u.lines.length} lines)` }),
    screenplay(index, u),
    u.videos.length ? h('div', null,
      h('h4', { text: `Videos (${u.videos.length})` }),
      h('div', { class: 'cde-mis-videos' }, u.videos.map((v) => h('figure', null,
        h('video', { src: GAME + v.path, controls: true, preload: 'metadata' }),
        h('figcaption', {
          class: 'cde-muted cde-mono', text: `${v.name} · ${fmtBytes(v.bytes)}`,
        })))))
      : h('p', { class: 'cde-muted cde-mono', text: `No videos (assets/video/${u.key}/).` }),
    h('h4', { text: 'Tests of the module' }),
    mod && mod.tests.length
      ? h('ul', { class: 'cde-mis-tests cde-mono' }, mod.tests.map((t) => h('li', { text: t })))
      : h('p', {
        class: 'cde-muted', text: mod ? `No tests for ${short(mod.path)}.` : 'No module.',
      }),
    h('h4', { text: 'Board' }),
    boardPanel(u.ref));
}

function unitCard(index: CdeIndex, u: StoryUnit, names: Map<string, string>,
  route: string): HTMLElement {
  const isOpen = expanded.has(u.ref);
  const s = spoken(u);
  const open = openItems(index, u.ref);
  const card = h('article', {
    class: `cde-card cde-mis-unit${isOpen ? ' is-open' : ''}${route === u.ref ? ' is-route' : ''}`,
    dataset: { ref: u.ref },
  });
  const toggle = h('button', {
    class: 'cde-mis-unit__toggle', type: 'button', 'aria-expanded': String(isOpen),
    title: isOpen ? 'Collapse' : 'Show the script',
  }, h('span', { class: 'cde-accent cde-mono', text: isOpen ? '[-]' : '[+]' }),
  h('span', { class: 'cde-mis-unit__title', text: u.title }));
  toggle.addEventListener('click', () => {
    if (expanded.has(u.ref)) expanded.delete(u.ref);
    else expanded.add(u.ref);
    card.replaceWith(unitCard(index, u, names, route));
  });
  const counts = h('span', { class: 'cde-mis-counts cde-mono' },
    h('span', { text: `${u.lines.length} lines` }),
    s.length ? voiceBar(u) : h('span', { class: 'cde-muted', text: 'no spoken lines' }),
    unknownCount(u),
    u.videos.length ? h('span', { text: `${u.videos.length} video` }) : null,
    open ? h('span', { class: 'cde-accent', text: `${open} open` }) : null);
  card.append(
    h('div', { class: 'cde-mis-unit__head' }, toggle, boardBadge(u.ref),
      h('a', { class: 'cde-mono cde-mis-ref', href: refHref(u.ref, WORLD), text: u.ref,
        title: 'Link to this unit' }),
      h('div', { class: 'cde-mis-unit__meta' },
        u.placeNr !== null ? h('a', {
          class: 'cde-mono cde-mis-place', href: href('map', WORLD, String(u.placeNr)),
          text: placeLabel(u.placeNr, places), title: `Show place ${u.placeNr} on the map`,
        }) : null,
        personChips(u.people, names, u.at, u.named),
        counts)),
    isOpen ? unitBody(index, u) : '');
  return card;
}

function toolbar(story: Story, names: Map<string, string>, refill: () => void): HTMLElement {
  const ids = new Set(story.units.flatMap((u) => [...u.people, ...u.at, ...u.named]));
  const personSel = h('select', { class: 'cde-input', 'aria-label': 'Filter by person' },
    h('option', { value: '', text: 'all people' }),
    [...ids].sort((a, b) => (names.get(a) ?? a).localeCompare(names.get(b) ?? b))
      .map((id) => h('option', { value: id, text: names.get(id) ?? id })));
  personSel.value = person;
  personSel.addEventListener('change', () => {
    person = personSel.value;
    refill();
  });
  const nrs = [...story.byPlace.keys()].sort((a, b) => a - b);
  const placeSel = h('select', { class: 'cde-input', 'aria-label': 'Filter by place' },
    h('option', { value: '', text: 'all places' }),
    nrs.map((n) => h('option', { value: String(n), text: placeLabel(n, places) })));
  placeSel.value = place;
  placeSel.addEventListener('change', () => {
    place = placeSel.value;
    refill();
  });
  const textIn = h('input', {
    class: 'cde-input', type: 'search', placeholder: 'filter by text', value: text,
    'aria-label': 'Filter by text',
  });
  let timer = 0;
  textIn.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      text = textIn.value.trim();
      refill();
    }, 160);
  });
  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
    const box = h('input', { type: 'checkbox', checked: get() });
    box.addEventListener('change', () => {
      set(box.checked);
      refill();
    });
    return h('label', { class: 'cde-mis-check' }, box, ` ${label}`);
  };
  return h('div', { class: 'cde-toolbar cde-mis-toolbar' }, personSel, placeSel, textIn,
    toggle('only with open points', () => onlyOpen, (v) => (onlyOpen = v)),
    toggle('only missing voice', () => onlyMissingVoice, (v) => (onlyMissingVoice = v)));
}

function timeline(index: CdeIndex, story: Story, names: Map<string, string>,
  route: string): HTMLElement[] {
  const filtering = !!(person || place || text || onlyOpen || onlyMissingVoice);
  const out: HTMLElement[] = [];
  for (const group of STORY_GROUPS) {
    const all = story.units.filter((u) => u.group === group);
    const units = all.filter((u) => matches(index, u));
    const ideas = ideasOf(index, group);
    if (filtering && units.length === 0) continue;
    out.push(h('section', { class: 'cde-mis-group', dataset: { group } },
      h('header', { class: 'cde-mis-group__head' },
        h('h2', { class: 'cde-mis-group__name', text: GROUP_LABEL[group] }),
        h('span', { class: 'cde-muted cde-mono', text: all.length
          ? `from ${sourcesOf(all)}` : 'no unit in the code' }),
        h('span', {
          class: 'cde-muted cde-mono cde-mis-group__n',
          text: filtering ? `${units.length} of ${all.length}`
            : `${all.length} unit${all.length === 1 ? '' : 's'}`,
        })),
      h('div', { class: 'cde-mis-lanes' },
        h('div', { class: 'cde-mis-lane' },
          h('div', { class: 'cde-mis-lane__title', text: 'IN THE GAME (code)' }),
          units.length ? units.map((u) => unitCard(index, u, names, route))
            : h('p', { class: 'cde-muted', text: 'Nothing in the code yet.' })),
        h('div', { class: 'cde-mis-lane cde-mis-lane--ideas' },
          h('div', {
            class: 'cde-mis-lane__title', text: `IDEAS (docs, not rated) · ${ideas.length}`,
          }),
          ideas.length ? h('ul', { class: 'cde-mis-ideas' }, ideas.map((i) => ideaRow(i, rateOpen)))
            : h('p', { class: 'cde-muted', text: 'No doc heading mentions this part.' })))));
  }
  if (!out.length) out.push(h('p', { class: 'cde-muted', text: 'No unit matches the filters.' }));
  return out;
}

/** Render the missions view into `root`. */
export function render(root: HTMLElement, args: string[]): () => void {
  const index = getIndex();
  const route = args.join('/');
  const jump = route !== '' && route !== lastRef;
  // Open the route's card once; a re-render keeps the user's collapse.
  if (jump) expanded.add(route);
  lastRef = route;
  let alive = true;
  let tracking = false;
  const onScroll = () => {
    if (tracking) savedScroll = root.scrollTop;
  };
  root.addEventListener('scroll', onScroll, { passive: true });

  const body = h('div', { class: 'cde-mis' },
    h('p', { class: 'cde-muted cde-mono', text: 'loading story…' }));
  root.append(body);

  void (async () => {
    const game = await loadGame();
    const ppl: Person[] = peopleOf(game, index);
    const story = await buildStory(game, index, ppl);
    places = await loadPlaces();
    if (!alive) return;
    const names = new Map(ppl.map((p) => [p.id, p.name]));
    const lanes = h('div', { class: 'cde-mis-timeline' });
    const refill = () => lanes.replaceChildren(...timeline(index, story, names, route));
    const spokenAll = story.units.reduce((n, u) => n + spoken(u).length, 0);
    body.replaceChildren(
      h('p', { class: 'cde-mis-rule' },
        h('span', { class: 'cde-accent', text: '> ' }),
        'Code is the current state. Docs are ideas: judge them first (rate), then work them in.'),
      h('p', { class: 'cde-muted cde-mis-intro' },
        'Week 1 follows the Sunday to Friday objectives. Monday opens with Gigi’s kick-off. '
          + 'Friday runs the lock-in, stage demo and evening. Weekly games are listed separately.'),
      h('p', { class: 'cde-muted cde-mono cde-mis-stats' },
        `${fmtInt(story.units.length)} units · ${fmtInt(spokenAll)} spoken lines · voice `
        + `${fmtInt(story.voice.voiced)}/${fmtInt(story.voice.total)} distinct · `
        + `${fmtInt(index.media.videos.length)} videos`
        + (story.voice.stale.length ? ` · ${story.voice.stale.length} stale recordings` : '')),
      route && !story.byRef.has(route) ? h('p', {
        class: 'cde-warn cde-mono', text: `No unit '${route}' in the story: showing all units.`,
      }) : '',
      h('a', { class: 'cde-btn', href: href('screenplay'), text: 'Review the Week 1 screenplay' }),
      toolbar(story, names, refill),
      lanes);
    refill();
    if (jump) {
      const el = lanes.querySelector<HTMLElement>('.cde-mis-unit.is-route');
      // The sticky toolbar wraps at narrow widths: keep the card's head below it.
      const bar = body.querySelector<HTMLElement>('.cde-mis-toolbar');
      if (el) el.style.scrollMarginTop = `${(bar?.offsetHeight ?? 0) + 8}px`;
      el?.scrollIntoView({ block: 'start' });
    } else root.scrollTop = savedScroll;
    tracking = true;
  })().catch((error: unknown) => {
    console.error(error);
    if (alive) {
      body.replaceChildren(h('div', { class: 'cde-card cde-error',
        text: `Story failed: ${(error as Error).message}` }));
    }
  });

  return () => {
    alive = false;
    root.removeEventListener('scroll', onScroll);
  };
}
