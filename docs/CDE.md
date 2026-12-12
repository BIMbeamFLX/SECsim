# Editing Week 1 in the CDE

The Common Data Environment (CDE) puts the screenplay, playable lines, cast and assets side by side. Decide what you want to change first. A scene draft, a line the player sees and a review note each have a separate save action.

## Open the editor

Complete [Getting started](DEVELOPMENT.md#getting-started), then run this from the repository root on your working branch.

```sh
corepack pnpm cde
```

Open [Scene 01](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/01). The local server writes directly into this checkout. Keep it on loopback. It never commits or opens a pull request.

The default port is fixed. If 5190 is busy, run the following from `apps/web/` and open [Scene 01 on 5191](http://127.0.0.1:5191/cde.html?theme=local#/screenplay/01).

```sh
corepack pnpm exec vite --config vite.cde.config.ts --port 5191 --strictPort
```

Missing models or blank maps usually mean the checkout lacks generated assets. Set `CDE_PUBLIC` to the absolute path of a prepared `apps/web/public/` directory and restart the editor. This changes where previews load from. Edits still go into the checkout running Vite.

## Review a scene

Try [Friday’s workshop](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/09). Compare the instruction before the first serve with the response after the bounce.

| Goal | Action | What changes |
| --- | --- | --- |
| Propose a different joke or camera cue | Choose **Edit scene**, then **Save scene** or **Ctrl+S**. | Only the scene body in [W1-SCREENPLAY.md](W1-SCREENPLAY.md). |
| Change an instruction in the game | Click an editable line in the **Game text** column. Leave the field to save or press **Esc** to cancel. | The corresponding source string, for example in `apps/web/src/table/workshop.data.ts`. |
| Request artwork or flag a question | Open **Scene notes** and add a task, discussion or note. | A board entry in `docs/cde/board.json` linked to that scene. |

An asterisk marks a draft still in this tab. Save before reloading. On a conflict, copy your text, reload the latest version and reapply only the intended change. The editor refuses to overwrite a scene another writer changed.

Use **Full draft** for the introduction and handoff. Keep all ten `## 01 · Title` through `## 10 · Title` headings in order, followed by `## Production handoff`. Use `###` or deeper inside scenes. Renaming a heading can disconnect its board notes.

The linked-source count measures coverage. Alternative replies can appear together, and a related script can span several days. Play the relevant branch in the development game, inspect `git diff` and run the [checks](DEVELOPMENT.md#verification). Rebuild a packaged demo to include source edits.

## Find related material

- **Missions** shows the objective chain. **Map** locates the scene and nearby actors.
- **NPCs** shows a speaker’s model, rig and permission notes. **Assets** previews files. **Media** flags missing or stale recordings. The original kick-off and generated voice table are locked. Follow [Writing](WRITING.md) for dialogue limits.
- **Lore** searches source strings and opens documents. Only Markdown under `docs/` is writable here. **Open** tracks outstanding questions. **Structure** shows modules, dependencies and recent commits.

## Share a private review

`corepack pnpm cde:build` creates a separate snapshot under `.cde-preview/cde/`. It includes repository information and indexed documents. Keep it private and out of the game distribution. For a private preview, place the snapshot’s `cde/` directory beside the game’s `index.html` so its media paths resolve.

A hosted snapshot queues edits in the browser. Use **Export** before closing the tab, especially if browser storage is disabled. In a development checkout, run the following from the root, replacing the last argument with the downloaded file path.

```sh
node apps/web/scripts/cde.ts apply cde-changes.json
```

Inspect each `ok` or `skip` and review the diff before clearing the queue. Exit code 1 means some edits were skipped and others may have landed. Code 2 indicates an unreadable input. For read-only automation, use `node apps/web/scripts/cde.ts index` for the inventory or replace `index` with `story` for linked dialogue.
