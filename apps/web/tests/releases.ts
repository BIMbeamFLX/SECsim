/** The approved 2026-12-10 list. Preserve the original section and quotation boundaries. */
import { readFileSync } from 'node:fs';

const sent = readFileSync(new URL('./fixtures/pablo-release.txt', import.meta.url), 'utf8');
export const RELEASES_MD = '```text\n' + sent.replace(/\r\n/g, '\n') + '```\n';

/** A heading of the list: capitals, maybe a note in brackets ("WELCOME MATCH (first to 3)"). */
const HEADING = /^[A-Z0-9][^a-z(]*(?:\(.*\))?$/;

/** A quote of the list; the ones FLX600 says ("FLX: ...") are his, not Pablo's. */
const QUOTE = /(FLX:\s*)?"([^"\n]+)"/g;

/**
 * Every quote of the list as sent, FLX600's left out. With `section`, only the quotes below the
 * heading that starts with it, up to the next heading; none if no heading starts so.
 */
export function releasedLines(markdown: string, section?: string): string[] {
  const list = /```text\n([\s\S]*?)```/.exec(markdown.replace(/\r\n/g, '\n'))?.[1] ?? '';
  let rows = list.split('\n');
  if (section !== undefined) {
    const start = rows.findIndex((row) => HEADING.test(row) && row.startsWith(section));
    if (start < 0) return [];
    const end = rows.findIndex((row, i) => i > start && HEADING.test(row));
    rows = rows.slice(start + 1, end < 0 ? rows.length : end);
  }
  return [...rows.join('\n').matchAll(QUOTE)].filter((m) => !m[1]).map((m) => m[2]);
}
