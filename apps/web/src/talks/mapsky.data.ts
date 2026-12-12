/**
 * Mapsky: every string of his talks and daily lines (docs/MAPSKY.md is the editable source).
 * Mapsky is an invented cohort member, not based on a real person (Felix, 2026-11-26). He is the
 * best map person on the island and wrong about servers. The joke is his centralising, his
 * hyperfocus and his pitch-deck energy; the game never labels him. At most two Russian words
 * per scene, only nu, davai, konechno; no accent spelling. Gigi's lines here are fiction and need
 * his release, as all his lines outside his kick-off: each one, and each stage direction that puts
 * him on stage, carries "// needs Gigi's release" right above its text and stays text, without a
 * voice (CLAUDE.md "Gigi's release"; tests/gigi-release.test.ts). Weeks 1 and 2 are "Maps": the
 * name is never explained.
 */
import { STORY_DIR } from '../assets';
import type { NpcDef } from '../npc/logic';
import type { AudioCaption, LineBeat, Screen, TalkDef, TalkFooter } from './types';
import pitchUrl from './wepeace-pitch.ogg?url';

const M = 'Mapsky';
const say = (speaker: string, text: string): LineBeat => ({ speaker, text });
const stage = (text: string, screen?: Screen): LineBeat =>
  screen ? { speaker: null, text, screen } : { speaker: null, text };

/**
 * The pitch was built for week 1's Monday and moved to week 2, before his talk, on 2026-12-09
 * (no quest ends on it yet); its card names no weekday (newcomer check 2). The W2 talk keeps its
 * Tuesday card. Both cards name the annex while he stands in the courtyard: DESIGN-QUESTIONS 31.
 */
const PITCH_CARD = 'MAPS · THE PITCH · THE ANNEX';
const TALK_CARD = 'MAPS · TUESDAY TALKS · THE ANNEX';
/** His startup's deck footer, on both talks. */
const FOOTER: TalkFooter = { brand: 'MAPSKY', note: 'CONFIDENTIAL · DO NOT FORK' };

/**
 * The recorded pitch as heard, its six takes in order (the script in docs/MAPSKY.md). Each
 * caption starts in the pause before its take and runs to the next; tests/pitch-captions.test.ts
 * holds the speech measured in the file.
 */
const PITCH_CAPTIONS: readonly AudioCaption[] = [
  {
    fromS: 0,
    toS: 5.3,
    speaker: M,
    text: "There are 400 map apps. That's why we can't agree on anything.",
  },
  { fromS: 5.3, toS: 7.4, speaker: M, text: "With wepeace, there'll be one." },
  { fromS: 7.4, toS: 10.7, speaker: M, text: 'wepeace. One app to bring peace to all.' },
  {
    fromS: 10.7,
    toS: 17,
    speaker: M,
    text: 'Our business model? Cafés pay for a pin. Boats pay to find the cafés.',
  },
  {
    fromS: 17,
    toS: 22.4,
    speaker: M,
    text: 'Today, Funchal. Tomorrow, the courtyard. We are raising 21 million euros.',
  },
  {
    fromS: 22.4,
    toS: 28.3,
    speaker: M,
    text: 'The backup server is in the same room. One kettle switch. Very efficient.',
  },
];

/** Week 2, before his talk: the business pitch. */
export const PITCH: TalkDef = {
  id: 'pitch',
  speaker: 'mapsky',
  title: 'wepeace. One map.',
  card: PITCH_CARD,
  prompt: "E · Mapsky's pitch",
  footer: FOOTER,
  // The pitch he recorded (a Piper voice, docs/ASSETS.md), on the opening slide, with its script
  // as captions. It ends before Gigi's line: Gigi's lines outside his own talk stay text
  // (CLAUDE.md, "Gigi's release").
  audio: import.meta.env.VITE_DEMO_END === 'w1' ? undefined : {
    url: pitchUrl,
    slide: 0,
    speakers: ['mapsky'],
    label: { play: 'Play the 30s pitch (R)', stop: 'Stop pitch (R)', retry: 'Retry pitch (R)' },
    captions: PITCH_CAPTIONS,
  },
  slides: [
    {
      screen: { title: 'wepeace. One map. For everyone. Forever.', sub: 'Pre-seed. Deck v47.', art: 'title' },
      beats: [
        say(M, 'Good afternoon. I had 61 slides. I cut it to eight. It hurt.'),
        say(M, 'You are here. Not approximately. 32.648113, -16.908472.'),
        say(M, 'Six decimals is eleven centimetres. Five decimals is a guess with confidence.'),
        say('BitBlitBoi', "He's going to give the toilet in six decimals too."),
      ],
      builder: {
        text:
          '0.000001° of latitude is about 0.11 m; of longitude at Funchal about 0.094 m. ' +
          'The annex coordinate is fictional.',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'THERE ARE 400 MAP APPS.', sub: 'TrailPal · PinPop · RouteRoulette · NapNav', art: 'apps' },
      beats: [
        say(M, 'Every map app shows a different café in the same place. A crime against coffee.'),
        say(M, 'World peace needs one map app. I made it. It is called wepeace.'),
        // needs Gigi's release
        say('Gigi', 'Four hundred and one, after this talk.'),
      ],
    },
    {
      screen: { title: 'ONE SERVER.', sub: 'OneTile™: the whole planet, one box', art: 'server' },
      beats: [
        say(M, 'One server. In one room. With one very good fan.'),
        say(M, 'At zoom zero the whole world is one tile. One tile, one server. You see the elegance.'),
        say(M, 'No sync conflicts. There is nobody else to conflict with. This is called peace.'),
        say('Jin', 'One fan. Write that down. That is the whole risk register.'),
      ],
      builder: { text: 'Web maps start at zoom 0 with the world in one 256 px tile.', confidence: 'high' },
    },
    {
      screen: {
        title: 'TAM 510,072,000\nSAM 148,940,000\nSOM 76',
        sub: 'In km²: the planet, the dry part, Funchal.',
        art: 'tam',
      },
      beats: [
        say(M, 'Total addressable market: the planet. Including the sea. Boats also get lost.'),
        say(M, 'Serviceable market: the land. Obtainable market: Funchal. Today: this room.'),
        say(M, 'Next year: this room plus the courtyard. You see the curve. A hockey stick. Downhill.'),
      ],
      builder: {
        text:
          "Earth's surface is about 510.1 million km², land about 148.9 million km², the " +
          'Funchal municipality about 76 km².',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'DATA: we import every open map, then we close it.', sub: '*improved', art: 'data' },
      beats: [
        say(M, 'Open data is wonderful. Thousands of volunteers. Very generous people. I will thank them.'),
        say(M, 'Then I add one café they missed. Now it is my map. This is how value is created.'),
        say(M, 'Licence? Konechno, I read it. Twice. I have notes. I disagree with section 4.4.'),
        say('BitBlitBoi', '4.4 is share-alike. You disagree with the whole point.'),
      ],
      builder: {
        text:
          'OpenStreetMap data is under the ODbL; §4.4 is share-alike: a public derived ' +
          'database must be offered under the same licence.',
        confidence: 'high',
      },
    },
    {
      screen: {
        title: 'REVENUE',
        sub: "1. Pins. 2. Premium pins. 3. Removing other people's pins.",
        art: 'revenue',
      },
      beats: [
        say(M, 'A café pays to exist on the map. A café that does not pay is a rumour.'),
        say(M, 'Premium feature: the shortest route. Free users get the scenic route. Always.'),
        say('Franchovy', 'Your map says my kitchen is a car park. Your map has never eaten here.'),
        say(M, 'It was a car park in 2019. I have a source.'),
        // No day, no barbecue: the pitch moved from week 1's Monday to week 2, so neither may
        // become a false lead.
        say('Franchovy', 'My source is a kitchen. Come eat. Verify it.'),
      ],
    },
    {
      screen: {
        title: 'wepeace Pay',
        sub: '"Where is your money? We know. You don\'t have to."',
        art: 'pay',
      },
      beats: [
        say(M, 'This morning I learned the Timechain. Very nice ledger. But who holds the map of it?'),
        say(M, 'Me. I hold the map. You hold the coins. I tell you where they are. Division of labour.'),
        say(M, 'You keep the keys. I keep the coordinates of the keys. Totally different thing.'),
        // needs Gigi's release
        say('Gigi', 'Not your keys, not your coins. Write that on slide eight.'),
      ],
      builder: {
        text:
          'Whoever holds the private key can spend the coins; knowing where keys are kept is ' +
          'custody risk by another name.',
        confidence: 'high',
      },
    },
    {
      screen: {
        title: 'RAISING 21,000,000 €',
        sub: '"We are not a bank. We are a map of the bank."',
        art: 'ask',
      },
      beats: [
        say(M, 'The backup server is in the same room. Visit one, you visit both. Efficient.'),
        say(M, 'Slide eight. Thank you. Questions. Please only questions with coordinates.'),
        stage('(Q&A. The screen stays on slide eight.)', {
          title: 'RAISING 21,000,000 €',
          sub: 'Q&A',
          art: 'ask',
          builder: {
            text:
              'Web Mercator stretches by 1/cos(latitude): at 32.6° N about 1.19 in length, ' +
              'about 1.41 in area.',
            confidence: 'high',
          },
        }),
        say('BitBlitBoi', 'What happens when the one server is down?'),
        say(M, 'It will not be down.'),
        say('BitBlitBoi', 'That is a hope, not an answer. I tested hope twice. It failed both runs.'),
        say('Shadrach', 'I keep a copy of every map I ever liked. On my arm, in a drawer and on three disks.'),
        say(M, 'That is piracy.'),
        say('Shadrach', 'You pitched a central server to a pirate cohort. Read the room, Mapsky.'),
        say('FLX600', 'Which projection is OneTile?'),
        say(M, 'Web Mercator. EPSG 3857.'),
        say('FLX600', 'So your one true map makes Madeira look bigger than it is.'),
        say(M, 'Madeira deserves it. It is the only lie in the deck. I made it with love.'),
        // needs Gigi's release
        say('Gigi', 'Last question. Can I run Mapsky on my own phone, without you?'),
        say(M, 'Why would you want a map without me? I am the best part.'),
        {
          speaker: M,
          text: 'One moment. The server is in my flat. The fan shares a power strip with the kettle.',
          screen: {
            title: 'MAPSKY-PROD-1 UNREACHABLE',
            sub: 'Please try again when the world is back.',
            art: 'crash',
            builder: {
              text:
                '"Null Island" is the cartographers\' name for 0° N 0° E, where missing ' +
                'coordinates land; a PIRATA weather buoy (station 13010, "Soul") is moored there.',
              confidence: 'high',
            },
          },
        },
        say(M, 'Somebody made tea. Somebody has taken down the planet.'),
        say('Franchovy', 'One kettle against your whole business. I would rethink the business, not the kettle.'),
        say(M, 'We are now at zero, zero. Null Island. Population: my startup.'),
        {
          choice: {
            prompt: 'Who has a copy?',
            options: [
              {
                label: 'Shadrach',
                beats: [
                  say('Shadrach', 'Old copy. Funchal, zoom 16, last summer. The bay has not moved since. I checked.'),
                ],
              },
              {
                label: 'BitBlitBoi',
                beats: [
                  say('BitBlitBoi', 'Tiles come from four laptops now. Unplug one. Still there. Unplug two. Still there.'),
                ],
              },
              {
                label: 'LGTM',
                beats: [say('LGTM', 'LGTM. Served. Merged. The bay is upside down. The room votes it fine.')],
              },
            ],
            autoAfterS: 20,
            autoPick: 2,
          },
        },
        {
          speaker: M,
          text: 'A workaround. Not scalable. Who is the central server now?',
          screen: { title: 'wepeace. One map.', sub: 'Served from the room', art: 'mesh' },
        },
        say('BrainOrb', 'Nobody. That is the feature you just pitched against.'),
        say(M, 'Understood. One central map, on every device. Still one map. Central in my heart.'),
        // needs Gigi's release
        say('Gigi', 'Verdict. Funding: zero euros. Coffee: unlimited. Servers: twenty-one.'),
        say(M, 'Deck v48 tonight. One bigger server, further from the kettle. Still pre-seed.'),
      ],
      builder: {
        text:
          'Funds in the deck: 50 % server, 30 % backup server (same room), 20 % fan. A single ' +
          'room is a single point of failure.',
        confidence: 'high',
      },
    },
  ],
  best: [
    say(M, 'Six decimals is eleven centimetres. Five decimals is a guess with confidence.'),
    say(M, 'You keep the keys. I keep the coordinates of the keys. Totally different thing.'),
    say(M, 'Somebody made tea. Somebody has taken down the planet.'),
  ],
};

/**
 * The money talk's last beat, Gigi's act in his name: one source, tagged once, which the
 * talk shows as its stage direction and the W2 phone game's group chat without the brackets
 * (missions/page.ts).
 */
// needs Gigi's release
export const GROUP_REMOVAL =
  '(Gigi removes Mapsky from the group. The map stays up on Shadrach’s laptop.)';

/** W2 Tuesday: the funny talk, "Maps and Money". */
export const MONEY: TalkDef = {
  id: 'money',
  speaker: 'mapsky',
  title: 'X MARKS THE MONEY',
  card: TALK_CARD,
  prompt: "E · Mapsky's talk: X Marks the Money",
  footer: FOOTER,
  slides: [
    {
      screen: { title: 'X MARKS THE MONEY', sub: 'Maps and Money', art: 'tablet' },
      beats: [
        // needs Gigi's release
        say('Gigi', 'Five minutes, Mapsky.'),
        say(M, 'Five minutes is 0.0000095 of a year. I will be efficient.'),
        say(M, 'The oldest surveys were not for travellers. They were for tax collectors.'),
        say(M, 'You measure a field so you know how much grain to take from it.'),
        say(M, "In 1086 the Domesday Book listed the land and the pigs of England. For the king's tax."),
        say(M, "Every map is a bill. Some just don't show the total yet."),
        say('Franchovy', 'He counted pigs for the king. I count pigs for the barbecue. Same job.'),
      ],
      builder: {
        text:
          'Land survey for tax is ancient (Egypt, Rome); the Domesday survey of 1086 recorded ' +
          'land and livestock across most of England for taxation.',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'THE MOST EXPENSIVE PDF OF 1502', sub: 'Madeira, circled', art: 'cantino' },
      beats: [
        say(M, 'Lisbon kept its master chart of the world under lock. Copies were not for sale.'),
        say(M, 'An agent of the Duke of Ferrara got one anyway. Price: twelve gold ducats.'),
        say(M, 'He smuggled it to Italy. A pirate copy of a map database. Respect.'),
        say(M, 'A walled garden, a leak, and a pirate copy. 1502 invented my whole industry.'),
        say('Shadrach', 'He keeps old copies. I like this guy.'),
        say(M, 'Madeira is on it. Look. We are in the leak.'),
      ],
      builder: {
        text:
          'The Cantino planisphere (1502) was obtained in Lisbon for Alberto Cantino, agent of ' +
          'the Duke of Ferrara, reportedly for 12 gold ducats; Portugal kept a guarded master ' +
          'chart (Padrão Real).',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'COPYRIGHT TRAPS: FAKE TOWNS, REAL MONEY', sub: 'AGLOE', art: 'agloe' },
      beats: [
        say(M, 'Mapmakers put fake streets and fake towns in their maps. On purpose.'),
        say(M, "If your fake town shows up on my competitor's map, he copied me. I sue."),
        say(M, '1930s, New York state: a fake town called Agloe. Then someone built a shop there.'),
        say(M, 'Named it Agloe General Store. Now the fake town was real. The map made the territory.'),
        say(M, 'Mapsky will have twelve fake streets. Each one is a lawyer.'),
        say('BitBlitBoi', 'So you put bugs in on purpose and call it a licence.'),
        say(M, 'Yes. This is called a business model.'),
      ],
      builder: {
        text:
          'Trap streets and paper towns detect copying; Agloe, NY, was invented by the General ' +
          'Drafting company in the 1930s, then a store took the name.',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'COORDINATES ARE A GROUP CHAT', sub: '32.649218, -16.908751', art: 'datum' },
      beats: [
        say(M, 'A coordinate means nothing without a datum. The datum is an agreement.'),
        say(M, 'Australia drifts seven centimetres a year. So they moved the whole country 1.8 m.'),
        say(M, 'On paper. Nobody moved. Everyone agreed to new numbers.'),
        say(M, 'Your address is not a place. It is a consensus. Nu, like every money.'),
        say('Jin', 'A whole country upgraded at once. Bitcoin devs are jealous.'),
        stage('(SECrab walks sideways off the coordinate grid. Mapsky does not react.)'),
      ],
      builder: {
        text:
          "Coordinates depend on a datum (WGS 84, ETRS89, GDA2020); GDA2020 shifted Australia's " +
          'official coordinates by about 1.8 m to follow plate motion of about 7 cm a year.',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'TILES: WE CUT THE PLANET INTO TOAST', sub: '1 · 4 · 16 · ...', art: 'tiles' },
      beats: [
        say(M, 'Web maps cut the world into squares. Zoom zero: the whole planet in one 256 px tile.'),
        say(M, 'Every zoom level, four times more tiles. Zoom 19 is 275 billion tiles.'),
        say(M, 'Beyond 85 degrees it does not fit in a square. So we cut it off.'),
        say(M, 'We deleted the South Pole for a nicer aspect ratio. Its residents were not our target group.'),
        say(M, 'Rate limit: 10,000 tiles per day. After that, you pay. X marks the money.'),
      ],
      builder: {
        text:
          'Web Mercator (EPSG:3857) uses 256 px tiles; zoom z has 4^z tiles (4^19 ≈ 2.7 × 10^11); ' +
          'it stops at about ±85.05°, so the poles are not on the map.',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'CENTRAL SERVERS ARE RELIABLE', sub: 'Loading ... 40 %', art: 'server' },
      beats: [
        say(M, 'One moment. My central server is in the cloud now.'),
        say(M, 'The cloud is in one building. In one city. I picked it. It is very good.'),
        stage('(The projector goes grey. Racoodni is in the window, holding a cable.)', {
          title: '502 BAD GATEWAY',
          sub: 'mapsky-prod-1',
          art: 'gateway',
        }),
        {
          choice: {
            prompt: 'Who has the deck?',
            options: [
              {
                label: 'Shadrach',
                beats: [say('Shadrach', 'I have your deck. I keep old copies. Of everything.')],
              },
              {
                label: 'BrainOrb',
                beats: [
                  say('BrainOrb', 'LGTM cached it. Also your browser history. Sorry. Shadrach, take over.'),
                ],
              },
              {
                label: 'Gigi',
                beats: [
                  // needs Gigi's release
                  say('Gigi', 'Somebody here has a copy. Somebody always has a copy. Shadrach?'),
                ],
              },
            ],
            autoAfterS: 10,
            autoPick: 0,
          },
        },
        stage("(Shadrach serves the rest of the talk from his laptop, peer to peer, over the Wi-Fi.)", {
          title: 'CENTRAL SERVERS ARE RELIABLE',
          sub: "Served from Shadrach's laptop",
          art: 'mesh',
        }),
        say(M, 'Davai. Thank you. Temporary. Central is back tomorrow. Probably.'),
        say(M, 'As I was saying, centralised maps have no single point of failure.'),
        // needs Gigi's release
        say('Gigi', "He said it while Shadrach's laptop holds the projector. I love this week."),
      ],
    },
    {
      screen: { title: 'THE MAP NOBODY OWNS', sub: 'Funchal, traced by hand', art: 'osm' },
      beats: [
        say(M, 'In 2004 someone in London was annoyed: the national map cost money. So he drew his own.'),
        say(M, 'Now millions of people draw one free map. Open licence. You may copy. You must share.'),
        say(M, 'Funchal is in it. The Old Town stairs, drawn by people with sore legs.'),
        say(M, 'This is our game, by the way. The streets you walked here are their streets.'),
        say(M, 'Best map of the island, made for free by strangers. Terrible for my margins.'),
        say(M, 'I name it Mapsky. I fork it. Then it is central. This is the plan.'),
        say('BitBlitBoi', "You can't take it closed. Section 4.4. Share-alike. Remember?"),
        say(M, '...I read it four times since. I hate that it is good.'),
      ],
      builder: {
        text:
          'OpenStreetMap began in 2004 in the UK, partly because official map data was not ' +
          "free; its data is under the ODbL (share-alike) since 2012. SECsim's bay is built " +
          'from OSM.',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'THE TIMECHAIN IS A MAP OF MONEY', sub: '0 → now', art: 'timechain' },
      beats: [
        say(M, 'Bitcoin is a map. Not of land. Of which key can spend which coins, at which time.'),
        say(M, 'Block height is a coordinate of time. Block zero is the origin. Null Island of money.'),
        say(M, 'Every full node holds the whole map. Nobody serves tiles. Nobody can draw a trap street.'),
        say(M, 'Twenty thousand copies of the map, and nobody can add a fake town. Annoying.'),
        say('Jin', 'Your trap streets would get rejected by every node in the room.'),
        say(M, 'I know. I tried on testnet. They were very polite about it.'),
      ],
      builder: {
        text:
          'The Timechain records coins and the keys that may spend them, in order; block height ' +
          'marks time (genesis 2009-01-03); each full node checks every entry, so invalid ones ' +
          'are rejected. "Twenty thousand" is a joke round number, not a node count.',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'NOSTR: A MAP OF PEOPLE', sub: 'No centre', art: 'nostr' },
      beats: [
        say(M, 'I wanted all people on one map. wepeace People. Central, of course.'),
        say(M, 'Then BrainOrb showed me Nostr. Every person draws their own corner of the map.'),
        say(M, 'Your key is your name. Your follows are your roads. Relays are just places to post.'),
        say(M, 'If one relay bans you, you post elsewhere. The map is still yours.'),
        say(M, 'So: wepeace People signs every pin with my key. Then nobody can fake one.'),
        say('BitBlitBoi', 'Everyone signs their own. Anyone can check a pin without asking you.'),
        say(M, '...That is a bug in my business model.'),
        say('BrainOrb', "It's open. You can't invest. You can just use it."),
        say(M, 'I have a TAM of the planet and nothing to sell. I need to lie down.'),
        say('Franchovy', 'Lie down in the courtyard. I kept leftovers from Monday.'),
      ],
      builder: {
        text:
          'An identity is a key; each person signs their own notes and publishes whom they ' +
          'follow; notes go to relays the person picks, readers fetch from the relays a person ' +
          'names; no relay is the centre.',
        confidence: 'high',
      },
    },
    {
      screen: { title: 'SUMMARY', sub: 'Taxes · secrets · lawyers · tiles · free · money · people', art: 'summary' },
      beats: [
        say(M, 'Summary. Maps were taxes. Then secrets. Then lawyers. Then tiles with a meter running.'),
        say(M, 'Then a free map. Then a map of money nobody can fake. Then a map of people nobody owns.'),
        say(M, 'Conclusion: Mapsky. One central app for all of it.'),
        stage("(Long pause. Shadrach's laptop fan is the only sound.)"),
        say(M, 'Questions?'),
        // needs Gigi's release
        say('Gigi', 'Who is hosting the answer?'),
        say(M, '...Shadrach.'),
        say(M, 'You can keep the copies. All pins still need my signature.'),
        stage(GROUP_REMOVAL),
      ],
    },
  ],
  best: [
    say(M, "Every map is a bill. Some just don't show the total yet."),
    say(M, 'Twenty thousand copies of the map, and nobody can add a fake town. Annoying.'),
    say(M, 'As I was saying, centralised maps have no single point of failure.'),
  ],
};

/** Where a daily line belongs; most fire from systems that come later. */
export const TRIGGERS = [
  'cowork-enter',
  'decentralised',
  'toilet',
  'wifi-drop',
  'tt-rollcall',
  'tt-edge',
  'tt-win',
  'tt-lostball',
  'scooter-turn',
  'scooter-offroute',
  'scooter-tunnel',
  'scooter-steep',
  'mesh-first-node',
  'mesh-gm',
  'mesh-lurdes',
  'mesh-fortress',
  'outage-start',
  'outage-directions',
  'outage-local',
  'outage-end',
  'bbq-grill',
  'bbq-walk',
  'smalltalk',
  'waterfight',
  'bbq-friday',
] as const;
export type Trigger = (typeof TRIGGERS)[number];

/** One daily line; wired 'talk' plays through the NPC talk key this round, 'later' waits. */
export interface DailyLine {
  id: string;
  trigger: Trigger;
  text: string;
  /** Answer or stage direction (by null) after the line. */
  reaction?: { by: string | null; text: string };
  wired: 'talk' | 'later';
}

const line = (
  id: string,
  trigger: Trigger,
  text: string,
  wired: DailyLine['wired'],
  reaction?: DailyLine['reaction'],
): DailyLine => (reaction ? { id, trigger, text, wired, reaction } : { id, trigger, text, wired });

export const MAPSKY_LINES: readonly DailyLine[] = [
  line('d01', 'cowork-enter', 'Welcome to the cowork. 32.648591, -16.908912. I rounded. Sorry.', 'talk', {
    by: 'BitBlitBoi',
    text: 'He did not round.',
  }),
  line('d03', 'decentralised', 'Decentralised is fine. Every user decides alone, freely, to use my server.', 'talk', {
    by: null,
    // needs Gigi's release
    text: '(Gigi writes it on the quotes board at number one.)',
  }),
  line('d04', 'toilet', "Toilet? Second floor, 4.2 m north of the stairs. Or 'ahead'. Ahead is less precise.", 'talk', {
    by: null,
    text: '(He draws it on a napkin. To scale. With a north arrow.)',
  }),
  line('d05', 'wifi-drop', 'Wi-Fi down. Fine. I cached the planet. Zoom level one. Madeira is one pixel.', 'later', {
    by: null,
    text: '(One orange pixel. He zooms in. It stays one pixel.)',
  }),
  line('d08', 'tt-rollcall', 'I do not play table tennis. I model it. The ball is a point. The table is a small country.', 'talk', {
    by: null,
    text: '(He loses 11 to 0 and logs it as "survey complete".)',
  }),
  line('d09', 'tt-edge', 'Edge ball. Technically a border dispute. I accept the ruling of whoever holds the ball.', 'later', {
    by: 'Mapsky',
    text: 'Historically accurate.',
  }),
  line('d10', 'tt-win', 'Rematch on a Mercator table. Your side will look much bigger there. You will feel great.', 'later', {
    by: null,
    text: '(Your half is redrawn in chalk, twice as wide.)',
  }),
  line('d11', 'tt-lostball', 'Ball last seen at 0.42, 1.17. Nobody move. Davai, three of you point. I triangulate.', 'later', {
    by: null,
    text: '(He walks to where the lines cross. The ball is there.)',
  }),
  line('d12', 'scooter-turn', 'Left in 300 m. Not that left. The left on my map. My map is newer than the street.', 'later', {
    by: 'Mapsky',
    text: 'The street is behind schedule.',
  }),
  line('d13', 'scooter-offroute', 'You are off route. Recalculating. Recalculating. I do not like you. Recalculating.', 'later', {
    by: 'Mapsky',
    text: 'Thank you. Our relationship is restored.',
  }),
  line('d14', 'scooter-tunnel', 'Tunnel. No signal. I narrate from memory. Rock. Rock. Slightly wetter rock. Light.', 'later'),
  line('d15', 'scooter-steep', 'Gradient 28 percent. My router calls this street a wall. My router is being polite.', 'later', {
    by: null,
    text: '(He tags the street "brave".)',
  }),
  line('d16', 'mesh-first-node', 'No server? Then where does the data live? "Everywhere" is not an address.', 'later', {
    by: null,
    text: '(He notes the node to six decimals anyway.)',
  }),
  line('d17', 'mesh-gm', 'Someone said gm on my roof without asking my server. I feel robbed. Also: gm.', 'later', {
    by: null,
    text: '(He replies "gm", then checks whether anyone saw.)',
  }),
  line('d18', 'mesh-lurdes', 'Your network runs through a grandmother. Mine runs through one data centre. Hers has cake.', 'later', {
    by: null,
    text: '(Avó Lurdes gives him a second piece.)',
  }),
  line('d20', 'mesh-fortress', 'The cat is now infrastructure. Adding it as a point of interest. Category: landlord.', 'later', {
    by: null,
    text: "(The cat's icon is bigger than the fortress.)",
  }),
  line('d21', 'outage-start', 'Server down. No blue dot. I exist, but not in any format we support.', 'later', {
    by: null,
    text: '(The nearest node saw him last; you find him.)',
  }),
  line('d22', 'outage-directions', 'Near which church? Funchal has dozens. I need a node ID, not a feeling.', 'later', {
    by: null,
    text: '(Given a node ID, he walks off at once.)',
  }),
  line('d23', 'outage-local', 'A lady told me: uphill is Monte, downhill is the sea. A two-tile map. Nobody here gets lost.', 'talk'),
  line('d24', 'outage-end', 'Server is back. 41 minutes downtime. In which I knew exactly where I was. Unrelated.', 'talk', {
    by: 'BitBlitBoi',
    text: 'Very unrelated.',
  }),
  line('d25', 'bbq-grill', 'Grill grid twelve by eight. Every sausage has a tile ID. Nobody move tile 7-3.', 'later', {
    by: 'Franchovy',
    text: '(Turns 7-3.) Mapsky: "Unauthorised write. I will re-render."',
  }),
  line('d26', 'bbq-walk', "Today: 11.3 km, 640 m up. You will say 'nice walk'. I will say: GPX or it did not happen.", 'later', {
    by: null,
    text: '(A blurry photo: "low-resolution evidence".)',
  }),
  line('d28', 'smalltalk', 'How am I? Here. To six decimals. Otherwise good, thank you. And you, roughly where are you?', 'talk', {
    by: 'Franchovy',
    text: 'Emotionally? Near the grill.',
  }),
  line('d29', 'waterfight', 'Range seven metres. I mapped every dry zone on this beach. There is one. Behind Franchovy.', 'later', {
    by: null,
    text: '(Franchovy steps aside.)',
  }),
  line('d30', 'bbq-friday', "Demo Day question: 'What if your server dies?' Unfair. It only died four times. This week.", 'talk', {
    by: null,
    // needs Gigi's release
    text: '(Gigi raises a glass: "To uptime." Mapsky: "To the next four.")',
  }),
];

/** Mapsky's T pools, cycled by the NPC dialog; swapped by talk progress. */
export type PoolId = 'before' | 'afterPitch' | 'afterMoney';
export const MAPSKY_POOLS: Readonly<Record<PoolId, readonly string[]>> = {
  before: ['d01', 'd04', 'd03', 'd28'],
  afterPitch: ['d24', 'd23', 'd08', 'd04'],
  afterMoney: ['d30', 'd23', 'd03', 'd28'],
};

/** A reaction as its own T line: another speaker is named, Mapsky and stage directions not. */
export function reactionText(reaction: NonNullable<DailyLine['reaction']>): string {
  return reaction.by === null || reaction.by === M ? reaction.text : `${reaction.by}: ${reaction.text}`;
}

/** The T lines of a pool, in order: each line, then its reaction on the next press. */
export function poolLines(pool: PoolId): string[] {
  return MAPSKY_POOLS[pool].flatMap((id) => {
    const found = MAPSKY_LINES.find((item) => item.id === id);
    if (!found) throw new Error(`Unknown Mapsky line ${id}`);
    return found.reaction ? [found.text, reactionText(found.reaction)] : [found.text];
  });
}

/**
 * Mapsky in the cowork courtyard under the pergola, in the aisle east of the long tables, clear
 * of the lamp beam so his T bubble stays readable from the hacker corner,
 * facing the Demo Day screen (coworkTech.ts). The Meshy figure (assets/models/story/) wears a
 * maroon bomber jacket. No tint (it would multiply the skin too).
 */
export const MAPSKY_NPC: NpcDef = {
  id: 'mapsky',
  name: 'Mapsky',
  model: `${STORY_DIR}mapsky.glb`,
  heightM: 1.79,
  x: 161.5,
  z: 739.4,
  facing: -Math.PI / 2,
  lines: poolLines('before'),
};
