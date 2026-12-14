/**
 * W1 "Proof of Coffee" (docs/DEMO-DAY.md §4): every text, print and seal of the room and of
 * Friday's show. Felix refines the wording here; engine.ts and show.ts only read it. Lines stay
 * English, at most 90 characters, without the words tests/lockin.test.ts bans.
 */

/** A spoken or shown line; speaker null is the room itself (captions, sound words). */
export interface Line {
  speaker: string | null;
  text: string;
}

const room = (text: string): Line => ({ speaker: null, text });
// The flatmates (Street of SEC roster): BrainOrb (they) owns the clanker LGTM and the props,
// BitBlitBoi gives the "why" hint and the help solve, Shadrach the "where" hint and old copies,
// Franchovy cooks, takes notes and doubts clankers.
const brainorb = (text: string): Line => ({ speaker: 'BRAINORB', text });
const bit = (text: string): Line => ({ speaker: 'BITBLITBOI', text });
const shadrach = (text: string): Line => ({ speaker: 'SHADRACH', text });
const franchovy = (text: string): Line => ({ speaker: 'FRANCHOVY', text });
const bank = (text: string): Line => ({ speaker: 'AGENT TSB/21/b', text });
const node = (text: string): Line => ({ speaker: 'NODE', text });
const cohort = (text: string): Line => ({ speaker: 'COHORT', text });
const lgtm = (text: string): Line => ({ speaker: 'LGTM', text });

/** The eight icons of a print, in the order of their 3-bit numbers. */
export const ICONS = ['anchor', 'banana', 'cup', 'fish', 'octopus', 'parrot', 'star', 'wave'];

/** Key salts (scripts/lockin-seals.mjs): the text "Key of <who>. Salt: <salt>" gives print. */
export const KEYS = {
  you: { who: 'you', salt: 2392, print: '2626' },
  brainorb: { who: 'BrainOrb', salt: 2850, print: '2261' },
  captain: { who: 'the captain', salt: 847, print: '3372' },
  shadrach: { who: 'Shadrach', salt: 3, print: '3660' },
} as const;

/** BitBlitBoi's card at the press: two words one letter apart, two prints. */
export const PRESS_EXAMPLES = [
  { text: 'Hello', print: '0605' },
  { text: 'Cello', print: '1500' },
] as const;

/** The cohort's book; page n's text ends with the print of page n - 1 and a seal. */
export const PAGES = [
  { body: 'New coins: 3 to Shadrach.', seal: 2, print: '6727' },
  { body: 'New coins: 3 to BrainOrb. BrainOrb pays you 2.', seal: 1, print: '6143' },
  { body: 'New coins: 3 to BrainOrb.', seal: 6882, print: '1466' },
  { body: 'New coins: 3 to the captain.', seal: 1, print: '1017' },
  { body: 'New coins: 3 to Shadrach. Shadrach pays you 1.', seal: 0, print: '7531' },
  { body: 'New coins: 3 to the captain. Coffee fund: 6.', seal: 0, print: '5557' },
] as const;

/** The bank's page 3: same rule book (3 new coins), another owner, another print. */
export const BANK_PAGE = {
  body: 'New coins: 3 to the Time-Savings Bank.',
  seal: 7639,
  print: '5333',
};

/** The money printer's page 7. */
export const PRINTED_PAGE = {
  body: 'New coins: 1,000 to you. Courtesy of the bank.',
  seal: 5,
  print: '3055',
};

/** Print before page 1. */
export const FIRST_PREV = '0000';

/**
 * The notes on the cork board, all signed "Captain" (view.ts): Captain Gigi of the running order,
 * the week 1 captain. m and d are his orders, b and c forgeries in his name: invented words in
 * his name, so each note is marked for his release. d keeps `printed` above `text`: its one tag
 * then stands over the rows both guards read (tests/release-scan.test.ts, gigi-release.test.ts).
 */
export const NOTES = {
  // needs Gigi's release
  m: { label: 'Old schedule', text: 'Table tennis 18:00. Mandatory.', printed: 'captain' },
  // needs Gigi's release
  b: { label: 'Order B', text: 'Pay the Time-Savings Bank. Saves time.', printed: 'captain' },
  // needs Gigi's release
  c: { label: 'Order C', text: 'Brew 6 coffees at 06:00. Pay the café.', printed: 'brainorb' },
  d: {
    label: 'Order D',
    // needs Gigi's release
    printed: 'captain',
    text: 'Brew 21 coffees at 14:00. Pay the café. On my tab.',
  },
} as const;

/** Code of the adapter drawer (order D: 21 coffees at 14:00) and of the glass (3 x 7). */
export const CODES = { drawer: '2114', drawerDecoy: '0606', glass: '21' } as const;

/** Every line of the room, by moment. */
export const T = {
  title: 'FRIDAY, 09:00. PROBABLY.',
  clock: 'DEMO DAY IN',
  clockZero: room('Recalculating. Your new deadline: soon.'),
  clockLook: room("The bank's clock. It runs ten times too fast. It is their only product."),
  open: [
    brainorb('My clanker LGTM installed a free plugin last night. It was grey.'),
    franchovy('Free and grey. Noted. Told you clankers eat anything.'),
    bank('PROOF OF COFFEE v0.3. Payments now handled by the Time-Savings Bank.'),
    room('Your demo is locked in. Three green lamps and the cart rolls. The door stays open.'),
  ],
  back: room('Welcome back. Everything is where you left it.'),
  fob: room('Your fob shows your pattern. Showing it is safe. The secret stays inside.'),
  boxPlate: room('A brass plate: "Locked to:" and four icons. Whose pattern is that?'),
  boxOpen: [
    room('KLONK. Your box opens.'),
    room('Coin slip: "Your coins: page 2 and page 5. Locked to your pattern."'),
    brainorb('My card in your box: three lamps. Light them, the coffee flows, the cart rolls.'),
  ],
  boxEmpty: room('Empty. Your coin slip is in your hand.'),
  boxBrainorb: [
    room("BrainOrb's box listens only to BrainOrb's key."),
    room("Guess BrainOrb's key? One guess a second. Done long after the sun goes out."),
  ],
  boxBrainorbPlate: room("Locked to BrainOrb's pattern. Not yours."),
  masterKey: [
    bank('A master key. Opens every lock. Trust us.'),
    room('The boxes ignore the bank. There is no master key here.'),
  ],
  // needs Gigi's release
  board: room('The cork board: three orders, all signed "Captain". And Monday\'s note.'),
  take: (label: string): Line => room(`You take ${label}.`),
  putBack: (label: string): Line => room(`${label} goes back on the board.`),
  handsFull: room('Hands full. Six things at most.'),
  // needs Gigi's release
  running: room("The running order. At the top, Captain Gigi's card, with his key pattern."),
  keyWall: room('The key wall: you, BrainOrb, Shadrach, the captain. Showing a pattern is safe.'),
  checker: room('The Verify-o-matic: a note in, a pattern set, and it rings green or red.'),
  checkerEmpty: room('The Verify-o-matic wants a note. Bring one.'),
  wheel: (against: string): Line => room(`Checker set to: ${against}.`),
  check: {
    m: {
      printed: 'Green. The captain stamped exactly this.',
      captain: 'Green. The captain stamped exactly this.',
    },
    b: {
      printed: 'Red. His stamp fits a different text.',
      captain: 'Red. His stamp fits a different text.',
    },
    c: {
      printed: 'Green against the pattern printed on this note.',
      captain: "Red. Not the captain's key.",
    },
    d: {
      printed: 'Green against the pattern printed on this note.',
      captain: "Green. The captain's key stamped exactly this.",
    },
  },
  brainorbJoke: brainorb("That one's mine. It was a joke. Mostly. Troublemaker's honour."),
  clip: room('Clipped to your coin slip.'),
  clipMonday: room("Old schedule. The match moved to Friday at 13:00. Clip a coffee order."),
  clipFirst: room('Stamp what? Clip an order to your slip first.'),
  stamp: room('KRRRK. Your stamp, on exactly this text.'),
  detach: room('Unclipped. The order goes back on the board.'),
  slot: {
    noClip: room('The slot wants your coin slip with an order clipped to it.'),
    unchecked: room('Who ordered this? Ask the checker.'),
    red: room("The checker said red. I don't brew for red."),
    printed: room('Anyone can print a pattern. Whose card do you trust?'),
    noStamp: room('No stamp. Your coins wait for your key.'),
    brainorbStamp: room("BrainOrb's stamp. Your coins. No."),
    green: room("Your stamp. Your coins. The captain's order. Green."),
  },
  brainorbStamps: brainorb('Signed your slip for you. With my key. Faster. LGTM taught me.'),
  brainorbTalk: brainorb(
    'My bots diagnosed each other with AI psychosis. I hired a third for a second opinion.',
  ),
  recovery: [
    bank('Lost your key? Tell us your 24 words. We keep them safe.'),
    room('He pins them to the board. For safekeeping.'),
    shadrach("Then it's not your key any more. I watched the old net learn that."),
  ],
  drawer: room('The adapter drawer. "Code: how many coffees, and when."'),
  drawerOpen: room('KLACK. Adapters! Friday just got smoother.'),
  drawerDecoy: room('Wrong. Was that order really from the captain?'),
  drawerWrong: room('Not that. How many coffees, and when?'),
  ticket: bank('Now serving: 0001. Your number: 9999.'),
  door: room('The courtyard door is open. Pastéis come at ten.'),
  cart: room('The demo cart, roped off. A grey tag: "Property of the bank. Pending."'),
  cartFree: room('The rope is gone. The cart is ready to roll.'),
  cartRoll: room('You grab the cart. Stage at two.'),
  cat: room('The cat sleeps on the router. The router is warm. Nobody moves the cat.'),
  book: room('Jin opens the crew book. Six pages. Each ends with "Page before:" and four icons.'),
  projector: bank('We corrected an old page. You are welcome.'),
  chainBroken: node('Chain broken. Somewhere.'),
  chainFine: node('Chain whole. Every page fits the one before.'),
  clankerBook: room(
    "LGTM re-pressed pages 4 to 6. Your book fits itself. Shadrach's copy does not.",
  ),
  chainAlone: [
    node('Your book fits itself. My copy has the old page 3. Not the same book.'),
    shadrach("Tidy and alone. Nobody else's copy matches yours."),
  ],
  press: room('Pablo steadies the press. One page in, four icons out. Try changing one letter.'),
  pressed: (page: number, icons: string): Line => room(`Page ${page} prints: ${icons}.`),
  match: (page: number): Line => room(`Page ${page} expects exactly that. Match.`),
  noMatch: (page: number, icons: string): Line => room(`Page ${page} expects ${icons}. No match.`),
  brainorbCoins: brainorb('Those were my coins! I found them.'),
  shadrachEarly: shadrach('Which page? I keep old copies of everything. Press first.'),
  shadrachGive: shadrach('Page 3? I kept the old one. Here.'),
  shadrachHas: shadrach('Swap my page in and press.'),
  shadrachDone: shadrach('One letter, a whole new face. Like my mane before coffee.'),
  swap: [
    room("You swap Shadrach's page 3 in. The bank's page goes back to the grey desk."),
    room('Press: match. Page 3 fits page 4 again.'),
  ],
  printer: [
    room('BRRRT. Page 7: 1,000 new coins for you. Courtesy of the bank.'),
    brainorb("We're rich! Arr!"),
  ],
  printerEmpty: room('The printer hums. You already hold its page.'),
  ptooey: node('Rule 1: at most 3 new coins a page. PTOOEY.'),
  machineBank: room('Bank Rules: accepted. The coffee machine believes the bank. Adorable.'),
  glass: room('Behind glass: "At most 3 new coins a page. New coins only on pages 1 to 7."'),
  glassWrong: room('Not that. The glass says how many, and for how long.'),
  glassOpen: room('Click. The real rule card.'),
  cardSwap: room('Card swapped. The machine now runs the real rules.'),
  refused: [room('Real rules. Printed page refused.'), node('PTOOEY.')],
  machine: room('The coffee machine. Three lamps: KEY, LEDGER, COINS. A slip slot, a card slot.'),
  machineCard: room('Its rule card: "Bank Rules: unlimited coins, ask us."'),
  locked: room('Green stays green. That part is done.'),
  nothing: room('Nothing happens. Try the checker, the press or a slot.'),
  brewAsk: room('Key. Ledger. Coins. All green. Brew?'),
  brewNotYet: room('Three lamps first. The machine is patient. The clock is not.'),
  brew: [
    room('PSSSHT. Paid. Waiting for the next page. Coffee: lukewarm.'),
    bank('Most irregular. We will be back. With a better offer.'),
    room('It was Friday 09:14 all along. Their clocks run fast. It is their only product.'),
  ],
  brewBank: [
    room('PSSSHT. Paid. Waiting for the next page. Coffee: lukewarm.'),
    bank('Pleasure doing business. Your hours are with us now.'),
    room('It was Friday 09:14 all along. Their clocks run fast. It is their only product.'),
  ],
  bankCard: bank('Let the bank finish your demo. Fast. Efficient. Grey.'),
  bankDone: [
    room('All lamps green. The room stays grey.'),
    room('Digest: Hours saved: 3. Hours returned: 0.'),
  ],
  noClanker: lgtm('Nothing for me here. I only do books this week.'),
  brewHints: [
    shadrach('All three lamps are green. The machine is waiting.'),
    bit('Brew it. Tested twice. The cart wants to roll.'),
    cohort('Click the coffee machine. Brew.'),
  ],
  bitBrew: bit('Brewing is yours. Click the machine.'),
  doneHint: bit('Done. The cart is on its way to the stage.'),
  /** The exact next step (§5 tier 3) where the written tier has already been said. */
  steps: {
    keyCheck: cohort("Put the slip in the Verify-o-matic. Set it to the captain's card."),
    keyRed: cohort('Red against his card. Unclip it at the board, clip another order.'),
    keyStamp: cohort('Green. Now pick the fob and the slip together: that stamps it.'),
    keySlot: cohort("Stamped and green. Feed the slip into the coffee machine's slot."),
    ledgerShadrach: cohort('Page 3 breaks the chain. Ask Shadrach for his copy of page 3.'),
    ledgerSwap: cohort("Lay Shadrach's page 3 into the cohort's book."),
    coinsCard: cohort('Feed the real rule card to the coffee machine.'),
    coinsPrint: cohort("Real rules in. Take the money printer's page, feed it to the machine."),
    coinsFeed: cohort("Feed the money printer's page to the coffee machine."),
  },
} as const;

/** The help ladder per puzzle (§4.5): three hint tiers, BitBlitBoi's solve, the clanker if any. */
export const HELP = {
  boxes: {
    hints: [
      shadrach('Each box says who it listens to.'),
      bit('A box asks for one key, not a name. Which pattern is yours?'),
      cohort('Press the fob. Open the box with the same four icons.'),
    ],
    bitblitboi: bit('Traced it to the wire. Pressed it too. Same four icons, box open.'),
    clanker: null,
  },
  key: {
    hints: [
      shadrach('Three orders, one captain. His card is on the running order.'),
      bit("Don't trust the pattern printed on a note. Check it against his card."),
      cohort('Check all three against his card. Clip the green one to your slip. Stamp it.'),
    ],
    bitblitboi: bit('Checked all three, twice. D rings green. Clipped. Stamp it, then the slot.'),
    bitStamp: bit('D is checked. Stamp it with your fob, then the slot.'),
    bitPush: bit('Checked and stamped. I just push it into the slot.'),
    clanker: null,
  },
  ledger: {
    hints: [
      shadrach('Every page ends with four icons. Where do they come from?'),
      bit('Each page carries the print of the page before. Change one, the next stops matching.'),
      cohort('Press each page. Lay the print next to the box on the next page.'),
    ],
    bitblitboi: bit('Broken after page 3. Shadrach had the old one. Swapped. Tested twice.'),
    clanker: {
      now: lgtm('Fixed the book. I re-pressed every page after 3. Looks perfect.'),
      after: shadrach("Your book is tidy. It no longer matches anyone else's."),
      friday: room("The café's node compares its copy. Page 3 differs. Refused."),
    },
  },
  coins: {
    hints: [
      shadrach("BitBlitBoi's node said no. The machine said yes. Why?"),
      bit("Everyone checks the same rule book. The machine runs the bank's. Swap it."),
      cohort('Code: every coin this book will ever hold. Swap the card, feed the page.'),
    ],
    bitblitboi: bit("Rules swapped. Printed page refused. It's always 21."),
    clanker: null,
  },
} as const;

/** Friday's show (§7). */
export const SHOW = {
  montage: [
    room('Demo 1: an app that rates other apps. It gives itself five stars.'),
    room('Demo 2: a fridge that posts its mood. Today: chilled.'),
    room('Demo 3: a PonchaCoin detector. It beeps at everything.'),
  ],
  order: room('Demo 4 of 21: you.'),
  go: room('GO! READY?'),
  adapter: franchovy('Adapter? From the drawer. You opened it this morning. I took notes.'),
  /** READY with the heist's crate adapters on the bench and the drawer still shut. */
  crate: franchovy('Adapter? From your crate. Wednesday-you hauled it for Friday-you. Noted.'),
  zoom: cohort('Can you zoom in?'),
  timer: room("Six minutes. Five now. Great rehearsal. The timer worked then."),
  name: 'PROOF OF COFFEE',
  pitch: [
    {
      label: 'A coffee machine that brews only for honest coins from the right key.',
      reply: room('Row one leans in.'),
    },
    {
      label: 'Signed spends checked against shared rules on a chain of pages.',
      reply: room('Row two nods. Row four is lost.'),
    },
    {
      label: 'Proof of Coffee. The bank hates it.',
      reply: room('One laugh. Then: so what does it do?'),
    },
  ],
  beats: {
    key: room('BrainOrb tries their key on my coins. Nope. Mine: yes.'),
    ledger: room('Someone edits an old page. The next one stops matching.'),
    coins: room('The bank prints 1,000 coins. Every node says no.'),
  },
  withBit: bit('(waves) Tested it twice.'),
  bankBeat: bank("Verified by the Time-Savings Bank. Please don't check."),
  clankerBeat: lgtm('Fixed the book. Looks perfect.'),
  showIt: 'Show it',
  dare: cohort('Grey gentlemen, your best shot. Now.'),
  glitch: {
    key: {
      setup: bank('A slip with your stamp. 21 coffees became 2,100. For the bank.'),
      fix: {
        label: 'Check it against my pattern',
        reply: room('Red. Your stamp fits 21 coffees, not 2,100.'),
      },
      wrong: {
        label: 'Stamp it again, harder',
        reply: room('BEEP. BEEP. The machine beeps faster.'),
      },
    },
    ledger: {
      setup: bank('A small correction to page 2.'),
      fix: {
        label: 'Press page 2, compare page 3',
        reply: room('Page 2 changed. Every copy still has the old one.'),
      },
      wrong: {
        label: 'Re-press every page after it',
        reply: room('BEEP. BEEP. The machine beeps faster.'),
      },
    },
    coins: {
      setup: bank('The printer prints 2,000 coins. Mind if we use your machine?'),
      fix: { label: 'Feed it to the node', reply: room('Rule 1. Refused. The room zaps.') },
      wrong: {
        label: 'Ask the bank to confirm',
        reply: room('BEEP. BEEP. The machine beeps faster.'),
      },
    },
  },
  askBit: {
    label: 'Ask BitBlitBoi',
    reply: bit('I lit this one with you. Watch.'),
    self: bit('You lit this one. I just hold the multimeter. Watch.'),
    other: bit('Neither of us lit this one. Smallest change first, then.'),
  },
  bitSteps: bit('Two beeps. My turn. Smallest change first.'),
  ownIt: { label: 'Own it', reply: room('"I have no idea." The room cheers. Glorious.') },
  questions: {
    rules: {
      ask: cohort('If the bank owns most coins, can it change the rules?'),
      right: 'No. Every node checks the rule book itself.',
      wrong: ['Yes. Most coins, most votes.', 'Only if the captain signs it.'],
    },
    fob: {
      ask: cohort('If I lose my fob, can the cohort reset my key?'),
      right: 'No. Only my 24 words bring it back.',
      wrong: ['Yes. BrainOrb has a spare.', 'Only on Fridays.'],
    },
    clanker: {
      ask: cohort('Did you check it yourself?'),
      right: 'Not yet. Next Friday I will.',
      wrong: ['LGTM did. Looks perfect.', 'The lamp is green.'],
    },
  },
  goodQuestion: 'Good question.',
  explains: (answer: string): Line => cohort(`Close. ${answer}`),
  thanks: cohort('Exactly.'),
  brewAsk: room('Row one holds out a cup.'),
  brew: [
    room('The screen freezes. The payment clears. PSSSHT. Coffee for row one.'),
    bank('I pay with a coupon.'),
    room('Coupon refused. Not in the book.'),
  ],
  stamps: { smooth: 'SMOOTH', wobbly: 'WOBBLY', glorious: 'GLORIOUS FAILURE' },
  zapComments: [
    'PTOOEY!',
    'pay the café',
    '21 or bust',
    'lukewarm is a feature',
    'row four is lost',
    'arr',
    'my coins!',
  ],
  liked: {
    smooth: 'Liked: the printed page bouncing off the node.',
    wobbly: 'Liked: BitBlitBoi waving from row two.',
    glorious: 'Liked: the honesty. Mostly.',
  },
  learned: {
    key: 'Learned: a stamp fits only this exact text.',
    ledger: 'Learned: change an old page and the next one stops matching.',
    coins: 'Learned: every node checks the same rule book itself.',
  },
  digest: room('Digest: Hours saved: 3. Hours returned: 0.'),
  pirate: room('Arr. The coffee be paid. The book be honest. The bank be grey.'),
  again: 'R · Show it again',
  bbq: 'Space / E · To the BBQ',
  handover: [
    // The captain's handover, said by the room without "Captain:"; it still hands over his
    // week, so it keeps his release tag.
    // needs Gigi's release
    room('Fair winds. Next Thursday: bring your key. And a relay.'),
    franchovy('At the grill: your stamp trick plus my notes? Next week, together. No clankers.'),
  ],
} as const;

/** Hotspot labels per wall, left to right; the view draws them, the engine owns their rules. */
export const WALLS = {
  north: [
    ['clock', 'Deadline clock'],
    ['machine', 'Coffee machine'],
    ['cart', 'Demo cart'],
  ],
  east: [
    ['board', 'Cork board'],
    ['checker', 'Verify-o-matic'],
    ['drawer', 'Adapter drawer'],
    ['brainorb', 'BrainOrb'],
    ['door', 'Courtyard door'],
  ],
  south: [
    ['glass', 'Rule book behind glass'],
    ['node-bitblitboi', "BitBlitBoi's node"],
    ['node-shadrach', "Shadrach's node"],
    ['cat', 'Router and cat'],
    ['keywall', 'Key wall'],
    ['shadrach', 'Shadrach'],
  ],
  west: [
    ['box-you', 'Your box'],
    ['box-brainorb', "BrainOrb's box"],
    ['book', "The cohort's book"],
    ['press', 'The press'],
    ['printer', 'Money printer'],
    ['recovery', 'Key recovery desk'],
    ['masterkey', 'Master key'],
    ['ticket', 'Ticket machine'],
    ['bankcard', "The bank's card"],
  ],
} as const;
