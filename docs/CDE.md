# Editing Week 1 in the CDE

Open a scene, click a line or write a character note. Drafts stay local to your computer.
Everyone submits reviewed changes through a GitHub pull request.

## Open the editor

On Linux, run `./dev.sh cde` from the repository root on your working branch. On any
platform with the [dependencies installed](DEVELOPMENT.md#getting-started), you can also run

```sh
corepack pnpm cde
```

Open [Scene 01](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/01) on loopback.
If browser storage is disabled, choose **Details → Export JSON** before closing the tab.
The editor never edits project files, commits, pushes or opens a pull request.

The default port is fixed. If 5190 is busy, run the following from `apps/web/` and open [Scene 01 on 5191](http://127.0.0.1:5191/cde.html?theme=local#/screenplay/01).

```sh
corepack pnpm exec vite --config vite.cde.config.ts --port 5191 --strictPort
```

Missing models or blank maps usually mean the checkout lacks generated assets. Set `CDE_PUBLIC` to the absolute path of a prepared `apps/web/public/` directory and restart the editor. This changes where previews load from.

## Recover a draft

Edits are saved in the current browser profile as you type. The local development
editor also saves up to 50 versions in `.cache/cde-drafts.sqlite` in this checkout.
The backup runs after a short pause and when you queue an edit. Wait for the check mark on **Backups**
before closing. Use **Backups → Restore** to recover a version after a refresh, a
browser reset or an accidental discard. Reopen the edited field to resume typing.

The static preview has browser storage only. If the browser blocks storage or the
backup fails, keep the tab open and export the queued edits. Export excludes unfinished
fields. A backup is local to this machine and will not survive loss of the disk.

## Review a scene

[Story](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/06) opens Tuesday’s market.
Choose **Edit scene** to write, then **Queue scene** or **Ctrl+S**. The text here is
the screenplay. **Scene notes** holds questions for the team.

[Dialogue](http://127.0.0.1:5190/cde.html?theme=local#/dialogue/06) stays on the selected scene.
Click a spoken line to edit what players see. Click away to queue it, or press **Esc** to
cancel. Press **Ctrl+Enter** to queue a recovered line. Protected recordings, captions
and ambiguous text are read-only here. Try the two replies at the sardine stall.

[Characters](http://127.0.0.1:5190/cde.html?theme=local#/characters/scarf) opens Scarf’s page.
Search by name or select a speaker in **Dialogue**. Choose **Edit lore** and **Queue lore**
to update the [character book](CHARACTERS.md). Select an example to visit the scene.
Check permission before writing new lines for real participants.

An orange dot marks a draft you still need to queue. Only queued changes go to the agent.

## Find related material

**Details** opens the map, missions, cast models, assets, media, project structure and review
board. **All text** searches the full source and opens documents. **Full draft** below any
scene opens the introduction and handoff. Keep the ten numbered headings in order and
use third-level headings or deeper inside a scene. See [Writing](WRITING.md) for line limits.

## Submit a pull request

Choose **Agent review → Copy agent task**. The editor saves the queued edits to a
uniquely named JSON download and copies a matching request. Paste it into your local
agent. If the agent runs elsewhere, inspect the file and attach it. The export can
include entire documents. The editor never uploads it. Unfinished drafts stay local.

The default request is review only. To request a draft PR, tick the box before copying.
The [agent guide](../AGENTS.md) covers the remaining steps. For a manual review, work
on a topic branch and run the following from the repository root with the actual path.

```sh
node apps/web/scripts/cde.ts check "/path/to/cde-changes.json"
```

Stop on any error. Check the text and permissions, then apply only the reviewed file.

```sh
node apps/web/scripts/cde.ts apply "/path/to/cde-changes.json"
git diff --check
git diff
```

Resolve skipped edits before clearing the queue. Play the affected scene, run the
[checks](DEVELOPMENT.md#verification) and [open a draft PR](../CONTRIBUTING.md#submit-a-pull-request)
against `BIMbeamFLX/SECsim:main`. Commit only the intended project files.

## Share a private review

`corepack pnpm cde:build` creates a separate snapshot under `.cde-preview/cde/`. It includes repository information and indexed documents. Keep it private and out of the game distribution. For a private preview, place the snapshot’s `cde/` directory beside the game’s `index.html` so its media paths resolve.

Snapshots use the same browser queue and export workflow. For read-only automation,
run `node apps/web/scripts/cde.ts index` from the repository root for the inventory
or replace `index` with `story` for linked dialogue.
