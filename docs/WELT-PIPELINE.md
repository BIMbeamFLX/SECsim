# Welt-Pipeline: Gelände, Stadt, Hafen, Assets

Stand 2026-11-20. Vorschlag aus der Chat-Session, nicht umgesetzt.

## Zielbild

Echtes Gelände plus prozedurale Stadt im Funchal-Stil plus 21 handgebaute Missionsorte.
"Ähnlich und gut, nicht gleich."

## Ebenen

| Ebene | Gebiet | Herkunft | Aufwand |
| --- | --- | --- | --- |
| Gelände | Ganze Insel | Höhenmodell, Materialien nach Klimazone | Automatisch |
| Stadt und Dörfer | Funchal und alle Orte | Grundrisse und Straßen aus Overture/OSM, Fassaden-Baukasten | Baukasten einmal, dann automatisch |
| Missionsorte | 21 Orte | Blender, Export als glTF | Einzeln |

## Gelände

- Vorhanden: `data/madeira_height.png`, rund 62 m Raster. Reicht für Fernsicht und Sichtlinien, nicht für Kaimauern.
- Besser: terrDVM `terrain-engine` verwenden und für Funchal feinere Kacheln holen.
- Offenes amtliches Modell: "Modelo Digital do Terreno da Ilha da Madeira" auf dados.gov.pt, CC BY 4.0. Auflösung nicht geprüft.
- Meeresboden: keine brauchbaren offenen Tiefendaten gefunden, wird aus der Küstendistanz geformt.
- Zonenwahl pro Punkt aus Höhe, Exposition, Hangneigung, Küstendistanz, Ost-West-Lage und Tallinien. Regeln in `data/zones.json` (`hoehenstufen`) und im Moodsheet "Übersicht".

## Stadt

- Grundrisse: Overture Maps Buildings (ODbL). Höhenabdeckung für Funchal nicht geprüft.
- Fehlende Höhen: GlobalBuildingAtlas nur zum Testen (CC BY-NC), für die Veröffentlichung eigene Schätzung.
- Fassaden-Baukasten: 30 bis 40 Teile. Regeln je Zone in `data/city-guide.json`.
- Fester Zufallswert pro Gebäude für Farbe, Geschosse, Details.

## Küste und Hafen von Funchal

Machbar, wenn die Küstenlinie aus OSM kommt statt aus dem Höhenmodell.

- Aus Daten: Küstenlinie, Molen, Piers, Kais, Marina-Becken (als Betonkörper 3 bis 5 m über Wasser), Straßen, Promenade, Grundrisse.
- Handarbeit: Hafenmole mit Kreuzfahrtpier, Marina mit Stegen, die gelbe Festung in der Altstadt, Seilbahnstation, Promenade, Liegeplatz Piratenschiff.
- Requisiten als Baukasten: Poller, Boote, Kräne, Laternen.
- Unecht bleiben: Meeresboden, Fassaden, kleine Strände.

**Offen:** Die Overpass-Abfrage scheiterte in der Cloud-Sandbox. Bbox für den Hafen:
`32.630,-16.940,32.656,-16.890` (Süd, West, Nord, Ost). Abzufragen: `natural=coastline`,
`man_made~pier|breakwater|groyne|quay`, `leisure=marina`, `building`, `highway`, `natural=beach`.

## 3D-Assets: Vorschlag für den ersten Satz

Felix will 3D-Assets, nicht nur Paletten. Blender ist per MCP angebunden, in der Session
wurde dort noch nichts angefasst.

1. Fassaden-Baukasten Funchal: Wandmodul, Fenster mit Läden, Balkon, Tür, Basalt-Sockel, Walmdach.
2. Vegetation, je zwei bis drei Varianten: Bananenstaude, Palme, Jacaranda, Lorbeer, Baumheide, Eukalyptus, Farn.
3. Fahrzeuge: Motorrad, Boot, Piratenschiff.
4. Hafen-Requisiten: Poller, Laterne, Steg, Kaimauer-Segment.

Offene Fragen an Felix: Low-Poly oder detailliert mit Texturen? Wohin mit `.blend` und glTF?
Vorhandene Blender→glTF-Pipeline in PalaceOfCulture (`packages/assets-pipeline`) prüfen.

## Geplanter Prototyp (nicht gebaut)

Gedacht war eine einzelne HTML-Seite mit Three.js:

- Insel-Mesh aus dem Höhenraster, Farbtextur aus Höhe, Hangneigung und Trockenheit.
- Maßstabsvorschlag 1:4 horizontal, Höhe leicht überhöht. Grund: Bei 1:1 dauert eine Inselquerung zu lang und 62 m Raster wirkt aus der Nähe unscharf. **Nicht mit Felix abgestimmt.**
- Modi: zu Fuß, Motorrad, Boot, Piratenschiff mit Wasserkanone. Wechsel Land/Wasser automatisch.
- Häuser und Bäume als Instanzen, Kollision über ein Raster.
- 21 Orte als Leuchtsäulen zum Entdecken, Minikarte.
- Mesh-Kern: Knoten setzen, Verbindung nur bei Sichtlinie über das Höhenraster.
- Touch-Steuerung mit virtuellem Joystick.

Mit der Vorarbeit in terrDVM und PalaceOfCulture ist dieser Einzelseiten-Ansatz vermutlich
überholt.
