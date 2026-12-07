import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import { PLATE_ART, PLATE_OVERLAY, plateBox } from '../src/missions/plateArt';

const svg = (name: string) =>
  readFileSync(new URL(`../src/missions/plates/${name}.svg`, import.meta.url), 'utf-8');

describe('painted Demo Day plates', () => {
  it('has a picture for every plate and bank stage, at the aspect of its viewBox', () => {
    for (const [name, key] of Object.entries(PLATE_ART)) {
      const plate = name.startsWith('bank-') ? 'bank' : name;
      const [w, h] = plateBox(svg(plate));
      const { width, height } = ART2D[key];
      // 720 px wide, the levada scale; the bank's 720x229 is 0.1 % off its 340x108 box.
      expect(width).toBe(720);
      expect(Math.abs(width / height / (w / h) - 1)).toBeLessThan(0.002);
      expect(art2dUrl(key, '/')).toMatch(/^\/assets\/art2d\/missions\/plates\//);
    }
    const stages = [...svg('bank').matchAll(/data-stage="(\w+)"/g)].map((m) => m[1]);
    expect(stages.map((s) => `bank-${s}`).sort()).toEqual(
      Object.keys(PLATE_ART).filter((k) => k.startsWith('bank-')).sort(),
    );
  });

  it('keeps the moving parts as an overlay over the picture', () => {
    const marked = (markup: string) => markup.match(/data-overlay=""/g)?.length ?? 0;
    expect(svg('lido')).toContain('data-ball=""');
    // The ball's return path and the open corner stay code; the table is painted.
    expect(marked(svg('lido'))).toBe(2);
    expect(svg('pool')).toMatch(/data-line=""[\s\S]*data-ball=""/);
    const harbour = svg('harbour');
    expect(harbour).toContain('data-markers=""');
    expect(harbour).toContain('class="mission-stream"');
    // The deck monitor moves into the overlay.
    expect(harbour).toMatch(/<g data-overlay="" class="mission-monitor">\s*<path d="M139 92h22/);
    for (const selector of PLATE_OVERLAY.split(',')) expect(selector.length).toBeGreaterThan(2);
  });

  it('sets the buoy markers on the three plain water spots of the harbour picture', () => {
    const scale = ART2D[PLATE_ART.harbour].width / plateBox(svg('harbour'))[0];
    const markers = [...svg('harbour').matchAll(/translate\((\d+) (\d+)\)"><circle/g)].map(
      (m) => [Number(m[1]) * scale, Number(m[2]) * scale],
    );
    const spots = [[115, 115], [355, 91], [600, 67]];
    expect(markers).toHaveLength(3);
    for (const [i, [x, y]] of markers.entries()) {
      expect(Math.hypot(x - spots[i][0], y - spots[i][1])).toBeLessThan(6);
    }
  });
});

describe('barbecue invitation card', () => {
  it('writes between the grill doodle and the ring and stamps the wax inside the ring', async () => {
    const { INVITE_ART, INVITE_SPOTS, INVITE_WAX } = await import('../src/missions/invite');
    const card = ART2D[INVITE_ART];
    expect([card.width, card.height]).toEqual([...INVITE_SPOTS.size]);
    expect(card.alpha).toBe(true);
    expect(ART2D[INVITE_WAX].alpha).toBe(true);
    const { ring, wax, words } = INVITE_SPOTS;
    // The grill and its smoke end at x 151; the ring starts at x 468.
    expect(words[0]).toBeGreaterThan(151);
    expect(words[1]).toBeLessThan(ring.x - ring.diameter / 2);
    expect(wax).toBeLessThan(ring.diameter);
    expect(ring.x + ring.diameter / 2).toBeLessThan(card.width);
    expect(ring.y + ring.diameter / 2).toBeLessThan(card.height);
  });

  it('sets the title in two lines on the card and keeps a checked tag on one line', () => {
    const css = readFileSync(new URL('../src/missions/missions.css', import.meta.url), 'utf-8');
    const games = readFileSync(new URL('../src/missions/games.ts', import.meta.url), 'utf-8');
    // The plain fallback reads "Signed invitation · Friday barbecue"; the card drops the dot.
    expect(games).toContain(
      "node('span', 'Signed invitation'), dot, node('span', 'Friday barbecue')",
    );
    expect(css).toContain('.mission-invite.is-painted .mission-invite-dot { display: none; }');
    expect(css).toMatch(/\.mission-invite\.is-painted \.mission-guests span \{[^}]*white-space: nowrap;/);
  });

  it('keeps a checked tag on one line in the plain fallback too', () => {
    const css = readFileSync(new URL('../src/missions/missions.css', import.meta.url), 'utf-8');
    // The base rule, not only the painted card, sets the check beside the name.
    expect(css).toMatch(/\n\.mission-guests span \{[^}]*display: inline-flex;[^}]*align-items: center;/);
    expect(css).toMatch(/\n\.mission-guests svg \{[^}]*width: 1em;[^}]*height: 1em;/);
  });
});
