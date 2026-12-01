import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ART2D, art2dUrl } from '../src/art2d';
import {
  BACK_SIZE,
  FRONT_EDGE,
  FRONT_ROW,
  GENTLEMAN_BOX,
  greyGentleman,
  KEY_PLATE_ICON,
  SHADRACH_BOX,
  SPOTS,
  shadrachFigure,
  stageSvg,
  svgDefs,
  type WallModel,
  wallSvg,
} from '../src/lockin/art';
import { type ItemId, type Wall, WALL_ORDER } from '../src/lockin/engine';
import {
  CROWD_ART,
  CSS_ART,
  stampFrame,
  DRAWN_ART,
  FIGURE_ART,
  ICON_ART,
  ITEM_ART,
  itemGlyph,
  OBJECT_ART,
  PLATE_ART,
  setPicture,
} from '../src/lockin/pictures';
import { ICONS } from '../src/lockin/rooms/w1';
import { ITEM_GLYPH, itemIcon } from '../src/lockin/view';

const src = (file: string): string =>
  readFileSync(new URL(`../src/lockin/${file}`, import.meta.url), 'utf-8');

/** The room at the start: grey, all notes on the board, lamps off, printer loaded, rope up. */
const MODEL: WallModel = {
  icons: ICONS,
  lamps: [false, false, false],
  board: ['m', 'b', 'c', 'd'],
  boxOpen: false,
  ropeDown: false,
  printerFull: true,
  glassOpen: false,
  shadrachPage: false,
  clock: '00:59:00',
  patterns: { you: '0123', brainorb: '4567', shadrach: '0246', captain: '1357' },
};

afterEach(() => {
  for (const key of DRAWN_ART) setPicture(key, null);
});

/** Pretend these object pictures have loaded, at /<name>.webp. */
function loadObjects(...names: (keyof typeof OBJECT_ART)[]): void {
  for (const name of names) setPicture(OBJECT_ART[name], `/${name}.webp`);
}

/** The `<image>` of an object picture in svg: x, y, width, height. */
function imageBox(svg: string, name: string): number[] {
  const num = '([\\d.-]+)';
  const m = new RegExp(
    `<image href="/${name}\\.webp" x="${num}" y="${num}" width="${num}" height="${num}"`,
  ).exec(svg);
  expect(m, name).not.toBeNull();
  return (m ?? []).slice(1).map(Number);
}

/** The hotspot group of id in svg. */
function hotspot(svg: string, id: string): string {
  const start = svg.indexOf(`data-hot="${id}"`);
  expect(start, id).toBeGreaterThan(0);
  const next = svg.indexOf('data-hot=', start + 1);
  return svg.slice(start, next < 0 ? undefined : next);
}

describe('lock-in pictures from the asset base', () => {
  it('asks for Shadrach, the gentleman, the title and the stamp', () => {
    expect(art2dUrl(FIGURE_ART.shadrach, '/')).toBe('/assets/art2d/lockin/shadrach.webp');
    expect(art2dUrl(FIGURE_ART.gentleman, '/')).toBe('/assets/art2d/lockin/grey-gentleman.webp');
    expect(art2dUrl(CSS_ART.title, '/')).toBe('/assets/art2d/lockin/title.webp');
    expect(art2dUrl(CSS_ART.stamp, '/')).toBe('/assets/art2d/ui/stamp.webp');
  });

  it('maps the items in hand to the item pictures; the real rule card keeps its glyph', () => {
    const items: [ItemId, string][] = [
      ['fob', 'fob'],
      ['slip', 'slip'],
      ['note-m', 'note'],
      ['note-d', 'note'],
      ['printed', 'printed-note'],
      ['shadrach-page', 'page'],
    ];
    for (const [item, variant] of items) {
      const key = ITEM_ART[itemGlyph(item)];
      expect(key && art2dUrl(key, '/'), item).toBe(`/assets/art2d/lockin/items/${variant}.webp`);
    }
    // The delivered card is a grey bank card; grey means the bank in this room.
    expect(ITEM_ART['real-card']).toBeNull();
    expect(itemIcon('real-card')).toContain(ITEM_GLYPH['real-card']);
  });

  it('keeps the code glyph until an item picture loads', () => {
    expect(itemIcon('note-b')).toContain(ITEM_GLYPH.note);
    expect(itemIcon('note-b')).toMatch(/^<svg class="li-icon"/);
    setPicture(ITEM_ART.note, '/n.webp');
    expect(itemIcon('note-b')).toBe(
      '<img class="li-icon" src="/n.webp" width="34" height="34" alt="">',
    );
    expect(itemIcon('fob')).toContain(ITEM_GLYPH.fob);
  });

  it('stands Shadrach on the floor in code shapes, then in his picture at its own aspect', () => {
    expect(shadrachFigure(1430, 715)).not.toContain('<image');
    setPicture(FIGURE_ART.shadrach, '/s.webp');
    const art = shadrachFigure(1430, 715);
    expect(art).toContain('href="/s.webp"');
    const pic = ART2D['lockin-shadrach'];
    expect(SHADRACH_BOX.width / SHADRACH_BOX.height).toBeCloseTo(pic.width / pic.height, 3);
    expect(art).toContain(`y="${715 - SHADRACH_BOX.feet}" width="240" height="396"`);
    // Feet on the floor: the south wall stands him below the floor line (y 700).
    const feet = Number(/shadrachFigure\(\d+, (\d+)\)/.exec(src('art.ts'))?.[1]);
    expect(feet).toBeGreaterThan(700);
  });

  it('draws the gentleman in grey shapes until his picture loads, at its own aspect', () => {
    expect(greyGentleman(1500, 510)).toContain('<circle');
    setPicture(FIGURE_ART.gentleman, '/g.webp');
    expect(greyGentleman(1500, 510)).toContain('href="/g.webp"');
    const pic = ART2D['lockin-grey-gentleman'];
    expect(GENTLEMAN_BOX.width / GENTLEMAN_BOX.height).toBeCloseTo(pic.width / pic.height, 3);
    // He stays inside the grey grade of the bank's desk.
    expect(src('art.ts')).toMatch(/const desk =[^;]*greyGentleman\(/);
    expect(src('art.ts')).toContain('<g class="li-grey">${desk}');
  });

  it('keeps the stamp frame at its aspect, tinted by a mask, and covers the title', () => {
    const css = src('lockin.css');
    const stamp = ART2D['ui-stamp'];
    expect(css).toContain(`aspect-ratio: ${stamp.width} / ${stamp.height};`);
    expect(css).toContain('mask: var(--li-stamp-art) center / contain no-repeat;');
    expect(css).toContain('var(--li-title-art) center / cover no-repeat');
  });

  it('takes the long stamp frame for long words, at the scale of the short frame', () => {
    expect(stampFrame('SMOOTH')).toBe('short');
    expect(stampFrame('WOBBLY')).toBe('short');
    expect(stampFrame('GLORIOUS FAILURE')).toBe('long');
    expect(art2dUrl(CSS_ART['stamp-long'], '/')).toBe('/assets/art2d/ui/stamp-long.webp');
    const short = ART2D['ui-stamp'];
    const long = ART2D['ui-stamp-long'];
    const css = src('lockin.css');
    expect(css).toContain(`aspect-ratio: ${long.width} / ${long.height};`);
    // Same height in the picture and on screen: only the length grows, the edge stays.
    expect(long.height).toBe(short.height);
    const width = (rule: RegExp) => Number(rule.exec(css)![1]);
    const shortEm = width(/\.li-stamp-art \.li-stamp,[\s\S]*?width: ([\d.]+)em;/);
    const longEm = width(/\[data-frame='long'\] \{\s*width: ([\d.]+)em;/);
    expect(longEm / shortEm).toBeCloseTo(long.width / short.width, 5);
    expect(src('view.ts')).toContain('data-frame="${stampFrame(result.lines[0].text)}"');
  });

  it('paints each wall and the stage on its backplate once it loads, the shell until then', () => {
    for (const [name, key] of Object.entries(PLATE_ART)) {
      const pic = ART2D[key];
      expect([pic.width, pic.height, pic.alpha], name).toEqual([1600, 900, false]);
    }
    const draw = (wall: Wall | 'stage'): string =>
      wall === 'stage' ? stageSvg('') : wallSvg(wall, MODEL);
    for (const wall of [...WALL_ORDER, 'stage'] as const) {
      expect(draw(wall), wall).toContain('fill="url(#li-floor)"');
      setPicture(PLATE_ART[wall], `/${wall}.webp`);
      const svg = draw(wall);
      expect(svg, wall).toContain(`<image href="/${wall}.webp" width="1600" height="900"/>`);
      expect(svg, wall).not.toContain('fill="url(#li-floor)"');
    }
    // The game still writes the banner and fills the screen on the stage picture.
    expect(stageSvg('')).toContain('TALKS · DEMO DAY · FRIDAY BBQ');
    expect(stageSvg('')).toContain('<foreignObject x="440" y="230" width="720" height="320">');
  });

  it('keeps every object spot in the frame; furniture stands on the floor below y 700', () => {
    const furniture = new Set([
      'machine',
      'cart',
      'drawer',
      'door',
      'glass',
      'mushrooms',
      'node-desk',
      'oldnet',
      'cat',
      'box-you',
      'box-brainorb',
      'book',
      'press',
      'desk',
    ]);
    for (const [name, spot] of Object.entries(SPOTS)) {
      expect(spot.cx - spot.w / 2, name).toBeGreaterThanOrEqual(0);
      expect(spot.cx + spot.w / 2, name).toBeLessThanOrEqual(1600);
      expect(spot.bottom, name).toBeLessThanOrEqual(900);
      if (furniture.has(name)) expect(spot.bottom, name).toBeGreaterThan(700);
      else expect(spot.bottom, name).toBeLessThan(700);
    }
  });

  it('puts the north objects in their pictures, with lamps, labels and digits on top', () => {
    const before = wallSvg('north', MODEL);
    expect(hotspot(before, 'machine')).toContain('fill="url(#li-dots)"');
    loadObjects('clock', 'machine', 'cart-up', 'cart-down');
    const svg = wallSvg('north', { ...MODEL, lamps: [true, false, false] });
    const machine = hotspot(svg, 'machine');
    expect(machine).not.toContain('fill="url(#li-dots)"');
    // Three lamps in the sockets, the first lit, every label still written by the game.
    expect(machine.match(/<circle [^>]*fill="#43c463"/g)).toHaveLength(1);
    expect(machine.match(/<circle [^>]*fill="#7d7d7d"/g)).toHaveLength(2);
    for (const label of ['KEY · LEDGER · COINS', 'SLIP SLOT', 'RULE CARD']) {
      expect(machine).toContain(`>${label}</text>`);
    }
    const [x, y, w, h] = imageBox(machine, 'machine');
    const pic = ART2D[OBJECT_ART.machine];
    expect(w / h).toBeCloseTo(pic.width / pic.height, 2);
    expect([x + w / 2, y + h]).toEqual([SPOTS.machine.cx, SPOTS.machine.bottom]);
    // Baselines as fractions of the picture: the first label (micro, caps about 9.5 high)
    // between the sockets (bottom 0.408) and the rule-card plate (top 0.433), the slot labels
    // between the plates (0.51) and the rail.
    const v = (label: string): number =>
      (Number(new RegExp(`y="([\\d.]+)"[^>]*>${label}</text>`).exec(machine)?.[1]) - y) / h;
    expect(v('KEY · LEDGER · COINS') - 9.5 / h).toBeGreaterThan(0.408);
    expect(v('KEY · LEDGER · COINS')).toBeLessThan(0.433);
    expect(machine).toMatch(/class="li-svg-micro"[^>]*>KEY · LEDGER · COINS</);
    for (const label of ['SLIP SLOT', 'RULE CARD']) {
      expect(v(label), label).toBeGreaterThan(0.525);
      expect(v(label), label).toBeLessThan(0.535);
    }
    expect(hotspot(svg, 'clock')).toContain('class="li-svg-digits li-clock-text"');
    expect(hotspot(svg, 'clock')).toContain('>00:59:00</text>');
    // The label sits inside the dark face (0.42 to 0.74 of the picture), not on its bezel.
    const clock = hotspot(svg, 'clock');
    const [, cy, , ch] = imageBox(clock, 'clock');
    const label = /y="([\d.]+)" class="(li-svg-\w+)"[^>]*>DEMO DAY IN</.exec(clock);
    expect(label?.[2]).toBe('li-svg-micro');
    expect((Number(label?.[1]) - cy) / ch).toBeGreaterThan(0.5);
    expect((Number(label?.[1]) - cy) / ch).toBeLessThan(0.55);
    // The bank's clock stays grey; the digits run outside the grey group, in red.
    const grey = clock.slice(clock.indexOf('<g class="li-grey">'), clock.indexOf('</g>'));
    expect(grey).toContain('href="/clock.webp"');
    expect(grey).toContain('>DEMO DAY IN</text>');
    expect(grey).not.toContain('li-clock-text');
    expect(clock).toContain('style="fill:#ff6b3d">00:59:00</text>');
    // The code clock before its picture loads is grey as well.
    expect(hotspot(before, 'clock')).toMatch(/^[^]*<g class="li-grey"><rect [^]*DEMO DAY IN/);
    // The cart picture follows the rope; the bank's tag goes with it.
    expect(hotspot(svg, 'cart')).toContain('href="/cart-up.webp"');
    expect(hotspot(svg, 'cart')).toContain('>TSB</text>');
    const down = hotspot(wallSvg('north', { ...MODEL, ropeDown: true }), 'cart');
    expect(down).toContain('href="/cart-down.webp"');
    expect(down).not.toContain('>TSB</text>');
    expect(down).toContain('>DEMO</text>');
  });

  it('pins the notes on the board picture and stands Franchovy at the grill in the door', () => {
    loadObjects('board', 'note', 'checker', 'drawer', 'door');
    const svg = wallSvg('east', { ...MODEL, board: ['b', 'd'] });
    const board = hotspot(svg, 'board');
    expect(board.match(/href="\/note\.webp"/g)).toHaveLength(2);
    expect(board).toContain('>B</text>');
    expect(board).not.toContain('>M</text>');
    expect(hotspot(svg, 'checker')).toContain('style="fill:#43c463">VERIFY</text>');
    // Until the grill picture loads, the code grill stands in the doorway.
    expect(hotspot(svg, 'door')).toContain('translate(-1470 -642)');
    loadObjects('grill');
    const door = hotspot(wallSvg('east', MODEL), 'door');
    expect(door).toContain('href="/grill.webp"');
    expect(door).not.toContain('translate(-1470 -642)');
    expect(door).toContain('>PIZZA AT 9</text>');
  });

  it('puts the south objects in their pictures; prints, labels and LEDs stay on top', () => {
    loadObjects('glass-closed', 'glass-open', 'node-desk', 'mushrooms', 'oldnet', 'cat', 'keywall');
    const svg = wallSvg('south', MODEL);
    expect(hotspot(svg, 'glass')).toContain('href="/glass-closed.webp"');
    expect(hotspot(svg, 'glass')).toContain('>_ _</text>');
    const open = hotspot(wallSvg('south', { ...MODEL, glassOpen: true }), 'glass');
    expect(open).toContain('href="/glass-open.webp"');
    expect(open).toContain('>OPEN</text>');
    // BitBlitBoi stands behind his desk picture; the mushrooms' sensors blink.
    const node = hotspot(svg, 'node-bitblitboi');
    expect(node.indexOf('bitblitboi')).toBeLessThan(node.indexOf('href="/node-desk.webp"'));
    expect(node).toContain('>NODE</text>');
    expect(node.match(/class="li-blink"/g)).toHaveLength(3);
    expect(hotspot(svg, 'node-shadrach')).toContain('>OLD NET</text>');
    expect(hotspot(svg, 'cat').match(/class="li-blink"/g)).toHaveLength(3);
    const keywall = hotspot(svg, 'keywall');
    for (const who of ['YOU', 'BRAINORB', 'SHADRACH', 'CAPTAIN']) {
      expect(keywall).toContain(`>${who}</text>`);
    }
    expect(keywall.match(/<use href="#li-i-/g)).toHaveLength(16);
    // "SHADRACH" is about 70 wide in the micro class: its print starts with room to spare.
    const plate = /<text x="([\d.]+)"[^>]*>SHADRACH<\/text><use [^>]*x="([\d.]+)"/.exec(keywall);
    expect(Number(plate?.[2]) - Number(plate?.[1])).toBeGreaterThanOrEqual(80);
    expect(keywall).toContain(`width="${KEY_PLATE_ICON}" height="${KEY_PLATE_ICON}"`);
  });

  it('puts the west objects and the grey bank in their pictures', () => {
    loadObjects('box-closed', 'box-open', 'book', 'press', 'desk', 'printer-full', 'key');
    loadObjects('printer-empty', 'recovery', 'ticket', 'card');
    const svg = wallSvg('west', { ...MODEL, boxOpen: true, printerFull: false });
    // Your box opens, BrainOrb's stays shut; both prints sit on the brass plates.
    expect(hotspot(svg, 'box-you')).toContain('href="/box-open.webp"');
    expect(hotspot(svg, 'box-brainorb')).toContain('href="/box-closed.webp"');
    expect(hotspot(svg, 'box-you').match(/<use href="#li-i-/g)).toHaveLength(4);
    expect(hotspot(svg, 'printer')).toContain('href="/printer-empty.webp"');
    expect(hotspot(wallSvg('west', MODEL), 'printer')).toContain('href="/printer-full.webp"');
    for (const text of ['24 WORDS?', '9999', 'TSB · FINISH'])
      expect(svg).toContain(`>${text}</text>`);
    // The paper sign is wider than "24 WORDS?" in the micro class (about 77).
    const sign = /<rect [^>]*width="(\d+)" height="20" fill="#f4f4f4"/.exec(
      hotspot(svg, 'recovery'),
    );
    expect(Number(sign?.[1])).toBeGreaterThanOrEqual(90);
    // Everything of the bank stays in the grey group, the gentleman behind his counter.
    const grey = svg.slice(svg.indexOf('<g class="li-grey">'));
    for (const name of ['desk', 'printer-empty', 'recovery', 'key', 'ticket', 'card']) {
      expect(grey, name).toContain(`href="/${name}.webp"`);
    }
    setPicture(FIGURE_ART.gentleman, '/g.webp');
    const bank = wallSvg('west', MODEL);
    expect(bank.indexOf('href="/g.webp"')).toBeLessThan(bank.indexOf('href="/desk.webp"'));
  });

  it('draws every print icon as its ink silhouette once it loads', () => {
    expect(Object.keys(ICON_ART).sort()).toEqual([...ICONS].sort());
    expect(svgDefs()).toContain('<symbol id="li-i-fish" viewBox="0 0 40 40"><g ');
    setPicture(ICON_ART.fish, '/fish.webp');
    const defs = svgDefs();
    const fish = '<image href="/fish.webp" width="40" height="40"/>';
    expect(defs).toContain(`<symbol id="li-i-fish" viewBox="0 0 40 40">${fish}`);
    // The others keep their code drawing until their own picture arrives.
    expect(defs).toContain('<symbol id="li-i-star" viewBox="0 0 40 40"><g ');
  });

  it('seats the audience picture and the four flatmate backs on stage', () => {
    const count = (svg: string, re: RegExp): number => svg.match(re)?.length ?? 0;
    // No art: 21 flat silhouettes.
    expect(count(stageSvg(''), /<circle /g)).toBe(21);
    // Without the audience picture, every seat takes a back: crew backs and the flatmates.
    for (const [name, key] of Object.entries(CROWD_ART)) setPicture(key, `/${name}.webp`);
    setPicture(CROWD_ART.audience, null);
    const seats = stageSvg('');
    expect(count(seats, /<circle /g)).toBe(0);
    expect(count(seats, /href="\/crew-\d\.webp"/g)).toBe(17);
    expect(count(seats, /mask="url\(#li-back-fade\)"/g)).toBe(21);
    // With it, the picture seats the cohort and the flatmates sit in its front row, over the
    // painted people: whole, no fade, their cut edge on the picture's own.
    setPicture(CROWD_ART.audience, '/audience.webp');
    const svg = stageSvg('');
    expect(svg).toContain('<image href="/audience.webp" x="0" y="533" width="1600" height="367"/>');
    expect(count(svg, /href="\/crew-/g)).toBe(0);
    expect(count(svg, /mask="url\(#li-back-fade\)"/g)).toBe(0);
    expect(FRONT_ROW.map(([name]) => name).sort()).toEqual(
      ['bitblitboi', 'brainorb', 'franchovy', 'shadrach'].sort(),
    );
    for (const [name, x] of FRONT_ROW) {
      const [bx, by, bw, bh] = imageBox(svg, name);
      expect(bx + bw / 2, name).toBeCloseTo(x, 0);
      expect(by + FRONT_EDGE.back * bh, name).toBeCloseTo(FRONT_EDGE.y, 0);
      expect(bx, name).toBeGreaterThanOrEqual(0);
      expect(bx + bw, name).toBeLessThanOrEqual(1600);
      expect(svg.indexOf('/audience.webp')).toBeLessThan(svg.indexOf(`/${name}.webp`));
    }
    // The audience picture's own cut edge is 14 above the stage bottom.
    expect(FRONT_EDGE.y).toBe(900 - 14);
    const pic = ART2D[CROWD_ART.brainorb];
    expect(BACK_SIZE.width / BACK_SIZE.height).toBeCloseTo(pic.width / pic.height, 3);
  });

  it('no longer bundles the old half-length Shadrach sprite', () => {
    expect(existsSync(new URL('../src/lockin/sprites/shadrach.webp', import.meta.url))).toBe(false);
    expect(src('art.ts')).not.toContain('sprites/shadrach');
  });
});
