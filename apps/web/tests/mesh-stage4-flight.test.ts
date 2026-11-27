/**
 * Stage 4 balloon physics (internal, secret from players before week 6). felix-bot's table
 * tests from PR #1 and the hop sheet of PR #5, on the one horizon formula of mesh/sight.ts,
 * with the rows the round 16 review corrected.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { radioHorizonM } from '../src/mesh/sight';
import {
  airDensity,
  altitudeForRangeM,
  ascentMinutes,
  boatCostAgainstSummitM,
  classifyLink,
  daylightWindow,
  descentHours,
  envelope,
  evaluateChain,
  floatAltitudeM,
  freeLiftBand,
  linkRangeM,
  planFlight,
  relaySpanM,
  type Station,
  storageEnergyJ,
  sunElevationDeg,
  transmitsAt,
} from '../src/mesh/stage4/flight';
import { RULES } from '../src/mesh/rules.data';
import { CARRIERS, FIPS_STATE, finaleCarrier, STAGE4_RULES } from '../src/mesh/stage4/rules.data';

const summit = (id: string, heightM: number): Station => ({ id, heightM, kind: 'summit' });
const boat = (id: string): Station => ({ id, heightM: 15, kind: 'boat' });
const RUIVO_M = 1862;

describe('stage 4 data file', () => {
  it('holds felix-bot measured values with unit, source and confidence', () => {
    for (const [key, rule] of Object.entries(STAGE4_RULES)) {
      expect(rule.unit.trim(), key).not.toBe('');
      expect(rule.source.length, key).toBeGreaterThan(8);
      expect(rule.stage, key).toBe(4);
      if (rule.confidence === 'felix-bot') expect(rule.source, key).toMatch(/felix-bot/);
    }
    expect(envelope()).toEqual({ massG: 46.84, volumeL: 270, riggingG: 2.2 });
    expect(freeLiftBand()).toEqual({ min: 5, nominal: 6, max: 8 });
  });

  it('is imported only from inside mesh/stage4 and from tests', () => {
    const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : path.endsWith('.ts') ? [path] : [];
      });
    const leaks = walk(src)
      .filter((path) => !relative(src, path).replaceAll('\\', '/').startsWith('mesh/stage4/'))
      .filter((path) => /from ['"][^'"]*stage4/.test(readFileSync(path, 'utf8')));
    expect(leaks).toEqual([]);
  });

  it('keeps the balloon relay horizon apart from the ground hop cap (felix-bot PR #1 review)', () => {
    const relay = STAGE4_RULES['range.balloonRelayM'].value;
    expect(relay).toBeGreaterThanOrEqual(400_000);
    expect(relay).toBeLessThanOrEqual(600_000);
    // Summit to summit the 4/3-earth line of sight is 355.7 km: the relay needs the balloon.
    expect((2 * radioHorizonM(RUIVO_M)) / 1000).toBeCloseTo(355.7, 0);
    expect(relay).toBeGreaterThan(2 * radioHorizonM(RUIVO_M));
    expect(RULES['range.peak'].value).toBe(25_000);
  });

  it('carries the mesh on Meshtastic/LoRa and never shows FIPS over radio (Felix, 2026-11-26)', () => {
    expect(STAGE4_RULES['carrier.radio'].value).toBe('meshtastic');
    expect(finaleCarrier()).toMatchObject({ label: 'Meshtastic on LoRa', honesty: 'measured' });
    expect(Object.keys(CARRIERS)).toEqual(['meshtastic']);
    expect(FIPS_STATE).toMatch(/IP, Ethernet, BLE and Tor/);
    expect(FIPS_STATE).toMatch(/planned, not built/);
  });
});

describe('atmosphere', () => {
  it('matches the ISA sea-level density', () => {
    expect(airDensity(0)).toBeCloseTo(1.225, 3);
  });

  it('falls monotonically and stays physical at float altitude', () => {
    let previous = Infinity;
    for (let h = 0; h <= 20000; h += 250) {
      const rho = airDensity(h);
      expect(rho).toBeLessThan(previous);
      expect(rho).toBeGreaterThan(0);
      previous = rho;
    }
    expect(airDensity(12000)).toBeGreaterThan(0.2);
    expect(airDensity(12000)).toBeLessThan(0.4);
  });

  it('reproduces the published float-altitude table', () => {
    // BALLOON-VOLUME-AND-ALTITUDE.md §4 (felix-bot), nominal 270 L, all-up = payload + 46.84 + 2.2 g.
    const table: ReadonlyArray<readonly [payloadG: number, altitudeKm: number]> = [
      [0, 14.46],
      [10, 13.29],
      [20, 12.29],
      [30, 11.44],
      [40, 10.6],
      [50, 9.75],
      [60, 8.96],
    ];
    const env = envelope();
    for (const [payloadG, altitudeKm] of table) {
      const km = floatAltitudeM(payloadG + env.massG + env.riggingG, env.volumeL) / 1000;
      expect(km, `${payloadG} g`).toBeCloseTo(altitudeKm, 1);
    }
  });

  it('gives the model column of the flight validation with the 2.2 g rigging', () => {
    // Corrected rows (round 16): 7 g 13.62, 28 g 11.60, 40 g 10.60 km (the doc had 13.77,
    // 11.76, 10.80 without the rigging).
    const env = envelope();
    const at = (payloadG: number): number => floatAltitudeM(payloadG + env.massG + env.riggingG, env.volumeL) / 1000;
    expect(at(7)).toBeCloseTo(13.62, 2);
    expect(at(28)).toBeCloseTo(11.6, 2);
    expect(at(40)).toBeCloseTo(10.6, 2);
  });

  it('gives hydrogen more lift than helium for the same mass', () => {
    const env = envelope();
    const dryG = 20 + env.massG + env.riggingG;
    expect(floatAltitudeM(dryG, env.volumeL, 'hydrogen')).toBeGreaterThan(floatAltitudeM(dryG, env.volumeL, 'helium'));
  });
});

describe('flight planning', () => {
  it('launches about a quarter full at 20 g: 71.1 L of 270 L', () => {
    const plan = planFlight(20);
    expect(plan.fillVolumeL).toBeCloseTo(71.1, 1);
    expect(plan.fillFraction).toBeCloseTo(0.263, 3);
    expect(plan.lifts).toBe(true);
  });

  it('launches a heavier payload fuller while it floats lower', () => {
    expect(planFlight(0).fillFraction).toBeCloseTo(0.19, 2);
    expect(planFlight(40).fillFraction).toBeCloseTo(0.33, 2);
    expect(planFlight(40).floatAltitudeM).toBeLessThan(planFlight(0).floatAltitudeM);
  });

  it('keeps the fill volume inside the envelope for every plausible payload', () => {
    for (let payloadG = 0; payloadG <= 60; payloadG += 5) {
      const plan = planFlight(payloadG);
      expect(plan.fillVolumeL).toBeGreaterThan(0);
      expect(plan.fillFraction).toBeLessThan(1);
    }
  });

  it('climbs to 12 km in 40 minutes and comes down in 7.4 hours', () => {
    expect(ascentMinutes(12000)).toBeCloseTo(40, 0);
    expect(descentHours(12000)).toBeCloseTo(7.4, 1);
  });
});

describe('reach, on the horizon of mesh/sight.ts', () => {
  it('gives the horizons of the review: 177.9 km from Ruivo, 451.7 km at 12 km, 16.0 km at 15 m', () => {
    expect(radioHorizonM(RUIVO_M) / 1000).toBeCloseTo(177.9, 1);
    expect(radioHorizonM(12000) / 1000).toBeCloseTo(451.7, 1);
    expect(radioHorizonM(15) / 1000).toBeCloseTo(16.0, 1);
  });

  it('closes a single link from Pico Ruivo at 629.6 km (the "600 km")', () => {
    expect(linkRangeM(summit('ruivo', RUIVO_M), 12000) / 1000).toBeCloseTo(629.6, 1);
  });

  it('adds one more balloon horizon for a relay: 1081.2 km summit to sea', () => {
    const a = summit('ruivo', RUIVO_M);
    const b: Station = { id: 'shore', heightM: 0, kind: 'shore' };
    expect(relaySpanM(a, b, 12000) - linkRangeM(a, 12000)).toBeCloseTo(radioHorizonM(12000), 6);
    expect(relaySpanM(a, b, 12000) / 1000).toBeCloseTo(1081.2, 1);
  });

  it('prices a boat end against a summit end: 157.3 km at a 25 m mast, 161.9 km at 15 m', () => {
    expect(boatCostAgainstSummitM(25, RUIVO_M, 12000) / 1000).toBeCloseTo(-157.3, 1);
    expect(boatCostAgainstSummitM(15, RUIVO_M, 12000) / 1000).toBeCloseTo(-161.9, 1);
  });

  it('inverts the link range exactly (hop sheet of PR #5)', () => {
    expect(altitudeForRangeM(300_000, 3)).toBeCloseTo(5046.8, 0);
    expect(altitudeForRangeM(600_000, RUIVO_M)).toBeCloseTo(10482.1, 0);
    expect(altitudeForRangeM(10_000, RUIVO_M)).toBe(0);
    for (const alt of [2000, 5000, 12000]) {
      for (const ground of [3, 600, RUIVO_M]) {
        const range = linkRangeM({ id: 'g', heightM: ground, kind: 'shore' }, alt);
        expect(altitudeForRangeM(range, ground)).toBeCloseTo(alt, 3);
      }
    }
  });

  it('sorts a link into works, needs the summit, too far; the summit height is a parameter', () => {
    expect(classifyLink(12000, RUIVO_M, 600_000, RUIVO_M)).toBe('works');
    expect(classifyLink(2000, 3, 150_000, RUIVO_M)).toBe('works');
    expect(classifyLink(2000, 3, 300_000, RUIVO_M)).toBe('needs-summit');
    expect(classifyLink(2000, 3, 500_000, RUIVO_M)).toBe('too-far');
  });
});

describe('chains: N balloons need N + 1 ground ends', () => {
  const R = 12000;

  it('puts Lisbon (967 km) within one balloon of Pico Ruivo, 130.2 km to spare', () => {
    const chain = evaluateChain([summit('ruivo', RUIVO_M), boat('lisbon')], [967_000], R);
    expect(chain.closes).toBe(true);
    expect((chain.hops[0].spanM - 967_000) / 1000).toBeCloseTo(130.2, 1);
  });

  it('needs a boat in the middle for Faial (1234 km), and closes with it', () => {
    expect(evaluateChain([summit('ruivo', RUIVO_M), boat('faial')], [1_234_000], R).closes).toBe(false);
    const withBoat = evaluateChain([summit('ruivo', RUIVO_M), boat('mid'), boat('faial')], [618_000, 616_000], R);
    expect(withBoat.hops).toHaveLength(2);
    expect(withBoat.closes).toBe(true);
  });

  it('reports the hop that fails rather than only the verdict', () => {
    const chain = evaluateChain([summit('a', RUIVO_M), boat('b'), boat('c')], [100_000, 2_000_000], R);
    expect(chain.closes).toBe(false);
    expect(chain.hops.map((hop) => hop.closes)).toEqual([true, false]);
  });

  it('treats an empty or single-station chain as not closing', () => {
    expect(evaluateChain([], [], R).closes).toBe(false);
    expect(evaluateChain([summit('a', 10)], [], R).closes).toBe(false);
  });
});

describe('power', () => {
  it('holds 24.1 J, of which 13.95 J are usable above the LDO dropout', () => {
    expect(storageEnergyJ()).toBeCloseTo(13.95, 2);
    expect(storageEnergyJ(1.65, 5.4, 0)).toBeCloseTo(24.06, 2);
    // A lower cutoff claims more usable energy: 2.7 V gives 18.0 J, which the LDO cannot deliver.
    expect(storageEnergyJ(1.65, 5.4, 2.7)).toBeGreaterThan(storageEnergyJ());
  });

  it('does not report the ideal bank energy as usable', () => {
    // 24.1 J is what the bank holds; 0 V as a cutoff would claim all of it reaches the load.
    expect(storageEnergyJ()).toBeLessThan(0.72 * storageEnergyJ(1.65, 5.4, 0));
  });

  it('transmits by day and sleeps at night, from the sun not the clock', () => {
    expect(transmitsAt(12)).toBe(true);
    expect(transmitsAt(2)).toBe(false);
    expect(transmitsAt(23)).toBe(false);
  });

  it('widens the TX window in summer and narrows it in winter', () => {
    const june = daylightWindow(32.65, 172); // 21 June
    const december = daylightWindow(32.65, 355); // 21 December
    expect(june.hours).toBeGreaterThan(14);
    expect(december.hours).toBeLessThan(10);
    expect(june.sunriseH).toBeLessThan(december.sunriseH);
  });

  it('closes the window at dawn and dusk on an equinox day', () => {
    // 20 March: sunrise 06:00, sunset 18:00 solar time, and 10 deg elevation is about 07:00.
    expect(sunElevationDeg(12, 32.65, 79)).toBeGreaterThan(55);
    expect(transmitsAt(6.5, 32.65, 79)).toBe(false);
    expect(transmitsAt(12, 32.65, 79)).toBe(true);
    expect(transmitsAt(17.5, 32.65, 79)).toBe(false);
  });
});
