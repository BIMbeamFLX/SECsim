/**
 * CDE view 'media': voice-over and mission videos, the work list for recording.
 * Routes: #/media (overview), #/media/<personId>, #/media/speaker/<slug>, #/media/unit/<ref>,
 * #/media/file/<repo path segments> (line lists), #/media/unknown[/<ref> | /file/<path>]
 * (texts whose speaker the data does not tell).
 */
import './media.css';
import { getIndex, type CdeIndex, type VideoFile } from '../api';
import { clear, fmtBytes, fmtInt, h, type Child } from '../dom';
import { href } from '../router';
import { loadGame, people, type Person } from '../sources';
import {
  STORY_GROUPS, buildStory, refHref, type Story, type StoryGroup, type StoryUnit,
} from '../story';
import { boardPanel, editable, loreLink, personChips, voiceMark } from '../widgets';
import {
  exportRows, speakerRows, toCsv, unknownByFile, unknownLines, unknownRows, voiceIdeas, voiceLines,
  type ExportRow, type SpeakerRow, type UnknownLine, type VoiceLine,
} from './media-data';
import { copyButton, coverage, download, mediaUrl, player, publicUrl } from './media-ui';

const VOICE_RULE = 'voice: assets/audio/voice/<speaker>/<hash>.ogg, hash = first 12 hex of '
  + 'sha1(line text) · video: assets/video/<unit key>/<name>.webm · '
  + 'below the public folder. The kick-off uses named recordings from the voice manifest.';

const GROUP_LABEL: Record<StoryGroup, string> = {
  intro: 'Intro', sunday: 'Sunday', monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday', friday: 'Friday', w1: 'Week 1', w2: 'Week 2',
  w3: 'Week 3', w4: 'Week 4', w5: 'Week 5', w6: 'Week 6', talks: 'Talks', other: 'Other',
};

/** Title suffix of a voiced line's text. */
const STALE_NOTE = ' · editing makes its recording stale';

type StateFilter = 'all' | 'missing' | 'voiced';

/** Filters of the line list; reset when the list changes. */
let listKey = '';
let stateFilter: StateFilter = 'all';
let unitFilter = '';
let textFilter = '';
/** Video panel: list every 'other' unit, not only those with a video. */
let allOther = false;
/** Scroll offset of the view root on the last route, so a re-render keeps the place. */
let scrollRoute = '';
let scrollTop = 0;

interface Ctx {
  index: CdeIndex;
  story: Story;
  people: Person[];
  lines: VoiceLine[];
  voice: Story['voice'];
  rows: SpeakerRow[];
  /** Texts whose speaker the data does not tell: not in `lines`, not in the voice export. */
  unknown: UnknownLine[];
}

/** A table in a box that scrolls sideways, so a wide table never widens the page. */
function scroll(child: Child): Child {
  return child instanceof HTMLTableElement
    ? h('div', { class: 'cde-media-scroll' }, child) : child;
}

function panel(title: string, ...children: Child[]): HTMLElement {
  return h('section', { class: 'cde-panel cde-media-panel' },
    h('div', { class: 'cde-panel__title', text: title }), ...children.map(scroll));
}

function stat(label: string, value: number, tone = ''): HTMLElement {
  return h('div', { class: 'cde-card cde-media-stat' },
    h('span', { class: `cde-media-stat__num ${tone}`, text: fmtInt(value) }),
    h('span', { class: 'cde-muted', text: label }));
}

/** Consent text; a warn badge when a voice would need consent that is not an opt-in. */
function consentBadge(row: SpeakerRow): HTMLElement {
  const tone = row.state === 'optin' ? 'cde-ok' : row.state === 'open' ? 'cde-warn' : 'cde-muted';
  return h('span', { class: 'cde-media-consent' },
    row.state === 'open'
      ? h('span', {
        class: 'cde-badge cde-badge--warn', text: 'no opt-in',
        title: "A real person's voice only with their consent",
      })
      : '',
    h('span', { class: tone, text: row.consent }));
}

function exportButtons(lines: readonly VoiceLine[], base: string): HTMLElement {
  return rowButtons(exportRows(lines), base, 'missing');
}

/** JSON and CSV download buttons of export rows; `what` names them in the label. */
function rowButtons(rows: ExportRow[], base: string, what: string): HTMLElement {
  const json = () => download(`${base}.json`, `${JSON.stringify(rows, null, 1)}\n`,
    'application/json');
  const csv = () => download(`${base}.csv`, toCsv(rows), 'text/csv');
  const title = `${rows.length} ${what} line(s)`;
  return h('span', { class: 'cde-media-export' },
    h('span', { class: 'cde-muted', text: `export ${fmtInt(rows.length)} ${what}:` }),
    h('button', {
      class: 'cde-btn cde-btn--small', type: 'button', text: 'JSON', title, onclick: json,
      disabled: rows.length === 0,
    }),
    h('button', {
      class: 'cde-btn cde-btn--small', type: 'button', text: 'CSV', title, onclick: csv,
      disabled: rows.length === 0,
    }));
}

// ---------------------------------------------------------------------------- overview

function summary(c: Ctx): HTMLElement {
  const { total, voiced, stale } = c.voice;
  const videos = c.index.media.videos.length;
  const withVideo = c.story.units.filter((u) => u.videos.length > 0).length;
  return panel('~/secsim/media/summary $',
    h('div', { class: 'cde-media-stats' },
      stat('spoken lines', total),
      stat('voiced', voiced, voiced > 0 ? 'cde-ok' : ''),
      stat('missing', total - voiced, total - voiced > 0 ? 'cde-accent' : ''),
      stat('speaker unknown', c.unknown.length, c.unknown.length > 0 ? 'cde-warn' : ''),
      stat('stale recordings', stale.length, stale.length > 0 ? 'cde-warn' : ''),
      stat('videos', videos),
      stat('units with a video', withVideo),
      stat('unassigned videos', c.story.unassignedVideos.length,
        c.story.unassignedVideos.length > 0 ? 'cde-warn' : '')),
    h('p', { class: 'cde-media-rule cde-mono' },
      h('span', { class: 'cde-copper', text: '# ' }), VOICE_RULE),
    h('div', { class: 'cde-toolbar' }, exportButtons(c.lines, 'voice-missing')),
    unknownNote(c.unknown));
}

/** Warning that the voice export leaves out texts with an unknown speaker, or nothing. */
function unknownNote(unknown: readonly UnknownLine[]): HTMLElement | string {
  if (unknown.length === 0) return '';
  return h('p', { class: 'cde-warn cde-media-unknown-note' },
    `Not in the voice list or its export: ${fmtInt(unknown.length)} text(s) whose speaker the `
    + 'data does not tell (stage texts, buttons, status lines, and maybe voices). ',
    h('a', { href: href('media', 'unknown'), text: 'Review them' }), '.');
}

function unknownPanel(c: Ctx): HTMLElement {
  const files = unknownByFile(c.unknown);
  return panel('~/secsim/media/voice/unknown $',
    h('p', { class: 'cde-muted', text: 'Texts the data gives no speaker, per file. A voiced one '
      + 'needs a speaker in the data (or a FIELD_SPEAKERS rule in scripts/cde.ts).' }),
    h('div', { class: 'cde-toolbar' },
      h('a', { class: 'cde-btn cde-btn--small', href: href('media', 'unknown'),
        text: `all ${fmtInt(c.unknown.length)}` }),
      rowButtons(unknownRows(c.unknown), 'speaker-unknown', 'unknown')),
    files.length === 0
      ? h('p', { class: 'cde-ok', text: 'Every text has a known speaker or none.' })
      : h('table', { class: 'cde-table' },
        h('thead', null, h('tr', null, ...['file', 'texts', ''].map((t) => h('th', { text: t })))),
        h('tbody', null, files.map((f) => h('tr', null,
          h('td', { class: 'cde-mono', text: f.file.replace(/^apps\/web\//, '') }),
          h('td', { class: 'cde-media-num', text: fmtInt(f.n) }),
          h('td', null, h('a', { href: href('media', 'unknown', 'file', ...f.file.split('/')),
            text: 'texts' })))))));
}

function characterTable(c: Ctx): HTMLElement {
  const body = c.rows.map((row) => {
    const open = row.person ? href('media', row.person.id) : href('media', 'speaker', row.slug);
    const name = row.person
      ? h('a', {
        href: href('npcs', row.person.id), text: row.name, title: `NPC ${row.person.id}`,
        onclick: (e: MouseEvent) => e.stopPropagation(),
      })
      : h('span', { text: row.name, title: `speaker slug ${row.slug}, no person` });
    const tr = h('tr', { class: 'cde-media-click', title: 'Open the line list' },
      h('td', { class: 'cde-media-name' }, name,
        row.person ? '' : h('span', { class: 'cde-muted', text: ' (no npc)' })),
      h('td', null, consentBadge(row)),
      h('td', { class: 'cde-media-num', text: fmtInt(row.lines) }),
      h('td', { class: 'cde-media-num', text: fmtInt(row.lines - row.voiced) }),
      h('td', null, coverage(row.voiced, row.lines)),
      h('td', null, h('a', {
        href: open, text: 'lines', onclick: (e: MouseEvent) => e.stopPropagation(),
      })));
    tr.addEventListener('click', () => (location.hash = open));
    return tr;
  });
  return panel('~/secsim/media/voice/characters $',
    h('table', { class: 'cde-table' },
      h('thead', null, h('tr', null, ...['name', 'consent', 'lines', 'missing', 'voiced', '']
        .map((t) => h('th', { text: t })))),
      h('tbody', null, body.length ? body
        : h('tr', null, h('td', { colspan: 6, class: 'cde-muted', text: 'No spoken lines.' })))));
}

/** Distinct spoken pairs and voiced pairs per unit ref. */
function unitCounts(lines: readonly VoiceLine[]): Map<string, { total: number; voiced: number }> {
  const out = new Map<string, { total: number; voiced: number }>();
  for (const l of lines) {
    for (const u of l.units) {
      const n = out.get(u.ref) ?? { total: 0, voiced: 0 };
      n.total++;
      if (l.voice) n.voiced++;
      out.set(u.ref, n);
    }
  }
  return out;
}

function chipsOf(ids: readonly string[], c: Ctx): HTMLElement | string {
  return personChips(ids, new Map(c.people.map((p) => [p.id, p.name]))) ?? '';
}

function unitTable(c: Ctx): HTMLElement {
  const counts = unitCounts(c.lines);
  const units = c.story.units.filter((u) => counts.has(u.ref));
  const body = units.map((u) => {
    const n = counts.get(u.ref) ?? { total: 0, voiced: 0 };
    const open = href('media', 'unit', u.ref);
    const tr = h('tr', { class: 'cde-media-click', title: u.ref },
      h('td', { class: 'cde-copper', text: GROUP_LABEL[u.group] }),
      h('td', null, h('a', {
        href: open, text: unitTitle(u), onclick: (e: MouseEvent) => e.stopPropagation(),
      })),
      h('td', null, chipsOf(u.people, c)),
      h('td', null, coverage(n.voiced, n.total)),
      h('td', null, missionLink(u)));
    tr.addEventListener('click', () => (location.hash = open));
    return tr;
  });
  return panel('~/secsim/media/voice/units $',
    h('table', { class: 'cde-table' },
      h('thead', null, h('tr', null, ...['group', 'unit', 'people', 'voiced', '']
        .map((t) => h('th', { text: t })))),
      h('tbody', null, body)));
}

/** Unit title; a script unit shows its folder too, since file names repeat. */
function unitTitle(u: StoryUnit): string {
  if (!u.ref.startsWith('script:')) return u.title;
  return u.file.split('/').slice(-2).join('/');
}

function missionLink(u: StoryUnit): HTMLElement | string {
  const link = refHref(u.ref);
  return link
    ? h('a', {
      href: link, text: 'mission', title: `Open ${u.ref} in missions`,
      onclick: (e: MouseEvent) => e.stopPropagation(),
    })
    : '';
}

function staleTable(c: Ctx): HTMLElement {
  const stale = c.voice.stale;
  return panel('~/secsim/media/voice/stale $',
    h('p', {
      class: 'cde-muted',
      text: 'Recordings whose hash matches no current line of their speaker: the text changed '
        + 'or the line is gone. Re-record the new text or delete the file.',
    }),
    stale.length === 0
      ? h('p', { class: 'cde-ok', text: 'No stale recordings.' })
      : h('table', { class: 'cde-table' },
        h('thead', null, h('tr', null, ...['speaker', 'hash', 'path', 'size', 'play']
          .map((t) => h('th', { text: t })))),
        h('tbody', null, stale.map((v) => h('tr', null,
          h('td', { text: v.speaker }),
          h('td', { class: 'cde-mono', text: v.hash }),
          h('td', null, h('span', { class: 'cde-mono', text: v.path }), ' ', copyButton(v.path)),
          h('td', { class: 'cde-media-num', text: fmtBytes(v.bytes) }),
          h('td', null, player(v.path, publicUrl(v.path))))))));
}

function videoCell(videos: readonly VideoFile[]): HTMLElement {
  if (videos.length === 0) return h('span', { class: 'cde-badge', text: 'no video' });
  return h('div', { class: 'cde-media-videos' }, videos.map((v) =>
    h('figure', { class: 'cde-media-fig' },
      player(v.path, publicUrl(v.path)),
      h('figcaption', { class: 'cde-muted' }, `${v.name} · ${fmtBytes(v.bytes)}`))));
}

function videoSections(c: Ctx, rebuild: () => void): HTMLElement[] {
  const sections: HTMLElement[] = [];
  for (const group of STORY_GROUPS) {
    const all = c.story.units.filter((u) => u.group === group);
    if (all.length === 0) continue;
    const shown = group === 'other' && !allOther ? all.filter((u) => u.videos.length > 0) : all;
    const hidden = all.length - shown.length;
    const withVideo = all.filter((u) => u.videos.length > 0).length;
    sections.push(h('h3', null, `${GROUP_LABEL[group]} `,
      h('span', { class: 'cde-muted', text: `${withVideo} / ${all.length} with video` })));
    if (shown.length > 0) {
      sections.push(h('table', { class: 'cde-table cde-media-vtable' },
        h('thead', null, h('tr', null, ...['unit', 'videos', 'folder']
          .map((t) => h('th', { text: t })))),
        h('tbody', null, shown.map((u) => h('tr', null,
          h('td', null,
            h('a', { href: href('media', 'unit', u.ref), text: unitTitle(u), title: u.ref })),
          h('td', null, videoCell(u.videos)),
          h('td', null, h('span', { class: 'cde-mono cde-muted', text: `assets/video/${u.key}/` }),
            ' ', copyButton(`assets/video/${u.key}/`)))))));
    }
    if (group === 'other' && (hidden > 0 || allOther)) {
      sections.push(h('div', { class: 'cde-toolbar' },
        allOther ? '' : h('span', { class: 'cde-muted', text: `${hidden} units without video.` }),
        h('button', {
          class: 'cde-btn cde-btn--small', type: 'button',
          text: allOther ? 'Hide units without video' : 'Show all',
          onclick: () => {
            allOther = !allOther;
            rebuild();
          },
        })));
    }
  }
  return sections;
}

function videoPanel(c: Ctx): HTMLElement {
  const el = panel('~/secsim/media/video/units $');
  const title = el.firstElementChild;
  const rebuild = () => el.replaceChildren(title ?? '',
    ...videoSections(c, rebuild).map((x) => scroll(x) as HTMLElement));
  rebuild();
  return el;
}

function unassignedPanel(c: Ctx): HTMLElement {
  const list = c.story.unassignedVideos;
  return panel('~/secsim/media/video/unassigned $',
    h('p', { class: 'cde-muted', text: 'Videos whose folder is no unit key.' }),
    list.length === 0
      ? h('p', { class: 'cde-ok', text: 'None.' })
      : h('table', { class: 'cde-table' },
        h('thead', null, h('tr', null, ...['folder', 'name', 'size', 'play']
          .map((t) => h('th', { text: t })))),
        h('tbody', null, list.map((v) => h('tr', null,
          h('td', { class: 'cde-mono cde-warn', text: v.unit }),
          h('td', { class: 'cde-mono', text: v.name }),
          h('td', { class: 'cde-media-num', text: fmtBytes(v.bytes) }),
          h('td', null, player(v.path, publicUrl(v.path))))))));
}

function otherPanel(c: Ctx): HTMLElement {
  const list = c.index.media.other;
  return panel('~/secsim/media/other $',
    h('p', {
      class: 'cde-muted',
      text: 'Every other audio and video file: theme music, playtest captures, media in src.',
    }),
    list.length === 0
      ? h('p', { class: 'cde-muted', text: 'None.' })
      : h('table', { class: 'cde-table' },
        h('thead', null, h('tr', null, ...['where', 'path', 'size', 'play']
          .map((t) => h('th', { text: t })))),
        h('tbody', null, list.map((m) => {
          const url = mediaUrl(m);
          return h('tr', null,
            h('td', { class: 'cde-copper', text: m.where }),
            h('td', null, h('span', { class: 'cde-mono cde-media-path', text: m.path }), ' ',
              copyButton(m.path)),
            h('td', { class: 'cde-media-num', text: fmtBytes(m.bytes) }),
            h('td', null, player(m.path, url)));
        }))));
}

function ideasPanel(c: Ctx): HTMLElement {
  const ideas = voiceIdeas(c.index);
  return panel('~/secsim/media/voice/ideas $',
    h('p', { class: 'cde-muted', text: 'Doc sections about voice or audio. Ideas from docs, '
      + 'not decisions.' }),
    ideas.length === 0
      ? h('p', { class: 'cde-muted', text: 'None found.' })
      : h('ul', { class: 'cde-media-ideas' }, ideas.map((i) => h('li', null,
        h('span', { class: 'cde-badge cde-badge--discuss', text: 'idea' }), ' ',
        h('a', {
          href: href('lore', 'doc', ...i.path.split('/'), String(i.line)), text: i.text,
        }), ' ',
        h('span', { class: 'cde-muted cde-mono', text: `${i.path}:${i.line}` })))));
}

function boards(): HTMLElement {
  return panel('~/secsim/media/board $',
    h('div', { class: 'cde-media-cols' },
      h('div', null, h('h3', { text: 'media:voice' }), boardPanel('media:voice')),
      h('div', null, h('h3', { text: 'media:video' }), boardPanel('media:video'))));
}

function overview(root: HTMLElement, c: Ctx): void {
  root.append(
    summary(c),
    h('div', { class: 'cde-media-cols' }, characterTable(c), unitTable(c)),
    h('div', { class: 'cde-media-cols' }, unknownPanel(c), staleTable(c)),
    videoPanel(c),
    h('div', { class: 'cde-media-cols' }, unassignedPanel(c), otherPanel(c)),
    h('div', { class: 'cde-media-cols' }, ideasPanel(c), boards()),
  );
}

// ---------------------------------------------------------------------------- line list

function stateCell(l: VoiceLine): HTMLElement {
  if (l.voice) {
    return h('div', { class: 'cde-media-state' },
      voiceMark(l.voice, l.expected),
      player(l.voice.path, publicUrl(l.voice.path)));
  }
  return h('div', { class: 'cde-media-state' },
    voiceMark(null, l.expected),
    copyButton(l.expected),
    pathText(l.expected));
}

/** A path that wraps only after a '/', never inside a name. */
function pathText(path: string): HTMLElement {
  const parts = path.split('/');
  return h('span', { class: 'cde-mono cde-muted cde-media-path cde-media-path--slash' },
    parts.flatMap((p, i) => (i < parts.length - 1 ? [`${p}/`, h('wbr')] : [p])));
}

function textCell(l: VoiceLine): HTMLElement {
  if (!l.s) {
    return h('span', {
      class: 'cde-prose', text: l.text,
      title: 'Not editable here: the text is not one unique literal in its file',
    });
  }
  const el = editable(l.file, l.s);
  if (!l.voice) return el;
  const warn = () => {
    for (const x of el.querySelectorAll<HTMLElement>('.cde-edit, .cde-edit-area')) {
      if (!x.title.endsWith(STALE_NOTE)) x.title = `${x.title || 'Editing'}${STALE_NOTE}`;
    }
  };
  warn();
  // editable() swaps its children on open, cancel and save; tag each new state again.
  el.addEventListener('click', () => queueMicrotask(warn));
  el.addEventListener('keydown', () => queueMicrotask(warn));
  el.addEventListener('focusout', () => queueMicrotask(warn));
  return el;
}

function unitLinks(l: VoiceLine): HTMLElement {
  const first = l.units.slice(0, 2);
  return h('span', { class: 'cde-media-units' },
    first.map((u) => h('a', { href: refHref(u.ref) || href('media', 'unit', u.ref),
      text: unitTitle(u), title: u.ref })),
    l.units.length > 2
      ? h('span', { class: 'cde-muted', text: `+${l.units.length - 2}`,
        title: l.units.slice(2).map((u) => u.ref).join('\n') })
      : '');
}

function lineList(root: HTMLElement, key: string, title: string,
  head: HTMLElement[], lines: VoiceLine[], base: string): void {
  if (key !== listKey) {
    listKey = key;
    stateFilter = 'all';
    unitFilter = '';
    textFilter = '';
  }
  const units = [...new Map(lines.flatMap((l) => l.units).map((u) => [u.ref, u])).values()];
  const tbody = h('tbody');
  const count = h('span', { class: 'cde-muted' });
  const fill = () => {
    const needle = textFilter.trim().toLowerCase();
    const shown = lines.filter((l) => (stateFilter === 'all'
      || (stateFilter === 'voiced') === (l.voice !== null))
      && (!unitFilter || l.units.some((u) => u.ref === unitFilter))
      && (!needle || l.text.toLowerCase().includes(needle)));
    count.textContent = `${fmtInt(shown.length)} of ${fmtInt(lines.length)} lines`;
    tbody.replaceChildren(...shown.map((l) => h('tr', null,
      h('td', null, unitLinks(l)),
      h('td', { class: 'cde-copper', text: l.speaker }),
      h('td', { class: 'cde-media-text' }, textCell(l),
        h('div', null, loreLink(l.file, l.s?.line))),
      h('td', null, stateCell(l)))));
    if (shown.length === 0) {
      tbody.append(h('tr', null,
        h('td', {
          colspan: 4, class: 'cde-muted',
          text: lines.length === 0 ? 'No spoken lines here.' : 'No line matches.',
        })));
    }
  };
  const state = h('select', { class: 'cde-input', title: 'State' },
    ...(['all', 'missing', 'voiced'] as const).map((v) =>
      h('option', { value: v, text: v, selected: v === stateFilter })));
  state.addEventListener('change', () => {
    stateFilter = state.value as StateFilter;
    fill();
  });
  const unit = h('select', { class: 'cde-input cde-media-unitsel', title: 'Unit' },
    h('option', { value: '', text: 'every unit' }),
    ...units.map((u) =>
      h('option', { value: u.ref, text: unitTitle(u), selected: u.ref === unitFilter })));
  unit.addEventListener('change', () => {
    unitFilter = unit.value;
    fill();
  });
  const text = h('input', {
    class: 'cde-input', type: 'search', placeholder: 'filter text…', value: textFilter,
  });
  text.addEventListener('input', () => {
    textFilter = text.value;
    fill();
  });
  const voiced = lines.filter((l) => l.voice).length;
  root.append(panel(title,
    h('div', { class: 'cde-toolbar' },
      h('a', { class: 'cde-btn cde-btn--small', href: href('media'), text: '← media' }),
      ...head),
    h('div', { class: 'cde-toolbar' },
      coverage(voiced, lines.length),
      exportButtons(lines, base)),
    h('div', { class: 'cde-toolbar' }, state, units.length > 1 ? unit : '', text, count),
    h('table', { class: 'cde-table cde-media-lines' },
      h('thead', null, h('tr', null, ...['unit', 'speaker', 'text · source', 'state']
        .map((t) => h('th', { text: t })))),
      tbody)));
  fill();
}

function personList(root: HTMLElement, c: Ctx, id: string): void {
  const row = c.rows.find((r) => r.id === id);
  const person = c.people.find((p) => p.id === id);
  const name = person?.name ?? id;
  const head = [
    h('h2', { class: 'cde-media-h' }, person
      ? h('a', { href: href('npcs', id), text: name }) : name),
    row ? consentBadge(row) : h('span', { class: 'cde-muted', text: person?.consent ?? '' }),
  ];
  const lines = c.lines.filter((l) => l.personId === id);
  if (!person && lines.length === 0) {
    root.append(panel(`~/secsim/media/${id} $`, h('div', { class: 'cde-toolbar' },
      h('a', { class: 'cde-btn cde-btn--small', href: href('media'), text: '← media' })),
    h('p', { class: 'cde-muted', text: `No person or speaker "${id}".` })));
    return;
  }
  lineList(root, `person:${id}`, `~/secsim/media/${id}/lines $`, head, lines,
    `voice-missing-${id}`);
}

function speakerList(root: HTMLElement, c: Ctx, slug: string): void {
  const row = c.rows.find((r) => r.id === `speaker:${slug}`);
  const lines = c.lines.filter((l) => l.slug === slug && l.personId === null);
  if (!row && lines.length === 0) {
    root.append(panel(`~/secsim/media/speaker/${slug} $`, h('div', { class: 'cde-toolbar' },
      h('a', { class: 'cde-btn cde-btn--small', href: href('media'), text: '← media' })),
    h('p', { class: 'cde-muted', text: `No speaker "${slug}" without an NPC.` })));
    return;
  }
  const head = [
    h('h2', { class: 'cde-media-h', text: row?.name ?? slug }),
    row ? consentBadge(row) : '',
    h('span', { class: 'cde-muted', text: 'speaker without an NPC' }),
  ].filter((x): x is HTMLElement => x !== '');
  lineList(root, `speaker:${slug}`, `~/secsim/media/speaker/${slug}/lines $`, head, lines,
    `voice-missing-${slug}`);
}

function unitList(root: HTMLElement, c: Ctx, ref: string): void {
  const u = c.story.byRef.get(ref);
  if (!u) {
    root.append(panel('~/secsim/media/unit $', h('div', { class: 'cde-toolbar' },
      h('a', { class: 'cde-btn cde-btn--small', href: href('media'), text: '← media' })),
    h('p', { class: 'cde-muted', text: `No story unit "${ref}".` })));
    return;
  }
  const lines = c.lines.filter((l) => l.units.includes(u));
  const unspoken = u.lines.filter((l) => l.speaker === null && l.known).length;
  const unsure = u.lines.filter((l) => !l.known).length;
  const head = [
    h('h2', { class: 'cde-media-h', text: unitTitle(u) }),
    h('span', { class: 'cde-copper', text: GROUP_LABEL[u.group] }),
    chipsOf(u.people, c),
    missionLink(u) || h('span'),
    loreLink(u.file, u.line ?? undefined),
  ].filter((x): x is HTMLElement => typeof x !== 'string');
  lineList(root, `unit:${ref}`, `~/secsim/media/unit/${ref} $`, head, lines,
    `voice-missing-${u.key}`);
  root.append(panel(`~/secsim/media/unit/${u.key}/video $`,
    unsure ? h('p', { class: 'cde-warn' }, `${unsure} text(s) with an unknown speaker are not `
      + 'in this list. ', h('a', { href: href('media', 'unknown', u.ref), text: 'Review them' }),
    '.') : '',
    h('p', { class: 'cde-muted' },
      `${unspoken} text(s) without a speaker (captions, titles) are not voiced. Videos go to `,
      h('span', { class: 'cde-mono', text: `assets/video/${u.key}/<name>.webm` }), ' ',
      copyButton(`assets/video/${u.key}/`)),
    videoCell(u.videos)));
}

/** Texts with an unknown speaker: all, of one unit ('<ref>') or of one file ('file', path). */
function unknownList(root: HTMLElement, c: Ctx, rest: string[]): void {
  const path = rest[0] === 'file' ? rest.slice(1).join('/') : '';
  const ref = path ? '' : rest.join('/');
  const unit = ref ? c.story.byRef.get(ref) : undefined;
  const lines = c.unknown.filter((l) => (!path || l.file === path)
    && (!ref || l.units.some((u) => u.ref === ref)));
  const what = path || (unit ? unitTitle(unit) : ref) || 'every unit';
  const shown = lines.slice(0, 500);
  root.append(panel(`~/secsim/media/unknown${ref ? `/${ref}` : ''} $`,
    h('div', { class: 'cde-toolbar' },
      h('a', { class: 'cde-btn cde-btn--small', href: href('media'), text: '← media' }),
      h('h2', { class: 'cde-media-h', text: `Speaker unknown · ${what}` }),
      unit ? missionLink(unit) : '',
      rowButtons(unknownRows(lines), 'speaker-unknown', 'unknown')),
    h('p', { class: 'cde-muted', text: 'The data gives these texts no speaker, so the voice list '
      + 'leaves them out. Some are stage texts or buttons, some may be voices.' }),
    h('table', { class: 'cde-table cde-media-lines' },
      h('thead', null, h('tr', null, ...['unit', 'text · source'].map((t) => h('th', { text: t })))),
      h('tbody', null, shown.length ? shown.map((l) => h('tr', null,
        h('td', null, h('span', { class: 'cde-media-units' }, l.units.slice(0, 2).map((u) =>
          h('a', { href: refHref(u.ref) || href('media', 'unit', u.ref), text: unitTitle(u),
            title: u.ref })))),
        h('td', { class: 'cde-media-text' },
          l.s ? editable(l.file, l.s) : h('span', { class: 'cde-prose', text: l.text }),
          h('div', null, loreLink(l.file, l.s?.line))))) : h('tr', null,
        h('td', { colspan: 2, class: 'cde-muted', text: 'None.' })))),
    lines.length > shown.length ? h('p', { class: 'cde-muted',
      text: `First ${shown.length} of ${fmtInt(lines.length)}; the export has all.` }) : ''));
}

function fileList(root: HTMLElement, c: Ctx, path: string): void {
  const lines = c.lines.filter((l) => l.file === path);
  lineList(root, `file:${path}`, `~/secsim/media/file/${path} $`,
    [h('h2', { class: 'cde-media-h cde-mono', text: path })], lines, 'voice-missing-file');
}

// -------------------------------------------------------------------------------- render

function show(root: HTMLElement, c: Ctx, args: string[]): void {
  const [head, ...rest] = args;
  if (!head) overview(root, c);
  else if (head === 'unit' && rest.length > 0) unitList(root, c, rest.join('/'));
  else if (head === 'speaker' && rest.length > 0) speakerList(root, c, rest[0]);
  else if (head === 'file' && rest.length > 0) fileList(root, c, rest.join('/'));
  else if (head === 'unknown') unknownList(root, c, rest);
  else personList(root, c, head);
}

/** Render the media view into `root`. */
export function render(root: HTMLElement, args: string[]): () => void {
  let live = true;
  const route = location.hash;
  const restore = route === scrollRoute ? scrollTop : 0;
  const onScroll = () => {
    scrollRoute = route;
    scrollTop = root.scrollTop;
  };
  root.append(h('p', { class: 'cde-muted', text: 'Building the story…' }));
  void (async () => {
    const index = getIndex();
    const game = await loadGame();
    const cast = people(game, index);
    const story = await buildStory(game, index, cast);
    // story.ts already applies queued (hosted) string edits to the game data texts.
    const lines = voiceLines(story);
    if (!live) return;
    const c: Ctx = {
      index, story, people: cast, lines, voice: story.voice, rows: speakerRows(lines, cast),
      unknown: unknownLines(story),
    };
    clear(root);
    show(root, c, args);
    // A re-render (index change) keeps the place; a new route starts at the top.
    root.scrollTop = restore;
    root.addEventListener('scroll', onScroll, { passive: true });
  })().catch((error: unknown) => {
    if (!live) return;
    console.error(error);
    root.replaceChildren(h('div', {
      class: 'cde-card cde-error', text: `Media view failed: ${(error as Error).message}`,
    }));
  });
  return () => {
    live = false;
    root.removeEventListener('scroll', onScroll);
  };
}
