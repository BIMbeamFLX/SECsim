import { describe, expect, it } from 'vitest';
import {
  HULLS,
  antennaHeightM,
  canAffordRun,
  costAgainstSummit,
  fuelFor,
  hull,
  hullHorizonM,
  hullStation,
  listenWhPerDay,
  planFerryRun,
  solarCoversListening,
  stationKeepingBudgetM,
  steamMinutes,
} from '../src/balloon/boats';
import { relaySpanM } from '../src/balloon/flight';

const ship = hull('pirate-ship')!;
const motor = hull('motor')!;
const fishing = hull('fishing')!;

describe('hulls', () => {
  it('has the four hulls that can hold a station', () => {
    expect(HULLS.map((h) => h.kind)).toEqual(['pirate-ship', 'sail', 'motor', 'fishing']);
  });

  it('puts the tallest mast on the ship, which is why the first relay is the ship', () => {
    const tallest = [...HULLS].sort((a, b) => b.mastHeightM - a.mastHeightM)[0];
    expect(tallest.kind).toBe('pirate-ship');
    expect(tallest.mastHeightM).toBe(25);
  });

  it('finds a hull and rejects a stranger', () => {
    expect(hull('motor')?.name).toBe('Motor cruiser');
    expect(hull('submarine' as never)).toBeNull();
  });

  it('uses the mast by default and the cabin on request', () => {
    expect(antennaHeightM(ship, true)).toBe(25);
    expect(antennaHeightM(ship, false)).toBe(6);
    expect(antennaHeightM(fishing, true)).toBe(5);
  });

  it('turns a hull into a station the flight module understands', () => {
    const station = hullStation(ship, 'jolly-router');
    expect(station.kind).toBe('boat');
    expect(station.heightM).toBe(6);
    expect(hullStation(ship, 'jolly-router', true).heightM).toBe(25);
  });
});

describe('steaming', () => {
  it('clears the control zone in under an hour at cruise', () => {
    // 10 km offshore in a 9-knot hull. The zone is 9.26 km across, so 10 km is clear.
    const minutes = steamMinutes(fishing, 10);
    expect(minutes).toBeGreaterThan(30);
    expect(minutes).toBeLessThan(50);
  });

  it('makes the fast hull the one that clears the zone soonest', () => {
    expect(steamMinutes(motor, 10)).toBeLessThan(steamMinutes(fishing, 10));
    expect(steamMinutes(motor, 10)).toBeLessThan(steamMinutes(ship, 10));
  });

  it('makes the fast hull the thirsty one', () => {
    expect(fuelFor(motor, 10)).toBeGreaterThan(fuelFor(fishing, 10));
    expect(fuelFor(motor, 10)).toBeGreaterThan(fuelFor(ship, 10));
  });

  it('lets every hull make the run and keep a day in reserve', () => {
    for (const item of HULLS) expect(canAffordRun(item, 10)).toBe(true);
  });

  it('refuses a run that would leave no reserve', () => {
    // A 10 hour reserve on a hull burning 18 l/h is 180 l; a 600 l tank cannot also cross an
    // ocean. This is the guard that stops the player stranding a boat.
    expect(canAffordRun(motor, 400)).toBe(false);
  });

  it('plans a ferry run as a leg with real numbers on it', () => {
    const leg = planFerryRun(ship, 10);
    expect(leg.role).toBe('both');
    expect(leg.distanceKm).toBe(10);
    expect(leg.minutes).toBeGreaterThan(0);
    expect(leg.fuelL).toBeGreaterThan(0);
    expect(planFerryRun(ship, 10, 'ferry').role).toBe('ferry');
  });
});

describe('power asymmetry', () => {
  it('runs the receiver all day on a couple of watts', () => {
    expect(listenWhPerDay(ship)).toBe(48);
  });

  it('covers listening from solar on every hull', () => {
    // The balloon carries 24 J and sleeps at night. The boat carries a panel and never does.
    // That asymmetry is the day/night rhythm of the mesh.
    for (const item of HULLS) expect(solarCoversListening(item)).toBe(true);
  });

  it('does not claim the smallest panel covers a very dark day', () => {
    // 120 Wp at 0.3 peak-sun-hours is 36 Wh, under the 48 Wh the receiver needs. The claim
    // has to fail somewhere or it is not a claim.
    expect(solarCoversListening(fishing, 0.3)).toBe(false);
  });
});

describe('reach', () => {
  const FLOAT = 12000;

  it('gives the ship a longer horizon than any other hull', () => {
    const horizons = HULLS.map((h) => hullHorizonM(h));
    const tallest = Math.max(...horizons);
    expect(tallest).toBeCloseTo(hullHorizonM(ship), 6);
    expect(tallest / 1000).toBeGreaterThan(20);
  });

  it('prices a boat against a summit in kilometres of segment, and the price is negative', () => {
    // A boat is worse than a mast. The point is that it can be somewhere a mast cannot, and
    // the game should say so with a number rather than an adjective.
    const cost = costAgainstSummit(ship, 1862, FLOAT);
    expect(cost).toBeLessThan(0);
    expect(Math.abs(cost) / 1000).toBeGreaterThan(150);
  });

  it('prices the tallest hull closer to a summit than a fishing boat', () => {
    const shipCost = Math.abs(costAgainstSummit(ship, 1862, FLOAT));
    const fishingCost = Math.abs(costAgainstSummit(fishing, 1862, FLOAT));
    expect(shipCost).toBeLessThan(fishingCost);
  });

  it('gives a station-keeping budget that shrinks as the hop grows', () => {
    const shortHop = stationKeepingBudgetM(ship, FLOAT, 600_000);
    const longHop = stationKeepingBudgetM(ship, FLOAT, 1_000_000);
    expect(shortHop).toBeGreaterThan(longHop);
    expect(shortHop).toBeGreaterThan(0);
    // A hop longer than the span has no budget at all, not a negative one.
    expect(stationKeepingBudgetM(ship, FLOAT, 2_000_000)).toBe(0);
  });

  it('uses the mast for reach, not the cabin', () => {
    const asMast = relaySpanM(hullStation(ship, 'a', true), { id: 'b', heightM: 0, kind: 'shore' }, FLOAT);
    const asCabin = relaySpanM(hullStation(ship, 'a', false), { id: 'b', heightM: 0, kind: 'shore' }, FLOAT);
    expect(asMast).toBeGreaterThan(asCabin);
  });
});
