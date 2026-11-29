/**
 * The 'IDEAS (docs, not rated)' lane of the missions view: headings of docs/ that mention a
 * week or part of the story, each with its board badge, its verdict and a rate control.
 * A verdict is a board item with the text 'rated: <verdict>' about 'doc:<path>#<heading>'.
 */
import { boardItem, getIndex, submit, type CdeIndex } from '../api';
import { h } from '../dom';
import { href } from '../router';
import type { StoryGroup } from '../story';
import { boardBadge, boardPanel } from '../widgets';

/** One document section that mentions a group. */
export interface Idea {
  path: string;
  heading: string;
  line: number;
  ref: string;
}

/** Verdicts an idea can get. */
export const VERDICTS = ['discuss', 'adopted', 'rejected'] as const;
export type Verdict = (typeof VERDICTS)[number];

const VERDICT_PREFIX = 'rated: ';

/** Heading pattern per group: the week (W1, Week 1, Woche 1) or the group's name. */
function patternOf(group: StoryGroup): RegExp {
  const week = /^w(\d)$/.exec(group);
  if (week) {
    const n = week[1];
    return new RegExp(`\\bW${n}\\b|\\bweek\\s*${n}\\b|\\bwoche\\s*${n}\\b`, 'i');
  }
  const names: Record<string, string> = {
    intro: 'intro', sunday: 'sunday|sonntag', monday: 'monday|montag',
    talks: 'talks?|vortr[äa]ge?', other: 'other scripts?',
  };
  return new RegExp(`\\b(${names[group] ?? group})\\b`, 'i');
}

/** Doc headings under docs/ that mention `group`, in doc and line order. */
export function ideasOf(index: CdeIndex, group: StoryGroup): Idea[] {
  const re = patternOf(group);
  return index.docs.filter((d) => d.path.startsWith('docs/')).flatMap((d) => d.headings
    .filter((x) => re.test(x.text))
    .map((x) => ({ path: d.path, heading: x.text, line: x.line, ref: `doc:${d.path}#${x.text}` })));
}

/** The latest verdict about `ref`, or null. */
export function verdictOf(index: CdeIndex, ref: string): Verdict | null {
  const item = index.board.filter((b) => b.ref === ref && b.text.startsWith(VERDICT_PREFIX))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const v = item?.text.slice(VERDICT_PREFIX.length).trim() as Verdict | undefined;
  return v && (VERDICTS as readonly string[]).includes(v) ? v : null;
}

/** Write a verdict as a board item: 'discuss' stays open, adopted and rejected are done. */
export function rateIdea(ref: string, verdict: Verdict): Promise<void> {
  const item = boardItem(verdict === 'discuss' ? 'discuss' : 'note', VERDICT_PREFIX + verdict, ref);
  if (verdict !== 'discuss') item.status = 'done';
  return submit({ type: 'board', op: 'put', item });
}

const VERDICT_CLASS: Record<Verdict, string> = {
  discuss: 'cde-badge cde-badge--discuss',
  adopted: 'cde-badge cde-badge--ok',
  rejected: 'cde-badge cde-badge--warn',
};

/** Heading text without inline Markdown marks (code ticks, bold stars). */
function plain(heading: string): string {
  return heading.replace(/`([^`]*)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');
}

/** One idea row; `open` holds the refs whose rate panel is open (kept across re-renders). */
export function ideaRow(idea: Idea, open: Set<string>): HTMLElement {
  const index = getIndex();
  const file = idea.path.slice('docs/'.length);
  const verdict = verdictOf(index, idea.ref);
  const row = h('li', { class: 'cde-mis-idea' });
  const fill = () => {
    const isOpen = open.has(idea.ref);
    const error = h('div', { class: 'cde-edit-error' });
    const rate = h('button', {
      class: isOpen ? 'cde-btn cde-btn--small cde-btn--primary' : 'cde-btn cde-btn--small',
      type: 'button', text: 'rate', title: 'Mark as discuss, adopted or rejected',
      'aria-expanded': String(isOpen),
    });
    rate.addEventListener('click', () => {
      if (open.has(idea.ref)) open.delete(idea.ref);
      else open.add(idea.ref);
      fill();
    });
    row.replaceChildren(
      h('div', { class: 'cde-mis-idea__head' },
        h('a', {
          class: 'cde-mis-idea__link', href: href('lore', 'doc', ...idea.path.split('/'),
            String(idea.line)), title: `${idea.path}:${idea.line}`,
        }, h('span', { class: 'cde-mono cde-copper', text: file }), ' > ', plain(idea.heading)),
        verdict ? h('span', { class: VERDICT_CLASS[verdict], text: verdict }) : null,
        boardBadge(idea.ref),
        rate),
      isOpen ? h('div', { class: 'cde-mis-rate' },
        h('div', { class: 'cde-toolbar' },
          VERDICTS.map((v) => h('button', {
            class: v === verdict ? 'cde-btn cde-btn--small cde-btn--primary'
              : 'cde-btn cde-btn--small',
            type: 'button', text: v,
            onclick: () => {
              error.textContent = '';
              rateIdea(idea.ref, v).catch((err: unknown) => {
                error.textContent = (err as Error).message;
              });
            },
          }))),
        error,
        boardPanel(idea.ref)) : '',
    );
  };
  fill();
  return row;
}
