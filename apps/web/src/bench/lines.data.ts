/**
 * Every visible string of the bench: dialogue L1 to L25 (docs/FIPS-RADIO-MISSION.md, section
 * 8), captions, system lines, signs, the claim card and the notebook words. Numbers are never
 * written here: `{key}` placeholders are filled from mesh/bench.data.ts, rules.data.ts and
 * feel.data.ts through VALUES, so a correction by felix-bot changes data only.
 *
 * House rules, tested: at most 90 characters a line once filled, no "crypto", no
 * "blockchain", no protocol numbers, nothing of the last week.
 */
import { BENCH, BENCH_DAY, type BenchKey, type Claim, type ClaimRow } from '../mesh/bench.data';
import { RULES } from '../mesh/rules.data';
import { FEEL, GATE_EVENTS } from './feel.data';

/** Who speaks a line; null is the room. */
export type Speaker = 'BitBlitBoi' | 'LGTM' | 'Franchovy' | 'Shadrach' | 'BrainOrb' | 'Gigi' | 'Avó Lurdes';

/** How a line shows: spoken, a caption of the room, a system line, or a mesh feed line. */
export type LineKind = 'say' | 'caption' | 'system' | 'feed';

interface LineDef {
  who: Speaker | null;
  kind: LineKind;
  text: string;
}

const say = (who: Speaker, text: string): LineDef => ({ who, kind: 'say', text });
const cap = (text: string): LineDef => ({ who: null, kind: 'caption', text });
const sys = (text: string): LineDef => ({ who: null, kind: 'system', text });
const feed = (who: Speaker, text: string): LineDef => ({ who, kind: 'feed', text });

const fmt = (n: number): string => n.toLocaleString('en-US');
const [MENU_B, DECK_B] = BENCH['fips868.httpSizesB'].value;
const benchPct = RULES['airtime.busyBandPct'].value;
const islandPct = RULES['airtime.dutyCyclePct'].value;
const windowS = BENCH['rules.windowS'].value;
const rateMbps = BENCH['fips868.rateMbps'].value;
const gatePackets = BENCH['fips24.gatePackets'].value;
const freePackets = BENCH['fips24.passed'].value;

/** Values every template may use, all from the data files. */
export const VALUES: Readonly<Record<string, string | number>> = {
  rate: rateMbps,
  kbps: Math.round(rateMbps * 1000 * 10) / 10,
  deckMin: Math.round((DECK_B * 8) / (rateMbps * 1e6) / 60),
  times: Math.round((gatePackets / freePackets) * 10) / 10,
  next: freePackets + 1,
  mw: GATE_EVENTS.microwave.beats,
  date: BENCH_DAY,
  freq: BENCH['fips868.freqMHz'].value,
  band868: BENCH['fips868.bandLabel'].value,
  band24: BENCH['fips24.bandLabel'].value,
  gate: gatePackets,
  free: freePackets,
  variant: BENCH['fips24.variantB'].value,
  raw: BENCH['fips24.rawAirMbps'].value,
  island: Math.round(BENCH['rules.islandMHz'].value * 10) / 10,
  islandMHz: BENCH['rules.islandMHz'].value,
  menuB: fmt(MENU_B),
  deckB: fmt(DECK_B),
  menuKiB: MENU_B / 1024,
  deckMiB: DECK_B / 1024 / 1024,
  idle: FEEL.idleTypeS.value,
  status: BENCH['fips868.httpStatus'].value,
  exact: BENCH['fips868.httpExact'].value,
  ping: BENCH['fips868.pingGate'].value,
  loss: BENCH['fips868.lossPct'].value,
  days: FEEL.uptimeDays.value,
  load: FEEL.agents.value.toFixed(2),
  agents: FEEL.agents.value,
  sneak: FEEL.sneakernetMin.value,
  benchBand: BENCH['rules.benchBand'].value,
  islandBand: RULES['airtime.subBand'].value,
  benchPct,
  islandPct,
  benchBudget: Math.round(benchPct * windowS) / 100,
  islandBudget: Math.round(islandPct * windowS) / 100,
  rx: BENCH['testBalloon.rxBand'].value,
  tx: BENCH['testBalloon.txBand'].value,
  ppm: BENCH['testBalloon.tcxoPpm'].value,
  budget: BENCH['testBalloon.budgetFactor'].value,
  joules: BENCH['testBalloon.supercapJ'].value,
  bursts: BENCH['testBalloon.burstsPerDay'].value,
  profile: BENCH['fips868.profile'].value,
  region: BENCH['fips868.region'].value,
  airPacket: BENCH['fips868.airPacketB'].value,
  dbm: BENCH['fips868.txDbm'].value,
};

/** Every line by id. */
export const LINES = {
  // Section 8. Numbers the data holds are {key} placeholders, so felix-bot's correction
  // changes data only; the words around them are as written.
  L1: say('BitBlitBoi', 'Antenna first, then power. A radio without one shouts into its own face.'),
  L2: say('LGTM', 'I powered both boards to save time. Time saved: zero. Antennas attached: zero.'),
  L3: say('BitBlitBoi', "{ping} out, {ping} back, {loss} lost. It works. Don't ask how fast."),
  L4: say('Franchovy', 'At {kbps} kilobits I can bake bread before the menu arrives. I will bake bread.'),
  L5: say('LGTM', 'Ran the Hundred. {free} of {free}, {times} times. Rounding to {gate}. LGTM.'),
  L6: say('BitBlitBoi', '{free}, {times} times, is not {gate}. It is {free} with confidence.'),
  L7: say('BitBlitBoi', 'It changed keys mid-file and did not drop a byte. I need to sit down.'),
  L8: say('LGTM', "I lent my agents the bench radio. They spent the hour's airtime saying hello."),
  L9: say('BitBlitBoi', 'Chat goes to the island lane. The link stays where felix-bot measured it.'),
  L10: say('Shadrach', '{benchBudget} seconds an hour. Back in my day we called that broadband.'),
  L11: say('LGTM', 'My code comment says the receiver tolerates drift. I wrote it with confidence.'),
  L12: say('BitBlitBoi', "The receiver's error spends the same budget. It is not spared. It is half of it."),
  L13: say('BitBlitBoi', 'You cannot LGTM physics. Delete that.'),
  L14: say('Shadrach', '{free} clean is a demo. {gate} clean is a promise. Not yet.'),
  L15: say('Franchovy', 'You typed uptime and it answered. People cry at weddings for less.'),
  'L15.auto': say('Franchovy', 'Uptime typed itself and it answered. You did not even have to be here.'),
  L16: say('BrainOrb', 'Load average {agents}. Those are my agents. They are all very busy saying hello.'),
  // needs Gigi's release
  L17: say('Gigi', 'If it works slowly on stage, it works. If it is fast on a slide, it is a slide.'),
  // needs Gigi's release
  L18: say('Gigi', "Write 'not yet' on the card. 'Not yet' is a promise you can keep."),
  L19: say('Avó Lurdes', '{agents} robots said hello on my lunch channel. Nobody said hello to me.'),
  L20: say('Avó Lurdes', 'My letters to Venezuela took three weeks. You are crying about minutes?'),
  L21: say('Shadrach', 'A USB stick on a scooter. The oldest network. Never had a duty cycle.'),
  L22: say('BrainOrb', 'More speaking time is not more proof. LGTM, write that on your forehead.'),
  // Part B, a later round.
  L23: say('Shadrach', 'It listens on one band and talks on another. Like me at standups.'),
  L24: say('Franchovy', 'One burst a day, only in sunshine. The balloon and I share a work ethic.'),
  L25: say('BitBlitBoi', 'Up and down in one burst. The last metre of table took longer.'),
  'feed.L19': feed('Avó Lurdes', '{agents} robots said hello on my lunch channel. Nobody said hello to me.'),
  'feed.L20': feed('Avó Lurdes', 'My letters to Venezuela took three weeks. You are crying about minutes?'),

  // Captions of the room.
  'cap.racoodni': cap('Racoodni sits on the window ledge with your spare antenna. No raccoons on Madeira.'),
  'cap.cat': cap('The cat lies on the router. A packet says hello to the cat.'),
  'cap.walk': cap('Racoodni takes the {band24} box for a walk. Gate result: unchanged.'),
  'cap.pong': cap('Next door a ping-pong ball answers every ping. Pong. Pong. Nobody asked it to.'),

  // Room gags while the files crawl (feel.data.ts banter says when).
  'wait.menu.1': say('BitBlitBoi', 'Every byte arrives, in order, on time. Just very far apart. Like trams at night.'),
  'wait.menu.2': say('BrainOrb', 'LGTM wants to speed it up with more agents. I said no. He spawned one to argue.'),
  'wait.menu.3': say('Shadrach', 'My first modem screamed while it worked. This one suffers in silence. Respect.'),
  'wait.menu.4': say('Franchovy', 'The bread is in the oven. The menu is still in the air. The bread is winning.'),
  // needs Gigi's release
  'wait.deck.0': say('Gigi', 'Slow and true beats fast and made up. Somebody put that on a mug.'),
  'wait.deck.1': say('LGTM', 'Proposal: we compress the deck. BitBlitBoi says it is already compressed. And sad.'),
  'wait.deck.2': say('BitBlitBoi', 'Past the rekey, past the standup, still crawling. Nobody breathe on the antenna.'),
  'wait.deck.3': say('Shadrach', 'Nearly there. I keep copies of files that took longer. Most of them are menus.'),

  // Step 1 to 3.
  'sys.antennaOn': sys('Click. Antenna on.'),
  'sys.crate': sys("felix-bot's crate. Sticky note: 'Handle like a toddler.' A spare antenna inside."),
  'sys.plugged': say('BitBlitBoi', 'Give me that. Antenna, antenna, then power. Like adults.'),
  'sys.powered': sys('Both boards up. Two tiny LEDs, very proud of themselves.'),
  'sys.smoke': sys('Puff. A little smoke. The board survives, this once. Lucky.'),
  'sys.called': sys('Board L calls. A hand reaches across the table.'),
  'sys.missed': sys('Board R answers nobody. The hands wave and miss. Awkward.'),
  'sys.session': sys('Session: both sides checked.'),
  'sys.autoHands': sys('The hands find each other on their own. Teamwork, or boredom.'),

  // Step 4, the crawl and the hourglass.
  'sys.menuDone': sys('{menuB} bytes. Exact. {status}.'),
  'sys.deckDone': sys('{deckB} bytes. Exact. {status}. {deckMin} minutes of your life, well spent.'),
  'sys.rekey': sys('Keys changed. Nobody noticed. That is the point.'),
  'sys.secondPing': sys('Second round: {ping} out, {ping} back, {loss} lost. The new keys work.'),
  'sys.dry': sys('Out of air. The law says: wait. Back in {min} min.'),
  'sys.airBack': sys('Sand in the glass again. Board R talks. The deck crawls on.'),
  'sys.standupFits': say('LGTM', 'My standup went out and the hourglass survived. Barely legal. LGTM.'),
  'sys.chatBack': say('LGTM', 'Chat back on the bench lane. I cheer. Nobody else does.'),
  'sys.notMeasured': sys('FIPS on {island}: not measured.'),
  'sys.measuredAgain': sys('Link back on {freq} MHz, where felix-bot measured it. Running again.'),
  'sys.waiting': say('Franchovy', 'Fine. We wait out the hour. I bake a second loaf.'),
  'sys.hourRolled': sys('The hour turns over. The glass refills. The agents finished their hellos.'),
  'sys.sneakernet': sys('Franchovy grabs a USB stick and the scooter keys. About {sneak} min.'),
  'sys.footFile': sys('The deck arrives by scooter. Notebook: this file went by foot.'),
  'sys.beanbag': sys('You sleep on it in the beanbag. You wake up. The deck is done.'),
  'sys.skipBench': sys('You sink into the beanbag. Shadrach sighs and walks to the whiteboard.'),
  'sys.away': feed('BitBlitBoi', 'Deck at {pct} % while you were away. It did not miss you.'),

  // Step 5, the login.
  'sys.sshLogin': sys('Logging in to board R by key, over the radio. This takes a while.'),
  'sys.sshIn': sys('Logged in by key. No password. The prompt blinks at you.'),
  'sys.uptime': sys('up {days} days, load average: {load}, {load}, {load}'),
  'sys.emptyCommand': sys('The prompt waits. It has time. It has nothing but time.'),
  'sys.notFound': sys('command not found. Board R is polite about it.'),
  'sys.exit0': sys('exit 0.'),

  // Step 6, the Hundred.
  'sys.gateRules': sys('Send {gate}. One error fails the gate. Real bench: {free} of {free}, gate failed.'),
  'sys.microwaveOff': say('Franchovy', 'Fine, no microwave. My soup goes cold for your radio.'),
  'sys.notAccepted': sys('Certificate stamped: not accepted.'),
  'sys.logOffer': say('LGTM', 'I can set the error count to zero in the log. Nobody reads logs anyway.'),
  'sys.deleted': sys('Offer deleted.'),
  'sys.shipProven': say('Shadrach', 'Ship what is proven. Whiteboard. Now.'),
  'sys.whiteboard': sys('To the whiteboard. Three rows, three stickers each.'),
  'sys.gateDrift': sys('Packet {packet}. Needle out by {by}. Cause: {side}.'),
  'sys.gateFail': sys('{sent} of {gate}. Same as the real bench: not yet.'),
  'sys.askMicrowave': say('BitBlitBoi', 'Out of holds. The microwave alone eats {mw} beats. Press O, ask Franchovy nicely.'),
  'sys.gamePass': sys('{gate} of {gate}. In a game. The real bench is still red.'),
  'cause.microwave': sys("Packet {packet}. Microwave. Nobody's fault. Franchovy's fault."),
  'cause.cat': sys('Packet {packet}. The cat rolled over on the router. The cat feels no guilt.'),
  'cause.speaker': sys('Packet {packet}. The speaker dropped the beat. And your packet.'),
  'cause.lgtm': sys('Packet {packet}. LGTM optimised the trim. Mid-packet. With confidence.'),
  'cause.wifi': sys('Packet {packet}. The neighbours have Wi-Fi. Of course they do.'),

  // Step 7, the claim card.
  'sys.stuck': sys('The sticker sticks.'),
  'sys.shadrachFills': say('Shadrach', 'Give me those. Running, not yet, predicted. Done. Learn it later.'),
  'peel.fips868.not-yet': sys('It ran. Logged in. Rekeyed. Give it its sticker.'),
  'peel.fips868.predicted': sys('Predicted? You watched it log in. That is not a forecast.'),
  'peel.fips24.running': sys('Who measured that? Nobody. The sticker peels off by itself.'),
  'peel.fips24.predicted': sys('Nobody predicted a pass. It was tried, and the gate failed.'),
  'peel.testBalloon.running': sys('Geometry, yes. Whole trip: not tested. Predicted.'),
  'peel.testBalloon.not-yet': sys('Not yet means tried and not there. Nobody tried it. The sums work.'),

  // LGTM pleads for each agent he has to mute.
  'plea.rubber-duck': say('LGTM', 'Not Rubber-Duck! He only listens. He has never said a word. He is the best of us.'),
  'plea.standup-bot': say('LGTM', 'Standup-Bot exists to say hello. You are muting his whole purpose.'),
  'plea.synergy': say('LGTM', 'Synergy was about to align everybody. Now nobody is aligned. Happy?'),
  'plea.yes-and': say('LGTM', 'Yes-And agrees with you. That is the problem, I know. Muted.'),
  'plea.ten-x': say('LGTM', 'Ten-X does the work of ten agents. Mostly ten times the hellos.'),
  'plea.emoji': say('LGTM', 'Emoji only sends a waving hand. Two kilobytes of waving hand. Fine.'),
  'plea.todo': say('LGTM', 'TODO said he would mute himself later. Later is now, apparently.'),
  'plea.refactor-all': say('LGTM', 'Refactor-All was rewriting his hello in Rust. Still not done.'),
  'plea.vibe-check': say('LGTM', 'Vibe-Check reports that the vibe is now bad. Thanks.'),
  'plea.merge-conflict': say('LGTM', 'Merge-Conflict and Ten-X disagree on how to say hello. Mute one, fix both.'),
  'plea.pager': say('LGTM', 'Pager wakes everybody at three in the morning. Okay, that one I get.'),
  'plea.docs': say('LGTM', 'Docs writes minutes of every standup. Nobody has ever read them. Muted.'),
  'plea.hallucinator': say('LGTM', 'Hallucinator says the standup already happened. He is very sure.'),
  'plea.sprint-planner': say('LGTM', 'Sprint-Planner had a slide for this. With a roadmap. Of hellos.'),
} as const satisfies Record<string, LineDef>;

/** Room gags in the order feel.data.ts banter plays them; same length as its shares. */
export const BANTER = {
  menu: ['cap.cat', 'wait.menu.1', 'wait.menu.2', 'wait.menu.3', 'wait.menu.4'],
  deck: ['wait.deck.0', 'wait.deck.1', 'wait.deck.2', 'wait.deck.3'],
} as const satisfies Record<'menu' | 'deck', readonly (keyof typeof LINES)[]>;

/** Id of a line. */
export type LineId = keyof typeof LINES;

/** A line as it is said: speaker, kind and the filled text. */
export interface SpokenLine {
  id: LineId;
  who: Speaker | null;
  kind: LineKind;
  text: string;
}

/** Fill {key} placeholders; unknown keys stay as they are. */
export function fill(template: string, values: Record<string, string | number> = {}): string {
  const all = { ...VALUES, ...values };
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.hasOwn(all, name) ? String(all[name]) : whole));
}

/** A line, filled. */
export function spoken(id: LineId, values: Record<string, string | number> = {}): SpokenLine {
  const def: LineDef = LINES[id];
  return { id, who: def.who, kind: def.kind, text: fill(def.text, values) };
}

/** Labels of the overlay and the HUD. */
export const UI = {
  prompt: 'E: sit at the bench',
  /** Said once on the first free frame of week 5: Bench Day is open (store.ts announceDue). */
  announce: {
    who: 'Bench',
    text: 'Bench Day is open: two radio boards in the cowork hacker corner. Slow is a feature.',
  },
  kicker: 'W5 Wednesday · Slow and Proven',
  title: 'Bench Day',
  leave: 'Esc: walk the cowork, the bench keeps running',
  beanbag: 'Z · Beanbag: skip the bench',
  sleep: 'Z · Beanbag: sleep on it',
  boards: { L: 'Board L', R: 'Board R' },
  credit: 'Two radio boards from the hardware programme. Measured by felix-bot, {date}.',
  steps: {
    antenna: 'Antenna first',
    handshake: 'Handshake',
    ping: 'Ping Pong',
    crawl: 'The Crawl',
    ssh: 'exit 0',
    hundred: 'The Hundred',
    card: 'The claim card',
    done: 'Slow and Proven',
  },
  do: {
    antennaL: '1 · Antenna on board L',
    antennaR: '2 · Antenna on board R',
    crate: "C · Open felix-bot's crate",
    power: 'P · Power on',
    plug: 'B · Let BitBlitBoi do it',
    call: 'L · Board L: call',
    answer: 'R · Board R: answer',
    ping: 'Space · Start the ping round',
    sendMenu: 'Space · Send the menu',
    sendDeck: 'Space · Send the Demo Day deck',
    sneakernet: 'U · Sneakernet: USB stick by scooter',
    chatIsland: 'I · Move the chat to the island lane',
    chatBench: 'I · Chat back to the bench lane',
    linkIsland: 'K · Move the FIPS link to the island lane',
    linkBench: 'K · FIPS link back to {freq} MHz',
    mute: 'M · Mute one more agent',
    unmute: 'J · Unmute one agent',
    wait: 'W · Wait out the hour',
    gate: 'Space · Run the Hundred',
    again: 'Space · Try again',
    microwave: 'O · Ask Franchovy to switch off the microwave',
    certificate: "T · Accept LGTM's certificate",
    logOffer: "X · LGTM's offer: zero errors in the log",
    shipProven: 'Enter · Shadrach: ship what is proven',
    whiteboard: 'Enter · To the whiteboard',
    sticker: '1 to 3 · pick a sticker, click a row',
  },
  chip: {
    antenna: 'Bench: antennas, then power',
    handshake: 'Bench: who calls, who answers',
    session: 'Session: both sides checked',
    ping: 'Ping round: {done} of {ping}',
    menu: 'Menu {pct} %, about {min} min',
    deck: 'Deck {pct} %, about {min} min',
    /** Appended to the menu and deck chips in the world HUD: the claim never travels untagged. */
    tag: ' · lab bench, {rate} Mb/s',
    rekey: 'Keys changing',
    dry: 'Out of air. Back in {min} min',
    waiting: 'Waiting out the hour: {min} min',
    sneakernet: 'Sneakernet: USB stick on a scooter',
    notMeasured: 'FIPS on {island}: not measured',
    ssh: 'ssh board-r',
    hundred: '{band24} gate: {sent} of {gate}',
    card: 'Claim card: {stuck} of 3',
    done: 'Bench Day done: slow and proven',
  },
  hourglass: {
    title: "Board R's airtime, last hour",
    bench: 'Bench lane {benchBand} MHz · {benchPct} % · {benchBudget} s an hour',
    island: 'Island lane {islandBand} MHz · {islandPct} % · {islandBudget} s an hour · Meshtastic',
    link: 'FIPS link',
    chat: "LGTM's standup",
    agents: 'Agents talking: {talking} of {agents}',
    sand: '{used} s of {budget} s',
  },
  poster: {
    band: '{band24} FLRC',
    claim: '{raw} Mbps!* (*raw air rate, in very small print)',
    sticky: 'Sticky note: raw air rate, not what arrives.',
  },
  gate: {
    rules: 'Send {gate}. One error and the gate fails. Real bench today: {free} of {free}, the gate of {gate} fails.',
    keys: 'A / D swings the sender arrow left / right · ← / → the receiver · Space holds a beat',
    aim: 'Arrow leans right? Press left. Keep the needle in the green.',
    cold: 'Packets 1 to {free}: cold boards, no drift. Trims and holds wake up at {next}.',
    noise: 'Noise this run: {beats} beats. Holds: {holds}.',
    tooMuch: 'More noise than holds. Before the next run, O asks Franchovy to kill the microwave.',
    holds: 'Holds left: {holds}',
    packet: 'Packet {packet} of {gate}',
    seed: 'Seed {seed}',
    comment: '// RX tolerates drift',
    commentBy: 'Struck out by BitBlitBoi',
    passSticker: 'Passed the game, not the hardware',
    warn: {
      microwave: 'Ding! Microwave warming up',
      cat: 'The cat is shifting on the router',
      speaker: 'The speaker starts the soundtrack',
      lgtm: 'LGTM is "optimising" the trim',
      wifi: 'The neighbours start a video call',
    },
    sender: 'sender',
    receiver: 'receiver',
    certificate: 'Certificate: {free} times {times} equals {gate}. Signed, LGTM.',
  },
  terminal: {
    host: 'bench-l',
    remote: 'board-r',
    login: 'ssh board-r',
    auth: 'Authenticated with public key.',
    logout: 'logout',
  },
  card: {
    title: 'What really ran',
    rows: {
      fips868: '{band868} FIPS',
      fips24: '{band24} FIPS',
      testBalloon: 'test balloon',
    },
    notes: {
      fips868: 'lab bench, {rate} Mb/s, {date}',
      fips868Island: 'running (on {freq} only)',
      fips24: '{free} of {free}; gate of {gate} not passed',
      testBalloon: 'the sums work; nobody tried the whole trip',
    },
    stickers: { running: 'running', 'not-yet': 'not yet', predicted: 'predicted' } satisfies Record<Claim, string>,
    pending: 'pending felix-bot confirmation',
    filledBy: { player: 'Filled in by you.', shadrach: 'Filled in by Shadrach.' },
    done: 'FIPS over radio works. Fast is not proven yet.',
  },
  notebook: {
    open: 'N · Bench notebook',
    title: 'FIPS over radio: what really ran',
    lead: 'Measured by felix-bot, hardware programme balloon-fresh, on {date}. Two boards on one lab bench, not across the island.',
    columns: ['Everyday', 'Real term', 'Value', 'Source', 'Trust'],
    sections: {
      fips868: 'Running ({band868} band, measured)',
      fips24: 'Not yet ({band24} band)',
      rules: 'Rules of the air (EU)',
      testBalloon: 'Test balloon',
      open: 'Open questions',
    },
    therefore: 'Therefore: no claim of FIPS, an address or top speed on this band yet.',
    rules:
      '{benchBand} MHz: {benchPct} %, {benchBudget} s an hour. {islandBand} MHz: {islandPct} %, {islandBudget} s an hour. Counted per transmitter. The island mesh lives on the {islandPct} % lane; the bench link was measured on the {benchPct} % lane.',
    balloon:
      'Geometry proven, radio path asymmetric ({rx} up, {tx} down), not tested end to end. In this game the balloon message is a simulation.',
    lesson: 'Lesson from the bench: a code comment said "RX tolerates". It was wrong. The receiver\'s frequency error uses the same budget as the sender\'s.',
    question: 'Is the bench rate set by the radio or by the {benchPct} % rule? felix-bot is checking.',
    game: 'In the game: times and percentages are arithmetic on the numbers above. Airtime per file, the gate\'s drift and the microwave are game tuning, marked placeholder.',
    foot: 'This file went by foot: your deck arrived on a USB stick, not over the radio.',
    words:
      'FLRC: a fast radio modulation. Duty cycle: the share of time a radio may transmit. Rekey: changing session keys mid-session. TCXO: temperature-compensated crystal oscillator.',
    links: [
      { label: 'FIPS, Free Internetworking Peering System (MIT, in development)', url: 'https://fips.network' },
      { label: 'FIPS source code', url: 'https://github.com/jmcorgan/fips' },
      { label: 'Meshtastic', url: 'https://meshtastic.org' },
    ],
    // Read live 2026-11-26 (github.com/jmcorgan/fips README): "not yet stable"; "UDP, TCP,
    // Ethernet, Tor, Nym, and Bluetooth (BLE L2CAP) ship today"; no LoRa, serial or planned
    // transport named. Bluetooth is a radio, so the note names the missing radio exactly.
    linkNote:
      'Upstream: not yet stable; ships UDP, TCP, Ethernet, Tor, Nym and Bluetooth (BLE L2CAP). No LoRa or sub-GHz radio transport upstream; this bench result is felix-bot\'s.',
    pending: 'pending felix-bot confirmation',
  },
  view: {
    scene: 'The bench seen from above',
    menuFile: 'Menu, {menuKiB} KiB',
    deckFile: 'Demo Day deck, {deckMiB} MiB',
    arrived: 'arrived, exact',
    waiting: 'waiting',
    crawling: '{pct} %, about {min} min',
    benchTag: 'Measured here · lab bench, {rate} Mb/s · two boards on one table',
    notMeasuredTag: 'Not measured on this lane: no running claim here',
    linkLine: 'Link {link} s · standup {chat} s · the link is on {band} MHz',
    antennaL: 'Antenna on board L',
    antennaR: 'Antenna on board R',
    power: 'Power',
    smoke: 'Smoke count: {n}. The boards are tougher than they look. Once.',
    handshake: "One side calls, the other answers. Both check the other's face before the grip.",
    called: 'Board L called',
    answers: 'Board R answers',
    session: 'Session: both sides checked.',
    pings: 'Pings: {done} out, {done} back, {loss} lost, of {ping}.',
    terminal: 'Type uptime, Enter. Then exit. Idle {idle} s and it types itself.',
    best: 'Best run: {best} of {gate}',
    microwaveOff: 'microwave off',
    cardKeys: '↑ / ↓ picks a row, 1 to 3 sticks. Or click.',
    needle: 'needle = sender + receiver',
    hold: 'HOLD',
    armed: 'hold armed',
    noHolds: 'no holds left',
    notebookClose: 'N or Esc: close the notebook',
    spare: 'spare inside',
    router: 'router, cat',
    toddler: 'toddler!',
    laptopReady: 'ready',
    laptopGate: 'gate',
    laptopBench: 'bench',
    chip: { fips: 'FIPS', fast: 'FLRC' },
  },
  done: {
    stamp: 'Slow and Proven',
    note: 'FIPS over radio works. Fast is not proven yet.',
    close: 'Esc: back to the cowork',
  },
} as const;

/** Everyday words and the real term of every notebook fact. */
export const NOTEBOOK_WORDS: Record<BenchKey, { say: string; term: string }> = {
  'fips868.bandLabel': { say: 'The slow band', term: 'EU short range band' },
  'fips868.rateMbps': { say: 'How fast, end to end', term: 'Wall-clock rate on the bench' },
  'fips868.freqMHz': { say: 'Where on the dial', term: 'Link frequency' },
  'fips868.region': { say: 'Which rules', term: 'Region setting' },
  'fips868.profile': { say: 'How it talks', term: 'Modulation profile' },
  'fips868.airPacketB': { say: 'How big one shout is', term: 'Air packet size' },
  'fips868.txDbm': { say: 'How loud', term: 'Transmit power' },
  'fips868.session': { say: 'Both sides checked each other', term: 'Authenticated FIPS session, initiator and responder' },
  'fips868.pingGate': { say: 'Every call answered', term: 'IPv6 ping, each way' },
  'fips868.lossPct': { say: 'Calls lost', term: 'Ping loss' },
  'fips868.rekey': { say: 'Changed keys and kept going', term: 'Rekey, then a second ping gate' },
  'fips868.httpSizesB': { say: 'The menu and the deck', term: 'HTTP transfers of the menu and the deck' },
  'fips868.httpExact': { say: 'Arrived whole', term: 'Exact length on every transfer' },
  'fips868.httpStatus': { say: 'The server said yes', term: 'HTTP status' },
  'fips868.ssh': { say: 'Logged in by key', term: 'SSH over the FIPS address, public-key auth' },
  'fips868.claim': { say: 'Sticker', term: 'Claim' },
  'fips24.bandLabel': { say: 'The fast band', term: 'ISM band' },
  'fips24.variantB': { say: 'Packet size of the test', term: 'Payload variant' },
  'fips24.passed': { say: 'Short runs', term: 'Clean packets, each way' },
  'fips24.gatePackets': { say: 'The strict gate', term: 'Packets in a row' },
  'fips24.gateErrors': { say: 'Errors allowed', term: 'Gate tolerance' },
  'fips24.gateStatus': { say: 'Result of the gate', term: 'Gate status' },
  'fips24.rawAirMbps': { say: 'The number on the box', term: 'Raw FLRC air rate, not what an app gets' },
  'fips24.claim': { say: 'Sticker', term: 'Claim' },
  'testBalloon.rxBand': { say: 'Its ears', term: 'Receive band' },
  'testBalloon.txBand': { say: 'Its mouth', term: 'Only transmitter, downlink' },
  'testBalloon.tcxoPpm': { say: 'How steady its voice is', term: 'TCXO frequency error' },
  'testBalloon.budgetFactor': { say: 'Room to spare', term: 'Inside the frequency budget' },
  'testBalloon.supercapJ': { say: 'One breath', term: 'Supercapacitor energy' },
  'testBalloon.burstsPerDay': { say: 'How often it speaks', term: 'Bursts per day' },
  'testBalloon.daylightOnly': { say: 'Only in sunshine', term: 'Solar, daylight only' },
  'testBalloon.claim': { say: 'Sticker', term: 'Claim' },
  'rules.benchBand': { say: 'The bench lane', term: 'Sub-band of the busy lane' },
  'rules.islandMHz': { say: 'The island lane channel', term: 'Meshtastic default channel' },
  'rules.windowS': { say: 'The hourglass turns every', term: 'Duty-cycle window' },
  'rules.perTransmitter': { say: 'Each radio has its own glass', term: 'Counted per transmitter' },
  'open.rateIsDutyBound': { say: 'Is the bench slow because of the law?', term: 'Rate bound by duty cycle' },
  'open.fastLaneTested': { say: 'Tested on the island lane', term: 'Link tested on the island lane' },
  'open.sshAirtimeS': { say: 'Airtime of one login', term: 'SSH airtime' },
};

/** The stickers in pick order. */
export const STICKERS: readonly Claim[] = ['running', 'not-yet', 'predicted'];

/** The rows in card order with their labels. */
export function rowLabel(row: ClaimRow): string {
  return fill(UI.card.rows[row]);
}
