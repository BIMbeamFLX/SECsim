import { BUILDER_DEPTH_FIXES } from '../player/avatar';
import type { CharacterTint } from '../player/avatar/model';
import type { NpcDef, NpcRanges } from './logic';

/** Sand jacket and pale blue eyes, so the stand-in never reads as the player figure. */
const PABLO_TINT: CharacterTint = { body: [9, 6.6, 3.4], glow: 0x6fd8ff };
/** Kai, the invented nerd flatmate: teal hoodie, green eyes. */
const KAI_TINT: CharacterTint = { body: [1.2, 8, 6.8], glow: 0x7dff9a };
/** Mira, the invented artist flatmate: magenta jacket, warm yellow eyes. */
const MIRA_TINT: CharacterTint = { body: [9, 1.6, 6.4], glow: 0xffd35a };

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
  talkKey: 'KeyT',
  talkKeyLabel: 'T',
} as const;

/**
 * All NPCs of the world. Gigi's lines are fiction, not quotes, and need his release. Pablo is a
 * placeholder host without likeness (opt-in open). Kai and Mira are invented and anonymous.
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
    // Invented flatmate, anonymous; the story moves him to the flat's door.
    id: 'kai',
    name: 'Kai',
    model: 'builder.glb',
    tint: KAI_TINT,
    depthFixes: BUILDER_DEPTH_FIXES,
    heightM: 1.88,
    placeNr: 3,
    offsetX: -1.2,
    offsetZ: -2,
    facing: 0,
    lines: [
      'My agents held a meeting about the relay. Fourteen opinions, zero relays.',
      'I automated the dishes. Now a script blames the cat.',
      'Flat rule: whoever breaks the Wi-Fi fixes the Wi-Fi.',
    ],
  },
  {
    // Invented flatmate, anonymous; the story moves her to the flat's door.
    id: 'mira',
    name: 'Mira',
    model: 'builder.glb',
    tint: MIRA_TINT,
    depthFixes: BUILDER_DEPTH_FIXES,
    heightM: 1.62,
    placeNr: 3,
    offsetX: 1.2,
    offsetZ: -2,
    facing: 0,
    lines: [
      'I painted the Timechain once. Every block leans on the one before. Like me on coffee.',
      "Render time is meditation time. I'm extremely enlightened.",
      "Don't touch the note on the fridge. It's art. Probably.",
    ],
  },
];
