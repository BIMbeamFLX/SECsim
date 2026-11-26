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
 */

/** How far a value can be trusted. */
export type Confidence = 'placeholder' | 'rule-of-thumb' | 'felix-bot' | 'measured';

/** One tunable value with its provenance. */
export interface Rule<T> {
  value: T;
  unit: string;
  /** Where the value comes from, in one line. */
  source: string;
  confidence: Confidence;
  note?: string;
}

function rule<T>(
  value: T,
  unit: string,
  source: string,
  confidence: Confidence = 'placeholder',
  note?: string,
): Rule<T> {
  if (note === undefined) return { value, unit, source, confidence };
  return { value, unit, source, confidence, note };
}

const FEEL = 'game feel, not measured; awaiting felix-bot';
const INVENTED = 'invented for the game; awaiting felix-bot';
const MEMORY = 'from memory, unverified; felix-bot to confirm';
const WORLD = 'our world (collage v5), not physics';

/** Every rule by key. Keys are stable: code, the notebook and felix-bot refer to them. */
export const RULES = {
  // Band and preset: labels only, except the frequency used by the clearance formula.
  'band.label': rule('868 MHz (EU)', 'text', `felix-bot hardware brief; ${MEMORY}`),
  'band.frequencyMHz': rule(
    868,
    'MHz',
    `felix-bot hardware brief; ${MEMORY}`,
    'placeholder',
    'used only by the clearance formula',
  ),
  'preset.label': rule('long and slow', 'text', 'everyday name; real preset names: notebook only'),

  // Reach per mount class; a link is limited by its weaker end.
  'range.street': rule(500, 'm', FEEL),
  'range.balcony': rule(1200, 'm', FEEL),
  'range.roof': rule(4000, 'm', FEEL),
  'range.peak': rule(25000, 'm', FEEL),
  'range.sea': rule(15000, 'm', FEEL, 'placeholder', 'stage 3'),
  'range.shakyFrom': rule(0.8, 'share of range', FEEL),
  'range.weakerEndRules': rule(true, 'flag', 'game rule: link reach = the smaller reach of both ends'),

  // Antenna heights above the ground the mount stands on.
  'mount.handM': rule(1.5, 'm', FEEL),
  'mount.stakeM': rule(2, 'm', FEEL),
  'mount.mastSectionM': rule(2, 'm', FEEL),
  'mount.maxSections': rule(3, 'count', FEEL),
  'mount.scooterM': rule(2.5, 'm', FEEL, 'placeholder', 'stage 1b'),
  'mount.shipMastM': rule(14, 'm', FEEL, 'placeholder', 'stage 3'),

  // Line of sight.
  'sight.sampleStepM': rule(
    8,
    'm',
    'fact of our data: the bay height grid has 8.0 m cells (meta.json)',
    'measured',
  ),
  'sight.roofStepM': rule(4, 'm', 'sampling choice: house outlines are narrower than a terrain cell'),
  'sight.clearanceMode': rule<'fresnel' | 'constant'>('fresnel', 'fresnel or constant', 'design choice'),
  'sight.fresnelShare': rule(
    0.6,
    'share of first zone',
    `radio rule of thumb; ${MEMORY}`,
    'rule-of-thumb',
  ),
  'sight.fresnelFormula': rule(
    'r = 17.32 * sqrt(d1 * d2 / (f * D))',
    'm, with d1, d2, D in km and f in GHz',
    `textbook form of the first Fresnel zone radius; ${MEMORY}`,
    'rule-of-thumb',
  ),
  'sight.clearanceConstM': rule(6, 'm', `fallback for mode constant; ${FEEL}`),
  'sight.earthBulge': rule(
    false,
    'flag',
    'simplification: flat earth; felix-bot decides for the sea stage',
    'placeholder',
    'uses sight.earthK when on',
  ),
  'sight.earthK': rule(4 / 3, 'factor', `standard atmosphere factor; ${MEMORY}`, 'rule-of-thumb'),

  // What weakens or blocks a line.
  'loss.buildingsBlock': rule(true, 'flag', 'simplification: houses block fully; felix-bot to confirm'),
  'loss.forestFactor': rule(
    1,
    'x path length in forest',
    `${INVENTED}; 1 = off, 1.5 proposed for stage 2`,
  ),
  'loss.cloudRadioPenalty': rule(
    0,
    'share',
    'design bet: the cloud belt hides the drone from its pilot, not the radio; felix-bot to confirm',
  ),
  'loss.seaWaterBlocks': rule(true, 'flag', `common knowledge; ${MEMORY}`, 'rule-of-thumb'),

  // Hops.
  'hops.budget': rule(3, 'hops', `Meshtastic default hop limit; ${MEMORY}`, 'rule-of-thumb'),
  'hops.max': rule(7, 'hops', `Meshtastic maximum hop limit; ${MEMORY}`, 'rule-of-thumb'),

  // Airtime (stage 3).
  'airtime.dutyCyclePct': rule(
    1,
    '%',
    `EU 868 MHz duty cycle; ${MEMORY}, per sub-band`,
    'rule-of-thumb',
  ),
  'airtime.hoarseAtLinks': rule(8, 'links', INVENTED),
  'airtime.messageS': rule(1.5, 's', INVENTED),

  // Power (stage 2).
  'power.batteryH': rule(24, 'h', INVENTED),
  'power.solarMinSunH': rule(4, 'h per day', INVENTED),

  // Our world, not physics.
  'cloud.baseM': rule(800, 'm', WORLD, 'measured'),
  'cloud.topM': rule(1600, 'm', WORLD, 'measured'),

  // Drone (stage 2).
  'drone.payloadNodes': rule(1, 'count', FEEL),
  'drone.flightS': rule(180, 's', FEEL),
  'drone.controlNeedsMesh': rule(true, 'flag', 'game rule, stage 2'),

  // Boat (stage 3).
  'sea.rollShakyDeg': rule(12, 'degrees', INVENTED),

  // Why a link can fail; felix-bot adds real causes.
  'failure.causes': rule(
    ['hill', 'roof', 'far', 'skim', 'edge', 'low', 'flipped', 'hops', 'power', 'cloud', 'ship'],
    'list of ids',
    'game ids; felix-bot adds real causes',
  ),
} as const satisfies Record<string, Rule<unknown>>;

/** Key of a rule. */
export type RuleKey = keyof typeof RULES;

/** All rule keys, in file order. */
export const RULE_KEYS = Object.keys(RULES) as RuleKey[];

/** Mount classes with a reach of their own. */
export type ReachClass = 'street' | 'balcony' | 'roof' | 'peak' | 'sea';

/** Reach of a mount class, metres. */
export function reachOf(reachClass: ReachClass): number {
  return RULES[`range.${reachClass}`].value;
}
