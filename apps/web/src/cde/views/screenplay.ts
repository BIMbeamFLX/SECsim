/** One scene at a time. Story edits the draft. Dialogue edits the playable text. */
import './lore.css';
import { GAME, fileText, getIndex, pending, submit, textHash } from '../api';
import { h } from '../dom';
import { dropDraft, writeDraft } from '../recovery';
import { href } from '../router';
import { SCRIPT, STAGES, reviseScene, scenes, sceneText, type Scene } from '../screenplay';
import { loadGame, people } from '../sources';
import { buildStory, refHref } from '../story';
import { boardPanel, readEdit } from '../widgets';
import { renderMarkdown } from './lore-markdown';

const sceneKey = (id: string) => `scene:${id}`;
const saving = new Set<string>();
const saved = new Map<string, string>();
const fullDraft = refHref('doc:' + SCRIPT);

function scriptPane(scene: Scene, link: HTMLElement, controls: HTMLElement): HTMLElement {
  const { id, body } = scene;
  const key = sceneKey(id);
  const content = h('div', { class: 'sc-paper cde-lore-doc cde-prose' });
  const status = h('span', { class: 'cde-muted', role: 'status' });
  const pane = h('section', { class: 'sc-column', 'aria-label': 'Story draft' }, content);
  const button = (text: string, action: () => void, primary = false) => h('button', {
    class: 'cde-btn' + (primary ? ' cde-btn--primary' : ''), type: 'button', text, onclick: action,
  });

  function read() {
    const queued = pending().some(c => c.type === 'doc' && c.file === SCRIPT);
    status.textContent = queued ? saved.get(id) ?? '' : '';
    controls.replaceChildren(status, button('Edit scene', edit, true));
    const page = renderMarkdown(sceneText(scene).body);
    for (const code of page.querySelectorAll('code')) {
      if (code.textContent === '?intro=1&introcut=full') {
        code.replaceWith(h('a', {
          href: GAME + '?theme=local&intro=1&introcut=full', text: 'the full opening',
          target: '_blank', rel: 'noopener',
        }));
      }
    }
    content.replaceChildren(page);
  }

  function edit() {
    const restored = readEdit(key);
    const original = restored?.original ?? body;
    let dirty = !!restored;
    const area = h('textarea', {
      class: 'cde-input sc-editor', 'aria-label': 'Scene body', value: restored?.value ?? body,
      spellcheck: true,
    });
    const save = button('Queue scene', commit, true);
    const discard = button('Discard', () => {
      if (saving.has(id)) return;
      if (dirty && !window.confirm('Discard your unqueued edits to “' + scene.title + '”?')) return;
      dropDraft(key);
      link.classList.remove('is-dirty');
      read();
    });
    function sync() {
      save.disabled = !dirty || saving.has(id);
      discard.disabled = area.readOnly = saving.has(id);
      status.textContent = saving.has(id) ? 'Queuing…'
        : original !== body ? 'Source changed · copy your draft before discarding'
        : restored ? 'Recovered draft · unqueued' : dirty ? 'Unqueued' : '';
    }
    async function commit() {
      if (!dirty || saving.has(id)) return;
      saving.add(id);
      sync();
      try {
        const latest = await fileText(SCRIPT);
        const text = reviseScene(latest, id, original, area.value);
        await submit({ type: 'doc', file: SCRIPT, base: await textHash(latest), text });
        dropDraft(key);
        link.classList.remove('is-dirty');
        saved.set(id, 'Queued');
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
    area.addEventListener('input', () => {
      dirty = true;
      writeDraft(key, { original, value: area.value });
      saved.delete(id);
      link.classList.add('is-dirty');
      sync();
    });
    area.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void commit();
      }
    });
    controls.replaceChildren(status, discard, save);
    content.replaceChildren(area);
    sync();
    if (area.isConnected) area.focus();
  }

  if (readEdit(key)) edit();
  else read();
  return pane;
}

type Page = 'screenplay' | 'dialogue';

function desk(root: HTMLElement, args: string[], page: Page): () => void {
  let alive = true;
  const index = getIndex();
  root.append(h('p', { class: 'cde-muted', text: 'Opening Week 1…' }));
  void (async () => {
    const all = scenes(await fileText(SCRIPT));
    if (!alive) return;
    const scene = all.find(s => s.id === args[0]) ?? all[0];
    const { id, title } = scene;
    const stage = STAGES[id];
    const links = all.map(s => h('a', {
      class: 'sc-link' + (readEdit(sceneKey(s.id)) ? ' is-dirty' : ''),
      href: href(page, s.id), 'aria-current': s === scene ? 'page' : null,
    }, h('small', { text: STAGES[s.id].day }), s.title));
    const nav = h('nav', { class: 'sc-nav', 'aria-label': 'Week 1 scenes' },
      h('div', { class: 'sc-nav-title', text: 'Week 1' }),
      h('div', { class: 'sc-items' }, links));
    const active = links[all.indexOf(scene)];
    const actions = h('div', { class: 'sc-actions' });
    const content = h('div', { class: 'sc-content' });
    const boardRef = 'doc:' + SCRIPT + '#' + id + ' · ' + title;
    const open = index.board.filter(b => b.ref === boardRef && b.status === 'open').length;
    const notes = h('details', { class: 'sc-notes' },
      h('summary', { text: open ? 'Scene notes (' + open + ')' : 'Scene notes' }),
      h('p', { text: stage.review }), boardPanel(boardRef));
    const header = h('header', { class: 'sc-header' },
      h('div', null,
        h('div', { class: 'sc-place', text: sceneText(scene).place }),
        h('h2', { text: title })),
      actions);
    const footer = h('footer', { class: 'sc-end' }, notes,
      h('a', { href: fullDraft, text: 'Full draft' }));
    root.replaceChildren(h('div', { class: 'sc-layout' }, nav,
      h('div', { class: 'sc-desk' }, h('div', { class: 'sc-page' }, header, content, footer))));
    active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (page === 'screenplay') {
      content.append(scriptPane(scene, active, actions));
      return;
    }
    // The reader never waits for the game index to open a scene.
    content.textContent = 'Opening dialogue…';
    const [game, { dialogue }] = await Promise.all([loadGame(), import('./dialogue')]);
    if (!alive) return;
    const story = await buildStory(game, index, people(game, index));
    if (!alive) return;
    content.replaceChildren(dialogue(index, story, id));
    // Keep the next line under the pointer until click. Blurring a textarea shrinks its row.
    content.addEventListener('mousedown', event => {
      if (event.button === 0 && event.target instanceof Element
        && event.target.closest('a, .cde-edit, button')
        && content.querySelector('textarea:focus')) event.preventDefault();
    });
    content.addEventListener('click', event => {
      const field = content.querySelector<HTMLTextAreaElement>('textarea:focus');
      if (field && event.target !== field) field.blur();
    }, true);
  })().catch((e: unknown) => {
    if (alive) root.replaceChildren(h('p', { class: 'cde-error', text: (e as Error).message }),
      h('a', { href: fullDraft, text: 'Open the full draft' }));
  });
  return () => { alive = false; };
}

export function render(root: HTMLElement, args: string[]): () => void {
  return desk(root, args, 'screenplay');
}

export function renderDialogue(root: HTMLElement, args: string[]): () => void {
  return desk(root, args, 'dialogue');
}
