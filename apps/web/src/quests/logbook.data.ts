/**
 * Player-facing texts of the quest log's pages on the phone, in one editable file
 * (docs/WRITING-GUIDE.md: short, plain, one joke per line): the crew logbook, the goal chip of a
 * Demo Day, and the "New game" row and the Cheats section at the bottom of Settings.
 */
export const LOGBOOK = {
  title: 'Crew logbook',
  /** {n} is the week of the current goal. */
  week: 'Week {n}',
  thisWeek: 'This week',
  replay: {
    title: 'Replay missions',
    note: 'Pick a step. Your game stays paused. Replay choices and payments won’t change your save.',
    play: 'Replay',
    current: 'Retry',
    playing: 'Replay · ',
    back: 'Back to logbook',
    finished: 'Replay complete. Your save is unchanged.',
  },
  /** Under "This week" once nothing is open. */
  ended: 'Nothing open. All six weeks are logged.',
  log: 'Logged',
  weeks: 'Weeks',
  /** Says what the six rows are. */
  weeksNote: 'Every week ends with its Demo Day.',
  /** The side game a week opens (quests/gates.data.ts), under that week while it runs. */
  side: {
    4: 'Side goal: First Light. The antenna crate waits in the cowork courtyard.',
    5: 'Side goal: Bench Day. The radio bench waits in the hacker corner.',
  } as Readonly<Partial<Record<number, string>>>,
  empty: 'Nothing yet. A quest is logged when it ends.',
  /** How a quest ended: the player did it, or it was done or skipped for them. */
  stamps: { played: 'Got it', heard: 'Heard' },
  /** Names the parrot icon that marks a week whose Demo Day a cheat ended. */
  parrotLabel: 'Cheated week',
  /** Stands in for the week 6 title until week 6. */
  hidden: '???',
  /** The way back from a room or an island scene opened from the phone. */
  back: 'Back to the logbook',
  /** One line per quest and week, and the goal chip of a Demo Day. */
  chip: 'W{n} · {title}',
  /**
   * Under a current story step whose line only repeats the title: where (the name plate of its
   * beacon) and which key. {label} is the plate, {key} one of `keys`.
   */
  where: '{label} beacon · {key}',
  keys: { taxi: 'P: taxi', use: 'E there', walk: 'walk in' },
  /** The E prompt at the place of the current Demo Day. */
  venuePrompt: 'E: start Demo Day',
  /** The annex once the week 1 Demo Day is shown: a replay, not a goal. */
  replayPrompt: 'E · Replay the lock-in',
  /**
   * Under the current Demo Day: how to get to it and start it. Never "follow the goal chip":
   * from week 4 the antenna run may lead the chip (newcomer check 2).
   */
  demoDay: 'P calls the taxi there. E at the spot.',
  /** The world has no place for the current Demo Day. */
  noVenue: 'No venue in this world. Settings · Cheats.',
  /** The same in a build without Cheats (buildFlags.ts): no pointer at a missing section. */
  noVenueNoCheats: 'No venue in this world.',
  /** "New game": the save is moved into a backup (BACKUPS_KEPT in saves.data.ts), not deleted. */
  newGame: {
    name: 'New game',
    note: 'Starts over on Sunday. Your last three saves are kept as backups.',
    start: 'Start over',
    confirm: 'Really start over?',
    keep: 'Keep playing',
    failed: 'No room for the backup. Nothing was changed.',
  },
  /**
   * The Cheats section, for testing: what the phone's week list offered until 2026-11-29. A
   * week 6 item reads `chip` with `hidden` as its title until five weeks are done.
   */
  cheats: {
    heading: 'Cheats',
    note: 'For testing. A cheated week gets a parrot in the logbook.',
    /** {line} is the current quest as the logbook writes it. */
    now: 'Now: {line}',
    ended: 'Now: nothing. All six weeks are logged.',
    finish: 'Finish current quest',
    jump: 'Jump to week',
    game: 'Play phone game',
    rooms: 'Open rooms',
    scenes: 'Open scenes',
    outings: 'Outings',
    /** A week without its title. */
    week: 'W{n}',
    /** The outings in the world and the card table, with the labels they were built with. */
    extras: [
      { id: 'workshop', week: 1, label: 'Join Wednesday’s crew at the cowork' },
      { id: 'photo', week: 3, label: 'Photograph the bank handoff' },
      { id: 'cards', week: 3, label: 'Play cards at the harbour bar' },
      { id: 'walk', week: 6, label: 'Lead the waterfront walk' },
    ],
  },
} as const;
