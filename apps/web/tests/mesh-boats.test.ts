/** Boats as mesh nodes (stage 3). Test style and most cases from felix-bot's PR #3. */
import { describe, expect, it } from 'vitest';
import {
  canAffordRun,
  fuelFor,
  hull,
  hullHorizonM,
  hulls,
  listenWhPerDay,
  solarCoversListening,
  steamMinutes,
} from '../src/mesh/boats';
import { RULES } from '../src/mesh/rules.data';
import { BOAT_TYPES } from '../src/world/layers/harbour/boats';

const ship = hull('pirate-ship')!;
const motor = hull('motor')!;
const fishing = hull('fishing')!;

describe('hulls', () => {
  it('has the harbour hulls plus the pirate ship, best antenna first', () => {
    expect(hulls().map((item) => item.kind)).toEqual(['pirate-ship', 'sail', 'motor', 'fishing']);
    for (const kind of BOAT_TYPES) expect(hull(kind), kind).not.toBeNull();
  });

  it('puts the tallest antenna on the ship, a whip on the hulls without a mast', () => {
    const tallest = [...hulls()].sort((a, b) => b.antennaM - a.antennaM)[0];
    expect(tallest.kind).toBe('pirate-ship');
    expect(ship.antennaM).toBe(RULES['mount.shipMastM'].value);
    expect(hull('sail')!.antennaM).toBe(14);
    expect(fishing.antennaM).toBe(RULES['radio.boatMastM'].value);
    expect(motor.antennaM).toBe(RULES['radio.boatMastM'].value);
  });

  it('finds a hull and rejects a stranger', () => {
    expect(hull('motor')?.name).toBe('Motor cruiser');
    expect(hull('dinghy' as never)).toBeNull();
  });
});

describe('steaming', () => {
  it('takes the times of the hull sheet for 10 km', () => {
    // Corrected rows (round 16 review): fishing 40.5 min at 8 kn, ship 81, sloop 54, motor 23.1.
    expect(steamMinutes(fishing, 10)).toBeCloseTo(40.5, 1);
    expect(steamMinutes(ship, 10)).toBeCloseTo(81.0, 1);
    expect(steamMinutes(hull('sail')!, 10)).toBeCloseTo(54.0, 1);
    expect(steamMinutes(motor, 10)).toBeCloseTo(23.1, 1);
  });

  it('makes the fast hull the thirsty one', () => {
    expect(fuelFor(motor, 10)).toBeGreaterThan(fuelFor(fishing, 10));
    expect(fuelFor(motor, 10)).toBeGreaterThan(fuelFor(ship, 10));
  });

  it('lets every hull make a 10 km run and keep a day in reserve', () => {
    for (const item of hulls()) expect(canAffordRun(item, 10), item.kind).toBe(true);
  });

  it('refuses a run that would leave no reserve', () => {
    // 24 h at 18 l/h is 432 l of reserve; a 600 l tank cannot also run 400 km.
    expect(canAffordRun(motor, 400)).toBe(false);
  });
});

describe('power asymmetry', () => {
  it('runs the receiver all day on a couple of watts', () => {
    expect(listenWhPerDay(ship)).toBe(48);
  });

  it('covers listening from solar on every hull on a 3 h winter day', () => {
    for (const item of hulls()) expect(solarCoversListening(item), item.kind).toBe(true);
  });

  it('does not claim the smallest panel covers a very dark day', () => {
    // 120 Wp at 0.3 peak-sun-hours is 36 Wh, under the 48 Wh the receiver needs.
    expect(solarCoversListening(fishing, 0.3)).toBe(false);
  });
});

describe('reach', () => {
  it('gives the ship the longest horizon: 25 m sees 20.6 km of sea', () => {
    const horizons = hulls().map((item) => hullHorizonM(item));
    expect(Math.max(...horizons)).toBeCloseTo(hullHorizonM(ship), 6);
    expect(hullHorizonM(ship) / 1000).toBeCloseTo(20.6, 1);
    // A 3 m whip: 7.1 km, so two small boats see each other across about 14.3 km.
    expect((2 * hullHorizonM(fishing)) / 1000).toBeCloseTo(14.3, 1);
  });
});
