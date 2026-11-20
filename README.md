# SEC Simulator

Browser-Lebenssimulator: sechs Wochen Sovereign Engineering auf einem offenen 3D-Madeira.
Wissensvermittlung statt Gewalt. Endmission: ein FIPS-Mesh über die ganze Insel.

**Stand 2026-11-20: Erster spielbarer Ausschnitt. Die Bucht von Funchal (4,7 x 6,0 km, mit Monte)
ist zu Fuß begehbar.** Noch keine Missionen, keine Fahrzeuge, keine Blender-Assets.
Dieses Repo ist die Übergabe aus einer Claude-Chat-Session an Claude Code.

## Starten

Voraussetzungen: Python >= 3.12 mit `uv`, Node >= 24 mit `corepack`. Alle Befehle im Repo-Wurzelverzeichnis.

```bash
uv sync                                               # Python-Abhängigkeiten
uv run python -m tools.bake --out apps/web/public/world   # Welt backen (Netz nötig, ca. 2 min)
uv run python -m tools.bake.backdrop --out apps/web/public/world   # Fernkulisse: ganze Insel, 80 m
corepack pnpm install                                 # JS-Abhängigkeiten
corepack pnpm dev                                     # Dev-Server, http://localhost:5183
```

- Der Bake lädt Höhenkacheln (Terrarium, AWS) und OSM-Daten (Overpass) und legt sie in `.cache/` ab.
  Der zweite Lauf braucht kein Netz. Die Welt ist generiert und wird nicht committet.
- Ohne Bake: `http://localhost:5183/?world=fixture` lädt eine kleine Testwelt aus dem Repo.
- Steuerung: WASD gehen, Shift sprinten, Maus ziehen dreht die Kamera, Mausrad zoomt, L sperrt den Mauszeiger.
- Prüfen: `uv run ruff check . && uv run pytest` und `corepack pnpm typecheck && corepack pnpm test`.
- Der Backdrop-Bake läuft nach dem Haupt-Bake (liest den Ursprung aus `meta.json`), lädt 42 Höhenkacheln
  Zoom 11 und schreibt `backdrop.json` und `backdrop.u16`. Ohne diese Dateien bleibt die Fernkulisse leer.
- URL-Parameter: `?quality=low|medium|high`, `?time=14.4` (Sonnenzeit in Stunden), `?layers=sky,terrain,sea`
  (nur diese Ebenen), `?photo=x,y,z,lookX,lookY,lookZ[,fov]` (freie Kamera), `?hud=0`, `?post=0`
  (ohne Nachbearbeitung), `?world=fixture`.
- Debug-API in der Browser-Konsole, `window.__secsim`: `getState()` (Position, fps, Dreiecke und Draw Calls
  gesamt und je Ebene), `teleport(nr)`, `teleportTo(x, z)`, `setTime(h)`, `setQuality(stufe)`,
  `setView({ yaw, pitch, distance })`, `photo({ x, y, z, lookX, lookY, lookZ, fov })`, `photo(null)`,
  `hideHud(true)`. Beispiel Totale: `__secsim.photo({x:300,y:700,z:2600,lookX:0,lookY:60,lookZ:-600})`.
- Aufbau des Clients: `apps/web/ARCHITECTURE.md`.
- Format der Weltdaten: `docs/WELT-FORMAT.md`.

## Was hier liegt

| Pfad | Inhalt | Zustand |
| --- | --- | --- |
| `docs/KONZEPT.md` | Spielkonzept (Vision, Wochenprogramm, Missionen, Mobilität, Technik, Roadmap) | Entwurf, mit Felix iteriert |
| `docs/VORARBEIT.md` | Was in `G:\Github\terrDVM` und `G:\Github\PalaceOfCulture` schon existiert | Nur Überblick, nicht tief gelesen |
| `docs/WELT-PIPELINE.md` | Plan für Gelände, Stadt, Hafen, Assets; offene Entscheidungen | Vorschlag |
| `docs/RECHERCHE.md` | Quellen und Lizenzlage (Google, Overture, Höhendaten, Vegetation) | Recherchiert am 2026-11-20 |
| `data/madeira_height.png` + `.meta.json` | Höhenraster der Insel, 1024×536, 16 bit in RG | Fertig, Meeresboden erfunden |
| `data/zones.json` | 21 Klimazonen: Palette, Geländematerial, Vegetation, Streuung | Startwerte, nicht an Fotos gemessen |
| `data/city-guide.json` | Design Guide Stadt (6 Zonen) und Dorf (5 Typen), Zonierungsregeln | Vorschlag |
| `data/locations.json` | 21 Missionsorte mit Koordinaten | Koordinaten geschätzt, nicht verifiziert |
| `design/moodsheets/` | Quellen des Design-Canvas (7 Artboards, `.dc.html`) | Veröffentlicht, nie gerendert geprüft |
| `tools/dem.py` | Erzeugt das Höhenraster aus SRTM | Lief in der Cloud-Sandbox, Pfade anpassen |
| `tools/bake/` | Backt die Welt der Bucht aus Höhenkacheln und OSM (Datenvertrag V1) | Läuft, 42 Tests |
| `apps/web/` | Three.js-Client: Gelände, Fernkulisse, Meer, Hafen, Gebäude, Straßen, Vegetation, Himmel, Physik | Läuft am Desktop, kein Handy-Test |
| `tools/mood.py` | Erzeugt Moodsheet-Artboards und ist die Quelle der JSON-Daten | Lief in der Cloud-Sandbox |

## Artefakte außerhalb des Repos

- Konzept-Dokument: https://claude.ai/artifact/X3gtdfQU9NX2foD3WYVvLf
- Moodsheets (Design-Canvas): https://claude.ai/artifact/Rok39PGHkrMXVNg6rTYNuW

## Was als Nächstes ansteht

1. **Vorarbeit ernsthaft lesen.** terrDVM hat bereits Terrain-Engine, OSM-Gebäude und -Straßen, einen begehbaren Player und eine Spezifikation für einen Mesh-Rechner. PalaceOfCulture hat Three.js-Client, Avatare, Physik, Multiplayer und eine Blender→glTF-Pipeline. Erst entscheiden, was übernommen wird, dann bauen. Siehe `docs/VORARBEIT.md`.
2. **3D-Assets.** Felix will echte 3D-Assets, nicht nur Farbpaletten. Blender ist per MCP angebunden. Vorschlag für den ersten Satz steht in `docs/WELT-PIPELINE.md`. Stil (Low-Poly oder detailliert) ist noch nicht entschieden.
3. **Open World spielbar machen.** Das ist der kritische Pfad ("Fake it till you make it"). Erster Ausschnitt: Bucht von Funchal mit Hafen.
4. **Geschichte skripten.** Felix hat den Ablauf im Kopf und will ihn später gemeinsam durchgehen.

## Nicht erledigt, obwohl angefangen

- Begehbare Bucht: Piere, Brücken und Viadukte liegen noch nicht als eigene Bauteile vor, Dächer sind flach, Gelände hat ca. 30 m echte Auflösung.
