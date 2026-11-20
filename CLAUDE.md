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
- "Timechain" statt "Blockchain". Bitcoin nie "Krypto" nennen.
- SI-Einheiten, Annahmen kennzeichnen.

## Vorsicht

- Echte Personen als Spielfiguren nur per Opt-in (Registrierung auf Street of SEC).
- Name und Inhalte nutzen die Marke Sovereign Engineering: laut Felix erlaubt, Klärung mit Gigi offen. Bis dahin nichts öffentlich.
- Eigene Konzepte von Felix (BauBlock, Pilot Gemeinwert, eigene Workflows) gehören nicht in öffentliches Material.
- Lizenzen der Datenquellen stehen in `docs/RECHERCHE.md`. GlobalBuildingAtlas ist nicht-kommerziell.
