import type { MeshBuilder } from './geometry';

const ENAMEL = 0x314941;
const STEEL = 0xabb2aa;
const IRON = 0x33383a;
const PAPER = 0xe6d9b7;

/** The brew group faces the courtyard aisle. The cup fits under its portafilter. */
export function coffeeMachine(b: MeshBuilder, x: number, y: number, z: number): void {
  const box = (dx: number, dy: number, dz: number, w: number, h: number, d: number, c: number) =>
    b.aabox('paint', x + dx, y + dy, z + dz, w, h, d, c);
  box(-0.37, 0, -0.24, 0.74, 0.065, 0.49, IRON);
  box(-0.36, 0.065, -0.23, 0.72, 0.44, 0.22, ENAMEL);
  box(-0.37, 0.39, -0.23, 0.74, 0.18, 0.45, ENAMEL);
  box(-0.37, 0.54, -0.23, 0.74, 0.035, 0.45, STEEL);
  box(-0.32, 0.067, 0, 0.64, 0.018, 0.21, STEEL);
  for (const dx of [-0.18, 0.09]) {
    b.prism('paint', x + dx, y + 0.33, z + 0.1, 0.064, 0.06, 10, STEEL);
    box(dx, 0.34, 0.085, 0.14, 0.028, 0.033, IRON);
  }
  for (const dx of [-0.23, 0, 0.23]) {
    box(dx, 0.472, 0.221, 0.052, 0.026, 0.009, 0xc4c9ad);
  }
  b.prism('paint', x - 0.18, y + 0.085, z + 0.1, 0.045, 0.075, 12, 0xf3ead8);
  b.prism('paint', x - 0.18, y + 0.16, z + 0.1, 0.038, 0.001, 12, 0x442f24);
  box(-0.136, 0.11, 0.09, 0.025, 0.031, 0.02, 0xf3ead8);
}

/** Hand press with a suspended platen, feed slip and a bound reference copy beside it. */
export function ledgerPress(b: MeshBuilder, x: number, y: number, z: number): void {
  const box = (dx: number, dy: number, dz: number, w: number, h: number, d: number, c: number) =>
    b.aabox('paint', x + dx, y + dy, z + dz, w, h, d, c);
  box(-0.22, 0, -0.18, 0.44, 0.06, 0.39, IRON);
  for (const dx of [-0.19, 0.15]) box(dx, 0.06, -0.12, 0.045, 0.31, 0.07, ENAMEL);
  box(-0.205, 0.35, -0.13, 0.41, 0.055, 0.095, ENAMEL);
  b.prism('paint', x, y + 0.19, z - 0.08, 0.024, 0.27, 8, STEEL);
  box(-0.13, 0.16, -0.13, 0.26, 0.035, 0.21, IRON);
  box(-0.18, 0.44, -0.097, 0.36, 0.03, 0.034, 0x905d38);
  box(-0.094, 0.061, -0.12, 0.19, 0.006, 0.41, PAPER);
  box(0.38, 0, -0.16, 0.54, 0.032, 0.35, 0x5d3829);
  for (const dx of [0.39, 0.66]) {
    box(dx, 0.032, -0.15, 0.25, 0.034, 0.33, PAPER);
    for (let i = 0; i < 4; i++) {
      box(dx + 0.032, 0.066, -0.08 + i * 0.045, 0.17, 0.001, 0.005, 0x716750);
    }
  }
}
