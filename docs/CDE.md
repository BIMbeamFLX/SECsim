# Editing Week 1 in the CDE

The Common Data Environment (CDE) puts the screenplay, playable lines, cast and assets
side by side. Drafts stay local to your computer. Everyone, including
the repository owner and agents, submits changes through a GitHub pull request.

## Open the editor

Complete [Getting started](DEVELOPMENT.md#getting-started), then run this from the repository root on your working branch.

```sh
corepack pnpm cde
```

Open [Scene 01](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/01) on loopback.
Choose **Export** before closing the tab, especially if browser storage is disabled.
The editor never edits project files, commits, pushes or opens a pull request.

The default port is fixed. If 5190 is busy, run the following from `apps/web/` and open [Scene 01 on 5191](http://127.0.0.1:5191/cde.html?theme=local#/screenplay/01).

```sh
corepack pnpm exec vite --config vite.cde.config.ts --port 5191 --strictPort
```

Missing models or blank maps usually mean the checkout lacks generated assets. Set `CDE_PUBLIC` to the absolute path of a prepared `apps/web/public/` directory and restart the editor. This changes where previews load from.

## Recover a draft

Edits are saved in the current browser profile as you type. The local development
editor also saves up to 50 versions in `.cache/cde-drafts.sqlite` in this checkout.
The backup runs after a short pause and when you queue an edit. Wait for **Backed up**
before closing. Use **Backups → Restore** to recover a version after a refresh, a
browser reset or an accidental discard. Reopen the edited field to resume typing.

The static preview has browser storage only. If the browser blocks storage or the
backup fails, keep the tab open and export the queued edits. Export excludes unfinished
fields. A backup is local to this machine and will not survive loss of the disk.

## Review a scene

Open [Tuesday’s market](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/06). Compare the two replies to the sardine relay. Who receives the message when the scooter is out of reach?

| Goal | Action | Target of the proposed change |
| --- | --- | --- |
| Propose a different joke or camera cue | Choose **Edit scene**, then **Queue scene** or **Ctrl+S**. | Only the scene body in [W1-SCREENPLAY.md](W1-SCREENPLAY.md). |
| Change an instruction in the game | Click an editable line in the **Game text** column. Leave the field to queue the edit or press **Esc** to cancel. | The corresponding source string, for example in `apps/web/src/week1/heist/market-relay.data.ts`. |
| Request artwork or flag a question | Open **Scene notes** and add a task, discussion or note. | A board entry in `docs/cde/board.json` linked to that scene. |

An asterisk marks a scene edit you still need to queue. Queue it before exporting.
If the scene has changed, copy your text, reload the latest version and reapply your edit.

Use **Full draft** for the introduction and handoff. Keep all ten `## 01 · Title` through `## 10 · Title` headings in order, followed by `## Production handoff`. Use `###` or deeper inside scenes. Renaming a heading can disconnect its board notes.

The linked-source count measures coverage. Alternative replies can appear together,
and a related script can span several days.

## Find related material

- **Missions** shows the objective chain. **Map** locates the scene and nearby actors.
- **NPCs** shows a speaker’s model, rig and permission notes. **Assets** previews files. **Media** flags missing or stale recordings. The original kick-off and generated voice table are locked. Follow [Writing](WRITING.md) for dialogue limits.
- **Lore** searches source strings and opens documents. You can propose document edits for Markdown files under `docs/`. **Open** tracks outstanding questions. **Structure** shows modules, dependencies and recent commits.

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
