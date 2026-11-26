/**
 * FLX600: the cohort member who says the joke nobody should say in that moment. Every word he
 * and his audience say lives here, so the lines can be rewritten without touching code
 * (npc/flx.ts picks, times and mutes them).
 *
 * Roster figure (Street of SEC, opt-in by registration). Decided by Felix on 2026-11-26. The
 * edge is WHEN and HOW, never WHO: he roasts himself, South Tyrol, the cohort, banks, states,
 * shitcoiners, tech bros, influencers, tourists' behaviour and bureaucracy. No jokes on
 * ethnicity, skin colour, religion, disability, gender or sexuality, no slurs, no real private
 * persons, no violence, no sexual content. Nothing of the week 6 finale.
 *
 * Gigi's reactions are fiction, not quotes, and need his release (needsRelease: 'gigi').
 * Facts for felix-bot or Felix to confirm: Innichen drains to the Drau and the Black Sea; South
 * Tyrol has 116 municipalities; most Italian place names come from the 1916 list; the Monte
 * cable car top is about 560 m; South Tyrol bills non-emergency mountain rescue. "61 percent"
 * and the token are fiction.
 */

/** Where a moment comes from; a system reports the id, flx.ts picks the line. */
export type FlxMomentId =
  | 'talk'
  | 'tt-win'
  | 'tt-loss'
  | 'mesh-first-msg'
  | 'mesh-why-height'
  | 'mesh-why-cloud'
  | 'mesh-why-ship'
  | 'mesh-long-link'
  | 'mesh-perch-lurdes'
  | 'mesh-join-barreirinha'
  | 'mesh-join-monte'
  | 'show-glitch'
  | 'show-extra'
  | 'show-question'
  | 'show-token'
  | 'lockin-box'
  | 'lockin-key'
  | 'lockin-ledger'
  | 'lockin-coins'
  | 'bbq-steak'
  | 'bbq-frozen'
  | 'bbq-water'
  | 'w2-delete'
  | 'w2-relay'
  | 'w2-names'
  | 'w3-ask'
  | 'w5-fips'
  | 'w5-sender'
  | 'satire-bank'
  | 'satire-shitcoin'
  | 'walk-flipflops'
  | 'seam-tunnel';

/** Who answers him, as the subtitle or feed shows the name. */
export interface FlxReaction {
  by: string;
  text: string;
}

/** One quip: his line and the cohort's answer. */
export interface FlxQuipDef {
  id: string;
  angle: 'timing' | 'tyrol' | 'tech';
  /** 'now': a system of today's build reports the moment; 'later': it waits for its system. */
  when: 'now' | 'later';
  moment: FlxMomentId;
  /** At most 100 characters. */
  line: string;
  reaction: FlxReaction | null;
  needsRelease?: 'gigi';
  /** Spoiler-grade: never in public material. */
  spoiler?: true;
  note?: string;
}

/** Speaker name of FLX600 in subtitles, feed and the lock-in. */
export const FLX_NAME = 'FLX600';

/** Speakers who are not in the world yet; their reactions fall back to the pool. */
export const FLX_ABSENT = ['Jin'] as const;

/** Speaker of a fallback line in the feed and the lock-in, where nobody stands nearest. */
export const FLX_COHORT = 'The cohort';

/** Voices that already speak in the Bay channel and the lock-in, though not as figures. */
export const FLX_CHANNEL_VOICES = ['LGTM', 'Avó Lurdes'] as const;

export const FLX = {
  name: FLX_NAME,
  quips: [
    // Cowork courtyard, talk (T).
    {
      id: 'c-agents',
      angle: 'tyrol',
      when: 'now',
      moment: 'talk',
      line: 'I have 40 agents. One does the work. The other 39 are its management.',
      reaction: { by: 'Pablo', text: 'So you built a bank.' },
    },
    {
      id: 'c-nomad',
      angle: 'tech',
      when: 'now',
      moment: 'talk',
      line: 'Digital nomad: a man who escaped the system to sell the system a Notion template.',
      reaction: {
        by: 'Shadrach',
        text: 'I kept a copy of that template. From 1998. It was called a spreadsheet.',
      },
    },
    {
      id: 'c-slides',
      angle: 'tyrol',
      when: 'now',
      moment: 'talk',
      line: "I'll show you my Drei Zinnen slides. All 300. It's the same three rocks.",
      reaction: { by: 'Franchovy', text: "I'll make coffee. Slide four takes a while." },
    },
    {
      id: 'c-bword',
      angle: 'tech',
      when: 'now',
      moment: 'talk',
      line: 'Did you say the B-word? In this house we say Timechain, or we say nothing and cry.',
      reaction: { by: 'LGTM', text: 'Auto-replaced in all 341 docs. Including your birthday card.' },
    },
    {
      id: 'c-dialect',
      angle: 'timing',
      when: 'now',
      moment: 'talk',
      line: 'Relax. Prod is like my dialect: broken to outsiders, perfect to us.',
      reaction: { by: 'LGTM', text: "Agreed. Closing incident as 'working as intended'." },
    },
    // Table tennis with Pablo, after the match.
    {
      id: 'tt-loss',
      angle: 'timing',
      when: 'now',
      moment: 'tt-loss',
      line: 'Eleven nil. Even a central bank keeps more reserves than you.',
      reaction: { by: 'Pablo', text: 'Mandatory means you come back tomorrow.' },
    },
    {
      id: 'tt-win',
      angle: 'tyrol',
      when: 'now',
      moment: 'tt-win',
      line: 'Pablo lost? The table only has German markings. Unfair.',
      reaction: { by: 'Pablo', text: 'The table has no markings. Serve, FLX.' },
      note: 'adapted: Pablo loses instead of FLX',
    },
    // First Light, Bay channel feed.
    {
      id: 'm-first-msg',
      angle: 'timing',
      when: 'now',
      moment: 'mesh-first-msg',
      line: "First message over the mesh and it's mine. It says 'is this thing on'. History.",
      reaction: {
        by: 'BitBlitBoi',
        text: 'It arrived twice. Even the network wants you to rethink it.',
      },
    },
    {
      id: 'm-mast',
      angle: 'tyrol',
      when: 'now',
      moment: 'mesh-why-height',
      line: "That mast? I've seen Knödel with better structural integrity.",
      reaction: { by: 'BitBlitBoi', text: "Knödel don't have a radiation pattern, FLX." },
    },
    {
      id: 'm-cloud',
      angle: 'tech',
      when: 'now',
      moment: 'mesh-why-cloud',
      line: "The cloud is someone else's computer. The mesh is my computer on someone else's roof.",
      reaction: { by: 'Gigi', text: 'Best summary of the week. Never say it again.' },
      needsRelease: 'gigi',
      note: 'the cloud why exists in lines.data.ts; the sight model does not report it yet',
    },
    {
      id: 'm-ship',
      angle: 'tech',
      when: 'now',
      moment: 'mesh-why-ship',
      line: 'Look, 4,000 people arriving to buy the same fridge magnet. An NFT launch with a buffet.',
      reaction: { by: 'Shadrach', text: 'He is not wrong. That is what makes it worse.' },
      note: 'the ship why exists in lines.data.ts; the sight model does not report it yet',
    },
    {
      id: 'm-gossip',
      angle: 'tech',
      when: 'now',
      moment: 'mesh-long-link',
      line: 'LoRa reaches the next valley on a coin cell. Innichen gossip gets there faster, no battery.',
      reaction: { by: 'BitBlitBoi', text: 'Gossip protocol. He is technically correct. I hate it.' },
    },
    {
      id: 'm-lurdes',
      angle: 'timing',
      when: 'now',
      moment: 'mesh-perch-lurdes',
      line: 'Avó, add Knödel or I fork the menu!',
      reaction: { by: 'Avó Lurdes', text: 'Fork your own lunch.' },
    },
    {
      id: 'm-sunset',
      angle: 'tech',
      when: 'now',
      moment: 'mesh-join-barreirinha',
      line: 'That guy filmed the sunset forty times. The sun wants a revenue share and a disclaimer.',
      reaction: { by: 'Gigi', text: 'We are not together. I came on the bus.' },
      needsRelease: 'gigi',
    },
    {
      id: 'm-monte',
      angle: 'tyrol',
      when: 'now',
      moment: 'mesh-join-monte',
      line: "560 metres. At home that's the basement. The wine cellar is higher.",
      reaction: { by: 'Gigi', text: 'I have never seen this man.' },
      needsRelease: 'gigi',
    },
    // Lock-in room and the Demo Day show, W1 "Proof of Coffee".
    {
      id: 'd-404',
      angle: 'timing',
      when: 'now',
      moment: 'show-glitch',
      line: "404. The demo is so private even the demo can't find it.",
      reaction: { by: 'Gigi', text: 'I have never seen this man before in my life.' },
      needsRelease: 'gigi',
    },
    {
      id: 'd-holiday',
      angle: 'tech',
      when: 'now',
      moment: 'show-extra',
      line: 'Relax. When a bank breaks prod they call it a bank holiday and charge you a fee for it.',
      reaction: { by: 'LGTM', text: 'Logged as feature request #4412: bank holiday mode.' },
    },
    {
      id: 'd-ratio',
      angle: 'timing',
      when: 'now',
      moment: 'show-question',
      line: 'How much of this is LGTM and how much is you crying in the annex at 4 a.m.?',
      reaction: { by: 'BrainOrb', text: 'The ratio is confidential.' },
    },
    {
      id: 'd-token',
      angle: 'tech',
      when: 'later',
      moment: 'show-token',
      line: "There's no token. There's a Knödel. You can hold it, it's scarce, and it doesn't rug.",
      reaction: { by: 'Franchovy', text: 'That is my Knödel. It just rugged.' },
      note: 'waits for the investor\'s "what is the token?" choice; the W1 show has none yet',
    },
    {
      id: 'l-signature',
      angle: 'tyrol',
      when: 'now',
      moment: 'lockin-ledger',
      line: "One signature and it's valid? At home I fill every form twice. I'm crying.",
      reaction: { by: 'Jin', text: "That's the first nice thing he's said all week." },
    },
    {
      id: 'l-tattoo',
      angle: 'timing',
      when: 'now',
      moment: 'lockin-key',
      line: 'Or tattoo it. Shadrach did, and now his back is worth more than his flat.',
      reaction: { by: 'Shadrach', text: 'It is a map. Of a different thing.' },
      note: 'fires when the key puzzle (the 24 words) is solved',
    },
    {
      id: 'l-custody',
      angle: 'tyrol',
      when: 'now',
      moment: 'lockin-box',
      line: 'Self-custody? My grandad lived in three states and never once moved house.',
      reaction: { by: 'BitBlitBoi', text: "That's not custody. That's being stubborn in place." },
    },
    {
      id: 'l-21m',
      angle: 'tyrol',
      when: 'now',
      moment: 'lockin-coins',
      line: '21 million coins. South Tyrol has 116 towns and at least 232 names for them.',
      reaction: { by: 'Shadrach', text: "Plus Ladin. He forgot Ladin. Now he'll explain Ladin." },
    },
    // Barbecue (later).
    {
      id: 'b-stake',
      angle: 'tech',
      when: 'later',
      moment: 'bbq-steak',
      line: 'Proof of Work: Franchovy grilled for an hour. Proof of Stake: I hold a plate and want a cut.',
      reaction: { by: 'Franchovy', text: '(takes his plate) Slashed.' },
    },
    {
      id: 'b-winter',
      angle: 'timing',
      when: 'later',
      moment: 'bbq-frozen',
      line: 'Frozen accounts. In Innichen we just call that winter.',
      reaction: { by: 'Franchovy', text: '(takes his plate) No more Speck for you.' },
    },
    {
      id: 'b-water',
      angle: 'tyrol',
      when: 'later',
      moment: 'bbq-water',
      line: "Fun fact: Innichen water flows to the Black Sea. We're Italian, our water emigrated.",
      reaction: { by: 'BitBlitBoi', text: '(stares) He checked the watershed. Mid water fight.' },
    },
    // Later weeks (later).
    {
      id: 'w2-delete',
      angle: 'timing',
      when: 'later',
      moment: 'w2-delete',
      line: "Then I'd like to apologise now for everything I post this week.",
      reaction: { by: 'LGTM', text: 'Pre-apology cached. 340 notes queued.' },
    },
    {
      id: 'w2-relay',
      angle: 'tech',
      when: 'later',
      moment: 'w2-relay',
      line: 'A relay is like my aunt in Innichen: stores everything you say, forwards it to everyone.',
      reaction: { by: 'BrainOrb', text: 'So she is censorship-resistant.' },
    },
    {
      id: 'w2-names',
      angle: 'tyrol',
      when: 'later',
      moment: 'w2-names',
      line: 'Half my villages got their second name in 1916 from one guy with a dictionary.',
      reaction: { by: 'Shadrach', text: 'I have the 1916 edition. Do not get him started.' },
    },
    {
      id: 'w3-ask',
      angle: 'tech',
      when: 'later',
      moment: 'w3-ask',
      line: 'Napplets ask permission first. Revolutionary. My bank app never asked before it sold me.',
      reaction: { by: 'Gigi', text: 'Who let the ad break in?' },
      needsRelease: 'gigi',
    },
    {
      id: 'w5-fips',
      angle: 'tech',
      when: 'later',
      moment: 'w5-fips',
      line: "Fuck IPs. Also fuck MAC addresses, DNS and whoever named it 'the cloud'. Sorry, go on.",
      reaction: { by: 'Gigi', text: 'That was the abstract. Thank you, FLX. Sit.' },
      needsRelease: 'gigi',
    },
    {
      id: 'w5-sender',
      angle: 'timing',
      when: 'later',
      moment: 'w5-sender',
      line: 'Moment of silence. It went out as it lived: on the wrong frequency.',
      reaction: { by: 'BitBlitBoi', text: 'It did not go out. It was never on. I traced it.' },
      spoiler: true,
    },
    {
      id: 's-bank',
      angle: 'timing',
      when: 'later',
      moment: 'satire-bank',
      line: 'Do you have a referral code? I want to lose my time with a bonus.',
      reaction: { by: 'BitBlitBoi', text: '(stares. The stare has a stack trace.)' },
    },
    {
      id: 's-speck',
      angle: 'tyrol',
      when: 'later',
      moment: 'satire-shitcoin',
      line: 'Our Speck has protected origin. Your coin has a protected founder wallet.',
      reaction: { by: 'BitBlitBoi', text: "Traced it. He's right. Founder holds 61 percent." },
    },
    {
      id: 's-flipflops',
      angle: 'tyrol',
      when: 'later',
      moment: 'walk-flipflops',
      line: 'Flip-flops on a ridge. At home the mountain rescue sends you an invoice.',
      reaction: { by: 'Pablo', text: 'He says it like a man who has sent that invoice.' },
    },
    {
      id: 's-seam',
      angle: 'timing',
      when: 'later',
      moment: 'seam-tunnel',
      line: "They cut 10 km out of the island. Same trick they pulled on my grandpa's border.",
      reaction: { by: 'Shadrach', text: 'He has a folder on this. Do not ask about the folder.' },
    },
  ] satisfies readonly FlxQuipDef[],
  /**
   * Fallback answers when the named reactor is not there. 'near' is said by whoever stands
   * closest; the others need their speaker present.
   */
  reactions: [
    { id: 'no', by: 'near', text: 'FLX, no.' },
    { id: 'stare', by: 'BitBlitBoi', text: '(stares in silence.)' },
    { id: 'plate', by: 'Franchovy', text: "(takes FLX's plate away.)" },
    { id: 'deny', by: 'Gigi', text: "I don't know him. He followed me from the airport." },
    { id: 'logged', by: 'LGTM', text: 'Logged as feature request.' },
  ],
  mute: {
    label: 'FLX, no.',
    hint: "Mutes FLX600's quips. He is still there. He knows.",
    off: "Fine. I'll save it for Demo Day.",
    back: 'I was muted for {minutes} minutes. I wrote 40 new ones.',
    plate: "Plate's gone. Morale's gone. See you tomorrow.",
  },
  /** Design guesses, seconds of game time unless named otherwise. */
  timing: {
    cooldownS: 90,
    chance: 0.6,
    delayS: 0.8,
    reactS: 1.2,
    maxPer10Min: 4,
    /** No unprompted quip in the first minute of play. */
    quietStartS: 60,
    /** A world reactor counts as present within this distance of FLX600, metres. */
    presentM: 20,
    /** Gigi's denial at most this often per session, the plate at most this often. */
    denyPerSession: 1,
    platePerSession: 2,
  },
} as const;

/** One quip as data. */
export type FlxQuip = (typeof FLX.quips)[number];
