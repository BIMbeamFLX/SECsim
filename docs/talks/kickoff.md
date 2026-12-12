# Gigi's kick-off: how it is built

Week 1, Monday 09:00, at the cowork. Gigi opens the week with his talk "Cryptography is Not Enough"
(Baltic Honeybadger 2022, Riga; text, slides and his reading at
https://dergigi.com/2022/09/10/cryptography-is-not-enough/, CC BY-SA 4.0): three numbers, 12, 21 and
10, on ten slides with three choice cards. Every line Gigi says is a cut of his own reading, played
in his voice with the line as its subtitle. One line, his goodbye, is a filler, text only. The jokes
come from the room. Jin ends it: "At 16:30, follow the white rabbit."

## The rules

From CLAUDE.md, "Gigi's release" (Felix, 2026-12-09) and Caution (the 1:1 rule):

- In the kick-off Gigi says only cut lines of his Riga talk: chosen and shortened by cutting,
  never rewritten. Each plays as a clip of his own recorded reading. A subtitle may start with a
  capital where his transcript has lower case; every other letter follows the transcript.
- Fillers: connective tissue only (a greeting, what comes next, a bridge back to his point, a
  thank-you, the way to the Walk), never content: no claim, fact, number, opinion, story or joke his
  talk does not make. His own connective sentences come first; a filler only where none fits. At
  most 12 in the kick-off, at most 2 in a row, at most 60 characters, each on the signed-off list
  (`fillers.json`). They stay text until he records them himself. The demo uses no fillers. Jin takes over after the final cut.
- Every other Gigi line anywhere stays text and carries `// needs Gigi's release` right above
  it (above its object, or above its `text:` row). So does a stage direction that puts him on
  stage, and so do words signed or shown in his name: the lock-in's cork board notes (all signed
  "Captain", Captain Gigi of its running order, the forgeries too), the captain's handover, the
  courtyard notices under his name and picture with their seal check, the workshop prompt and
  his act in the group chat. The kick-off has none of these. `navigation/lines.data.ts`, where
  every line but the builder's is his, says it once in its header. No fallback line goes to him
  or to Pablo: FLX600's generic "FLX, no." goes to the nearest other figure, or to nobody
  (`FLX_NEAR_SKIP`). Neither has a fallback of his own: each answers FLX600 only with his own
  reactions, Gigi's marked for his release, Pablo's as he released them.
- Never a synthetic, cloned or other voice for him. No recording (`TalkAudio`) names him among
  its speakers. His recording goes to no cloud service; ffmpeg cuts the clips locally.
- People from outside appear only through their own words, taken over 1:1 with a source.
  Nothing is invented about them; no hate. In the kick-off the room never speaks for Gigi and
  never stages him.
- Pablo is a placeholder host without likeness.

## The parts

In the repo, in `docs/talks/kickoff/` (the deck's text is his talk's and the room's, shared under
CC BY-SA 4.0 like the talk; no secrets):

| File | What it holds |
| --- | --- |
| `deck-final.json` | The locked deck: slides, beats, cards, skip card, Builder notes, the content team's notes. Source of truth of the block in `gigi.data.ts`. |
| `fillers.json` | The filler list. Felix and Gigi sign each filler off here; a filler in the game says one of its texts. |

Kept with the content team, outside the repo (their working folder; nothing in the repo needs
them to build or test):

| File | What it holds |
| --- | --- |
| `LINES.json` | His talk as lines: words, act, place in the reading and the transcript, cut grade, flags (false claims). |
| `voice-clips.json` | Each clip's span in his reading, its words and what speech recognition heard; `voice.json` carries the same spans. |
| `voice.json` | The voice manifest the repo takes over as `tools/assets/voice.json`. |
| `validate_riga.py` | The content check: run `python -I validate_riga.py deck-final.json`. |
| `KICKOFF-SCRIPT.md`, `GIGI-FILLERS.md` | The readable script with every clip and its place in his reading; the note on the filler for Gigi. |

The validator checks each Gigi line against the transcript (verbatim, the capital rule) and its
clip, each filler against the list, real names (the 1:1 rule), the house words and the caps on
every path through the cards. The repo's tests mirror its caps, its cast, its house words (the
full `BANNED` list, week 6 and violence included, in `tests/talks.test.ts`), its rule that the
room never names Gigi and its real-name rule (below), so the repo's gates hold without it. Mirrored
from `validate_riga.py` into `tests/gigi-lines.ts`: `REAL_NAMES`, `REAL_BRANDS`,
`ROOM_NAMES_OK` and `COMMON_OK`. The validator also counts the lower-case words of Gigi's essay
as common; the essay is not in the repo, so the deck's sentence-initial words found only there
stand in a short list (`ESSAY_WORDS`), each checked: no name. The validator keeps the checks
against the transcript, the timeline and speech recognition, and its warnings: a real name in a
Builder note or in a sourced quote (check it word for word), the bacon gag's historical name, a
nationality label.

In the repo:

| Part | What it does |
| --- | --- |
| `apps/web/scripts/deck2ts.mjs` | Writes the deck into `apps/web/src/talks/gigi.data.ts`, between `// deck:start` and `// deck:end`, and tags each Gigi line. Exits 1 on a line that breaks his release; warns on a cut its clip words differently. |
| `tools/assets/voice.json` | The voice manifest. One source: his reading (URL, size, sha256, licence, the release note). 38 clips: span, gain, Opus and MP3 outputs with size and sha256. |
| `tools/assets/voice.py` | Cuts the clips from `assets-incoming/gigi-riga/cryptography-is-not-enough.ogg` into `apps/web/public/assets/audio/voice/gigi/` and writes the table `VOICE_CLIPS` in `apps/web/src/talks/voice.data.ts`. |
| `apps/web/src/talks/voice.ts`, `index.ts` | Play a line's clip while the line shows; "Gigi's own voice" shows only while it plays. Text only when the sound is off, under `?voice=0` or with `VOICE_ON.gigi` false. |
| `apps/web/src/kickoff/stage.ts` | Stages the kick-off in the cowork courtyard, by the annex wall, while the step `hear-kickoff` runs: Gigi at the Demo Day screen, Jin and Pablo standing at the table heads, the cohort seated on the benches (`KICKOFF_SEATS`). The week 1 hub (`apps/web/src/week1/index.ts`) stages it when the step starts and releases it when the next one starts. The game names the place the annex, as Friday's stage at the same wall: the strip ("MAPS · KICK-OFF · THE ANNEX"), the skip card ("Space · back to the annex", shared by every talk), LGTM's help, the quest, the Sunday day card and every line naming it (`apps/web/tests/kickoff.test.ts`). |

The audio is never committed: `apps/web/public/assets/` is gitignored, and the clips are served
from the asset host.

## The tags

The comment right above each Gigi line in `gigi.data.ts` (above its `{` for an object):

| Tag | Line | Means |
| --- | --- | --- |
| `// cut: <clip id>` | `cut('<clip id>', '<text>')` | His words; the clip of that id plays them. Tag and voice name the same id, and the clip says exactly the line. |
| `// filler: Gigi checks it in the beta` | `fill('<text>')` | A filler from the list; text only. |
| `// needs Gigi's release` | `say('Gigi', '<text>')` | Outside the kick-off only: invented, text only. |

The tests hold every talk data file to them:

- `tests/gigi-release.test.ts`: each Gigi beat in `src/talks/*.data.ts` carries exactly one tag;
  cuts and fillers only in the kick-off's block; his release tag and no voice everywhere else; no
  recording names him; every clip of his voice comes from his reading, pinned by URL and sha256.
  Outside the talks it reads every source file row by row: a row that names him as speaker
  (`who`, `by`, `speaker`), `say('Gigi', ...)` or `feed('Gigi', ...)` and his NPC's `lines`
  (one tag per line when the list runs over several rows) carry the release tag, and so does
  every text of its list of words code says, signs or shows in his name (`SAID_AS_GIGI`: the
  Walk's turn calls, said by `walk.ts`, and the words of the rule above). A new text in his name
  whose row does not name him as speaker joins that list.
  `tests/flx.test.ts` keeps "FLX, no." away from Gigi and from Pablo and gives Gigi no fallback
  line.
- `tests/talks.test.ts`, "Gigi's kick-off": the caps on all 27 paths through the cards. At most
  240 s (a clip counts its length plus 0.3 s, any other line max(1.5, 0.4 + characters / 15));
  at most 4 Gigi lines in a row (a room line or a card ends a run, a stage direction does not);
  at most 12 fillers, 2 in a row; every path ends on the white rabbit, said by the room; FLX600
  at most once; lines at most 100 characters. Every screen (slides, projector swaps, answers and
  the skip card) has a title of at most 40 characters, a sub of at most 100 and a `kickoff-`
  sketch; only a slide's own beats swap the projector, never an answer or a skip-card line
  ("the projector"; `deck2ts.mjs` refuses one). Only the validator's cast speaks, and no room
  line, stage direction, card text or filler names Gigi or has the speaker say something,
  unless it is a quote with its source (`// quote: <https source>` above it). Today: auto path
  235.1 s, all paths 230.1 to 238.8 s.
- `tests/kickoff.test.ts`, "the kick-off's words": the real-name rule. No real person or brand
  from outside (`REAL_NAMES`, `REAL_BRANDS`) in any string of the talk but a sourced quote
  (Builder notes and sources aside), and every room line, stage direction, card text and filler
  names only the cast, `ROOM_NAMES_OK` and common words: inside a sentence a capital marks a
  name; at a sentence start a common word passes too (lower case somewhere in the deck, or in
  `COMMON_OK` or `ESSAY_WORDS`). A new name the room needs goes in `ROOM_NAMES_OK` in both the
  validator and `tests/gigi-lines.ts`, once a reviewer has checked it names no real person.
- `tests/deck2ts.test.ts`: the block is what the committed deck writes, row for row, and every
  filler of the deck is on the committed list.
- `tests/gigi-voice.test.ts`, `tests/talks-voice-data.test.ts`: tags, voices, clip table and
  manifest agree.

## Changing the deck

1. The content team edits their `deck-final.json` and runs the validator until it passes. Copy
   it over `docs/talks/kickoff/deck-final.json` (and their `fillers.json` over
   `docs/talks/kickoff/fillers.json` when a filler changed).
2. A changed clip: the content team changes its span in `voice-clips.json` and `voice.json`.
   Copy `voice.json` to `tools/assets/voice.json`, then cut and pin:
   `uv run python -m tools.assets.voice --pin --root <main checkout>` (`--root`: a worktree reads
   the main checkout's inbox). The content team checks the new clip by ear and speech
   recognition, and the validator passes again.
3. Write the block: `node apps/web/scripts/deck2ts.mjs docs/talks/kickoff/deck-final.json
   apps/web/src/talks/gigi.data.ts`. Never edit the block by hand: `tests/deck2ts.test.ts` fails
   while the block differs from what the committed deck writes. A dry run that prints the block:
   `node apps/web/scripts/deck2ts.mjs <deck.json> --voice <their voice.json>`.
4. Run `pnpm -r typecheck` and `pnpm test`.

## How Gigi checks it in the beta

1. Open the beta with `?intro=0&talk=kickoff`: the talk starts at once. In the game E at Gigi
   opens it during the story step `hear-kickoff` (Monday, 09:00); `?step=hear-kickoff` starts
   the story there, without the intro, the cohort seated in the courtyard.
2. Space or Enter shows the next line, the arrow keys change the slide, 1 to 3 answer a card, B
   opens the Builder note, S skips, Esc leaves. Each of his lines plays its clip under the subtitle,
   tagged "Gigi's own voice"; the filler shows as text.
3. Felix forwards him the note in `GIGI-FILLERS.md`: the 38 cuts with their place in his reading,
   and the filler. He can approve the filler, change it, strike it, or record it himself (a phone
   voice memo is enough).
4. He tells Felix. Felix records the sign-offs in `docs/talks/kickoff/fillers.json` (and the
   content team's copy); a cut he wants changed or dropped goes through the content team, then
   into the game as above.

## Withdrawing his voice

- At once, for everyone: set `VOICE_ON.gigi` to `false` in `apps/web/src/talks/voice.data.ts`
  (outside the generated table). Every clip of his stays silent; his lines stay as text, without
  the tag. `tests/talks-voice-data.test.ts` pins the switch to `true`: change both in one
  reviewed commit, then deploy.
- Take the clips off the asset host (`assets/audio/voice/gigi/`).
- One clip: drop it from `voice.json` and its line from the deck, then pin and write the block as
  above.
- For one session: `?voice=0`.
- If he withdraws more than his voice, the deck goes back to the content team.
