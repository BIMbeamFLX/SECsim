/**
 * The game's theme as data: "WEBFIVEFOURTHREETWOONE" by Zazawowow (album WEBFIVE), in the game
 * with the artist's consent (SEC alumni). It streams directly from Wavlake through the OP3 play
 * counter, so every play counts for the artist. The local copy (tools/assets/music.json) is only
 * the fallback when the stream fails, never counted as a stream. Levels are linear gains 0..1.
 */

/** The track and where it plays from. */
export const THEME = {
  id: 'webfivefourthreetwoone',
  title: 'WEBFIVEFOURTHREETWOONE',
  artist: 'Zazawowow',
  album: 'WEBFIVE',
  /** Track page on Wavlake: listen and support (value for value, no affiliate). */
  pageUrl: 'https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9',
  supportLabel: 'Listen and support on Wavlake',
  /** Wavlake's own media URL behind the OP3 counter (302 to CloudFront, CORS open, ranges). */
  streamUrl:
    'https://op3.dev/e,pg=12bef951-7018-5d12-a602-7479862541f6/' +
    'https://d12wklypp119aj.cloudfront.net/track/3504d80b-b4bf-4196-923b-7ed8b60caec9.mp3',
  /** Fallback copies below the asset base, in order of preference (Opus, then MP3). */
  fallback: [
    { path: 'assets/audio/theme/webfivefourthreetwoone.ogg', type: 'audio/ogg; codecs=opus' },
    { path: 'assets/audio/theme/webfivefourthreetwoone.mp3', type: 'audio/mpeg' },
  ],
  durationS: 249.68,
  /**
   * Gain of the stream so it sits at the level of the copy: the source measures -13.4 LUFS
   * integrated, the copy -16 LUFS (tools/assets/music.json), so -2.6 dB.
   */
  streamGainDb: -2.6,
  /** Seconds a stream may take to become playable before the copy takes over. */
  streamTimeoutS: 12,
} as const;

/** Levels of the places the theme plays. */
export const MUSIC_LEVELS = {
  /** Quietly under the pause menu. */
  menu: 0.32,
  /** WEB5 FM while riding. */
  radio: 0.7,
  /** Factor while someone speaks (subtitle, balloon, NPC line, feed line). */
  speechDuck: 0.55,
  /** Factor for a moment after a sound effect. */
  sfxDuck: 0.7,
  /** Seconds a sound effect keeps the music down. */
  sfxHoldS: 0.45,
  /** Factor while a minigame, the lock-in or another sound scene runs. */
  sceneDuck: 0.3,
  /** Default music volume of the settings. */
  volume: 0.8,
} as const;

/** Fades, seconds. */
export const MUSIC_FADES = {
  menuIn: 1.2,
  menuOut: 0.8,
  radioIn: 1.5,
  radioOut: 2.2,
  /** Skip intro, or the intro ending while the score still plays. */
  introOut: 1.6,
  /** A seek inside the track: down, jump, up. */
  seekDip: 0.18,
  /** A skip on the radio: the track on air dips out this long, then the next one fades in. */
  skipDip: 0.3,
  /** Music level zero this long pauses the element. */
  pauseAfterS: 2.5,
} as const;

/** localStorage keys of the music settings. */
export const MUSIC_KEYS = {
  on: 'secsim.music.on.v1',
  volume: 'secsim.music.volume.v1',
  radio: 'secsim.radio.on.v1',
  /** WEB5 FM's shuffle bag and its position (rotation.ts). */
  rotation: 'secsim.radio.rotation.v1',
} as const;
