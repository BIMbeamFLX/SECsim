/**
 * THE one data file of the mesh gameplay: every physical number and rule switch, each with its
 * unit, where it comes from and how far it can be trusted. Code reads `value` only.
 *
 * Almost everything here is a placeholder chosen for play feel, not a measurement. felix-bot
 * (the hardware programme) corrects values here from docs/MESH-REALITY.md without
 * touching code; see docs/MESH-GAMEPLAY.md, "How felix-bot plugs in". Level numbers (par, crate,
 * perches) are not physics and live in puzzles.data.ts.
 *
 * Stages 1 to 3 only (scooter, drone, boat). Nothing else belongs in this file.
 *
 * Round 16 took the radio sheet, the link budget floors, the airspace facts and the boat power
 * figures from felix-bot's PRs #1 to #5 (labsBIMbeam/SECsim); those rules say so in `source`.
 */

/** How far a value can be trusted. */
export type Confidence = 'placeholder' | 'rule-of-thumb' | 'felix-bot' | 'measured';

/** Delivery stage a rule first matters in: 1 scooter, 2 drone, 3 boat. */
export type Stage = 1 | 2 | 3;

/** One tunable value with its provenance. */
export interface Rule<T> {
  value: T;
  unit: string;
  /** Where the value comes from, in one line, for felix-bot and the docs; never shown. */
  source: string;
  /** Where the value comes from in player words: the notebook's Source column. */
  basis: string;
  confidence: Confidence;
  /** The Builder notebook shows a rule from this stage on. */
  stage: Stage;
  note?: string;
}

function rule<T>(
  value: T,
  unit: string,
  [basis, source]: readonly [string, string],
  confidence: Confidence = 'placeholder',
  stage: Stage = 1,
  note?: string,
): Rule<T> {
  if (note === undefined) return { value, unit, source, basis, confidence, stage };
  return { value, unit, source, basis, confidence, stage, note };
}

/** [basis for the player, source for felix-bot]. */
const FEEL = ['game tuning', 'game feel, not measured; awaiting felix-bot'] as const;
const INVENTED = ['game tuning', 'invented for the game; awaiting felix-bot'] as const;
const MEMORY = 'from memory, unverified; felix-bot to confirm';
const WORLD = ['our map of the island', 'our world (collage v5), not physics'] as const;
/** felix-bot's radio sheet (PR #5, MESH_RADIO in world/mesh/relay-boats.ts there). */
const RADIO_SHEET = ['radio datasheet', 'felix-bot radio sheet, PR #5 (MESH_RADIO: LoRa 868 MHz SF12 BW125)'] as const;
/** felix-bot's hull sheet (PR #3): invented figures, awaiting sources. */
const HULL_SHEET = ['game tuning', 'felix-bot PR #3 hull sheet; not sourced, placeholder'] as const;
/** The published aerodrome chart of Madeira airport. */
const EAIP =
  'eAIP Portugal LP-AD-2.LPMA AD 2.17 (https://ais.nav.pt), read 2026-11-26; from felix-bot PR #2, corrected';

/** Every rule by key. Keys are stable: code, the notebook and felix-bot refer to them. */
export const RULES = {
  // Band and preset: labels only, except the frequency used by the clearance formula.
  'band.label': rule('868 MHz (EU)', 'text', ['EU radio rules', `felix-bot hardware brief; ${MEMORY}`]),
  'band.frequencyMHz': rule(
    868,
    'MHz',
    ['EU radio rules', `felix-bot hardware brief; ${MEMORY}`],
    'placeholder',
    1,
    'used only by the clearance formula',
  ),
  'preset.label': rule('long and slow', 'text', ['everyday name', 'everyday name; real preset names: notebook only']),

  // Reach per mount class; a link is limited by its weaker end.
  'range.street': rule(500, 'm', FEEL),
  'range.balcony': rule(1200, 'm', FEEL),
  'range.roof': rule(4000, 'm', FEEL),
  'range.peak': rule(
    25000,
    'm',
    [
      'game tuning',
      'game cap for stages 1 to 3, kept by felix-bot (PR #1 review): 4/3-earth geometry allows 355.7 km ' +
        'summit to summit and 184.4 km summit to 2.5 m; the relay horizon of later stages is a separate key',
    ],
    'felix-bot',
  ),
  'range.sea': rule(15000, 'm', FEEL, 'placeholder', 3),
  'range.shakyFrom': rule(0.8, 'share of range', FEEL),
  'range.weakerEndRules': rule(true, 'flag', ['game rule', 'game rule: link reach = the smaller reach of both ends']),

  // Link budget in dB, behind the range caps above: the caps stay the game limit until
  // felix-bot tunes the budget. margin = tx + gains - path loss - diffraction - sensitivity.
  'radio.txPowerDbm': rule(22, 'dBm', RADIO_SHEET, 'felix-bot'),
  'radio.txAntennaDbi': rule(2, 'dBi', RADIO_SHEET, 'felix-bot'),
  'radio.rxAntennaDbi': rule(2, 'dBi', RADIO_SHEET, 'felix-bot'),
  'radio.sensitivityDbm': rule(
    -141.5,
    'dBm',
    ['radio datasheet', 'felix-bot radio sheet, PR #5: datasheet figure at SF12 BW125; bench measurement open'],
    'felix-bot',
  ),
  'link.fsplFormula': rule(
    'L = 20 log10(d) + 20 log10(f) + 32.44',
    'dB, with d in km and f in MHz',
    ['textbook formula', 'free-space path loss, felix-bot PR #5; verified 8 km 109.3 dB, 15 km 114.7 dB'],
    'felix-bot',
  ),
  'link.diffractionFormula': rule(
    'J(v) = 6.9 + 20 log10(sqrt((v - 0.1)^2 + 1) + v - 0.1), v = -sqrt(2) h / r1',
    'dB, 0 for v below -0.78',
    [
      'radio standard',
      'ITU-R P.526 single knife edge on the worst Fresnel clearance of sight.ts; replaces the step tables of PR #5',
    ],
    'rule-of-thumb',
  ),
  'link.worksFloorDb': rule(3, 'dB', RADIO_SHEET, 'felix-bot', 1, 'margin at or above this: a solid string'),
  'link.marginalFloorDb': rule(0, 'dB', RADIO_SHEET, 'felix-bot', 1, 'margin at or above this: shaky; below: none'),

  // Optimism: one declared knob for the whole mesh (felix-bot PR #4, shadow.ts). Play is what
  // the game runs on; honest switches every favour off, so the same code is a simulation.
  'realism.preset': rule<RealismId>(
    'play',
    'play or honest',
    ['game rule', 'felix-bot PR #4: optimism is a declared parameter; ?realism=honest or his cheat words switch'],
    'felix-bot',
  ),
  'realism.viewerBonusM': rule(
    4,
    'm',
    [
      'game tuning',
      'felix-bot PR #4 (0fd9135): calibrated on a real viewshed, 4 m keeps the same ridges blocking the same ' +
        'valleys (30 m sextupled coverage); coverage overlay only, honest uses 0',
    ],
    'felix-bot',
    2,
  ),
  'realism.grazeToleranceRad': rule(
    0.004,
    'rad',
    ['game tuning', 'felix-bot PR #4: a cell the ray grazes within this angle counts as seen in play; honest uses 0'],
    'felix-bot',
    2,
  ),

  // Antenna heights above the ground the mount stands on.
  'mount.handM': rule(1.5, 'm', FEEL),
  'mount.stakeM': rule(2, 'm', FEEL),
  'mount.mastSectionM': rule(2, 'm', FEEL),
  'mount.maxSections': rule(3, 'count', FEEL),
  'mount.scooterM': rule(2.5, 'm', FEEL, 'placeholder', 2, 'stage 1b: shown once the scooter mount exists'),
  'mount.shipMastM': rule(
    25,
    'm',
    ['game tuning', 'felix-bot PR #3 figure, below our ship model truck (28.9 m); was 14 m, the sloop'],
    'placeholder',
    3,
  ),
  'radio.boatMastM': rule(
    3,
    'm',
    RADIO_SHEET,
    'felix-bot',
    3,
    'whip on a small boat: our fishing and motor hulls have no mast',
  ),
  'mount.sloopMastM': rule(14, 'm', ['game tuning', `sloop masthead, felix-bot PR #3; ${FEEL[1]}`], 'placeholder', 3),

  // Hulls that carry a node (stage 3), one column per hull in boat.hulls order. felix-bot PR #3
  // hull sheet: invented figures, not sourced yet.
  'boat.hulls': rule<readonly ('pirate-ship' | 'sail' | 'motor' | 'fishing')[]>(
    ['pirate-ship', 'sail', 'motor', 'fishing'],
    'list of ids',
    ['game rule', 'hull ids of world/layers/harbour/boats.ts plus the pirate ship; felix-bot PR #3'],
    'placeholder',
    3,
  ),
  'boat.cruiseKn': rule([4, 6, 14, 8], 'kn', HULL_SHEET, 'placeholder', 3),
  'boat.burnLph': rule([4, 2, 18, 6], 'l/h', HULL_SHEET, 'placeholder', 3),
  'boat.fuelL': rule([6000, 120, 600, 400], 'l', HULL_SHEET, 'placeholder', 3),
  'boat.solarWp': rule([400, 200, 300, 120], 'Wp', HULL_SHEET, 'placeholder', 3),
  'boat.reserveH': rule(24, 'h', HULL_SHEET, 'placeholder', 3, 'fuel kept back to hold position'),

  // Line of sight.
  'sight.sampleStepM': rule(
    8,
    'm',
    ['our map of the island', 'fact of our data: the bay height grid has 8.0 m cells (meta.json)'],
    'measured',
  ),
  'sight.clearanceMode': rule<'fresnel' | 'constant'>('fresnel', 'fresnel or constant', ['game rule', 'design choice']),
  'sight.fresnelShare': rule(
    0.6,
    'share of first zone',
    ['radio rule of thumb', `radio rule of thumb; ${MEMORY}`],
    'rule-of-thumb',
  ),
  'sight.fresnelFormula': rule(
    'r = 17.32 * sqrt(d1 * d2 / (f * D))',
    'm, with d1, d2, D in km and f in GHz',
    ['textbook formula', `textbook form of the first Fresnel zone radius; ${MEMORY}`],
    'rule-of-thumb',
  ),
  'sight.clearanceConstM': rule(6, 'm', ['game tuning', `fallback for mode constant; ${FEEL[1]}`]),
  'sight.earthBulge': rule(
    false,
    'flag',
    ['simplification', 'simplification: flat earth; felix-bot decides for the sea stage'],
    'placeholder',
    3,
    'uses sight.earthK when on',
  ),
  'sight.earthK': rule(
    4 / 3,
    'factor',
    ['textbook value', 'standard atmosphere factor; confirmed by felix-bot PRs #1 to #5 (horizon sqrt(2kRh + h^2))'],
    'felix-bot',
    3,
  ),

  // What weakens or blocks a line.
  'loss.buildingsBlock': rule(true, 'flag', ['simplification', 'simplification: houses block fully; felix-bot to confirm']),
  'loss.forestFactor': rule(
    1,
    'x path length in forest',
    ['game tuning', `${INVENTED[1]}; 1 = off, 1.5 proposed for stage 2`],
    'placeholder',
    2,
  ),
  'loss.cloudRadioPenalty': rule(
    0,
    'share',
    ['game rule', 'design bet: the cloud belt hides the drone from its pilot, not the radio; felix-bot to confirm'],
    'placeholder',
    2,
  ),

  // Hops.
  'hops.budget': rule(3, 'hops', ['Meshtastic default', `Meshtastic default hop limit; ${MEMORY}`], 'rule-of-thumb'),
  'hops.max': rule(7, 'hops', ['Meshtastic setting', `Meshtastic maximum hop limit; ${MEMORY}`], 'rule-of-thumb'),

  // Airtime (stage 3).
  // Two sub-bands, one choice: the game plays on the 10 % sub-band; the 1 % sub-band is a
  // notebook line ("the band is busy, wait"), so a silent node never looks like a bug.
  'airtime.subBand': rule<'868.0-868.6' | '869.4-869.65'>(
    '869.4-869.65',
    'MHz',
    [
      'EU radio rules',
      'felix-bot PR #1 review: play on 869.4 to 869.65 MHz (10 %), the sub-band of the Meshtastic EU_868 ' +
        'default channel 869.525 MHz; 868.0 to 868.6 MHz allows 1 %',
    ],
    'felix-bot',
    3,
  ),
  'airtime.dutyCyclePct': rule(
    10,
    '%',
    ['EU radio rules', 'felix-bot PR #1 review: duty cycle of 869.4 to 869.65 MHz (ERC Rec 70-03); was 1 %'],
    'felix-bot',
    3,
    'of airtime.subBand',
  ),
  'airtime.busyBandPct': rule(
    1,
    '%',
    [
      'EU radio rules',
      'felix-bot PR #1 review: 868.0 to 868.6 MHz allows 1 %, 36 s an hour, 24 messages of 1.5 s; notebook only',
    ],
    'felix-bot',
    3,
  ),
  'airtime.hoarseAtLinks': rule(8, 'links', INVENTED, 'placeholder', 3),
  'airtime.messageS': rule(1.5, 's', INVENTED, 'placeholder', 3),

  // Power (stage 2).
  'power.batteryH': rule(24, 'h', INVENTED, 'placeholder', 2),
  'power.solarMinSunH': rule(
    3,
    'h per day',
    ['solar sizing', 'felix-bot PR #3 winter figure, more conservative than our 4 h'],
    'felix-bot',
    2,
  ),
  'power.boatRxW': rule(
    2,
    'W',
    ['radio datasheet', 'felix-bot PR #3: a listening receiver on a boat, 48 Wh per day'],
    'felix-bot',
    3,
  ),

  // Airspace over the game airport (stage 2, drones). world/frames.ts maps the real aerodrome
  // reference point into the game frame, where the circle covers the bay.
  'airspace.arp': rule('32 41 39 N, 16 46 41 W', 'text', ['air chart', `reference point; ${EAIP}`], 'felix-bot', 2),
  'airspace.ctrRadiusM': rule(9260, 'm', ['air chart', `CTR 5 NM circle on the ARP; ${EAIP}`], 'felix-bot', 2),
  'airspace.ctrCeilingM': rule(
    600,
    'm',
    ['air chart', `CTR SFC to 2000 ft ALT (609.6 m); ${EAIP}`],
    'felix-bot',
    2,
  ),
  'airspace.ctrClass': rule('C', 'text', ['air chart', `CTR airspace class; ${EAIP}`], 'felix-bot', 2),
  'airspace.tmaFloorM': rule(
    300,
    'm',
    ['air chart', `TMA 300 m to FL245, class C, two 40 NM arcs; AGL or AMSL open, asked felix-bot; ${EAIP}`],
    'felix-bot',
    2,
  ),

  // Our world, not physics.
  'cloud.baseM': rule(800, 'm', WORLD, 'measured', 2),
  'cloud.topM': rule(1600, 'm', WORLD, 'measured', 2),

  // Drone (stage 2).
  'drone.payloadNodes': rule(1, 'count', FEEL, 'placeholder', 2),
  'drone.flightS': rule(180, 's', FEEL, 'placeholder', 2),
  'drone.controlNeedsMesh': rule(true, 'flag', ['game rule', 'game rule, stage 2'], 'placeholder', 2),
  'drone.ceilingM': rule(
    120,
    'm',
    [
      'EU drone rules',
      'felix-bot PR #1 review: EASA open category, 120 m above ground (EU 2019/947); below the 300 m TMA floor, ' +
        'so a drone leaves the CTR sideways but never climbs out of the TMA',
    ],
    'felix-bot',
    2,
    'above ground',
  ),

  // Boat (stage 3).
  'sea.rollShakyDeg': rule(12, 'degrees', INVENTED, 'placeholder', 3),

  // Why a link can fail, as far as the player has met them; felix-bot adds real causes.
  'failure.causes': rule(
    ['hill', 'roof', 'far', 'skim', 'edge', 'low', 'flipped', 'hops'],
    'list of ids',
    ['game rule', 'game ids of stage 1; power, cloud and ship join with their stages; felix-bot adds real causes'],
  ),
} as const satisfies Record<string, Rule<unknown>>;

/** The two declared optimism presets of the mesh. */
export type RealismId = 'play' | 'honest';

/**
 * What a preset changes; only knobs the code reads. The link test (sight.ts) never gets a height
 * bonus: First Light is designed on the 60 % clearance. The bonus and the grazes belong to the
 * geometric coverage overlay (coverage.ts), a different state with its own name.
 */
export interface Realism {
  id: RealismId;
  /** Earth curvature in the link test. */
  earthBulge: boolean;
  /** Extra height of the viewing end in the coverage overlay, metres. */
  viewerBonusM: number;
  /** A ray grazing a land cell within this angle counts it as seen, radians; 0 forgives nothing. */
  grazeToleranceRad: number;
}

/** Play keeps the data file as it is; honest turns the bulge on and forgives nothing. */
export const REALISM: Record<RealismId, Realism> = {
  play: {
    id: 'play',
    earthBulge: RULES['sight.earthBulge'].value,
    viewerBonusM: RULES['realism.viewerBonusM'].value,
    grazeToleranceRad: RULES['realism.grazeToleranceRad'].value,
  },
  honest: { id: 'honest', earthBulge: true, viewerBonusM: 0, grazeToleranceRad: 0 },
};

/**
 * Names that switch to a preset: ours and felix-bot's cheat words (PR #4). Hyphens and spaces
 * are optional. Anything else keeps the data file's preset.
 */
export const REALISM_ALIASES: Record<string, RealismId> = {
  play: 'play',
  honest: 'honest',
  strict: 'honest',
  nofudge: 'honest',
  straightlines: 'honest',
  showmethetruth: 'honest',
  cypherpunkmode: 'honest',
};

/** Key of a rule. */
export type RuleKey = keyof typeof RULES;

/** All rule keys, in file order. */
export const RULE_KEYS = Object.keys(RULES) as RuleKey[];

/** The delivery stage the player has reached; the slice ships stage 1. */
export const STAGE_NOW: Stage = 1;

/** Mount classes with a reach of their own. */
export type ReachClass = 'street' | 'balcony' | 'roof' | 'peak' | 'sea';

/** Reach of a mount class, metres. */
export function reachOf(reachClass: ReachClass): number {
  return RULES[`range.${reachClass}`].value;
}
