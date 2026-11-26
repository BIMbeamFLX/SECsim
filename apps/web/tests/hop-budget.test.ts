import { describe, expect, it } from 'vitest';
import {
  BALLOON_ALTITUDES,
  balloonAltitudeForHopKm,
  classifyBalloonHop,
  hopBudgetKm,
  LAUNCH_SITES,
  MADEIRA_AIRSPACE,
  radioHorizonKm,
} from '../src/world/mesh/hop-budget';

/**
 * How far a balloon can reach, and from where it may leave. The numbers are geometry (the radio
 * horizon) and the airspace of the real island; they are the sheet the game reads its hops and its
 * launch puzzle from. They prove the arithmetic, not the radio.
 */

describe('radio horizon', () => {
  it('follows 4.12 km times the sum of the square roots of the heights', () => {
    expect(radioHorizonKm(1, 1)).toBeCloseTo(8.24, 6);
    expect(radioHorizonKm(100, 0)).toBeCloseTo(41.2, 6);
    // A balloon at 12 km and a mast on Pico Ruivo (1792 m): about 630 km, the "600 km hop".
    expect(radioHorizonKm(12000, 1792)).toBeGreaterThan(620);
    expect(radioHorizonKm(12000, 1792)).toBeLessThan(640);
    // The same balloon and a boat's 3 m mast: 458 km, still past 300 km.
    expect(radioHorizonKm(12000, 3)).toBeCloseTo(458, 0);
  });

  it('grows with either height and never shrinks when a side is raised', () => {
    expect(radioHorizonKm(5000, 60)).toBeGreaterThan(radioHorizonKm(2000, 60));
    expect(radioHorizonKm(5000, 900)).toBeGreaterThan(radioHorizonKm(5000, 60));
  });
});

describe('altitude needed for a hop', () => {
  it('needs about 5 km to reach 300 km over a 3 m boat', () => {
    expect(balloonAltitudeForHopKm(300, 3)).toBeGreaterThan(5000);
    expect(balloonAltitudeForHopKm(300, 3)).toBeLessThan(5100);
  });

  it('needs about 10.6 km to reach 600 km from Pico Ruivo', () => {
    expect(balloonAltitudeForHopKm(600, 1792)).toBeGreaterThan(10500);
    expect(balloonAltitudeForHopKm(600, 1792)).toBeLessThan(10700);
  });

  it('needs no height at all for a hop shorter than the ground side already reaches', () => {
    expect(balloonAltitudeForHopKm(10, 1792)).toBe(0);
  });

  it('round-trips with the horizon formula', () => {
    for (const [alt, ground] of [
      [2000, 3],
      [8001, 60],
      [12000, 1792],
    ]) {
      expect(balloonAltitudeForHopKm(hopBudgetKm(alt, ground), ground)).toBeCloseTo(alt, 3);
    }
  });
});

describe('the sheet the game reads', () => {
  it('names the altitudes that a pico balloon really flies', () => {
    for (const alt of BALLOON_ALTITUDES) {
      expect(alt.m).toBeGreaterThan(1000);
      expect(alt.note.length).toBeGreaterThan(10);
    }
  });

  it('puts the launch sites on the real peaks, above the cloud belt', () => {
    const ruivo = LAUNCH_SITES.find((s) => s.id === 'pico-ruivo');
    expect(ruivo).toBeDefined();
    expect(ruivo?.heightM).toBeGreaterThan(1700);
    expect(ruivo?.lon).toBeLessThan(-16.9);
    const arieiro = LAUNCH_SITES.find((s) => s.id === 'pico-arieiro');
    expect(arieiro?.heightM).toBeGreaterThan(1700);
  });

  it('keeps the airport zone and the park rules as data, not as prose', () => {
    expect(MADEIRA_AIRSPACE.ctrRadiusKm).toBeCloseTo(9.26, 1);
    expect(MADEIRA_AIRSPACE.ctrTopFt).toBe(2500);
    expect(MADEIRA_AIRSPACE.droneCeilingM).toBe(120);
    expect(MADEIRA_AIRSPACE.parkSites.length).toBeGreaterThan(1);
  });

  it('sorts a hop into a working one, a summit-only one, and one past the sheet', () => {
    expect(classifyBalloonHop(12000, 1792, 300)).toBe('works');
    expect(classifyBalloonHop(12000, 1792, 620)).toBe('works');
    expect(classifyBalloonHop(2000, 3, 150)).toBe('works');
    // A 2 km balloon over a 3 m boat reaches 191 km; the same balloon from a summit reaches 358 km,
    // so 300 km is a summit hop and 500 km is out of reach. That is why the peaks are on the map.
    expect(classifyBalloonHop(2000, 3, 300)).toBe('needs-summit');
    expect(classifyBalloonHop(2000, 3, 500)).toBe('too-far');
  });
});
