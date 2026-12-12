/**
 * The save registry: every localStorage key of the game, sorted into what a new game starts
 * over (progress) and what it keeps (settings). tests/quests-store.test.ts scans src/ and fails
 * when a key is used but not listed here, or listed but no longer used: add a new key to one of
 * the two lists.
 */

/** The quest log: { v: 1, finished, heard, cheated }. */
export const QUESTS_KEY = 'secsim.quests.v1';

/** Saves moved aside by "New game" and values the log could not read: [{ at, keys }]. */
export const BACKUP_KEY = 'secsim.backup.v1';

/** The old counter of finished weeks; the log mirrors its weeks into it, upwards only. */
export const COUNTER_KEY = 'secsim.weekly-missions.v1';

/** Backups kept; an older one is dropped, so the storage cannot fill up. */
export const BACKUPS_KEPT = 3;

/** What the player has done. "New game" moves these into a backup and removes them. */
export const PROGRESS_KEYS = [
  'secsim.story.v1',
  'secsim.messages.v1',
  COUNTER_KEY,
  QUESTS_KEY,
  'secsim.collectibles.v1',
  'secsim.lockin.v1',
  'secsim.talks.v1',
  'secsim.taxi.v1',
  'secsim.wallet.v1',
  'secsim.pingpong.v1',
  'secsim.pingpong.welcome.v1',
  'secsim.mesh.v1',
  'secsim.mesh.tour.v1',
  'secsim.bench.v1',
  'secsim.bench.announced.v1',
  'secsim.harbour-courier.v1',
  'secsim.bank-run.counter.v1',
  'secsim.bank-photo.relay',
  'secsim.w1.workshop-partner',
  // The flags of week 1 and the chain the save was upgraded to (src/week1/flags.ts).
  'secsim.w1.v1',
  'secsim.balloon.crew-position',
  'secsim.farmer.seed',
  'secsim.flx.v1',
  // The intro plays again, and a new player sees the how-to cards again.
  'secsim.intro.v2',
  'secsim.howto.v1',
] as const;

/** How the player has set the game up. "New game" leaves these alone. */
export const SETTINGS_KEYS = [
  // An editor's unexported drafts and name must survive New game.
  'secsim.cde.pending.v1',
  'secsim.cde.drafts.v1',
  'secsim.cde.previous.v1',
  'secsim.cde.author.v1',
  'secsim.quality.v2',
  'secsim.quality.v1',
  'secsim.quality.auto.v1',
  'secsim.music.on.v1',
  'secsim.music.volume.v1',
  'secsim.radio.on.v1',
  // WEB5 FM's shuffle bag: a new game goes on with the station where it was.
  'secsim.radio.rotation.v1',
  'secsim.sfx.muted.v1',
  'secsim.flx.muted',
  'secsim.flx.mutedAt',
  'secsim.hud.stats.v1',
  'secsim.nav.routeLine.v1',
  'secsim.mesh.numbers.v1',
  'secsim.player.portrait.v1',
  // Scores of the intro's minigames, shown again in the zine.
  'secsim.intro.results.v1',
  BACKUP_KEY,
] as const;
