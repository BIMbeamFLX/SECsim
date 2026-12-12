/**
 * docs/RELEASES.md as the tests read it (CLAUDE.md, "Gigi and Pablo"): the quotes of Pablo's list
 * as sent to him, word for word. FLX600's lines in the list are context, not his. One parser for
 * every test that holds a Pablo line to his release (pablo-release.test.ts, flx.test.ts).
 */
import { readFileSync } from 'node:fs';

/** docs/RELEASES.md as committed, with Unix line ends. */
export const RELEASES_MD: string = readFileSync(
  new URL('../../../docs/RELEASES.md', import.meta.url),
  'utf-8',
).replace(/\r\n/g, '\n');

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
