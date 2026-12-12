/** A character's story first. The model, rig and asset checks live behind Details. */
import './characters.css';
import { fileText, getIndex, submit, textHash } from '../api';
import {
  CHARACTER_BOOK, characterLore, reviseLore, selectCharacter, writerCast, type Character,
} from '../characters';
import { h } from '../dom';
import { dropDraft, writeDraft } from '../recovery';
import { href, parseRoute } from '../router';
import { STAGES } from '../screenplay';
import { loadGame, people } from '../sources';
import { buildStory, speakerSlug, type Story } from '../story';
import { readEdit } from '../widgets';
import { sceneLines } from './dialogue';

const saving = new Set<string>();
let query = '';

function rights(person: Character): string {
  switch (person.id) {
    case 'gigi': return 'Use only the original Riga recording and matching subtitles.';
    case 'pablo': return 'Use only the exact lines approved for Week 1.';
    case 'sandwich': return 'Use Sandwich’s own approved lines for the Friday teaser.';
  }
  return person.consent.includes('opt-in by registration')
    ? 'Check the member’s permission before adding dialogue.' : '';
}

function dialogue(person: Character, story: Story): HTMLElement | null {
  const examples: HTMLElement[] = [];
  const seen = new Set<string>();
  for (const id of Object.keys(STAGES).sort()) {
    const stage = STAGES[id];
    const refs = [...stage.refs, ...(stage.extra ?? []).map(p => 'script:apps/web/src/' + p)];
    for (const ref of refs) {
      // The approved talk includes Pablo’s response. Leave unreleased lines out of examples.
      if (['gigi', 'pablo'].includes(person.id) && ref !== 'talk:kickoff') continue;
      const unit = story.byRef.get(ref);
      if (!unit) continue;
      const line = sceneLines(unit, id).find(l => l.speaker && !seen.has(l.text)
        && /\p{L}/u.test(l.text) && !/^(?:[\w-]+[./_])+[\w-]+$/.test(l.text)
        && (l.personId === person.id
          || (person.id === 'scarf' && speakerSlug(l.speaker.split('·')[0]) === 'scarf')));
      if (!line) continue;
      seen.add(line.text);
      examples.push(h('li', {}, h('a', { href: href('dialogue', id) },
        h('span', { text: stage.day }), line.text)));
      break;
    }
    if (examples.length === 3) break;
  }
  return examples.length ? h('section', { class: 'char-dialogue' },
    h('h3', { text: 'Dialogue' }), h('ul', {}, examples)) : null;
}

function lore(person: Character, source: string): HTMLElement {
  const key = 'character:' + person.id;
  const note = characterLore(source, person.name);
  const box = h('section', { class: 'char-lore', 'aria-label': 'Character lore' });
  const button = (text: string, action: () => void, primary = false) => h('button', {
    class: 'cde-btn' + (primary ? ' cde-btn--primary' : ''), type: 'button', text, onclick: action,
  });
  const mark = (dirty: boolean) => {
    box.closest('.sc-layout')?.querySelector('.sc-link[aria-current]')?.classList.toggle('is-dirty', dirty);
  };
  const read = () => box.replaceChildren(
    h('p', { class: note ? '' : 'cde-muted', text: note || 'No character notes yet.' }),
    button('Edit lore', edit, true));
  function edit() {
    const draft = readEdit(key);
    const original = draft?.original ?? note;
    const area = h('textarea', {
      class: 'cde-input', value: draft?.value ?? note, 'aria-label': 'Lore for ' + person.name,
      placeholder: 'What does this character want? What would the player notice first?',
    });
    const status = h('span', {
      class: 'cde-muted', role: 'status', text: draft ? 'Recovered draft' : '',
    });
    const discard = button('Discard', () => {
      if (saving.has(key)) return;
      if (readEdit(key) && !window.confirm('Discard your draft for ' + person.name + '?')) return;
      dropDraft(key);
      mark(false);
      read();
    });
    const save = button('Queue lore', async () => {
      if (saving.has(key)) return;
      saving.add(key);
      sync();
      status.textContent = 'Queuing…';
      try {
        const latest = await fileText(CHARACTER_BOOK);
        const text = reviseLore(latest, person.name, original, area.value);
        await submit({ type: 'doc', file: CHARACTER_BOOK, base: await textHash(latest), text });
        dropDraft(key);
        mark(false);
        area.blur();
      } catch (e) {
        status.textContent = (e as Error).message;
      } finally {
        saving.delete(key);
        sync();
      }
    }, true);
    function sync() {
      area.readOnly = discard.disabled = saving.has(key);
      save.disabled = area.readOnly || !area.value.trim()
        || area.value.trim() === original.replace(/\r\n/g, '\n');
    }
    area.addEventListener('input', () => {
      writeDraft(key, { original, value: area.value });
      mark(true);
      status.textContent = 'Draft';
      sync();
    });
    sync();
    box.replaceChildren(area, h('div', { class: 'char-actions' }, save, discard, status));
    if (box.isConnected) area.focus();
  }
  if (readEdit(key)) edit();
  else read();
  return box;
}

/** Open a writer’s character page using a stable person id in the URL. */
export function render(root: HTMLElement, args: string[]): () => void {
  let alive = true;
  const index = getIndex();
  root.append(h('p', { class: 'cde-muted', text: 'Loading characters…' }));
  void (async () => {
    const [game, source] = await Promise.all([loadGame(), fileText(CHARACTER_BOOK)]);
    const all = people(game, index);
    const story = await buildStory(game, index, all);
    if (!alive) return;

    const cast = writerCast(all);
    const selected = selectCharacter(cast, args[0]);
    if (!selected || !speakerSlug(selected.name).includes(speakerSlug(query))) query = '';
    const search = h('input', {
      class: 'cde-input char-search', type: 'search', placeholder: 'Search characters',
      'aria-label': 'Search characters', value: query,
    });
    const list = h('div', { class: 'sc-items' });
    const filter = () => {
      query = search.value;
      const results = cast.filter(p => speakerSlug(p.name).includes(speakerSlug(query)));
      list.replaceChildren(...results.map(p => h('a', {
        class: readEdit('character:' + p.id) ? 'sc-link is-dirty' : 'sc-link',
        href: href('characters', p.id), text: p.name,
        'aria-current': p === selected ? 'page' : null,
      })));
      if (!results.length) list.append(h('p', { class: 'cde-muted', text: 'No matches.' }));
    };
    search.addEventListener('input', filter);
    search.addEventListener('keydown', event => {
      if (event.key === 'Enter') list.querySelector('a')?.click();
    });
    filter();
    const page = h('div', { class: 'sc-page char-page' });
    if (selected) {
      const details = selected.id === 'scarf' ? href('npcs', 'speaker', 'scarf')
        : href('npcs', selected.id);
      const notice = rights(selected);
      page.append(h('header', {}, h('h2', { text: selected.name }),
        h('a', { href: details, text: 'Details' })), lore(selected, source));
      if (notice) page.append(h('p', { class: 'char-rights', text: notice }));
      const examples = dialogue(selected, story);
      if (examples) page.append(examples);
    } else {
      page.append(h('h2', { text: 'Character not found' }),
        h('p', { text: 'This link does not match a character in the current cast.' }),
        h('a', { href: href('characters'), text: 'Browse characters' }));
    }
    root.replaceChildren(h('div', { class: 'sc-layout char-layout' },
      h('nav', { class: 'sc-nav', 'aria-label': 'Characters' },
        h('header', { class: 'sc-nav-title', text: 'Characters' }),
        h('div', { class: 'char-filter' }, search), list),
      h('div', { class: 'sc-desk' }, page)));
    list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  })().catch((err: unknown) => {
    if (alive) root.replaceChildren(h('p', { class: 'cde-error', text: (err as Error).message }));
  });
  return () => {
    alive = false;
    if (parseRoute(location.hash).view !== 'characters') query = '';
  };
}
