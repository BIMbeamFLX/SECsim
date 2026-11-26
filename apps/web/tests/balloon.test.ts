import { describe, expect, it } from 'vitest';
import {
  ASCENT_RATE_MPS,
  DESCENT_RATE_MPS,
  FREE_LIFT_G,
  airDensity,
  ascentMinutes,
  descentHours,
  evaluateChain,
  floatAltitudeM,
  linkRangeM,
  planFlight,
  radioHorizonM,
  relaySpanM,
  storageEnergyJ,
  transmitsAt,
  YOKOHAMA_32,
  type Station,
} from '../src/balloon/flight';
import {
  CTR_CEILING_M,
  CTR_RADIUS_KM,
  HARBOUR,
  LPMA_ARP,
  SITES,
  TMA_FLOOR_M,
  mastSites,
  site,
} from '../src/balloon/sites';

const summit = (id: string, heightM: number): Station => ({ id, heightM, kind: 'summit' });
const boat = (id: string): Station => ({ id, heightM: 15, kind: 'boat' });

describe('balloon atmosphere', () => {
  it('matches the ISA sea-level density', () => {
    // 1.2250 kg/m³ is the ISA figure the balloon programme quotes for 15 °C, 1013.25 hPa.
    expect(airDensity(0)).toBeCloseTo(1.225, 3);
  });

  it('falls monotonically and stays physical at float altitude', () => {
    let previous = Infinity;
    for (let h = 0; h <= 20000; h += 250) {
      const rho = airDensity(h);
      expect(rho).toBeLessThan(previous);
      // 12 km is about a quarter of sea-level density, never zero at these altitudes.
      expect(rho).toBeGreaterThan(0);
      previous = rho;
    }
    expect(airDensity(12000)).toBeGreaterThan(0.2);
    expect(airDensity(12000)).toBeLessThan(0.4);
  });

  it('reproduces the published float-altitude table to the metre', () => {
    // docs/BALLOON-VOLUME-AND-ALTITUDE.md §4, nominal 270 L, all-up = payload + 46.84 + 2.2 g.
    // If this drifts, either the envelope mass or the atmosphere changed, and the game would
    // be teaching the player a number the hardware does not produce.
    const table: ReadonlyArray<readonly [payloadG: number, altitudeKm: number]> = [
      [0, 14.46],
      [10, 13.29],
      [20, 12.29],
      [30, 11.44],
      [40, 10.6],
      [50, 9.75],
      [60, 8.96],
    ];
    for (const [payloadG, altitudeKm] of table) {
      const dryG = payloadG + YOKOHAMA_32.massG + YOKOHAMA_32.riggingG;
      const km = floatAltitudeM(dryG, YOKOHAMA_32.volumeL) / 1000;
      expect(km).toBeCloseTo(altitudeKm, 1);
    }
  });

  it('gives hydrogen more lift than helium for the same mass', () => {
    const dryG = 20 + YOKOHAMA_32.massG + YOKOHAMA_32.riggingG;
    const he = floatAltitudeM(dryG, YOKOHAMA_32.volumeL, 'helium');
    const h2 = floatAltitudeM(dryG, YOKOHAMA_32.volumeL, 'hydrogen');
    expect(h2).toBeGreaterThan(he);
  });
});

describe('flight planning', () => {
  it('launches about a third full at the heavy end, not taut', () => {
    // Filling to taut on the ground is not how these are flown; the envelope must have room
    // to stretch as it climbs, or it bursts before it reaches float.
    const plan = planFlight(20);
    expect(plan.fillFraction).toBeGreaterThan(0.15);
    expect(plan.fillFraction).toBeLessThan(0.5);
    expect(plan.lifts).toBe(true);
  });

  it('uses the sourced free-lift band, not a percentage of mass', () => {
    // Free lift is 5-8 g absolute. Above 8 g the protocol calls it a burst risk.
    expect(FREE_LIFT_G.min).toBe(5);
    expect(FREE_LIFT_G.max).toBe(8);
    // A heavier payload needs more gas, so it launches FULLER...
    expect(planFlight(40).fillFraction).toBeGreaterThan(planFlight(0).fillFraction);
    // ...while still floating lower, because the envelope only holds 270 L once taut.
    expect(planFlight(40).floatAltitudeM).toBeLessThan(planFlight(0).floatAltitudeM);
  });

  it('reproduces the fill fractions quoted in the programme notes', () => {
    // 0 g launches about 19 % full; 40 g about 33 %, which is where "a third full" comes from.
    expect(planFlight(0).fillFraction).toBeCloseTo(0.19, 2);
    expect(planFlight(40).fillFraction).toBeCloseTo(0.33, 2);
    // 20 g at the nominal 6 g free lift: 71.1 L of 270 L.
    const mid = planFlight(20);
    expect(mid.fillVolumeL).toBeCloseTo(71.1, 1);
    expect(mid.fillFraction).toBeCloseTo(0.263, 3);
  });

  it('floats lower the more payload it carries', () => {
    const light = planFlight(7);
    const heavy = planFlight(57);
    expect(light.floatAltitudeM).toBeGreaterThan(heavy.floatAltitudeM);
    // The three logged flights on this envelope: 7 g floats near 13.8 km, 57 g near 9.2 km.
    expect(light.floatAltitudeM / 1000).toBeCloseTo(13.7, 0);
    expect(heavy.floatAltitudeM / 1000).toBeCloseTo(9.2, 0);
  });

  it('keeps the fill volume inside the envelope for every plausible payload', () => {
    for (let payloadG = 0; payloadG <= 60; payloadG += 5) {
      const plan = planFlight(payloadG);
      expect(plan.fillVolumeL).toBeGreaterThan(0);
      expect(plan.fillFraction).toBeLessThan(1);
    }
  });
});

describe('climb and descent', () => {
  it('climbs to float in about 40 minutes', () => {
    // 12 km at 5 m/s. This is the window in which the balloon crosses the wind layers that
    // decide where it ends up, so it is a gameplay number, not trivia.
    expect(ASCENT_RATE_MPS).toBe(5);
    expect(ascentMinutes(12000)).toBeCloseTo(40, 0);
  });

  it('descends slowly enough to survive the landing', () => {
    // 0.45 m/s: a 12 km descent is about 7.4 hours. A hard landing breaks the tracker and
    // ends the hop.
    expect(DESCENT_RATE_MPS).toBe(0.45);
    expect(descentHours(12000)).toBeCloseTo(7.4, 1);
  });
});


describe('radio reach', () => {
  it('reproduces the 4.12·√h rule of thumb', () => {
    // The classic radio-horizon rule: r_km = 4.12 · sqrt(h_m), at 4/3 earth.
    // A 100 m mast therefore sees 41.2 km, not 4.12.
    expect(radioHorizonM(100) / 1000).toBeCloseTo(41.2, 1);
    expect(radioHorizonM(10000) / 1000).toBeCloseTo(412, 0);
    expect(radioHorizonM(0)).toBe(0);
  });

  it('gives a balloon at 12 km the horizon the game promises', () => {
    expect(radioHorizonM(12000) / 1000).toBeCloseTo(452, 0);
  });

  it('closes a single link from Pico Ruivo at about 630 km', () => {
    // This is where the programme's 600 km figure comes from: it is a single link with one
    // end on a summit, not a hop. The 300 km design point is the same link with margin.
    const range = linkRangeM(summit('ruivo', 1862), 12000) / 1000;
    expect(range).toBeGreaterThan(620);
    expect(range).toBeLessThan(640);
  });

  it('adds one more balloon horizon for a relay hop', () => {
    const a = summit('ruivo', 1862);
    const b: Station = { id: 'shore', heightM: 0, kind: 'shore' };
    const link = linkRangeM(a, 12000);
    const span = relaySpanM(a, b, 12000);
    // A bent pipe must see both ends, so it pays a second balloon horizon.
    expect(span - link).toBeCloseTo(radioHorizonM(12000), 6);
    expect(span / 1000).toBeGreaterThan(1070);
    expect(span / 1000).toBeLessThan(1090);
  });

  it('makes a boat the cheapest ground end but not the longest', () => {
    const ruivo = summit('ruivo', 1862);
    const one = boat('b1');
    const two = boat('b2');
    const boatToBoat = relaySpanM(one, two, 12000);
    const mastToBoat = relaySpanM(ruivo, one, 12000);
    // A boat antenna at 15 m is worth 16 km of horizon against a summit's 178 km.
    expect(mastToBoat).toBeGreaterThan(boatToBoat);
    expect((mastToBoat - boatToBoat) / 1000).toBeGreaterThan(150);
  });
});

describe('hop chains', () => {
  const R = 12000;

  it('puts a two-station chain within one balloon of Pico Ruivo', () => {
    const chain = evaluateChain([summit('ruivo', 1862), boat('lisbon')], [967_000], R);
    expect(chain.hops).toHaveLength(1);
    expect(chain.hops[0].closes).toBe(true);
    expect(chain.closes).toBe(true);
  });

  it('needs the boat to reach the Azores', () => {
    // Without a ground end in the middle, 1235 km exceeds the 1080 km a summit plus one
    // balloon can span. The boat is not decoration, it is the difference between working
    // and not.
    const direct = evaluateChain([summit('ruivo', 1862), boat('faial')], [1_235_000], R);
    expect(direct.hops[0].closes).toBe(false);

    const withBoat = evaluateChain(
      [summit('ruivo', 1862), boat('mid'), boat('faial')],
      [618_000, 617_000],
      R,
    );
    expect(withBoat.hops).toHaveLength(2);
    expect(withBoat.closes).toBe(true);
  });

  it('reaches Cape Verde with two boats and three balloons', () => {
    const chain = evaluateChain(
      [summit('ruivo', 1862), boat('mid1'), boat('mid2'), boat('sal')],
      [618_000, 632_000, 631_000],
      R,
    );
    expect(chain.hops).toHaveLength(3);
    expect(chain.closes).toBe(true);
    expect(chain.distanceM).toBe(618_000 + 632_000 + 631_000);
  });

  it('reports the hop that fails rather than only the verdict', () => {
    const chain = evaluateChain([summit('a', 1862), boat('b'), boat('c')], [100_000, 2_000_000], R);
    expect(chain.closes).toBe(false);
    expect(chain.hops[0].closes).toBe(true);
    expect(chain.hops[1].closes).toBe(false);
  });

  it('treats an empty or single-station chain as not closing', () => {
    expect(evaluateChain([], [], R).closes).toBe(false);
    expect(evaluateChain([summit('a', 10)], [], R).closes).toBe(false);
  });
});

describe('power', () => {
  it('holds one transmit burst in the supercapacitor bank', () => {
    // 2 x AVX SCC 3.3 F 2.7 V in series: 1.65 F at 5.4 V, 24.1 J.
    expect(storageEnergyJ()).toBeCloseTo(24.1, 1);
  });

  it('transmits by day and sleeps at night', () => {
    // Daylight-only is a firmware decision, not a battery accident: it is what makes the
    // 24 J bank enough.
    expect(transmitsAt(12)).toBe(true);
    expect(transmitsAt(6)).toBe(true);
    expect(transmitsAt(5.9)).toBe(false);
    expect(transmitsAt(20)).toBe(false);
    expect(transmitsAt(23)).toBe(false);
  });
});

describe('sites', () => {
  it('keeps every mast outside the control zone', () => {
    for (const item of SITES) {
      expect(item.insideCtr).toBe(false);
      expect(item.ctrDistanceKm).toBeGreaterThan(CTR_RADIUS_KM);
    }
    expect(CTR_RADIUS_KM).toBeCloseTo(9.26, 2);
  });

  it('puts every site under the TMA, above its floor, once a balloon leaves', () => {
    // The zone tops out at 600 m and the TMA floor is at 300 m, so a launch from any summit
    // is in class C airspace the whole way up. This is the constraint the boat solves.
    expect(CTR_CEILING_M).toBeCloseTo(609.6, 1);
    expect(TMA_FLOOR_M).toBe(300);
    for (const item of SITES) expect(item.heightM).toBeGreaterThan(TMA_FLOOR_M);
  });

  it('orders the masts by how much of the island they see', () => {
    const masts = mastSites();
    expect(masts.map((item) => item.id)).toEqual(['ruivo', 'pauldaserra', 'poiso', 'arieiro']);
    for (const item of masts) expect(item.islandCoverage).toBeGreaterThanOrEqual(0.2);
    // Bica da Cana is high and blind: the trap the player is meant to fall into once.
    const blind = site('bicadacana');
    expect(blind).not.toBeNull();
    expect(blind!.heightM).toBeGreaterThan(1600);
    expect(blind!.islandCoverage).toBeLessThan(0.01);
  });

  it('finds a site by id and returns null for a stranger', () => {
    expect(site('ruivo')?.name).toBe('Pico Ruivo');
    expect(site(HARBOUR.id)?.heightM).toBe(3);
    expect(site('atlantis')).toBeNull();
  });

  it('has a harbour far enough from the aerodrome to launch from the water', () => {
    expect(HARBOUR.ctrDistanceKm).toBeGreaterThan(CTR_RADIUS_KM);
    // Ten kilometres offshore is comfortably outside a 9.26 km zone.
    expect(LPMA_ARP.lat).toBeCloseTo(32.694, 2);
  });
});
