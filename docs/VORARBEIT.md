# Vorarbeit in bestehenden Repos

Stand 2026-11-20. **Nur ein Überblick.** Gelesen wurden die Verzeichnisstruktur, die README
beider Repos, `CLAUDE.md` von PalaceOfCulture und die Anfänge von drei Planungsdateien in
terrDVM. Kein Code wurde geöffnet, nichts wurde ausgeführt. Alles hier ist vor der
Übernahme zu prüfen.

## G:\Github\terrDVM (nennt sich inzwischen terrCVM)

Lokale Demo einer "Terrain Data Vending Machine": Bbox wählen, Gelände erzeugen, Gebäude,
Straßen und Landnutzung dazu, 3D-Vorschau. Laut README eine funktionierende Demo, die
Bezahlstufe ist bewusst ausgelassen.

Relevant für SEC Simulator:

| Teil | Was es laut README/Struktur ist | Nutzen |
| --- | --- | --- |
| `packages/terrain-engine` | Terrain-Erzeugung: Mapzen-Terrarium-DEM, Dekodierung, Resampling auf 192²-Raster, Mesh | Ersetzt `tools/dem.py`. Laut README über Madeiras Zentralmassiv geprüft (439–1831 m) |
| Gebäude und Straßen | OSM-Grundrisse, auf das Gelände extrudiert | Genau die Stadt-Stufe aus dem Konzept |
| `apps/player` | Presence, Geo-Notizen, Globus, Avatar-Platzierung, "the walkable world" | Möglicher Startpunkt für die begehbare Welt |
| `apps/terrain` | Bbox wählen, Datenlage abfragen, 3D-Modell erzeugen und exportieren (GLB-Fixture vorhanden) | Gelände-Kacheln für Missionsorte nach Blender |
| `apps/corpus` | Rendert Kacheln allein aus Relay-Events und Blob-Hashes | Auslieferung der Welt über Nostr + Blossom |
| `.planning/MESH-CALCULATOR.md` | Spezifikation eines Punkt-zu-Punkt-Funkrechners auf dem Gelände, mit FIPS-Bezug. Status: spezifiziert, nicht eingeplant | Fachliche Grundlage für die Mesh-Mission. Das Spiel braucht nur eine vereinfachte Sichtlinie |
| `.planning/VERTICAL-SLICE.md` | Eine Funchal-Kachel (14/7422/6618) läuft den ganzen öffentlichen Pfad | Funchal ist dort schon Testgebiet |
| `.planning/FIELD-PROTOCOL.md`, `apps/field-measurement` | Protokoll für Reichweitentests vor Ort | Echte Messwerte für das Spiel möglich |
| `services/blossom-gis`, `services/terrain-mcp` | Python-Dienst für Sammlung, Speicherung, Quellenprüfung; MCP-Dienst | Serverseite der Geodaten |
| `packages/napplet-kit`, `packages/geo-protocol` | Shell-Adapter, Verifikation, Kartenansicht; Geo-Protokoll | Napplet-Grundgerüst |
| `scripts/verify-source-policy.mjs` u. a. | Prüfungen für Lizenzpolitik der Datenquellen und Herkunft | Lizenzdisziplin ist dort schon gelöst |
| `art/blender/secrab_ring.blend`, `art/characters/secrab/` | Blender-Datei und Modellblätter der Figur "secrab" | Vorhandenes Charakter-Asset |

Orthofoto-Quelle laut `madeira-imagery-descriptor.json`: Esri World Imagery. Deren Nutzungsbedingungen prüfen, bevor Bilder im Spiel landen.

## G:\Github\PalaceOfCulture

"600 Billion — The Palace of Culture": web-first, stilisiertes 3D-Social-MMO. Laut README
spielbare Pre-Alpha mit drei begehbaren Welten und Multiplayer-Presence.

Relevant für SEC Simulator:

| Teil | Was es laut README/Struktur ist | Nutzen |
| --- | --- | --- |
| `apps/web` | Three.js + react-three-fiber, VRM-Avatare (`@pixiv/three-vrm`), `ecctrl`-Charaktersteuerung, Rapier-Physik, GLTF/Draco/KTX2, Instancing und LOD | Kompletter Client-Stack. Vermutlich die Basis für SEC Simulator |
| `apps/server` | Colyseus (autoritative Bewegung), HTTP-API, SQLite-Audit-Kern | Multiplayer, falls gewünscht |
| `packages/assets-pipeline` | Blender→glTF-Pipeline | Direkt für die 3D-Assets nutzen |
| `packages/identity`, `ownership`, `multiplayer`, `napplet-kit`, `napplet-framework` | Identität, signierte Eigentumskette, Netzcode, Napplet-Bausteine | Avatar-Login, Spielstand |
| `napplets/map`, `feed`, `zap` | Fertige Napplets | Karte und Zaps im Spiel |
| `godot/` | Godot-4.7-Client als eigenes Modul | Alternative Engine, eher nicht für den Browser-Pfad |
| `tooling/blender`, `tooling/intro-cinematic`, `tooling/video` | Blender-Werkzeuge, Intro-Film | Asset-Bau und Intro |
| `docs/STREET-HANDOFF.md`, `STREET-LEVEL-PLAN.md`, `AVATAR-PIPELINE.md`, `GAME-LOOP.md`, `REVIT-EXPORT.md` | Übergaben und Pläne für Straße, Avatare, Spielschleife | Zuerst lesen |
| `infra/NSITE-FIPS.md`, `HOSTING.md` | Hosting über nsite und FIPS | Auslieferung |
| `.claude/skills/` | Skills: `build-mobile-threejs-games`, `optimize-threejs-games`, `build-game-camera-controls`, `author-game-levels`, `build-game-map-editor`, `create-game-vfx`, `build-game-audio-feedback`, `test-playable-web-games`, `ship-web-games`, `fips`, `600b-design-laws` | In das SECsim-Repo übernehmen oder verlinken |

Invarianten aus `CLAUDE.md` dort, die auch hier sinnvoll sind: "Art is static, state is data"
und ein hartes Budget von 30 FPS auf Mobilgeräten mit `InstancedMesh`, LOD und Clustering.

Letzter Commit dort: "feat: add walkable cypherpunk street architecture preview".

## Empfehlung

Nicht bei null anfangen. Naheliegende Aufteilung:

- **Gelände, Gebäude, Straßen:** aus terrDVM (`terrain-engine`).
- **Client, Avatare, Steuerung, Physik, Asset-Pipeline:** aus PalaceOfCulture (`apps/web`, `packages/*`).
- **Neu in SECsim:** Madeira-spezifische Welt (Klimazonen, Fassaden-Baukasten, 21 Missionsorte), Fahrzeuge, Wochenablauf, Mesh-Mission.

Erste Aufgabe für Claude Code: `apps/web` und `apps/player` tatsächlich starten und prüfen,
welcher der beiden schneller zu einem begehbaren Funchal führt.

## Weitere möglicherweise relevante Repos (nicht geöffnet)

In `G:\Github` liegen außerdem `street-of-sec-assets`, `joinAvatarPipeline`,
`citadel-resources`, `palace-napplets`, `napplet-kit`, `nappelin.com`, `naped_snow`,
`ludusnostri`, `blossom-server`, `Demo-01` bis `Demo-05`.
