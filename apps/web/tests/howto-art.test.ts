import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { HOWTO_ART } from '../src/ui/howto';
import { diagramSvg } from '../src/ui/howto-diagrams';
import { HOWTO, HOWTO_IDS } from '../src/ui/howto.data';

const css = readFileSync(new URL('../src/ui/howto.css', import.meta.url), 'utf-8').replace(
  /\r\n/g,
  '\n',
);
const view = readFileSync(new URL('../src/ui/howto.ts', import.meta.url), 'utf-8');

const PAINTED = [
  'levada', 'pingpong', 'lockin', 'decline', 'seal', 'catch', 'convince', 'mesh', 'bench',
];

/** Where a card's still lives below art2d/howto when it is not named after the card. */
const FILE: Record<string, string> = { mesh: 'firstlight' };

describe('how-to stills under the loops', () => {
  it('paints every card from the asset base: batch 2, First Light and Bench Day', () => {
    expect(Object.keys(HOWTO_ART).sort()).toEqual([...PAINTED].sort());
    for (const id of PAINTED) {
      const key = HOWTO_ART[id as keyof typeof HOWTO_ART]!;
      expect(art2dUrl(key, '/')).toBe(`/assets/art2d/howto/${FILE[id] ?? id}.webp`);
    }
    for (const id of HOWTO_IDS) if (!PAINTED.includes(id)) expect(HOWTO_ART[id]).toBeUndefined();
  });

  it('has the shape of the loop, so cover never crops or stretches it', () => {
    const svg = diagramSvg('levada', HOWTO.levada.diagram);
    const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)!;
    const [w, h] = [Number(box[1]), Number(box[2])];
    for (const key of Object.values(HOWTO_ART)) {
      const file = ART2D[key];
      expect(file.width * h).toBe(file.height * w);
    }
    expect(css).toMatch(/\.howto-stage \{\s+aspect-ratio: 240 \/ 112;/);
    expect(css).toMatch(/var\(--howto-art\) center \/ cover no-repeat;/);
  });

  it('keeps the loop on top of a dimmed still, and the plain panel without it', () => {
    // The still is the stage's background: the loop's SVG is the stage's content above it.
    expect(view).toContain("stage.innerHTML = diagramSvg(id, entry.diagram);");
    expect(view).toContain("stage.classList.add('has-art');");
    expect(css).toMatch(/\.howto-stage\.has-art \{\s+background:\s+linear-gradient\(rgb\(8 10 14 \/ 42%\)/);
  });
});

describe('card layout', () => {
  it('stacks the stage under the steps when the card itself is narrow, as in the phone', () => {
    // A container query on the body, not the viewport: the phone's Games tab is narrow on desktop.
    expect(css).toMatch(/\.howto-body \{\s+container-type: inline-size;/);
    expect(css).toMatch(/@container \(width < 560px\) \{\s+\.howto-row \{\s+grid-template-columns: 1fr;/);
    expect(css).toMatch(/\.howto-row > \* \{\s+min-width: 0;/);
  });
});
