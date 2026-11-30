/**
 * Every word the mesh gameplay shows the player, in one file, so the texts and jokes can be
 * rewritten without touching code. {name} marks a value the code fills in (see fill()).
 *
 * House rules: self-irony only, invented names, "Timechain" where it comes up, everyday
 * pictures in the world and the real terms only in the Builder notebook.
 */
import type { RuleKey } from './rules.data';

/** The lines of one failure cause: the sign at the break point and the sentences in the feed. */
export interface WhyLines {
  /** At most three words, on the sign; null for causes that show no sign. */
  sign: string | null;
  /** First entry is the main sentence, the others are variants for repeats. */
  say: readonly string[];
}

export const LINES = {
  channel: 'Bay channel',
  hole: {
    'first-light': {
      title: 'First Light',
      brief: 'Bring four places on the Bay channel. The cowork antenna already talks. Nobody answers.',
      /** Said once in the feed when the player first walks the bay. */
      intro:
        'First Light: bring four places on the Bay channel. The antenna crate stands in the cowork courtyard.',
    },
  },
  targets: {
    cathedral: 'Cathedral',
    market: 'Market Hall',
    barreirinha: 'Barreirinha',
    monte: 'Monte',
  },
  /** Perch name, host, and what the host says the first time the player stands there. */
  perches: {
    'cowork-roof': {
      name: 'Cowork roof',
      host: 'the cohort',
      ask: 'You ask the cohort for the roof. Twelve people say yes in twelve different chats.',
    },
    'flat-balcony': {
      name: 'Flat balcony',
      host: 'your flatmates',
      ask: 'Your flatmates say yes. LGTM has already written a balcony policy.',
    },
    'cathedral-tower': {
      name: 'Cathedral tower gallery',
      host: 'the sacristan',
      ask: 'The sacristan lets you up the tower. Touch nothing. Fine, except the antenna.',
    },
    'market-roof': {
      name: 'Market Hall roof',
      host: 'the fish hall',
      ask: 'The fish hall says yes. The roof smells of tuna. The radio does not mind.',
    },
    'lurdes-balcony': {
      name: "Avó Lurdes's balcony",
      host: 'Avó Lurdes',
      ask: 'Avó Lurdes says yes and hands you cake. You did not ask about cake.',
    },
    'socorro-gallery': {
      name: 'Socorro church gallery',
      host: 'the bell ringer',
      ask: 'The bell ringer says yes. Be done before noon, or be deaf.',
    },
    'barreirinha-terrace': {
      name: 'Barreirinha terrace rail',
      host: 'the bar',
      ask: 'The bar says yes if you order something. You order something.',
    },
    'fortress-wall': {
      name: 'Fortress wall',
      host: 'the fortress cat',
      ask: 'The fortress cat looks at you for a long time. You take that as a yes.',
    },
    'mole-lamp': {
      name: 'Mole head lamp',
      host: 'the harbour master',
      ask: 'The harbour master says yes. Do not tie a boat to it.',
    },
    'cablecar-roof': {
      name: 'Cable car station roof',
      host: 'the cabin crew',
      ask: 'The cabin crew says yes. Every cabin waves on its way up.',
    },
    'monte-rail': {
      name: 'Monte viewpoint rail',
      host: 'the toboggan drivers',
      ask: 'The toboggan drivers say yes and offer you a ride down. Later.',
    },
    'monte-tower': {
      name: 'Monte church tower',
      host: 'the Monte sacristan',
      ask: 'The Monte sacristan says yes. From up here you will see your whole mesh.',
    },
    'oldtown-courtyard': {
      name: 'Old Town courtyard',
      host: 'four neighbours and a lemon tree',
      ask: 'Four neighbours say yes. The lemon tree abstains.',
    },
    'bakery-alley': {
      name: 'Bakery alley',
      host: 'the baker',
      ask: 'The baker says yes. The baker says yes to everything. Suspicious.',
    },
  },
  /** Names of nodes on open ground, in the order they are planted. */
  stakeNames: [
    'Hop Along',
    'Node McNodeface',
    'Aunt Enna',
    'Sir Pings-a-Lot',
    'Relay McRelayface',
    'Mast Chief',
    'Works On My Hill',
    'Lonely Rod',
    'Uncle Dipole',
    'Stake Holder',
  ],
  gatewayName: 'Cowork antenna',
  bakeryName: 'Bakery Net',
  prompt: {
    take: 'E: take an antenna ({left} left)',
    takeTrailer: 'E: take an antenna from the trailer ({left} left)',
    crateEmpty: 'The trailer crate is empty. It refills at the cowork.',
    handsFull: 'One antenna at a time. Hold Q to aim it.',
    /** The guided run's roof step while the antenna is on the back (repair round 1). */
    toBeam: 'Walk to the light beam by the cowork',
    aim: 'Hold Q: aim the antenna',
    aimPerch: 'Hold Q: aim at the {perch}',
    survey: 'Hold Q: look what an antenna would hear here',
    aiming: 'Release Q: plant here · R: mast section {sections}/{max} · Esc: cancel',
    aimingPerch: 'Release Q: plant on the {perch} · Esc: cancel',
    surveying: 'Release Q: stop looking · E at a crate gets an antenna',
    perchTaken: 'The {perch} already has an antenna',
    pickup: 'Hold X: pick up {node}',
    pickupHold: 'Picking up {node} ...',
    turn: 'R: turn {node} the right way up · Hold X: pick up',
  },
  /** Words on the sign a working plant gets, by status. */
  signs: {
    onAir: 'On air!',
    island: 'No way home.',
    outOfHops: 'Too many hops.',
  },
  /** Counted words; the code picks one or many. */
  count: {
    node: '{n} node',
    nodes: '{n} nodes',
    place: '{n} place',
    places: '{n} places',
  },
  status: {
    gateway: 'gateway',
    onAir: 'on air',
    outOfHops: 'too many hops away',
    island: 'talks, but not to the cowork',
    alone: 'alone, listening to the wall',
    bakery: 'hears the bakery',
    flipped: 'upside down',
  },
  why: {
    hill: {
      sign: 'Hill.',
      say: [
        'There is a hill in the way. Radio is polite. It does not go through hills. Try higher.',
        'Still a hill. The hill was here first.',
        'Hill. Works on my hill, though.',
      ],
    },
    roof: {
      sign: 'That roof.',
      say: [
        "It can see the neighbour's wall very clearly. Only the wall.",
        'That roof again. Go higher, or go around.',
        'A house is in the way. The house is not sorry.',
      ],
    },
    far: {
      sign: 'Too far.',
      say: [
        'Too far for this antenna. Put one friend in between.',
        'It shouts. Nobody is close enough to hear. Add a hop.',
        'Too far. Line of sight, not line of hope.',
      ],
    },
    horizon: {
      sign: 'The Earth.',
      say: [
        'The planet is in the way. Round, as advertised. Go higher.',
        "BitBlitBoi: \"It is not the antenna. It is never the antenna. ... It was the antenna.\" And if it was the horizon, no antenna would have helped.",
      ],
    },
    skim: {
      sign: null,
      say: [
        'It just about sees over the ridge. Like you at a concert.',
        'A shaky string. It works, the way a ladder on a chair works.',
      ],
    },
    edge: {
      sign: null,
      say: [
        'It reaches, but only on tiptoes. One more friend in between would calm it down.',
        'Right at the end of its reach. It can hear you. It cannot hear you well.',
      ],
    },
    low: {
      sign: 'Too low.',
      say: ['It hears the bakery. Only the bakery.', 'Bread prices, loud and clear. Nothing else.'],
    },
    flipped: {
      sign: 'Upside down.',
      say: [
        'The antenna points at the floor. The floor has nothing to say.',
        'Upside down again. Running with antennas: still a bad idea.',
      ],
    },
    island: {
      sign: null,
      say: [
        'It talks to its neighbour. Neither of them talks to the cowork.',
        'Another little island. Lovely weather, no way home.',
      ],
    },
    hops: {
      sign: null,
      say: ['Three friends have passed this note along. The fourth refuses.'],
    },
    alone: {
      sign: null,
      say: [
        'Alone. Listening to the wall.',
        'A network of one. Technically a network.',
        'Still alone. It is practising small talk for later.',
      ],
    },
    power: { sign: 'No power.', say: ['Flat battery. It had a lot to say and no lunch.'] },
    cloud: { sign: 'Cloud.', say: ['The cloud is sitting on it today. The cloud does not care.'] },
    ship: { sign: 'Ship.', say: ['A cruise ship parked in your link. It leaves at 18:00. Probably.'] },
  } satisfies Record<string, WhyLines>,
  feed: {
    /** {who}, via {hops}: "{text}" */
    relayed: '{who}, via {hops}: “{text}”',
    direct: '{who}: “{text}”',
    system: '{text}',
    firstPacket: 'gm.',
    taken: 'Antenna on your back. It wobbles. It has opinions.',
    pickedUp: '{node} is back on your shoulder. Nothing is ever lost.',
    turned: '{node} looks at the sky again. The strings snap in.',
    refilled: 'The crate is full again. Nobody asks how.',
    trailerRefilled: 'Trailer crate refilled at the cowork.',
    capped: 'That is a lot of antennas. The bay is full. Pick one up first.',
    placeOnAir: '{place} is on air. NGU.',
    placeLost: '{place} went dark. Number go sideways.',
    gatewayAnswered: 'The cowork antenna has talked to itself for weeks. Now somebody answers.',
    numbers: '{node}: {distance} m, elbow room {clearance}',
  },
  chip: {
    progress: '{channel}: {onAir} of {places} places on air · {nodes} · par {par}',
    done: '{channel}: on air · {nodes} · par {par}',
    carrying: 'carrying 1',
    /** The next step under the chip; the chip opens the survey card. */
    next: {
      crate: 'Next: walk to the antenna crate in the cowork courtyard',
      take: 'Next: press E, take an antenna',
      aim: 'Next: hold Q to aim. Higher sees further: stand below a diamond on a roof',
      aimPerch: 'Next: hold Q to aim at the {perch}',
      good: 'Orange: they see each other. Let go of Q to plant',
      shaky: 'Yellow: shaky, but it works. Let go of Q, or go higher',
      blocked: 'Red: something blocks, the sign says what. Move, or R for a taller mast',
      surveying: 'Just looking. E at the crate gets an antenna to plant',
      flipped: 'Next: R turns it the right way up',
      places: 'Next: {places} still dark. Take another antenna, plant it where an orange line reaches',
      free: 'Free build · Tab: survey card',
    },
  },
  gm: {
    reached: 'gm reached {reached} of {total} nodes.',
    one: 'gm. Nobody answers. A network of one. Very sovereign.',
    all: 'gm reached {total} of {total} nodes. Everybody says it back.',
    budget: 'gm reached {reached} of {total} nodes. Three friends passed it along. The fourth refuses.',
    firstBreak: 'gm reached {reached} of {total} nodes. First break after {name}.',
  },
  npc: {
    lurdes: {
      name: 'Avó Lurdes',
      join: 'Forty years, no battery, no update. You call it a mesh. I call it Tuesday.',
      done: 'Huh.',
    },
    lgtm: {
      name: "LGTM, BrainOrb's agent",
      done: 'LGTM. Shipped. I would like to take credit.',
    },
    bitblitboi: {
      name: 'BitBlitBoi',
      firstFail: 'It is not the antenna. It is never the antenna. ... It was the antenna.',
    },
    shadrach: {
      name: 'Shadrach',
      streetRun: 'You built a very long extension cord.',
    },
  },
  payoff: {
    done: 'The Bay channel is on air. Every roof you asked now talks to every other one.',
    freeBuild: 'Free build: the cowork crate refills forever. Go make it weird.',
  },
  stickers: {
    under: 'Hill Whisperer',
    par: 'Certified Hill Enjoyer',
    over: 'Antenna Farmer',
    underNote: '{under} under par. The hills did the work.',
    parNote: 'On par. One friend more than the hills needed.',
    overNote: '{over} over par. Farmer nods.',
  },
  card: {
    kicker: 'Survey card',
    places: 'Places',
    onAir: 'on air',
    dark: 'dark',
    network: 'Network',
    nodes: '{nodes} planted · par {par} · the cowork crate never runs out',
    lastWhy: 'Last why-not',
    noWhy: 'Nothing has failed yet. Suspicious.',
    keys: 'E take · hold Q aim · R mast or turn · hold X pick up · B say gm · Tab close',
    notebook: 'Builder notebook',
    notebookLead: 'Numbers marked placeholder are game tuning, not measurements.',
    numbers: 'Show numbers on strings and in the feed',
    link: 'Build a real one: meshtastic.org',
    linkUrl: 'https://meshtastic.org',
    columns: ['In everyday words', 'Real term', 'Value', 'Source', 'Trust'],
    close: 'Tab or Esc closes',
    sticker: 'Sticker',
    preset: 'Realism: {preset}',
  },
  /** Names of the realism presets of the mesh. */
  presets: {
    play: 'play (the game does small favours)',
    honest: 'honest (no favours, the sea is round)',
  },
  /** Hulls that carry a node on the water (mesh/boats.ts); the ship's name is not final. */
  hulls: {
    'pirate-ship': { name: "Zarco's Drift", note: 'Tallest mast in the fleet, and already moored in the harbour.' },
    sail: { name: 'Charter sloop', note: 'A good mast for its size, but a sailing boat hates to sit still.' },
    motor: { name: 'Motor cruiser', note: 'Fast and thirsty: it gets there first and cannot stay long.' },
    fishing: { name: 'Fishing boat', note: 'The cheapest node on the water, with the shortest reach.' },
  },
  /** One row per rule of rules.data.ts: the everyday sentence and the real term. */
  notebook: {
    'band.label': { say: 'All radios here sing in the same key.', term: 'Frequency band' },
    'band.frequencyMHz': { say: 'The pitch they sing at.', term: 'Carrier frequency' },
    'preset.label': { say: 'Slow talk carries further.', term: 'Modem preset' },
    'range.street': { say: 'A stick in the street does not shout far.', term: 'Range, ground level' },
    'range.balcony': { say: 'A balcony shouts over the lane.', term: 'Range, low mount' },
    'range.roof': { say: 'A roof shouts across town.', term: 'Range, rooftop mount' },
    'range.peak': { say: 'A peak shouts across the island.', term: 'Range, summit site' },
    'range.sea': { say: 'Over water nothing stands in the way.', term: 'Range, over sea' },
    'range.shakyFrom': { say: 'Near the end of its reach a string gets shaky.', term: 'Link margin' },
    'range.weakerEndRules': {
      say: 'A link is only as long as its weaker end allows.',
      term: 'Link budget, both directions',
    },
    'radio.txPowerDbm': { say: 'How loud a radio shouts.', term: 'Transmit power' },
    'radio.txAntennaDbi': { say: 'A good antenna focuses the shout.', term: 'Antenna gain, sender' },
    'radio.rxAntennaDbi': { say: 'A good antenna cups its ear too.', term: 'Antenna gain, receiver' },
    'radio.sensitivityDbm': { say: 'The faintest whisper a radio still understands.', term: 'Receiver sensitivity' },
    'link.fsplFormula': { say: 'Every doubling of distance costs the same.', term: 'Free-space path loss' },
    'link.diffractionFormula': {
      say: 'A ridge in the elbow room costs a little. A ridge in the line costs a lot.',
      term: 'Knife-edge diffraction loss',
    },
    'link.worksFloorDb': { say: 'This much left over, and the string is solid.', term: 'Fade margin, solid link' },
    'link.marginalFloorDb': { say: 'Less than this left over, and nobody hears it.', term: 'Fade margin, marginal link' },
    'realism.preset': { say: 'Play does you small favours. Honest does none.', term: 'Realism preset' },
    'realism.viewerBonusM': { say: 'In play, a mast sees as if it stood a little taller.', term: 'Viewer height bonus' },
    'realism.grazeToleranceRad': {
      say: 'In play, a ray that just scrapes a ridge still counts.',
      term: 'Graze tolerance',
    },
    'mount.handM': { say: 'An antenna in your hand.', term: 'Antenna height, handheld' },
    'mount.stakeM': { say: 'An antenna on a stake.', term: 'Antenna height, ground stake' },
    'mount.mastSectionM': { say: 'One mast section buys this much height.', term: 'Mast section' },
    'mount.maxSections': { say: 'More sections than this and it falls over.', term: 'Mast limit' },
    'mount.scooterM': { say: 'An antenna on the scooter.', term: 'Antenna height, vehicle' },
    'mount.shipMastM': { say: 'An antenna on a ship mast.', term: 'Antenna height, ship' },
    'radio.boatMastM': { say: 'A small boat has a whip, not a mast.', term: 'Antenna height, small boat' },
    'sight.sampleStepM': { say: 'How closely we look at the hills.', term: 'Terrain profile step' },
    'sight.clearanceMode': { say: 'How elbow room is counted.', term: 'Clearance model' },
    'sight.fresnelShare': {
      say: 'A line needs elbow room. This much of it must stay free.',
      term: 'Fresnel zone clearance',
    },
    'sight.fresnelFormula': {
      say: 'How wide the elbow room is, halfway along.',
      term: 'First Fresnel zone radius',
    },
    'sight.clearanceConstM': { say: 'Elbow room, the simple way.', term: 'Fixed clearance' },
    'sight.earthBulge': { say: 'The sea is round. Far out it gets in the way.', term: 'Earth bulge' },
    'sight.earthK': { say: 'Air bends radio a little around the curve.', term: 'Effective earth radius factor k' },
    'loss.buildingsBlock': { say: 'Houses block. Fully.', term: 'Building penetration loss' },
    'loss.forestFactor': { say: 'Wet forest eats signal.', term: 'Foliage loss' },
    'loss.cloudRadioPenalty': { say: 'The cloud hides the view, not the radio.', term: 'Cloud and rain fade' },
    'hops.budget': {
      say: 'A message is passed along this many times. Then the friends refuse.',
      term: 'Hop limit',
    },
    'hops.max': { say: 'The most hops a message may ever be given.', term: 'Maximum hop limit' },
    'airtime.subBand': { say: 'The quiet corner of the band, where radios may talk more.', term: 'Sub-band' },
    'airtime.dutyCyclePct': {
      say: 'This radio may talk a tenth of the time. Unlike the cohort.',
      term: 'Duty cycle',
    },
    'airtime.busyBandPct': {
      say: 'On the busy part of the band a radio may talk 36 seconds an hour. Then it waits. Not a bug.',
      term: 'Duty cycle, 868.0 to 868.6 MHz',
    },
    'airtime.hoarseAtLinks': { say: 'A node that relays for too many gets hoarse.', term: 'Channel utilisation' },
    'airtime.messageS': { say: 'How long one message is on air.', term: 'Time on air' },
    'power.batteryH': { say: 'A battery lasts this long.', term: 'Battery runtime' },
    'power.solarMinSunH': { say: 'A panel wants this much sun a day.', term: 'Solar budget' },
    'power.boatRxW': { say: 'Listening all day still costs power.', term: 'Receiver power draw' },
    'mount.sloopMastM': { say: 'A sailing boat lends its mast.', term: 'Antenna height, sloop' },
    'boat.hulls': { say: 'The boats that can carry a node.', term: 'Hull types' },
    'boat.cruiseKn': { say: 'How fast each boat gets out there.', term: 'Cruise speed' },
    'boat.burnLph': { say: 'How thirsty each boat is.', term: 'Fuel burn at cruise' },
    'boat.fuelL': { say: 'How much fuel each boat carries.', term: 'Usable fuel' },
    'boat.solarWp': { say: 'How much sun each deck catches.', term: 'Solar, watts peak' },
    'boat.reserveH': { say: 'Keep fuel to stay out there a day.', term: 'Station-keeping reserve' },
    'airspace.arp': { say: 'The middle of the airport, as pilots write it.', term: 'Aerodrome reference point' },
    'airspace.ctrRadiusM': { say: 'Around the airport the sky has rules.', term: 'Control zone radius' },
    'airspace.ctrCeilingM': { say: 'Up to here the airport owns the sky.', term: 'Control zone ceiling' },
    'airspace.ctrClass': { say: 'Ask the tower first.', term: 'Airspace class' },
    'airspace.tmaFloorM': { say: 'Above this the big planes have right of way.', term: 'Terminal area floor' },
    'cloud.baseM': { say: 'Where the cloud belt starts.', term: 'Cloud base' },
    'cloud.topM': { say: 'Where the cloud belt ends.', term: 'Cloud top' },
    'drone.payloadNodes': { say: 'A drone carries one antenna.', term: 'Payload' },
    'drone.flightS': { say: 'A drone flies this long.', term: 'Flight time' },
    'drone.ceilingM': {
      say: 'A hobby drone stays below this, counted from the ground under it.',
      term: 'Open category height limit',
    },
    'drone.controlNeedsMesh': {
      say: 'The drone only obeys where the mesh reaches.',
      term: 'Control link over the mesh',
    },
    'sea.rollShakyDeg': { say: 'A rolling boat shakes its strings.', term: 'Antenna tilt in swell' },
    'failure.causes': { say: 'Every way a string can fail.', term: 'Failure causes' },
  } satisfies Record<RuleKey, { say: string; term: string }>,
} as const;

/** Id of a failure cause that has lines. */
export type WhyId = keyof typeof LINES.why;

/** Replace every {name} in a template with its value. */
export function fill(template: string, values: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : whole,
  );
}
