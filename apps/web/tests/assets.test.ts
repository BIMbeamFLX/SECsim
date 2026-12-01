import { describe, expect, it } from 'vitest';
import { art2dUrl, cssUrl } from '../src/art2d';
import {
  absoluteBase,
  ASSET_BASE,
  BUILDER_FILE,
  resolveAssetBase,
  ROSTER_DIR,
} from '../src/assets';

describe('asset base', () => {
  it('falls back to the app base when nothing is configured', () => {
    expect(resolveAssetBase(undefined, './')).toBe('./');
    expect(resolveAssetBase('', '/game/')).toBe('/game/');
    expect(resolveAssetBase('   ', '/game/')).toBe('/game/');
    expect(resolveAssetBase(undefined, '')).toBe('./');
  });

  it('takes a configured server and always ends with a slash', () => {
    expect(resolveAssetBase('https://cdn.example.org/secsim', './')).toBe(
      'https://cdn.example.org/secsim/',
    );
    expect(resolveAssetBase(' https://cdn.example.org/v3/ ', './')).toBe(
      'https://cdn.example.org/v3/',
    );
  });

  it('is the app base in tests and keeps figures below assets/', () => {
    expect(ASSET_BASE.endsWith('/')).toBe(true);
    expect(BUILDER_FILE.startsWith(ROSTER_DIR)).toBe(true);
    expect(ROSTER_DIR).toBe('assets/models/roster/');
  });

  it('resolves a relative base against the document, so CSS custom properties load', () => {
    const page = 'https://host.example/play/game/index.html?world=fixture';
    const dot = resolveAssetBase(undefined, './', page);
    expect(dot).toBe('https://host.example/play/game/');
    expect(resolveAssetBase(undefined, '/play/game', page)).toBe('https://host.example/play/game/');
    expect(resolveAssetBase('cdn/v3', './', page)).toBe('https://host.example/play/game/cdn/v3/');
    expect(resolveAssetBase('https://cdn.example.org/v3', './', page)).toBe(
      'https://cdn.example.org/v3/',
    );
    // Never assets/assets/art2d below the stylesheet: the URL in the property is absolute.
    const url = art2dUrl('ui-start-gate', dot);
    expect(url).toBe('https://host.example/play/game/assets/art2d/ui/start-gate.webp');
    expect(cssUrl(url)).toBe(`url("${url}")`);
    expect(art2dUrl('ui-loading', resolveAssetBase(undefined, '/play/game/', page))).toMatch(
      /^https:\/\/host\.example\/play\/game\/assets\/art2d\/ui\/loading\.webp$/,
    );
  });

  it('keeps a base as it is without a document', () => {
    expect(absoluteBase('./', undefined)).toBe('./');
    expect(absoluteBase('/game', undefined)).toBe('/game/');
    expect(absoluteBase('./', 'not a url')).toBe('./');
  });
});
