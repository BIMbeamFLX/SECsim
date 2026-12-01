/**
 * The start screen's backdrop (ORDERS-b3.md, `b1-start-gate-v3`): the grey office at night with
 * the one orange phone. Title and prompt stay text over it (overlay.css `.cin-gate.has-art`).
 */
import { type Art2dKey, cssUrl, withArt2d } from '../../art2d';

/** The painted start screen. */
export const START_GATE_ART = 'ui-start-gate' satisfies Art2dKey;

/**
 * Lay the backdrop under the start screen once it has loaded; until then, and when it fails,
 * the gate keeps its black comic splash.
 */
export function useStartGateArt(gate: HTMLElement): Promise<boolean> {
  return withArt2d(START_GATE_ART, (url) => {
    gate.style.setProperty('--gate-art', cssUrl(url));
    gate.classList.add('has-art');
  });
}
