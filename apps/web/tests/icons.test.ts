import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLLECTIBLES } from '../src/collectibles/data';
import { controlGroups } from '../src/ui/controls';
import { creditSections, parseCredits } from '../src/ui/credits';
import { ICON_NAMES, type IconName, iconSource, iconSvg, isIconName } from '../src/ui/icons';
import { phoneAppIcon } from '../src/ui/phoneAppIcons';
import { ICON_DATA } from '../src/ui/icons.data';
import * as SLOTS from '../src/ui/iconSlots';
import { KEY_ICONS, MENU_TABS } from '../src/ui/menu';

const WEB = join(import.meta.dirname, '..');

interface Manifest {
  libraries: Record<string, { title: string; version: string; license: string; source: string }>;
  own: { folder: string };
  icons: Record<string, { lib: string; src: string }>;
  favicon: { lib: string; src: string };
}

/** Phosphor marks outside the tech stack: filled glyphs Lucide lacks (ORDERS-b3.md, -b4.md). */
const PHOSPHOR_MARKS = new Set([
  'ping-pong',
  'compass',
  'cabin-exit-run',
  'cabin-exit-door',
  'cabin-wc',
  'cabin-belt',
  'cabin-no-smoking',
]);

const manifest = JSON.parse(
  readFileSync(join(WEB, 'src/ui/icons.manifest.json'), 'utf8'),
) as Manifest;

/** Every TypeScript file under a folder. */
function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

/** Icon names the code asks for by literal: icon('x'), iconSvg('x'), iconButton('x'). */
function askedInCode(): Map<string, string> {
  const asked = new Map<string, string>();
  const call = /\b(?:icon|iconSvg|iconButton)\(\s*(?:\w+ \? )?'([a-z0-9-]+)'(?: : '([a-z0-9-]+)')?/g;
  for (const file of sources(join(WEB, 'src'))) {
    for (const match of readFileSync(file, 'utf8').matchAll(call)) {
      asked.set(match[1], file);
      if (match[2]) asked.set(match[2], file);
    }
  }
  return asked;
}

describe('icon registry', () => {
  it('has every icon the interface asks for', () => {
    const asked = askedInCode();
    for (const group of controlGroups()) asked.set(group.icon, 'controlGroups');
    for (const name of Object.values(KEY_ICONS)) asked.set(name, 'KEY_ICONS');
    for (const item of COLLECTIBLES) asked.set(item.icon, `collectible ${item.id}`);
    expect(asked.size).toBeGreaterThan(20);
    const missing = [...asked].filter(([name]) => !isIconName(name));
    expect(missing).toEqual([]);
  });

  it('gives every labelled phone app a distinct decorative mark', () => {
    const marks = MENU_TABS.map(({ id, label }) => {
      expect(label.trim()).not.toBe('');
      const mark = phoneAppIcon(id);
      expect(mark).toContain('aria-hidden="true" focusable="false"');
      expect(mark).toContain('viewBox="0 0 40 40"');
      return mark.slice(mark.indexOf('><') + 1);
    });
    expect(new Set(marks).size).toBe(MENU_TABS.length);
  });

  it('carries no icon nobody asks for', () => {
    const code = sources(join(WEB, 'src'))
      .filter((file) => !file.endsWith('icons.data.ts'))
      .map((file) => readFileSync(file, 'utf8'))
      .join(' ');
    expect(ICON_NAMES.filter((name) => !code.includes(`'${name}'`))).toEqual([]);
  });

  it('gives every collectible its own pictogram', () => {
    const icons = COLLECTIBLES.map((item) => item.icon);
    expect(icons.every(isIconName)).toBe(true);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('never falls back in silence: an unknown name throws', () => {
    expect(() => iconSvg('no-such-icon' as IconName)).toThrow(/Unknown icon "no-such-icon"/);
    expect(isIconName('toString')).toBe(false);
    expect(isIconName(undefined)).toBe(false);
  });

  it('draws in the current colour and at a token size', () => {
    for (const name of ICON_NAMES) {
      const svg = iconSvg(name);
      expect(svg).toMatch(/^<svg class="ui-icon is-m ui-icon-(lucide|phosphor|own)" /);
      expect(svg).toContain('currentColor');
      expect(svg).toContain('aria-hidden="true"');
      const body = iconSource(name).body;
      expect(body.length).toBeGreaterThan(10);
      // No colour of its own, no script, nothing loaded from elsewhere.
      expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|url\(|href|<script|style=/i);
      const paints = [...body.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((match) => match[1]);
      expect(paints.filter((paint) => paint !== 'none' && paint !== 'currentColor')).toEqual([]);
    }
    expect(iconSvg('menu', { size: 'l', lead: true })).toContain(
      'class="ui-icon is-l ui-icon-lucide is-lead"',
    );
  });

  it('matches the manifest it is built from', () => {
    expect(Object.keys(ICON_DATA)).toEqual(Object.keys(manifest.icons));
    for (const [name, entry] of Object.entries(manifest.icons)) {
      const data = iconSource(name as IconName);
      expect({ lib: data.lib, src: data.src }).toEqual({ lib: entry.lib, src: entry.src });
    }
  });

  it('stays small: only the used icons are in the bundle', () => {
    const bytes = ICON_NAMES.reduce((sum, name) => sum + iconSource(name).body.length, 0);
    // The five Phosphor cabin signs of batch 4 add about 3.3 KB.
    expect(bytes).toBeLessThan(20_000);
  });

  it('uses one family for the interface and one for the tech stack pictograms', () => {
    const libs = new Set(ICON_NAMES.map((name) => iconSource(name).lib));
    expect([...libs].sort()).toEqual(['lucide', 'own', 'phosphor']);
    for (const name of ICON_NAMES) {
      const lib = iconSource(name).lib;
      if (lib === 'own') continue;
      const filled = name.startsWith('tech-') || PHOSPHOR_MARKS.has(name);
      expect(lib, name).toBe(filled ? 'phosphor' : 'lucide');
    }
  });

  it('builds own icons from the committed SVG on the Lucide grid', () => {
    const own = ICON_NAMES.filter((name) => iconSource(name).lib === 'own');
    expect(own).toEqual(['parrot']);
    for (const name of own) {
      const path = join(WEB, manifest.own.folder, `${iconSource(name).src}.svg`);
      const file = readFileSync(path, 'utf8');
      expect(file).toContain('viewBox="0 0 24 24" fill="none" stroke="currentColor"');
      const body = iconSource(name).body;
      expect(body).not.toMatch(/\b(?:fill|stroke|stroke-width)="/);
      for (const shape of body.matchAll(/ d="([^"]+)"/g)) {
        expect(file.replace(/\s+/g, ' ')).toContain(shape[1]);
      }
    }
  });

  it('fills every slot of the interface from the registry', () => {
    const named = Object.values(SLOTS).flatMap((slot) =>
      typeof slot === 'string' ? [slot] : Object.values(slot),
    );
    expect(named.length).toBeGreaterThan(50);
    expect(named.filter((name) => !isIconName(name))).toEqual([]);
    // The U-turn is undo-2 turned a quarter so its head points down.
    expect(iconSource('u-turn').body).toMatch(/^<g transform="rotate\(-90 12 12\)">/);
  });
});

describe('icon credits', () => {
  const credits = parseCredits(
    JSON.parse(readFileSync(join(WEB, 'public/credits.json'), 'utf8')),
  );
  const entries = (credits?.assets ?? []).filter((asset) => asset.kind === 'icons');

  it('credits every library of the registry, with its licence and the icons taken', () => {
    // Own icons are the project's own art under its licence, so they need no library credit.
    const used = new Set<string>([
      ...ICON_NAMES.map((name) => iconSource(name).lib).filter((lib) => lib !== 'own'),
      manifest.favicon.lib,
    ]);
    expect([...used].sort()).toEqual(Object.keys(manifest.libraries).sort());
    for (const lib of used) {
      const info = manifest.libraries[lib];
      const entry = entries.find((asset) => asset.title === `${info.title} ${info.version}`);
      expect(entry, `credits.json lacks ${info.title}`).toBeDefined();
      expect(entry?.license).toBe(info.license);
      expect(entry?.license_url).toMatch(/^https:\/\/github\.com\/.+\/LICENSE$/);
      expect(entry?.source).toBe(info.source);
      const drawn = [...Object.values(manifest.icons), manifest.favicon].filter(
        (icon) => icon.lib === lib,
      );
      for (const icon of drawn) expect(entry?.changes).toContain(icon.src);
    }
    expect(entries).toHaveLength(used.size);
  });

  it('shows the libraries under their own heading on the credits page', () => {
    expect(credits).not.toBeNull();
    if (!credits) return;
    const section = creditSections(credits).find((entry) => entry.heading === 'Icons');
    expect(section?.lines.map((line) => line.license).sort()).toEqual(['ISC', 'MIT']);
    expect(section?.lines.every((line) => line.titleUrl && line.licenseUrl)).toBe(true);
  });

  it('ships the licence texts', () => {
    const text = readFileSync(join(WEB, 'public/licenses/icons.txt'), 'utf8');
    for (const info of Object.values(manifest.libraries)) {
      expect(text).toContain(`${info.title} ${info.version}`);
    }
    expect(text).toContain('ISC License');
    expect(text).toContain('MIT License');
    expect(text).toContain('Cole Bemis');
  });

  it('links the favicon', () => {
    expect(readFileSync(join(WEB, 'index.html'), 'utf8')).toContain('href="./favicon.svg"');
    expect(readFileSync(join(WEB, 'public/favicon.svg'), 'utf8')).toContain('<svg ');
  });
});
