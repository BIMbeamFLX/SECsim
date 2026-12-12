/** Week 1 lines in play order, including alternate replies and the local proposal editor. */
import './dialogue.css';
import type { CdeIndex } from '../api';
import { h } from '../dom';
import { PEOPLE } from '../people.data';
import { href } from '../router';
import { STAGES } from '../screenplay';
import type { Story, StoryLine, StoryUnit } from '../story';
import { editable } from '../widgets';

const HEIST = 'script:apps/web/src/week1/heist/lines.data.ts';
const RELAY = 'script:apps/web/src/week1/heist/market-relay.data.ts';
const expanded = new Set<string>();
const titles: Record<string, string> = {
  'intro:card': 'The opening riddle', 'intro:office': 'At the office',
  'intro:mg1': 'Meeting invitations', 'intro:phone': 'The invitation to Madeira',
  'intro:zine': 'The field guide', 'intro:pack': 'Packing for Madeira',
  'intro:cabin': 'In the cabin', 'intro:sky': 'Over the Atlantic',
  'intro:mg4': 'The seal', 'intro:arrival': 'Arrivals', 'intro:mg5': 'The first ride',
  'obj:market-coffee': 'At the market', 'obj:lock-in': 'The workshop',
  'talk:kickoff': 'Gigi’s recorded talk · read only',
  [RELAY]: 'The sardine relay',
  'flat/home.data.ts': 'Around the flat', 'flat/lines.data.ts': 'The key and the bill',
  'walk/walk.data.ts': 'Following the rabbit', 'barbecue/barbecue.data.ts': 'At the grill',
  'taxi/talk.data.ts': 'In the taxi', 'lockin/rooms/w1.words.ts': 'Workshop glossary',
  'week1/friday/lines.data.ts': 'Evening prompts',
  'week1/friday/endcard/lines.data.ts': 'Week in review',
};

// These scripts store sentences under field names. The market uses them in two branches.
const vendor = new Set(['tourists', 'fob', 'box', 'nephew']);
const shadrach = new Set(['unread', 'decoyLine', 'bica', 'bicaCode']);
const relay: Record<string, string> = {
  boxed: 'To the flat', nephew: 'To the nephew', hint: 'At the stall',
  flatReply: 'Flat reply', nephewReply: 'Nephew’s reply',
};

function field(line: StoryLine): string {
  return line.s?.ctx.trim().replace(/:$/, '') ?? '';
}

/** Resolve the speakers used by the playable scene for both Dialogue and Characters. */
export function sceneLines(unit: StoryUnit, id: string): StoryLine[] {
  if (unit.ref === RELAY) return unit.lines.map(line => {
    const speaker = relay[field(line)];
    return speaker ? { ...line, known: true, speaker } : line;
  });
  if (unit.ref !== HEIST) return unit.lines;
  // The same source also contains the next three days. Keep each on its own page.
  if (id === '06') return unit.lines.flatMap(line => {
    const key = field(line);
    if (vendor.has(key)) return [{ ...line, known: true, speaker: 'Vendor', personId: 'coffee-vendor' }];
    return key === 'choice' || key === 'hint' ? [line] : [];
  });
  if (id === '08') return unit.lines.filter(line => line.speaker === 'BANK').map(line =>
    ['free', 'photo', 'ticketWords', 'lunch', 'bellLine'].includes(field(line))
      ? line : { ...line, speaker: null });
  if (id === '10') {
    const inspect = unit.lines.findIndex(l => field(l) === 'inspect');
    return inspect > 0 ? unit.lines.slice(inspect - 1) : [];
  }
  if (id !== '07') return [];
  const start = unit.lines.findIndex(l => field(l) === 'label');
  const end = unit.lines.findIndex(l => field(l) === 'open');
  if (start < 0 || end < start) return [];
  const day = unit.lines.slice(start, end + 1);
  // DAWN.brainorb is an array between the notice helper and the first crate prompt.
  const helper = day.findIndex(l => field(l) === 'lgtm');
  const crate = day.findIndex(l => field(l) === 'prompt');
  return day.map((line, i) => {
    const key = field(line);
    if (shadrach.has(key)) return { ...line, speaker: 'SHADRACH', personId: 'shadrach', known: true };
    if (key === 'lgtm') return { ...line, speaker: 'LGTM', personId: 'lgtm', known: true };
    if (!key && helper >= 0 && i > helper && i < crate) {
      return { ...line, speaker: 'BRAINORB', personId: 'brainorb', known: true };
    }
    return line;
  });
}

function readable(line: StoryLine): boolean {
  const text = line.text.trim();
  if (!/\p{L}/u.test(text) || /^(?:[\w-]+[./_])+[\w-]+$/.test(text)) return false;
  if (line.speaker) return true;
  return /\s/.test(text) && !/[\w]_[\w]|\{\w+\}|^(?:[A-Z]{1,5} )+[A-Z]{1,5}$/.test(text);
}

function speakerName(line: StoryLine): string {
  const name = line.speaker?.split('·')[0].trim() ?? '';
  if (Object.values(relay).includes(name)) return name;
  if (/^(YOU|PLAYER)$/i.test(name)) return 'You';
  if (name === 'AGENT TSB/21/b') return 'Bank agent';
  if (line.personId) {
    const label = PEOPLE[line.personId]?.name?.split(' · ')[0];
    if (label) return label;
  }
  if (/^(LGTM|FIAT LUX)$/i.test(name)) return name;
  return name.toLowerCase().replace(/(^|\s)\p{L}/gu, c => c.toUpperCase());
}

function row(index: CdeIndex, unit: StoryUnit, line: StoryLine): HTMLElement {
  const { s, file, text } = line;
  const speaker = speakerName(line);
  const personId = line.personId ?? (speaker === 'Scarf' ? 'scarf' : null);
  const locked = unit.ref === 'talk:kickoff' || /\/talks\/(gigi|voice)\.data\.ts$/.test(file)
    || /^(gigi|pablo|sandwich)\b/i.test(personId ?? '') || /^(gigi|pablo|sandwich)\b/i.test(speaker);
  // Captions, unresolved controls and ambiguous duplicates stay visible without an edit target.
  const canEdit = s && !locked && line.known && speaker && s.text === text
    && index.lore.find(f => f.file === file)?.strings.filter(
      hit => hit.line === s.line && hit.text === text,
    ).length === 1;
  const label = speaker && personId
    ? h('a', { class: 'dl-name', href: href('characters', personId), text: speaker })
    : h('span', { class: 'dl-name', text: speaker });
  return h('div', { class: 'dl-row' + (speaker ? '' : ' dl-caption') },
    speaker ? label : null,
    h('div', { class: 'dl-text' }, canEdit ? editable(file, s)
      : h('span', { class: 'dl-fixed', text, title: locked ? 'Protected text · read only' : 'Read only' })));
}

/** Show the selected scene’s dialogue first, with supporting text available on demand. */
export function dialogue(index: CdeIndex, story: Story, id: string): HTMLElement {
  const stage = STAGES[id];
  const main: HTMLElement[] = [];
  const more: HTMLElement[] = [];
  const refs = [...(stage?.refs ?? []), ...(stage?.extra ?? []).map(p => 'script:apps/web/src/' + p)];
  if (id === '06' && refs.includes(HEIST)) refs.unshift(...refs.splice(refs.indexOf(HEIST), 1));
  for (const ref of refs) {
    const unit = story.byRef.get(ref);
    if (!unit) continue;
    const extra = ref.replace(/^script:apps\/web\/src\//, '');
    const title = ref === HEIST ? ({ '06': 'The coffee stall', '07': 'Notices and the crate',
      '08': 'At the bank', '10': 'The two seals' }[id]) : titles[ref] ?? titles[extra]
      ?? (ref.startsWith('obj:') ? unit.title : undefined);
    // Omit internal production notes, the quote catalogue and the intro’s interface strings.
    if (!title) continue;
    const lines = sceneLines(unit, id).filter(readable);
    const speech = lines.filter(l => l.speaker);
    const captions = lines.filter(l => !l.speaker);
    const rows = (list: StoryLine[]) => list.map(line => row(index, unit, line));
    const fold = (name: string, list: StoryLine[]) => {
      const key = id + ref + name;
      const box = h('details', { class: 'dl-more', open: expanded.has(key) },
        h('summary', { text: name }), rows(list));
      box.ontoggle = () => { if (box.open) expanded.add(key); else expanded.delete(key); };
      return box;
    };
    if (ref === 'talk:kickoff' || (ref.startsWith('script:') && ref !== HEIST && ref !== RELAY)
      || ref === 'intro:zine' || !speech.length) {
      if (lines.length) more.push(fold(title, lines));
      continue;
    }
    main.push(h('section', { class: 'dl-group' }, h('h3', { text: title }),
      rows(speech.slice(0, 12)), speech.length > 12 ? fold('Continue reading', speech.slice(12)) : null));
    if (captions.length) more.push(fold(title + ' · captions', captions));
  }
  return h('section', { class: 'sc-column sc-dialogue', 'aria-label': 'Playable dialogue' },
    h('div', { class: 'sc-lines' },
      main.length ? h('p', { class: 'dl-help',
        text: 'Click a line to edit. Click away to queue it, or press Esc to cancel.' }) : null,
      main, more,
      !main.length && !more.length ? h('p', { text: 'No dialogue is available for this scene.' }) : null));
}
