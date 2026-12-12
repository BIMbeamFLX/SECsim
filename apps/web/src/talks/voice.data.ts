/**
 * The voice clips of the talks: a speaker's own recorded words under the line they say
 * (voice.ts plays them, LineBeat.voice names one). VOICE_CLIPS is written from
 * tools/assets/voice.json, which tools/assets/voice.py cuts from the speaker's reading: one entry
 * per manifest clip, the same id, speaker and words, durationS its end_s minus start_s, files
 * its outputs below apps/web/public/ (Opus "audio/ogg; codecs=opus" first, then MP3
 * "audio/mpeg"). `uv run python -m tools.assets.voice --pin` rewrites it with the pins (--table
 * alone); tests/talks-voice-data.test.ts ties the table to the manifest and the talks.
 *
 * Gigi released his voice for the words of his original talk "Cryptography is Not Enough"
 * (CLAUDE.md, "Gigi's release"): each clip is his own reading (CC BY-SA 4.0), never a clone,
 * and his voice goes to no cloud service. Every other Gigi line stays text.
 */
import type { VoiceClip } from './voice';

/** A speaker with a recorded voice, by NPC id: the manifest source's "speaker". */
export type VoiceSpeaker = 'gigi';

/** A clip below assets/audio/voice/<speaker>/: the Opus file first, then its MP3 fallback. */
function clip(
  speaker: VoiceSpeaker,
  name: string,
  durationS: number,
  text: string,
): VoiceClip & { speaker: VoiceSpeaker } {
  const base = `assets/audio/voice/${speaker}/${name}`;
  return {
    speaker,
    text,
    durationS,
    files: [
      { path: `${base}.ogg`, type: 'audio/ogg; codecs=opus' },
      { path: `${base}.mp3`, type: 'audio/mpeg' },
    ],
  };
}

// voice:start · written by tools/assets/voice.py from voice.json; never edit by hand.
/** Every voice clip by its manifest id: speaker, words, length and files. */
export const VOICE_CLIPS: Readonly<Record<string, VoiceClip & { speaker: VoiceSpeaker }>> = {
  'gigi-lets-begin': clip('gigi', 'lets-begin', 0.633, "Let's begin."),
  'gigi-title': clip('gigi', 'title', 2.413, 'Cryptography is not enough.'),
  'gigi-numbers': clip('gigi', 'numbers', 0.695, 'Numbers.'),
  'gigi-three-numbers': clip(
    'gigi',
    'three-numbers',
    5.030,
    'The three numbers are 12, 21 and 10.',
  ),
  'gigi-act-1': clip('gigi', 'act-1', 2.161, 'Number 12. Act 1.'),
  'gigi-code': clip('gigi', 'code', 3.470, 'Bitcoin, as we all know, Bitcoin is code.'),
  'gigi-moral-code': clip(
    'gigi',
    'moral-code',
    3.620,
    "But in my opinion, more importantly, it's a moral code.",
  ),
  'gigi-shall-not': clip(
    'gigi',
    'shall-not',
    4.600,
    'You shall not inflate, you shall not confiscate, you shall not counterfeit.',
  ),
  'gigi-not-steal': clip('gigi', 'not-steal', 2.125, 'In short, you shall not steal.'),
  'gigi-knowledge-power': clip(
    'gigi',
    'knowledge-power',
    2.570,
    'Bitcoin is knowledge. And knowledge is power.',
  ),
  'gigi-deduce': clip('gigi', 'deduce', 3.073, 'Then we can easily deduce that Bitcoin is Bacon.'),
  'gigi-bacon-times-24': clip('gigi', 'bacon-times-24', 3.443, "Bacon times 24 that's Bitcoin."),
  'gigi-verify-yourself': clip('gigi', 'verify-yourself', 1.660, 'So you can verify this yourself'),
  'gigi-word-12': clip(
    'gigi',
    'word-12',
    5.610,
    '12 times “word” also works and is also a valid Bitcoin wallet.',
  ),
  'gigi-just-12': clip('gigi', 'just-12', 3.030, 'Bitcoin is just 12 magic words.'),
  'gigi-truly-random': clip(
    'gigi',
    'truly-random',
    5.620,
    'If they are truly random, then they are as secure as anything can be.',
  ),
  'gigi-act-2': clip('gigi', 'act-2', 3.152, 'Black and white. Number 21.'),
  'gigi-year-2140': clip(
    'gigi',
    'year-2140',
    6.838,
    "And that's why we know in the year approximately 2140, all 21 million Bitcoin will be mined.",
  ),
  'gigi-quintillion': clip(
    'gigi',
    'quintillion',
    4.435,
    'It turns out that these are 18 quintillion grains of rice.',
  ),
  'gigi-fuckton': clip('gigi', 'fuckton', 3.435, "So it's a literal metric fuckton of rice."),
  'gigi-lot-of-rice': clip('gigi', 'lot-of-rice', 1.092, 'It is a lot of rice.'),
  'gigi-five-minutes-ago': clip(
    'gigi',
    'five-minutes-ago',
    3.572,
    'Five minutes ago it was my million sats.',
  ),
  'gigi-who-owns': clip('gigi', 'who-owns', 0.930, 'Who owns them now?'),
  'gigi-keys-coins': clip(
    'gigi',
    'keys-coins',
    3.817,
    "And so that's why the keys are equivalent to the coins.",
  ),
  'gigi-trust-root': clip('gigi', 'trust-root', 1.900, 'So, trust is the root problem.'),
  'gigi-nice-smile': clip(
    'gigi',
    'nice-smile',
    5.532,
    'We always had some people that were dressed very nicely, with a very nice smile on their ' +
    'face.',
  ),
  'gigi-just-trust-us': clip(
    'gigi',
    'just-trust-us',
    4.192,
    'And they would say, well, just trust us, we will take care of everything.',
  ),
  'gigi-separation': clip(
    'gigi',
    'separation',
    3.387,
    'Bitcoin is about the separation of money and state.',
  ),
  'gigi-not-enough': clip(
    'gigi',
    'not-enough',
    4.400,
    'And for the separation of money and state cryptography is not enough.',
  ),
  'gigi-riddle': clip('gigi', 'riddle', 2.625, 'I want to tell you a bitcoin riddle'),
  'gigi-correct-answer': clip(
    'gigi',
    'correct-answer',
    6.005,
    'And the correct answer, very counter intuitively, is always 10 minutes.',
  ),
  'gigi-gamblers-fallacy': clip(
    'gigi',
    'gamblers-fallacy',
    2.805,
    'You made the gambler’s fallacy.',
  ),
  'gigi-truth-emerges': clip('gigi', 'truth-emerges', 2.530, 'Every 10 minutes, truth emerges.'),
  'gigi-self-evident': clip(
    'gigi',
    'self-evident',
    4.562,
    'And the beautiful thing about proof of work is that it is self-evident.',
  ),
  'gigi-map-territory': clip(
    'gigi',
    'map-territory',
    3.585,
    'In Bitcoin, truly, the map is the territory.',
  ),
  'gigi-confirmed': clip('gigi', 'confirmed', 1.649, 'Moral code confirmed.'),
  'gigi-every-10-no-trust': clip(
    'gigi',
    'every-10-no-trust',
    4.627,
    "And that's what Bitcoin is saying, every 10 minutes without relying on trust.",
  ),
  'gigi-private-knowledge': clip(
    'gigi',
    'private-knowledge',
    3.445,
    'Bitcoin is private knowledge, 12 words in your head.',
  ),
};
// voice:end

/** The switch per speaker: false silences all their clips (a release withdrawn). */
export const VOICE_ON: Readonly<Record<VoiceSpeaker, boolean>> = { gigi: true };

/** What the subtitle box shows while a speaker's clip really plays. */
export const VOICE_TAG: Readonly<Record<VoiceSpeaker, string>> = { gigi: "Gigi's own voice" };

/** False for ?voice=0, which silences every voice for the session; true otherwise. */
export function voiceParam(search: string): boolean {
  return new URLSearchParams(search).get('voice') !== '0';
}
