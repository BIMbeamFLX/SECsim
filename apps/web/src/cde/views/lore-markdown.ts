/**
 * A small, safe Markdown renderer for the lore view. Every text goes through text nodes; links
 * keep only http(s), mailto, '#' and relative targets. Each block carries `data-line` (1-based
 * source line) so the view can scroll to a line; headings get the id `L<line>`.
 */
import { h } from '../dom';

/** Options of `renderMarkdown`. */
export interface MdOptions {
  /** Hash route for a relative link target (already resolved against the doc); '' keeps it. */
  link?: (target: string) => string;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RULE = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const INLINE = new RegExp([
  '(`+)([\\s\\S]+?)\\1', // 1-2 code span
  '(!?)\\[([^\\]]*)\\]\\(\\s*<?([^)\\s>]*)>?(?:\\s+"[^"]*")?\\s*\\)', // 3-5 link or image
  '<((?:https?|mailto):[^>\\s]+)>', // 6 autolink
  '\\*\\*(?=\\S)([\\s\\S]+?)\\*\\*', // 7 bold
  '__(?=\\S)([\\s\\S]+?)__', // 8 bold
  '\\*(?=[^\\s*])([\\s\\S]+?)\\*', // 9 italic
  '(?<![\\w])_(?=[^\\s_])([\\s\\S]+?)_(?![\\w])', // 10 italic
].join('|'));

/** Is `url` safe as a link target? */
function safeUrl(url: string): boolean {
  return /^(https?:|mailto:|#|\.{0,2}\/|[\w.-]+(\/|$|#))/i.test(url)
    && !/^\s*(javascript|data|vbscript):/i.test(url);
}

function anchor(target: string, children: (Node | string)[], opts: MdOptions): HTMLElement {
  if (!safeUrl(target)) return h('span', { title: `link removed: ${target}` }, children);
  if (/^(https?:|mailto:)/i.test(target)) {
    return h('a', { href: target, target: '_blank', rel: 'noopener noreferrer', title: target },
      children);
  }
  // A relative or '#' target would leave the hash router: route it, or show it as text.
  const routed = opts.link?.(target) ?? '';
  if (!routed) return h('span', { class: 'cde-lore-deadlink', title: target }, children);
  return h('a', { href: routed, title: target }, children);
}

/** Inline Markdown as nodes: code, links, images (as links), bold, italic. */
export function inline(text: string, opts: MdOptions = {}): (Node | string)[] {
  const out: (Node | string)[] = [];
  let rest = text;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push(rest);
      break;
    }
    if (m.index > 0) out.push(rest.slice(0, m.index));
    if (m[1]) out.push(h('code', { text: m[2].trim() || m[2] }));
    else if (m[5] !== undefined && m[4] !== undefined) {
      const label = m[3] ? [`[image: ${m[4] || m[5]}]`] : inline(m[4], opts);
      out.push(anchor(m[5], label, opts));
    } else if (m[6]) out.push(anchor(m[6], [m[6]], opts));
    else if (m[7] ?? m[8]) out.push(h('strong', null, inline(m[7] ?? m[8], opts)));
    else out.push(h('em', null, inline(m[9] ?? m[10], opts)));
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

function cells(row: string): string[] {
  const t = row.trim().replace(/^\|/, '').replace(/\|$/, '');
  return t.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

interface Item {
  indent: number;
  ordered: boolean;
  line: number;
  text: string[];
  sub: string[];
  subLine: number;
}

/** Nested lists: items at the first item's indent; deeper lines are the item's body. */
function list(rows: string[], first: number, opts: MdOptions): HTMLElement {
  const base = ITEM.exec(rows[0]);
  const indent = base ? base[1].length : 0;
  const items: Item[] = [];
  rows.forEach((row, i) => {
    const m = ITEM.exec(row);
    if (m && m[1].length <= indent + 1) {
      items.push({
        indent, ordered: /\d/.test(m[2]), line: first + i, text: [m[3]], sub: [], subLine: 0,
      });
    } else if (items.length > 0) {
      const it = items[items.length - 1];
      if (m || it.sub.length > 0) {
        if (it.sub.length === 0) it.subLine = first + i;
        it.sub.push(row.slice(Math.min(row.search(/\S|$/), indent + 2)));
      } else it.text.push(row.trim());
    }
  });
  const ordered = items[0]?.ordered ?? false;
  const start = ordered && base ? Number.parseInt(base[2], 10) : 1;
  return h(ordered ? 'ol' : 'ul', { start: ordered && start !== 1 ? start : null, dataset: {
    line: String(first),
  } }, items.map((it) => {
    const task = /^\[([ xX])\]\s+/.exec(it.text[0]);
    const text = task ? [it.text[0].slice(task[0].length), ...it.text.slice(1)] : it.text;
    return h('li', { dataset: { line: String(it.line) } },
      task ? h('span', { class: 'cde-mono', text: task[1] === ' ' ? '[ ] ' : '[x] ' }) : null,
      inline(text.join(' '), opts),
      it.sub.length ? blocks(it.sub, it.subLine, opts) : null);
  }));
}

/** Block Markdown of `rows` (first row is source line `first`) as nodes. */
function blocks(rows: string[], first: number, opts: MdOptions): Node[] {
  const out: Node[] = [];
  let i = 0;
  const at = (k: number) => ({ line: String(first + k) });
  while (i < rows.length) {
    const row = rows[i];
    if (!row.trim()) {
      i++;
      continue;
    }
    const fence = FENCE.exec(row);
    if (fence) {
      const start = i;
      const body: string[] = [];
      const mark = fence[1][0] === '`' ? '`' : '~';
      const close = new RegExp(`^ {0,3}${mark}{${fence[1].length},}\\s*$`);
      i++;
      while (i < rows.length) {
        if (close.test(rows[i])) break;
        body.push(rows[i]);
        i++;
      }
      i++;
      out.push(h('pre', { class: 'cde-lore-code', dataset: at(start) },
        h('code', { text: body.join('\n'), title: fence[2] || undefined })));
      continue;
    }
    const head = HEADING.exec(row);
    if (head) {
      const level = head[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      out.push(h(`h${level}`, { id: `L${first + i}`, dataset: at(i) }, inline(head[2], opts)));
      i++;
      continue;
    }
    if (RULE.test(row)) {
      out.push(h('hr', { dataset: at(i) }));
      i++;
      continue;
    }
    if (QUOTE.test(row)) {
      const start = i;
      const inner: string[] = [];
      while (i < rows.length && rows[i].trim() && QUOTE.test(rows[i])) {
        inner.push(QUOTE.exec(rows[i])?.[1] ?? '');
        i++;
      }
      out.push(h('blockquote', { dataset: at(start) }, blocks(inner, first + start, opts)));
      continue;
    }
    if (row.includes('|') && i + 1 < rows.length && TABLE_SEP.test(rows[i + 1])) {
      const start = i;
      const headCells = cells(row);
      i += 2;
      const body: string[][] = [];
      while (i < rows.length && rows[i].trim() && rows[i].includes('|')) {
        body.push(cells(rows[i]));
        i++;
      }
      out.push(h('div', { class: 'cde-lore-tablewrap', dataset: at(start) },
        h('table', { class: 'cde-table' },
          h('thead', null, h('tr', null, headCells.map((c) => h('th', null, inline(c, opts))))),
          h('tbody', null, body.map((r) => h('tr', null,
            headCells.map((_, k) => h('td', null, inline(r[k] ?? '', opts)))))))));
      continue;
    }
    if (ITEM.test(row)) {
      const start = i;
      const part: string[] = [];
      while (i < rows.length) {
        const r = rows[i];
        if (!r.trim()) {
          // A blank line ends the list unless an item or an indented line follows.
          const next = rows[i + 1] ?? '';
          if (!(ITEM.test(next) || /^\s{2,}\S/.test(next))) break;
        } else if (part.length > 0 && !ITEM.test(r) && !/^\s/.test(r)
          && (HEADING.test(r) || FENCE.test(r) || QUOTE.test(r) || RULE.test(r))) break;
        part.push(r);
        i++;
      }
      out.push(list(part.filter((r) => r.trim()), first + start, opts));
      continue;
    }
    const start = i;
    const para: string[] = [];
    while (i < rows.length && rows[i].trim() && !FENCE.test(rows[i]) && !HEADING.test(rows[i])
      && !QUOTE.test(rows[i]) && !(para.length > 0 && ITEM.test(rows[i]))
      && !RULE.test(rows[i])) {
      para.push(rows[i].trim());
      i++;
    }
    out.push(h('p', { dataset: at(start) }, inline(para.join(' '), opts)));
  }
  return out;
}

/** Markdown text as a document fragment, safe by construction (no innerHTML). */
export function renderMarkdown(text: string, opts: MdOptions = {}): DocumentFragment {
  const frag = document.createDocumentFragment();
  frag.append(...blocks(text.replace(/^﻿/, '').split(/\r?\n/), 1, opts));
  return frag;
}

/** GitHub-style anchor of a heading: lower case, punctuation dropped, spaces to '-'. */
export function headingSlug(text: string): string {
  return text.toLowerCase().replace(/[`*_[\]()]/g, '').trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-');
}

/** Resolve a relative link of the doc at `from` to a repo path ('' when it leaves the repo). */
export function resolvePath(from: string, target: string): string {
  const parts = from.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') {
      if (parts.length === 0) return '';
      parts.pop();
    } else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.join('/');
}
