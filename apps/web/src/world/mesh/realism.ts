/**
 * The optimism knobs, and the cheat codes that set them to zero.
 *
 * The game may be a little more generous than the world -- a hop that would be marginal on a bench
 * should feel like a hop that works, because a game that is merely pessimistic is not fun. But the
 * generosity has to live in ONE place, be visible, and be switchable off, or the game teaches
 * something false and cannot be used as a simulation.
 *
 * Every knob here is a factor or a margin that only makes the model more forgiving. Setting them
 * all to their honest values gives the model the bench would agree with: no extra margin, no
 * shortened path, no free clearance, real sensitivity, real gas.
 *
 * Cheat codes (see docs/MESH-CHEATS.md):
 *   honest        every knob to its honest value, and the HUD says so
 *   honest links  only the link margins back to real, keeps the friendly wind
 *   cheat list    prints the active settings
 */
import { MESH_RADIO, type MeshRadio } from './relay-boats';

/** One adjustable assumption, with the honest and the friendly value spelled out. */
export interface Knob {
  id: string;
  /** What it does to the model, one sentence. */
  what: string;
  /** The value a bench would agree with. */
  honest: number;
  /** The value the game ships with. */
  friendly: number;
}

/**
 * The knobs of the mesh simulation. Each one is a multiplier or an added margin, in the direction
 * the game is allowed to be generous.
 */
export const KNOBS: readonly Knob[] = [
  {
    id: 'linkMarginDb',
    what: 'Extra decibels on every hop. Buys range nobody measured.',
    honest: 0,
    friendly: 6,
  },
  {
    id: 'obstructionScale',
    what: 'Scales the terrain and building shadow. Below 1 makes ridges kinder.',
    honest: 1,
    friendly: 0.8,
  },
  {
    id: 'fresnelScale',
    what: 'Scales the zone that must stay clear. Below 1 is more forgiving of a graze.',
    honest: 1,
    friendly: 0.85,
  },
  {
    id: 'hopBudgetScale',
    what: 'Scales the allowed hop distance. Above 1 lets a shot reach further than it should.',
    honest: 1,
    friendly: 1.1,
  },
  {
    id: 'windKindness',
    what: 'Share of launches that get a helpful wind. The honest value is what the day gives.',
    honest: 0,
    friendly: 0.35,
  },
  {
    id: 'gasPurity',
    what: 'Helium purity the balloon is filled with. Party gas is 0.8, industrial 0.996.',
    honest: 0.996,
    friendly: 0.996,
  },
  {
    id: 'freeLiftG',
    what: 'Free lift of a launch, grams. The measured window is 5 to 7; below is snagging.',
    honest: 6,
    friendly: 6,
  },
];

/** Values of all knobs. */
export type Settings = Record<string, number>;

/** Everything honest: the model a bench would accept. */
export function honestSettings(): Settings {
  const out: Settings = {};
  for (const knob of KNOBS) out[knob.id] = knob.honest;
  return out;
}

/** Everything as the game ships it: a little generous, always. */
export function friendlySettings(): Settings {
  const out: Settings = {};
  for (const knob of KNOBS) out[knob.id] = knob.friendly;
  return out;
}

/** The radio a set of settings implies: extra margin, and the honest sensitivity. */
export function radioFor(settings: Settings, radio: MeshRadio = MESH_RADIO): MeshRadio {
  const extra = settings.linkMarginDb ?? 0;
  return {
    ...radio,
    // The friendly setting lowers the effective floor, which is the same as adding margin.
    sensitivityDbm: radio.sensitivityDbm - extra,
  };
}

/** A cheat code the player can type. Returns the settings, or undefined when unknown. */
export type CheatCode = 'honest' | 'honest links' | 'friendly' | 'cheat list';

/** Settings a cheat code applies, or undefined when the code is not one of ours. */
export function applyCheat(code: string): Settings | undefined {
  const clean = code.trim().toLowerCase();
  if (clean === 'honest') return honestSettings();
  if (clean === 'friendly') return friendlySettings();
  if (clean === 'honest links') {
    // Keep the friendly wind, but make every link honest: the useful middle setting.
    const out = friendlySettings();
    out.linkMarginDb = 0;
    out.obstructionScale = 1;
    out.fresnelScale = 1;
    out.hopBudgetScale = 1;
    return out;
  }
  return undefined;
}

/** Whether a set of settings is the honest one, for the HUD badge. */
export function isHonest(settings: Settings): boolean {
  return KNOBS.every((knob) => Math.abs((settings[knob.id] ?? knob.honest) - knob.honest) < 1e-9);
}

/** How optimistic a set of settings is, 0 = honest, higher = more generous; for the HUD badge. */
export function optimism(settings: Settings): number {
  let score = 0;
  for (const knob of KNOBS) {
    const value = settings[knob.id] ?? knob.friendly;
    const span = Math.abs(knob.friendly - knob.honest) || 1;
    score += Math.abs(value - knob.honest) / span;
  }
  return score;
}

/** One line of the cheat list, for the HUD or the console. */
export function describe(settings: Settings): string[] {
  return KNOBS.map((knob) => {
    const value = settings[knob.id] ?? knob.honest;
    const tag = Math.abs(value - knob.honest) < 1e-9 ? 'honest' : 'friendly';
    return `${knob.id} = ${value} (${tag}) — ${knob.what}`;
  });
}
