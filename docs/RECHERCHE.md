# Recherche und Quellen

Abgerufen am 2026-11-20. Lizenzen vor Veröffentlichung selbst gegenprüfen.

## Sovereign Engineering

- https://soveng.com/ (Weiterleitung von sovereignengineering.io): sechs Wochen auf Madeira, rund 21 Leute, Fokus Bitcoin, Lightning, Nostr. Wochenbogen: W1 Break the ice, W2–3 Go deep, W4 Break week, W5–6 Ship it. Freitag Demo Day, laufende Software ohne Folien. Die Seite nennt kein Tagesprogramm.
- Angekündigte Kohorten 2027 laut Seite: "21 Days of FIPS" (Madeira, März), Summer Cohort (Madeira, Juli/August), Mountain Spring (Südtirol, Mai), Mountain Autumn (Italien, September).

## Avatare

- https://sec1.citadel-resources.com/lore.html: "Street of SEC", Avatar-Registrierung für die Kohorte. Anmeldung per NIP-07, einmalige Registrierung, Änderungen über signierte Kind-4600-Anfragen an einen Lore-Agenten. Erst 2D-Gesicht, 3D später. Die Charakterliste lädt per Skript und war nicht lesbar.
- https://join.citadel-resources.com/llms.txt: "Book of the Street", 31 Charaktere mit Porträt, Ganzkörperbild, Modellblättern und je einem 3D-Avatar, Dateien auf Blossom per SHA-256 adressiert. Index: `blossom-index.json` auf join.600.wtf.

## Kartendaten und Lizenzen

| Quelle | Inhalt | Lizenz | Bewertung |
| --- | --- | --- | --- |
| Google Photorealistic 3D Tiles | Fotorealistische Meshes | Map Tiles API Policies: kein Vorabladen, Speichern, Extrahieren, keine Offline-Nutzung | Nur Live-Streaming mit API-Key. Nicht als Fundament. Entscheidung: nicht nutzen |
| Overture Maps Buildings | Grundrisse aus OSM, Esri, Microsoft, Google; Höhen wo vorhanden; OSM-Dachformen | ODbL | Beste offene Basis für Gebäude |
| GlobalBuildingAtlas (TU München) | LoD1 mit geschätzter Höhe, 2,68 Mrd. Gebäude | CC BY-NC 4.0 | Nur zum Testen; Höhenfehler je Kontinent 1,5–8,9 m |
| OpenStreetMap | Küstenlinie, Molen, Straßen, Grundrisse | ODbL | Für Hafen und Straßen |
| Modelo Digital do Terreno da Ilha da Madeira (dados.gov.pt) | Geländemodell | CC BY 4.0 | Auflösung nicht geprüft |
| SRTM über AWS Terrain Tiles | 1 Bogensekunde | Offene Daten | In `data/madeira_height.png` verwendet |
| Orthofotos 1:2000 RAM 2018/2019 (SNIG) | Luftbilder | Nur Ansichtsdienst gefunden, Bedingungen ungeklärt | Prüfen |

Links:

- https://developers.google.com/maps/documentation/tile/policies
- https://docs.overturemaps.org/guides/buildings
- https://essd.copernicus.org/articles/17/6647/2025/ und https://github.com/zhu-xlab/GlobalBuildingAtlas
- https://dados.gov.pt/en/datasets/modelo-digital-do-terreno-mdt-da-ilha-da-madeira/
- https://snig.dgterritorio.gov.pt/rndg/srv/api/records/bca7e2e5-3ffd-4f80-a7ca-65c358d597c4

Ein fertiges offenes 3D-Stadtmodell von Funchal (CityGML, LoD2) wurde nicht gefunden.

## Vegetation und Klima

Vegetationsstufen nach Höhe (Quelle: madeirabirds.com, deckt sich mit der Serien-Gliederung von Capelo et al., die das IFCN verwendet):

| Stufe | Süden | Norden |
| --- | --- | --- |
| Zambujal (Madeira-Ölbaum) | 0–300 m | 0–100 m |
| Barbusano-Lorbeerwald | 300–800 m | 100–400 m |
| Til-Lorbeerwald | 800–1450 m | 400–1400 m |
| Baumheide | darüber | darüber |

- Wolkendecke zwischen 800 und 1600 m an über 200 Tagen im Jahr (Prada et al., Nebelniederschlag in Madeiras Wäldern).
- Mittlere Lagen: Aufforstungen mit Strandkiefer und Eukalyptus; invasive Akazien, Schmetterlingsingwer, Klebsame (WWF-Ökoregion "Madeira evergreen forests").
- Geologie: überwiegend Basalt; Pyroklastika mit Basaltgängen an der Ponta de São Lourenço (Wikipedia, Geology of Madeira; Ponta de São Lourenço).
- Böden: Leptosole, Cambisole, Andosole.

Links:

- https://www.madeirabirds.com/madeiras_flora_madeira_island
- http://ifcn.madeira.gov.pt/en/biodiversidade/biodiversidade-flora/serie-de-vegetacao.html (Abruf abgebrochen, nicht ausgewertet)
- https://www.researchgate.net/publication/257018904
- https://ecoregions.worldwildlife.org/ecoregions/pa0425

## Was nicht aus Quellen stammt

Die Einteilung in genau 21 Zonen, alle Farbwerte, die Pflanzenlisten je Zone, Streuungswerte
und die Bauregeln für Stadt und Dorf sind Vorschläge aus Allgemeinwissen. Sie sind an
Referenzfotos zu prüfen. Die Bildsuche lieferte für 16 von 21 Zonen Referenzbilder, die
im Chat blieben und nicht gespeichert wurden.
