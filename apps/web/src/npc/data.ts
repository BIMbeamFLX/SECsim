import { BUILDER_FILE, ROSTER_DIR } from '../assets';
import { CAST } from './cast';
import { FLX } from './flx.data';
import type { NpcDef, NpcRanges } from './logic';

/**
 * Spot of the harbour flatmates, from the arrival point of location 4 (harbour and marina),
 * metres: on the quay by the pirate ship's berth, facing inland to whoever arrives. The harbour
 * flat is not placed yet; move them to its door once it is.
 */
const HARBOUR_PAIR = { x: 0, z: 9, facing: Math.PI } as const;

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
 * All NPCs of the world. Gigi's lines are fiction, not quotes, and need his release. Pablo is an
 * invented host without likeness (opt-in open). BrainOrb, Franchovy, BitBlitBoi and Shadrach
 * are Street of SEC roster characters (opt-in by registration); their lines are fiction in their
 * canon voice.
 */
export const NPCS: readonly NpcDef[] = [
  {
    id: 'jin',
    name: 'Jin',
    model: `${ROSTER_DIR}jin.glb`,
    heightM: 1.76,
    placeNr: 2,
    offsetX: -5.1,
    offsetZ: 1.6,
    facing: 0.9,
    lines: ['One fan. Write that down. That is the whole risk register.'],
  },
  {
    id: 'secrab',
    name: 'SECrab',
    model: `${ROSTER_DIR}secrab.glb`,
    heightM: 0.48,
    placeNr: 2,
    offsetX: -4.8,
    offsetZ: 3.5,
    facing: 1.2,
    lines: ['Not related to OpenClaw. Please stop asking.'],
  },
  {
    id: 'gigi',
    name: 'Gigi',
    model: 'models/gigi.glb',
    placeNr: 2,
    offsetX: -2.6,
    offsetZ: 0.4,
    facing: 0,
    lines: [
      // needs Gigi's release
      'gm. Yes, at every hour. Time zones are a social construct.',
      // needs Gigi's release
      "Your key opens your door, signs your notes and is your name. Don't lose it in the sofa.",
      // needs Gigi's release
      "Don't trust, verify. I said that to my coffee machine. It agreed. Suspicious.",
      // needs Gigi's release
      'Demo Day is Friday. Ship one thing. Not fourteen. Fine, fourteen. One must work.',
      // needs Gigi's release
      'The Timechain: a logbook, a new page about every ten minutes, no eraser. Unlike my diary.',
    ],
  },
  {
    // Host of the cohort. No opt-in yet: an invented cast figure stands in, no likeness.
    id: 'pablo',
    name: 'Pablo',
    model: CAST.pablo.file,
    heightM: CAST.pablo.heightM,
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
      'web3 was a token. web4 was a waitlist. web5 is whatever works when the Wi-Fi dies.',
    ],
  },
  {
    // flx600 hook: roster cohort member (opt-in by registration), the one with the joke nobody
    // should say in that moment. Lines and timing in flx.data.ts / flx.ts; the game swaps this
    // dialog for flx.dialog() so reactions and "FLX, no." work. heightM is an assumption.
    id: 'flx600',
    name: FLX.name,
    model: `${ROSTER_DIR}flx600.glb`,
    heightM: 1.8,
    placeNr: 2,
    // Clear of Pablo (1.2, -3.8) and the scooter ring, facing into the courtyard.
    offsetX: 2.8,
    offsetZ: -1,
    facing: 0,
    lines: FLX.quips.filter((quip) => quip.moment === 'talk').map((quip) => quip.line),
  },
  {
    // Roster flatmate, Old Town flat; owns the clanker LGTM. No skeleton: the
    // orb floats and bobs. The story moves them to the flat's door.
    id: 'brainorb',
    name: 'BrainOrb',
    model: `${ROSTER_DIR}brainorb.glb`,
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
    model: `${ROSTER_DIR}franchovy.glb`,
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
  {
    // Roster flatmate, harbour flat (not built yet): the debugger, the "why" hint tier. Stands
    // on the harbour front by the marina until the flat exists.
    id: 'bitblitboi',
    name: 'BitBlitBoi',
    model: `${ROSTER_DIR}bitblitboi.glb`,
    heightM: 1.78,
    placeNr: 4,
    offsetX: HARBOUR_PAIR.x - 1,
    offsetZ: HARBOUR_PAIR.z,
    facing: HARBOUR_PAIR.facing,
    lines: [
      'I test every spell twice. The second run is to rule out luck.',
      'Magic is code before you find the circuit underneath.',
      'My mushrooms blink when the relay drops. Better uptime than my sleep.',
    ],
  },
  {
    // Roster flatmate, harbour flat (not built yet): the early-net veteran, the "where" hint
    // tier, keeps old copies. Next to BitBlitBoi on the harbour front.
    id: 'shadrach',
    name: 'Shadrach',
    model: `${ROSTER_DIR}shadrach.glb`,
    heightM: 1.95,
    placeNr: 4,
    offsetX: HARBOUR_PAIR.x + 1,
    offsetZ: HARBOUR_PAIR.z,
    facing: HARBOUR_PAIR.facing,
    lines: [
      'I remember the net before the walled gardens. Guestbooks, no landlords.',
      'One tattoo map a night. Tonight: where the harbour relays should go.',
      'Locked protocol? I kept an old copy. I keep an old copy of everything.',
    ],
  },
];

/** The drum grill of the cowork courtyard (world/layers/landmarks/coworkTech.ts). */
const COURTYARD_GRILL = { x: 153.1, z: 728.6 } as const;

/**
 * The locals of week 1 (docs/W1-DEMO-SPEC.md 5.1), hidden from the start: the week 1 parts show
 * them on their day. Sandwich is a visiting SEC member. Zé wears a figure of the
 * CC0 cast, tinted a little towards his concept sheet (b3-ze, the sage shirt), and his world
 * cutout (cutouts/ze.webp) shows while it loads. The vendor stands as his world cutout alone,
 * cut from his approved b8-mv A-pose and served from the asset base (art2d
 * `cutouts-coffee-vendor`), so he looks like the face beside his lines.
 */
export const W1_NPCS: readonly NpcDef[] = [
  {
    // SEC member. The mask rides on the same cached skeleton and clips as the Builder.
    id: 'sandwich',
    name: 'Sandwich · The Napfather',
    model: BUILDER_FILE,
    heightM: 1.78,
    x: 174.6,
    z: 728.8,
    facing: -0.35,
    lines: [
      'Ok, how much of Madeira do you need to play table tennis?',
      'Why would the guy who wrote the ball physics ever need your private key?',
      'I’m still trying to get the ball to bounce correctly.',
      'Then give me the real link.',
    ],
  },
  {
    // Zé Espetada, the barbecue chef. He waits behind the courtyard grill, where Friday's
    // barbecue finds him; Monday's moves him to Câmara de Lobos.
    id: 'ze',
    name: 'Zé Espetada',
    model: CAST.waiter.file,
    heightM: 1.72,
    tint: { body: [0.88, 0.97, 0.88] },
    x: COURTYARD_GRILL.x - 0.9,
    z: COURTYARD_GRILL.z - 1,
    // Across the grill to where Friday's barbecue starts (+2.4, +2.6 from it).
    facing: Math.atan2(2.4, 2.6),
    lines: [
      'Your phone says the meat was ready twenty-one seconds ago.',
      'I gave it the tongs.',
      'It turned the screen sideways.',
      'There. Hear the fat hit the coals? That’s the alarm.',
    ],
  },
  {
    // The Market Hall coffee vendor; his name is open, so the tag says what he does. He waits
    // by the Market Hall until the heist puts him at his stall on Tuesday.
    id: 'coffee-vendor',
    name: 'Coffee vendor',
    // No model file: he is his cutout (see above), 1.7 m from soles to hair.
    model: '',
    heightM: 1.7,
    placeNr: 6,
    offsetX: 2.5,
    offsetZ: 1.5,
    facing: 0,
    lines: [
      'A clanker sent me a picture of ten thousand sats.',
      'I sent it a picture of a kilo of coffee.',
      'It gave me one star. “Couldn’t smell a thing.”',
      'You want the real bag? Park your scooter close. Otherwise my nephew delivers.',
      'He gets there before the receipt. He knows the stairs.',
    ],
  },
];

/** NPCs that stand hidden until a week 1 part shows them. */
export const HIDDEN_AT_BOOT: readonly string[] = W1_NPCS.map((def) => def.id);
