/**
 * Shot list of the opening cinematic as data (docs/INTRO.md section 4): seven chapters, from
 * the riddle card through the grey office, packing, the gate and its zine, seat 4A, the
 * approach and the touchdown to the pickup and the handover. Two looks (Felix 2026-11-26):
 * chapter 1, the grey office, is a light motion comic (pages of panels with lettering, grey
 * with orange as the only colour); the bridge shot `t10` drains the comic away, and every shot
 * after it is real 3D in the game look: no filter, full colour, the words in the subtitle box.
 * Change the story here, not in the engine; change words in script/lines.ts, never here: every
 * text is a line key.
 *
 * Studio sets use their own frame, metres, y up (see index.ts for the office layout). World
 * shots use the local world frame: x east, z south. A set can replace any track with
 * CinematicScene.track() or pose its own cameras per panel; the tracks here are the fallback.
 */
import type {
  HandoverSpec,
  PanelSpec,
  SfxCue,
  ShotSpec,
  TextCue,
  WarmView,
} from './engine/types';
import { cascadeStarts } from './scenes/cabin/stack-pose';
import { READING } from './script/reading';
import { lineText, pageReadS } from './script/text';

/**
 * First playable second (INTRO.md section 7), also the target of a skip: on the seafront,
 * Avenida do Mar, about 0.8 km by road before the flat (Felix 2026-11-26: "avoid long walking
 * and riding"; docs/FIRST-HOUR.md 4.1). Equal to HANDOVER.spawnHint snapped onto the road.
 */
const SPAWN = { x: 612, z: 1117.7, heading: -1.427 } as const;
export const INTRO_HANDOVER: HandoverSpec = {
  x: SPAWN.x,
  z: SPAWN.z,
  heading: SPAWN.heading,
  hours: 17.5,
  view: { yaw: SPAWN.heading + Math.PI - 0.45, pitch: 0.3, distance: 7 },
};

/** A point near the spawn: back metres behind the scooter, side to its right, y as given. */
function nearSpawn(back: number, side: number, y: number): [number, number, number] {
  const fx = Math.sin(SPAWN.heading);
  const fz = Math.cos(SPAWN.heading);
  return [SPAWN.x - fx * back - fz * side, y, SPAWN.z - fz * back + fx * side];
}

/**
 * World views rendered once the world is loaded, behind the studio shots or the hold before
 * shot 12: Funchal from the sea (shot 15), the airport
 * (17 to 24), the coast road (25) and the bay from its east edge (26, 27). On a cold shader
 * cache the first look at each costs seconds of main thread time. The airport and the coast
 * road lie on the collage island (offsets of the patches 'airport' and 'garajau').
 */
export const INTRO_WARM_VIEWS: readonly WarmView[] = [
  { position: [1400, 4, 3600], look: [700, 250, 1400], fov: 30 },
  { position: nearSpawn(40, -22, 40), look: nearSpawn(-900, 0, 20), fov: 50 },
  { position: [7725, 60, -275], look: [7025, 40, -975], fov: 55 },
  { position: [4350, 110, 1790], look: [4250, 70, 1690], fov: 50 },
  { position: nearSpawn(9, -2, 8), look: nearSpawn(-100, 0, 4), fov: 50 },
];

/** Studio shots of the office own their cameras (scenes/office/layout.ts); this is a stand-in. */
const OFFICE_TRACK = { kind: 'spline', path: [[0, 1.6, 3]], look: [0, 1.5, -1], fov: 50 } as const;

/** One WIDE panel, the 2.39:1 band of v1 inside the page margin. */
const WIDE: readonly PanelSpec[] = [{ id: 'main', rect: 'wide' }];
/** One FULL panel over the page area. */
const FULL: readonly PanelSpec[] = [{ id: 'main', rect: 'full' }];

/** Chapter 1 · FLOOR 4: from the riddle to "Who sent it?" (act 1, noir with orange). */
const CHAPTER_1: readonly ShotSpec[] = [
  {
    id: 'c00',
    nr: 0,
    chapter: 1,
    durationS: 7,
    scene: 'card',
    stage: 'studio',
    place: 'Riddle card',
    kind: 'page',
    camera: null,
    saturation: 0,
    palette: 'card',
    panels: [{ id: 'main', rect: 'splash', content: 'dom', borderless: true }],
    textAt: 0.2,
    text: [
      { key: 'card.c00.riddle.1', place: 'center' },
      { key: 'card.c00.riddle.2', place: 'center' },
      { key: 'card.c00.riddle.3', place: 'center' },
      { key: 'card.c00.credit', place: 'bottom-left' },
      { key: 'card.c00.sfx', pos: [0.9, 0.86] },
    ],
    sfx: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5].map((at) => ({ at, name: 'tick' as const })),
    ambience: 'none',
  },
  {
    id: 's01',
    nr: 1,
    chapter: 1,
    durationS: 3,
    scene: 'office',
    stage: 'studio',
    place: 'Office, tube light',
    camera: OFFICE_TRACK,
    saturation: 0,
    palette: 'noir',
    panels: WIDE,
    textAt: 0.7,
    text: [
      { key: 'office.s01.sfx.1', at: 0.2, pos: [0.32, 0.16] },
      { key: 'office.s01.sfx.2', at: 0.85, pos: [0.64, 0.13] },
      { key: 'office.s01.cap', place: 'top-left' },
    ],
    sfx: [
      { at: 0.2, name: 'buzz' },
      { at: 0.85, name: 'buzz' },
    ],
    ambience: 'office',
    music: 'INTRO_GREY',
    waitAll: true,
    hold: 'hold.clockin',
    holdSub: 'hold.clockin.sub',
    out: 'slide',
  },
  {
    id: 's02',
    nr: 2,
    chapter: 1,
    durationS: 5,
    scene: 'office',
    stage: 'studio',
    place: 'Office, aisle dolly',
    camera: OFFICE_TRACK,
    saturation: 0,
    palette: 'noir',
    panels: WIDE,
    textAt: 0.6,
    text: [
      { key: 'office.s02.cap', place: 'top-left' },
      { key: 'office.s02.sign.plaque', prop: true },
      { key: 'office.s02.poster', prop: true },
      { key: 'office.s02.poster.fine', prop: true },
      { key: 'office.s02.sign.pillar', prop: true },
      { key: 'office.s02.sfx', at: 1.4, pos: [0.2, 0.7] },
    ],
  },
  {
    id: 's03',
    nr: 3,
    chapter: 1,
    durationS: 5,
    scene: 'office',
    stage: 'studio',
    place: 'Clock, lift, floor',
    camera: OFFICE_TRACK,
    saturation: 0,
    palette: 'noir',
    panels: [
      { id: 'clock', rect: [0, 0, 0.26, 0.47], shape: 'round' },
      { id: 'lift', rect: [0.285, 0, 0.21, 0.47], content: 'still', appear: 1.05, stillAt: 1.6 },
      { id: 'floor', rect: [0, 0.51, 1, 0.49], appear: 1.9 },
    ],
    textAt: 1.3,
    text: [
      { key: 'office.s03.sfx.tick', at: 1.0, panel: 'clock', pos: [0.76, 0.2] },
      { key: 'office.s03.sfx.lift', at: 1.1, panel: 'lift', pos: [0.5, 0.1] },
      { key: 'office.s03.sfx.pop', at: 2.35, panel: 'floor', pos: [0.58, 0.18] },
      { key: 'office.s03.cap', panel: 'page', place: 'top-right' },
    ],
    sfx: [
      { at: 1.0, name: 'tick' },
      { at: 1.1, name: 'chime' },
      { at: 2.35, name: 'pop' },
    ],
  },
  {
    id: 's05',
    nr: 5,
    chapter: 1,
    durationS: 7,
    scene: 'office',
    stage: 'studio',
    place: 'Meeting room',
    camera: OFFICE_TRACK,
    saturation: 0,
    palette: 'noir',
    panels: WIDE,
    text: [
      { key: 'office.s05.board', prop: true },
      { key: 'office.s05.board.axis', prop: true },
      { key: 'office.s05.board.note', prop: true },
      'office.s05.manager',
      'office.s05.colleague',
      // Their voice is a ledger (rule 1.13): Momo's agent, quoted with its source (quotes.ts).
      { key: 'quote.momo.q4', anchor: 'LEDGER', place: 'top-left' },
    ],
    out: 'slide',
  },
  {
    id: 's05b',
    nr: 5,
    chapter: 1,
    durationS: 6.5,
    scene: 'office',
    stage: 'studio',
    place: 'Voice switch',
    camera: OFFICE_TRACK,
    saturation: 0,
    palette: 'noir',
    panels: [
      { id: 'left', rect: [0, 0, 0.494, 0.86] },
      { id: 'right', rect: [0.506, 0, 0.494, 0.86] },
    ],
    text: [
      { key: 'office.s05b.scarf', panel: 'left', off: 3.2 },
      { pause: 0.55 },
      { key: 'office.s05b.switch', prop: true },
      { key: 'office.s05b.sfx', at: 3.2, panel: 'right', pos: [0.62, 0.3] },
      { key: 'office.s05b.monitor', at: 3.3, panel: 'left', anchor: 'SCARF_SCREEN' },
      { key: 'office.s05b.cap', panel: 'page', place: 'bottom' },
    ],
    sfx: [{ at: 3.2, name: 'click' }],
  },
  {
    id: 's05c',
    nr: 5,
    chapter: 1,
    durationS: 5.5,
    scene: 'office',
    stage: 'studio',
    place: 'Kitchen, pizza',
    camera: OFFICE_TRACK,
    saturation: 0,
    palette: 'noir',
    panels: [
      { id: 'main', rect: 'full' },
      { id: 'insert', rect: [0.64, 0.05, 0.32, 0.44], appear: 2.8 },
    ],
    text: [
      { key: 'office.s05c.box', prop: true },
      'office.s05c.manager',
      { key: 'office.s05c.sfx', at: 0.7, pos: [0.3, 0.72] },
      { key: 'office.s05c.colleague', panel: 'insert' },
    ],
    sfx: [{ at: 0.7, name: 'printer' }],
    out: 'grow',
  },
  {
    id: 'mg1',
    nr: 6,
    chapter: 1,
    durationS: 12,
    scene: 'office',
    stage: 'studio',
    place: 'DECLINE!',
    kind: 'play',
    minigame: { id: 'decline', role: 'play' },
    camera: OFFICE_TRACK,
    saturation: 0,
    keepOrange: true,
    palette: 'noir',
    panels: [{ id: 'main', rect: 'full', content: 'still' }],
    textAt: 0,
    hold: 'hold.mg1',
    text: [
      { key: 'mg1.verb', place: 'top-left' },
      // Drawn by the game (minigames/decline-view.ts): cards, stamps, sound words.
      { key: 'mg1.sender', prop: true },
      { key: 'mg1.card.1', prop: true },
      { key: 'mg1.card.2', prop: true },
      { key: 'mg1.card.3', prop: true },
      { key: 'mg1.card.4', prop: true },
      { key: 'mg1.card.5', prop: true },
      { key: 'mg1.card.5.fine', prop: true },
      { key: 'mg1.card.6', prop: true },
      { key: 'mg1.card.7', prop: true },
      { key: 'mg1.card.8', prop: true },
      { key: 'mg1.accept', prop: true },
      { key: 'mg1.stamp.mandatory', prop: true },
      { key: 'mg1.sfx.decline', prop: true },
      { key: 'mg1.sfx.flower', prop: true },
      { key: 'mg1.sfx.accept', prop: true },
      { key: 'mg1.sfx.tick', prop: true },
    ],
  },
  {
    id: 'mg1r',
    nr: 6,
    chapter: 1,
    durationS: 6.5,
    scene: 'office',
    stage: 'studio',
    place: 'DECLINE! result',
    kind: 'result',
    minigame: { id: 'decline', role: 'result' },
    camera: OFFICE_TRACK,
    saturation: 0,
    keepOrange: true,
    palette: 'noir',
    panels: [{ id: 'main', rect: 'full', content: 'still' }],
    // The day's invitations stand readable first (declined ones struck through), then the line.
    textAt: 2.5,
    text: [
      // Bottom right, over the desk: the day's cards above stay readable.
      { key: 'mg1.result.none', place: 'bottom-right' },
      // {minutes} comes from the result (30 per declined card); '240' is the longest value.
      { key: 'mg1.result.some', place: 'bottom-right', values: { minutes: '240' } },
    ],
  },
  {
    id: 's07',
    nr: 7,
    chapter: 1,
    durationS: 4,
    scene: 'office',
    stage: 'studio',
    place: 'Desk, phone',
    camera: OFFICE_TRACK,
    saturation: 0,
    keepOrange: true,
    palette: 'noir',
    panels: FULL,
    textAt: 0.2,
    text: [
      { key: 'office.s07.sfx', at: 0.95, pos: [0.33, 0.6] },
      { key: 'office.s07.it', anchor: 'MONITOR' },
    ],
    sfx: [{ at: 1.0, name: 'phone' }],
    out: 'break',
  },
  {
    id: 's08',
    nr: 8,
    chapter: 1,
    durationS: 10,
    scene: 'office',
    stage: 'studio',
    place: 'Phone, the note',
    kind: 'prompt',
    camera: OFFICE_TRACK,
    saturation: 0,
    keepOrange: true,
    palette: 'noir',
    panels: FULL,
    text: [
      'phone.s08.from',
      { key: 'phone.s08.seal', prop: true },
      'phone.s08.text',
      { key: 'phone.s08.button', prop: true },
      { key: 'office.s08.sfx', at: 8.55, pos: [0.16, 0.3] },
    ],
    sfx: [{ at: 8.55, name: 'cough' }],
    prompt: {
      from: 'phone.s08.from',
      text: 'phone.s08.text',
      button: 'phone.s08.button',
      seal: 'phone.s08.seal',
      autoAfterS: 9,
    },
  },
  {
    id: 's08b',
    nr: 8,
    chapter: 1,
    durationS: 10,
    scene: 'office',
    stage: 'studio',
    place: 'Phone, seal genuine; printer',
    kind: 'prompt',
    camera: OFFICE_TRACK,
    saturation: 0,
    keepOrange: true,
    palette: 'noir',
    panels: FULL,
    text: [
      'phone.s08b.seal',
      // The definition of npub stands alone for at least 4.5 s before anything new appears.
      { key: 'office.s08b.cap', place: 'bottom-left' },
      { key: 'phone.s08b.ticket', prop: true },
      { key: 'phone.s08b.zine', prop: true },
      { key: 'office.s08b.sfx', at: 8.4, pos: [0.74, 0.58] },
    ],
    sfx: [
      { at: 7.6, name: 'printer' },
      { at: 8.4, name: 'chunk' },
    ],
    prompt: {
      from: 'phone.s08.from',
      text: 'phone.s08b.seal',
      button: null,
      seal: 'phone.s08.seal',
      chips: ['phone.s08b.ticket', 'phone.s08b.zine'],
      chipsAtS: 7.55,
      autoAfterS: 0,
    },
  },
  {
    id: 's09',
    nr: 9,
    chapter: 1,
    durationS: 5,
    scene: 'office',
    stage: 'studio',
    place: 'Office, out of office',
    camera: OFFICE_TRACK,
    saturation: 0,
    palette: 'noir',
    panels: [
      { id: 'main', rect: 'wide' },
      { id: 'insert', rect: [0.7, 0.66, 0.27, 0.31], appear: 0.6 },
    ],
    text: [
      { key: 'office.s09.sfx.chair', at: 0.2, pos: [0.36, 0.64] },
      { key: 'office.s09.screen', prop: true },
      { key: 'office.s09.manager', anchor: 'MANAGER_EXIT' },
      { key: 'office.s09.badge', anchor: 'BADGE' },
      { key: 'office.s09.sfx.beep', at: 2.6, pos: [0.82, 0.32] },
      { key: 'office.s09.sfx.doors', at: 4.75, pos: [0.88, 0.62] },
    ],
    sfx: [
      { at: 0.2, name: 'whirr' },
      { at: 2.6, name: 'beep' },
      { at: 4.75, name: 'klonk' },
    ],
    out: 'slide',
  },
  {
    id: 's09b',
    nr: 9,
    chapter: 1,
    durationS: 11,
    scene: 'office',
    stage: 'studio',
    place: 'Lift, field guide',
    kind: 'page',
    camera: OFFICE_TRACK,
    saturation: 0,
    palette: 'zine',
    panels: [
      { id: 'strip', rect: [0, 0, 1, 0.17], content: 'dom' },
      { id: 'back', rect: [0, 0.2, 1, 0.8], content: 'dom' },
    ],
    text: [
      { key: 'zine.back.title', prop: true },
      'zine.back.1',
      'zine.back.2',
      'zine.back.3',
      'zine.back.4',
      'zine.back.foot',
    ],
    sfx: [{ at: 0.2, name: 'flip' }],
  },
  {
    id: 's09c',
    nr: 9,
    chapter: 1,
    durationS: 3.5,
    scene: 'office',
    stage: 'studio',
    place: 'Zine cover, the seal',
    kind: 'page',
    camera: OFFICE_TRACK,
    saturation: 0,
    keepOrange: true,
    palette: 'zine',
    panels: [{ id: 'cover', rect: 'full', content: 'dom' }],
    text: [
      { key: 'zine.cover.seal', prop: true },
      { key: 'office.s09c.cap', place: 'bottom-left' },
      { key: 'office.s09c.sfx', at: 2.6, pos: [0.86, 0.14] },
    ],
    sfx: [{ at: 2.6, name: 'ding' }],
    out: 'turn',
  },
];

/** PACK! up close: the open case from the foot of the bed, the things land in it (s10). */
const PACK_CLOSE = { position: [0.72, 1.62, 1.6], look: [0.1, 0.55, 0.02], fov: 40 } as const;

/** The player on the closed lid, from the foot end: window and head wall behind (s10). */
const PACK_SIT = { position: [1.5, 1.45, 2.55], look: [0.15, 0.92, 0.12], fov: 40 } as const;

/** Where the bridge's push-in ends and s10 starts: the bedroom from its door. */
const BEDROOM_NEAR = { position: [1.0, 1.5, 2.95], look: [0.1, 0.72, 0], fov: 42 } as const;

/** Seconds of the page turn before the bridge's drain: the zine cover swings away first. */
const BRIDGE_TURN_S = 1;

/** Id of the bridge shot: the comic of the office turns into the real world. */
export const BRIDGE_ID = 't10';

/**
 * The bridge out of the office (Felix 2026-11-26): the zine cover swings away like a page (1 s)
 * and the bedroom stands there as a grey comic panel, the orange suitcase on the bed its only
 * colour, the camera pushing in from the door. From the suitcase a wet edge runs outwards: ink,
 * grey wash and paper drain away behind it, sunlight and colour are there, and the panel grows
 * to the full screen. 2.3 s, no flash; N and Esc skip it like any shot.
 */
const BRIDGE: ShotSpec = {
  id: BRIDGE_ID,
  nr: 10,
  chapter: 2,
  durationS: 3.6,
  scene: 'packing',
  stage: 'studio',
  place: 'Bedroom: the grey drains away',
  camera: {
    kind: 'keys',
    keys: [
      { at: 0, position: [1.5, 1.42, 3.5], look: [0.1, 0.78, 0], fov: 42 },
      { at: 3.6, ...BEDROOM_NEAR, ease: 'linear' },
    ],
  },
  saturation: 0,
  keepOrange: true,
  palette: 'noir',
  letterbox: false,
  panels: FULL,
  drain: { atS: BRIDGE_TURN_S, forS: 2.3, from: ['CASE_A', 'CASE_B'] },
  sfx: [{ at: BRIDGE_TURN_S, name: 'whoosh' }],
  ambience: 'none',
  music: 'INTRO_LIFT',
};

/**
 * Chapter 2 · PACKING (act 2): PACK! as a short animation, no input (Felix 2026-11-26, "just
 * animate it through"). From the door the camera closes in on the open case while one laptop,
 * the knot of 14 cables (SPROING), a second laptop, the MANDATORY bat and the antenna FOR LATER
 * fly in; the lid slams on the antenna and bounces back; the camera backs off, the player drops
 * onto the lid (KA-CHUNK!), the tape goes round (RRRIP). The clock is PACK_TIMES of
 * scenes/packing/layout.ts; the sound times below follow it (tests check both).
 */
const CHAPTER_2: readonly ShotSpec[] = [
  {
    id: 's10',
    nr: 10,
    chapter: 2,
    durationS: 5,
    scene: 'packing',
    stage: 'studio',
    place: 'Bedroom: PACK!',
    camera: {
      kind: 'keys',
      keys: [
        { at: 0, ...BEDROOM_NEAR },
        { at: 1.1, ...PACK_CLOSE, ease: 'smooth' },
        {
          at: 2.8,
          position: [0.66, 1.58, 1.52],
          look: [0.08, 0.55, 0.02],
          fov: 40,
          ease: 'linear',
        },
        { at: 3.35, ...PACK_SIT, ease: 'inOutQuad' },
        { at: 5, position: [1.44, 1.43, 2.45], look: PACK_SIT.look, fov: 40, ease: 'linear' },
      ],
    },
    saturation: 0.1,
    palette: 'pack',
    keepOrange: true,
    panels: FULL,
    text: [
      // On the things themselves (packing/atlas.ts paints them).
      { key: 'pack.tag.cables', prop: true },
      { key: 'pack.tag.bat', prop: true },
      { key: 'pack.tag.antenna', prop: true },
      { key: 'pack.sfx.knot', at: 1.2, pos: [0.62, 0.34] },
      { key: 'pack.sfx.sit', at: 3.65, pos: [0.36, 0.22] },
      { key: 'pack.sfx.tape', at: 4.15, pos: [0.7, 0.62] },
    ],
    sfx: [
      { at: 0.8, name: 'tok' },
      { at: 1.2, name: 'sproing' },
      { at: 1.65, name: 'tok' },
      { at: 2.1, name: 'plink' },
      { at: 2.8, name: 'click' },
      { at: 3.12, name: 'boing' },
      { at: 3.65, name: 'chunk' },
      { at: 4.15, name: 'rip' },
    ],
    ambience: 'none',
    out: 'slide',
  },
];

/** Studio shots of the cabin pose their own cameras per panel (scenes/cabin/layout.ts). */
const CABIN_TRACK = {
  kind: 'spline',
  path: [[-1.08, 1.4, -0.14]],
  look: [-1.2, 0.71, -0.56],
  fov: 46,
} as const;

/**
 * STACK! v2: one live panel over the whole screen (as mg4r); the cabin films the game in 3D
 * from its state and the view lays the HUD on top (ring, tags, key hints).
 */
const STACK_PAGE: readonly PanelSpec[] = [{ id: 'main', rect: 'full' }];

/** Ten clicks of the rebuilt tower: fast, quiet, the tk of s14 ahead of time. */
function clicks(from: number, every: number, gain = 1): SfxCue[] {
  return Array.from({ length: 10 }, (_, i): SfxCue => ({ at: from + i * every, name: 'click', gain }));
}

/** SEAL!: the tray above, the three routes of the napkin below. */
const SEAL_PAGE: readonly PanelSpec[] = [
  { id: 'main', rect: [0, 0, 1, 0.6], content: 'still' },
  ...['r1', 'r2', 'r3'].map(
    (id, i): PanelSpec => ({ id, rect: [i * 0.338, 0.63, 0.324, 0.37], content: 'dom' }),
  ),
];

/** The arrival set films the key toss with its own camera; this track is a stand-in. */
const KEY_TOSS = {
  kind: 'spline',
  path: [
    [12466, 60, -4446],
    [12470, 61, -4444],
  ],
  look: [12478, 60, -4440],
  fov: 38,
} as const;

/** Seconds of a zine page before its words count: the turn of the page before. */
export const ZINE_TURN_S = 0.2;

/** Line keys of a page's texts (pauses skipped). */
function keysOf(text: readonly TextCue[]): string[] {
  return text.flatMap((cue) =>
    typeof cue === 'string' ? [cue] : 'pause' in cue ? [] : [cue.key],
  );
}

/**
 * Seconds a page of printed words needs: every word on it, signs and margin notes included
 * (jury 2026-11-22: the Nostr page turned before its two sentences and its small print were
 * read), from the turn of the page before, plus the tail of rule 1.10.
 */
export function printedPageS(keys: readonly string[]): number {
  return ZINE_TURN_S + pageReadS(keys.map((key) => lineText(key))) + READING.tailS;
}

/** A zine page over the soft cabin: the cabin as a blurred still, the page as DOM. */
const ZINE_PAGE: readonly PanelSpec[] = [
  { id: 'bg', rect: 'splash', content: 'still', borderless: true, look: 'soft' },
  { id: 'sheet', rect: [0.09, 0, 0.82, 1], content: 'dom' },
];

/**
 * One page of the zine: it turns by itself after its reading time plus a page turn
 * (ZINE_TURN_S), or earlier on a click, the right arrow or Enter; the left arrow goes back.
 */
function zinePage(id: string, text: readonly TextCue[], out: ShotSpec['out']): ShotSpec {
  return {
    id,
    nr: 11,
    chapter: 3,
    durationS: printedPageS(keysOf(text)),
    scene: 'cabin',
    stage: 'studio',
    place: `Zine page ${id}`,
    kind: 'page',
    camera: CABIN_TRACK,
    saturation: 0.2,
    palette: 'zine',
    panels: ZINE_PAGE,
    advance: 'click',
    // The page turns over the first moment; its words count from here (INTRO.md: zine).
    textAt: ZINE_TURN_S,
    text,
    sfx: [{ at: 0.02, name: 'flip' }],
    out,
  };
}

/** The words in the seat pocket (s11p); the twelve fake seed words are a picture, not read. */
const SEAT_POCKET = [
  'cabin.s11.brochure.2',
  'cabin.s11.brochure.fine',
  'cabin.s11.safety',
] as const;

/** Chapter 3 · THE GATE: the grey passenger, the alumnus, permission, the zine (act 2). */
const CHAPTER_3: readonly ShotSpec[] = [
  {
    id: 's11',
    nr: 11,
    chapter: 3,
    durationS: 7.5,
    scene: 'cabin',
    stage: 'studio',
    place: 'Cabin at the gate',
    camera: CABIN_TRACK,
    saturation: 0.2,
    palette: 'gate',
    ambience: 'cabin',
    panels: FULL,
    text: [
      { key: 'cabin.s11.pilot.1', panel: 'main', anchor: 'GRILLE' },
      { key: 'cabin.s11.attendant', panel: 'main', anchor: 'GRILLE' },
      // The cover of the grey passenger's brochure; its product page is in the seat pocket.
      { key: 'cabin.s11.brochure.1', panel: 'main', anchor: 'BROCHURE' },
    ],
  },
  {
    // The seat pocket, its own beat (jury 2026-11-22: 339 characters in 7.7 s on one page).
    // A click, the right arrow or Enter turns on early; otherwise it stays for its words.
    id: 's11p',
    nr: 11,
    chapter: 3,
    durationS: printedPageS(SEAT_POCKET),
    scene: 'cabin',
    stage: 'studio',
    place: 'Seat pocket: brochure and safety card',
    kind: 'page',
    camera: CABIN_TRACK,
    saturation: 0.2,
    palette: 'gate',
    advance: 'click',
    // Two wide strips, the aspect the insets are drawn for (about 2.8 : 1).
    panels: [
      { id: 'brochure', rect: [0.15, 0.02, 0.7, 0.46], content: 'dom' },
      { id: 'safety', rect: [0.15, 0.52, 0.7, 0.46], content: 'dom', appear: 0.6 },
    ],
    // Drawn by the cabin set (art/insets.ts): the brochure's product page and the safety card.
    text: [...SEAT_POCKET, 'cabin.s11.seed'].map((key) => ({ key, prop: true })),
    sfx: [{ at: 0.02, name: 'flip' }],
  },
  {
    id: 's11b',
    nr: 11,
    chapter: 3,
    durationS: 6.5,
    scene: 'cabin',
    stage: 'studio',
    place: 'Seat 4B: gm',
    camera: CABIN_TRACK,
    saturation: 0.2,
    // The alumnus' orange hoodie is the only colour at the gate, like the phone on Floor 4.
    keepOrange: true,
    palette: 'gate',
    // One picture: the player looks up from the seat pocket and seat 4B is taken.
    panels: FULL,
    textAt: 1,
    text: [
      'cabin.s11b.gm',
      // The thought goes when the answer comes, so the answer has its place.
      { key: 'cabin.s11b.think', until: 2.75 },
      'cabin.s11b.state',
      { key: 'cabin.s11b.shirt', at: 1, anchor: 'NEIGHBOUR_CHEST' },
    ],
  },
  {
    id: 's11c',
    nr: 11,
    chapter: 3,
    durationS: 7,
    scene: 'cabin',
    stage: 'studio',
    place: 'Permission',
    camera: CABIN_TRACK,
    saturation: 0.2,
    keepOrange: true,
    palette: 'gate',
    panels: FULL,
    text: ['cabin.s11b.metoo', { key: 'cabin.s11c.delay', anchor: 'GRILLE' }, 'cabin.s11c.story'],
    out: 'grow',
  },
  {
    ...zinePage('z0', ['zine.z0.title', { key: 'zine.z0.sub', prop: true }], 'turn'),
    // Behind the still cover the world draws the short final once: the collage island links
    // its programs here, where a stall shows as a still page, and not in the crosswind (s16).
    prewarm: 's17',
  },
  zinePage(
    'z1',
    ['zine.z1.text', 'zine.z1.stamp', { key: 'zine.z1.margin', prop: true }],
    'turn',
  ),
  zinePage('z2', ['zine.z2.text', 'zine.z2.door'], 'turn'),
  zinePage(
    'z3',
    ['zine.z3.text', 'zine.z3.boats', { key: 'zine.z3.doors', prop: true }],
    'turn',
  ),
  zinePage(
    'z4',
    [
      'zine.z4.text',
      { key: 'zine.z4.pumpkin', panel: 'sheet', anchor: 'PUMPKIN' },
      'zine.z4.answer',
      { key: 'zine.z4.margin', prop: true },
    ],
    'turn',
  ),
  zinePage(
    'z5',
    [
      'zine.z5.text',
      'zine.z5.rule',
      { key: 'zine.z5.colours', prop: true },
      { key: 'zine.z5.small', prop: true },
    ],
    'turn',
  ),
  // The grey of the last photocopy carries over into the cloud deck.
  zinePage('z6', ['zine.z6.text', 'zine.z6.stamp', { key: 'zine.z6.margin', prop: true }], 'match'),
];

/** Chapter 4 · SEAT 4A: above the grey, thinner slices, STACK!, SEAL! (act 2). */
const CHAPTER_4: readonly ShotSpec[] = [
  {
    id: 's12',
    nr: 12,
    chapter: 4,
    durationS: 6,
    scene: 'approach',
    stage: 'world',
    place: 'Above the grey',
    camera: {
      kind: 'spline',
      path: [
        [-12000, 1500, 9500],
        [-10600, 1900, 8400],
      ],
      look: [
        [-11200, 1650, 8600],
        [-9700, 2000, 7600],
      ],
      fov: 50,
    },
    saturation: 1,
    palette: 'flight',
    letterbox: false,
    textAt: 0.7,
    // Who says "Cute.": the subtitle box names the speaker.
    text: [
      { key: 'sky.s12.sfx', at: 0.4, pos: [0.5, 0.2] },
      { key: 'sky.s12.permission', anchor: 'PILOT' },
      { key: 'sky.s12.cute', anchor: 'NEIGHBOUR' },
    ],
    sfx: [{ at: 0.3, name: 'engine' }],
  },
  {
    id: 's13',
    nr: 13,
    chapter: 4,
    durationS: 11,
    scene: 'cabin',
    stage: 'studio',
    place: 'Cabin, two-shot: thinner slices',
    camera: CABIN_TRACK,
    saturation: 0.7,
    palette: 'flight',
    panels: FULL,
    text: [
      { key: 'cabin.s13.tin', prop: true },
      'cabin.s13.pizza',
      'cabin.s13.ask',
      'cabin.s13.fixed',
    ],
    out: 'grow',
  },
  {
    id: 'mg3',
    nr: 13,
    chapter: 4,
    // Pre-roll (its reading chain, about 4.5 s) plus the 10 s play window (stack.ts).
    durationS: 14.5,
    scene: 'cabin',
    stage: 'studio',
    place: 'STACK!',
    kind: 'play',
    minigame: { id: 'stack', role: 'play' },
    camera: CABIN_TRACK,
    saturation: 0.7,
    palette: 'flight',
    panels: STACK_PAGE,
    text: [
      // Pre-roll: the BEEEP cuts the first line; the camera swings into the aisle on the habit.
      { key: 'mg3.pre.b', panel: 'main', until: 2.3 },
      { pause: 0.4 },
      { key: 'mg3.pre.habit', panel: 'main', until: 4.7 },
      { key: 'mg3.dare', byGame: true, panel: 'main' },
      // Drawn by the game over the 3D cabin (minigames/stack-view.ts): HUD tags and chips.
      { key: 'mg3.pre.beep', prop: true },
      { key: 'mg3.pre.jar', prop: true },
      { key: 'mg3.label', prop: true },
      { key: 'mg3.ledger', prop: true },
      { key: 'mg3.grade.perfect', prop: true },
      { key: 'mg3.grade.good', prop: true },
      { key: 'mg3.grade.ok', prop: true },
      { key: 'mg3.entry', prop: true },
      { key: 'mg3.sfx.first', prop: true },
      { key: 'mg3.entry.gold', prop: true },
      { key: 'mg3.hint.keys', prop: true },
      { key: 'mg3.hint.stack', prop: true },
      { key: 'mg3.hint.swap', prop: true },
    ],
    sfx: [
      { at: 2.05, name: 'beep' },
      { at: 2.45, name: 'plink' },
    ],
  },
  {
    id: 'mg3r',
    nr: 13,
    chapter: 4,
    durationS: 10.75,
    scene: 'cabin',
    stage: 'studio',
    place: 'STACK! result: NOPE.',
    kind: 'result',
    minigame: { id: 'stack', role: 'result' },
    camera: CABIN_TRACK,
    saturation: 0.7,
    palette: 'flight',
    panels: STACK_PAGE,
    // Timed by the game from the final state (stack.ts STACK_RESULT_LINES): who cheated decides
    // the reply, the seed decides the gag. The titles are the view's (stack-view.ts).
    text: [
      { key: 'mg3.b.reply', byGame: true, panel: 'main', at: 0.8 },
      { key: 'mg3.gag.0', byGame: true, panel: 'main', at: 2.55 },
      { key: 'mg3.gag.1', byGame: true, panel: 'main', at: 2.55 },
      { key: 'mg3.gag.2', byGame: true, panel: 'main', at: 2.55 },
      { key: 'mg3.gag.3', byGame: true, panel: 'main', at: 2.55 },
      { key: 'mg3.gag.4', byGame: true, panel: 'main', at: 2.55 },
      { key: 'mg3.gag.5', byGame: true, panel: 'main', at: 2.55 },
      { key: 'mg3.result.say', byGame: true, panel: 'main', at: 5.0 },
      { key: 'mg3.entry.gold', prop: true },
      { key: 'mg3.cabin.nope', prop: true },
      { key: 'mg3.result.verify', prop: true },
    ],
    sfx: [
      { at: 0.02, name: 'buzz' },
      // The cascade: nine clicks, a semitone up each, faster and faster (stack-pose.ts).
      ...cascadeStarts(false).map((at, i): SfxCue => ({ at, name: 'click', semitones: i })),
      { at: 2.1, name: 'plink' },
      { at: 2.35, name: 'nope' },
      ...clicks(5.62, 0.04),
      { at: 6.05, name: 'chime' },
    ],
  },  {
    id: 's14a',
    nr: 13,
    chapter: 4,
    durationS: 9,
    scene: 'cabin',
    stage: 'studio',
    place: 'Tray: roll your own',
    kind: 'page',
    minigame: { id: 'seal', role: 'setup' },
    camera: CABIN_TRACK,
    saturation: 0.7,
    palette: 'flight',
    // The same page as SEAL!: the tray, and the three routes still empty below.
    panels: SEAL_PAGE,
    text: [
      'cabin.s14a.roll',
      { key: 'cabin.s14a.stone', anchor: 'STONE' },
      { key: 'cabin.s14a.seal', anchor: 'PRINT' },
    ],
  },
  {
    id: 'mg4',
    nr: 13,
    chapter: 4,
    durationS: 13.5,
    scene: 'cabin',
    stage: 'studio',
    place: 'SEAL!',
    kind: 'play',
    minigame: { id: 'seal', role: 'play' },
    camera: CABIN_TRACK,
    saturation: 0.7,
    palette: 'flight',
    panels: SEAL_PAGE,
    textAt: 0,
    text: [
      { key: 'mg4.verb.roll', byGame: true, panel: 'main', place: 'top-left' },
      { key: 'mg4.verb.seal', byGame: true, panel: 'main', place: 'top-left' },
      { key: 'mg4.issued', byGame: true, panel: 'main', place: 'bottom-left' },
      // Drawn by the game (minigames/seal-view.ts): napkins, signs, sound words.
      { key: 'mg4.bank', prop: true },
      { key: 'mg4.bank.from', prop: true },
      { key: 'mg4.bank.ok', prop: true },
      { key: 'mg4.sfx.dice', prop: true },
      { key: 'mg4.sfx.nope', prop: true },
      { key: 'mg4.napkin', prop: true },
      { key: 'mg4.sfx.stamp', prop: true },
      { key: 'mg4.route.relay', prop: true },
      { key: 'mg4.route.trolley', prop: true },
      { key: 'mg4.route.trolley.bank', prop: true },
      { key: 'mg4.route.fake', prop: true },
      { key: 'mg4.sfx.crack', prop: true },
      { key: 'mg4.route.broken', prop: true },
      { key: 'mg4.tag', prop: true },
    ],
  },
  {
    id: 'mg4r',
    nr: 13,
    chapter: 4,
    durationS: 10.5,
    scene: 'cabin',
    stage: 'studio',
    place: 'SEAL! result: cockpit says gm',
    kind: 'result',
    minigame: { id: 'seal', role: 'result' },
    camera: CABIN_TRACK,
    saturation: 0.7,
    palette: 'flight',
    // The cabin over the whole screen; the sealed napkin as a tile on the left.
    panels: [
      { id: 'cabin', rect: 'full' },
      { id: 'seal', rect: [0.02, 0.2, 0.21, 0.52], content: 'dom' },
    ],
    text: [
      { key: 'mg4.result.pa', panel: 'cabin', anchor: 'GRILLE' },
      { key: 'mg4.result.cap', panel: 'page', place: 'bottom' },
      { key: 'mg4.result.say', panel: 'cabin' },
    ],
    out: 'iris',
  },
];

/** Chapter 5 · APPROACH: the window opens, local time is yours, a pirate ship (act 2). */
const CHAPTER_5: readonly ShotSpec[] = [
  {
    id: 's14',
    nr: 14,
    chapter: 5,
    durationS: 10,
    scene: 'cabin',
    stage: 'studio',
    place: 'Cabin window, local time',
    camera: CABIN_TRACK,
    saturation: [0.7, 1],
    palette: 'madeira',
    music: 'INTRO_ISLAND',
    // The window is a round panel: the clock of s03 and the bay of s26 rhyme with it.
    panels: [{ id: 'window', rect: 'full', shape: 'round' }],
    text: [
      // Over the closed shade; both announcements are gone for the last two seconds.
      { key: 'cabin.s14.upright', anchor: 'GRILLE', until: 4.35 },
      { key: 'cabin.s14.sfx.shade', at: 4.45, panel: 'page', pos: [0.5, 0.1] },
      { pause: 0.4 },
      { key: 'cabin.s14.pa', anchor: 'GRILLE', until: 8.05 },
      { key: 'cabin.s14.sfx.beat', at: 8.2, panel: 'page', pos: [0.84, 0.86] },
    ],
    // Under the closed shade the cabin straightens its copies: ten quiet clicks at the end of
    // "upright position", straight into the tk · tk · tss of the island beat.
    sfx: [...clicks(3.7, 0.05, 0.3), { at: 4.45, name: 'whoosh' }],
    out: 'grow',
  },
  {
    id: 's15',
    nr: 15,
    chapter: 5,
    durationS: 8.5,
    scene: 'approach',
    stage: 'world',
    place: 'A pirate ship?',
    camera: {
      kind: 'spline',
      path: [
        [1300, 3, 3600],
        [1500, 3, 3500],
      ],
      look: [
        [-1800, 260, 1700],
        [3200, 240, 1200],
      ],
      fov: 22,
      ease: 'linear',
    },
    saturation: 1,
    palette: 'madeira',
    letterbox: false,
    ambience: 'island',
    panels: [
      { id: 'main', rect: 'full' },
      // The ship in the spyglass, bottom right.
      { id: 'lens', rect: [0.75, 0.48, 0.23, 0.5], shape: 'round', content: 'dom', appear: 1.6 },
    ],
    textAt: 1.8,
    text: ['sky.s15.ask', 'sky.s15.normal', 'sky.s15.ours'],
    out: 'turn',
  },
];

/** Chapter 6 · TOUCHDOWN: crosswind, short final, touchdown, the clap, see you on deck. */
const CHAPTER_6: readonly ShotSpec[] = [
  {
    id: 's16',
    nr: 16,
    chapter: 6,
    durationS: 5,
    scene: 'cabin',
    stage: 'studio',
    place: 'Cabin, crosswind',
    camera: CABIN_TRACK,
    saturation: 1,
    palette: 'madeira',
    ambience: 'cabin',
    // One camera from the player's eyes: the own cup and the neighbour's tower, leaning.
    panels: FULL,
    text: [
      { key: 'cabin.s16.sfx', at: 0.6, panel: 'page', pos: [0.5, 0.12] },
      { key: 'cabin.s16.pa', anchor: 'GRILLE' },
    ],
    sfx: [{ at: 0.6, name: 'whoosh' }],
    // Behind the studio canvas the world draws the view of s17: no stall at the cut.
    prewarm: 's17',
    out: 'match',
  },
  {
    id: 's17',
    nr: 17,
    chapter: 6,
    durationS: 5,
    scene: 'approach',
    stage: 'world',
    place: 'Under the runway',
    camera: {
      kind: 'spline',
      path: [[12620, 6, -3880]],
      look: [
        [12760, 60, -4020],
        [12900, 75, -4140],
      ],
      fov: 60,
    },
    saturation: 1,
    palette: 'madeira',
    letterbox: false,
    ambience: 'island',
    textAt: 0,
    text: [{ key: 'sky.s17.sfx', at: 1.3, panel: 'page', pos: [0.5, 0.26] }],
    sfx: [{ at: 1.1, name: 'engine' }],
  },
  {
    id: 's18',
    nr: 18,
    chapter: 6,
    durationS: 3,
    scene: 'approach',
    stage: 'world',
    place: 'Runway, touchdown',
    camera: { kind: 'spline', path: [[12990, 64, -4150]], look: [13040, 61, -4190], fov: 35 },
    saturation: 1,
    palette: 'madeira',
    letterbox: false,
    textAt: 0,
    text: [{ key: 'sky.s18.sfx', at: 1.3, panel: 'page', pos: [0.62, 0.84] }],
    sfx: [{ at: 1.3, name: 'screech' }],
  },
  {
    id: 's19',
    nr: 19,
    chapter: 6,
    durationS: 7,
    scene: 'cabin',
    stage: 'studio',
    place: 'Cabin, the clap',
    camera: CABIN_TRACK,
    saturation: 1,
    palette: 'madeira',
    ambience: 'cabin',
    panels: [
      { id: 'main', rect: 'full' },
      // Above the subtitle box: the bowler on the empty seat. Nothing moves there, so it is a
      // still drawn once: a live inset drew the whole cabin a second time every frame.
      { id: 'seat', rect: [0.7, 0.4, 0.28, 0.42], appear: 2.2, content: 'still', stillAt: 2.2 },
    ],
    text: [
      { key: 'cabin.s19.sfx', at: 0.4, panel: 'page', pos: [0.5, 0.1] },
      'cabin.s19.ask',
      'cabin.s19.sats',
      { key: 'cabin.s19.pilot', anchor: 'GRILLE' },
    ],
    sfx: [
      { at: 0.4, name: 'applause' },
      { at: 2, name: 'applause' },
      { at: 3.5, name: 'applause' },
    ],
  },
  {
    id: 's19b',
    nr: 19,
    chapter: 6,
    durationS: 8.5,
    scene: 'cabin',
    stage: 'studio',
    place: 'See you on deck',
    camera: CABIN_TRACK,
    saturation: 1,
    palette: 'madeira',
    panels: [{ id: 'top', rect: 'full' }],
    text: ['cabin.s19b.agents', 'cabin.s19b.where', 'cabin.s19b.deck', 'cabin.s19b.think'],
    out: 'turn',
  },
];

/** A world shot of chapter 7: the game's own picture, insets as framed DOM pictures. */
function pickup(spec: Omit<ShotSpec, 'chapter' | 'scene' | 'stage' | 'saturation'>): ShotSpec {
  return {
    chapter: 7,
    scene: 'arrival',
    stage: 'world',
    saturation: 1,
    palette: 'madeira',
    // No cinema bars in the world, so none slide in at the handover.
    letterbox: false,
    ...spec,
  };
}

/** Chapter 7 · PICKUP: unclaimed, the doors, the sign, CATCH!, the coast, the bay (act 3). */
const CHAPTER_7: readonly ShotSpec[] = [
  pickup({
    id: 's20',
    nr: 20,
    durationS: 5,
    place: 'Baggage hall: unclaimed',
    camera: { kind: 'spline', path: [[12450, 62, -4500]], look: [12500, 58, -4520], fov: 45 },
    ambience: 'none',
    panels: FULL,
    textAt: 0.5,
    text: [
      { key: 'arrival.s20.sfx', at: 0.2, pos: [0.3, 0.72] },
      { key: 'arrival.s20.last', place: 'top-left' },
      { key: 'arrival.s20.hat', place: 'bottom-right', anchor: 'BOWLER' },
    ],
    sfx: [
      { at: 0.2, name: 'klonk' },
      { at: 1.5, name: 'klonk' },
    ],
  }),
  pickup({
    id: 's21',
    nr: 21,
    durationS: 4.5,
    place: 'Terminal doors',
    camera: {
      kind: 'spline',
      path: [
        [12440, 60, -4480],
        [12446, 60, -4470],
      ],
      look: [12470, 59, -4420],
      fov: 50,
    },
    ambience: 'island',
    panels: FULL,
    textAt: 0.9,
    text: [
      { key: 'arrival.s21.sfx', at: 1.45, panel: 'page', pos: [0.5, 0.4] },
      { key: 'arrival.s21.cap', place: 'bottom-left' },
    ],
    sfx: [{ at: 1.45, name: 'doors' }],
  }),
  pickup({
    id: 's22',
    nr: 22,
    durationS: 8.5,
    place: 'Forecourt: the sign',
    camera: {
      kind: 'spline',
      path: [
        [12450, 60, -4462],
        [12462, 60, -4452],
      ],
      look: [12476, 59, -4440],
      fov: 45,
    },
    panels: [
      { id: 'main', rect: 'full' },
      // Left and clear of the subtitle box.
      { id: 'sign', rect: [0.02, 0.1, 0.2, 0.37], content: 'dom', appear: 5.4 },
      { id: 'stone', rect: [0.02, 0.5, 0.2, 0.37], content: 'dom', appear: 5.7 },
    ],
    textAt: 0.6,
    text: [
      // On the trailer (assets/trailer.ts, arrival/extras.ts).
      { key: 'arrival.s22.crate', prop: true },
      { key: 'arrival.s22.espresso', prop: true },
      { key: 'arrival.s22.node', prop: true },
      'arrival.s22.welcome',
      'arrival.s22.seal',
      { key: 'arrival.s22.sfx', at: 5.4, pos: [0.12, 0.12] },
    ],
    sfx: [{ at: 5.4, name: 'kling' }],
  }),
  pickup({
    id: 's23',
    nr: 23,
    durationS: 10,
    place: 'Forecourt: essentials',
    camera: { kind: 'spline', path: [[12468, 60, -4448]], look: [12478, 59, -4440], fov: 40 },
    panels: FULL,
    text: ['arrival.s23.cables', 'arrival.s23.essentials', 'arrival.s23.ship'],
  }),
  pickup({
    id: 'mg5',
    nr: 24,
    durationS: 8,
    place: 'CATCH!',
    kind: 'play',
    minigame: { id: 'catch', role: 'play' },
    camera: KEY_TOSS,
    textAt: 0.33,
    text: [
      // Gone when the key flies: during play at most one short line is on screen.
      { key: 'mg5.pre', until: 2.4 },
      { key: 'mg5.verb', byGame: true, place: 'top-left' },
      { key: 'mg5.miss', byGame: true },
      // Drawn by the game (minigames/catch-view.ts).
      { key: 'mg5.sfx.hit', prop: true },
      { key: 'mg5.sfx.miss', prop: true },
    ],
  }),
  pickup({
    id: 'mg5r',
    nr: 24,
    durationS: 5,
    place: 'CATCH! result: island time',
    kind: 'result',
    minigame: { id: 'catch', role: 'result' },
    camera: KEY_TOSS,
    text: [{ key: 'mg5.result.fob', place: 'bottom-left' }, 'arrival.s24.navigator'],
  }),
  pickup({
    id: 's25a',
    nr: 25,
    durationS: 5.5,
    place: 'Coast road, the other left',
    camera: {
      kind: 'spline',
      path: [
        [6200, 320, 1900],
        [6100, 300, 1800],
      ],
      look: [5900, 160, 1700],
      fov: 45,
    },
    panels: [{ id: 'main', rect: 'wide' }],
    text: [
      { key: 'arrival.s25a.sfx', at: 0.3, pos: [0.18, 0.78] },
      'arrival.s25a.left',
      'arrival.s25a.maps',
    ],
    sfx: [{ at: 0.3, name: 'engine' }],
  }),
  pickup({
    id: 's25b',
    nr: 25,
    durationS: 4,
    place: 'Coast road, arguing',
    camera: {
      kind: 'spline',
      path: [
        [5000, 170, 1500],
        [4900, 170, 1450],
      ],
      look: [
        [4990, 160, 1470],
        [4890, 160, 1420],
      ],
      fov: 40,
      ease: 'linear',
    },
    panels: [{ id: 'main', rect: 'wide' }],
    text: [
      'arrival.s25b.arguing',
      // The bump: an antenna jumps out of the crate (arrival/script.ts, act 31.86).
      { key: 'arrival.s25c.sfx', at: 1.57, pos: [0.36, 0.74] },
    ],
    sfx: [{ at: 1.57, name: 'clatter' }],
  }),
  pickup({
    id: 's25c',
    nr: 25,
    durationS: 5,
    place: 'Coast road, much later',
    camera: {
      kind: 'spline',
      path: [
        [3600, 140, 1200],
        [3500, 138, 1170],
      ],
      look: [3400, 130, 1140],
      fov: 50,
      ease: 'linear',
    },
    panels: [{ id: 'main', rect: 'wide' }],
    text: ['arrival.s25c.later', 'arrival.s25c.priorities'],
    // Into the tunnel: the picture goes dark, and s26 comes up out of the dark again.
    fadeOut: { color: 'black', seconds: 0.6 },
  }),
  pickup({
    id: 's26',
    nr: 26,
    durationS: 8,
    place: 'Funchal bay: time is life',
    camera: {
      kind: 'keys',
      heights: 'ground',
      keys: [
        { at: 0, position: nearSpawn(100, -22, 28), look: nearSpawn(-20, 3, 6), fov: 55 },
        {
          at: 8,
          position: nearSpawn(14, -2, 5),
          look: nearSpawn(-2, 0, 1.2),
          fov: 50,
          ease: 'outCubic',
        },
      ],
    },
    // Out of the tunnel the eyes adapt: up from black over 1.4 s, no white flash.
    fadeIn: { color: 'black', seconds: 1.4 },
    stageRider: true,
    hold: 'hold.tunnel',
    panels: [{ id: 'main', rect: 'splash', borderless: true }],
    textAt: 0.9,
    text: [
      { key: 'arrival.s26.sfx', at: 0.15, pos: [0.5, 0.18] },
      // The riddle of c00, answered: Momo's quote with its source (script/quotes.ts).
      { key: 'quote.momo.q1', place: 'top' },
    ],
    sfx: [{ at: 0.1, name: 'whoosh' }],
  }),
  pickup({
    id: 's26b',
    nr: 26,
    durationS: 8.5,
    place: 'Funchal bay: same seal',
    camera: {
      kind: 'keys',
      heights: 'ground',
      keys: [
        { at: 0, position: nearSpawn(14, -2, 5), look: nearSpawn(-2, 0, 1.2), fov: 50 },
        { at: 8.5, position: nearSpawn(9, 0, 3.25), look: nearSpawn(0, 0, 1.15), fov: 50 },
      ],
    },
    // Already the game look: the insets fade out and s27 starts without a cut or a dissolve.
    panels: [
      { id: 'main', rect: 'splash', borderless: true },
      { id: 'phone', rect: [0.03, 0.4, 0.19, 0.55], content: 'dom', appear: 0.2 },
      { id: 'lens', rect: [0.77, 0.46, 0.21, 0.5], shape: 'round', content: 'dom', appear: 0.7 },
    ],
    text: [
      { key: 'arrival.s26b.sfx', at: 0.25, pos: [0.12, 0.42] },
      { key: 'arrival.s26b.note', prop: true },
      { key: 'arrival.s26b.same', place: 'top-left' },
      { key: 'arrival.s26b.cohort', place: 'top-left' },
    ],
    sfx: [{ at: 0.25, name: 'phone' }],
  }),
  {
    id: 's27',
    nr: 27,
    chapter: 7,
    durationS: 4,
    scene: 'arrival',
    stage: 'world',
    place: 'Avenida do Mar',
    camera: null,
    saturation: 1,
    letterbox: false,
    handover: true,
    hint: 'arrival.s27.hint',
    text: [{ key: 'arrival.s27.flat', at: 0.3, for: 3.5 }],
  },
];

/**
 * A shot after the office: real 3D in the game look. No comic pass, full colour, no cinema
 * bars; its words go through the subtitle box (panel, anchor and place of a cue are unused).
 */
function real(spec: ShotSpec): ShotSpec {
  return { ...spec, comic: 0, saturation: 1, keepOrange: false, letterbox: false };
}

/** All shots in order: the comic office, the bridge, then the real world. */
export const INTRO_SHOTS: readonly ShotSpec[] = [
  ...CHAPTER_1,
  BRIDGE,
  ...[
    ...CHAPTER_2,
    ...CHAPTER_3,
    ...CHAPTER_4,
    ...CHAPTER_5,
    ...CHAPTER_6,
    ...CHAPTER_7,
  ].map(real),
];
