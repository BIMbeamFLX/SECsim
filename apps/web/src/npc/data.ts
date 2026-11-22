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
      'Your keys are your login. Everywhere. Forever. No pressure.',
      "Don't trust, verify. Especially my directions.",
      'Demo Day is Friday. Ship something. A toaster that runs a node counts.',
      'The Timechain never sleeps. I do. Badly.',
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
      'Hola! Coffee is upstairs. Chaos is everywhere.',
      'Need anything? Ask me. Need everything? Ask Gigi.',
      'Monday is the Walk, then the barbecue. Then we pretend our legs are fine.',
      'Friday is Demo Day. A bug presented with confidence is a feature.',
      "Table tennis is mandatory. I don't make the rules. I just keep the score.",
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
      'My agents held a meeting about the relay. Fourteen opinions, zero relays.',
      'I automated the dishes. Now a script blames the cat.',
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
    ],
  },
];
