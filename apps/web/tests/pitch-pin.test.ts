import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Mapsky's recorded pitch (talks/wepeace-pitch.ogg) is pinned to the cut file (94fff8c): 28.3 s,
 * Mapsky only. The older render ended with a synthetic voice presenting Gigi; the cut stays
 * Mapsky-only (compliance F02), as his release covers no voice but his own (CLAUDE.md:81).
 * CLAUDE.md:104 still lets Piper "Alan" speak his line until Felix answers DESIGN-QUESTIONS Q19.
 * Any re-render fails here until a person has listened to it and the pin is changed on purpose.
 */

const PITCH = fileURLToPath(new URL('../src/talks/wepeace-pitch.ogg', import.meta.url));
const PITCH_BYTES = 163_027;
const PITCH_SHA256 = '117c628fadf1c00c9975d3e74d801beb11b24948526ac35a724af839d6f33ecd';

describe('the recorded pitch', () => {
  it('is the cut file, byte for byte', () => {
    const bytes = readFileSync(PITCH);
    expect(bytes.length).toBe(PITCH_BYTES);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(PITCH_SHA256);
  });
});
