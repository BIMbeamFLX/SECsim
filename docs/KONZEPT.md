# SEC Simulator – Spielkonzept

Stand 2026-11-20. Markdown-Fassung des Konzept-Dokuments
(https://claude.ai/artifact/X3gtdfQU9NX2foD3WYVvLf). Bei Abweichungen gilt das Dokument.

## Vision

Lebenssimulator im Browser: Du spielst sechs Wochen Sovereign Engineering auf einem
offenen 3D-Madeira durch. Jede Woche endet mit einem Demo Day, dazwischen lernst du, baust,
wanderst und spielst Tischtennis. Am Ende hat der Spieler verstanden, wie Bitcoin, Lightning
und Nostr funktionieren.

Designprinzipien:

- Wissen ist die Spielwährung. Fortschritt nur durch Verstehen, nicht durch Grinden.
- Keine Gewalt, kein Game Over. Eine Demo, die schiefgeht, ist lustig.
- Die Insel ist der Star. Erkunden wird belohnt.
- Kurze Sessions: ein Spieltag dauert 10 bis 15 Minuten.
- Trade-offs statt richtiger Antworten ("No solutions. Only trade-offs.").

## Intro

1. Grauer Alltag im Großraumbüro, alles in Graustufen. Eine Nostr-Nachricht: Bewerbungen sind offen.
2. Bewerbung = Charaktererstellung. "Was willst du bauen?" legt den Startfokus fest.
3. Zusage: Farbe kommt zurück, erster Beat.
4. Anflug auf Funchal mit Seitenwind. Du bist Passagier und hältst den Kaffee gerade.
5. Ankunft, Taxi die Küste entlang, erstes Abendessen mit der Kohorte.

## Spielwelt

- Gelände: echtes Höhenmodell der ganzen Insel, eigene Materialien nach Klimazone (`data/zones.json`).
- Stadt und Dörfer: echte Grundrisse und Straßen aus Overture/OSM, Fassaden aus einem Baukasten (`data/city-guide.json`).
- 21 Missionsorte: Handarbeit in Blender, Export als glTF (`data/locations.json`).
- Ziel: ähnlich und schön, nicht identisch.

## Mobilität

Zu Fuß (überall), Motorrad (alle Straßen), Boot (Küste), Piratenschiff (offenes Meer, Desertas,
Porto Santo). Kein Fliegen.

- Kein Schaden: Wer von der Straße abkommt, landet im Bananenfeld.
- Fahrzeuge werden durch Missionen freigeschaltet, nicht durch Geld.
- Das Piratenschiff liegt im Hafen von Funchal und wird per Demo "geentert". Die Kanonen schießen Wasser.
- Fahrzeuge zählen fürs Mesh: Motorrad mit Antenne oder das Schiff schließen Lücken.

## Wochentakt

| Tag | Programm | Im Spiel |
| --- | --- | --- |
| Montag | Kick-off-Talk | Wochenthema, Projekt und Team wählen |
| Dienstag | Walk | Levada-Wanderung mit Gesprächen |
| Mittwoch | Workshops | Lern-Rätsel, schalten Bausteine frei |
| Donnerstag | Bauen | Bausteine zum Projekt zusammensetzen |
| Freitag | Demo Day | Hauptmission der Woche |
| Wochenende | Frei | Nebenmissionen, Insel erkunden |

Der Tagesplan ist nicht bestätigt.

## Programm

| Woche | Thema | Inhalt | Demo am Freitag |
| --- | --- | --- | --- |
| W1 | Maps | Bitcoin-Basics: Schlüssel, Signaturen, Timechain, Lightning | Kaffee der Kohorte live per Lightning bezahlen |
| W2 | Maps | Nostr-Basics: Events, Relays, Identität, Zaps | Eigener Client postet ein signiertes Event |
| W3 | Napplets | Kleine selbst betriebene Apps; Mesh-Planer als Napplet | Planer läuft bei der ganzen Kohorte |
| W4 | Mesh | Knoten setzen: Sichtlinien, Funk, Reichweite, Solar | Erste Regionen verbunden |
| W5 | FIPS | Protokoll: Schlüssel statt IP, Routing, Bezahlung in Sats | Ringschluss um die Insel |
| W6 | Geheimes Finale | Wird erst im Spiel enthüllt | Geheim |

"Maps" ist ein Insider und wird im Spiel nicht erklärt.

## Hauptmission: FIPS-Mesh

Auf der Inselkarte setzt du Knoten auf Dächer, Gipfel und Leuchttürme. Zwei Knoten verbinden
sich nur bei Sichtverbindung, berechnet aus dem echten Höhenmodell.

- W1/W2: Schlüssel und Nostr-Identität, später die Adresse der Knoten.
- W3: Werkzeug bauen.
- W4: Funchal, Ostküste, Rückgrat über Pico do Arieiro und Pico Ruivo.
- W5: Norden und Westen, letzter Knoten am Leuchtturm Ponta do Pargo. Am Demo Day wird das Internet im Coworking gezogen, eine Nachricht läuft einmal um die Insel.
- W6: geheim. Braucht das fertige Netz und das Piratenschiff.

## Demo Day

Laufende Software, keine Folien. Drei Teile: Live-Demo (fehlende Bausteine führen zu Pannen),
Fragen aus der Runde zu Trade-offs, Feedback in Form von Zaps und neuen Mitstreitern.

## Nebenmissionen und Minispiele

Tischtennis (Pflicht, Rangliste), Wasserschlacht, Levada-Walk, Korbschlitten von Monte,
Sprung in den Atlantik, Poncha mixen, Demo-Day-Cypher (Rhythmus-Spiel auf den Soundtrack),
Einkaufen und Kochen für 21, Sternenhimmel am Pico do Arieiro.

## Charaktere

- Spielfigur: Anmeldung per Nostr-Schlüssel, der auf Street of SEC registrierte Avatar ist die Figur.
- Echte Teilnehmer erscheinen nur, wenn sie sich registriert haben.
- Bestehender Fundus: Book of the Street mit 31 Charakteren inklusive 3D-Avatar auf Blossom.
- Erfundene Figuren: Relay-Betreiber (schläft nie), Trade-off-Philosophin, Vibe-Coder, Poncha-Wirt, DJ David Clanker, Racoodni (klaut Antennen), Coworking-Katze (liegt auf dem Router).

## Wissensvermittlung

Jeder Workshop gibt einen Baustein, ohne Baustein läuft die Demo nicht. Drei Formen:
Workshop-Rätsel, Gespräche auf dem Walk, Notizbuch mit Links zu echten Spezifikationen.
Zwei Schwierigkeiten: "Neugierig" und "Builder".

## Look und Sound

Welt möglichst echt, Figuren leicht überzeichnet. Intro in Graustufen, Insel voll farbig.
Soundtrack ist Rap, ein Track pro Woche, per Value-for-Value an die Künstler.

## Technik (Vorschlag)

Three.js, MapLibre für die Inselkarte, Rapier für Physik, glTF-Avatare von Blossom,
Anmeldung per NIP-07/NIP-46, Spielstand als signierte Nostr-Events. Zuerst Einzelspieler.
**Vor jeder Technik-Entscheidung `docs/VORARBEIT.md` lesen: vieles davon gibt es schon.**

## Offene Entscheidungen

- Tagesplan bestätigen.
- Zustimmung von Sovereign Engineering für Name und Inhalte.
- Liste der 21 Missionsorte bestätigen.
- Weltmaßstab und Asset-Stil.
- Wer liefert den Soundtrack?
- Sprache: Englisch zuerst?
