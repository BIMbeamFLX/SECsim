# Welt-Format, Version 1 (Revision 2)

Datenvertrag zwischen Bake-Werkzeug (`tools/bake`) und Web-Client.
Ausgabe liegt in `apps/web/public/world/`, generiert, nicht im Repo.

## Erzeugen

```bash
uv sync
uv run python -m tools.bake --out apps/web/public/world
```

Optionen: `--bbox WEST SOUTH EAST NORTH`, `--cell 8`, `--zoom 14`, `--smooth 0`,
`--cache .cache`, `--locations data/locations.json`, `--no-grade` (Urgelände behalten),
`--no-pads` (kein Gebäude-Planum).
Der Lauf aus dem Cache braucht kein Netz und dauert bei 8 m Zellen etwa 45 s, bei 4 m etwa 60 s.
Downloads (Höhenkacheln, Overpass-Antworten) liegen in `.cache/` und werden wiederverwendet.
Frische OSM-Daten: `.cache/overpass/` löschen.

## Ausschnitt und Koordinaten

- Standard-bbox "Bucht von Funchal mit Monte": west -16.940, south 32.630, east -16.890,
  north 32.684. Etwa 4,69 x 5,97 km.
- Massstab 1:1, Höhe echt, keine Überhöhung.
- Lokales System in Metern: x = Ost, y = oben, z = Süd (Nord ist -z).
  Ursprung = bbox-Mitte auf Meereshöhe y = 0.
- Projektion, lokal äquirektangulär:
  `x = (lon - lon0) * cos(lat0) * 111320`, `z = -(lat - lat0) * 110574`.

## Dateien

### meta.json

```
{version: 1, revision: 2, bbox: {west, south, east, north}, origin: {lon, lat}, size_m: {x, z},
 grid: {cols, rows, cell_x_m, cell_z_m},
 height: {file: "height.u16", scale_m: 0.1, offset_m: -100},
 landcover: {file: "landcover.u8", classes: {"0": "unknown", "1": "sea", "2": "urban",
   "3": "forest", "4": "farmland", "5": "grass", "6": "sand", "7": "rock", "8": "scrub"}},
 roadmask: {file: "roadmask.u8", scale: 1/255},
 sea_level_m: 0, generated_at, sources: [{name, license, attribution, url}]}
```

Zusätzlich, nicht Teil des Vertrags: `terrain` (Zoom, Glättung, Küstenmethode, `grading` mit
Zählwerten und Querneigung vorher/nachher, `null` bei `--no-grade`), `assumptions`
(Liste der Annahmen), `stats` (Zählwerte des Laufs).

`version` bleibt 1: Revision 2 ändert kein bestehendes Feld. Neu sind `revision`, `roadmask`
und die eingeebneten Höhen. Ein Client für Revision 1 lädt die Welt unverändert.

### height.u16

- uint16 little-endian, zeilenweise. Zeile 0 = Nordrand, Spalte 0 = Westrand.
- Knoten-registriert: `cols x rows` Stützpunkte über die volle Ausdehnung.
  `x = -size_x/2 + col * cell_x_m`, `z = -size_z/2 + row * cell_z_m`.
- Höhe in m = `wert * scale_m + offset_m`.
- Zellgrösse ca. 8 m (Standard). Meer liegt unter 0, Land mindestens +0,5 m.
- Ab Revision 2 ist das Gelände entlang der Strassen und unter Gebäuden eingeebnet,
  siehe "Regeln im Bake". Meer-Knoten und die Küstenlinie bleiben unberührt.
- `--cell 4` ist möglich (1173 x 1494 Knoten, height.u16 3,5 MB statt 0,9 MB). Der Client lädt
  das, überschreitet am 2026-11-20 aber das Budget von 400 Draw Calls (Gelände-Kacheln zählen
  64 Zellen, also viermal so viele Kacheln). Deshalb bleibt 8 m Standard.

### landcover.u8

Gleiches Raster, eine Klassen-ID je Knoten. `0` kommt in der Ausgabe nicht vor.

### roadmask.u8 (Zusatz, ab Revision 2)

Gleiches Raster, ein Byte je Knoten: Gewicht der Strassen-Einebnung, `wert / 255`.
255 = Fahrbahn oder Bankett (Gelände liegt auf dem Strassenprofil), 0 = Urgelände, dazwischen
Böschung. Fusswege und Treppen erreichen höchstens 128. Bei `--no-grade` überall 0.
Gedacht für den Client: kein Gras und keine Streuobjekte auf Strassen, befestigter Boden.
Die Landcover-Klassen bleiben unverändert, eine Klasse "paved" gibt es nicht.

### buildings.json

```
{buildings: [{id, ring: [[x, z], ...], holes?: [[[x, z], ...]], height_m, levels?,
  roof_shape?, colour?, roof_colour?, kind, name?, height_source}]}
```

- `ring`: gegen den Uhrzeigersinn von oben gesehen, erster Punkt nicht wiederholt.
  Von oben heisst Kartenansicht. In (x, z) ist die Shoelace-Fläche deshalb negativ.
- `holes`: im Uhrzeigersinn.
- `kind`: Wert des OSM-Tags `building`, `"yes"` wenn untypisiert.
- `height_source` (Zusatzfeld): `tag`, `levels` oder `default`. `default` ist eine Annahme.
- `id`: `w<OSM-Way>` oder `r<OSM-Relation>`, bei mehreren Teilen mit `_<n>`.

### roads.json

```
{roads: [{id, kind, name?, width_m, surface?, bridge, tunnel, points: [[x, z], ...],
  layer?}]}
```

`kind` = OSM-`highway`-Wert. Linien sind auf die bbox beschnitten. `layer` ist ein Zusatzfeld.

### features.json

```
{trees: [[x, z], ...],
 areas: [{kind, key, ring, holes?, name?}],
 piers: [{kind, ring?, holes?, line?, width_m?}],
 water: [{kind, ring, holes?}],
 pois: [{name, kind, key, x, z}],
 waterways: [{kind, width_m, points, tunnel, name?}]}
```

- `areas`: OSM-Flächen aus `landuse`, `natural`, `leisure`, dazu Fussgängerflächen
  (`key: "highway"`). `kind` = Tag-Wert, `key` = Tag-Schlüssel.
- `piers`: `man_made` = pier, breakwater, groyne. Fläche als `ring`, sonst `line` mit `width_m`.
- `water`: Wasserflächen, auch Schwimmbecken (`kind: "swimming_pool"`).
- `pois`: benannte Objekte mit `tourism`, `historic` oder `amenity`.
- `waterways` (Zusatz): Bachläufe und Ribeiras als Linien.
- `key`, `holes`, `kind` bei piers und water sind Zusatzfelder.

### locations.json

```
{locations: [{nr, name, purpose, lat, lon, x, z, verified: false, ground_m}]}
```

Orte aus `data/locations.json`, die in der bbox liegen. `ground_m` (Zusatz) = Geländehöhe.
Koordinaten sind ungeprüft.

## Regeln im Bake

- **Höhen:** AWS Terrain Tiles, Terrarium, Zoom 14. `h = R*256 + G + B/256 - 32768`.
  Bilinear auf das Raster. Glättung standardmässig aus (`--smooth` = Sigma in Zellen).
  Echte Auflösung der Quelle ca. 30 m, Zoom 14 ist interpoliert.
- **Einebnung (`tools/bake/grade.py`):** Alle Strassen ausser Brücken und Tunneln werden zu
  einem Graphen mit Stützpunkten alle 2 m verbunden. Das Längsprofil wird entlang des Graphen
  geglättet (Sigma je Klasse: Schnellstrasse 28 m, Hauptstrasse 20 m, Wohnstrasse 14 m,
  Zufahrt 9 m, Fussweg 4 m), Kreuzungen bleiben dabei auf einer Höhe. Einmündende Strassen halten
  über die Breite der durchgehenden Strasse deren Höhe. Quer zur Achse ist das Gelände über
  Fahrbahn plus Bankett (0 bis 2 m je Klasse) plus 0,75 Zellen waagrecht, danach folgt eine
  Böschung mit 1,2 m Breite je Meter Höhenunterschied (mindestens 1 Zelle, höchstens 12 m).
  Reihenfolge: Fusswege, Zufahrten, Wohnstrassen, Hauptstrassen, Schnellstrassen; die spätere
  Klasse gewinnt. Fusswege und Treppen wirken nur mit halbem Gewicht. Mehr als 14 m Auf- oder
  Abtrag wird nicht ausgeführt.
- **Gebäude-Planum:** Unter jedem Grundriss wird das Gelände auf die mittlere Höhe gezogen,
  höchstens 2,5 m, im Ring um den Grundriss mit 60 %, Kanten einmal geglättet. Strassen haben
  Vorrang. Aufträge und Abträge sind erfunden, nicht vermessen.
- **Küste:** aus `natural=coastline`, Land liegt links der Laufrichtung.
  Rückfall: Höhenschwelle 0,5 m, steht dann in `meta.terrain.coast_method`.
- **Meeresboden:** erfunden. Tiefe = 0,5 m + 0,10 * Abstand zum Land, höchstens 60 m.
- **Landcover:** OSM-Flächen, Reihenfolge urban, farmland, scrub, forest, grass, rock, sand
  (spätere gewinnen). Rest ist Annahme: Hang > 40 Grad = rock, bis 20 m um ein Gebäude = urban,
  unter 300 m = scrub, darüber = forest. Die Hangregel rechnet mit dem Urgelände, damit
  Böschungen der Einebnung nicht zu Fels werden.
- **Gebäudehöhe:** `height`-Tag, sonst `levels * 3,0 m + 1 m`, sonst Tabelle nach `kind`,
  sonst nach Grundfläche. Tabellen in `tools/bake/rules.py`.
- **Strassenbreite:** `width`-Tag, sonst `lanes * 3,2 m`, sonst Tabelle je `highway`-Klasse.
- **Verworfen:** Gebäude unter 4 m2 oder mit ungültigem Ring, Gebäude ausserhalb der bbox,
  `highway` = proposed, construction und ähnliche. Zählwerte in `meta.stats`.

## Quellen

- OpenStreetMap, ODbL 1.0, "© OpenStreetMap contributors".
- Terrain Tiles (Mapzen/Tilezen auf AWS). Quellenmix und Attribution:
  https://github.com/tilezen/joerd/blob/master/docs/attribution.md

## Fernkulisse (zweiter Bake-Schritt)

`uv run python -m tools.bake.backdrop --out apps/web/public/world` (Optionen `--bbox W S E N`,
`--cell 80`, `--zoom 11`, `--cache .cache`). Läuft nach dem Haupt-Bake, liest `origin` aus `meta.json`.

- `backdrop.json`: `{version: 1, bbox, origin: {lon, lat}, grid: {cols, rows, cell_m, x0_m, z0_m},
  height: {file: "backdrop.u16", scale_m: 0.1, offset_m: -100}, sea_level_m, tile_zoom, generated_at,
  sources, assumptions, stats}`.
- `backdrop.u16`: uint16 little-endian, zeilenweise, Zeile 0 = Nord. Knoten `(col, row)` liegt bei
  `x = x0_m + col * cell_m`, `z = z0_m + row * cell_m`. Meer ist exakt 0 m.
