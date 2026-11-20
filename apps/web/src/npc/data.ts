import { BUILDER_DEPTH_FIXES } from '../player/avatar';
import type { CharacterTint } from '../player/avatar/model';
import type { NpcDef, NpcRanges } from './logic';

/** Sand jacket and pale blue eyes, so the stand-in never reads as the player figure. */
const PABLO_TINT: CharacterTint = { body: [5, 3.8, 2.4], glow: 0x6fd8ff };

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
 * All NPCs of the world. Lines are neutral placeholders until the story is scripted; they are
 * not quotes of the person a figure is modelled on.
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
    lines: [
      '[placeholder] gm.',
      '[placeholder] Welcome to the island.',
      '[placeholder] Demo day is Friday. Ship something.',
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
      '[placeholder] Hola! Welcome to the cohort.',
      '[placeholder] Need anything this week? Ask me.',
      '[placeholder] Table tennis after lunch. Everyone plays.',
    ],
  },
];
