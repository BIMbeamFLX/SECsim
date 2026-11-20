import type { NpcDef, NpcRanges } from './logic';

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
];
