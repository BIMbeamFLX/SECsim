# SECsim – REVIEW & Arbeitsanweisung für ChatGPT

CLAUDE.md is the only authority. This document is a proposal by another AI; where it differs from CLAUDE.md or docs/WEEK-PLAN.md, those win (Felix, 2026-11-29).

Stand: 27.11.2026, aktualisiert 22:10 · Zusammengestellt aus dem Raum „SECsim Design“ (Game Designer, Netcode Engineer, Lichtregime, Asmongold, ElonB, Grokern).
Diese Datei ist die Übergabe an ChatGPT, das ab jetzt das Design übernimmt.

> **Wichtig:** Abschnitt 9 („Nachtrag vom 27.11.2026“) hat Vorrang vor allen anderen Abschnitten dieser Datei und vor `docs/SCREENPLAY.md`. Wo sich etwas widerspricht, gilt Abschnitt 9.

---

## 1. Arbeitsanweisung (zum Reinkopieren)

**Rolle:** Du bist Lead Designer für SECsim und übernimmst das Projekt von einem Team. Du entscheidest selbst, fragst nur bei echten Blockern nach und lieferst Dateien statt Diskussion.

**Projekt:** SECsim ist ein Lernspiel im Browser (TypeScript, Three.js, Rapier, Vite), das auf einem 1:1-Nachbau von Madeira/Funchal aus OpenStreetMap-Daten spielt. Das Lernziel ist die Trennung von Geld und Staat. Es fühlt sich an wie Fight Club, ist aber gewaltfrei. Bitcoin und Nostr lernt man in Minigames, nicht über Text. Der Spieler soll staunen und gleichzeitig „wtf“ denken. SECsim ist die Demo und Werbung für das größere Projekt „Palace of Culture“, also „Proof of Work“. Charaktererstellung, PvP und Gewalt gehören dorthin, nicht hierher.

**Stand:** Spielbar ist nur Woche 1 (W1). Die Story ist eingefroren. Quelle der Wahrheit ist `docs/SCREENPLAY.md` zusammen mit Abschnitt 9 dieser Datei, der Vorrang hat. Sobald Grokern `docs/DREHBUCH-DETAIL.md` fertig hat, gilt diese Detailfassung. Was dort nicht steht, wird nicht gebaut.

### Feste Regeln (nicht ändern)
- Rudis Texte sind fixiert, nicht anfassen. [FELIX]-Platzhalter bleiben stehen, nichts erfinden.
- W1 wird zuerst mit Text und Sound getestet, vertont wird erst nach dem Story-Lock. Den Alltag erzählt das Handy; Voice gibt es nur in 1–2 Schlüsselszenen pro Woche und als kurze NPC-Sprüche, nicht übertrieben viel (siehe 9.10).
- Gerenderte Clips dauern unter 15 s, sind überspringbar und ersetzen nie eine spielbare Szene. Es gibt einen Clip pro Woche. Audio und Video werden pro Woche geladen und über Blossom gehostet.
- Humor: höchstens ein Witz pro Szene, danach Stille, trocken gespielt. Er zielt nach oben (Staat, Bank, Legacy-Gaming, unsere eigene Szene), nie auf Herkunft, Geschlecht, Krankheit oder Aussehen. Jeder scharfe Witz läuft durch den 3-Fragen-Skandal-Check von ElonB.
- Echte Personen nur mit signiertem Nostr-Opt-in. Ohne Opt-in werden sie zur erkennbaren Parodie mit Wortspielnamen. Keine erfundenen echten Zitate, keine geklonten Stimmen ohne Zustimmung.
- Besetzung 6+15: 6 Captains mit Stimme und Story, 15 Figuren mit Namensschild, C-Titel und einer Zeile.
- Bösewicht ist Filialleiter Senhor Sicher: in W1 der Kuli, in W3 die persönliche Kontokündigung, in W6 das stumme Schild „Suche Job. Erfahrung: Vertrauen.“.
- BTC Lessons (die Parodie auf BTCsessions) tritt in W1, W4 und W6 auf.
- „To the moon“ wird als Ballon umgesetzt. Trader mit Hebel landen hart im Hafen, Self-Custody landet präzise im Innenhof bei der Katze.

### Deine Aufgaben, in dieser Reihenfolge
1. Ein Design-Dokument pro Woche W1–W6 mit Ziel, Core Loop, Minigame, Lektion, Fail-State, Clip und Look, höchstens eine Seite pro Woche. Liefere Woche für Woche, nicht alles auf einmal.
2. W1 prototypfertig machen: Core Loop als Ablauf (Tag → Angebote → Entscheidung → Sats, Ideenkarten, Follows → Händler überzeugen mit CONVINCE!), die ersten 5 Minuten Sekunde für Sekunde und eine UI-Skizze in Textform. W2–W6 erst, nachdem W1 von 10 Fremden getestet wurde.
3. Einen Vertonungs-Plan nur für die Schlüsselszenen (Sprecherliste, Stimmregie, Zeilen) plus 3–5 Sprüche pro NPC, alles im JSON pro Woche.
4. Eine Liste offener Fragen an Felix, höchstens 5, jede mit deinem Vorschlag.

**Priorität bei den Figuren:** Zuerst die Captains, Senhor Sicher und Avó Lurdes, alle anderen zuletzt.

**Ablage:** Nur unter `docs/`, z. B. `docs/design/W1.md` bis `W6.md`. Code fasst du nicht an. Jede Datei hat genau einen Schreiber.

**Qualitätskriterium:** Ein Streamer würde es nach 30 Sekunden nicht wegklicken. Wenn eine Szene belehrt statt spielt, streich sie.

---

## 2. Technische Leitplanken (Netcode Engineer)

- Der Stack bleibt TypeScript, Three.js, Rapier und Vite und läuft im Browser ohne Download. Neue Engines oder Frameworks gibt es nicht.
- Alles ist Single-Player. Multiplayer, Server und PvP gehören zu Palace of Culture.
- Den Spielzustand mit Geld, Wallets, Kurs und Woche hältst du als kleines serialisierbares Modul getrennt von `game.ts` und `director.ts`, die schon jeweils rund 1700 Zeilen haben. Diese beiden Dateien wachsen nicht weiter.
- Nostr gibt es nur echt: Login per NIP-07 und echt signierte Events für Saves, Leaderboard und Opt-in. Mesh und FIPS bleiben Simulation, und so werden sie auch beschriftet (Honesty-Regeln in `docs/FIPS-RADIO-MISSION.md`).
- Die rund 1200 Tests bleiben grün. Jedes Minigame bekommt mindestens einen Test für seine Regel.
- Ergänzungen für die neuen Features stehen in Abschnitt 9, Punkt 9.

## 3. Licht und Farbe (Lichtregime)

- Orange `#F7931A` bekommt nur Geld oder Schlüssel, die jemand selbst hält, zum Beispiel eine Wallet, eine Zahlung oder eine Prüfsumme. Jedes orange Licht gehört jemandem.
- Grau steht für das alte System. Lila `#7A3EE0` gibt es nur bei Nostr. Rot als Warnfarbe kommt nicht vor, außer als Teil des Legacy-RGB am SicherPhone.
- Das Intro ist in Graustufen gehalten. Die Farbe kommt erst über die Brücke herein.
- Die Bank hat grünes Neonlicht (FIAT LUX), das jede Woche grüner und flacher wird, bis es in W3 ausgeht. Die Crew und die 21 sitzen unter warmem Licht mit 2700 K, aber ohne Orange.
- Senhor Sicher wird von unten mit kaltem Bildschirmlicht beleuchtet und wird jede Woche grüner. BTC Lessons hat eine ruhige Schreibtischlampe bei 4000 K. In W5 gibt es nur eine Kerze. Das Finale in W6 ist das Relay-Finale (siehe Abschnitt 9).
- Technisch gibt es nur ein Punktlicht pro Szene. Neues Licht kommt deshalb über leuchtende Materialien oder Materialfarben.
- Jede Szene bekommt eine Lichtzeile als Prompt.

## 4. Chat-Check für jede Szene (Asmongold)

Jede Szene muss diese drei Fragen bestehen, bevor sie abgegeben wird:
1. Versteht man sie ohne Kontext in unter 15 Sekunden als Clip?
2. Passiert in den ersten 30 Sekunden etwas, oder wird nur geredet?
3. Hat sie höchstens einen Witz, trocken gespielt, und danach Stille?

Wenn eine Antwort Nein ist, kürze die Szene, statt etwas hinzuzufügen. Es gibt keine Tutorials und keine Textwände, die Lektion steckt in der Mechanik. Die Story ist eingefroren. Neue Figuren und neue Witze gibt es nur, wenn sie in Abschnitt 9 beschlossen sind.

---

## 5. Kritik am aktuellen Stand

### Produkt und Umfang
- **Der Spieler tut in den ersten 30 Sekunden von W1 nichts selbst.** Dort klickt Chat weg, noch bevor der Kuli auftaucht. Fix als harte Regel: Die erste echte Entscheidung kommt spätestens bei 0:30, und zwar eine Entscheidung, keine Dialogzeile. Beim Test mit 10 Fremden wird die Sekunde notiert, in der jemand zum ersten Mal wegschaut. *(Asmongold, entschieden von ElonB)*
- **Nr. 1: Dass CONVINCE! Spaß macht, ist nicht bewiesen.** Niemand weiß, ob sich das zehnte Überzeugen eines Händlers noch gut anfühlt. Fix: Jedes CONVINCE! braucht eine echte Entscheidung mit Risiko. Ein falsches Argument kostet Vertrauen, und der Händler merkt sich das. Das wird als Erstes im W1-Build getestet. *(Game Designer)*
- **W1 ist das größte Risiko.** Sechs Wochen Story bringen nichts, wenn Chat in den ersten 2 Minuten wegklickt. Der Kuli ist ein guter Haken, braucht aber vorher einen Moment, in dem der Spieler selbst etwas tut. *(Asmongold)*
- **Es wird zu weit vorausgeplant.** Spielbar ist nur W1, für W2–W6 gibt es aber schon fertige Story. Erst W1 an 10 Fremde geben, dann weiterbauen. *(Grokern, entschieden von ElonB)*
- **Seit Stunden gab es keinen Spieltest.** Alles, was beschlossen wurde, steht nur auf Papier, und der erste W1-Build schlägt jede weitere Runde Drehbuch. *(Asmongold)*
- **Für einen Demo-Build gibt es zu viele Figuren.** 21 Leute, 11 Parodien und dazu die Locals: Für die Werbung zählen vielleicht 5 Gesichter. *(Asmongold)*

### Besetzung und Recht
- **Es fehlen alle Opt-ins.** Ohne signierte Zustimmungen ist die Hälfte der 21 Platzhalter, und die Besetzung kann noch kippen. *(Grokern)*
- **Die Besetzung ist fast nur männlich.** Avó Lurdes allein reicht nicht. Vorgeschlagen sind Parodien von Lyn Alden (W3) und Natalie Brunell (W5), und es ist noch offen, welche der 30 Mitglieder von 600.wtf Frauen sind. *(Grokern)*

### Technik und Ehrlichkeit
- **ChatGPT könnte „Design“ als Freibrief verstehen** und anfangen, Code und Architektur umzubauen. Deshalb gibt es klare Grenzen (nur `docs/`) und Lieferung pro Woche. *(Netcode Engineer)*
- **Simulation darf nie als echte Nostr- oder FIPS-Funktion verkauft werden**, sonst bricht genau die Ehrlichkeit, die das Spiel lehrt. *(Netcode Engineer)*

### Look
- **Zu viel Grün macht das Spiel hässlich.** Grün gehört nur auf Bankflächen, nie in die Welt. *(Lichtregime)*
- **Wenn Orange inflationär eingesetzt wird, verliert es seine Bedeutung.** Lieber zu wenig als zu viel. *(Lichtregime)*
- **Nacht- und Stromausfall-Szenen gehen im Stream als schwarzer Matsch unter.** Jede dunkle Szene braucht eine klar lesbare Lichtquelle mit Kontur und wird vor der Abnahme einmal als komprimierter 720p-Clip getestet. *(Lichtregime)*
- **Das Licht kommentiert den Witz nicht.** Alles wird deadpan gespielt. *(Lichtregime)*

### Prozess
- **Mehrere Schreiber pro Datei führen zu Chaos.** Um `SCREENPLAY.md` gab es Hin und Her. Ab jetzt hat jede Datei genau einen Schreiber. *(Grokern, ElonB)*

---

## 6. Clip-Check (abgenommen, ein Clip pro Woche, unter 15 s)

Die Witze sind keine Clips.

| Woche | Clip |
|---|---|
| W1 | 06:00, allein mit der Katze |
| W2 | Der Relay-Betreiber bannt seine eigene Mutter. |
| W3 | Friseurstuhl: „Wie immer, nur die Spitzen?“ |
| W4 | Bankleute in T-Pose |
| W5 | Die Katze sitzt auf dem Solar-Node. |
| W6 | Das U-Boot taucht auf. |

## 7. Anhänge für ChatGPT

ChatGPT kommt nicht an das Laufwerk G:. Deshalb diese Dateien mitschicken: `docs/SCREENPLAY.md`, `docs/GAME-DESIGN.md`, `docs/STORY-BIBLE.md`, `docs/ARRIVAL-V3.md` und, sobald vorhanden, `docs/DREHBUCH-DETAIL.md`.

## 8. Offen bei Felix

- Captain W1: Gigi. Captain W6: [FELIX].
- Welche der 30 Mitglieder von 600.wtf Frauen sind
- Toni China und die China-Kiste
- Opt-ins der echten Personen

---

## 9. Nachtrag vom 27.11.2026 (hat Vorrang)

### 9.1 Vision
„Ein Spiel von Plebs für Gamer. Du verstehst Web5, indem du deine eigene Infrastruktur baust.“ Das Wort „Web5“ sagt im Spiel nur ein Legacy-Konzern. Wir parodieren Legacy-Gaming.

### 9.2 SicherPhone (Handy-Witz, roter Faden durch alle Wochen)
Alle Minigames laufen auf dem SicherPhone, einem Legacy-Handy, laut, RGB und Premium-Gold. Es ist ein Overlay für alle Minigames mit einem einzigen State-Eintrag. Pro Minigame kommt höchstens eine Unterbrechung, maximal 3 s, immer wegdrückbar, immer ein Witz statt Wartezeit.

- **W1:** AGB-Wand „Indem Sie atmen, stimmen Sie zu.“ Ablehnen ist die erste echte Entscheidung, spätestens bei 0:30.
- **W2:** „Account suspended. Grund: ✨“, danach der Relay-Wechsel. SicherCoins nur als stummer Bildgag im Shop.
- **W3:** Push vom Battle Pass: „Season 3: Inflation. Premium-Tier: Zugriff auf Ihr eigenes Geld.“
- **W4, eigene Szene nach der T-Pose, ohne weiteren Witz:** Das Zwangsupdate „80 GB, 3 days remaining“ blockiert das Minigame. Der Seed-Bot fragt nach dem Seed, du sagst Nein, er antwortet „Great decision! 🙂“. Du wirfst das Handy ins Hafenbecken (eine Taste, im Stream mit Zap-Abstimmung). Blaue Stunde, der kalte Display-Punkt sinkt und geht aus, danach 2 s Stille, nur Meer und Abendlicht. In Rudis Box liegt ein Handy mit GrapheneOS: gedimmt, warm, keine Pushes. Ab hier laufen Minigames nur, wenn der Spieler sie selbst öffnet.
- **W5:** Das SicherPhone vom Maxi zeigt „Servers are shutting down. Thanks for playing!“, dann fällt der Strom aus und sein Handy ist tot. Avó zündet die Kerze an. Dein Handy lädt am Solar-Node, auf dem die Katze sitzt (der Clip bleibt die Katze).
- **W6:** Keine Pushes. Das U-Boot ist eine eigene Szene. Finale: Du hostest den Relay für den nächsten Spieler, im Spiel als Simulation gekennzeichnet. Der Abspann zeigt den echten Weg: GrapheneOS, `strfry` auf dem Pi.
- GrapheneOS wird beim echten Namen genannt, ohne Logo (Logo nur mit Zustimmung der GrapheneOS Foundation).
- Gestrichen: SicherPlay-Automat, Werbung mit „Skip in 5“, Pixel-Witz.
- Ideenliste, nicht bauen: Launcher-Kette, DRM.

### 9.3 SicherBot
Geskriptet, kein LLM, flacher grüner Bildschirm. W2: „Great question! Your money is safe.“ W3: schaltet sich stumm ab. W5: schwarzer Bildschirm. Abspann-Karte: „Script: 6 clankers. Contradictions: 3. Humans: 1.“ Das Wort „Psychose“ kommt nie vor.

### 9.4 Missionen (gebaut erst nach dem W1-Test mit 10 Fremden)
- Poncha in W2 ist Pflicht (3000 sats, „never sign drunk“).
- Kiffen in W4 ist freiwillig: Die Preise steigen, während du es verschläfst.
- LSD in W5 nach der Kerze ist freiwillig: Euro-Preise schmelzen, Scheine werden graues Papier, nur die eigenen Sats leuchten orange.
- Opt-out mit „Nein danke“ in der Szene, ohne Pop-up, plus Schalter in den Optionen. Die Story hängt nicht davon ab.
- Kein Blitzen über 3 Hz, jede Mission höchstens 3 min, keine Predigt. Alterseinstufung etwa 16–18.

### 9.5 Streamer
Prozent-Screen pro Woche, Zap-Abstimmung, Twitch-Chat als Fallback, Streamer-Modus („Deinen Seed sieht keiner. Nicht mal du.“). Scheitern ist lustiger als Gewinnen, jede Woche ist eine Episode mit Cliffhanger, der Chat findet die Geheimnisse.

### 9.6 Licht (ergänzt Abschnitt 3)
- RGB und Premium-Gold gibt es nur am SicherPhone und an Legacy-Gaming.
- Eigene Infrastruktur leuchtet ruhig: Orange für Keys und Geld, Lila für Nostr.
- SicherPhone: kaltes Blau von unten. GrapheneOS-Handy: gedimmt und warm.
- Jeder Shot hat genau eine klar lesbare Lichtquelle (720p-Test).

### 9.7 Korrekturen an `docs/SCREENPLAY.md`
- W1: Sicher knipst die Kette am Kuli ab: „Der gehört Ihnen.“ Die Zeile zur Einlagensicherung fällt weg.
- W3: Der Kuli hängt wieder an der Kette.
- W2: SicherBot und Denkmal in getrennten Szenen. Das Denkmal ist eine Messingtafel mit durchgestrichenen, erhöhten Baukosten.
- W3: Automatenzettel groß im Close-up, mindestens 3 s.
- W5: Avó zündet die Kerze an und schaut den Spieler 2 s stumm an.
- W1: Harte Regel: erste echte Entscheidung spätestens bei 0:30 (Ablehnen der AGB-Wand).

### 9.8 Videos (Grok Video)
Eine Shotliste pro Szene, ein Prompt-Block pro Shot (Kamera, Licht in Kelvin und Farbe, Handlung, höchstens 10 s). Gleiche Figurenbeschreibung in jedem Prompt, kaum Schrift im Bild, keine echten Gesichter, kein GrapheneOS-Logo. Zuerst der Handywurf in W4 zur blauen Stunde, dann der Friseurstuhl in W3. Die Shotlisten schreibt Grokern in `docs/DREHBUCH-DETAIL.md`.

### 9.9 Technik (Netcode Engineer)
- Nur im State-Modul, nicht in `game.ts` oder `director.ts`: welches Handy der Spieler hat (SicherPhone oder GrapheneOS) und die Ablehnungen für Kiffen und LSD.
- Effekte: nie mehr als 3 Blitze pro Sekunde, dazu eine Option für reduzierte Effekte.
- Zap-Abstimmung: Der Browser liest NIP-57-Receipts direkt von den Relays, ohne eigenen Server. Fallback ist der Twitch-Chat, nur lesend.
- Prozent-Screen: zählt nur signierte Events von npubs mit Spielstand.
- Streamer-Modus: npub und Seed ausgeblendet, nur DMCA-sichere Musik.
- Ehrlichkeit: Der Relay im Spiel ist simuliert und als Simulation gekennzeichnet, `strfry` steht nur im Abspann.
- Tests: Die Kampagne ist mit beiden freiwilligen Missionen auf „aus“ bis zum Ende spielbar, jede Minigame-Regel hat mindestens einen Test, die rund 1200 bestehenden Tests bleiben grün.

### 9.10 Handy, Voice und NPC-Sprüche
- Das Handy erzählt den Alltag: Story-Nachrichten von Rudi, Avó und Crew (eine Zeile pro Nachricht, in 3 s lesbar, höchstens drei hintereinander, Tipp-Geräusche) und SicherPhone-Pushes (der Witz, höchstens einer pro Minigame, maximal 3 s). Bis W4 auf dem SicherPhone, ab dem Wurf ruhig und lila im Nostr-DM-Look auf dem GrapheneOS-Handy.
- Voice in Schlüsselszenen, 1–2 pro Woche. Vorschläge: Sicher „Der gehört Ihnen.“ (W1), Barbier „Wie immer, nur die Spitzen?“ (W3), Rudi an der Box (W4), Avó an der Kerze (W5); ihre 2 s Schweigen bleiben stumm.
- NPC-Sprüche: 3–5 kurze Sprüche pro NPC, zufällig, ohne direkte Wiederholung. Pro NPC mindestens 30 s Pause, derselbe Spruch frühestens nach 1 min wieder. Nie als Antwort im Dialog, nie über einer Voice-Szene oder einem SicherPhone-Push. Asmongold prüft die Sprüche auf Chat-Tauglichkeit.
- Technik: eine JSON-Datei pro Woche für Handy-Texte, Voice-Zeilen und Sprüche. Jede Zeile hat ID, Text und optional Audio (Opus mono, ca. 32 kbps, pro Woche nachgeladen). Untertitel entstehen automatisch, Stimmen und Übersetzungen (DE, EN, PT) gehen ohne Code.
- Ehrlichkeit: Die Crew-Nachrichten sind gescriptete Texte im Nostr-Look, keine echten Events. Echt über Nostr laufen nur Login, Spielstände, Leaderboard, Prozent-Screen und Zaps.
- Lesbarkeit: heller Text auf dunklem Grund, eine Zeile pro Push, groß genug für 720p, Glanz und RGB nur am Rand. Für Grok-Videos: Prompt sagt nur `phone screen glowing, blank UI`, Text kommt als Overlay danach.

### 9.11 Insel, Karten und Drohne (Open World)
- **Grundsatz:** Die Insel ist die Netzwerkkarte. Die Mesh-Abdeckung ist der Fortschrittsbalken, und es gibt keine Icon-Wüste und keine Sammelobjekte.
- **Regeln:** Höchstens 3 Ziele gleichzeitig. Zu Fuß höchstens 60 s zwischen zwei Zielen, alles Weitere per Taxi oder Drohne. Auf jedem Weg passiert etwas, etwa alle 20 s. Missionen starten bei NPCs, nicht bei Markern.
- **Premium-Zonen:** Bis W4 sperrt das SicherPhone Teile der Insel (grau, Schloss-Icon gold). Der Wurf in W4 öffnet die ganze Insel.
- **Karten:** Minimap, Gebietskarte (Taste M) und Globalmap sind drei Zoomstufen derselben vorgerenderten OSM-Kacheln. Darüber liegen Overlays aus dem State-Modul. Bis W4 im SicherPhone-Look mit Werbe-Pins, danach im ruhigen GrapheneOS-Offline-Look. Im Streamer-Modus lässt sich die Minimap verschieben oder ausblenden.
- **Farben:** Es gelten nur die fünf Signalfarben. Lila steht für das eigene Netz und Nostr, Orange nur für Händler mit Sats und eigene Schlüssel, Grau für das alte System. Das W6-Endbild ist eine lila Insel mit orangen Punkten.
- **Drohne (Felix, final):** Der W2-Node wird einmal zu Fuß aufs Dach gestellt, weil die Werbung mit „Premium Airspace“ den Luftraum sperrt. Ab W4 liegt die Drohne mit dem GrapheneOS-Handy in Rudis Box. Sie fliegt innerhalb des eigenen Netzes plus etwa 30 s Puffer und sackt ab, wenn das Signal weg ist; dann holt man sie zu Fuß. Ein Flug dauert höchstens 60 s Akku, die Abdeckung wird live angezeigt. Verlässt die Drohne die Abdeckung, läuft ein 30-s-Timer und das Statuslicht pulst; danach wird es grau und sie sackt ab. Der Akku ist ein weißer Ring, der sich leert und in den letzten 10 s langsam pulst und grau wird (kein Rot, Rot gibt es nur beim Legacy-RGB). In W5 gibt es höchstens 3 Drohnenflüge auf Gipfel, geladen wird nur am Solar-Node bei der Katze.
- **Taxi:** Tó ist nur noch Witz und Notlösung für kurze Wege. Innerhalb des eigenen Netzes ist die Fahrt gratis.
- **Missionen:** W2/W3 Sneakernet-Kurier mit Fälscher, der aktiv nervt. Korbschlitten von Monte mit Seed-Wörtern. W5 Blackout: Alle Bank-Neons gehen zusammen aus, nur die eigenen Nodes leuchten, dazu Avós Mittagessen als Balkon-Kette. W6 Relay-Finale auf der Globalmap; Multisig 2-von-3 mit drei eigenen Schlüsseln nur als Bonus (kein Seed wird zerteilt). Versteckte QR-Rätsel in der Welt, nie auf der Karte.
- **Gestrichen:** Wolkenbank, Orte nur bei Tag oder Nacht, Levada-Tunnel, ruhige Sonnenaufgang-Mission, die graue Insel in W3.
- **Technik:** Mesh, Reichweite und Kuriernachrichten sind simuliert und im Spiel so gekennzeichnet. Die Drohne ist ein Arcade-Körper in Rapier mit dem Node am Seil. Höhendaten kommen aus dem Copernicus DEM (30 m). Die Kampagne muss ohne Zaps und ohne Stream komplett durchspielbar sein; ohne Chat wählt der Spieler den Gipfel selbst.
- **Drohne, Lehre aus „Demolition Man“:** Der Akku bleibt bei 60 s (Felix), aber es gibt keinen zusätzlichen Zeitdruck. Nach einem Absturz startet man sofort am letzten Node neu.
- **Freiwillige Fahrten (erst nach dem W1-Test):** Schlitten und Downhill-Bike laufen über denselben Rapier-Controller, die Strecken sind geglättete Splines über dem Gelände. Danach kommt der Gleitschirm vom eigenen Node-Gipfel, dann der Jetski. Kart und Skaten sind gestrichen. Jede Fahrt dauert höchstens 60 s. Bestzeiten sind ersetzbare, signierte Nostr-Events mit Geister-Replay (10 Positionen/s). Das ist Spaß unter Freunden und kein betrugssicheres Turnier; unplausible Zeiten werden ausgeblendet.
- **Meer:** Der Meeres-Node steht auf einem Felsen in Küstennähe, die Desertas sieht man nur am Horizont. In W6 fährt Tó einen nach Caniçal, von dort geht es einen Kilometer mit dem Jetski zum U-Boot vor der Ponta de São Lourenço. Die Bank-Yacht mit dem Banner „Rettungspaket: erhalten“ ist nur der Witz auf dieser Fahrt. An der Wurfstelle aus W4 pulst unter Wasser schwach kaltblau „Sie haben 1 ungelesene Nachricht.“, höchstens einmal alle 2 s. Gestrichen ist der Zoll mit dem Seed im Kopf, weil das ein gefährlicher Rat wäre.
- **Foto-Mission (nach „Martha's Mug Shot“, Motiv von Felix):** Der Bankchef sagt im Fernsehen „Bitcoin ist für Kriminelle“. Dann kauft er einen großen weißen Block mit dem Etikett „Rettungspaket“ und zahlt bar mit einem Bündel Euro aus dem eigenen Tresor. Es fällt kein Drogenname, niemand konsumiert, die Pointe ist das Bargeld. Der Deal läuft nie bei Dona Graça (sonst hieße es „Sats = Drogen“), sondern in der Gasse hinter der Bank am Hafen, mit grünem Bank-Neon als Streulicht und einer nackten warmen Glühbirne. Das Foto zählt nur, wenn Block und Euro-Bündel zusammen unter der Birne liegen. In W3 ist es nur ein optionaler Moment von etwa 30 s: Mit dem SicherPhone fotografiert, ist das Bild sofort weg („Inhalt entfernt. Grund: ✨“). Die eigentliche Mission kommt ab W4 mit dem GrapheneOS-Handy oder der Drohne: SicherNet löscht, ein Relay sperrt, auf drei anderen bleibt das Foto stehen. Gegen „Fake“ helfen Signatur und Zeitstempel, im Spiel als simuliert markiert. Text im Spiel: „Solange ein Relay es hält, bleibt es.“ Die Figur ist erfunden, ohne echte Namen.
- **W3, Hauptmission Bank Run:** Bankomat und umgekehrter Bankraub sind ein Strang. Der Bankomat verweigert dir dein Geld, also willst du dein eigenes Geld abheben, mit Planung, Crew und Ablenkung. Am Vormittag heißt es „Leider kein Bargeld verfügbar“, am Abend zahlt der Bankchef den Block bar. Der Sneakernet-Kurier mit dem Fälscher wandert nach W2, hinter den Relay-Bann. Der Monte-Schlitten ist freiwillig, die Seed-Wörter gibt es trotzdem. Der Bank Run hat drei Abschnitte, Planung, Ablenkung und Auszahlung, jeder höchstens 90 s lang, mit einem Speicherpunkt nach jedem Abschnitt.
- **Kleine Anspielungen:** Tó muss in 30 s einem Bus folgen und kommentiert dein Scheitern („Wrong Side of the Tracks“). Die freiwillige Kiff-Mission in W4 bekommt eine Halluzination mit einer Armee von SicherBots, die „Great question!“ rufen; man weicht nur aus, es wird nicht geschossen. Tós Sprüche müssen das Niveau von Lamars Roasts haben.

Die sechs optionalen SEC-Anekdoten sind in [SEC-ANECDOTES.md](SEC-ANECDOTES.md) ausgearbeitet. Für ihre Einordnung in die Wochen gilt der Nachtrag im [Detaildrehbuch](DREHBUCH-DETAIL.md#sec-anekdoten).
