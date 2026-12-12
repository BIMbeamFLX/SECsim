/**
 * Gigi's week 1 kick-off (CLAUDE.md, "Week 1 demo and Gigi's kick-off" and "Gigi's release"):
 * Monday morning in the cowork courtyard, by the annex wall (kickoff/stage.ts), before the
 * welcome match. It follows his Riga talk through its three numbers, 12, 21 and 10, and ends on
 * the white rabbit that leads into the Walk.
 *
 * Gigi's words. Gigi agreed to be heard with his original Riga talk: he says its words, cut and
 * never rewritten, each played as a clip of his own reading with the line as its subtitle.
 * The jokes come from the room. Each line has a // cut: tag naming its recording.
 *
 * Sources and licence. Gigi's lines are verbatim cuts of "Cryptography is Not Enough" by Gigi
 * (Baltic Honeybadger 2022, Riga; https://dergigi.com/2022/09/10/cryptography-is-not-enough/),
 * in his own recorded voice. Text, slides and his
 * reading: CC BY-SA 4.0. Changes: cut and arranged; the room's lines are new. The deck text is
 * shared under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/); the code of this
 * file stays MIT, like all code of the game. Credited in tools/assets/credits.py (TEXTS), Menu >
 * Credits & data sources and README.md.
 *
 * The block from deck:start to deck:end is written by scripts/deck2ts.mjs from the content
 * team's locked deck, committed as docs/talks/kickoff/deck-final.json (docs/talks/kickoff.md);
 * rerun it, never edit the block by hand: tests/deck2ts.test.ts fails while the block differs
 * from what that deck writes. Everything outside the block stays as it is.
 */
import type { LineBeat, SlideDef, TalkDef } from './types';

// deck:start · generated from deck-final.json by scripts/deck2ts.mjs; never edit it by hand.
const TITLE = 'Cryptography is not enough';
const CARD = 'MAPS · KICK-OFF · THE ANNEX';
const G = 'Gigi';
const say = (speaker: string, text: string): LineBeat => ({ speaker, text });
// Gigi's own words, played as that clip of his reading.
const cut = (voice: string, text: string): LineBeat => ({ speaker: G, text, voice });
const stage = (text: string): LineBeat => ({ speaker: null, text });

// Each line by G (Gigi) has its tag right above it (tests/gigi-lines.ts): a cut of his
// talk, voiced by that clip of his reading, or a filler, text only. Answers and skip card
// included.
const SLIDES: SlideDef[] = [
  {
    screen: {
      title: 'Cryptography is not enough',
      sub: 'Gigi · Riga 2022 · CC BY-SA 4.0',
      art: 'kickoff-title',
    },
    beats: [
      stage("(BrainOrb's laptop posts gm. 14 times.)"),
      // cut: gigi-lets-begin
      cut('gigi-lets-begin', "Let's begin."),
      // cut: gigi-title
      cut('gigi-title', 'Cryptography is not enough.'),
      say('LGTM', 'TL;DR: cryptography is enough. Ticket closed.'),
      // cut: gigi-numbers
      cut('gigi-numbers', 'Numbers.'),
      // cut: gigi-three-numbers
      cut('gigi-three-numbers', 'The three numbers are 12, 21 and 10.'),
      say('Shadrach', 'Writing that down. On paper. Twice.'),
    ],
    builder: {
      text:
        "This kick-off follows Gigi's talk 'Cryptography is Not Enough' (Baltic Honeybadger " +
        '2022, Riga): three numbers in three acts, 12, 21 and 10, black and white first, orange ' +
        'in the third. Every line Gigi says here is cut from his own reading of it, in his own ' +
        'voice. Text, slides and reading: CC BY-SA 4.0.',
      confidence: 'high',
      source: 'https://dergigi.com/2022/09/10/cryptography-is-not-enough/',
    },
  },
  {
    screen: { title: 'Moral Code', sub: 'Act 1 · twelve words', art: 'kickoff-fish' },
    beats: [
      // cut: gigi-act-1
      cut('gigi-act-1', 'Number 12. Act 1.'),
      // cut: gigi-code
      cut('gigi-code', 'Bitcoin, as we all know, Bitcoin is code.'),
      // cut: gigi-moral-code
      cut('gigi-moral-code', "But in my opinion, more importantly, it's a moral code."),
      // cut: gigi-shall-not
      {
        speaker: G,
        text: 'You shall not inflate, you shall not confiscate, you shall not counterfeit.',
        voice: 'gigi-shall-not',
      },
      say('BrainOrb', "LGTM saved that as a to-do list. It skipped the 'not'."),
      // cut: gigi-not-steal
      cut('gigi-not-steal', 'In short, you shall not steal.'),
    ],
    builder: {
      text:
        "Gigi reads Bitcoin's rules as a moral code. No inflation: new coins only on the fixed " +
        'schedule. No confiscation: coins move only with their key. No counterfeit: every node ' +
        'rejects a fake coin or a coin spent twice. In short: you shall not steal.',
      confidence: 'high',
      source: 'https://dergigi.com/2022/09/10/cryptography-is-not-enough/',
    },
  },
  {
    screen: {
      title: 'Knowledge = Power · France = Bacon',
      sub: 'Act 1 · twelve words',
      art: 'kickoff-language',
    },
    beats: [
      // cut: gigi-knowledge-power
      cut('gigi-knowledge-power', 'Bitcoin is knowledge. And knowledge is power.'),
      // cut: gigi-deduce
      {
        speaker: G,
        text: 'Then we can easily deduce that Bitcoin is Bacon.',
        voice: 'gigi-deduce',
        screen: { title: 'Bitcoin = Bacon', sub: 'Act 1 · twelve words', art: 'kickoff-language' },
      },
      // cut: gigi-bacon-times-24
      cut('gigi-bacon-times-24', "Bacon times 24 that's Bitcoin."),
      say('Franchovy', "Our fridge has 24 words: all 'bacon'. Testnet. And a recipe."),
      // cut: gigi-verify-yourself
      cut('gigi-verify-yourself', 'So you can verify this yourself'),
      {
        // Nobody answers for 12 s: LGTM picks "“bacon”, twenty-four times".
        choice: {
          prompt: 'Verify it yourself. What do you type into a wallet app?',
          options: [
            {
              label: '“bacon”, twenty-four times',
              beats: [
                say('LGTM', "Valid! Moved BrainOrb's savings there."),
                stage('(BrainOrb checks. Empty. Everybody remembers bacon.)'),
              ],
            },
            {
              label: '“word”, twelve times',
              beats: [
                // cut: gigi-word-12
                {
                  speaker: G,
                  text: '12 times “word” also works and is also a valid Bitcoin wallet.',
                  voice: 'gigi-word-12',
                },
                say('BitBlitBoi', 'Valid. I tested it. So did half the internet.'),
              ],
            },
            {
              label: 'Words rolled with a die, like my seal',
              beats: [
                say('BitBlitBoi', 'Correct. The die is the only honest member of this cohort.'),
              ],
            },
          ],
          autoAfterS: 12,
          autoPick: 0,
        },
      },
      // cut: gigi-just-12
      cut('gigi-just-12', 'Bitcoin is just 12 magic words.'),
      // cut: gigi-truly-random
      {
        speaker: G,
        text: 'If they are truly random, then they are as secure as anything can be.',
        voice: 'gigi-truly-random',
      },
    ],
    builder: {
      text:
        'A seed phrase is usually 12 or 24 words from a list of 2048; the last word carries a ' +
        "checksum, so most word lists are invalid. Some single words pass when repeated: 'bacon' " +
        "24 times, 'word' 12 times. Valid is not safe: anyone can type them, so whatever is sent " +
        'there belongs to whoever is quickest. Only words chosen at random, with a die for ' +
        'example, stay yours.',
      confidence: 'high',
      source: 'https://github.com/bitcoin/bips/blob/master/bip-0039.mediawiki',
    },
  },
  {
    screen: {
      title: 'Bitcoin is 21 Million.',
      sub: 'Act 2 · twenty-one million',
      art: 'kickoff-rule',
    },
    beats: [
      // cut: gigi-act-2
      cut('gigi-act-2', 'Black and white. Number 21.'),
      say('LGTM', 'We agents voted to raise the 21 million. 13 to 1.'),
      say('BitBlitBoi', "Nodes don't vote. Each one checks the schedule."),
      // cut: gigi-year-2140
      {
        speaker: G,
        text:
          "And that's why we know in the year approximately 2140, all 21 million Bitcoin will be " +
          'mined.',
        voice: 'gigi-year-2140',
      },
    ],
    builder: {
      text:
        'New bitcoin come only with new blocks. The reward started at 50 and halves every ' +
        '210,000 blocks, so the supply stops just under 21 million (20,999,999.9769), with the ' +
        'last new sats around 2140. Every node checks this rule for itself; a vote cannot change ' +
        'it. One bitcoin is 100,000,000 sats.',
      confidence: 'high',
      source: 'https://en.bitcoin.it/wiki/Controlled_supply',
    },
  },
  {
    screen: {
      title: 'Rice on a Chessboard',
      sub: 'Act 2 · twenty-one million',
      art: 'kickoff-rice',
    },
    beats: [
      {
        // Nobody answers for 12 s: SECrab picks "A bowl".
        choice: {
          prompt:
            'A sage asks a king for rice: one grain on square one, doubled on every square. How ' +
            'much?',
          options: [
            {
              label: 'A bowl',
              beats: [
                say('SECrab', 'Square ten alone: 512 grains. My claws hurt.'),
              ],
            },
            {
              label: "A ship's hold",
              beats: [
                say('Shadrach', 'Our hold is full by square thirty-something. Then we sink.'),
              ],
            },
            {
              label: 'LGTM, compute it',
              beats: [
                say('LGTM', 'Sixty-four grains. Looks good to me.'),
                say('BrainOrb', 'Doubled, not added.'),
              ],
            },
          ],
          autoAfterS: 12,
          autoPick: 0,
        },
      },
      // cut: gigi-quintillion
      cut('gigi-quintillion', 'It turns out that these are 18 quintillion grains of rice.'),
      // cut: gigi-fuckton
      cut('gigi-fuckton', "So it's a literal metric fuckton of rice."),
      // cut: gigi-lot-of-rice
      cut('gigi-lot-of-rice', 'It is a lot of rice.'),
      say('Franchovy', "That's a lot of risotto."),
      say('BitBlitBoi', 'Twelve random words: a full board of rice on every grain.'),
    ],
    builder: {
      text:
        'One grain doubled over 64 squares makes 2^64 - 1 grains, about 18.4 quintillion: ' +
        "hundreds of billions of tonnes, centuries of the world's rice harvest. Twelve random " +
        'words give 2^128 possible seeds: (2^64)^2, a full chessboard of rice on every grain of ' +
        "the board. Guessing someone's words is finding one grain in all of that.",
      confidence: 'high',
      source: 'https://en.wikipedia.org/wiki/Wheat_and_chessboard_problem',
    },
  },
  {
    screen: { title: '1,000,000 sats', sub: 'Act 2 · twenty-one million', art: 'kickoff-seal' },
    beats: [
      say('SECrab', 'Wait. You put real twelve words on a slide?'),
      // cut: gigi-five-minutes-ago
      cut('gigi-five-minutes-ago', 'Five minutes ago it was my million sats.'),
      // cut: gigi-who-owns
      cut('gigi-who-owns', 'Who owns them now?'),
      say('LGTM', 'Me. Swept them to my key. Safe with me now.'),
      say('BrainOrb', 'Give them back.'),
      // cut: gigi-keys-coins
      cut('gigi-keys-coins', "And so that's why the keys are equivalent to the coins."),
      say('Shadrach', 'Show the print to anyone. Lend the stone to no one.'),
    ],
    builder: {
      text:
        "Gigi's picture: the twelve words open a box in cyberspace, and bitcoin lives only " +
        'inside such boxes. The words are the key and the key is the coins: whoever knows the ' +
        'words can move them. In Riga he showed the words of a box on a slide; he says it held a ' +
        'million sats and is empty now. Show your words to no one.',
      confidence: 'high',
      source: 'https://dergigi.com/2022/09/10/cryptography-is-not-enough/',
    },
  },
  {
    screen: { title: 'Trust us.', sub: 'Act 3 · ten minutes', art: 'kickoff-time' },
    beats: [
      // cut: gigi-trust-root
      cut('gigi-trust-root', 'So, trust is the root problem.'),
      say('BitBlitBoi', 'Root cause found.'),
      // cut: gigi-nice-smile
      {
        speaker: G,
        text:
          'We always had some people that were dressed very nicely, with a very nice smile on ' +
          'their face.',
        voice: 'gigi-nice-smile',
      },
      // cut: gigi-just-trust-us
      {
        speaker: G,
        text: 'And they would say, well, just trust us, we will take care of everything.',
        voice: 'gigi-just-trust-us',
      },
      say('LGTM', "Hey. That's my line."),
      // cut: gigi-separation
      cut('gigi-separation', 'Bitcoin is about the separation of money and state.'),
      // cut: gigi-not-enough
      {
        speaker: G,
        text: 'And for the separation of money and state cryptography is not enough.',
        voice: 'gigi-not-enough',
      },
      say('Pablo', 'The Time-Savings Bank encrypts too. It keeps the keys.'),
    ],
    builder: {
      text:
        "Gigi's Act 3: the root problem of money is trust, and trust can be abused. Keys and " +
        'ledgers are thousands of years old, yet they never made money that no one controls. ' +
        'Separating money from the state takes more than cryptography: it takes proof of work, ' +
        'the ten minutes.',
      confidence: 'high',
      source: 'https://dergigi.com/2022/09/10/cryptography-is-not-enough/',
    },
  },
  {
    screen: { title: 'Last block: 9 min ago', sub: 'Act 3 · ten minutes', art: 'kickoff-clock' },
    beats: [
      // cut: gigi-riddle
      cut('gigi-riddle', 'I want to tell you a bitcoin riddle'),
      {
        // Nobody answers for 12 s: LGTM picks "LGTM, you answer".
        choice: {
          prompt:
            'Blocks, the pages of the Timechain, come every ten minutes on average. Last one: 9 ' +
            'min ago. Next?',
          options: [
            {
              label: 'In about a minute',
              beats: [
                say('Franchovy', 'Nine minutes in, one to go. Like pasta.'),
              ],
            },
            {
              label: 'In about ten minutes',
              beats: [
                say('Shadrach', 'About ten. I keep every page since the first. I checked.'),
              ],
            },
            {
              label: 'LGTM, you answer',
              beats: [
                say('LGTM', "Overdue! I escalated it to the Timechain's manager."),
                say('BrainOrb', 'There is no manager.'),
              ],
            },
          ],
          autoAfterS: 12,
          autoPick: 2,
        },
      },
      // cut: gigi-correct-answer
      {
        speaker: G,
        text: 'And the correct answer, very counter intuitively, is always 10 minutes.',
        voice: 'gigi-correct-answer',
      },
      say('FLX600', "Nah, it's due. Like black after 15 reds. Lend me your seal stone?"),
      // cut: gigi-gamblers-fallacy
      cut('gigi-gamblers-fallacy', 'You made the gambler’s fallacy.'),
      stage('(Every hand covers a pocket.)'),
      say('BitBlitBoi', 'Mining has no memory. Every hash is a fresh ticket.'),
      // cut: gigi-truth-emerges
      cut('gigi-truth-emerges', 'Every 10 minutes, truth emerges.'),
    ],
    builder: {
      text:
        'A block is the next page of the Timechain. It comes every ten minutes on average; every ' +
        '2016 blocks the difficulty adjusts to hold that pace. Mining has no memory, so after ' +
        'nine quiet minutes the next block is still about ten minutes away. Expecting it sooner ' +
        "is the gambler's fallacy.",
      confidence: 'high',
      source: 'https://arxiv.org/abs/2003.00001',
    },
  },
  {
    screen: { title: 'PoW = self-evident', sub: 'Act 3 · ten minutes', art: 'kickoff-where' },
    beats: [
      // cut: gigi-self-evident
      {
        speaker: G,
        text: 'And the beautiful thing about proof of work is that it is self-evident.',
        voice: 'gigi-self-evident',
      },
      // cut: gigi-map-territory
      {
        speaker: G,
        text: 'In Bitcoin, truly, the map is the territory.',
        voice: 'gigi-map-territory',
        screen: {
          title: 'In Bitcoin, the map is the territory',
          sub: 'Act 3 · ten minutes',
          art: 'kickoff-where',
        },
      },
      say('LGTM', 'Renaming the week from Maps to Territory.'),
      say('Mapsky', 'Then I host the territory. One copy. In the middle.'),
      say('Shadrach', 'Everyone keeps a copy. I keep three. One is a tattoo.'),
    ],
    builder: {
      text:
        'Proof of work is self-evident: making a block takes real work, checking it takes a ' +
        'look, with no key and no authority. Anyone with a copy of the Timechain can check every ' +
        'block back to the first, and the 21 million with it: the record is the thing itself.',
      confidence: 'high',
      source: 'https://dergigi.com/2022/09/10/cryptography-is-not-enough/',
    },
  },
  {
    screen: { title: 'Moral code confirmed.', sub: 'Then the Walk · 16:30', art: 'kickoff-rabbit' },
    beats: [
      // cut: gigi-confirmed
      cut('gigi-confirmed', 'Moral code confirmed.'),
      // cut: gigi-not-steal
      cut('gigi-not-steal', 'In short, you shall not steal.'),
      say('BrainOrb', "LGTM fixed its to-do list. It found the 'not'."),
      // cut: gigi-every-10-no-trust
      {
        speaker: G,
        text: "And that's what Bitcoin is saying, every 10 minutes without relying on trust.",
        voice: 'gigi-every-10-no-trust',
      },
      say('Jin', 'E-scooters. Nobody walks on the Walk.'),
      stage('(A white rabbit hops past the door. It looks back.)'),
      say('Jin', 'At 16:30, follow the white rabbit.'),
    ],
    builder: {
      text:
        "Credit: 'Cryptography is Not Enough' by Gigi, Baltic Honeybadger 2022, Riga; text, " +
        'slides and his own reading at dergigi.com, CC BY-SA 4.0. Changes: cut short and ' +
        "arranged for the game; Gigi's lines are his own words in his own voice; the room's " +
        "lines are new. This talk's text is shared under CC BY-SA 4.0.",
      confidence: 'high',
      source: 'https://dergigi.com/2022/09/10/cryptography-is-not-enough/',
    },
  },
];

/** The skip card: the three best lines. */
const BEST: LineBeat[] = [
  // cut: gigi-private-knowledge
  cut('gigi-private-knowledge', 'Bitcoin is private knowledge, 12 words in your head.'),
  // cut: gigi-separation
  cut('gigi-separation', 'Bitcoin is about the separation of money and state.'),
  // cut: gigi-truth-emerges
  cut('gigi-truth-emerges', 'Every 10 minutes, truth emerges.'),
];
// deck:end

/** Gigi opens the week: cuts of his Riga talk in his own voice, then the rabbit. */
export const KICKOFF: TalkDef = {
  id: 'kickoff',
  speaker: 'gigi',
  title: TITLE,
  card: CARD,
  prompt: "E · Gigi's kick-off",
  // The source and its licence on every slide (see the header), at most 44 characters: the
  // Riga talk goes by its place and year here, and share-alike asks for forks.
  footer: { brand: 'SEC', note: 'GIGI, RIGA 2022 · CC BY-SA 4.0 · PLEASE FORK' },
  slides: SLIDES,
  best: BEST,
};

/**
 * Where Gigi gives the kick-off: at the head of the aisle between the two long tables
 * (coworkTech.ts LONG_TABLES, x 152 to 160), the Demo Day screen (x 147.95, z 735.0) behind
 * him, facing the room (+x). His whole E reach (OFFER_M, 2.5 m) stays east of the lock-in strip
 * along the annex wall (lockin nearAnnexWall: x up to 150.5), so E near him never opens the
 * lock-in. stageKickoff (kickoff/stage.ts) moves him here for the step `hear-kickoff`;
 * npc/data.ts keeps his home.
 */
export const KICKOFF_STAGE = { x: 153.2, z: 736.6, facing: Math.PI / 2 } as const;
