# Soundtrack lore: Zazawowow on WEB5 FM

> **In the repo (2026-12-10).** A design reading of Zazawowow's songs in our own words: never
> lyrics, and not canon until Felix answers §6. `CLAUDE.md` wins where they differ. Copied from
> the lore run's scratchpad; the files it names there (`radio-plan.json`, `radio-review.json`,
> `verdict-trace.json`, the notes, `lore/tools/`) stay out of the repo. The build differs from
> §5.1 in two points: `tools/assets/music.json` holds each track's screen, weeks and night (the
> one source, written into the game's data), the rules sit in `apps/web/src/audio/radio.data.ts`,
> and no plan file reaches the client; every ride opens with the theme instead of playing on
> where the last ride paused. The [BUILT] notes of §0 and §5.1 predate the rotation. On copying,
> the first clause of the 110 card was reworded and the target path corrected.

Draft 2026-12-09, revised 2026-12-10, for `docs/SOUNDTRACK-LORE.md`. Built from 28 song
notes; one pass wrote each note, and a second checked it against the transcript and re-read the
doubtful spots in fresh machine passes (verdict trail: §6 and `verdict-trace.json`). `CLAUDE.md`
wins over this file.
Tags as in `docs/STORY-BIBLE.md`: **[DECIDED]** Felix said it, **[BUILT]** in the game today,
everything else is a **[PROPOSAL]**. **SECRET** marks what the story bible marks INTERNAL: week 6
and the China device (the W5 parcel and its question). Nothing SECRET goes into player text,
client strings or asset names.

## 0 What this is

- **Soundtrack [DECIDED, Felix 2026-12-09].** Every song by Zazawowow (Zaza, an SEC alumnus) on
  Wavlake is the game's soundtrack: 28 tracks in 27 releases, 2025-03-26 to 2026-12-07, 1 h 40
  min in all. Channel: https://wavlake.com/c/id/6a9685d55e6c470dd904f4951d63fe45. *The Antonym*
  holds two tracks; every other release holds one.
- **Theme [DECIDED, Felix 2026-11-26].** WEBFIVEFOURTHREETWOONE (album *WEBFIVE*, 2026-03-27,
  4:09), in the game with Zaza's consent. [BUILT] It scores the intro, plays quietly under the
  pause menu and is the only track on the scooter radio WEB5 FM today
  (`apps/web/src/audio/theme.data.ts`, `apps/web/src/audio/radio.ts`).
- **Consent [DECIDED, Felix 2026-12-10, relaying Zaza: "opensource everything zazawowow"].**
  Zaza's yes covers the whole catalogue, all 28 tracks: streams, local fallback copies, credits
  and DJ mentions. It is the artist's yes for this game, not a licence we pass on, so the credits
  name no licence of our own for the songs. A cut or edit of a track still needs its own yes.
- **1:1 from Wavlake [DECIDED].** Every track streams from Wavlake through the OP3 counter, so
  each play counts for the artist; a restart counts as a new play [BUILT for the theme]. We never
  cut, edit, remix or re-record a track. Local copies in the gitignored `assets-incoming/wavlake/`
  are only the fallback: never committed, never counted as plays.
- **Credit [DECIDED].** Zazawowow, with the track's own Wavlake page, and no licence of ours for
  the songs (see Consent). [BUILT for the theme] The radio chip shows title and artist and a
  "Listen and support on Wavlake" link. Value for value, no affiliate.
- **Lyrics as lore [DECIDED, Felix 2026-12-09: "building web 5"].** The songs' themes and pictures
  feed the story. This file keeps themes, pictures, stances and structure in our own words. It
  never keeps lyrics: no line, no half-line, no run of five words from a transcript, no rhyme
  pair, no paraphrase that follows a verse. Titles and names may be named. Game text and DJ lines
  follow the same rule.
- **Real people [DECIDED, Felix 2026-12-09].** People from outside appear in game text only
  through their own material taken over 1:1. Nothing is invented; no hate is taken over. The
  songs are Zaza's own work and play as they are. This file says which real people a song names
  and how (praise, neutral, satire, attack) and adds nothing about them. No hook puts words or
  deeds on a real person. Roster figures (Street of SEC) may carry hooks as game characters, each
  invented line with their release; Gigi speaks only from his own talk.
- **Sources.** Machine transcripts (whisper small.en over the music, run locally) and one JSON
  note per song live only in the working scratchpad (`zaza/transcripts/<slug>.srt`,
  `zaza/lore/notes/<slug>.json`). They are never committed and never shown in full. Words over a
  beat get misheard: "about 1:02" points into a transcript, and doubtful readings are marked as
  such. A human ear settles the open points in §6.
- **Check.** This file, `radio-plan.json`, `radio-review.json`, `verdict-trace.json` and the 28
  notes pass `ngram_check.py`: no run of five or of four words shared with a transcript (titles
  exempt). A line-tracking check (`lore/tools/track_check.py --gate`) matches each clause of a card
  or note to the transcript cue that shares the most content words (light stemming, a final e
  dropped too, so write and writing match) and fails a field on a chain of four clauses, each
  sharing two content words with its cue, whose cues rise in song order, or on one clause that
  shares three content words with one cue. Each note list counts twice, item by item and joined into
  one field, so the order of its items is tested too. Every card and note of the 28 songs passes.
  The tool misses paraphrase that swaps every word, and the first revision's eye check started from
  its suspects; the second review found summaries that still followed songs line by line. So every
  note and card summary was then read beside its transcript: those of 19 songs were rewritten as
  stance (what the song argues, whom it blames), with any picture left out of the song's order, and
  the lists that the joined check or the eye check found in song order were reordered. Four fields
  keep a chain of three, each read by eye and kept: the names in the EP and Follow The Thread flags,
  and game hooks in Chaos Reigns and Neo-Morality that reuse one picture or term each. Other motif
  and theme lists may still sample a song's pictures in loose order; the review accepts those spread
  across a song. Both gates see only whisper's words. Where a field uses the word a human ear hears
  in its place (a homophone, a misspelt name, a compound whisper splits) or a form the stemmer does
  not join (irregular forms such as buy and bought, doubled letters such as stop and stopping), they
  miss the match, so a field built on a corrected hearing needs an eye check. The third review found
  a Saylor motif that restated a line through a homophone. So every hearing the notes correct was
  put back into its cue in memory and the gate rerun, and a sound-alike rerun (one-edit and
  sound-key matches, two words run together) was read by eye: fields in six more songs restated a
  line or half-line that way and now state the stance or are dropped, and EP's list of names no
  longer runs in song order (§6 #14); the other sound-alike matches were chance. Run both gates
  again after any edit to a card or note.
- **Moving to the repo.** Only this file and the runtime plan `radio-plan.json` (next to the
  station code) move. Everything else stays in the scratchpad: `radio-review.json` (INTERNAL),
  the notes, `verdict-trace.json`, the tools, the transcripts and `lore/tmp`, which holds audio
  excerpts, machine-lyric SRTs and a counting script that fails the n-gram gate; purge `lore/tmp`
  before any move. Before the move, run `check_plan.py` with the notes and this file, run
  `track_check.py --gate`, and open the two naddr pages (The Path, Proof of Fear; §5.1) once by
  hand. Audio never enters the repo.

Scales used in §4 and §5:

| Scale | Values |
| --- | --- |
| explicit | none · mild (a swear or two) · strong (swearing throughout, or sexual content). The Wavlake feed marks all 28 tracks explicit=false; this column is ours. |
| hate | none · borderline (an insult with a sexual or slur history aimed at opponents, mocking a named person's body) · hate (attacking people for who they are, slurs, dehumanising words for a group, wishing or calling for violence or death on people). Swearing, anger at states, banks and politicians as roles, and satire of what people do or sell are not hate by themselves. |
| violence | none · imagery (metaphor, struggle, death as a theme) · call (urging harm) |
| radio | on-air · hold (hate or a call to violence) · ask-felix (borderline, or unsure) |

## 1 The red thread in the songs

One claim runs through all 28 songs: power sits with whoever holds the key, the ledger, the map
or the tower. So hold your own, check the work, and build what no single hand can switch off.
That is the game's red thread, money apart from the state, sung by a member of the cohort.

**Three stretches of the catalogue.**

| Stretch | Songs | What it adds |
| --- | --- | --- |
| 2025: the coin as a stance | Death is a Gift, Gov cucks, Decentrealise, Neo-Morality, Hootcoiner, Fuck the Fucking Fuckers (Inspired by Chiefmonkey), Architects of Tomorrow, Stacks or Shackles, It's the only way through, All The Leaves Are Brown | Money first: a node of your own as an ethic, builders over buyers, rage at bailouts and at Bitcoiners who pick a party, the scene's own quarrels |
| Winter 2025-26: practice | Sound Money, SMRI, Max Says Build, Winning is Invisible (Shadrap), Chaos Reigns, Caveat Emptor | Live what you preach, pay for your builders' defence, build parallel systems, win quietly in many small places |
| 2026: fights, then web5 | 110, Suitcoiners, Follow The Thread, EP; then WEBFIVEFOURTHREETWOONE, Plug In Mesh UP, Who's Garden?, GOD IS DECENTRALIZED, The New Tower, Michael Michael Saylor, The Path, Proof of Fear | The scene's governance fights and exposés (all four waiting, §5.3), then the web5 cycle: from money to identity, mesh and proof |

**The voyage in the songs.** Legs as in `docs/STORY-BIBLE.md` §2.

| Leg | Who holds the power | What the songs say | Songs |
| --- | --- | --- | --- |
| Port (intro) | The treasury holds your time | Clock time, debt and the working week are cages | The Path, Architects of Tomorrow; pictures from Death is a Gift and All The Leaves Are Brown |
| W1 Money | The treasury prints and keeps the only ledger | A node of your own as a duty; money out of the state's reach (in the game: the bank desk's master key fits no box); a hard line on supply; show the work | Neo-Morality, Chaos Reigns, Proof of Fear, It's the only way through, Stacks or Shackles |
| W2 Voices and maps | One board, one map server | No gatekeeper owns your name; whose garden is this board? | Decentrealise, Who's Garden?, The New Tower, Sound Money |
| W3 Tools | One store holds your keys | Convenience is the bait; build small, without asking | Sound Money, Max Says Build, Who's Garden?, Hootcoiner |
| W4 Network | One tower, one cable | No tower in the middle; many small nodes | Plug In Mesh UP, The New Tower, Winning is Invisible (Shadrap), WEBFIVEFOURTHREETWOONE |
| W5 Address | One registry | What survives the unplug; proof before trust (SECRET: never trust a box you cannot check) | Proof of Fear, Winning is Invisible (Shadrap), The Path |
| W6 SECRET | Nobody | A net no single hand can switch off; many small lights | WEBFIVEFOURTHREETWOONE, The New Tower, Decentrealise |

**Building web5.** Three songs sing web5 by name: WEBFIVEFOURTHREETWOONE, Architects of
Tomorrow and Who's Garden? (transcript count). In Zaza's catalogue web5 means: people own the
machine, the code and the identity; Bitcoin is the payment rail; radios, miners and home nodes
carry the traffic; no office can turn it off. The cohort's in-joke has an anthem by one of its
own. Our text keeps the house spelling "web5".

**Recurring pictures.**

| Picture | Songs | Where it lands in the game |
| --- | --- | --- |
| A walled garden against one you tend yourself | Decentrealise, WEBFIVEFOURTHREETWOONE, Who's Garden?, GOD IS DECENTRALIZED | GreyBoard and the Grey App Store as enclosures; Madeira, the garden island; the levada path outside the bank's park |
| One tower or fortress against many small nodes | Decentrealise, Winning is Invisible (Shadrap), The New Tower, Plug In Mesh UP | EfficiencyNet's grey tower; the São Tiago fort that carries the crew's antenna; many small lights (W6, SECRET) |
| Puppets on strings | Architects of Tomorrow, Caveat Emptor, Suitcoiners, the held Chiefmonkey track | the grey office colleagues on grey threads; the sealed note snips one |
| A key in someone else's pocket | Neo-Morality, Proof of Fear, GOD IS DECENTRALIZED, The New Tower, Michael Michael Saylor | the seal stone and "Never lend the stone"; the bank's key recovery desk |
| A record everyone can check | Neo-Morality, It's the only way through, Stacks or Shackles, The Path, Proof of Fear | the lock-in's LEDGER wall; the crew's log with no eraser |
| A countdown from five to one | WEBFIVEFOURTHREETWOONE, Plug In Mesh UP | the weeks as a countdown (§3.1) |
| Face scans, the mark, state digital money | WEBFIVEFOURTHREETWOONE, Plug In Mesh UP, Who's Garden?, GOD IS DECENTRALIZED, The New Tower | the old empire's next offer; a sealed card that shows one fact and nothing more |
| Cloned voices and fakes, answered by signatures | WEBFIVEFOURTHREETWOONE, Plug In Mesh UP, Who's Garden?, GOD IS DECENTRALIZED | the W1 forged notices and the W2 fake cancellations: only the seal counts |
| Relays, radios and home nodes | The Path, Decentrealise, It's the only way through, WEBFIVEFOURTHREETWOONE, Plug In Mesh UP, Who's Garden?, Winning is Invisible (Shadrap) | First Light, the masthead node, Avó Lurdes's balcony |
| Fear and hype sold as products | Proof of Fear, Caveat Emptor, Hootcoiner | the bank's fear insurance; PonchaCoin |
| Price against purpose | Gov cucks, Hootcoiner, SMRI, Winning is Invisible (Shadrap), Sound Money, Michael Michael Saylor | sats buy ship parts, never a rank |
| Chains and cages | The Path, Death is a Gift, Decentrealise, Max Says Build, Gov cucks, WEBFIVEFOURTHREETWOONE | the grey office; the dark-history rule below |

**Recurring figures.** Every game version is invented; no trait points at a real person.

| Figure in the songs | Songs | In the game |
| --- | --- | --- |
| The suit who sells Bitcoin as a product | Hootcoiner, Gov cucks, Michael Michael Saylor | a grey gentleman at an ordinary Banco de Fiat desk selling generic bank paper: certificates and custody receipts (§3.3; §6 #15). Suitcoiners lends it nothing: its suits are insiders with hidden ties, and it attacks Adam Back |
| The hype promoter | Hootcoiner, Caveat Emptor, Gov cucks, 110 | the PonchaCoin promoter |
| The builder | Architects of Tomorrow, Max Says Build, Hootcoiner, Plug In Mesh UP, Who's Garden? | the crew |
| Node runners as a crowd | Neo-Morality, Stacks or Shackles, It's the only way through, 110, EP | the cohort, each counting their own copy |
| Watchers and skimmers | Winning is Invisible (Shadrap), GOD IS DECENTRALIZED, The New Tower, Proof of Fear | the grey gentlemen: habits, not people; the bowler hat left behind, "Unclaimed." |
| The landlord and the king | WEBFIVEFOURTHREETWOONE, Who's Garden?, The New Tower | the Time-Savings Bank, the old empire's treasury |
| The self-ironic Bitcoiner | Sound Money, Gov cucks, Hootcoiner | the cohort laughing at itself |
| The preacher voice | Caveat Emptor, Decentrealise, GOD IS DECENTRALIZED, The New Tower | none: a voice of the songs, never a game figure (no jokes on religion) |

**Where the game does not follow the songs.**

- **Named people.** Gov cucks, 110, Suitcoiners, Follow The Thread, EP and Michael Michael Saylor
  attack named real people. The songs play as Zaza made them, once cleared; game text takes over
  none of it. A song never plays in a scene where a person it attacks appears as a cameo.
- **Live disputes.** Core against Knots, BIP-110, the contested 2025 merge: the game teaches the
  principle (every node checks the rules itself) and takes no side.
- **Positions past the red thread.** Cities with no taxes at all (Chaos Reigns), mockery of masks
  and pandemic measures (Caveat Emptor), creeds (GOD IS DECENTRALIZED, The New Tower, Death is a
  Gift): music only, never a game claim, never a joke.
- **Words.** The songs use two words our text never writes. Blockchain: It's the only way through
  (about 0:37), 110 (about 0:20), Suitcoiners (about 0:35 and 1:52) and Follow The Thread (about
  2:05). Crypto as a noun: Caveat Emptor (about 0:45, 1:29 and 2:13, its chorus) and EP (about
  0:28); Max Says Build says cryptocurrencies (about 0:15). Cryptography and cryptographic in
  other songs mean the maths and are fine. Our text keeps Timechain and Bitcoin. Below this
  bullet the cards say "the b-word"; text that could ship (DJ lines, the runtime plan) never
  writes either word.
- **Servitude pictures.** The Path and Gov cucks use wage slavery as a metaphor; the theme has a
  plantation picture and an indenture picture for digital control. Madeira's sugar boom used
  enslaved workers (story bible H3). These songs never play over the notebook sentence on that
  history, and the pictures are never a joke. [PROPOSAL] The notebook page with that sentence
  plays no music, the pause-menu theme included.
- **Dreams against today.** Sats per hop (Plug In Mesh UP, Who's Garden?), miners as network hubs
  and Bitcoin carrying the net (the theme) are the songs' dream. The Builder notebook names the
  real state of Meshtastic and FIPS.
- **Violence.** Struggle pictures stay in the songs. The game harms no one: the grey tower goes
  dark, it never falls.

## 2 The voyage

[BUILT] Music plays in three places today: the intro score, quietly under the pause menu, and
WEB5 FM while the player rides the scooter. On foot there is no music. Every placement below is a
[PROPOSAL]: a ride before or after the moment, a short sting if Felix wants stings, or a
**picture**: the scene borrows an idea in our own words and the track does not play. Weekly
rotations are in §5.

### Intro: the grey office to the flight

| Moment | Song | Why |
| --- | --- | --- |
| The whole intro | WEBFIVEFOURTHREETWOONE [BUILT] | Its countdown from the banks' web to web5 is the player's leap out of Branch 384 |
| Grey office: the colleagues hang on grey threads only the player sees; the sealed note snips one | Architects of Tomorrow (picture) | Puppet strings cut by builders |
| The office wall clock drawn as bars | Death is a Gift (picture; the track waits) | Clock time as a cage: Momo's time thieves |
| The office window, wet winter and brown leaves; then colour spreads from the orange suitcase in the bridge | All The Leaves Are Brown (picture; the track waits) | A grey fiat day against a warm dream |
| The player is an entry in the bank's book | The Path (picture) | Turns round in W1: a name in a ledger everyone checks |

The intro owns its music [BUILT: the radio is silent during cinematics]; no other track plays in it.

### W1 · Bitcoin and keys · captain Gigi

| When | Moment | Song | Why |
| --- | --- | --- | --- |
| Mon 09:00 | Gigi's kick-off talk | no track | His own recorded voice carries it |
| Mon, after the talk | Builder notebook glossary | It's the only way through | An alphabet of the words week 1 explains |
| Mon 16:30 | The Walk to Câmara de Lobos, the bell for the cruise herd | Hootcoiner, if the Walk's kick scooters count as riding | Buying a souvenir shirt is not joining a crew |
| Mon 17:30 | Barbecue: Qiao Lan's figure-eight toast | Chaos Reigns | A hard line: the rope ends here |
| Tue, Wed | The heist rides by scooter (the bank leg on Thursday is a taxi ride) | W1 rotation (§5.2) | |
| Wed 06:00 | Who called practice? | Proof of Fear | A claim without proof is the forged notice |
| Thu | The bank stop, ticket 9999 | no track in the scene; pictures: the bailout bell (from the held Chiefmonkey track), paper coins (§3.3) | The treasury rescues itself, never you |
| Thu | The first scooter ride after the bank | Neo-Morality | After ticket 9999: your own node hands out no queue tickets |
| Fri 08:30 | The lock-in opens | Max Says Build, on the morning ride | The talking is done |
| Fri | Brew; the reward is the node | Neo-Morality | Running a node as the moral act |
| Fri 14:00 | Demo Day walk-on | Architects of Tomorrow | A builders' anthem for the first shipped demo |
| Fri | Demo Day result card | Hootcoiner | Shipped, not bought |
| Fri 18:30 | Courtyard barbecue, the common chest (§3.4) | SMRI | Pay for what you preach |
| Fri night | Ride home | The Path | Its white-paper verse names the week's ideas |
| Christmas demo | The W1 demo's end card | Max Says Build | The cohort's motto: go and build |

### W2 · Nostr · captain Pablo

| When | Moment | Song | Why |
| --- | --- | --- | --- |
| Mon | Walk to the Lido rocks, water fight | W2 rotation | |
| Tue | Mapsky's pitch and talk | no track | Talks carry their own voices |
| Tue, ride after the talk | His server died; the map lives on in the crew's copies | The New Tower | One map on one server is a small Babel; the joke hits the centralising, never him |
| Tue, after his exit | Ride | The Path | Nobody else draws your route |
| Wed | The Lido ban; the ride to the boards the flatmates read | Decentrealise, Who's Garden? | No gatekeeper takes your name; whose garden is this board? |
| Any day | GreyBoard's offer | Sound Money | Preaching freedom on a board someone else owns |
| Any day | A like against a zap | SMRI | Applause is free; a zap is paid |
| Thu | Sneakernet | no track (on foot) | |
| Fri night | The poncha side offer | no track; picture from the theme | The bar wants a passport; a sealed card shows only "over 18" |
| Night | The night relay with the week's cryptic message | night rotation (§5.2) | |
| Cameo | The planned Saylor sign at the Lido table | never Michael Michael Saylor or Gov cucks | A song that attacks a person never plays in that person's cameo scene |

### W3 · Napplets · captain sandwich

| When | Moment | Song | Why |
| --- | --- | --- | --- |
| Mon | One job each, four grill stations | W3 rotation | |
| Tue | The PonchaCoin promoter at the Market Hall | Hootcoiner (Caveat Emptor only if cleared) | Token hype, on an invented coin |
| Wed | May I hold your key? (the Grey App Store) | Who's Garden?, Sound Money | A walled garden; convenience is the bait |
| Wed | R5 Galley Upgrade: the crew's order list as a small tool | Max Says Build | Small tools built without asking a store (napplet wording only after the live spec read) |
| Fri 08:00 | Bail-in | no track in the scene; the ride away plays the W3 rotation | The bank trims everyone's money; the sats on the phone still pay |
| Fri | Demo Day: the order list takes orders while every card is dead | Hootcoiner | Making something others use |

### W4 · Mesh · captain Honeybadger

| When | Moment | Song | Why |
| --- | --- | --- | --- |
| Mon | Walk to the wind cliff, the first survey from above | Decentrealise | Skies without walls |
| Mon | Barbecue: Qiao Lan's netting knot | Architects of Tomorrow; Stacks or Shackles ("Knots, not nodes") | A builders' anthem while the crew ties a net with no centre thread; the faction gag |
| Tue | Grandma is three hops ahead | The New Tower (picture, §3.5) | One smooth voice against the lane's relay |
| Tue to Thu | First Light delivery rides | Plug In Mesh UP; The Path; Winning is Invisible (Shadrap) | Radios joining until the net grows; a win nobody notices |
| Tue to Thu | The fourth place joins the Bay channel | WEBFIVEFOURTHREETWOONE chorus, only if Felix wants stings | The theme's mesh verse comes true on the bay |
| Wed | Masthead node (R6) | Plug In Mesh UP | A wave nobody can board or seize |
| Thu | EfficiencyNet's scheduled maintenance | The New Tower | The grey tower goes dark |
| Fri | Let the signal out: the cook's reply from a peak with no phone signal | Who's Garden? | A camp meshed with no coverage |
| Any day | Honeybadger's engine room | Neo-Morality | Node keeping as a duty |
| Thu night | The weed side mission | no track | No song with drug content near a party mission |

### W5 · FIPS · captain Johnatan

| When | Moment | Song | Why |
| --- | --- | --- | --- |
| Mon | Walk to Berth 7, the deck hose | W5 rotation | |
| Wed | Bench Day | Proof of Fear | Two runs, minimum: does it repeat? |
| Wed late | SECRET: the parcel | Proof of Fear | SECRET: do we trust a box we cannot read? |
| Thu, Fri | Unplug the internet | The Path; Winning is Invisible (Shadrap) | A village network; what still runs |
| Fri | Demo Day result stamp | the word "Decentrealise" as a stamp, credited to the song | For a demo that runs with the internet unplugged |
| Fri night | Ride home through the unplugged town | GOD IS DECENTRALIZED, only if cleared | Unplugging and off-grid pictures |
| Any day | The first long voyage | WEB5 FM from the ship's mast (a built DJ line already claims it) | |
| Fri night | The LSD side mission | no track; never Death is a Gift | |

No DJ line ties a mesh song to FIPS; the game never shows FIPS over radio (`CLAUDE.md`).

### W6 · SECRET

| Moment | Song | Why |
| --- | --- | --- |
| Check the box | Proof of Fear | Decrypt and verify, then trust |
| The last offer, one central uplink, turned down | The New Tower | One tower refused, many lights chosen |
| The balloon release | WEBFIVEFOURTHREETWOONE, its closing chorus (story bible §7 already ends the demo on the theme); Decentrealise; Winning is Invisible (Shadrap) | A net no single hand can switch off; open skies; many small sovereigns |
| The quiet night on Pico do Arieiro (side) | Death is a Gift, only if cleared | Oneness under the stars; no lesson |
| The captain's card, the last barbecue | The Path | Pupil, then teacher |
| End credits | WEBFIVEFOURTHREETWOONE in full; Architects of Tomorrow | The voyage closes on the song it began with |

Nothing of this table goes into player text, client strings or asset names. The songs name no
submarine, balloon or device, so they spoil nothing when they play in earlier weeks.

## 3 Lore threads and story hooks

Ten threads, picked for fun first, then for the red thread and the pirate lore. All
[PROPOSAL]. Targets are invented: the Time-Savings Bank, Banco de Fiat, GreyBoard, EfficiencyNet,
PonchaCoin. A held or waiting song lends a picture only; its track never plays in the scene. Lines
for roster figures need that person's release (story bible §4). More hooks per song sit in the
notes.

### 3.1 The countdown is the voyage

- **Songs:** WEBFIVEFOURTHREETWOONE, Plug In Mesh UP.
- **Hook:** the theme counts the web down to web5, and the five weeks count with it: five is W1
  (keys), four W2 (your name), three W3 (small tools), two W4 (the mesh), one W5 (reach people by
  who they are). The WEB5 FM DJ counts down on the first ride of every week.
- **Red thread:** from a web the banks own to one nobody owns.
- **Pirate lore:** the voyage legs on the week title cards.
- **Guard:** what follows "one" is SECRET; player text stops at one. The hint of a launch is the
  theme's own.

### 3.2 Fear insurance

- **Songs:** Proof of Fear; a picture from Caveat Emptor.
- **Hook:** a WEB5 FM parody ad: the Time-Savings Bank warns that keys may soon be broken and, in
  the same breath, sells a protected savings plan. A new zine line can call it the fear
  subscription. On Bench Day BitBlitBoi asks the "2.6 Mbps!" poster his only question: does it
  repeat?
- **Red thread:** the state's bank sells the cure for a panic it started.
- **Pirate lore:** the tax collectors now sell insurance against the storm they brewed.
- **Guard:** invented bank; no health or pandemic jokes.

### 3.3 A map is not the treasure

- **Songs:** Hootcoiner; pictures from Michael Michael Saylor and Gov cucks (both wait for Felix).
- **Hook:** an ordinary Banco de Fiat desk sells generic bank paper: certificates for coins in its
  vault and custody receipts. The player asks to see the coins and gets an appointment form:
  three to five business days. The seal stone beats the certificate.
- **Red thread:** a claim on coins is not coins; custody is the treasury's oldest trick.
- **Pirate lore:** a treasure map is not the treasure.
- **Guard:** grey gentlemen only; no orange paint, costume, product, phrase or trait that could
  stand for a real person or a real company. Because two of its sources attack Saylor, planned as
  a respectful W2 cameo, the desk waits for Felix (§6 #15). Suitcoiners lends it nothing (4.18),
  so no song that attacks Adam Back, a proposed W1 cameo, feeds the desk.

### 3.4 The common chest

- **Songs:** SMRI, Who's Garden?.
- **Hook:** the crew keeps a chest of sats for any member who gets into trouble for building
  tools. Anyone can see it, no bank can freeze it, and it has four locks: any three officers'
  keys open it. Avó Lurdes and three neighbours run their savings tin the same way. LGTM pledges a
  fortune on the barbecue board and pays nothing: a pledge is talk, a zap is a paid fact.
- **Red thread:** money no state can stop lets a crew stand by its builders.
- **Pirate lore:** the common chest under the crew's articles.
- **Guard:** no claim about the real case behind SMRI.

### 3.5 One tower, one voice

- **Songs:** The New Tower, Winning is Invisible (Shadrap), Decentrealise.
- **Hook:** EfficiencyNet's grey tower speaks in one smooth voice. When Thursday's maintenance
  takes it down, its emergency broadcast comes out as gibberish, while Avó Lurdes's balcony relay
  delivers the headcount word for word.
- **Red thread:** nobody owns the middle of the net.
- **Pirate lore:** the fort's irony: the wall built to keep pirates out carries the crew's
  antenna, one small node among many.
- **Guard:** the tower goes dark, it never falls; the Babel frame stays music, no jokes on
  religion.

### 3.6 Sealed, or it never happened

- **Songs:** Plug In Mesh UP, Who's Garden?, Proof of Fear.
- **Hook:** on the W1 06:00 morning LGTM leaves a voice message that sounds exactly like a
  flatmate, next to the forged notice. In W2 a flood of AI-made "Barbecue cancelled" notes hits
  the boards. Only the seal counts: a voice can be copied, a seal fits only its owner's words.
- **Red thread:** a name no office issues and no forger can copy.
- **Pirate lore:** a letter of marque, signed by nobody but you.
- **Guard:** voice-clone scams have real victims; the joke is LGTM, never a victim.

### 3.7 Same hats, rotating captain

- **Songs:** The New Tower; the pattern from Follow The Thread (waits for Felix).
- **Hook:** GreyBoard's "independent" board meets. Three grey gentlemen swap bowler hats between
  votes and approve themselves. The crew hands the captaincy on every Friday, with the key ring.
- **Red thread:** power that rotates is hard to capture.
- **Pirate lore:** no captain owns the street (canon).
- **Guard:** invented board; nothing of the song's real dispute or its named people.

### 3.8 House rules, many copies

- **Songs:** Stacks or Shackles, It's the only way through, Neo-Morality; a picture from 110
  (waits for Felix).
- **Hook:** Qiao Lan calls out "knots" while teaching the netting knot, and two tables stand up,
  ready to argue about block space; she meant rope. LGTM "improves" one page of the crew's log,
  forks it and ends up alone on his copy. Each relay and node picks what it passes on; what
  counts as valid is everyone's rule.
- **Red thread:** no single power writes the rule book; every node checks it.
- **Pirate lore:** every sailor keeps a copy of the articles; two ships share one log up to the
  parting.
- **Guard:** the game takes no side in the real data dispute.

### 3.9 Shares by work

- **Songs:** Hootcoiner, Max Says Build, Winning is Invisible (Shadrap); a picture from Gov cucks.
- **Hook:** nobody buys into Zarco's Drift: the repairs R1 to R7 make the player crew. Sats buy
  ship parts, never a rank. An owl patch marks whoever shipped on Friday, and LGTM paints one on
  the bilge pump. The weekly result card ranks a week where nothing broke and nobody noticed as
  the best.
- **Red thread:** belonging comes from doing, not from a purchase a bank approved.
- **Pirate lore:** shares earned by work on the ship.
- **Guard:** the tourists' "I own Bitcoin" shirt is a behaviour cliché; PonchaCoin stays
  invented.

### 3.10 The drift and the path

- **Songs:** The Path, Architects of Tomorrow; a picture from All The Leaves Are Brown.
- **Hook:** the player's own Zarco Drift has the song's shape: a desk, a debt, a paper, a drift.
  In the grey office the colleagues hang on grey threads and the sealed note snips one. In W1 the
  seal turns the player from an entry in the bank's book into a name in a ledger everyone checks;
  in W6 (SECRET) the player teaches the crew back as captain.
- **Red thread:** the treasury keeps the only ledger; the crew keeps many copies.
- **Pirate lore:** the Zarco Drift, blown off course into a holy harbour.
- **Guard:** only the player's drift follows the song. Every crew member's drift story stays
  theirs to write; Gigi's comes only from his own talk.

**Also in the notes:** the Grey Garden (Who's Garden?; check the levada's water history first),
unsound bingo (Sound Money; invented stand-ins for brands), spam that pays its way and a card
that proves only your age (the theme), the smart meter that reads zero (Winning is Invisible),
the foil drawer (GOD IS DECENTRALIZED; works without the track), the lunchbox node (Who's
Garden?), Grey Ventures (Chaos Reigns), the bailout bell (picture from the held Chiefmonkey
track).

## 4 Song cards

Release order. Length from the Wavlake feed. Names list who a song names and how; nothing is
added about them.

### 4.1 Death is a Gift

[Wavlake](https://wavlake.com/track/1d53443a-d53a-42c2-833e-f3045544c1c3) · *The Antonym* · 2025-03-26 · 4:13

- **Summary:** a slow, earnest meditation. Its stance: death is a gift and a homecoming, and a
  worldview that counts only what can be measured is too narrow. It longs to leave clock time behind
  and leans on cosmic oneness and psychedelic insight.
- **Themes:** death as release; time as a cage; oneness; psychedelic insight; against scientific
  absolutism; meaning beyond machines.
- **Motifs:** the cosmos looking at itself; the last day at the end of the road; the body as a
  living instrument; time as bars.
- **Fits:** night rides only, after Felix's yes; picture for the grey office clock; W6 SECRET: the
  quiet night on Pico do Arieiro.
- **Flags:** explicit mild (one f-word, about 0:51) · hate none (the insult the first pass heard
  at about 2:28 is "ubiquitous" in every re-read) · violence imagery (death as the subject; a
  farewell to listeners about 1:54; a first verse found only in re-reads turns down a doctor,
  machine reading) · names none. It spells out three tryptamine names (about 2:10 to 2:21).
- **Radio:** **ask-felix**. It can be heard as a wish to die, and it praises psychedelics by name.
  Listen: 0:00 to 0:51, 1:54 to 1:59. If cleared: night rides only, never on the night of a party
  mission.

### 4.2 Gov cucks

[Wavlake](https://wavlake.com/track/45605702-c86c-405e-8566-33cc531ece6b) · *The Antonym* · 2025-03-26 · 3:33

- **Summary:** a furious, crude attack with one stance: Bitcoin is for defiance, not a bet on price.
  It turns on fans of price prophets, leverage gamblers and Bitcoiners who pick a party, counts the
  singer among the guilty, and a spoken outro dates itself by block height.
- **Themes:** freedom over price; partisanship as a trap; leverage and NGU culture; cypherpunk
  roots; self-criticism.
- **Motifs:** two presidents as one show; a seven-figure price prophecy; an idol of the scene; a
  block height as the date.
- **Fits:** if cleared, late-night rides only. Pictures: Qiao Lan's log carries the block height
  beside the date; two grey ballots that both lead to one treasury.
- **Flags:** explicit strong · hate borderline, stacked: the title word is an insult with a
  sexual history aimed at opponents and would sit on the radio chip; about 0:55 a sexuality word
  used as a put-down (20 of 20 machine passes, needs a human ear); about 1:15 to 1:24 a named
  man's age and frailty mocked plus a sexual insult; about 0:10 a crude jab at a rival token's
  users; a word at about 2:07 is doubtful and carries no verdict · violence imagery (struggle
  aimed at systems) · names: Trump, Obama, Samson (first name only) (satire); Satoshi, Hayek
  (praise); Michael Saylor (attack; likely named again about 1:04). The outro uses wage slavery
  as a metaphor (about 2:38): dark-history rule.
- **Radio:** **ask-felix**, expected hold. Hold if the word at about 0:55 is as heard. Listen:
  0:50 to 1:00, 1:04 to 1:25, 2:05 to 2:10.

### 4.3 Decentrealise

[Wavlake](https://wavlake.com/track/115cb03e-f81f-427b-8ab8-a9e97b85024c) · *Decentrealise* · 2025-06-10 · 2:57

- **Summary:** a hymn-like anthem that pictures the old web as a closed castle and the new one as
  open sky, and sets out to decentralise the internet on a Bitcoin base. It wants data nobody fences
  in, private lives and identities nobody issues, and offers all this as a second chance to those
  who came late to Bitcoin.
- **Themes:** no gatekeepers; free data; privacy and sovereignty; self-made identity; leaving
  walled gardens; a second chance.
- **Motifs:** a walled garden; broken chains; relayed packets; a closed castle against open sky.
- **Fits:** W2 the Lido ban; W3 the Grey App Store; W4 the wind-cliff Walk and First Light (a
  first verse found in re-reads names a mesh, machine reading); W5 the Demo Day stamp; W6 SECRET
  the balloon release (the song names no balloon).
- **Flags:** explicit none · hate none · violence imagery (revolution metaphors) · names none. The
  lead's plea to believe can read as a cult-leader pose; the crew's "culture, not cult" joke can
  wink at it.
- **Radio:** **on-air**. W2 to W6, night.

### 4.4 Neo-Morality

[Wavlake](https://wavlake.com/track/0cd4cbc8-e8ef-4964-a952-e1c82b99f124) · *Neo-morality* · 2025-06-18 · 3:03

- **Summary:** a gritty work chant for miners and node runners, more mood than story. It argues
  two things: keeping your own node is a duty of conscience, and money that every node checks for
  itself leaves no central bank or government in charge of it.
- **Themes:** a node of your own as a duty; money out of the state's reach; mining as honest,
  sweaty work; the old fight over block size; splitting the network as folly.
- **Motifs:** one picture, as the game uses it: the bank desk's master key that fits no box (W1
  lock-in).
- **Fits:** W1 the Brew and the node reward; W1 the bank desk's master key; W4 Honeybadger's
  engine room.
- **Flags:** explicit none · hate none (its insults aim at people who split the network, for
  what they do) · violence imagery (contest metaphors) · names: Satoshi (praise). A surname-like
  word near 1:20 stays unidentified.
- **Radio:** **on-air**. W1, W4, W6, night.

### 4.5 Hootcoiner

[Wavlake](https://wavlake.com/track/a38d8ab2-0922-43a9-a2c1-5bdaad5a293e) · *Hootcoiner* · 2025-06-25 · 3:05

- **Summary:** a bouncy pep talk with one point: buying coins makes nobody better than anyone else,
  whatever kind of coiner they are. What counts is building as a group, running a node and leaving
  the price aside.
- **Themes:** buying is not belonging; builders and doers; community before profit; action over
  price.
- **Motifs:** a pedestal of bought coins; sidelines and frontlines; a flame lit together; a ladder
  of coiner labels; the owl pun of the title.
- **Fits:** W1 the Walk's cruise herd and the Demo Day result card; W3 the PonchaCoin promoter and
  the Demo Day order list.
- **Flags:** explicit mild (shitcoiner, a toilet ad-lib) · hate none · violence imagery (stock
  idioms only) · names none.
- **Radio:** **on-air**. Every week, day.

### 4.6 Fuck the Fucking Fuckers (Inspired by Chiefmonkey)

[Wavlake](https://wavlake.com/track/9e4e05e0-de37-48e2-a895-e930c4c40643) · single · 2025-06-29 · 2:45

- **Summary:** a profane protest chant against bailouts, a comfortable few and a democracy it
  sees as theatre paid for by high finance, with Bitcoin as the exit and the lever. Near the end
  the anger tips into wishing death on the rulers.
- **Themes:** a rigged money system; bailouts; finance over democracy; Bitcoin as the exit;
  uprising.
- **Motifs:** a comfortable few at their wine; politicians as marionettes of high finance; an exit
  found from a fixed game; walls coming down.
- **Fits:** none for the track while held. Picture: the bailout bell at the W1 bank stop.
- **Flags:** explicit strong · hate: **hate**, resting only on the death wish at about 2:16 to
  2:32 (the system's rulers pictured hanged and falling to their death; three machine runs
  agree); no slur, no attack on a group · violence call · names: Chiefmonkey (title credit only,
  neutral). Its clean refrain returns as the title of It's the only way through.
- **Radio:** **hold**. It crosses the hate rule and the no-violence decision, and the stream cannot
  skip the passage (2:16 to 2:32). A radio edit would be a separate file and needs Zaza's yes.

### 4.7 Architects of Tomorrow

[Wavlake](https://wavlake.com/track/4ffc50b9-fdfc-4f09-b9a8-aa33732ad9ed) · *Architects of Tomorrow* · 2025-07-01 · 3:00

- **Summary:** a builders' manifesto in two moods, a dense spoken prologue and then an earnest
  rapped vow from a crew of cypherpunks. Its stance: a culture made to order is answered by
  building in the open; privacy comes first; power belongs spread out; and fiat yields only to
  work anyone can check. Web5 is the goal, the Timechain its centre.
- **Themes:** building web5; privacy first; power spread out; checkable work against fiat; a
  culture made to order; spectators turning into builders.
- **Motifs:** one picture, as the game uses it: grey threads on the office colleagues, and the
  sealed note that snips one (intro).
- **Fits:** the intro's grey threads (picture); W1 the Demo Day walk-on; W4 the netting-knot
  barbecue; station anthem; credits.
- **Flags:** explicit none · hate none · violence imagery (metaphor only; nobody is harmed) ·
  names none. Sings web5 twice and time chain once.
- **Radio:** **on-air**. Every week, day.

### 4.8 Stacks or Shackles

[Wavlake](https://wavlake.com/track/d8360cd2-c871-453f-96b5-a833f4d718be) · *Stacks or Shackles* · 2025-09-19 · 5:05

- **Summary:** a teasing debate song that leaves each listener to choose how much data a Bitcoin
  transaction may carry. It weighs what speaks for Knots and what speaks for Core, asks whether
  filters guard the chain or gag it, and mocks the tribalism of both camps.
- **Themes:** Core against Knots; data in blocks; spam filters against free expression; tribalism;
  each node runner decides.
- **Motifs:** a fork in the road; a circus of rival clowns; clubs in costume; node runners as a
  brass band, each with a rule book.
- **Fits:** W1 every node checks the rule book; W4 Qiao Lan's "Knots, not nodes" gag; the partner
  of 110, if Felix clears it.
- **Flags:** explicit none (a word about 4:08 is probably misheard) · hate none · violence imagery
  (debate as battle) · names: Bitcoin Mechanic (probable), Shinobi (possible), both light satire
  in a garbled verse (3:50 to 4:33).
- **Radio:** **on-air**. W1, W2, W4, W6, day. If 110 is cleared, it plays right after this track
  (§5.1).

### 4.9 It's the only way through

[Wavlake](https://wavlake.com/track/db339104-c7ac-4f89-9cd4-b4eab7151c0d) · single · 2025-09-20 · 4:12

- **Summary:** a rapid alphabet tour of the Bitcoin world, letter by letter from addresses toward
  spam filters, naming the scene's moving parts and roles. The clean sibling of the held
  Chiefmonkey track, whose refrain it turns into a title.
- **Themes:** the scene from A toward Z; everyone has a part; verification and fixed rules; slow
  governance; a train about to leave.
- **Motifs:** an alphabet primer; a train about to leave the station; agreement that keeps time
  like a clock; machines that keep working through the night.
- **Fits:** W1 the notebook glossary after the kick-off; W1 the lock-in's COINS wall; the first
  rides of W1.
- **Flags:** explicit none · hate none · violence none · names none. One line credits filters, a
  mild nod to that side. Says the b-word once (about 0:37); our text keeps Timechain.
- **Radio:** **on-air**. W1, W6, day.

### 4.10 All The Leaves Are Brown

[Wavlake](https://wavlake.com/track/ff07e9e5-b0ec-48b0-9e08-290d2880ba7e) · single · 2025-11-03 · 2:12

- **Summary:** a crude parody of California Dreamin' (The Mamas & the Papas, 1965). Its hook uses a
  word for gay people as an insult for fiat, and the church verse turns into a sexual joke about an
  old preacher's coercion; around them, a fiat-weary daydream about Bitcoin and regret at buying
  late.
- **Themes:** Bitcoin as a daydream; regret; orange-pilling a friend; disgust with fiat; contempt
  for clergy.
- **Motifs:** brown leaves and a winter sky turned into fiat; a church walked out of; Satoshi's
  name passed on to a friend.
- **Fits:** pictures only: the intro's office window; W1 Sunday dinner, "who told you first?".
- **Flags:** explicit strong · hate borderline (the hook insult about 0:43, 1:23 and 2:03, and a
  doubtful fourth about 1:30; the church verse, about 0:47 to 1:15, implies coercion by a
  preacher; a religion line about 0:58 is doubtful and carries no verdict) · violence imagery
  (implied coercion, refused) · names: Satoshi Nakamoto (neutral). Parody: rights sit with Zaza
  and the original's owners.
- **Radio:** **ask-felix**, Claude leans hold. Both parts break the game's limits on jokes about
  sexuality and religion. Listen: 0:40 to 1:33, 2:00 to 2:06. If kept: radio only, never in a
  scene.

### 4.11 Sound Money

[Wavlake](https://wavlake.com/track/91bfa259-c340-4ca8-9861-ed7089ae35d7) · single · 2025-12-13 · 4:14

- **Summary:** self-critical satire of Bitcoiners and activists who preach freedom and live by
  convenience, the singer included. Its examples: a protest that ends in a coffee-chain queue, one
  click to the giant shop, data traded for likes, sermons on the giant video site.
- **Themes:** preaching against living; convenience over conviction; platform dependence; data
  traded for likes; self-irony.
- **Motifs:** a protest that ends in a queue; doom-scrolling under the duvet; ready meals passed
  off as cooking; impulse buys from joyless work.
- **Fits:** W2 GreyBoard; W3 the Grey App Store (convenience is the bait); any ride.
- **Flags:** explicit mild (one swear about 1:26) · hate none · violence none · names none.
  Brands as targets: Amazon, YouTube, Starbucks, Instagram; our hooks use invented stand-ins.
- **Radio:** **on-air**. W2, W3, W6, night.

### 4.12 SMRI

[Wavlake](https://wavlake.com/track/a31cfab9-476b-4002-9650-943acd7d7d28) · single · 2025-12-25 · 3:20

- **Summary:** a protest track for privacy-wallet builders in court. It names the Samourai
  prosecution itself (about 0:52; whisper writes samurai) but no person. Wealthy Bitcoiners and
  show hosts praise privacy on air while the builders pay their own lawyers: pay for what you
  preach.
- **Themes:** toolmakers in court; talk against funding; solidarity; the long view over price
  cycles.
- **Motifs:** the orange logo some refuse to see; a cell built from four-year cycles; loud voices
  on air and an empty purse; silence after the hat goes round.
- **Fits:** W1 the courtyard barbecue (the common chest); W2 a like against a zap; night rides.
- **Flags:** explicit mild (a doubtful crude word about 0:31) · hate none · violence imagery
  (fight and prison as metaphors) · names: no person; the case by name (the Samourai
  prosecution).
- **Radio:** **on-air**. W1, W2, W6, night. DJ lines make no claim about the case.

### 4.13 Max Says Build

[Wavlake](https://wavlake.com/track/4d744796-36b2-429f-a40d-8069a2b0a55a) · single · 2025-12-30 · 3:06

- **Summary:** a movement-coach manifesto with one order: stop talking and build. That means real
  places where people meet and trade hard goods, not only data; parallel systems made without
  permission (open social networks, private messaging, Bitcoin, agorism); and makers who back each
  other.
- **Themes:** build, not talk; agorism; acting without permission; central planning fails; free
  riders; physical meeting places.
- **Motifs:** trade that sets people loose; a bridge to the possible; the lone maker with no
  blueprint; farmers and craftspeople beside the coders.
- **Fits:** W1 the lock-in morning and the demo's end card; W3 the galley order list (R5).
- **Flags:** explicit none · hate none · violence imagery (chains, hurdles) · names: Max (title
  only, praise; not identified). Says cryptocurrencies once (about 0:15); our text never uses the
  word.
- **Radio:** **on-air**. W1, W3, W6, day. No DJ line says who Max is.

### 4.14 Winning is Invisible (Shadrap)

[Wavlake](https://wavlake.com/track/a111458b-f8a4-4cb2-b38e-bf474bd121ac) · single · 2025-12-31 · 3:20

- **Summary:** a cool, conspiratorial rap whose claim is in the title: a network of self-reliant
  communities wins by staying unseen. Its stance: many small communities with their own power and
  private trade outlast any single stronghold, and success is measured in everyday self-rule, never
  in the coin's price.
- **Themes:** sovereignty as daily life; success nobody sees; off-grid energy; privacy;
  succession; many small sovereigns; ritual as glue.
- **Motifs:** camouflage in the ordinary; the smart meter as a spy; many small towns, no fortress;
  ghost nodes at every scale; water power and biogas.
- **Fits:** W4 First Light (a win nobody notices); W5 the unplug; Shadrach's pick in the harbour
  flat; W6 SECRET the launch night.
- **Flags:** explicit mild (one f-word about 0:28) · hate none (a dehumanising parasite word about
  2:30 aims at the surveillance and inflation system, not at a group; never in game text) ·
  violence imagery (continuity planning) · names: Shadrap, a title pun most likely on Shadrach
  (roster); the lyrics do not name him.
- **Radio:** **on-air**. W4, W5, W6, night.

### 4.15 Chaos Reigns

[Wavlake](https://wavlake.com/track/9d9d3cac-aeb8-4e74-9512-a8335dd93834) · single · 2026-01-02 · 3:26

- **Summary:** a hype chant with one claim: on an internet built to steer and scare people,
  Bitcoin is the fixed point, a record whose rules cost energy to break and that needs no leader.
  From there it argues against extraction in every form, from investors who cash out to rules that
  tie people down.
- **Themes:** internet manipulation; Bitcoin as a hard line; information tied to energy;
  leaderless; against extraction; builders without VCs.
- **Motifs:** the net as a lawless frontier town; a line drawn and held; energy anchoring a record;
  a pawn that stops being moved.
- **Fits:** W1 the stopper-knot toast; W1 the Brew (work behind the receipt); W2 GreyBoard's
  algorithm.
- **Flags:** explicit none · hate none (the split word about 2:43 is the verb transact) · violence
  imagery (its one violent verb means ending fraud) · names none. Its no-tax line (about 1:52)
  goes past the red thread; the game does not adopt it.
- **Radio:** **on-air**. W1, W6, day.

### 4.16 Caveat Emptor

[Wavlake](https://wavlake.com/track/670592dd-f3fa-4a15-84f1-94ef072512db) · single · 2026-01-03 · 3:03

- **Summary:** a street-preacher persona, Reverend J, offers salvation by money: Bitcoin as the way
  out, every other coin as a road to ruin. It blames the media and hype merchants for selling fear
  and fads, and the listener for buying both, tokens included; the crude chorus mocks pandemic fear
  and masks.
- **Themes:** buyer beware; fear marketing; tokens against Bitcoin; distrust of media; missed
  chances.
- **Motifs:** a preacher come to warn the flock; fear as a packaged product; cut puppet strings;
  heaven or hell.
- **Fits:** if cleared, W3 with the PonchaCoin promoter and the guest rooms. Picture: the bank's
  fear subscription (§3.2).
- **Flags:** explicit mild (a crude chorus; shitcoins) · hate none (it mocks a behaviour; a God
  reading in the chorus is doubtful) · violence imagery (death, heaven and hell as a moral theme)
  · names: Reverend J (persona); Asimov (doubtful reading about 1:50, praise; context points at
  Bitcoin's creator). The chorus says crypto three times (about 0:45, 1:29, 2:13).
- **Radio:** **ask-felix**. The chorus mocks pandemic measures and mask wearers, which also hits
  people who mask for medical reasons, and pairs a doubtful God with a crude insult. The shitcoin
  verses alone would be on-air. Listen: 0:41 to 1:00.

### 4.17 110

[Wavlake](https://wavlake.com/track/7d67bc9f-2cd0-45c3-80ef-7e7487dfd9b2) · single · 2026-02-18 · 3:02

- **Summary:** one camp's marching song in the dispute over what blocks may carry: home-node
  keepers, drawn as a drilled army, sweep the other camp's inscriptions and JPEGs off the chain.
  The hook thanks a mechanic, and one verse mocks a single man as a poser.
- **Themes:** the spam war; node runners as defenders; value against hype; posers; the chain as a
  commons.
- **Motifs:** a ship loaded with junk cargo; a crew mopping up; filters as a storm; a single poser
  held up to ridicule.
- **Fits:** if cleared: W2 each relay decides what it carries, right after Stacks or Shackles.
- **Flags:** explicit none · hate none (insults aim at what the other camp does) · violence
  imagery (battle pictures aimed at transactions) · names: a mechanic, probably Bitcoin Mechanic
  (praise); one man mocked as a poser, name unresolved, heard as Dan (attack, doubtful). It takes
  one side in a live dispute. EP campaigns for BIP-110, so the title most likely means it
  (inference). Says the b-word once (about 0:20); our text keeps Timechain.
- **Radio:** **ask-felix**, no weeks until Felix answers §6 #11. It attacks one named man and is a
  one-sided anthem in a live dispute; every other song that attacks a named person waits too.
  Pairing it after Stacks or Shackles gives context, not balance: Stacks argues both sides, and no
  counter-anthem exists. Listen: 1:23 to 1:43. If cleared: W2 and W6, day, right after Stacks or
  Shackles.

### 4.18 Suitcoiners

[Wavlake](https://wavlake.com/track/417703a9-7662-4ce6-aacb-e17d0543dd69) · single · 2026-02-18 · 3:11

- **Summary:** an exposé rap over a stack of documents: it accuses a named Bitcoin figure of
  undisclosed links to Epstein's circle and to opaque money, and asks for openness and a cleaner
  Bitcoin culture. The title aims at suits in Bitcoin.
- **Themes:** hidden ties; suits in Bitcoin; integrity; a public ledger as daylight.
- **Motifs:** whispering shadows; masks over masks; puppet strings to cut; finance as a carnival.
- **Fits:** the credits list only, until Felix rules. Picture: masks over masks, which leave only a
  bowler hat. It lends nothing to the Banco de Fiat desk (§3.3), so the desk draws on no song that
  attacks Adam Back.
- **Flags:** explicit mild (one f-word about 0:14) · hate borderline (a sex-crime insinuation
  against a named living person; a slur-like token about 1:30 is most likely a verb about
  digging, the re-runs split, and no verdict rests on it) · violence imagery · names: Adam Back
  (attack), Epstein (attack). Says the b-word twice (about 0:35, 1:52).
- **Radio:** **ask-felix**, advice off air. The station would broadcast an Epstein insinuation
  against a named, living person. Listen, only if kept: 1:28 to 1:32.

### 4.19 Follow The Thread

[Wavlake](https://wavlake.com/track/9ac63dbc-cf97-4fbd-a66b-da34d43b4681) · *Same Hands* · 2026-03-20 · 4:36

- **Summary:** an investigative diss track on who controls Bitcoin Core. Its claim: a small circle
  holds every lever of the project. It traces maintainer keys and moderation rules back through
  board seats, fellowships, residencies and hiring to one network, and ends on a contested 2025
  merge and a silenced dissenter.
- **Themes:** concentrated power in open source; funding trails; recruitment pipelines; conflicts
  of interest; moderation as silencing.
- **Motifs:** a thread pulled from print to print; a coffee as a lure; one circle at every table; a
  rulebook written by the recruiter.
- **Fits:** pattern only, on invented targets: W2 GreyBoard's same hats (§3.7); W3 the Grey App
  Store; W1 the lock-in's COINS wall, where every node checks the rule book.
- **Flags:** explicit none (one hell) · hate borderline (a sneer at diversity fellowships about
  0:30 to 0:40; two named women cast as the network's picks, which beside that sneer can read as
  a diversity-hire insinuation; a personal insinuation of creepiness about 2:10 to 2:16; an
  acronym about 0:16 may be DEI, doubtful) · violence none · names (as heard): Adam Jonas, John
  Newbery, Gloria Zhao, Ben and Antoine (attack); Kirk-Cohen (satire); Schmidt, Harding (attack
  by association); Luke Dashjr (praise); Hillebrand, Corrillo (neutral, unclear). Organisations:
  Chaincode, Brink and others. Says the b-word once (about 2:05). The checker changed the stances
  for Schmidt, Harding and Luke Dashjr (§6 #13).
- **Radio:** **ask-felix**, advice off air. Personal, named attacks on many living developers in a
  live dispute, with a diversity sneer. Listen, only if kept: 0:15 to 0:40, 2:00 to 2:20.

### 4.20 EP

[Wavlake](https://wavlake.com/track/1b7a7bdf-9527-4ad3-901a-fbd94979b67a) · single · 2026-03-27 · 3:34

- **Summary:** a campaign track for BIP-110, a soft fork the song says keeps junk data off the
  Timechain. It traces money behind the fork's loudest critics, names developers, a pool operator
  and investors, ties some of them to Epstein, and ends with home node runners switching the fork
  on as their vote.
- **Themes:** a governance fight over data; incentives; venture money and fees against node
  runners; nodes as votes; scandal by association.
- **Motifs:** a money trail behind every critic; the glass-house proverb turned on one critic; home
  servers switched on like ballots; a number chanted like a team name.
- **Fits:** none in scenes. Picture: a follow-the-money board for the invented PonchaCoin.
- **Flags:** explicit strong · hate borderline (Epstein smears against named living people; a sexual
  insinuation about a named man, about 2:09 to 2:14; no slur, no attack on a group) · violence none
  · names: Adam Back, David Bailey, Bryan Bishop, Jameson Lopp (likely), Casey Rodarmor, Chun Wang
  (likely) (attack); Jeffrey Epstein (attack); Luke Dashjr (neutral). It cites a claim that illegal
  images are stored in the Timechain as a reason for the fork (about 2:00) and hints that only
  people with a stake would oppose it (about 2:02, doubtful). Says crypto once (about 0:28).
- **Radio:** **ask-felix**, advice off air: a defamation risk, and against "no hate taken over".
  Listen, only if kept: 2:09 to 2:14. If Felix wants it: late rotation, no DJ line about anyone in
  it.

### 4.21 WEBFIVEFOURTHREETWOONE (theme)

[Wavlake](https://wavlake.com/track/3504d80b-b4bf-4196-923b-7ed8b60caec9) · *WEBFIVE* · 2026-03-27 · 4:09

- **Summary:** the theme tells the web's history as a launch countdown and argues one thing: each
  generation handed more of people's lives to whoever ran the servers, and the fifth hands it
  back. Its web5 is a net no office can switch off, because people own their machines, code and
  identity, traffic runs device to device, and Bitcoin settles the small payments.
- **Themes:** the web's history as a countdown; home nodes; mesh over radio, Bluetooth and
  satellite; signatures against AI fakes; credentials that show one fact; SIM swaps; identity you
  hold; state digital money with a biometric checkout; Bitcoin micropayments.
- **Motifs:** a launch countdown from five to one; a SIM hijacked in seconds; mining rigs doubling
  as network hubs; a home garden; knowledge locked in a few institutions' mainframes.
- **Fits:** intro score, pause menu and WEB5 FM [BUILT]; W4 a First Light sting, if wanted; W6
  SECRET the balloon release; credits.
- **Flags:** explicit none · hate none · violence none · names: Andreas (doubtful, about 1:24;
  most likely Andreas M. Antonopoulos, praise); Satoshi only as the unit. Two servitude pictures,
  a plantation (about 2:10) and an indenture (about 1:42), for digital control: dark-history rule.
- **Radio:** **on-air**. The theme: every week, night, and the station's identity.

### 4.22 Plug In Mesh UP

[Wavlake](https://wavlake.com/track/aec584bd-0e83-4234-9b5c-f721aba5c37f) · single · 2026-05-02 · 3:41

- **Summary:** a builders' anthem for a net people own: own keys, open code, a server at home, and
  phones and radios that relay each other's traffic for a few sats, with no company in the middle.
  Whoever controls the wires, it argues, ends up holding people's data and identities; it blames
  platforms and the state for censorship, gatekept AI, leaks and surveillance.
- **Themes:** mesh without a provider; relays that earn sats; a home server; owning data, name and
  login; deepfake voices; bans for speech; patience.
- **Motifs:** a countdown from five to one; the old web as metered plumbing; the platform web as a
  leash; a radio wave no court can seize; a kitchen server with no microphone.
- **Fits:** W4 the First Light rides (best) and the masthead node; W2 the Lido ban.
- **Flags:** explicit mild · hate none · violence none · names none (product: Alexa). Paying per
  hop is the song's dream, not Meshtastic or FIPS today.
- **Radio:** **on-air**. W4, W6, day.

### 4.23 Who's Garden?

[Wavlake](https://wavlake.com/track/0e368883-0899-46cb-9b81-8b364a3c427e) · *Who's Garden* · 2026-05-09 · 4:02

- **Summary:** a builders' answer to the walled garden: stop renting a plot in someone else's and
  plant your own. In our words, its topics are networks without a provider (self-hosting, a mesh
  that works without coverage, a shared uplink), identity you carry (portable credentials,
  signatures against fakes), money you hold (self-custody against state digital money and face
  scans) and open protocols.
- **Themes:** networks without a provider; identity you carry; self-custody against state digital
  money; money run by neighbours; local AI; open protocols against closed platforms; a walled
  garden against a tended one.
- **Motifs:** as the game uses them: the lunchbox node (W4) and a savings tin kept by four
  neighbours (§3.4).
- **Fits:** W4 Let the signal out (a peak with no phone signal); W2 the Lido ban (whose board?); W3
  the Grey App Store.
- **Flags:** explicit mild (one doubtful mild swear) · hate none · violence none · names none
  (an event and products: Burning Man, Starlink, Roku, Alexa; most likely Fedimint). Sings web5
  by name.
- **Radio:** **on-air**. W2, W3, W4, W6, day.

### 4.24 GOD IS DECENTRALIZED

[Wavlake](https://wavlake.com/track/b94070d7-275f-44ec-85ec-fedb6bf8dc0b) · single · 2026-06-25 · 3:18

- **Summary:** a custody creed in devotional dress. Its stance: nobody should stand between a
  person and their keys, their money or their faith. The verses give the reason as testimony,
  everyday surveillance (scans, voice clones, insurance priced on personal data), and the answer
  is self-reliance, off the grid and self-hosted.
- **Themes:** self-custody as faith; no middleman of any kind; everyday surveillance;
  self-reliance off the grid.
- **Motifs:** one picture, as the game uses it: the foil drawer, where the crew's phones go dark
  for the trackers (W1, before the lock-in).
- **Fits:** if cleared, W5 the ride home after the unplug, and W1 the bank ride if the taxi plays
  the radio. The foil drawer works without the track.
- **Flags:** explicit mild (one band-pass re-read also hears a shouted swear ad-lib about 1:57) ·
  hate none, provisional (every machine pass writes a homophobic slur about 1:34, in a verse about
  hiding from scans, where only Faraday makes sense) · violence none, provisional and open until one
  listen (a gunfire-like sound about 1:41, probably a beat; a shouted ad-lib about 2:05 reads as an
  order to shoot in four of five re-read passes, though the surrounding verse is about fixing
  software for money on a home computer; if it is as heard, the flag is call) · names none.
  Religious frame: music only, no jokes.
- **Radio:** **ask-felix**, open until one listen: 1:33 to 1:43, 1:55 to 2:07. If the 2:05 ad-lib
  urges shooting: violence call, hold. If every spot is harmless: on-air, W1 and W5, any hour.

### 4.25 The New Tower

[Wavlake](https://wavlake.com/track/00281e9b-b6d4-48ef-b589-8b283849c26d) · single · 2026-06-25 · 4:14

- **Summary:** Babel retold as a warning about central power. Its stance: power that rests on one
  shared channel is brittle and falls when that channel breaks, so the answer is countless small
  nodes, each holding its own keys, not a better tower. Today's towers, in its picture, are
  platforms, one listening AI model and digital ID, built out of their own users.
- **Themes:** centralisation as Babel; one language and one keyholder; platforms and one AI as the
  tower; digital ID as the mark; many small nodes.
- **Motifs:** small lights over the land; an order that arrives as gibberish; a glass tower glowing
  at night; a king with the keys; a code stamped into the hand; a brick tower aimed at heaven.
- **Fits:** W4 EfficiencyNet's maintenance and the cut cable; W2 Mapsky's server falls over (the
  joke hits the centralising, never him); W6 SECRET the last offer of one uplink, turned down.
- **Flags:** explicit mild (a swear about 0:42, possibly harmless; one hell) · hate none ·
  violence imagery (the tower falls as a parable; nobody is harmed) · names none. Biblical frame:
  music only; in the game the grey tower goes dark, it never falls.
- **Radio:** **on-air**. W2, W4, W5, W6, night.

### 4.26 Michael Michael Saylor

[Wavlake](https://wavlake.com/track/ba80e385-62a5-4309-ac1e-bb0493b8539f) · single · 2026-07-15 · 3:03

- **Summary:** a playground-chant diss of Michael Saylor and his company Strategy. Its case is
  self-custody: coins a company or custodian holds for you can be seized or watered down, so
  families should guard their keys themselves. It charges the company with leverage, shifting
  yardsticks and products that thin out holders.
- **Themes:** leverage and dilution; paper Bitcoin; shifting metrics; custodians and confiscation;
  family self-custody; a protocol with no owner.
- **Motifs:** a coffin wrapped as a gift; a sealed hoard nobody else may touch; champagne and
  lawyers; a smoking engine.
- **Fits:** if cleared, radio only, never near the W2 cameo sign. Pictures that need no track:
  paper coins at Banco de Fiat (§3.3); haircut day at the W3 bail-in.
- **Flags:** explicit mild · hate borderline, provisional (the distiller says borderline, the
  checker none; the one split of the 28, §6 #12); an ad-lib about 1:02 reads as a homophobic
  slur in some first-pass cuts and as a swear or a "forgot"-like word in nine later passes; a
  lone word about 0:43 reads as "die" in six of seven passes, most likely the start of "dilute",
  but a death wish at a named man would be hate · violence imagery (death as a picture for small
  holders' losses) · names: Michael Saylor (attack, for what he does); Jack Mallers (satire,
  doubtful); Danny (first name, doubtful, neutral).
- **Radio:** **ask-felix**. One listen and a ruling on a diss of a man planned as a respectful
  cameo. Listen: 0:40 to 1:05.

### 4.27 The Path

[Wavlake](https://wavlake.com/track/naddr1qvzqqqy0kvpzql92nkxewak9qkaq3hunw6agreu252c7fvuphk7r5j94v79mlxzaqqjrse3hxuexydmz94nrqe3n956xyvnz943rgdr994snyvtpxanrsvf4vvcrvqmy5rj) · single · 2026-12-01 · 4:52

- **Summary:** a life story told as an argument: freedom is a habit people keep together, and no
  rescuer is coming. Satoshi's paper is the turning point; what follows from it (keys and data held
  at home, a local mesh nobody runs, verification in place of faith) is the reply to what came
  before: school that trains a curious child to obey, and wages, loans and bills that leave no room
  for the self.
- **Themes:** school and work as conditioning; debt; verification over faith; self-custody of
  keys and data; a centreless network; no rescuer is coming; nobody else charts your life.
- **Motifs:** a small child's first sense of self, framing the song; school walls like a jail; the
  worker as a ledger entry; a short paper that breaks an old order; radios on the roofs;
  self-reliance widening beyond money.
- **Fits:** the intro (picture); W1 the Friday ride home; W2 the ride after Mapsky's exit; W4
  First Light; W5 the unplug; the W6 captain's card (SECRET); credits.
- **Flags:** explicit none · hate none (God named once, with respect) · violence imagery
  (confinement pictures, broken chains) · names none. Uses wage slavery as a metaphor (about
  1:04): dark-history rule.
- **Radio:** **on-air**. Every week, night. Long: best on long rides, at week ends and in the
  credits.

### 4.28 Proof of Fear

[Wavlake](https://wavlake.com/track/naddr1qvzqqqy0kvpzql92nkxewak9qkaq3hunw6agreu252c7fvuphk7r5j94v79mlxzaqqjxvvp4xf3nscfk94jkzdfc956ryc3k95ux2etp94jkgdrrxg6n2wpcvvckxhvvf25) · single · 2026-12-07 · 4:08

- **Summary:** fear as a market weapon. Its stance: trust in cryptography is earned by work anyone
  can repeat and attack, never owed to an authority, and the last verse turns that test on standards
  bodies. Its pictures: word that key cryptography is cracked, spread by leak and hearsay, and
  markets that panic before anyone checks; the hook demands proof and asks who checks the checkers.
- **Themes:** fear as a weapon; proof over reputation; who checks the checkers; panic sellers who
  then sell safety; backdoors in standards; keys held by others.
- **Motifs:** a standard with a hidden weak spot; a dealing room full of monitors; an unread maths
  paper that moves markets; rumours pinned on unnamed insiders.
- **Fits:** W1 the 06:00 forged notices; W5 Bench Day; SECRET: the W5 parcel and the W6 check of
  the box; right after a bank parody ad (§3.2).
- **Flags:** explicit mild (one f-word about 0:47; hell) · hate none · violence imagery (market
  and betrayal idioms) · names: Shkreli (doubtful, about 1:32, four of eleven passes; satire).
- **Radio:** **on-air**. Every week, night; strongest in W1 and W5.

## 5 Radio plan for WEB5 FM

### 5.1 How the station runs

[BUILT] WEB5 FM plays while the player rides the scooter. V turns it off and on; it fades when the
player gets off and stays quiet for 20 s after a cinematic. Once faded, the track pauses, and the
next ride plays on from there (`theme.ts`). Between two plays it goes off air for 7 s with a DJ
line. Today it loops the theme.

[PROPOSAL] for the full soundtrack:

- **Two files.** `radio-plan.json` is the station's runtime data: station, theme, `rules`, and
  per track `slug`, `title`, `page`, `stream`, `durationS`, `weeks` and `night`. Nothing in it is
  internal, so the client may import it. `radio-review.json` holds each track's verdict, reason,
  listen windows and slot if cleared. It is INTERNAL (story bible §0) and stays in the
  scratchpad: the client never imports it, and none of its strings reach the game; this file's
  §5.3 and §6 carry its content in prose. `lore/tools/check_plan.py` checks the two files against
  each other and against the feed and, given the notes and this file, that every note and song
  card links the same page as the plan.
- **Playlists.** A week's day playlist: every track whose `weeks` include the current week (only
  on-air tracks have weeks). After dusk the station plays only the week's tracks with `night`
  true. Held and waiting tracks have empty `weeks` and `night` false until Felix's yes; their
  slot if cleared is in §5.3.
- **Rules**, in order of precedence (`rules.precedence`): (1) never the same track twice in a
  row; (2) a pair (`rules.pairs`) plays as one pick, its second track straight after the first,
  and only while both are in the playlist; (3) the theme comes back after every four picks
  (`rules.themeAfter`), so it waits for a pair to finish and never splits one. The one pair, Stacks
  or Shackles then 110, sleeps until Felix clears 110; it would give context, not balance. A new
  ride does not restart the rotation and does not open with the theme: it plays on where the last
  ride paused.
- **Streams.** Each track streams from its own OP3-counted URL and counts as a play. `stream` is
  the enclosure of the track's Wavlake RSS feed, which carries the OP3 prefix with the release's
  feed GUID. The built theme (`theme.data.ts`) puts the same OP3 prefix in front of Wavlake's
  CloudFront URL instead. Before the rotation goes live, keep one form for all tracks and test
  CORS, byte ranges and a counted play. `durationS` is the feed's whole-second length (the built
  theme measures 249.68 s). The chip shows the track's title, Zazawowow and its own Wavlake page
  (`page`): the page of the track id inside the enclosure, `/track/<id>`, or for The Path and
  Proof of Fear, whose feed guid is not their track id, the naddr page the music build also links
  (kind 36787, its d tag the track id). `check_plan.py` decodes the id from each enclosure and
  checks every page against it; it never trusts the catalogue's page links, which for those two
  name the guid.
- **DJ lines** stay ours: no lyric, no word about a real person a song names, no claim about the
  Samourai case, no line that ties a mesh song to FIPS, neither word from §1 Words. Two built
  lines assume a one-song station ("this one song", "the same banger again") and change when the
  rotation goes live.
- **The on-air set:** 17 tracks, about 64 min, at most mild language; 9 of them play at night.

### 5.2 Rotation per week

| Week | Day: the week adds | Night: the week adds | Why |
| --- | --- | --- | --- |
| Every week | WEBFIVEFOURTHREETWOONE, The Path, Proof of Fear, Architects of Tomorrow, Hootcoiner | WEBFIVEFOURTHREETWOONE, The Path, Proof of Fear | The theme, the player's arc, the verify habit, the builders' anthem, light filler |
| W1 Bitcoin and keys | Neo-Morality, It's the only way through, Chaos Reigns, Stacks or Shackles, SMRI, Max Says Build | Neo-Morality, SMRI | The words and ethics of money; nodes; a hard line on supply |
| W2 Nostr | Decentrealise, Who's Garden?, The New Tower, Sound Money, SMRI, Stacks or Shackles | Decentrealise, The New Tower, Sound Money, SMRI | Names and boards; gatekeepers; one map, one server |
| W3 Napplets | Decentrealise, Who's Garden?, Sound Money, Max Says Build | Decentrealise, Sound Money | Convenience as bait; small tools built without asking |
| W4 Mesh | Plug In Mesh UP, The New Tower, Winning is Invisible (Shadrap), Decentrealise, Who's Garden?, Neo-Morality, Stacks or Shackles | The New Tower, Winning is Invisible (Shadrap), Decentrealise, Neo-Morality | Radios with no tower; the grey tower goes dark |
| W5 FIPS | Decentrealise, The New Tower, Winning is Invisible (Shadrap) | all three | Proof before trust; what survives the unplug |
| W6 (SECRET in player text) | all 17 on-air tracks | all 9 night tracks | The voyage's log in songs |

Totals by day: W1 11 tracks, W2 11, W3 9, W4 12, W5 8, W6 17. By night: W1 5, W2 7, W3 5, W4 7,
W5 6, W6 9.

### 5.3 Held and waiting

| Song | Radio | Reason, described | Listen | If cleared |
| --- | --- | --- | --- | --- |
| Fuck the Fucking Fuckers (Inspired by Chiefmonkey) | hold | Near the end it wishes death on the money system's rulers: the hate rule and the no-violence decision. The stream cannot skip the passage. | 2:16 to 2:32 | Only as an edit by Zaza, as a separate file |
| Gov cucks | ask-felix, expected hold | The title word, an insult with a sexual history, would sit on the radio chip; a sexuality word as a put-down; a named man's age and frailty mocked with a sexual insult | 0:50 to 1:00, 1:04 to 1:25, 2:05 to 2:10 | Late-night rides only |
| Death is a Gift | ask-felix | Can be heard as a wish to die; praises psychedelics and spells out their names | 0:00 to 0:51, 1:54 to 1:59 | Night rides only, never on a party-mission night |
| All The Leaves Are Brown | ask-felix, Claude leans hold | The hook uses a word for gay people as an insult for fiat; a verse makes a sexual joke about a preacher; a parody of a 1965 hit | 0:40 to 1:33, 2:00 to 2:06 | Radio only, never in a scene |
| Caveat Emptor | ask-felix | The chorus mocks pandemic fear and mask wearers, which also hits people who mask for medical reasons; a doubtful God beside a crude insult | 0:41 to 1:00 | W3 |
| 110 | ask-felix | One side's anthem in a live dispute; mocks one man (name unresolved, heard as Dan); every other song that attacks a named person waits too | 1:23 to 1:43 | W2 and W6, day, right after Stacks or Shackles, paired for context |
| Suitcoiners | ask-felix, advice off air | Insinuates Epstein ties against a named living person | 1:28 to 1:32 (a slur-like token, most likely a verb) | The credits list only |
| Follow The Thread | ask-felix, advice off air | Named attacks on many living developers in a live dispute, with a sneer at diversity fellowships | 0:15 to 0:40, 2:00 to 2:20 | None; the pattern serves invented targets |
| EP | ask-felix, advice off air | Epstein smears and a sexual insinuation against named living people | 2:09 to 2:14 | Late rotation, no DJ line about anyone in it |
| GOD IS DECENTRALIZED | ask-felix, open until one listen | A shouted ad-lib about 2:05 that four of five re-read passes hear as an order to shoot (if so: violence call, hold); whisper writes a slur where Faraday makes sense; a gunfire-like sound; a shouted swear ad-lib about 1:57 | 1:33 to 1:43, 1:55 to 2:07 | W1 and W5, any hour |
| Michael Michael Saylor | ask-felix | A diss of a man planned as a respectful W2 cameo; a lone word that may be a death wish (most likely "dilute"); an ad-lib that may be a slur (most likely a swear) | 0:40 to 1:05 | Radio only, never in or near the cameo's scene |

**Scene rules.**

- A song that attacks a real person never plays where that person appears as a cameo: Michael
  Michael Saylor and Gov cucks near the planned Saylor sign at the Lido table (W2); Suitcoiners
  and EP near any Adam Back cameo (`docs/WEEK-PLAN.md` proposes one for the W1 Friday courtyard).
- Death is a Gift never on the night of a party mission (W2 poncha, W4 weed, W5 LSD).
- The Path, Gov cucks and the theme never over the dark-history sentence (§1).

## 6 Open for Felix

Held and waiting songs:

1. Fuck the Fucking Fuckers (Inspired by Chiefmonkey): keep it off WEB5 FM, or ask Zaza for an edit without 2:16 to 2:32?
2. Gov cucks: one listen (0:50 to 1:00, 1:04 to 1:25, 2:05 to 2:10); hold if the 0:55 word is as heard; its title would sit on the radio chip.
3. Death is a Gift: one listen (0:00 to 0:51, 1:54 to 1:59): a wish to die or not? If the song is in, night rides only; also for the SECRET Arieiro night?
4. All The Leaves Are Brown: hold or keep (Claude leans hold)? If keeping it is on the table, one listen (0:40 to 1:33, 2:00 to 2:06). The parody's rights sit with Zaza and the original's owners.
5. Caveat Emptor: is a chorus that mocks masks and pandemic fear fine on WEB5 FM? One listen (0:41 to 1:00).
6. Suitcoiners: off air, as advised? It would broadcast an Epstein insinuation against a named living person. If kept, one listen (1:28 to 1:32).
7. Follow The Thread: off air, as advised? Named attacks on living developers in a live dispute, plus a diversity sneer. If kept, one listen (0:15 to 0:40, 2:00 to 2:20).
8. EP: off air, as advised? Epstein smears and a sexual insinuation against named living people. If kept, one listen (2:09 to 2:14).
9. GOD IS DECENTRALIZED: open until one listen (1:33 to 1:43, 1:55 to 2:07). Four of five re-read passes hear the shouted ad-lib about 2:05 as an order to shoot; if it is one, the violence flag becomes call and the song is held. On-air only if every spot is harmless.
10. Michael Michael Saylor: one listen (0:40 to 1:05), and may a diss of a man planned as a respectful cameo play at all?
11. 110: clear it or keep it off? It waits like every song that attacks a named person: one side's anthem in a live dispute, it mocks one man (name unresolved, heard as Dan) and thanks a mechanic (probably Bitcoin Mechanic). One listen (1:23 to 1:43). If cleared: W2 and W6, day, right after Stacks or Shackles, paired for context, not balance.

Verdict trail. `lore/verdict-trace.json` keeps the table per song: the distiller's verdicts, the checker's, the notes now, and every change. Its source is the lore workflow's journal of 2026-12-09, which stored each pass's result.

12. Hate: the distiller and the checker agree on 27 of 28 songs. The one split is Michael Michael Saylor: distiller borderline, checker none (provisional; nine later passes never wrote the slur). The label stays borderline until the listen. Radio: the two agree on all 28. Explicit and violence: the checker returned no verdict of its own, so both stand as the distiller set them.
13. Stances the checker changed, all in Follow The Thread: Schmidt and Harding from neutral to attack (by association: the song names them as the board it charges with a conflict of interest); Luke Dashjr from neutral to praise; Ben and Antoine marked "as heard". The checker's fix lists report no other stance change. For batches 2 and 4 those lists are the only record, because no copy of the notes from before the check was kept.
14. Changes in this revision: 110 from on-air to ask-felix, with empty weeks (#11); GOD IS DECENTRALIZED from "expected on-air" to "open until one listen", with the 1:57 swear ad-lib added to its listen window; one listen window per song, the widest, everywhere (FTFF 2:16 to 2:32; All The Leaves Are Brown 0:40 to 1:33, now with the 1:23 hook; Follow The Thread 0:15 to 0:40 and 2:00 to 2:20); four cards rewritten as theme and stance (Neo-Morality, Architects of Tomorrow, Who's Garden?, GOD IS DECENTRALIZED); the FTFF note's FLX600 hook dropped; the orange counter at Banco de Fiat made generic (#15); SMRI's case wording (#23); Proof of Fear's parcel fit marked SECRET. After review: the desk in one generic form in every note and card (the paper-coins hook names no product; Suitcoiners' desk hook and fit dropped, #15); The Path and Proof of Fear link the pages of their own tracks (§5.1); every card and note rewritten until it passes the line-tracking gate (§0). After the second review: Zaza's consent recorded for the whole catalogue (§0, #24); the gate drops a final e and also checks each note list joined; every summary read beside its transcript, and those of 19 songs rewritten as stance; lists found in song order reordered; EP's flag now says the song cites the illegal-images claim as a reason for the fork. After the third review: the Saylor motif and hook that kept a line's punchline through a whisper homophone now state the stance, and card 4.26 drops the motif; the same eye check, with every corrected hearing put back, reworded or dropped fields in six more songs: the theme's face-scan wording, its pay-per-message motif and its SIM theme, the GOD IS DECENTRALIZED flag on the doubtful word, The Path's spoken-ending hook, its credits fit and its W6 row (§2), and flag notes in Follow The Thread, It's the only way through and Hootcoiner; EP's card lists the people it names by surname, since with the names spelt as heard the list ran in song order. No hate, violence or explicit verdict changed. The full list per song, with the Words notes and the reworded note fields, is in `verdict-trace.json`.

Named real people:

15. Cameo clash: Saylor (W2 sign) and a proposed Adam Back cameo (W1) stay in the game while songs attack them; keep them apart by scene only, or drop one side? The Banco de Fiat desk (§3.3) takes pictures from two songs that attack Saylor. It now sells only generic bank paper (certificates, custody receipts) at an ordinary desk, with no orange and no product that stands for a real company: keep it beside the respectful cameo, or drop it? No song that attacks Adam Back feeds the desk: Suitcoiners' desk picture is dropped (4.18).
16. Stacks or Shackles: Bitcoin Mechanic (probable) and Shinobi (possible) appear in a light, garbled verse (3:50 to 4:33); no action unless you want a listen.
17. Proof of Fear: a surname about 1:32 (Shkreli in four of eleven machine passes) is unconfirmed; the song stays on-air either way.
18. WEBFIVEFOURTHREETWOONE: the praised name about 1:24 is most likely Andreas M. Antonopoulos (doubtful); no DJ line ties the theme to the planned Andreas cameo.
19. Max Says Build: Max stays unidentified; no guess and no cameo link in game text or DJ lines.
20. Winning is Invisible (Shadrap): the title most likely puns on Shadrach; may the game call it his track (his release)? Its parasite word (about 2:30, aimed at the system) is worth a listen if in doubt.
21. Chiefmonkey is credited in a held track's title only; nothing else is said about them.
22. Caveat Emptor: Reverend J is a persona; Asimov (about 1:50) is a doubtful reading.
23. SMRI: the song names the Samourai prosecution itself (about 0:52) but no person; DJ lines say nothing about the case. Its cycle-timetable hook leans toward investment advice; keep only the long-view picture?

Other:

24. Zaza: the consent covers the whole catalogue, all 28 tracks (streams, local fallback copies, credits, DJ mentions) [DECIDED, Felix 2026-12-10, relaying Zaza; §0]; it is the artist's yes for the game, not a licence we pass on. Still open: should Zaza hear from us which tracks the station holds and why?
25. Sound Money: does a pun alias of a brand (the giant river shop) count as an invented stand-in?
26. Dark history: no music on the notebook page with that sentence, the pause-menu theme included?
27. Radio plan (§5): weekly rotation, a night set, the theme after every four picks, and the 110 pair if 110 is cleared: yes?
28. The countdown hook (§3.1) hints at a launch after week 5, as the theme itself does: fine?
