# Editing Week 1 in the CDE

The Common Data Environment (CDE) puts the screenplay, playable lines, cast and assets side by side. Decide what you want to change first. A scene draft, a line the player sees and a review note each have a separate save action.

## Open the editor

On Linux, run `./dev.sh cde` from the repository root on your working branch. On any
platform with the [dependencies installed](DEVELOPMENT.md#getting-started), you can also run

```sh
corepack pnpm cde
```

Open [Scene 01](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/01). Keep the editor on loopback. Each tab starts in **Proposals only**. Saving queues a change in your browser. Choose **Export** before closing the tab, especially if browser storage is disabled. The editor never commits, pushes or opens a pull request.

The default port is fixed. If 5190 is busy, run the following from `apps/web/` and open [Scene 01 on 5191](http://127.0.0.1:5191/cde.html?theme=local#/screenplay/01).

```sh
corepack pnpm exec vite --config vite.cde.config.ts --port 5191 --strictPort
```

Missing models or blank maps usually mean the checkout lacks generated assets. Set `CDE_PUBLIC` to the absolute path of a prepared `apps/web/public/` directory and restart the editor. This changes where previews load from. Owner-signed saves still target the checkout running Vite.

## Review a scene

Open [Tuesday’s market](http://127.0.0.1:5190/cde.html?theme=local#/screenplay/06). Compare the two replies to the sardine relay. Who receives the message when the scooter is out of reach?

| Goal | Action | Target of the proposed change |
| --- | --- | --- |
| Propose a different joke or camera cue | Choose **Edit scene**, then **Queue scene** (**Save scene** for the connected owner) or **Ctrl+S**. | Only the scene body in [W1-SCREENPLAY.md](W1-SCREENPLAY.md). |
| Change an instruction in the game | Click an editable line in the **Game text** column. Leave the field to save or press **Esc** to cancel. | The corresponding source string, for example in `apps/web/src/week1/heist/market-relay.data.ts`. |
| Request artwork or flag a question | Open **Scene notes** and add a task, discussion or note. | A board entry in `docs/cde/board.json` linked to that scene. |

An asterisk marks a draft still in this tab. Save before reloading. On a conflict, copy your text, reload the latest version and reapply only the intended change. The editor refuses to overwrite a scene another writer changed.

Use **Full draft** for the introduction and handoff. Keep all ten `## 01 · Title` through `## 10 · Title` headings in order, followed by `## Production handoff`. Use `###` or deeper inside scenes. Renaming a heading can disconnect its board notes.

The linked-source count measures coverage. Alternative replies can appear together, and a related script can span several days. Play the relevant branch in the development game, inspect `git diff` and run the [checks](DEVELOPMENT.md#verification). Rebuild a packaged demo to include source edits.

## Find related material

- **Missions** shows the objective chain. **Map** locates the scene and nearby actors.
- **NPCs** shows a speaker’s model, rig and permission notes. **Assets** previews files. **Media** flags missing or stale recordings. The original kick-off and generated voice table are locked. Follow [Writing](WRITING.md) for dialogue limits.
- **Lore** searches source strings and opens documents. Only Markdown under `docs/` is writable here. **Open** tracks outstanding questions. **Structure** shows modules, dependencies and recent commits.

## Submit a proposal through GitHub

Contributors and agents can review scenes without a Nostr account. Export the queue as
`cde-changes.json` and review it before sharing. Issues in the public repository are visible to everyone.
Keep private drafts out of public issues. You can also apply the file on your working branch.
From the repository root, run the following with the path to your export.

```sh
node apps/web/scripts/cde.ts apply cde-changes.json
```

This offline command uses your local filesystem permissions. Review each `ok` or `skip`
and inspect `git diff` before choosing **Clear**. Exit code 1 means some edits were skipped
and others may have landed. Code 2 indicates an unreadable input. Play the affected scene
and [open a pull request](../CONTRIBUTING.md). Keep the export out of the commit.

## Configure direct saves on the internal editor

The owner sets one public key in the internal clone's local Git configuration. This setting
is shared by its linked worktrees. Replace the placeholder with the owner's public npub.

```sh
git config --local secsim.cdeOwnerNpub "<YOUR_PUBLIC_NPUB>"
corepack pnpm cde
```

Restart the editor after any key change. A missing, invalid or duplicate setting leaves
the server in proposal mode. To disable direct saves, remove the setting with
`git config --local --unset-all secsim.cdeOwnerNpub` and restart.

1. Open the editor on `127.0.0.1`. Export and clear any pending proposals first.
2. Choose **Connect signer** with the owner account selected in a
   [NIP-07 browser extension](https://github.com/nostr-protocol/nips/blob/master/07.md).
   Keep the private key in the signer. Never paste it into the editor or Git.
3. Each save requests a [NIP-98 signature](https://github.com/nostr-protocol/nips/blob/master/98.md)
   over the local request URL, method and content hash. The server verifies the owner,
   signature and timestamp. It records the event ID in `.cache/cde-saves.sqlite` before
   applying the change, so the same signature cannot be reused. The editor sends no
   events to relays.
4. Review the resulting diff and open a pull request. **Disconnect** returns this tab
   to proposal mode. This check covers editor saves. Filesystem and GitHub permissions
   remain separate.

## Share a private review

`corepack pnpm cde:build` creates a separate snapshot under `.cde-preview/cde/`. It includes repository information and indexed documents. Keep it private and out of the game distribution. For a private preview, place the snapshot’s `cde/` directory beside the game’s `index.html` so its media paths resolve.

A static snapshot only queues proposals. It contains no configured owner key or save
endpoint. For read-only automation, use `node apps/web/scripts/cde.ts index` for the
inventory or replace `index` with `story` for linked dialogue.
