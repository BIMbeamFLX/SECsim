/**
 * Player-facing texts of the quest log's pages on the phone, in one editable file
 * (docs/WRITING-GUIDE.md: short, plain, one joke per line): the crew logbook, the goal chip of a
 * Demo Day and the "New game" row at the bottom of Settings.
 */
export const LOGBOOK = {
  title: 'Crew logbook',
  /** {n} is the week of the current goal. */
  week: 'Week {n}',
  thisWeek: 'This week',
  log: 'Logged',
  weeks: 'Weeks',
  empty: 'Nothing logged yet.',
  /** How a quest ended: the player did it, or it was done or skipped for them. */
  stamps: { played: 'Got it', heard: 'Heard' },
  /** Marks a week whose Demo Day a cheat ended; a glyph until a drawn icon exists. */
  parrot: '🦜',
  parrotLabel: 'Cheated week',
  /** Stands in for the week 6 title until week 6. */
  hidden: '???',
  back: 'Back to the logbook',
  /** One line per quest and week, and the goal chip of a Demo Day. */
  chip: 'W{n} · {title}',
  /** The world has no place for the current Demo Day. */
  noVenue: 'No venue in this world. Settings · Cheats.',
  /** "New game": the save is moved into a backup (BACKUPS_KEPT in saves.data.ts), not deleted. */
  newGame: {
    name: 'New game',
    note: 'Starts over on Sunday. Your last three saves are kept as backups.',
    start: 'Start over',
    confirm: 'Really start over?',
    keep: 'Keep playing',
    failed: 'No room for the backup. Nothing was changed.',
  },
} as const;
