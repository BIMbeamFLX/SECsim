import { describe, expect, it } from 'vitest';
import { clockFace } from '../src/cinematic/minigames/decline-view';

describe('DECLINE! art in the grey office', () => {
  it('greys the painted clock: orange stays the only colour (CLAUDE.md, Intro v2)', () => {
    const svg = clockFace(9 * 60);
    expect(svg).toMatch(/<image [^>]*style="filter: grayscale\(1\)"/);
  });
});
