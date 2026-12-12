/**
 * The Câmara stage as numbers: a harbour deck where the collage island draws Câmara de Lobos,
 * 1.4 km west of the bay grid, for Monday's barbecue (docs/W1-DEMO-SPEC.md rows 11 to 13;
 * spike S, numbers measured on the collage). The collage's place 10 lies 80 m north of the
 * deck, up the hill at 17.2 m; the deck stands in for it. The deck is a set, not baked terrain:
 * the grid overlay (heightfield.ts) lets the game stand figures on it.
 * Frame: x east, y up, z south, metres. North of the deck the town climbs the hill, south of it
 * lies the harbour basin.
 */
import type { Rect } from '../heightfield';

/** Where a figure stands and where it looks: radians, 0 looks +z (south), PI / 2 looks +x. */
export interface StageSpot {
  readonly x: number;
  readonly z: number;
  readonly facing: number;
}

/** A piece of furniture: its footprint, where nobody stands, and its height above the deck. */
export interface StageProp {
  readonly id: string;
  readonly rect: Rect;
  readonly heightM: number;
}

export const STAGE = {
  /** The walkable deck over the basin head, 70 × 35 m. */
  rect: [-3775, 815, -3705, 850] as Rect,
  /** Deck top, 4 m over the water of the basin head (sea level 0). */
  deckY: 4,
  /**
   * The deck is one solid box down to here, below the collage seabed (sea nodes sink to
   * -12 m): no clip in the backdrop, and its south face is the quay wall (spike: skirts).
   */
  skirtBottomY: -13,
  /** The quay kerb along the south edge, outside the walk area: width, metres. */
  kerbM: 0.5,
  /** Around the deck heightAt answers with the collage ground: the camera orbit and markers. */
  reachM: 150,
  /**
   * The harbour basin south of the deck to its sandbar: collage nodes 0.1 to 1.1 m over the
   * sea there drew chains of shore across the water (spike S, row 17). The backdrop sinks them
   * with the sea (backdrop/surface.ts SURFACE_SINKS); the deck's own row (z 850) stays.
   */
  basin: [-3860, 860, -3660, 1060] as Rect,
  /**
   * The two north corners, where the collage rises 5.5 to 6.2 m over the deck: buildings
   * stand there, nobody walks there (measured on a 2.5 m raster, plus one cell).
   */
  blocks: {
    northWest: [-3775, 815, -3745, 827.5] as Rect,
    northEast: [-3715, 815, -3705, 835] as Rect,
  },
  /**
   * Where the tunnel cut puts the player: 7 m in front of the portal in the west wall, the
   * camera looking east over the deck (camera yaw: forward is (-sin yaw, -cos yaw)).
   */
  exit: { x: -3768, z: 832.5, yaw: -Math.PI / 2 },
  /** The tunnel bore in the west wall, the way the Walk came in: centre z, size. */
  portal: { z: 832.5, widthM: 4.2, heightM: 3.4 },
  /**
   * Tó's taxi stops here, heading east along the taxi lane (z 841.6 to 843.4), clear of the
   * tables; it pulls up from the west. The first pick (-3712, 832.5) lay in the NE block.
   */
  pickup: { x: -3720, z: 842.5, dx: 1, dz: 0 },
} as const;

/** Where the story puts figures on the stage. All of them stand on the walk area. */
export const STAGE_SPOTS = {
  /** Zé behind his grill, looking south over the coals. */
  ze: { x: -3730, z: 818.1, facing: 0 },
  /** In front of the grill, where the player asks for a poncha. */
  buyer: { x: -3730, z: 821.6, facing: Math.PI },
  /** Franchovy at the west end of the grill table, looking west to where the player comes. */
  franchovy: { x: -3740.2, z: 823, facing: -Math.PI / 2 },
  /**
   * The grey gentleman, between the grill table and the grill, his camera on Franchovy and the
   * player. The slip beat films Franchovy from the player's side, and the player comes from the
   * west: the eye looks east past them, and he stands in the gap beside Franchovy (W1 spec 3.5),
   * in frame for every approach from south-west to north-west and clear of both bodies in most
   * (a probe of 32 poses). South of the table he was behind the camera, north of it behind the
   * player.
   */
  grey: { x: -3736, z: 820.6, facing: -1.08 },
  /** The way he leaves: north-west behind Franchovy, then into the mouth of the alley. */
  greyWay: [
    { x: -3740.5, z: 817.6 },
    { x: -3744.2, z: 815.6 },
  ],
  /** Standing room for the cohort around the long tables. */
  crew: [
    { x: -3749, z: 835, facing: Math.PI / 2 },
    { x: -3741.5, z: 834.6, facing: Math.PI },
    { x: -3736.2, z: 838.4, facing: Math.PI },
    { x: -3728.8, z: 834.8, facing: -Math.PI / 2 },
  ],
} as const satisfies Record<
  string,
  StageSpot | readonly StageSpot[] | readonly { x: number; z: number }[]
>;

/**
 * Zé's chalkboard A-frame (board.ts), west of the grill: its menu faces the way the player
 * comes from Franchovy's table, its back the grill.
 */
export const STAGE_BOARD: StageSpot = { x: -3732.7, z: 820.9, facing: -0.9 };

/** Furniture on the deck: colliders, and nobody is placed inside a footprint. */
export const STAGE_PROPS: readonly StageProp[] = [
  /** Zé's espetada grill: brick base, coals, laurel skewers. */
  { id: 'grill', rect: [-3731.3, 819.1, -3728.7, 820.1], heightM: 0.95 },
  /** His chalkboard (STAGE_BOARD): the A-frame's footprint, turned any way. */
  { id: 'grill-board', rect: [-3733.1, 820.5, -3732.3, 821.3], heightM: 0.86 },
  /** The grill table, where Franchovy hands out the week. */
  { id: 'grill-table', rect: [-3739, 822.6, -3737, 823.4], heightM: 0.76 },
  /** Two long tables with a bench on each side. */
  { id: 'table-west', rect: [-3747, 835.4, -3743, 837.6], heightM: 0.76 },
  { id: 'table-east', rect: [-3735, 835.4, -3731, 837.6], heightM: 0.76 },
  /** Fish crates and a net by the west wall. */
  { id: 'crates', rect: [-3774.6, 846.2, -3771.4, 849.6], heightM: 1.1 },
];

/** Poles of the string lights over the long tables, metres. */
export const STAGE_POLES: readonly { readonly x: number; readonly z: number }[] = [
  { x: -3749.5, z: 833.5 },
  { x: -3725.5, z: 833.5 },
  { x: -3749.5, z: 840 },
  { x: -3725.5, z: 840 },
];

/** Fishing boats moored stern-on below the quay: centre, length along z, width, hull paint. */
export const STAGE_BOATS: readonly {
  readonly x: number;
  readonly z: number;
  readonly lengthM: number;
  readonly widthM: number;
  readonly paint: number;
}[] = [
  { x: -3764, z: 856, lengthM: 5.6, widthM: 2, paint: 0x315b78 },
  { x: -3754, z: 857.5, lengthM: 6.4, widthM: 2.3, paint: 0xab503c },
  { x: -3740, z: 856.5, lengthM: 5.2, widthM: 1.9, paint: 0x3d7766 },
  { x: -3729, z: 858, lengthM: 6, widthM: 2.2, paint: 0xc69545 },
];

/** Rectangles inside the deck where nobody stands: the corner blocks and the furniture. */
export function stageBlocked(): Rect[] {
  return [STAGE.blocks.northWest, STAGE.blocks.northEast, ...STAGE_PROPS.map((prop) => prop.rect)];
}
