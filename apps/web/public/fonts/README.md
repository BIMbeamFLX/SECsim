# Fonts of the intro comic

The menus and the HUD use Inter and Chakra Petch, built by `tools/assets/fonts.json` into the
gitignored `public/assets/fonts/` (`docs/ASSETS.md`, UI fonts). This folder is only for the
intro office's comic lettering below.

Status 2026-11-22: **not downloaded yet.** Fetching the files needs Felix's yes. Until they are
here, the lettering (`src/cinematic/engine/lettering.css`) uses installed copies of the same
fonts if present and otherwise the generic families `cursive`, `fantasy` and `monospace`; no
brand font is named.

| Use | Font | Licence | Source folder in github.com/google/fonts |
| --- | --- | --- | --- |
| Sound words, titles, minigame verbs | Bangers | SIL Open Font License 1.1 | `ofl/bangers` |
| Balloons, captions, phone | Comic Neue (Regular, Bold) | SIL Open Font License 1.1 | `ofl/comicneue` |
| Zine typewriter | Special Elite | Apache License 2.0 | `apache/specialelite` |
| Handwriting: napkins, labels, margin notes | Patrick Hand | SIL Open Font License 1.1 | `ofl/patrickhand` |

When the files are added (INTRO.md section 6.5):

0. **The subset must keep Latin-1.** Several names in the game carry diacritics — the Momo quote
   in `src/cinematic/script/quotes.ts` has "genügt" — so a plain ASCII "Latin" subset would drop
   `ü`, `ö`, `ä` and `ß` and render them as blanks. Keep at least U+00C0–U+00FF. Verify by loading
   the woff2 and checking that `ü` has a nonzero glyph, not by trusting the subsetter's label.
1. Convert each `.ttf` to a Latin-subset `woff2` (about 150 KB together, assumption) and put them
   here as `bangers.woff2`, `comic-neue-400.woff2`, `comic-neue-700.woff2`,
   `special-elite.woff2`, `patrick-hand.woff2`.
2. Copy the licence file of each folder next to it (`OFL-bangers.txt`, `OFL-comicneue.txt`,
   `LICENSE-specialelite.txt`, `OFL-patrickhand.txt`), checked again at download time, and note
   source URL, version and date in this file.
3. Add `url(...)` sources after the `local(...)` ones in the `@font-face` rules of
   `lettering.css` and preload them at the start screen.
4. Add the credits through `tools/assets/credits.py` (`credits.json` is generated, never edited
   by hand).
