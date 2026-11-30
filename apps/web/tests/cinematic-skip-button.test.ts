import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Newcomer check (repair round 1): the start screen sat on top of the skip button. */
describe('skip button on the start screen', () => {
  const css = readFileSync(new URL('../src/cinematic/engine/overlay.css', import.meta.url), 'utf-8');
  const block = (selector: string): string => {
    const at = css.indexOf(`${selector} {`);
    return css.slice(at, css.indexOf('}', at));
  };

  it('stacks the control row above the gate, so one click skips', () => {
    expect(block('.cin-gate')).not.toMatch(/z-index/);
    expect(block('.cin-controls')).toMatch(/z-index:\s*[1-9]/);
  });

  it('keeps the gate from starting the intro on a click inside the controls', () => {
    const overlay = readFileSync(new URL('../src/cinematic/engine/overlay.ts', import.meta.url), 'utf-8');
    // The gate listens on itself only; the skip button is not inside it.
    expect(overlay).toContain("gate.addEventListener('pointerdown', () => handlers.onGate());");
    expect(overlay).toContain("skip.addEventListener('click', () => handlers.onSkip());");
  });
});
