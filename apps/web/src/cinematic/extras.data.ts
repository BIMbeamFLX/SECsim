/**
 * Grey extras of the intro (Felix, 2026-11-29: "alle Leute einfach grau machen im Intro außer
 * die was reden"). After the office every human figure that does not speak in its scene is drawn
 * in one matte neutral grey: the people who still live on the Time-Savings Bank's clock. Who
 * keeps colour comes from the speakers of script/lines.ts through SPEAKER_FIGURES and the scene
 * of the shots that cue their lines; values here only.
 */
export const EXTRAS = {
  /**
   * The greys of the extras, sRGB. Close together so a crowd stays one style, apart enough
   * that neighbours in a row read as two people. Each figure takes one by its key. A step
   * darker than the cabin walls and headrests, and a touch cool, so the warm light of the
   * baggage hall does not turn them taupe against its walls.
   */
  greys: [0x7c7e84, 0x878990, 0x707278],
  /**
   * Linear factor on the grey for the untinted part of a cabin crowd figure (the 'fixed' region
   * of crowd/library.ts: hair, shoes, eyes). Its hair is faceted geometry, not cut-out cards;
   * in the body's grey it read as crumpled foil, a darker grey reads as hair.
   */
  fixedShade: 0.45,
  /** Matte: no sheen on cloth or skin. */
  roughness: 0.9,
  metalness: 0,
  /**
   * Share of a triangle's samples (corners, edge middles, centre) that must be opaque in the
   * figure's atlas for the triangle to stay. Cut-out cards (lashes, brows, loose hair strands)
   * fall below it and go; without the atlas a grey card would show as a solid sheet.
   */
  opaqueShareMin: 0.5,
  /** Atlas alpha from which a sample counts as opaque (the files cut at 0.5). */
  alphaCut: 0.5,
  /** Edge of the reduced atlas copy read for the cut, pixels. */
  alphaReadPx: 512,
} as const;

/**
 * The cast figure each speaker of script/lines.ts is, for speakers drawn as a figure. A figure
 * keeps its colour only in the scenes where its speaker has a line (extras.ts keepsColour), so
 * the office speakers who fly with the player (cabin SEAT_FIGURES) are grey in the cabin. A
 * speaker with no fixed figure is in VOICE_ONLY instead; a test checks every speaker is in one.
 */
export const SPEAKER_FIGURES: Readonly<Record<string, readonly string[]>> = {
  PLAYER: ['builder'],
  YOU: ['builder'],
  NEIGHBOUR: ['pax_neighbour'],
  /** The tour guide of s22: the last of the cruise group by the bus (arrival.ts TOURISTS). */
  GUIDE: ['cruise-guide'],
  /** The manager of s05 (office.ts). */
  MANAGER: ['office_suit'],
  /** The scarf colleague of s05b (office.ts); in the cabin she is a grey extra (seat 2:5). */
  SCARF: ['office_scarf'],
};

/** Speakers with no fixed figure to keep in colour, and why. */
export const VOICE_ONLY: Readonly<Record<string, string>> = {
  PILOT: 'a PA announcement',
  ATTENDANT: 'a PA announcement',
  PASSENGER: 's15: a face in the drawn window inset (art/insets.ts), no seat figure',
  PUMPKIN: 'a zine page',
  FRANCHOVY: 'a minigame card',
  COLLEAGUE: 'an office meeting attendee whose figure changes with the tier (office.ts idAt)',
};

/** Figures that keep their colour without a line: Dona Graça at her kiosk (the swap game). */
export const KEEP_COLOUR: readonly string[] = ['graca'];
