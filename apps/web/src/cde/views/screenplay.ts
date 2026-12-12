/** Private Week 1 script desk. The draft, game literals and review board save separately. */
import './lore.css';
import './screenplay.css';
import { fileText, getIndex, submit, textHash, type CdeIndex } from '../api';
import { h } from '../dom';
import { href } from '../router';
import { SCRIPT, STAGES, reviseScene, scenes, type Scene } from '../screenplay';
import { loadGame, people } from '../sources';
import { buildStory, refHref, type Story } from '../story';
import { boardPanel } from '../widgets';
import { renderMarkdown } from './lore-markdown';
import { screenplay } from './missions';

const drafts = new Map<string, { original: string; value: string }>();
const saving = new Set<string>();
const saved = new Map<string, string>();
const expanded = new Map<string, boolean>();
const fullDraft = refHref('doc:' + SCRIPT);

function warn(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

function scriptPane(scene: Scene, link: HTMLElement, writable: boolean): HTMLElement {
  const { id, body } = scene;
  const content = h('div', { class: 'sc-paper cde-lore-doc cde-prose' });
  const controls = h('div', { class: 'cde-toolbar sc-actions' });
  const status = h('span', { class: 'cde-muted', role: 'status' });
  const pane = h('section', { class: 'sc-column', 'aria-label': 'Shooting draft' }, controls, content);
  const button = (text: string, action: () => void, primary = false) => h('button', {
    class: 'cde-btn' + (primary ? ' cde-btn--primary' : ''), type: 'button', text, onclick: action,
  });

  function track(value: string) {
    const original = drafts.get(id)?.original ?? body;
    if (value === original.replace(/\r\n/g, '\n')) drafts.delete(id);
    else drafts.set(id, { original, value });
    link.classList.toggle('is-dirty', drafts.has(id));
    if (drafts.size) window.addEventListener('beforeunload', warn);
    else window.removeEventListener('beforeunload', warn);
    saved.delete(id);
  }

  function read() {
    status.textContent = saved.get(id) ?? 'Markdown';
    controls.replaceChildren(h('h3', { text: 'Draft' }), status, button('Edit scene', edit, true));
    content.replaceChildren(renderMarkdown(body));
  }

  function edit() {
    const area = h('textarea', {
      class: 'cde-input sc-editor', 'aria-label': 'Scene body', value: drafts.get(id)?.value ?? body,
      spellcheck: true,
    });
    const save = button(writable ? 'Save scene' : 'Queue scene', commit, true);
    const discard = button('Discard', () => {
      if (drafts.has(id) && !window.confirm('Discard unsaved edits to scene ' + id + '?')) return;
      drafts.delete(id);
      track(body.replace(/\r\n/g, '\n'));
      read();
    });
    function sync() {
      save.disabled = !drafts.has(id) || saving.has(id);
      discard.disabled = area.readOnly = saving.has(id);
      status.textContent = saving.has(id) ? 'Saving…' : drafts.has(id) ? 'Unsaved' : 'Markdown';
    }
    async function commit() {
      const pending = drafts.get(id);
      if (!pending || saving.has(id)) return;
      saving.add(id);
      sync();
      try {
        const latest = await fileText(SCRIPT);
        const text = reviseScene(latest, id, pending.original, pending.value);
        await submit({ type: 'doc', file: SCRIPT, base: await textHash(latest), text });
        drafts.delete(id);
        link.classList.remove('is-dirty');
        if (!drafts.size) window.removeEventListener('beforeunload', warn);
        saved.set(id, writable ? 'Saved to draft' : 'Queued for export');
        // On an index change the shell redraws the view after a focused field blurs.
        area.blur();
      } catch (e) {
        saving.delete(id);
        sync();
        status.textContent = (e as Error).message;
        return;
      }
      saving.delete(id);
    }
    area.addEventListener('input', () => { track(area.value); sync(); });
    area.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void commit();
      }
    });
    controls.replaceChildren(h('h3', { text: 'Draft' }), status, discard, save);
    content.replaceChildren(area);
    sync();
    if (area.isConnected) area.focus();
  }

  if (drafts.has(id)) edit();
  else read();
  return pane;
}

const labels: Record<string, string> = {
  'script:apps/web/src/table/workshop.data.ts': 'Steal the Table · workshop and demo',
  'script:apps/web/src/week1/heist/market-relay.data.ts': 'Market mesh · both deliveries',
  'obj:lock-in': 'Workshop · Proof of Coffee (optional)',
};

function gamePane(index: CdeIndex, story: Story, id: string): HTMLElement {
  const stage = STAGES[id];
  const extras = (stage.extra ?? []).map(path => 'script:apps/web/src/' + path);
  const refs = stage.refs;
  const row = (ref: string) => {
    const unit = story.byRef.get(ref);
    if (!unit) return h('p', { class: 'cde-warn', text: 'Missing source · ' + ref });
    const extra = ref.startsWith('script:');
    const title = labels[ref] ?? (extra ? unit.file.replace('apps/web/src/', '') : unit.title);
    const key = id + '/' + ref;
    const box = h('details', { class: 'sc-unit', open: expanded.get(key) ?? ref === refs[0] },
      h('summary', null, title, h('span', { class: 'cde-muted', text: String(unit.lines.length) })),
      h('div', { class: 'sc-unit-body' },
        h('a', { href: refHref(ref), text: ref === 'talk:kickoff' ? 'Locked · slides and audio' : 'Open in Missions' }),
        !extra && unit.summary ? h('p', { class: 'cde-muted', text: unit.summary }) : null,
        screenplay(index, unit)));
    box.ontoggle = () => expanded.set(key, box.open);
    return box;
  };
  const count = refs.filter(ref => story.byRef.has(ref)).length;
  return h('section', { class: 'sc-column', 'aria-label': 'Game text' },
    h('div', { class: 'cde-toolbar sc-actions' }, h('h3', { text: 'Game text' }),
      h('span', { class: 'cde-muted', text: count + '/' + refs.length + ' sources linked' })),
    h('div', { class: 'sc-lines' },
      h('p', { class: 'cde-muted', text: 'Includes alternate paths. Click a line to edit. '
        + (index.writable ? 'Leaving the field saves to code.' : 'Leaving the field queues an edit.') + ' Esc cancels.' }),
      refs.map(row),
      extras.length ? h('h3', { text: 'Related scripts · may span scenes' }) : null,
      extras.map(row)));
}

export function render(root: HTMLElement, args: string[]): () => void {
  let alive = true;
  const index = getIndex();
  root.append(h('p', { class: 'cde-muted', text: 'Opening the Week 1 draft…' }));
  void (async () => {
    const [text, game] = await Promise.all([fileText(SCRIPT), loadGame()]);
    const all = scenes(text);
    const story = await buildStory(game, index, people(game, index));
    if (!alive) return;
    const scene = all.find(s => s.id === args[0]) ?? all[0];
    const { id, title } = scene;
    const stage = STAGES[id];
    const boardRef = 'doc:' + SCRIPT + '#' + id + ' · ' + title;
    const open = index.board.filter(b => b.ref === boardRef && b.status === 'open').length;
    const links = all.map(s => h('a', {
      class: 'sc-link' + (drafts.has(s.id) ? ' is-dirty' : ''),
      href: href('screenplay', s.id), 'aria-current': s.id === id ? 'page' : null,
    }, h('span', { class: 'cde-mono', text: s.id + '  ' + STAGES[s.id].day }), s.title));
    const board = h('details', { class: 'sc-notes', open: expanded.get(boardRef) },
      h('summary', { text: 'Scene notes · ' + open + ' open' }), boardPanel(boardRef));
    board.ontoggle = () => expanded.set(boardRef, board.open);
    const nav = h('nav', { class: 'sc-nav', 'aria-label': 'Week 1 scenes' },
      h('a', { class: 'sc-full', href: fullDraft, text: 'Week 1 · Full draft ↗' }), links);
    const active = links[all.indexOf(scene)];
    root.replaceChildren(h('div', { class: 'sc-layout' }, nav,
      h('div', { class: 'sc-desk' },
        h('header', { class: 'sc-header' },
          h('div', null, h('h2', { text: id + '  /  ' + title }),
            h('p', { text: stage.review })), board),
        h('div', { class: 'sc-panes' }, scriptPane(scene, active, index.writable), gamePane(index, story, id)))));
    root.scrollTop = 0;
    active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  })().catch((e: unknown) => {
    if (alive) root.replaceChildren(h('p', { class: 'cde-error', text: (e as Error).message }),
      h('a', { href: fullDraft, text: 'Open the full draft' }));
  });
  return () => { alive = false; };
}
