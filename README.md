# SEC Simulator

Browser-Lebenssimulator: sechs Wochen Sovereign Engineering auf einem offenen 3D-Madeira.
Wissensvermittlung statt Gewalt. Endmission: ein FIPS-Mesh über die ganze Insel.

**Stand 2026-11-20: Konzept- und Datenphase. Es gibt noch keinen spielbaren Code.**
Dieses Repo ist die Übergabe aus einer Claude-Chat-Session an Claude Code.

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

- Der Browser-Prototyp wurde geplant, aber nicht geschrieben (zweimal unterbrochen).
- OSM-Abfrage für den Hafen scheiterte in der Cloud-Sandbox (Overpass nicht erreichbar). Von Felix' Rechner aus neu versuchen.
- `git init` wurde nicht ausgeführt.
