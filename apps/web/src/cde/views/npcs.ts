/**
 * CDE view 'npcs', route #/npcs/<id?> or #/npcs/speaker/<slug>. Every named character with its
 * model, rig, consent, place, missions, lines, voice coverage and board. Problems are facts
 * from the index and the game data only.
 */
import './npcs.css';
import { CONFIG } from '../../config';
import { getIndex, pending, type CdeIndex } from '../api';
import { fmtBytes, fmtInt, h } from '../dom';
import { PEOPLE, UNKNOWN_CONSENT } from '../people.data';
import { href } from '../router';
import { REPO_PATH, loadGame, people, type Game, type Person } from '../sources';
import {
  buildStory, refHref, voicePath, type Story, type StoryLine, type StoryUnit,
} from '../story';
import {
  boardBadge, boardPanel, editable, editableText, loadPlaces, loreLink, placeLabel,
  voiceMark,
} from '../widgets';
import { assetUrl, viewerControls } from './assets-detail';
import { viewerStage } from './assets-stage';
import {
  linesIn, looseSpeakers, problemsOf, rigLabel, rigOf, type LooseSpeaker,
} from './npcs-model';

const filter = { text: '', problems: false };
const toggles = { skeleton: false, wireframe: false, clip: null as string | null };
/** Person whose 'rest' button was picked last, so a re-render does not start idle again. */
let restFor = '';
let listScroll = 0;
/** Place names (widgets.loadPlaces), loaded once. */
let places: ReadonlyMap<number, string> | null = null;

function worldOf(index: CdeIndex): string {
  return index.worlds.includes('world') ? 'world' : (index.worlds[0] ?? 'world');
}

function rigBadge(p: Person): HTMLElement {
  const rig = rigOf(p);
  const mod = rig.kind === 'rigged' ? 'cde-badge--ok' : 'cde-badge--warn';
  return h('span', { class: `cde-badge ${mod}`, text: rigLabel(rig) });
}

function sourceBadges(p: Person): HTMLElement[] {
  return p.source.map((s) => h('span', { class: 'cde-badge cde-npc-src', text: s }));
}

function listItem(p: Person, selected: boolean, problems: number): HTMLElement {
  return h('a', {
    class: selected ? 'cde-list-item cde-npc-item is-selected' : 'cde-list-item cde-npc-item',
    href: href('npcs', p.id),
  },
  h('span', { class: 'cde-npc-item-name' },
    h('span', { text: p.name }),
    problems ? h('span', { class: 'cde-warn', title: `${problems} problem(s)`, text: ' !' }) : '',
    h('span', { class: 'cde-npc-item-sub' }, ...sourceBadges(p), ' ', rigBadge(p))),
  boardBadge(`npc:${p.id}`));
}

/**
 * The text of a game-module literal as the index has it now: hosted, the game data is the
 * built bundle, so a queued edit of `text` (old = text on disk) gives the edited text.
 */
function queuedText(file: string, text: string): string {
  const change = pending().find((c) => c.type === 'string' && c.file === file && c.old === text);
  return change && change.type === 'string' ? change.text : text;
}

function section(title: string, ...children: (Node | string)[]): HTMLElement {
  return h('section', { class: 'cde-npc-section' }, h('h3', { text: title }), ...children);
}

function lineRow(l: StoryLine): HTMLElement {
  const voice = h('a', {
    class: 'cde-npc-voice', href: href('media', ...(l.personId ? [l.personId] : [])),
    title: 'Voice work list of this character',
  }, voiceMark(l.voice, voicePath(l.speaker ?? '', l.hash)));
  const text = l.s ? editable(l.file, l.s)
    : h('span', { class: 'cde-prose', text: l.text, title: 'Not editable here: the text is not '
      + 'one unique literal of its file' });
  return h('li', { class: 'cde-npc-line' }, voice,
    h('span', { class: 'cde-npc-line__text' }, text, ' ', loreLink(l.file, l.s?.line)));
}

function unitLink(u: StoryUnit, extra: string): HTMLElement {
  const target = refHref(u.ref);
  return h('li', { class: 'cde-npc-unit' },
    target ? h('a', { href: target, text: u.title || u.ref }) : h('span', { text: u.title }),
    h('span', { class: 'cde-muted', text: ` ${u.ref}` }),
    extra ? h('span', { class: 'cde-copper', text: ` · ${extra}` }) : '');
}

function linesByUnit(units: StoryUnit[], pick: (u: StoryUnit) => StoryLine[]): HTMLElement {
  const box = h('div');
  for (const u of units) {
    const lines = pick(u);
    if (lines.length === 0) continue;
    const target = refHref(u.ref);
    box.append(h('div', { class: 'cde-npc-group' },
      h('div', { class: 'cde-npc-group-title' },
        target ? h('a', { href: target, text: u.title || u.ref }) : u.title,
        h('span', { class: 'cde-muted', text: ` ${lines.length} line(s) · ` }),
        loreLink(u.file, u.line ?? undefined)),
      h('ul', { class: 'cde-npc-lines' }, lines.map(lineRow))));
  }
  if (!box.firstChild) box.append(h('p', { class: 'cde-muted', text: 'No lines in the scripts.' }));
  return box;
}

function personDetail(p: Person, game: Game, story: Story, index: CdeIndex,
  disposers: (() => void)[]): HTMLElement {
  const def = p.def;
  const g = p.model?.glb;
  const problems = problemsOf(p);
  let stage: HTMLElement = h('div', { class: 'cde-npc-stage' });
  const controls = h('div');
  if (p.model) {
    const kept = viewerStage('cde-npc-stage', assetUrl(p.model.path) + (p.id === 'sandwich' ? '#napfather' : ''));
    const { viewer, reused } = kept;
    stage = kept.stage;
    disposers.push(kept.release);
    viewer.setSkeleton(toggles.skeleton);
    viewer.setWireframe(toggles.wireframe);
    kept.ready.then((info) => {
      const want = toggles.clip ?? (restFor === p.id ? null : 'idle');
      const clip = want !== null && info.clips.includes(want) ? want : null;
      toggles.clip = clip;
      if (clip && !reused) viewer.play(clip);
      // Remember a picked 'rest' for this person; viewerControls writes state.clip.
      const state = {
        get skeleton() { return toggles.skeleton; },
        set skeleton(on: boolean) { toggles.skeleton = on; },
        get wireframe() { return toggles.wireframe; },
        set wireframe(on: boolean) { toggles.wireframe = on; },
        get clip() { return toggles.clip; },
        set clip(name: string | null) {
          toggles.clip = name;
          restFor = name === null ? p.id : '';
        },
      };
      controls.append(viewerControls(viewer, info.clips, info.joints > 0, state));
    }, (error: Error) => {
      if (error.name !== 'AbortError') console.warn('cde: model failed', p.model?.path, error);
    });
  } else {
    stage.append(h('div', {
      class: 'cde-npc-nomodel cde-warn',
      text: p.modelPath ? `no model file\n${p.modelPath}` : 'no model',
    }));
  }

  const fact = (label: string, value: Node | string, cls = '') =>
    h('tr', null, h('th', { text: label }), h('td', { class: cls }, value));
  const world = worldOf(index);
  let where: Node | string = 'not placed by an NPC def';
  if (def?.placeNr !== undefined) {
    where = h('a', {
      href: refHref(`place:${def.placeNr}`, world), text: placeLabel(def.placeNr, places),
    });
  } else if (def?.x !== undefined && def.z !== undefined) {
    where = `local x ${def.x} m, z ${def.z} m (no place number)`;
  }
  const facts = h('table', { class: 'cde-table cde-npc-facts' }, h('tbody', null,
    fact('id', p.id),
    fact('model', p.model
      ? h('a', { href: href('assets', ...p.model.path.split('/')), text: p.model.path })
      : p.modelPath ? `${p.modelPath} (missing)` : 'none', p.model ? '' : 'cde-warn'),
    fact('file size', p.model ? fmtBytes(p.model.bytes) : '–'),
    fact('joints', g ? String(g.joints) : '–'),
    fact('clips', g ? (g.clips.join(', ') || 'none') : '–'),
    fact('triangles', g ? fmtInt(g.triangles) : '–'),
    fact('textures', g ? String(g.textures) : '–'),
    fact('height', def
      ? (def.heightM !== undefined ? `${def.heightM} m` : `${CONFIG.player.heightM} m (default)`)
      : 'no NPC def'),
    fact('stands at', where),
  ));

  const consentWarn = p.consent === UNKNOWN_CONSENT || /open/i.test(p.consent);
  const consent = h('div', { class: `cde-card cde-npc-consent${consentWarn ? ' is-warn' : ''}` },
    h('span', { class: 'cde-npc-consent-label', text: 'consent' }),
    h('span', { text: p.consent }),
    h('span', { class: 'cde-muted', text: ' · real people appear only by opt-in' }));

  // Missions: where the character speaks or stands.
  const speaks = story.byPerson.get(p.id) ?? [];
  const stands = story.byPersonAt.get(p.id) ?? [];
  const named = (story.byPersonNamed.get(p.id) ?? []).filter((u) => !stands.includes(u));
  const missions = h('ul', { class: 'cde-npc-units' },
    speaks.map((u) => unitLink(u, `${linesIn(u, p.id).length} line(s)`)),
    stands.map((u) => unitLink(u, u.named.includes(p.id)
      ? 'stands here, named in its texts, no lines' : 'stands here, no lines')),
    named.map((u) => unitLink(u, 'named in its texts, no lines')));
  if (speaks.length + stands.length + named.length === 0) {
    missions.append(h('li', { class: 'cde-muted', text: 'In no story unit.' }));
  }

  // Talk lines of the NPC def (npc/data.ts, or the talks file for Mapsky).
  const defFile = def && game.talks?.MAPSKY_NPC === def ? 'apps/web/src/talks/mapsky.data.ts' : REPO_PATH.npcs;
  const talk = def
    ? h('ul', { class: 'cde-npc-lines' }, def.lines.map((t) => h('li', { class: 'cde-npc-line' },
      h('span', { class: 'cde-muted cde-npc-voice', text: '›' }),
      editableText(defFile, queuedText(defFile, t)))))
    : h('p', { class: 'cde-muted', text: 'No NPC def: no talk lines.' });
  if (def && def.lines.length === 0) talk.append(h('li', { class: 'cde-muted', text: 'none' }));

  // Voice and videos.
  const own = story.linesOf(p.id);
  const voiced = own.filter((l) => l.voice).length;
  const videos = [...new Set(speaks.flatMap((u) => u.videos))];
  const media = h('div', null,
    h('p', null,
      h('span', { class: voiced === own.length && own.length ? 'cde-ok' : 'cde-copper',
        text: `voice ${voiced} / ${own.length} lines recorded` }), ' · ',
      h('a', { href: href('media', p.id), text: 'open in media' })),
    videos.length
      ? h('ul', { class: 'cde-npc-units' }, videos.map((v) => h('li', null,
        h('a', { href: assetUrl(v.path), target: '_blank', text: v.path }),
        h('span', { class: 'cde-muted', text: ` ${fmtBytes(v.bytes)}` }))))
      : h('p', { class: 'cde-muted', text: 'No videos in the units this character speaks in.' }));

  return h('div', { class: 'cde-npc-detail' },
    h('div', { class: 'cde-npc-head' },
      h('h2', { text: p.name }), ...sourceBadges(p), rigBadge(p)),
    consent,
    problems.length
      ? h('ul', { class: 'cde-npc-problems' },
        problems.map((t) => h('li', { class: 'cde-warn', text: t })))
      : '',
    h('div', { class: 'cde-npc-top' }, h('div', null, stage, controls), facts),
    section('In missions', missions),
    section(p.id === 'gigi' ? 'Draft T lines · withheld pending release'
      : `Talk lines · ${def ? defFile.split('/').slice(-2).join('/') : 'no def'}`, talk),
    section(`Spoken lines · ${own.length}`, linesByUnit(speaks, (u) => linesIn(u, p.id))),
    section('Media', media),
    section('Board', boardPanel(`npc:${p.id}`)),
  );
}

/** Lines of `u` spoken by the loose speaker `s`. */
function looseLines(u: StoryUnit, s: LooseSpeaker): StoryLine[] {
  return u.lines.filter((l) => l.personId === null && l.speaker !== null
    && s.names.includes(l.speaker));
}

function speakerDetail(s: LooseSpeaker): HTMLElement {
  return h('div', { class: 'cde-npc-detail' },
    h('div', { class: 'cde-npc-head' },
      h('h2', { text: s.names.join(' / ') }),
      h('span', { class: 'cde-badge cde-badge--warn', text: 'no character entry' })),
    h('ul', { class: 'cde-npc-problems' }, h('li', { class: 'cde-warn',
      text: `The lore index gives "${s.names.join('", "')}" as the speaker of lines in `
        + `${s.units.length} unit(s); `
        + 'no NPC def, roster or story model matches that name, and people.data.ts has '
        + 'no SPEAKER_ALIASES or SPEAKER_ROLES entry for it.' }),
    Object.hasOwn(PEOPLE, s.slug)
      ? h('li', { text: `Consent (people.data.ts): ${PEOPLE[s.slug].consent}` }) : null),
    section('In missions', h('ul', { class: 'cde-npc-units' },
      s.units.map((u) => unitLink(u, `${looseLines(u, s).length} line(s)`)))),
    section(`Spoken lines · ${s.lines.length}`, linesByUnit(s.units, (u) => looseLines(u, s))),
  );
}

function fill(root: HTMLElement, args: string[], game: Game, story: Story, all: Person[],
  index: CdeIndex, disposers: (() => void)[]): void {
  const loose = looseSpeakers(story);
  const speakerSlug = args[0] === 'speaker' ? (args[1] ?? '') : '';
  const selectedId = speakerSlug ? '' : (args[0] ?? '');
  const problemCount = new Map(all.map((p) => [p.id, problemsOf(p).length]));
  const list = h('div', { class: 'cde-split-list cde-npc-list' });
  const count = h('span', { class: 'cde-muted' });

  const drawList = () => {
    const q = filter.text.trim().toLowerCase();
    const shown = all.filter((p) => (!q || p.name.toLowerCase().includes(q)
      || p.id.includes(q)) && (!filter.problems || (problemCount.get(p.id) ?? 0) > 0));
    const looseShown = loose.filter((s) => !q || s.slug.includes(q)
      || s.names.some((n) => n.toLowerCase().includes(q)));
    count.textContent = `${shown.length} of ${all.length} characters`;
    list.replaceChildren(
      ...shown.map((p) => listItem(p, p.id === selectedId, problemCount.get(p.id) ?? 0)),
      looseShown.length ? h('div', { class: 'cde-npc-list-title',
        text: `speakers without a character · ${looseShown.length}` }) : '',
      ...looseShown.map((s) => h('a', {
        class: s.slug === speakerSlug ? 'cde-list-item cde-npc-item is-selected'
          : 'cde-list-item cde-npc-item',
        href: href('npcs', 'speaker', s.slug),
      }, h('span', { class: 'cde-npc-item-name' },
        h('span', { text: s.names.join(' / ') }),
        h('span', { class: 'cde-warn', text: ' !' }),
        h('span', { class: 'cde-npc-item-sub cde-muted', text: `${s.lines.length} line(s)` })))),
    );
  };

  const search = h('input', {
    class: 'cde-input', type: 'search', placeholder: 'filter by name…', value: filter.text,
  });
  search.addEventListener('input', () => {
    filter.text = search.value;
    drawList();
  });
  const box = h('input', { type: 'checkbox', checked: filter.problems });
  box.addEventListener('change', () => {
    filter.problems = box.checked;
    drawList();
  });

  const detail = h('div', { class: 'cde-split-detail cde-npc-detailpane' });
  const person = all.find((p) => p.id === selectedId);
  const speaker = loose.find((s) => s.slug === speakerSlug);
  if (person) detail.append(personDetail(person, game, story, index, disposers));
  else if (speaker) detail.append(speakerDetail(speaker));
  else {
    detail.append(h('div', { class: 'cde-prose cde-muted cde-npc-empty' },
      selectedId || speakerSlug ? `No character "${selectedId || speakerSlug}".`
        : 'Pick a character: model and rig, consent, place, missions, lines, voice, board.'));
  }

  const problemsTotal = [...problemCount.values()].filter((n) => n > 0).length;
  root.append(h('div', { class: 'cde-split cde-npc-split' },
    h('div', { class: 'cde-npc-left' },
      h('div', { class: 'cde-toolbar' }, search),
      h('div', { class: 'cde-toolbar' },
        h('label', { class: 'cde-npc-check', title: 'Characters with a model problem' }, box,
          ` problems · ${problemsTotal} + ${loose.length} speakers`), count),
      list),
    detail));
  drawList();
  list.addEventListener('scroll', () => (listScroll = list.scrollTop), { passive: true });
  requestAnimationFrame(() => (list.scrollTop = listScroll));
}

/** Render the npcs view into `root`. */
export function render(root: HTMLElement, args: string[]): () => void {
  const disposers: (() => void)[] = [];
  let alive = true;
  const index = getIndex();
  const wait = h('p', { class: 'cde-muted', text: 'loading game data and story…' });
  root.append(wait);
  loadGame().then(async (game) => {
    const all = people(game, index);
    const story = await buildStory(game, index, all);
    places = await loadPlaces();
    if (!alive) return;
    wait.remove();
    fill(root, args, game, story, all, index, disposers);
  }).catch((error: unknown) => {
    console.error(error);
    if (alive) wait.replaceWith(h('div', { class: 'cde-card cde-error', text: String(error) }));
  });
  return () => {
    alive = false;
    disposers.forEach((d) => d());
  };
}
