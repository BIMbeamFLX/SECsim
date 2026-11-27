/**
 * Every word of the ride navigation: Gigi's turn calls from the trailer, his lines when you miss
 * a turn, ride the wrong way, reroute or arrive, and the ride banter (Gigi first, the builder
 * answers). Felix edits the text here and nothing else; ids stay stable.
 *
 * Gigi is real (Street of SEC roster, opt-in). Every line is fiction in his voice, not a quote,
 * and needs Gigi's release, except the four marked quotes below. The joke is on the newbie and
 * on ourselves, never on Gigi.
 *
 * Gigi's voice was studied from his essays on https://www.dergigi.com/words (read 2026-11-26):
 * - Bitcoin Is Time, https://dergigi.com/2021/01/14/bitcoin-is-time/
 * - The Words We Use In Bitcoin, https://dergigi.com/2022/06/27/the-words-we-use-in-bitcoin/
 * - Stairs, https://dergigi.com/2019/02/01/stairs/
 * - Purple Text, Orange Highlights, https://dergigi.com/2023/04/04/purple-text-orange-highlights/
 * - Grug Speak, Grug Outside, Grug Happy,
 *   https://dergigi.com/2026/08/20/grug-speak-grug-outside-grug-happy/
 * - Slopocalypse Now, https://dergigi.com/2026/08/12/slopocalypse-now/
 * - Bitcoin Is An Idea, https://dergigi.com/2021/06/13/bitcoin-is-an-idea/
 * - What Is 21ism?, https://dergigi.com/2020/11/05/what-is-21ism/
 * - Ships, https://dergigi.com/2019/06/08/ships/
 * - Bitcoins Are Not Mined, They Are Issued over Time,
 *   https://dergigi.com/2023/04/12/bitcoins-are-not-mined-they-are-issued-over-time/
 * - True Names Not Required, https://dergigi.com/2020/07/21/true-names-not-required/
 * What we took: short declarative sentences, words matter (wallet, timechain, crypto), time as
 * the heart of Bitcoin, value for value and zaps, nyms over true names, stairs as life, warm
 * self-irony about building with too many agents, no patience for slop.
 *
 * Quotes (at most four, each credited in `quote`): see QUOTES.
 */

/** Name tags in the subtitle box. */
export const SPEAKERS = {
  gigi: 'GIGI',
  /** The player character, the builder. */
  builder: 'YOU',
} as const;

/** A short quote of Gigi's, with the essay it is from. */
export interface QuoteSource {
  title: string;
  url: string;
}

/** The four quotes used, by id; lines that use one carry `quote`. */
export const QUOTES: Readonly<Record<string, QuoteSource & { text: string }>> = {
  time: {
    text: 'Bitcoin is time',
    title: 'Bitcoin Is Time',
    url: 'https://dergigi.com/2021/01/14/bitcoin-is-time/',
  },
  people: {
    text: 'Bitcoin is made of people',
    title: 'The Words We Use In Bitcoin',
    url: 'https://dergigi.com/2022/06/27/the-words-we-use-in-bitcoin/',
  },
  names: {
    text: 'True Names not required',
    title: 'True Names Not Required',
    url: 'https://dergigi.com/2020/07/21/true-names-not-required/',
  },
  up: {
    text: 'Up implies down',
    title: 'Stairs',
    url: 'https://dergigi.com/2019/02/01/stairs/',
  },
};

/**
 * Template of one line. Placeholders: {turn} ("left", "a slight right", "a hard left"),
 * {Turn} (capitalised), {dir} ("left" or "right"), {m} (distance, "80 m"), {landmark}
 * ("the market hall"), {street} (OSM name), {then} (the second turn of a pair), {place} (the
 * goal's name plate). A line is only picked when all its placeholders have a value.
 */
export interface LineDef {
  id: string;
  text: string;
  /** Only for these manoeuvre kinds (e.g. sharp turns). */
  kinds?: readonly string[];
  /** Only for this goal (objective id). */
  goal?: string;
  /** Id in QUOTES if the line holds one of Gigi's own phrases. */
  quote?: string;
}

/** Gigi's turn calls, 60 to 120 m before a turn. Landmark lines win when a landmark is near. */
export const CALLS: readonly LineDef[] = [
  // With a landmark (the place names of the world and the OSM features at the junction).
  { id: 'lm-past', text: 'Past {landmark}, {turn}. {m}.' },
  { id: 'lm-at', text: '{Turn} at {landmark}. I walked it once. Twice. Stairs.' },
  { id: 'lm-see', text: 'See {landmark}? Turn {dir} there.' },
  { id: 'lm-instruction', text: '{Turn} by {landmark}. That is the whole instruction set.' },
  { id: 'lm-block', text: 'In {m}, {turn} at {landmark}. Like a block: it comes when it comes.' },
  { id: 'lm-verify', text: '{Turn} at {landmark}. Verify with your eyes, not your phone.' },
  // With the street the route turns into.
  { id: 'st-into', text: '{Turn} into {street}. Real name. Not a nym.' },
  { id: 'st-onto', text: '{Turn} onto {street} in {m}.' },
  { id: 'st-words', text: '{street}: {turn}. Words matter. So do street signs.' },
  { id: 'st-next', text: 'Next one, {turn}. {street}. Say it out loud, it helps.' },
  // Without either.
  { id: 'gen-in', text: '{Turn} in {m}.' },
  { id: 'gen-junction', text: 'Next junction, {turn}.' },
  { id: 'gen-signal', text: '{Turn} coming up. Signal. Nobody else here does.' },
  { id: 'gen-consensus', text: 'In {m}: {turn}. No consensus needed.' },
  { id: 'gen-trust', text: '{Turn} in {m}. Don\'t trust, verify. But also trust me.' },
  { id: 'gen-ticks', text: '{m}, then {turn}. Count the ticks.' },
  { id: 'gen-grug', text: 'Grug say: {turn}. {m}. Grug happy.' },
  // Hairpins.
  { id: 'sharp-hairpin', text: '{Turn}. A hairpin. The trailer and I have feelings about this.',
    kinds: ['sharp-left', 'sharp-right'] },
  { id: 'sharp-slow', text: 'Slow. {Turn}, almost back on ourselves. Funchal loves a switchback.',
    kinds: ['sharp-left', 'sharp-right'] },
  // Gentle ones.
  { id: 'slight-keep', text: 'Keep {dir} in {m}. Gently. Like a soft fork.',
    kinds: ['slight-left', 'slight-right'] },
];

/** Two turns close together, called as one. */
export const COMBO_CALLS: readonly LineDef[] = [
  { id: 'combo-then', text: '{Turn}, then right away {then}.' },
  { id: 'combo-hops', text: '{Turn} and then {then}. Two hops, one route.' },
  { id: 'combo-quick', text: 'Quick one: {turn}, {then}. Funchal was not planned by a committee.' },
];

/** You left the route right at a turn. */
export const MISSED: readonly LineDef[] = [
  { id: 'missed-history', text: 'That was the turn. It\'s fine. We reroute, we don\'t reorg.' },
  { id: 'missed-calm', text: 'We were meant to turn there. I say this calmly, from a trailer.' },
  { id: 'missed-refund', text: 'Turn missed. New route. No refunds, no hard feelings.' },
  { id: 'missed-left', text: 'Left means left. Recalculating. With love.',
    kinds: ['left', 'slight-left', 'sharp-left'] },
  { id: 'missed-right', text: 'That was a right. Your other right. Recalculating.',
    kinds: ['right', 'slight-right', 'sharp-right'] },
  { id: 'missed-scenic', text: 'Missed it. Scenic route it is. I wanted to see that wall anyway.' },
];

/** Riding against the route. */
export const WRONG_WAY: readonly LineDef[] = [
  { id: 'wrong-behind', text: 'Wrong way. Funchal looks great from behind too, but no.' },
  { id: 'wrong-bold', text: 'We are riding away from the goal. Bold. Turn around when you can.' },
  { id: 'wrong-difficulty', text: 'Other way. The difficulty adjustment can\'t fix this one.' },
  { id: 'wrong-uturn', text: 'U-turn when it\'s safe. The flat will not come to us.' },
  { id: 'wrong-time', text: 'Time only goes one way. This road too. Other way.' },
];

/** The new route lies behind the scooter: turn around first (the chip says so too). */
export const TURN_AROUND: readonly LineDef[] = [
  { id: 'ta-all', text: 'Turn around. Yes, all the way round. The trailer will cope.' },
  { id: 'ta-reorg', text: 'U-turn. Call it a one-block reorg.' },
  { id: 'ta-time', text: 'Time only goes forward. Scooters may cheat. Turn around.' },
  { id: 'ta-plan', text: 'Turn around when it\'s safe. I\'ll pretend this was the plan.' },
  { id: 'ta-behind', text: 'The goal is behind us. So is my faith in your sense of direction.' },
];

/** A new route after leaving the old one away from a turn. */
export const RECALC: readonly LineDef[] = [
  { id: 'recalc-island', text: 'New route. Same island.' },
  { id: 'recalc-yourway', text: 'Fine, we go your way. Recalculating.' },
  { id: 'recalc-patience', text: 'Recalculating. Low time preference, remember.' },
  { id: 'recalc-detour', text: 'Detour. More scenery for the trailer.' },
  { id: 'recalc-agents', text: 'Rerouting. Somewhere fourteen AI agents just nodded.' },
];

/** Inside the last metres of the route. */
export const ARRIVE: readonly LineDef[] = [
  { id: 'arrive-stairs', text: 'Your flat. Stairs are your problem.', goal: 'ride-to-flat' },
  { id: 'arrive-up', text: 'Here. Up implies down, and the flat is up. Brake.',
    goal: 'ride-to-flat', quote: 'up' },
  { id: 'arrive-cowork', text: 'The cowork. The cables are load-bearing. Mostly.',
    goal: 'go-to-cowork' },
  { id: 'arrive-proof', text: '{place}. Proof of ride: done.' },
  { id: 'arrive-brake', text: 'This is it. Brake now. Gently. I have no seatbelt.' },
  { id: 'arrive-idea', text: '{place}. We made it. I will say it was my idea.' },
];

/** How the turns read in a call. */
export const TURN_WORDS: Readonly<Record<string, { turn: string; dir: string }>> = {
  left: { turn: 'left', dir: 'left' },
  right: { turn: 'right', dir: 'right' },
  'slight-left': { turn: 'a slight left', dir: 'left' },
  'slight-right': { turn: 'a slight right', dir: 'right' },
  'sharp-left': { turn: 'a hard left', dir: 'left' },
  'sharp-right': { turn: 'a hard right', dir: 'right' },
};

/** Short words for the HUD chip's next manoeuvre ("Left in 80 m"); "u-turn" has no distance. */
export const CHIP_WORDS: Readonly<Record<string, string>> = {
  left: 'Left',
  right: 'Right',
  'slight-left': 'Bear left',
  'slight-right': 'Bear right',
  'sharp-left': 'Sharp left',
  'sharp-right': 'Sharp right',
  arrive: 'Arrive',
  'u-turn': 'Turn around',
};

/**
 * Landmarks Gigi names at a turn. World places by number, OSM features by kind; the first
 * match within LANDMARK_M of the junction wins, places before features.
 */
export const LANDMARK_PLACES: Readonly<Record<number, string>> = {
  2: 'the cowork',
  4: 'the harbour',
  5: 'Barreirinha',
  6: 'the market hall',
  7: 'the cathedral',
  8: 'the cable car',
  9: 'the Lido',
};
export const LANDMARK_KINDS: Readonly<Record<string, string>> = {
  place_of_worship: 'the church',
  marketplace: 'the market',
  fountain: 'the fountain',
  viewpoint: 'the viewpoint',
  museum: 'the museum',
  fuel: 'the petrol station',
  theatre: 'the theatre',
  bus_station: 'the bus station',
  hospital: 'the hospital',
  townhall: 'the town hall',
  monument: 'the monument',
  memorial: 'the memorial',
  fort: 'the fort',
  castle: 'the fortress',
};
/** A landmark counts within this distance of the junction, metres (places a little farther). */
export const LANDMARK_M = 45;
export const LANDMARK_PLACE_M = 90;

/** One exchange of ride banter: Gigi says something, the builder answers. */
export interface Exchange {
  id: string;
  gigi: string;
  builder: string;
  /** 0: first ride, a total newbie. 1: learning. 2: almost an OG. */
  stage: 0 | 1 | 2;
  quote?: string;
}

/**
 * Ride banter. The builder is a newbie on the first ride with Gigi and gets a little less noob
 * with every ride (BANTER.stageByRide). All need Gigi's release.
 *
 * Stage 0 primes, it never defines (Felix 2026-11-26: words and terms are explained in week 1,
 * not before). A stage 0 line may name a word as a hook ("ask me in week one") or joke about
 * it, but never says what it is.
 */
export const BANTER: readonly Exchange[] = [
  // Stage 0: the first ride with Gigi.
  { id: 'jar', stage: 0,
    gigi: 'One house rule: say "blockchain" and a sat goes in the jar.',
    builder: 'Uh... is the jar on the blockchain? Oh no. That\'s two sats.' },
  { id: 'time', stage: 0, quote: 'time',
    gigi: 'We say timechain here. Why takes a week. Bitcoin is time.',
    builder: 'Right. Time. Like... my smartwatch? Sorry.' },
  { id: 'keys', stage: 0,
    gigi: 'First thing you learn here is about keys. Not today. Today you ride.',
    builder: 'I have keys. Flat key, bike key... Those are the wrong keys, right?' },
  { id: 'seed', stage: 0,
    gigi: 'Twelve words will matter a lot to you soon. Not yet.',
    builder: 'Twelve words? I can do three. "Where is lunch."' },
  { id: 'miners', stage: 0,
    gigi: 'Ask me about miners next week. Spoiler: no pickaxes.',
    builder: 'No pickaxes? Then what do they... Next week. Got it.' },
  { id: 'protocol', stage: 0,
    gigi: 'Week two is Nostr. Spoiler: nobody owns it.',
    builder: 'Cool, cool. What\'s the app called though? Nostr Pro?' },
  { id: 'nyms', stage: 0, quote: 'names',
    gigi: 'Half the cohort goes by nyms. True names not required.',
    builder: 'So I can be anyone? Can I be... a cooler me? Asking for me.' },
  { id: 'zap', stage: 0,
    gigi: 'Wait till someone zaps you. You will grin. I won\'t explain it yet.',
    builder: 'Zap! Like a laser. Pew. ...Sorry. That was a nervous pew.' },
  { id: 'mempool', stage: 0,
    gigi: 'Funchal has more stairs than the mempool has transactions. Some days.',
    builder: 'Ha! The mempool. Totally. Is that... the pool on the roof?' },
  { id: 'selfie', stage: 0,
    gigi: 'Tourists photograph the cable car. Builders photograph the router under it.',
    builder: 'I took a selfie with a pigeon at the airport. Is that... a tourist thing?' },
  { id: 'cruise', stage: 0,
    gigi: 'Cruise ship day. Four thousand people looking for one toilet.',
    builder: 'I asked one for directions. He asked me back. We both pointed at the sea.' },
  { id: 'trailer', stage: 0,
    gigi: 'This trailer runs on vibes and two bolts. Proof of work.',
    builder: 'Should I slow down? I\'ll slow down. I\'m slowing down. Am I?' },
  { id: 'maps', stage: 0,
    gigi: 'Week one, we teach Maps. Don\'t ask.',
    builder: 'Like the app with the blue dot? ...I won\'t ask. I\'m not asking.' },
  { id: 'twentyone', stage: 0,
    gigi: 'Twenty-one builders in the cohort. Very on brand.',
    builder: 'Is twenty-one lucky? Or is it a... number thing? It\'s a number thing.' },
  { id: 'captain', stage: 0,
    gigi: 'Every week a new captain. Nobody gets the hat for free.',
    builder: 'Do I need a boat licence? I did a pedalo once. Mostly in circles.' },
  { id: 'lightning', stage: 0,
    gigi: 'Paid in Lightning yet? Not the weather kind. You will.',
    builder: 'I got rained on at the airport. Does that count? It doesn\'t count.' },
  { id: 'bank', stage: 0,
    gigi: 'By Friday you will be your own bank. Scary? Good.',
    builder: 'I don\'t feel like a bank. I feel like a guy on a scooter. With a trailer.' },
  { id: 'wallet', stage: 0,
    gigi: 'Words matter here. Even "wallet". Especially "wallet".',
    builder: 'My wallet is empty. Emotionally I knew.' },
  { id: 'agents', stage: 0,
    gigi: 'Someone at the cowork runs fourteen AI agents. They have a union now.',
    builder: 'I use one. It writes my emails. And my apologies. This one is mine though.' },
  { id: 'slop', stage: 0,
    gigi: 'Island rule: if it\'s slop, it doesn\'t ship.',
    builder: 'Slop like soup? I like soup. I\'m hungry. Is that the point?' },
  { id: 'opening', stage: 0,
    gigi: 'Banco Lentíssimo closes at three. Bitcoin never closes.',
    builder: 'Is Bitcoin open on Sundays though? Like, officially?' },
  { id: 'poncha', stage: 0,
    gigi: 'Poncha at Barreirinha later. Honey, lemon, cane rum. Instant consensus.',
    builder: 'Is it a... protocol? A drinking protocol? I\'ll have a small one.' },
  { id: 'verify', stage: 0,
    gigi: 'Don\'t trust, verify. Even me. Especially me.',
    builder: 'Okay. Um. How do I verify you? Do you have... a receipt?' },
  { id: 'heartbeat', stage: 0,
    gigi: 'Bitcoin has a heartbeat. You will hear it in week one.',
    builder: 'Mine\'s faster right now. That\'s the driving. And the hairpins. And you.' },
  { id: 'node', stage: 0,
    gigi: 'By Friday you will want your own node. Everybody does.',
    builder: 'My laptop is on four percent. Can a node live on four percent?' },
  { id: 'satoshi', stage: 0,
    gigi: 'Satoshi left. The code stayed. That\'s the whole trick.',
    builder: 'Is Satoshi in the cohort? I\'d love an autograph. A pseudonymous one is fine.' },
  { id: 'fork', stage: 0,
    gigi: 'A hard fork is not something you eat with.',
    builder: 'I knew that. I did not google that last night. In bed. Twice.' },
  { id: 'mesh', stage: 0,
    gigi: 'Mesh radios in a few weeks. You will see.',
    builder: 'Radios? Like walkie-talkies? I loved walkie-talkies.' },
  { id: 'grey', stage: 0,
    gigi: 'The Grey Gentlemen sell you time-saving plans. We just stack time.',
    builder: 'Can I unsubscribe from them? Is there a little link at the bottom?' },
  { id: 'ape', stage: 0,
    gigi: 'Picture tokens? We have four letters for those: NGMI.',
    builder: 'I bought a cartoon monkey once. A friend did. A friend who is me.' },
  { id: 'dogcoin', stage: 0,
    gigi: 'Coin of the week back home? Here we only do the one.',
    builder: 'I had a dog coin. It ran away. Like a real dog. Into a rug.' },
  // Stage 1: a few rides in.
  { id: 'sock', stage: 1,
    gigi: 'How is the seed backup going?',
    builder: 'Steel plate. In a sock. In a shoe. I cannot find the shoe.' },
  { id: 'signs', stage: 1,
    gigi: 'Quick check: what signs your nostr posts?',
    builder: 'My key! The private one! ...Don\'t post that. I didn\'t say that out loud.' },
  { id: 'explain-zap', stage: 1,
    gigi: 'Explain a zap to a tourist.',
    builder: 'A like with sats in it. Value for value. Did I say it right? I said it right.' },
  { id: 'b-word', stage: 1,
    gigi: 'Say the b-word for me. Go on.',
    builder: 'Timechain. Ha. The jar gets nothing from me today.' },
  { id: 'block', stage: 1,
    gigi: 'What is a block?',
    builder: 'A tick of the clock. About ten minutes. Give or take a miner.' },
  { id: 'who-runs', stage: 1,
    gigi: 'Who runs nostr?',
    builder: 'Nobody! Everybody! The relays! ...Was that a trick question?' },
  { id: 'withdrew', stage: 1,
    gigi: 'And the exchange account?',
    builder: 'Withdrew everything. The fee ate a sandwich. Worth it.' },
  { id: 'signing', stage: 1,
    gigi: 'Words matter. What do we call a hardware wallet?',
    builder: 'A signing device. My real wallet is still empty. Consistent.' },
  { id: 'poncha-ln', stage: 1,
    gigi: 'Lightning in one sentence.',
    builder: 'Bitcoin, but you can pay for poncha before the ice melts.' },
  { id: 'routers', stage: 1,
    gigi: 'Tourist or builder: how do you tell?',
    builder: 'Builders bring a router to dinner. I brought two. Too many?' },
  // Stage 2: nearly an OG, still a little embarrassed.
  { id: 'pi', stage: 2,
    gigi: 'You run a node now?',
    builder: 'Pruned. On a tiny computer behind the fridge. It hums. We\'re close.' },
  { id: 'first-zap', stage: 2,
    gigi: 'Your first zap?',
    builder: 'Twenty-one sats to Franchovy for dinner. He zapped back two. Rude. Fair.' },
  { id: 'people', stage: 2, quote: 'people',
    gigi: 'Bitcoin is made of people. Who did you meet this week?',
    builder: 'Twenty strangers and one pigeon. Twenty friends now. The pigeon stays a nym.' },
  { id: 'office', stage: 2,
    gigi: 'What do you tell the old office?',
    builder: 'Nothing. I sent them my npub. IT thinks it\'s a virus.' },
  { id: 'teach', stage: 2,
    gigi: 'Teach me something.',
    builder: 'Uh. The difficulty adjustment keeps blocks near ten minutes. You taught me. I\'m returning it.' },
  { id: 'hat', stage: 2,
    gigi: 'Ready to be captain one day?',
    builder: 'I bought a hat. It\'s orange. Nobody asked. I\'m wearing it.' },
  { id: 'knees', stage: 2,
    gigi: 'Still afraid of the stairs?',
    builder: 'My knees are. I\'m fine. I\'ve stopped counting at two hundred.' },
  { id: 'fees', stage: 2,
    gigi: 'Still nervous on the scooter?',
    builder: 'Only at the hairpins. And when you say "fees".' },
];

/** Timing of the voice and the banter. */
export const VOICE = {
  /** Pause between two lines of the queue, seconds. */
  gapS: 0.35,
  /** Seconds between two banter exchanges while riding, drawn from this range. */
  banterGapS: [20, 30] as const,
  /** First exchange this long after the ride starts, seconds. */
  banterFirstS: 12,
  /** No exchange starts if a turn call is due within its length plus this margin, seconds. */
  banterClearS: 3,
  /** Only while riding faster than this, m/s (no banter at a standstill). */
  banterMinMps: 2,
  /** A banter reply still waiting after this long is dropped with its question, seconds. */
  replyWaitS: 9,
  /**
   * The builder answers at most this long after Gigi's line ends, or not at all (a late
   * answer no longer connects), seconds; while it waits only a turn call goes first.
   */
  replyGapMaxS: 1.5,
  replyPriority: 2.5,
  /** Speed assumed for the time to the next call when riding slower, m/s (it may speed up). */
  banterSpeedFloorMps: 9,
  /** Banter only while the scooter really goes somewhere: this far in the last window, metres. */
  banterMovedM: 14,
  banterWindowS: 4,
  /** A miss, wrong-way or recalc line still waiting after this long is stale, seconds. */
  eventWaitS: 3,
  /** No wrong-way line this soon after a turn-around line, seconds. */
  wrongAfterTurnS: 10,
  /**
   * A turn call lets a running exchange finish while the turn is farther than this, metres, and
   * this many seconds away; then it cuts in (with the distance as it is then).
   */
  callUrgentM: 45,
  callUrgentS: 4,
  /** A story ride line waits while a turn is closer than this, metres. */
  storyClearM: 160,
  /** One landmark is named at most this often per ride, and not again within this many calls. */
  landmarkMaxPerRide: 2,
  landmarkRecentCalls: 3,
  /** Banter stage of the nth ride with Gigi (0-based); the last entry holds after that. */
  stageByRide: [0, 1, 1, 2] as readonly (0 | 1 | 2)[],
  /** localStorage key: rides with Gigi finished. */
  ridesKey: 'secsim.nav.rides.v1',
  /** localStorage key: the route line on the road, "1" on (default) or "0" off. */
  routeLineKey: 'secsim.nav.routeLine.v1',
} as const;
