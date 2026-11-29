/**
 * Player-facing texts of the quest log's pages on the phone, in one editable file
 * (docs/WRITING-GUIDE.md: short, plain, one joke per line). So far: the "New game" row at the
 * bottom of Settings.
 */
export const LOGBOOK = {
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
