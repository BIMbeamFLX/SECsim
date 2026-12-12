# CDE: the development dashboard

A dev-only web page next to the game. It shows the repo as one picture: the world map,
missions, characters, assets, lore, voice and video, open points, modules and git. Humans read
and edit in the page; bots read its JSON index. Named after the Common Data Environment of
ISO 19650. It is not part of the game build and never ships to players.

For: Felix and the cohort writing story and lore, and the agents that build the game.

## Run it

```bash
CDE_PUBLIC=G:/Github/SECsim/apps/web/public corepack pnpm cde   # from the repo root or apps/web
```

- Serves `cde.html` on port 5190; a busy port fails explicitly. To pin a port, in
  `apps/web`: `corepack pnpm exec vite --config vite.cde.config.ts --port N --strictPort`.
- `CDE_PUBLIC` points at the folder that holds `assets/`, `models/` and the baked worlds. It
  defaults to `apps/web/public`. A worktree lacks those git-ignored files: point it at the main
  checkout's `public/`.
- The local server is writable: an edit in the page is written to the working tree at once.
  Git is the audit trail; nothing is committed by the CDE.
- The index is rebuilt at most every 2 s. GitHub data (`gh`) is fetched in the background and
  kept for 5 min (1 min after a failure), so the first index after a start may have none.

## Private preview

Run `pnpm cde:build` for a local snapshot in `.cde-preview/cde`. Keep it out of the
game distribution. For an internal preview, put the game files and the snapshot
beside each other under a separate private root. Never publish the CDE with the beta.
The writable local dashboard is at `http://127.0.0.1:5190/cde.html?theme=local#/missions`.
The Week 1 objectives run Sunday through Friday. The kick-off links to its slide art
and matches the voice manifest, including the skip card. The room and stage list
alternative lines together. Do not treat this list as a transcript of one playthrough.
The generated voice table and the original kick-off script are locked in this editor.

- The build is read-only. It holds a snapshot: `cde/__cde/index.json` and the text of every
  listed document under `cde/__cde/file/<path>`. Lore source files are not copied.
- Game files (models, worlds, fonts) load from `../`, the game build next to it.
- Edits queue in the browser (localStorage). The header shows the count with Export and Clear.
  Export downloads `cde-changes.json`; apply it to a checkout and commit:

```bash
cd apps/web
node scripts/cde.ts apply cde-changes.json
```

  It prints `ok <file>` or `skip <type> <file>: <reason>` per change. Exit code 0: all
  applied, 1: some skipped, 2: unreadable file. A skipped change never stops the others.
  Applying the same file twice changes nothing: string edits print `skip ... Already applied`
  (exit 1), board and doc changes that are already there print `ok` again.
- The CLI works on the checkout it lives in. `CDE_REPO=<root>` points it at another checkout
  (a scratch copy, say); `CDE_PUBLIC` likewise for the asset folder. The dev server ignores
  `CDE_REPO`.
- Media files below `apps/web/src` and `docs` are copied to `cde/__cde/media/<path>`; the dev
  server serves them at the same URL.

## Views

Keys 1 to 9 switch tabs. Routes are hashes, `#/<view>/<args>`.

1. **Open** `#/open/<filter>`: tiles, the board, open points in CLAUDE.md, checks, GitHub.
2. **Map** `#/map/<world>/<place>`: the baked worlds as a 2D map with places, NPCs and counts.
3. **Missions** `#/missions/<ref>`: the story timeline; a unit opens as a script with editable
   lines.
4. **NPCs** `#/npcs/<id>`: every named character with model, rig, consent, place, lines, voice.
5. **Assets** `#/assets/<path>`: every file below the asset base with facts and a preview.
6. **Lore** `#/lore/file/<path>`, `#/lore/doc/<path>/<line|heading>`: lore strings and
   documents, both editable.
7. **Media** `#/media/...`: voice-over and video work lists.
8. **Structure** `#/structure`: git as CDE states, the pipeline, modules, documents, commits.

9. **Screenplay** `#/screenplay/01` opens the Week 1 scene desk. Use `CDE-W1.cmd` from
   a development checkout on Windows, then open the local link it prints.

### Reviewing Week 1

- Select a scene in the left column. The middle column reads `docs/W1-SCREENPLAY.md`.
  **Edit scene** opens just its Markdown body. **Ctrl+S** or **Save scene** updates the
  draft. An asterisk marks unsaved edits while you switch scenes in this tab. Save before
  closing it. Open **Full draft** for titles, performance notes and the production handoff.
- The right column shows the current game, including hints and alternative replies. The
  count measures linked sources, not production readiness. Additional scripts can span
  multiple days. Click an editable line to change it in the game source. Leaving the field
  saves it, **Esc** cancels. The original kick-off remains locked. Rebuild to update a demo.
- Use **Scene notes** for tasks, discussion and asset requests. Hosted edits stay in the
  export queue. Local changes remain in the development checkout for the next PR.

## For bots

Bots read, humans edit in the page, all work lands in the repo. A bot never writes through
the page; it edits files and commits like any change.

Read the index:

```bash
cd apps/web && node scripts/cde.ts index > index.json   # or GET <cde>/__cde/index.json
```

Top-level fields (`CdeIndex` in `apps/web/scripts/cde.ts` is the schema):

| Field | Content |
| --- | --- |
| `generatedAt` | ISO time of the build of this index |
| `writable` | true on the local server, false in the hosted build |
| `git` | branch, head, dirty (porcelain rows), last 20 commits, local branches with ahead/behind main, `main` (hash, date, subject of the trunk), up to 30 tags, open `prs` and `issues` (null when `gh` gave no answer) |
| `modules` | top-level folders of `apps/web/src` (client) and `tools`: files, lines, header sentence, tests that import or name them |
| `docs` | README, CLAUDE, CONTRIBUTING, apps/web/ARCHITECTURE and `docs/**/*.md`: title, lines, bytes, last commit date, headings |
| `assets` | every file below `assets/` and `models/` of the public folder: kind, bytes, GLB facts (triangles, joints, clips, ...) |
| `media` | `voice` and `videos` by the convention below, `other` audio and video in public, src and docs |
| `worlds` | world folders that hold a `meta.json` |
| `lore` | lore files with their prose strings: line, text, context, speaker; `hash` of the file; `tests` that name its path |
| `board` | items of `docs/cde/board.json` |
| `openInCanon` | lines of CLAUDE.md marked open or unconfirmed, and the assumption bullets |
| `codeTodos` | TODO and FIXME comments in `apps/web/src` and `tools` |

Read the story (the units the Missions, NPCs and Media views show):

```bash
cd apps/web && node scripts/cde.ts story > story.json   # or GET <cde>/__cde/story.json
```

The CLI starts Vite without a port to load the game data modules; `CDE_PUBLIC` points at the
asset folder as for `index`. Schema: `StoryExport` in `apps/web/src/cde/story-export.ts`.

| Field | Content |
| --- | --- |
| `units` | every unit: `ref`, `group` (`intro`, `sunday`, `monday`, `w1`..`w6`, `talks`, `other`), title, summary, `placeNr`, file and line, `people` (speak), `at` (stand at its place), `named` (named in its texts, silent), videos, `lines` |
| `units[].lines` | `speaker` as the data writes it, `known` (false: the data does not say who), `personId`, text, file, line (set when the literal is editable), `hash` (voice file name), `voice` (recording path or null), `expected` (where the recording belongs) |
| `people` | every named character: id, name, source (`npc`, `roster`, `story`, `listed`), consent, model, placeNr, NPC talk lines |
| `places` | unit refs by place nr |
| `voice` | `total` and `voiced` distinct (speaker, text) pairs, `stale` recordings, `unknown` texts without a known speaker |

A week unit (`week:<n>`) holds the brief from `missions/rules.ts` and the player-facing texts
of its stage in `missions/games.ts` (`GAMES[n-1]` and the functions it calls; the index lists
them as `lore[].stages` and tags each string with `fn`). Stage texts have no speaker in the
data, so they are `known: false`.

### Refs

One string names a thing across views and the board:

| Ref | Thing |
| --- | --- |
| `place:<nr>` | a mission place (`world/locations.json`) |
| `npc:<id>` | a named character |
| `asset:<path>` | a file below the asset base |
| `doc:<path>#<heading>` | a document, optionally one heading |
| `canon:<line>` | a line of CLAUDE.md |
| `intro:<segment>`, `obj:<id>`, `week:<n>`, `talk:<id>`, `script:<file>` | story units (`apps/web/src/cde/story.ts`) |
| `media:voice`, `media:video` | the voice and video work lists |

Tests use `test:<key>` and remove their items again.

Speakers: a speaker name maps to a character by `SPEAKER_ALIASES`, else by the slug of a
character's id or name. `SPEAKER_ROLES` lists speakers that are a role, not a character (the
player, whoever stands nearest, the phone). Both are in `apps/web/src/cde/people.data.ts`.
Every row of `PEOPLE` there is a character entry, with or without a model. Where a data file's
shape does not name the speaker, `FIELD_SPEAKERS` in `apps/web/scripts/cde.ts` does, one rule
per verified field (FLX600's quips, Mapsky's daily lines, the taxi talk, Gigi's navigation and
walk calls). Texts still without a speaker are listed under `#/media/unknown`.

### Changes

`POST __cde/change` with a JSON body (same origin only, at most 2 MB). One of:

```ts
{ type: 'string', file, line, old, text, base? }   // one lore string
{ type: 'doc', file, base, text }                  // a whole document
{ type: 'board', op: 'put' | 'remove', item }      // a board item
```

- 200 `{ ok, file }`; 409 `{ error }` when refused; 400, 403, 413 for a bad request.
- `string`: `file` is a lore file: below `apps/web/src`, not `src/cde`, named `*.data.ts`,
  `*.words.ts`, `lines.ts`, `quotes.ts`, `data.ts` or `rules.ts`. `base` is the
  `LoreFile.hash` the edit was made on (sha1 hex, 12 chars, of the LF text). When it matches
  the file, the literal with the old text must be on `line`. Without it, or when the file
  changed, the old text must be unique in the file and the new text not there yet. Empty text
  is refused.
- `doc`: `file` is `docs/**/*.md`. `base` is the hash of the text the edit started from; a
  file changed on disk since then is refused. Line endings and BOM of the file are kept.
- `board`: see below. Nothing else is writable.

## Media convention

Decided by Felix, 2026-11-29. The game does not play these files yet. Below the asset base:

- Voice: `assets/audio/voice/<speaker-slug>/<hash>.ogg` (mp3, opus and wav also count).
  `hash` is the sha1 hex (12 chars) of the line text, so an edited line leaves its old
  recording stale without bookkeeping. The slug is the speaker name in lower case, accents
  stripped, other characters as `-` (`Avó Lurdes` -> `avo-lurdes`).
- Video: `assets/video/<unit-key>/<name>.webm` or `.mp4`; the unit key is the unit ref with
  `:` and `/` as `-` (`week:1` -> `week-1`).

## Board

`docs/cde/board.json`, created on the first item:

```json
{ "items": [ { "id": "mx1shsewy5y0", "kind": "discuss", "text": "...", "ref": "npc:gigi",
  "status": "open", "by": "user:felix", "at": "2026-11-29T12:02:44.927Z" } ] }
```

| Field | Rule |
| --- | --- |
| `id` | 4 to 40 of `A-Z a-z 0-9 _ -` |
| `kind` | `todo`, `discuss` or `note` |
| `text` | not empty, at most 8000 characters |
| `ref` | optional, at most 400 characters (see Refs) |
| `status` | `open` or `done` |
| `by` | `user:<name>` for people (the page asks once per browser), `auto:<tool>` for tools |
| `at` | ISO time of the last change |

`put` adds or replaces by id, `remove` drops by id. A file that does not parse shows as one
note in the index and refuses every write until it is fixed by hand.
