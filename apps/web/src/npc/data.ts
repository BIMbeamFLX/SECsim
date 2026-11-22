import { BUILDER_DEPTH_FIXES } from '../player/avatar';
import type { CharacterTint } from '../player/avatar/model';
import type { NpcDef, NpcRanges } from './logic';

/** Sand jacket and pale blue eyes, so the stand-in never reads as the player figure. */
const PABLO_TINT: CharacterTint = { body: [9, 6.6, 3.4], glow: 0x6fd8ff };

/** Tunables shared by all NPCs. */
export const NPC = {
  ranges: { noticeM: 6, talkM: 3, nameNearM: 9, nameFarM: 13 } satisfies NpcRanges,
  /** Rate at which the body turns to its look target, 1/s. */
  bodyTurnRate: 1.6,
  /** Rate at which the head leads the body, 1/s. */
  headTurnRate: 5,
  headYawMaxRad: 0.7,
  colliderRadiusM: 0.3,
  /** Height of the name tag above the head, metres. */
  nameGapM: 0.1,
  /** Bob of a floating body (hoverM), metres, and its period, seconds. */
  bobM: 0.06,
  bobPeriodS: 2.8,
  talkKey: 'KeyT',
  talkKeyLabel: 'T',
} as const;

/**
 * All NPCs of the world. Gigi's lines are fiction, not quotes, and need his release. Pablo is a
 * placeholder host without likeness (opt-in open). BrainOrb and Franchovy are Street of SEC
 * roster characters (opt-in by registration); their lines are fiction in their canon voice.
 */
export const NPCS: readonly NpcDef[] = [
  {
    id: 'gigi',
    name: 'Gigi',
    model: 'gigi.glb',
    placeNr: 2,
    offsetX: -2.6,
    offsetZ: 0.4,
    facing: 0,
    // needs Gigi's release
    lines: [
      'gm. Yes, at every hour. Time zones are a social construct.',
      "Your key opens your door, signs your notes and is your name. Don't lose it in the sofa.",
      "Don't trust, verify. I said that to my coffee machine. It agreed. Suspicious.",
      'Demo Day is Friday. Ship one thing. Not fourteen. Fine, fourteen. One must work.',
      'The Timechain: a logbook, a new page about every ten minutes, no eraser. Unlike my diary.',
      'Cypherpunks write code. We write it on a pirate ship. The ship was not consulted.',
    ],
  },
  {
    // Host of the cohort. No opt-in yet: a recoloured Builder file stands in, no likeness.
    id: 'pablo',
    name: 'Pablo',
    model: 'builder.glb',
    tint: PABLO_TINT,
    depthFixes: BUILDER_DEPTH_FIXES,
    placeNr: 2,
    // Uphill of the arrival point, clear of the scooter's parking ring on the +x side.
    offsetX: 1.2,
    offsetZ: -3.8,
    facing: 0.3,
    lines: [
      'Hola! Coffee on the third floor. Chaos on all four.',
      'Need a quick answer? Ask me. Need a 40-minute answer? Ask literally anyone else.',
      'Monday is the Walk, then the barbecue. Somebody always explains relays to a goat.',
      "Table tennis is mandatory. It's the only thing here with a central authority. Me.",
      'Web 3 was a token. Web 4 was a waitlist. Web 5 is whatever works when the Wi-Fi dies.',
    ],
  },
  {
    // Roster flatmate, Old Town flat; owns the clanker LGTM. No skeleton: the
    // orb floats and bobs. The story moves them to the flat's door.
    id: 'brainorb',
    name: 'BrainOrb',
    model: 'brainorb.glb',
    heightM: 0.8,
    hoverM: 0.7,
    // The orb file faces backwards; without feet the loader cannot find its front.
    modelYawRad: Math.PI,
    placeNr: 3,
    offsetX: -1.2,
    offsetZ: -2,
    facing: 0,
    lines: [
      'My fourteen agents formed a crew. Then a mutiny. Then a committee. Still no relay.',
      'Hyperfocus report: I went to make tea. I built a relay. The water is still cold.',
      'Flat rule: say exactly what you mean. I will take it literally either way.',
      "Flat rule two: whoever breaks the Wi-Fi builds a mesh. That's how I ended up here.",
      "Context window full. Mine, not LGTM's. Please talk slower or in bullet points.",
      'One eye, one patch. Half the screen time, twice the trouble.',
    ],
  },
  {
    // Roster flatmate, Old Town flat; LLM doubter, barbecue chef (assumption). The story moves
    // him to the flat's door.
    id: 'franchovy',
    name: 'Franchovy',
    model: 'franchovy.glb',
    heightM: 1.8,
    placeNr: 3,
    offsetX: 1.2,
    offsetZ: -2,
    facing: 0,
    lines: [
      'Your agent says the steak is done. Your agent has never eaten.',
      'I take notes by hand. My notebook has never hallucinated.',
      'Monday is barbecue day. I grill, you verify.',
      "Don't touch the 24 words on the fridge. Not a recipe. A treasure map. Testnet.",
      "I signed the fridge note in ketchup. It doesn't verify. It's still dinner.",
      'My special interest this week is Minecraft. Last week too. Different server.',
    ],
  },
];
