/**
 * Types of the slide talks. A talk is a speaker's slides of beats (spoken lines, stage
 * directions, choice cards) with an optional Builder note per slide. The words of each speaker
 * live in their data file (gigi.data.ts, mapsky.data.ts); talks.data.ts lists every talk in
 * offer order.
 */

/** Every talk; TALK_ORDER (talks.data.ts) is the order they are offered in. */
export type TalkId = 'kickoff' | 'pitch' | 'money';

/** NPC id of a speaker: E near this figure offers their next talk. */
export type SpeakerId = 'gigi' | 'mapsky';

/** Slide art, drawn as inline SVG by art.ts; a talk may paint a picture over it (SLIDE_ART). */
export type ArtId =
  // Gigi's kick-off: notebook sketches.
  | 'kickoff-title'
  | 'kickoff-language'
  | 'kickoff-where'
  | 'kickoff-time'
  | 'kickoff-fish'
  | 'kickoff-rule'
  | 'kickoff-rice'
  | 'kickoff-seal'
  | 'kickoff-clock'
  | 'kickoff-rabbit'
  // Mapsky's pitch.
  | 'title'
  | 'apps'
  | 'server'
  | 'tam'
  | 'data'
  | 'revenue'
  | 'pay'
  | 'ask'
  | 'crash'
  | 'mesh'
  // Mapsky's W2 talk, "X Marks the Money".
  | 'tablet'
  | 'cantino'
  | 'agloe'
  | 'datum'
  | 'tiles'
  | 'gateway'
  | 'osm'
  | 'timechain'
  | 'nostr'
  | 'summary';

/** Optional fact behind a slide, for the Builder notebook. */
export interface Builder {
  text: string;
  confidence: 'high' | 'medium';
  /** Where to check the fact, a URL; the note shows it under the text. */
  source?: string;
}

/** What the projector shows. */
export interface Screen {
  title: string;
  sub?: string;
  art: ArtId;
  /** Replaces the slide's Builder note from this beat on. */
  builder?: Builder;
}

/** One spoken line; speaker null is a stage direction. screen swaps the projector from here. */
export interface LineBeat {
  speaker: string | null;
  text: string;
  screen?: Screen;
  /**
   * Id of a clip in VOICE_CLIPS (voice.data.ts): the speaker's own recorded words play under the
   * line. A voiced line's text is exactly the clip's words (tests/talks-voice-data.test.ts). Only
   * Gigi's cut lines in the kick-off have one, the same id as their `// cut:` tag
   * (tests/gigi-voice.test.ts). On the skip card, which shows its lines at once, the voiced
   * lines speak one after another, each once.
   */
  voice?: string;
}

/** A choice card: any answer works; autoPick answers itself after autoAfterS seconds. */
export interface ChoiceBeat {
  choice: {
    prompt: string;
    options: { label: string; beats: LineBeat[] }[];
    autoAfterS: number;
    autoPick: number;
  };
}

export type Beat = LineBeat | ChoiceBeat;

export interface SlideDef {
  screen: Screen;
  beats: Beat[];
  builder?: Builder;
}

/** The line at the foot of every slide: the brand in bold, a note beside it. */
export interface TalkFooter {
  brand: string;
  note: string;
}

/** One caption of a recording: who speaks and what, shown from fromS until toS seconds. */
export interface AudioCaption {
  fromS: number;
  toS: number;
  /** The name in the subtitle box, as a LineBeat's speaker. */
  speaker: string;
  text: string;
}

/** A recording the player may play with R on one slide of a talk. */
export interface TalkAudio {
  /** URL of the sound file. */
  url: string;
  /** 0-based slide it plays on. */
  slide: number;
  /**
   * NPC ids of everyone heard in it. Never 'gigi': his voice plays only as clips of his own
   * reading (voice.data.ts), never as a recording (tests/gigi-release.test.ts).
   */
  speakers: readonly string[];
  /** Words of its button: to play, while it plays, after a failed start. */
  label: { play: string; stop: string; retry: string };
  /**
   * Every word heard in it, in order: the subtitle box shows them while it plays, in place of
   * the slide's beats (tests/pitch-captions.test.ts).
   */
  captions: readonly AudioCaption[];
}

export interface TalkDef {
  id: TalkId;
  /** Who gives the talk; E near this NPC offers it. */
  speaker: SpeakerId;
  title: string;
  /** Strip above the slide. */
  card: string;
  /** The E offer near the speaker, as the HUD shows it. */
  prompt: string;
  /** Foot of every slide. */
  footer: TalkFooter;
  /** A recording on one slide; most talks have none. */
  audio?: TalkAudio;
  slides: SlideDef[];
  /** The three best lines, shown on the skip card. */
  best: LineBeat[];
}
