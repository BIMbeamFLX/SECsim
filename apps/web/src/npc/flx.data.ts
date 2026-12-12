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
 * Gigi's reactions are fiction, not quotes, and need his release (needsRelease: 'gigi', and the
 * marker on each). Pablo's replies are his released lines, word for word (docs/RELEASES.md,
 * Pablo 2026-12-10); no line jokes about him.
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

/** One of his DJ lines on WEB5 FM, between two radio tracks (audio/radio.data.ts). */
export interface FlxRadioLine {
  /** `{title}` and `{artist}` become the next track's title and artist. */
  text: string;
  /** Only when this soundtrack track is next; without it the line takes its turn. */
  track?: string;
}

/** Speaker name of FLX600 in subtitles, feed, the lock-in and the radio. */
export const FLX_NAME = 'FLX600';

/** Speaker of a fallback line in the feed and the lock-in, where nobody stands nearest. */
export const FLX_COHORT = 'The cohort';

/** Voices that already speak in the Bay channel and the lock-in, though not as figures. */
export const FLX_CHANNEL_VOICES = ['LGTM', 'Avó Lurdes'] as const;

/** The player as a reactor, named like every player line; always there, he talks to them. */
export const FLX_PLAYER = 'YOU';

/**
 * Figures a 'near' fallback never goes to, though they stand nearest: its words are invented.
 * Gigi's release covers only his own talk (CLAUDE.md "Gigi's release"), and "FLX, no." is not
 * on Pablo's released list (docs/RELEASES.md). Neither has a fallback of his own: each answers
 * only with his own reactions, Gigi's marked for his release, Pablo's as he released them.
 */
export const FLX_NEAR_SKIP: readonly string[] = ['Gigi', 'Pablo'];

export const FLX = {
  name: FLX_NAME,
  quips: [
    // Cowork courtyard, talk (T): said to the new arrival on day one, which is the wrong
    // moment for all of it. Pablo (3.2 m) and Gigi (5.6 m) stand nearest, so they answer; Jin
    // (8.3 m) and SECrab (8.8 m) stand within presentM too (place 2 offsets, npc/data.ts), and
    // a missing reactor's "FLX, no." falls to Jin, the nearest outside FLX_NEAR_SKIP. During
    // hear-kickoff FLX600 sits among the cohort on kickoff-a3 (npc/seats.data.ts).
    {
      id: 'c-welcome',
      angle: 'timing',
      when: 'now',
      moment: 'talk',
      line: "Welcome to SEC! Six weeks, no salary, one shower for nine nerds. You'll fucking love it.",
      reaction: { by: 'Pablo', text: "The shower part is true. Don't put it on the website." },
    },
    {
      id: 'c-agents',
      angle: 'tech',
      when: 'now',
      moment: 'talk',
      line: 'I run 40 AI agents. One does the work. The other 39 hold meetings about it and bill me.',
      reaction: { by: 'Pablo', text: 'So you built a bank.' },
    },
    {
      id: 'c-border',
      angle: 'tyrol',
      when: 'now',
      moment: 'talk',
      line: "Fun fact nobody asked for: in 1919 they moved my border. I'm still writing the complaint.",
      // needs Gigi's release
      reaction: { by: 'Gigi', text: 'Four minutes. He held the Tyrol lecture for four minutes.' },
      needsRelease: 'gigi',
    },
    {
      id: 'c-nomad',
      angle: 'tech',
      when: 'now',
      moment: 'talk',
      line:
        'Digital nomad: escaped the system to sell it a productivity template and a shit breathwork course.',
      reaction: { by: 'Pablo', text: 'He took that breathwork course. He cried in minute one.' },
      note: 'his line said "a Notion template" when Pablo saw it; the reply is as released',
    },
    {
      id: 'c-seed',
      angle: 'timing',
      when: 'now',
      moment: 'talk',
      line: 'You look like someone with a seed phrase in a cloud photo album. No judgement. All judgement.',
      reaction: { by: 'Pablo', text: 'He says that to everyone. He is right about half of them.' },
    },
    // Table tennis with Pablo, after the match; no line jokes about him.
    {
      id: 'tt-loss',
      angle: 'timing',
      when: 'now',
      moment: 'tt-loss',
      line: 'Eleven nil. Even a central bank keeps more reserves than that. Fucking tragic.',
      reaction: { by: 'Pablo', text: 'Mandatory means you come back tomorrow.' },
    },
    {
      id: 'tt-win',
      angle: 'tech',
      when: 'now',
      moment: 'tt-win',
      line: 'Filmed your victory dance. Posted it to every relay. No delete button. Forever, baby.',
      reaction: { by: 'Pablo', text: 'Best of three. Best of five. Shut up, FLX.' },
      note: 'new line: the released one was a joke about Pablo; his reply is as released',
    },
    // First Light, Bay channel feed. Line and answer land together (game.ts groups them).
    {
      id: 'm-first-msg',
      angle: 'timing',
      when: 'now',
      moment: 'mesh-first-msg',
      line: "First message on the island mesh is mine. It says 'test test, does this shit work'. History.",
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
      line: 'That antenna is so low it gets signal from the sewer. Get it on a roof, you absolute Knödel.',
      reaction: { by: 'BitBlitBoi', text: 'Height first. Crude and correct. My least favourite combo.' },
    },
    {
      id: 'm-cloud',
      angle: 'tech',
      when: 'now',
      moment: 'mesh-why-cloud',
      line: "Of course. The one cloud on this island that's actually in the way. Fuck you, weather.",
      // needs Gigi's release
      reaction: { by: 'Gigi', text: 'Correct diagnosis. Worst possible delivery.' },
      needsRelease: 'gigi',
      note: 'the cloud why exists in lines.data.ts; the sight model does not report it yet',
    },
    {
      id: 'm-ship',
      angle: 'tech',
      when: 'now',
      moment: 'mesh-why-ship',
      line: '4,000 tourists in matching lanyards, parked in our link. Buffet first, culture never.',
      reaction: { by: 'Shadrach', text: 'He is not wrong. That is what makes it worse.' },
      note: 'the ship why exists in lines.data.ts; the sight model does not report it yet',
    },
    {
      id: 'm-gossip',
      angle: 'tyrol',
      when: 'now',
      moment: 'mesh-long-link',
      line: 'A kilometre on a coin cell? My aunt in Innichen sends gossip three valleys on pure spite.',
      reaction: { by: 'BitBlitBoi', text: 'Gossip protocol. He is technically correct. I hate it.' },
    },
    {
      id: 'm-lurdes',
      angle: 'timing',
      when: 'now',
      moment: 'mesh-perch-lurdes',
      line: 'Avó, we pay for the balcony in poncha. Hard money. Unlike the euro, it gets you drunk.',
      reaction: { by: 'Avó Lurdes', text: 'Bring two. One is for listening to you.' },
    },
    {
      id: 'm-sunset',
      angle: 'tech',
      when: 'now',
      moment: 'mesh-join-barreirinha',
      line: 'Influencer on take 40 of the sunset. The sun should invoice that parasite.',
      // needs Gigi's release
      reaction: { by: 'Gigi', text: "You're in his shot now, FLX. Wave. You're content." },
      needsRelease: 'gigi',
    },
    {
      id: 'm-monte',
      angle: 'tyrol',
      when: 'now',
      moment: 'mesh-join-monte',
      line: "560 metres and they call it Monte? At home that's the fucking cellar.",
      reaction: { by: 'Franchovy', text: "He said 'at home' again. That's twelve today. I count." },
    },
    // Lock-in room and the Demo Day show, W1 "Proof of Coffee".
    {
      id: 'd-glitch',
      angle: 'timing',
      when: 'now',
      moment: 'show-glitch',
      line: 'Look, the bank is robbing us live on stage. Usually the bastards at least send a letter.',
      // needs Gigi's release
      reaction: { by: 'Gigi', text: "Mute row three. He has no mic? Mute him anyway." },
      needsRelease: 'gigi',
      note: 'the glitch is the bank cheating live (a slip, page 2 or the money printer)',
    },
    {
      id: 'd-holiday',
      angle: 'tech',
      when: 'now',
      moment: 'show-extra',
      line: 'LGTM just shat on the ledger live. A bank calls that a bank holiday and charges you a fee.',
      reaction: { by: 'LGTM', text: 'Logged as feature request #4412: bank holiday mode.' },
    },
    {
      id: 'd-ratio',
      angle: 'timing',
      when: 'now',
      moment: 'show-question',
      line: 'Real question: how much of this is LGTM and how much is you crying in the annex at 4 a.m.?',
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
    // Lock-in steps: he talks over the win, which is the wrong moment for a lecture.
    {
      id: 'l-signature',
      angle: 'tyrol',
      when: 'now',
      moment: 'lockin-ledger',
      line: 'One signature and it counts? Back home that takes three stamps, two languages and a cousin.',
      reaction: { by: 'Jin', text: 'He is crying. Over a form. Again.' },
    },
    {
      id: 'l-tattoo',
      angle: 'timing',
      when: 'now',
      moment: 'lockin-key',
      line:
        'Now tattoo the 24 words on your arse. I did. Restoring needs a mirror and a brave friend.',
      reaction: { by: 'LGTM', text: 'Backup verified. Visually. Requesting a memory wipe.' },
      note: 'fires when the key puzzle (the 24 words) is solved; the joke is on FLX600 himself',
    },
    {
      id: 'l-custody',
      angle: 'tyrol',
      when: 'now',
      moment: 'lockin-box',
      line: 'Self-custody! My grandad lived in three states and never moved house. Borders are a scam.',
      reaction: { by: 'BitBlitBoi', text: "That's not custody. That's being stubborn in place." },
    },
    {
      id: 'l-21m',
      angle: 'tyrol',
      when: 'now',
      moment: 'lockin-coins',
      line: '21 million coins, hard cap. South Tyrol: 116 towns, at least 232 names. Also hard cap. Sadly.',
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
      angle: 'tech',
      when: 'later',
      moment: 'bbq-frozen',
      line: 'Frozen accounts? In Innichen we call that winter. The bank still charges for the ice.',
      reaction: { by: 'Franchovy', text: '(takes his plate) No more Speck for you.' },
    },
    {
      id: 'b-water',
      angle: 'tyrol',
      when: 'later',
      moment: 'bbq-water',
      line: 'Time out! Innichen water drains to the Black Sea. Nobody cares? Carry on, soggy bastards.',
      reaction: { by: 'BitBlitBoi', text: '(stares) He checked the watershed. Mid water fight.' },
    },
    // Later weeks (later).
    {
      id: 'w2-delete',
      angle: 'timing',
      when: 'later',
      moment: 'w2-delete',
      line: 'No delete? Then sorry in advance for everything I post drunk this week. Especially Thursday.',
      reaction: { by: 'LGTM', text: 'Pre-apology cached. 340 notes queued.' },
    },
    {
      id: 'w2-relay',
      angle: 'tyrol',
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
      line: 'Half my villages got a second name in 1916 from one guy with a dictionary.',
      reaction: { by: 'Shadrach', text: 'I have the 1916 edition. Do not get him started.' },
    },
    {
      id: 'w3-ask',
      angle: 'tech',
      when: 'later',
      moment: 'w3-ask',
      line: 'Napplets ask permission first. My bank app never asked before it sold my arse to advertisers.',
      // needs Gigi's release
      reaction: { by: 'Gigi', text: 'Who let the ad break in?' },
      needsRelease: 'gigi',
    },
    {
      id: 'w5-fips',
      angle: 'tech',
      when: 'later',
      moment: 'w5-fips',
      line: "Fuck IPs. Also fuck MAC addresses, DNS and whoever named it 'the cloud'. Sorry, go on.",
      // needs Gigi's release
      reaction: { by: 'Gigi', text: 'That was the abstract. Thank you, FLX. Sit.' },
      needsRelease: 'gigi',
    },
    {
      id: 's-bank',
      angle: 'timing',
      when: 'later',
      moment: 'satire-bank',
      line: 'A referral bonus? So I get paid to get my friends fleeced. Classic bank. Where do I sign?',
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
      line: 'Flip-flops on an 1,800 m ridge. Bold. At home mountain rescue invoices you for that shit.',
      reaction: { by: FLX_PLAYER, text: '(looks down. Flip-flops. Says nothing.)' },
    },
    {
      id: 's-seam',
      angle: 'tyrol',
      when: 'later',
      moment: 'seam-tunnel',
      line: "They cut 10 km out of the island. Same trick they pulled on my grandpa's border.",
      reaction: { by: 'Shadrach', text: 'He has a folder on this. Do not ask about the folder.' },
    },
  ] satisfies readonly FlxQuipDef[],
  /**
   * Fallback answers when the named reactor is not there. 'near' is said by whoever stands
   * closest, but never by a figure of FLX_NEAR_SKIP (Gigi, Pablo: they say only marked or
   * released lines); the others need their speaker present.
   */
  reactions: [
    { id: 'no', by: 'near', text: 'FLX, no.' },
    { id: 'stare', by: 'BitBlitBoi', text: '(stares in silence.)' },
    { id: 'plate', by: 'Franchovy', text: "(takes FLX's plate away.)" },
    { id: 'logged', by: 'LGTM', text: 'Logged as feature request.' },
  ],
  mute: {
    label: 'FLX, no.',
    hint: "Mutes FLX600's quips. He is still there. He knows.",
    off: "Fine. I'll save it for Demo Day.",
    back: 'I was muted for {minutes} minutes. I wrote 40 new ones.',
    plate: "Plate's gone. Morale's gone. See you tomorrow.",
  },
  /**
   * His DJ lines on WEB5 FM; audio/radio.data.ts puts them in turn with the cohort's. While he
   * is muted the radio skips them and the next speaker in turn names the track.
   */
  radio: [
    { text: 'The bank billed us for this dedication. Next: {title} by {artist}.' },
    { text: 'No ads, grey gentlemen. Sats only. Next: {title} by {artist}.' },
    { text: 'For all who bought a token on a boat. Next: {title} by {artist}.' },
  ] satisfies readonly FlxRadioLine[],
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
    /** The plate gag at most this often per session. */
    platePerSession: 2,
  },
} as const;

/** One quip as data. */
export type FlxQuip = (typeof FLX.quips)[number];
