# CLAUDE.md — SEC Simulator

Lies zuerst `README.md`, dann `docs/KONZEPT.md` und `docs/VORARBEIT.md`.

## Was das ist

Browser-Spiel, Lebenssimulator über die Sovereign Engineering Cohort (SEC) auf Madeira.
Auslieferung als Napplet (Nappelin). Felix nannte es im Diktat "Sack Simulator", gemeint ist SEC.

## Feste Entscheidungen von Felix

- Browser-Game, kein Download. Soundtrack ist Rap.
- **Keine Gewalt.** Nur Lustiges: Wasserschlacht, Tischtennis (Pflicht), Minispiele.
- Wissensvermittlung ist der Kern.
- Welt: **echtes Gelände, Stadt ähnlich und schön, nicht identisch.** Keine Scans, keine Drohne. Daten von überall, wo die Lizenz es erlaubt (siehe Interview).
- **21 Missionsorte** werden einzeln in Blender gebaut, der Rest ist offene Welt.
- Mobilität: **zu Fuß, Motorrad, Boot, Piratenschiff.** Kein Fliegen. Das Piratenschiff ersetzt die Yacht.
- Wochenprogramm: W1 und W2 heißen "Maps" (Insider, wird im Spiel nicht erklärt), Inhalt sind Bitcoin- und Nostr-Basics. W3 Napplets, W4 Mesh, W5 FIPS, W6 geheimes Finale.
- Endmission: FIPS-Mesh über die ganze Insel. FIPS = "Free Internetworking Peering System", in der Kohorte "Fuck IPs".
- Reihenfolge: **zuerst die offene Welt spielbar**, das ist der kritische Pfad. Geschichte wird später geskriptet.
- Felix will **3D-Assets**, nicht nur Moodsheets.

## Entscheidungen aus dem Interview 2026-11-20

- **Maßstab:** 1:1, Höhe echt, für den ersten Ausschnitt. Inselmaßstab bleibt offen.
- **Erster Ausschnitt:** Bucht von Funchal mit Monte. 8 der 21 Orte. Rest der Insel als Fernkulisse.
- **"Spielbar" heißt:** Laufen und Sprinten mit Kollision, Ufer gesperrt, Missionsorte als Marker. Fahrzeuge später.
- **Zielgerät:** Desktop, Budgets mobiltauglich. Touch später.
- **Technikbasis (Hypothese bis zum Starttest):** eigener Three.js-Client in SECsim nach Vorbild PalaceOfCulture, terrDVM `terrain-engine` liefert Gelände- und Gebäude-Meshes.
- **Starttest:** `apps/web` und `apps/player` nur in Kopien oder Worktrees starten, Originale nicht anfassen. Erst mit Node 24 probieren. Node 25 installieren braucht ein eigenes Ja.
- **Code-Übernahme:** Snapshot kopieren, Herkunfts-Commit notieren.
- **Repo:** privates GitHub-Remote. Push erst nach Ja von Felix.
- **Asset-Stil:** stilisiert, einfache Texturen. "Welt möglichst echt" aus `docs/KONZEPT.md` gilt nicht mehr.
- **Asset-Bau:** alle Wege erlaubt: Claude in Blender, KI-Generierung, CC0-Kits als Platzhalter, Felix modelliert selbst.
- **Missionsorte:** nur die 8 im Ausschnitt werden jetzt festgelegt, Koordinaten gegen OSM prüfen. Festung und Seilbahn-Talstation sind Landmarken in Hafen und Altstadt.
- **Game opening (Felix, 2026-11-20):** sign up on a website, receive an invitation email to Madeira, fly in with a visible approach and landing at the airport, Gigi picks you up with a scooter (with a trailer) and lets you ride it, you drive to your flat, move in, meet two flatmates (to be anonymised), then the cohort starts. Hosts in order: Gigi, then Pablo, then a Captain (name still to come from Felix).
- **Flats:** two, swapped once during the cohort. Old Town flat with an inner courtyard; harbour-area flat by the sea with a roof terrace. Plus the cowork.
- **Week rhythm correction:** Monday is the Walk, always followed by a barbecue outdoors with minigames (e.g. drone flying, mountain-bike downhill). Replaces the earlier assumption of a Tuesday walk.
- **Learning is optional (Felix, 2026-11-20):** every learning unit is optional, so OGs who already know the tech can just play, while newbies get the lessons. Lessons must be fun in their own right. Progress never hard-blocks on a lesson; a skipped lesson offers a funny shortcut or someone who solves it for you.
- **Fast movement (Felix, 2026-11-20):** besides the scooter, faster ways to cross the old town: a skateboard or kick scooter (good when moving as a group), sprinting, and silly gimmicks such as a wall-climbing mode (working name "gecko mode"; no trademarked hero names). Climbing is not flying.
- **Opening as a cinematic (Felix, 2026-11-20):** a cinematic intro picks the player up from a grey 9-to-5 job and carries them into the SEC world, ending with the arrival at the airport. Signup, invitation and other teaching content move into the open-world play later, as in a good open-world game.
- **Principle over protocol (Felix, 2026-11-20):** the player should understand the principle of each technology and how they work together, not the technical detail. Everyday pictures in dialogue and puzzles; field names, NIP/BOLT numbers and raw data only in an optional Builder notebook.
- **Collectibles (Felix, 2026-11-20):** the player collects a tech stack in the world (e.g. a Bitaxe, a Meshtastic radio, a router, a Bitcoin node). Each collectible links to the real product or project on the internet, so players can find and build it themselves. Prefer open-source hardware and projects, link to the official project page, no affiliate links, no paid placement.
- **Satire (Felix, 2026-11-20):** missions treat shitcoins, NFTs, banks and similar satirically. Use fictional projects, tokens and banks (invented names), not real companies or people, so the satire hits the pattern, not a named target.
- **Tone and goal:** funny first, nerd and artist jokes, a life simulator that teaches Bitcoin, Nostr and what the cohort does. Not linear. Minigames wanted: a card game (in the pipeline), billiards, table tennis (fallback: a Pong-style game).
- **Cowork building (Felix, 2026-11-20):** a beautiful old building, 4 storeys, plus a 1-storey annex of double height where presentations, talks and Demo Day happen. A covered inner courtyard in Latin American style; every Friday a barbecue there after Demo Day (in addition to the Monday barbecue after the Walk). Interiors: old-building charm with cyberpunk tech (routers, laptops, cables, screens).
- **Gigi and Pablo (Felix, 2026-11-20):** Gigi is fine to use, in his green suit (registered on Street of SEC; Felix expects him to promote the game if it is good). Pablo has no avatar yet and his opt-in is still open: Felix checks with him. Until then Pablo is a placeholder host without likeness.
- **Organisers and captains (Felix, 2026-11-20):** the SEC organisers are Gigi, Pablo and Jin (Jin is on the Street of SEC roster). The cohort has 21 participants; every week a different participant is captain, so 6 of the 21 serve as captain over the six weeks. There is no single fixed "Captain" character. The player becomes captain in week 6 (the secret finale). The pirate ship is in play from week 1 (not unlocked later). Week 6 finale (Felix, 2026-11-20, secret from players): the FIPS network goes global. The cohort finds an old submarine that still runs, builds a balloon launch station into it, and launches orange weather balloons carrying mesh transmitters, which form a global FIPS network. The submarine joins the vehicles for week 6; balloons are devices, the player still never flies. Network scale grows step by step (Felix): cowork, then the district, then the city, then the weekly Walk locations with transmitters on mountain peaks, then a test balloon in week 5, then global in week 6. The submarine arrives with an invented character, an eccentric antivirus tycoon type (decided by Felix 2026-11-20: fictional, no real name or likeness). Traits: hacker, cypherpunk, anti-state, eccentric showman, paranoid about surveillance. Throughout weeks 1 to 5 the player keeps receiving cryptic messages (from him) that hint toward week 6. Further details come from Felix; do not invent them.
- **Street of SEC roster (Felix, 2026-11-20):** the characters on https://sec1.citadel-resources.com/lore.html may be used 1:1 as game characters (registration counts as opt-in): SECrab, Gigi, FLX600, Franchovy, BrainOrb, Honeybadger, Shadrach, Salt Monster, Farmer, handpacker, BitBlitBoi, Jin, Megatron. Rigged game versions (24 joints, idle/walk/run, about 0.7 to 1.5 MB, meshopt) of 11 of them exist under `G:\Github\naped_snow\local-models\blossom`; the id-to-file map is `G:\Github\naped_snow\local-models\game-models.json`. BrainOrb and SECrab are unrigged bodies (orb, crab). The Blossom originals (about 10 to 14 MB, unrigged) are only reference.
- **Barbecues are run by the SEC chef** (Felix, 2026-11-20). Who that is: open (assumption until confirmed: Franchovy, whose roster tagline is a chef).
- **Characters:** reuse the Street of SEC characters; locate their files before modelling anything new.
- **Compact collage island (Felix, 2026-11-20):** the whole island is playable but as small as possible while keeping Madeira's character. Do not scale geometry; cut and splice ("zusammenstutzen"): Funchal bay stays 1:1, each landmark keeps its real 1:1 terrain patch, and the land between them is cut out so distances shrink. Include the airport (playable, not only in the intro), all mission places 10 to 21, and the highest mountains right behind Funchal (Pico Ruivo, the highest, and Pico do Arieiro). Seams are hidden by tunnels, ridges and valleys, as Madeira's real roads do.
- **Landmarks (2026-11-20):** no scans, not even for landmarks. Build each from OSM footprint and parts, details in Blender after freely licensed reference photos (photos are reference only, never textures).
- **Location 5 is the Barreirinha Bar Café** (OSM way 202171703) next to Igreja do Socorro (way 167240961), Largo do Socorro. Key location: model bar, church, viewpoint and the beach complex below at the highest detail of all places.
- **Coworking und Unterkunft:** fiktiv, an plausibler Stelle im Zentrum.
- **Termin:** Selbstziel, begehbare Bucht bis ca. 2026-12-04.
- **Napplet:** erst normale Web-App, Napplet-Hülle sobald die Bucht begehbar ist.
- **Datenquellen:** so viele Daten wie erlaubt, auch Overture mit Google-Anteil. Grenze ist die Lizenz, nicht die Herkunft. Google 3D Tiles bleiben laut `docs/RECHERCHE.md` unzulässig.
- **Name und Marke:** Felix sagt, der Name darf verwendet werden. Klärung mit Gigi offen (Auslegung Claude: Felix klärt das selbst).
- **Fahrzeug (2026-11-20):** das Motorrad ist ein orangefarbener Bitcoin-Roller im Vespa-Stil. Fertige Modelle vor Neugenerierung suchen. Essentielle Items und Assets entstehen mit Meshy.
- **Avatare:** sind von Felix, Quelle `G:\Github\street-of-sec-assets`.

## Annahmen von Claude, noch nicht bestätigt

- Aufteilung W1 = Bitcoin, W2 = Nostr.
- Tagesplan Mo Kick-off, Di Walk, Mi Workshops, Do Bauen, Fr Demo Day.
- Die 13 Missionsorte außerhalb des ersten Ausschnitts und alle Koordinaten.
- Ringschluss mit "Internet ausstecken" am Demo Day von W5.

## Sprache und Begriffe

- Mit Felix Deutsch, kurz und direkt. Technische Begriffe aus Bitcoin/Nostr auf Englisch.
- **Alles im Repo und im Spiel ist Englisch** (Entscheidung 2026-11-20): Docs, README, Code, Kommentare, Commit-Messages, UI-Texte, Ortsnamen, Dialoge. Kein Deutsch. Nur das Gespräch mit Felix bleibt Deutsch.
- "Timechain" statt "Blockchain". Bitcoin nie "Krypto" nennen.
- SI-Einheiten, Annahmen kennzeichnen.

## Vorsicht

- Echte Personen als Spielfiguren nur per Opt-in (Registrierung auf Street of SEC).
- Name und Inhalte nutzen die Marke Sovereign Engineering: laut Felix erlaubt, Klärung mit Gigi offen. Bis dahin nichts öffentlich.
- Eigene Konzepte von Felix (BauBlock, Pilot Gemeinwert, eigene Workflows) gehören nicht in öffentliches Material.
- Lizenzen der Datenquellen stehen in `docs/RECHERCHE.md`. GlobalBuildingAtlas ist nicht-kommerziell.
