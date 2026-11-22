import { describe, expect, it } from 'vitest';
import { ASSET_BASE, BUILDER_FILE, resolveAssetBase, ROSTER_DIR } from '../src/assets';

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
});
