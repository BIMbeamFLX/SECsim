import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { art2dUrl } from '../src/art2d';
import { INK_PAD_ART, SEAL_INK } from '../src/cinematic/art/stone';
import { padArt, SEAL_ART, SEAL_SIGNS } from '../src/cinematic/minigames/seal-view';

describe('SEAL! art from the asset base', () => {
  it('stamps purple: the gm napkin is a Nostr note (Felix 2026-11-30)', () => {
    expect(SEAL_SIGNS).toBe('nostr');
    expect(SEAL_INK).toEqual({ nostr: '#7a3ee0', bitcoin: '#f7931a' });
    expect(INK_PAD_ART).toEqual({ nostr: 'seal-ink-pad-purple', bitcoin: 'seal-ink-pad-orange' });
    expect(art2dUrl(SEAL_ART.pad, '/')).toBe('/assets/art2d/seal/ink-pad-purple.webp');
  });

  it('asks for the tray and its own trolley picture', () => {
    expect(art2dUrl(SEAL_ART.tray, '/')).toBe('/assets/art2d/intro/cabin-tray.webp');
    expect(art2dUrl(SEAL_ART.trolley, '/')).toBe('/assets/art2d/intro/trolley.webp');
  });

  it('grades the bank trolley grey: no orange on a bank item', () => {
    const css = readFileSync(
      new URL('../src/cinematic/minigames/seal.css', import.meta.url),
      'utf-8',
    );
    const rule = /\.sl-trolley-art \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('filter: grayscale(1)');
    expect(rule).toContain('background: center / cover no-repeat;');
    // The trolley hugs the panel's right edge; its tag must end with it, not past the panel.
    const tag = /\.sl-bank-tag \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(tag).toContain('right: 0;');
    expect(tag).not.toMatch(/left:/);
  });

  it('draws a purple pad in code until the painting loads', () => {
    expect(padArt(null)).toMatch(/^<svg viewBox="0 0 256 128"/);
    expect(padArt(null)).toContain(SEAL_INK.nostr);
    expect(padArt('/p.webp')).toBe('<img src="/p.webp" alt="">');
  });
});
