/**
 * The words of the navigation: the HUD chip's next manoeuvre, and the timing of the subtitle
 * queue the story's leash lines go through. Felix edits the text here and nothing else.
 *
 * Nobody calls the turns: the chip and the guide show them. Gigi's turn calls and ride banter
 * from the trailer were cut in compliance pass 2 (F11): every line was invented in his voice,
 * and since arrival v3 no ride seats him. A ride that seats him again starts without lines; each
 * line he gets needs his release, tagged on its own row (CLAUDE.md, "Gigi's release").
 */

/** Short words for the HUD chip's next manoeuvre ("Left in 80 m"); "u-turn" has no distance. */
export const CHIP_WORDS: Readonly<Record<string, string>> = {
  left: 'Left',
  right: 'Right',
  'slight-left': 'Bear left',
  'slight-right': 'Bear right',
  'sharp-left': 'Sharp left',
  'sharp-right': 'Sharp right',
  arrive: 'Arrive',
  'u-turn': 'Turn around',
};

/** Timing of the subtitle queue, and the navigation's setting. */
export const VOICE = {
  /** Pause between two lines of the queue, seconds. */
  gapS: 0.35,
  /**
   * The second line of a group (a question's answer) follows at most this long after the first
   * ends, or not at all (a late answer no longer connects), seconds; while it waits only a line
   * of this priority or more goes first.
   */
  replyGapMaxS: 1.5,
  replyPriority: 2.5,
  /** localStorage key: the route line on the road, "1" on (default) or "0" off. */
  routeLineKey: 'secsim.nav.routeLine.v1',
} as const;
