/**
 * The crew logbook on the phone: it draws a LogbookModel (logbook.ts) into the page of the
 * Logbook app. The optional replay picker sits above the read-only record.
 * Styles: src/missions/missions.css (.logbook-*).
 */
import type { ChainRow, LogbookModel, LogRow, WeekRow } from './logbook';
import { icon } from '../ui/icons';
import { CHEAT_ICON, CHECK_ICON } from '../ui/iconSlots';
import { CREST_PX, crestUrl, LOG_HEADER_PX, logHeaderUrl } from './logbook-art';
import { LOGBOOK } from './logbook.data';
import type { How } from './types';

/** An element with a class and, if given, a text. */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** The stamp of a finished quest: "Got it" or "Heard". */
function stampOf(how: How): HTMLElement {
  const node = el('span', 'logbook-stamp', LOGBOOK.stamps[how]);
  node.dataset.stamp = how;
  return node;
}

/** The mark of a cheated week: the parrot, named for screen readers. */
function parrot(): HTMLElement {
  const node = el('span', 'logbook-parrot');
  // 20 px: the parrot needs 16 to 20 px to read as a bird (ORDERS-b3.md IC).
  node.append(icon(CHEAT_ICON));
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', LOGBOOK.parrotLabel);
  return node;
}

/** A row's first line: its name on the left, stamp and mark on the right. */
function head(name: string, ...marks: HTMLElement[]): HTMLElement {
  const line = el('div', 'logbook-line');
  line.append(el('span', 'logbook-name', name), ...marks);
  return line;
}

/** One open quest of this week: the current one with its step, or one still ahead. */
function chainRow(row: ChainRow): HTMLElement {
  const item = el('li', 'logbook-row');
  item.dataset.quest = row.id;
  item.dataset.status = row.status;
  if (row.status === 'now') item.setAttribute('aria-current', 'step');
  item.append(head(row.title));
  if (row.text !== null) item.append(el('p', 'logbook-note', row.text));
  if (row.note !== null) item.append(el('p', 'logbook-note', row.note));
  return item;
}

/** One finished quest: its line, its stamp, and what it left behind. */
function logRow(row: LogRow): HTMLElement {
  const item = el('li', 'logbook-row');
  item.dataset.quest = row.id;
  item.append(head(row.line, ...(row.parrot ? [parrot()] : []), stampOf(row.stamp)));
  if (row.shortcut !== null) item.append(el('p', 'logbook-note', row.shortcut));
  if (row.understand !== null) item.append(el('p', 'logbook-note', row.understand));
  return item;
}

/** The crest of a week once its picture has loaded; it only decorates the row's name. */
function crest(week: number): HTMLElement[] {
  const url = crestUrl(week);
  if (!url) return [];
  const image = el('img', 'logbook-crest');
  image.src = url;
  image.alt = '';
  image.width = image.height = CREST_PX;
  return [image];
}

/** One of the six weeks. */
function weekRow(row: WeekRow): HTMLElement {
  const item = el('li', 'logbook-row');
  item.dataset.week = String(row.week);
  item.dataset.done = String(row.done);
  const line = head(row.line, ...(row.parrot ? [parrot()] : []));
  if (row.done) line.querySelector('.logbook-name')?.prepend(icon(CHECK_ICON, { size: 's', lead: true }));
  line.prepend(...crest(row.week));
  item.append(line);
  if (row.side !== null) item.append(el('p', 'logbook-note', row.side));
  return item;
}

/** A headed list of rows: `empty` stands for a list without rows, `note` is a line above it. */
function section(
  title: string,
  name: string,
  rows: HTMLElement[],
  text: { empty?: string; note?: string } = {},
): HTMLElement[] {
  const heading = el('h4', 'logbook-head', title);
  if (rows.length === 0 && text.empty !== undefined) {
    return [heading, el('p', 'logbook-note', text.empty)];
  }
  const list = el('ol', 'logbook-list');
  list.dataset.list = name;
  list.append(...rows);
  return text.note === undefined
    ? [heading, list]
    : [heading, el('p', 'logbook-note', text.note), list];
}

/**
 * Draw the logbook into the page, replacing what it showed: what is open, the six weeks (always
 * six rows), then the log, which grows and so comes last.
 */
export function renderLogbook(
  page: HTMLElement,
  model: LogbookModel,
  picker?: HTMLElement | null,
): void {
  const title = el('h3', 'logbook-title', LOGBOOK.title);
  const header = logHeaderUrl();
  if (header) {
    // The painted strip with the title on its calm left third; the plain title stays without it.
    const image = el('img', 'logbook-header');
    image.src = header;
    image.alt = '';
    image.width = LOG_HEADER_PX.width;
    image.height = LOG_HEADER_PX.height;
    title.classList.add('has-art');
    title.replaceChildren(image, el('span', 'logbook-title-text', LOGBOOK.title));
  }
  const week = el('p', 'logbook-week', LOGBOOK.week.replace('{n}', String(model.week)));
  const chain = model.chain.map(chainRow);
  const weeks = model.weeks.map(weekRow);
  const log = model.log.map(logRow);
  page.replaceChildren(
    title,
    week,
    ...(picker ? [picker] : []),
    ...section(LOGBOOK.thisWeek, 'chain', chain, { empty: LOGBOOK.ended }),
    ...section(LOGBOOK.weeks, 'weeks', weeks, { note: LOGBOOK.weeksNote }),
    ...section(LOGBOOK.log, 'log', log, { empty: LOGBOOK.empty }),
  );
}
