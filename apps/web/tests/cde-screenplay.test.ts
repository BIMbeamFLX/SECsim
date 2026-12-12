import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyChange, isLoreFile, loreStrings, textHash } from '../scripts/cde';
import { LINES } from '../src/cinematic/script/lines';
import { OBJECTIVES } from '../src/objectives/data';
import { SCRIPT, STAGES, reviseScene, scenes } from '../src/cde/screenplay';
import { WORKSHOP } from '../src/table/workshop.data';
import { RELAY } from '../src/week1/heist/market-relay.data';

const read = (path: string) => readFileSync(new URL('../../../' + path, import.meta.url), 'utf8');
const draft = read(SCRIPT);

describe('Week 1 screenplay', () => {
  it('covers the actual intro and objective chain once, in order, including the locked talk', () => {
    const sections = scenes(draft);
    const refs = sections.flatMap(s => STAGES[s.id].refs);
    expect(refs.filter(r => r.startsWith('intro:')))
      .toEqual([...new Set(LINES.map(l => 'intro:' + l.key.split('.')[0]))]);
    expect(refs.filter(r => r.startsWith('obj:')))
      .toEqual(OBJECTIVES.filter(o => o.id !== 'free-time').map(o => 'obj:' + o.id));
    expect(STAGES['04'].refs).toContain('talk:kickoff');
    for (const stage of Object.values(STAGES)) {
      for (const file of stage.extra ?? []) {
        expect(loreStrings(read('apps/web/src/' + file)).length).toBeGreaterThan(0);
      }
    }
  });

  it('indexes the workshop and both deliveries from the same literals the game uses', () => {
    for (const [id, lines] of [['06', RELAY], ['09', WORKSHOP]] as const) {
      const file = STAGES[id].refs[0].slice('script:'.length);
      expect(isLoreFile(file)).toBe(true);
      const indexed = loreStrings(read(file)).map(s => s.text);
      for (const line of Object.values(lines)) expect(indexed).toContain(line);
    }
  });

  it('writes one scene through the document gate, preserving adjacent scenes and Windows endings', () => {
    const repo = mkdtempSync(join(tmpdir(), 'cde-scene-'));
    try {
      mkdirSync(join(repo, 'docs'));
      const initial = draft.replace(/\r?\n/g, '\r\n');
      writeFileSync(join(repo, SCRIPT), initial);
      const part = scenes(initial)[2];
      const text = reviseScene(initial, part.id, part.body, 'A new beat.\n\n### Courtyard\nMusic.');
      const change = { type: 'doc' as const, file: SCRIPT, base: textHash(initial), text };
      applyChange(repo, change);
      expect(readFileSync(join(repo, SCRIPT), 'utf8')).toBe(
        initial.slice(0, part.start) + 'A new beat.\r\n\r\n### Courtyard\r\nMusic.' + initial.slice(part.end));
      expect(() => applyChange(repo, { ...change, text: initial })).toThrow(/changed on disk/);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it('keeps concurrent edits to another scene and rejects a stale or destructive edit', () => {
    const [a, b] = scenes(draft);
    const updated = reviseScene(draft, a.id, a.body, 'Updated opener.');
    const both = reviseScene(updated, b.id, b.body, 'Updated flight.');
    expect(scenes(both).slice(0, 2).map(s => s.body)).toEqual(['Updated opener.', 'Updated flight.']);
    expect(() => reviseScene(updated, a.id, a.body, 'Lost update')).toThrow(/changed/);
    for (const invalid of [' ', '## 11 · Surprise', 'Cut.\n# Heading']) {
      expect(() => reviseScene(draft, a.id, a.body, invalid)).toThrow(/scene body/);
    }
    expect(() => scenes(draft.replace('## 02 ·', '## 01 ·'))).toThrow(/scene 02/);
    expect(() => scenes(draft.split('## Production handoff')[0])).toThrow(/handoff/);
  });
});
