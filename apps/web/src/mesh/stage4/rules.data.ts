/**
 * The data file of stage 4 (the week 5 test balloon and the week 6 finale): every tunable the
 * balloon physics reads, in the same Rule format as ../rules.data.ts, with unit, source and
 * confidence. Code reads `value` only. Secret from players: nothing outside mesh/stage4/ may
 * import this file before week 6 (tests/mesh-stage4-flight.test.ts checks).
 *
 * The measured values are felix-bot's (hardware programme of Felix the Balloon Master), taken
 * from his PRs #1 and #4 (labsBIMbeam/SECsim, round 16). He corrects them here, without
 * touching code; see docs/MESH-GAMEPLAY.md §16.
 */
import type { Confidence, Rule } from '../rules.data';

/** A stage 4 rule: the stage 1 to 3 format, always stage 4. */
export type Stage4Rule<T> = Omit<Rule<T>, 'stage'> & { stage: 4 };

function rule<T>(
  value: T,
  unit: string,
  source: string,
  confidence: Confidence = 'placeholder',
  note?: string,
): Stage4Rule<T> {
  const basis = confidence === 'placeholder' ? 'game tuning' : 'balloon programme';
  if (note === undefined) return { value, unit, source, basis, confidence, stage: 4 };
  return { value, unit, source, basis, confidence, stage: 4, note };
}

/** felix-bot's programme documents, as he cites them. */
const MASSES = 'felix-bot balloon programme, MEASURED-MASSES.md; PR #1';
const VOLUME = 'felix-bot balloon programme, BALLOON-VOLUME-AND-ALTITUDE.md; PR #1';
const POWER = 'felix-bot balloon programme, docs/adr/006-supercapacitor-power.md and ADR-036; PR #1';
const FLIGHTS = 'felix-bot balloon programme, flight logs on this envelope; PR #1';

/** Every stage 4 rule by key. */
export const STAGE4_RULES = {
  'envelope.massG': rule(46.84, 'g', `Yokohama 32 inch film, marker tared out; ${MASSES}`, 'felix-bot'),
  'envelope.volumeL': rule(270, 'L', `manufacturer nominal, taut; ${VOLUME}`, 'felix-bot'),
  'envelope.riggingG': rule(2.2, 'g', `spars, flight train, antenna mast; ${MASSES}`, 'felix-bot'),
  'lift.freeMinG': rule(5, 'g', `free lift below this will not climb; ${FLIGHTS}`, 'felix-bot'),
  'lift.freeNominalG': rule(6, 'g', `Traquito 5-7, NIBBB 6-7, desertrats 6-8, Ruthroff 5-6; ${FLIGHTS}`, 'felix-bot'),
  'lift.freeMaxG': rule(8, 'g', `above this the protocol calls it a burst risk; ${FLIGHTS}`, 'felix-bot'),
  'flight.ascentMps': rule(5, 'm/s', `typical climb on these envelopes; ${FLIGHTS}`, 'felix-bot'),
  'flight.descentMps': rule(0.45, 'm/s', `under the parachute; ${FLIGHTS}`, 'felix-bot'),
  'power.capacitanceF': rule(1.65, 'F', `2 x AVX SCC 3.3 F 2.7 V in series; ${POWER}`, 'felix-bot'),
  'power.voltageV': rule(5.4, 'V', `2 x 2.7 V in series; ${POWER}`, 'felix-bot'),
  'power.cutoffV': rule(
    3.5,
    'V',
    `usable energy to LDO dropout, Vmin 3.5 V as assumed in ${POWER}, POWER-BUDGET-V9-D2BE.md; ` +
      'a documented assumption, not a measurement. 0 V is not a cutoff: it would report the ' +
      'ideal bank energy and overstate what the payload can use by 72 % (24.1 J against 14.0 J)',
    'felix-bot',
    'usable energy is 0.5 C (V^2 - Vcut^2); 3.45 V (TPS7A02 dropout) differs by 0.3 J',
  ),
  'tx.daylightOnly': rule(true, 'flag', `firmware sends by day and sleeps at night; ${POWER}`, 'felix-bot'),
  // Replaces the fixed 06:00-20:00 block of PR #1. That block was 14.0 h every day of the year,
  // so it was never right: 2.1 h too long at the equinox, 4.2 h too long at the winter solstice,
  // and against this threshold 1.6 h too long in June and 5.7 h too long in November.
  // ADR-036 forbids TX "in shadow or at low illumination", and what the array sees is solar
  // elevation, not the clock: at 32.65 N the window is 12.4 h in June and 8.3 h in November.
  'tx.sunElevationMinDeg': rule(
    10,
    'deg',
    `ADR-036: no TX in shadow or at low illumination; 10 deg solar elevation; ${POWER}`,
    'felix-bot',
    'at this threshold the daylight TX window is 12.4 h at the June solstice and 8.3 h in November',
  ),
  // The latitude and the day the flight model assumes when a caller does not name them. Both were
  // literals inside transmitsAt(); a number that decides whether the payload is on air belongs in
  // this file, where it can be corrected without touching code (Felix, PR #8 review).
  'site.latitudeDeg': rule(
    32.65,
    'deg',
    'felix-bot 2026-11-27 (PR #8 review): Funchal, the only site the game plays; used as the ' +
      'solar default when a caller names none. Was a literal 32.65 inside transmitsAt().',
    'felix-bot',
  ),
  'site.dayOfYear': rule(
    172,
    'day',
    'felix-bot 2026-11-27 (PR #8 review): 21 June, the summer solstice: the best case, so a plan ' +
      'built on it cannot be optimistic by accident. Pass a real date for a real flight. Was a ' +
      'literal 172 inside transmitsAt().',
    'felix-bot',
  ),
  'link.designPointM': rule(300000, 'm', 'conservative balloon link of the programme; felix-bot PR #1', 'felix-bot'),
  // Not range.peak (the 25 km ground hop of stages 1 to 3): a relay in which the balloon carries
  // the far horizon. felix-bot PR #1 review: 400 to 600 km; summit to summit the 4/3-earth line
  // of sight is 355.7 km.
  'range.balloonRelayM': rule(
    600000,
    'm',
    'felix-bot PR #1 review: balloon relay horizon 400 to 600 km from a summit (PR #5: 600 km from the summit)',
    'felix-bot',
    'band 400 to 600 km; 300 km over a boat is link.designPointM',
  ),
  // The radio that carries the island mesh and the balloons, also in the finale. Decided by
  // Felix (CLAUDE.md, 2026-11-26): Meshtastic on LoRa, the measured hardware. FIPS runs over IP,
  // Ethernet, BLE and Tor today; its radio transport is only planned upstream, so the game never
  // shows FIPS over LoRa or the balloons.
  'carrier.radio': rule<FinaleCarrier>(
    'meshtastic',
    'carrier id',
    'Felix, CLAUDE.md "Radio carrier" (2026-11-26); felix-bot supplies the hardware state',
    'felix-bot',
  ),
} as const satisfies Record<string, Stage4Rule<unknown>>;

/** Key of a stage 4 rule. */
export type Stage4RuleKey = keyof typeof STAGE4_RULES;

/** The radio carriers the mesh can show; FIPS is not one of them (see carrier.radio). */
export type FinaleCarrier = 'meshtastic';

/** Label and Builder notebook honesty note per carrier, with the real hardware state. */
export const CARRIERS: Record<FinaleCarrier, { label: string; honesty: 'measured'; note: string }> = {
  meshtastic: {
    label: 'Meshtastic on LoRa',
    honesty: 'measured',
    note:
      'Meshtastic on LoRa is real, shipping hardware. The balloon hop is not: the test balloon listens on 2.4 GHz and talks on 433 MHz, one burst a day, and nobody has run that relay end to end yet.',
  },
};

/**
 * The notebook line on FIPS next to the carrier: what it really runs on today. Source:
 * https://fips.network and https://github.com/jmcorgan/fips (MIT), per Felix 2026-11-26.
 */
export const FIPS_STATE =
  'FIPS peers encrypted and self-organising over IP, Ethernet, BLE and Tor today. Its radio transport is planned, not built.';

/** The carrier the mesh shows, from the data file. */
export function finaleCarrier(choice: FinaleCarrier = STAGE4_RULES['carrier.radio'].value): (typeof CARRIERS)[FinaleCarrier] {
  return CARRIERS[choice];
}