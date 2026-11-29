# SECsim – Drehbuch im Detail, Shot für Shot (DREHBUCH-DETAIL)

CLAUDE.md is the only authority. This document is a proposal by another AI; where it differs from CLAUDE.md or docs/WEEK-PLAN.md, those win (Felix, 2026-11-29).

**Status:** Entwurf, 27.11.2026, Schreiber: Grokern. Einziger Schreiber dieser Datei ist Grokern (von ElonB bestätigt).
**Quelle:** `docs/SCREENPLAY.md` (Story-Freeze, bleibt eingefroren), dazu `STORY-BIBLE.md`, `GAME-DESIGN.md`, `DESIGN-GUIDE.md` und die Änderungsliste aus dem Raum „SECsim Design“. `SCREENPLAY.md` und `REVIEW.md` werden nicht angefasst. Wo diese Datei vom Drehbuch abweicht, gilt diese Datei.
**Zweck:** Felix rendert die besten Szenen mit Grok Imagine Video. Jeder Shot hat deshalb einen fertigen englischen Prompt zum Einfügen.

**Markierungen:** **[FELIX]** = Felix entscheidet · **[OFFEN ElonB]** = Produktentscheidung offen · **[Asmon]** = Chat-/Stream-Test durch Asmongold · **[Vorschlag]** = von Grokern ergänzt, nicht abgenommen · **[EN beim Lock]** = deutsch abgenommene Witzzeile, englische Fassung beim Lock · **[LICHTBLOCK Lichtregime]** = Platz für den festen Lichtblock von Lichtregime.

### Eingearbeitete Änderungen (gelten vor `SCREENPLAY.md`)
1. **W1, Kuli:** Senhor Sicher knipst die Kette ab: „Der gehört Ihnen.“ Die Einlagensicherungs-Zeile entfällt. In W3 hängt der Kuli wieder an der Kette am Schalter.
2. **W2:** SicherBot und das Inflationsdenkmal sind getrennte Szenen. Denkmal = Messingtafel „Baukosten 2 Mio. €“, durchgestrichen auf 4 Mio. €, dann 9 Mio. €, frischer Klebezettel, kein gesprochener Text.
3. **W3:** Automatenzettel „Danke für Ihre Spende an die Stabilität.“ groß im Close-up, mindestens 3 s.
4. **W5:** Avó zündet die Kerze an und schaut den Spieler 2 s stumm an, dann der Maxi, Schnitt. Katze und schwarzer SicherBot-Bildschirm stehen im Hintergrund, ohne eigenen Beat.
5. **W1, harte Regel:** Die erste echte Entscheidung fällt spätestens bei 0:30: Ablehnen der AGB-Wand.
6. **SicherPhone-Faden** (ElonB, final): W1 AGB-Wand · W2 Account-Bann „Account suspended. Grund: ✨“ mit Relay-Wechsel; SicherCoins nur als stummer Bildgag im Shop; die Werbung „Skip in 5“ ist gestrichen · W3 Battle-Pass-Push mitten im Minispiel · W4 Zwangsupdate, eigene Wurf-Szene nach der T-Pose-Szene, genau 4 Shots, Blaue Stunde · W5 Server-Abschaltung auf dem SicherPhone des Maxis · W6 keine Pushes, U-Boot als eigene Szene, Relay-Finale. Pro Minispiel höchstens eine Unterbrechung, maximal 3 s, immer wegdrückbar, immer ein Witz statt Wartezeit.
7. **Missionen** (gebaut erst nach dem W1-Test): Poncha W2 (Pflicht), Kiffen W4 und LSD W5 nach der Kerze (beide freiwillig, „Nein danke“ in der Szene, kein Popup, Effekte abschaltbar, nichts blinkt öfter als 3× pro Sekunde).
8. **Clip-Tabelle bleibt:** W1 Katze 06:00 · W2 Relay-Betreiber bannt seine Mutter · W3 Friseurstuhl · W4 Bankleute in T-Pose · W5 Katze auf dem Solar-Node (die Kerze ist ein Bildreim, kein Clip) · W6 U-Boot taucht auf.
9. **Vision:** „Ein Spiel von Plebs für Gamer. Du verstehst Web5, indem du deine eigene Infrastruktur baust.“ Legacy schreit in RGB, die eigene Infrastruktur leuchtet leise.
10. **Stimme (Felix, Korrektur):** Den Alltag erzählt das Handy als Text. Echte Stimme nur in 1–2 Schlüsselszenen pro Woche (siehe Abschnitt C). Jede NPC hat 3–5 kurze Barks (siehe Abschnitt D). Alle Zeilen liegen pro Woche in JSON.
11. **Finale Entscheidungen (ElonB, 27.11.2026, 22:14):** W4-T-Pose bleibt im Mondlicht, harter Schnitt, der Wurf spielt am nächsten Abend in der Blauen Stunde · Cold Blue gehört nur dem SicherPhone bis zum Wurf, das GrapheneOS-Handy ist nur „dim warm screen, low brightness, no notifications“ · Friseurstuhl: Das Neon stirbt erst im letzten Shot · Rudi an der Box: „Hold what you hold.“ · SicherBot ab W2 als stummes, ausgegrautes Icon auf dem SicherPhone, sinkt in W4 mit · Relay-Betreiber W2 nur Barks, keine Stimme · Avó vor und während ihres 2-s-Blicks komplett stumm · Wurf: Der Spieler drückt die Taste selbst, vorher Zap-Abstimmung; stimmt Chat für „behalten“, kommt noch ein Werbe-Push und das Handy fliegt trotzdem; ohne Stream gleich (der Spieler wirft).

### Offene Punkte
- **[Asmon]** Barks (Abschnitt D) bleiben Entwurf, bis Asmongold sie geprüft hat (im Chat gepostet).
- **[GEKLÄRT]** „Thank you for your time.“ gehört nur dem Grauen Herrn (Asmongold).
- **[OFFEN Lichtregime]** Das SicherPhone hat RGB-Streifen. In der Wurf-Szene sind sie aus, damit das Display die einzige Lichtquelle bleibt (steht im Prompt als „RGB strips dark“).
- **[FELIX]** Rudis Look und Stimme, Optik der Box, Kapitän W6, Zeitpunkt der Kuli-Szene und der BTC-Lessons-Szene, Ort der Kiffen-Mission in W4.
- **[FELIX]** Aussehen der Katze und der Spielfigur sind nirgends festgelegt. Hier steht ein Vorschlag, damit die Clips zusammenpassen.

---

## A. Stil-Bibel fürs Video

### A1. Grok-Imagine-Regeln (gelten für jeden Prompt)
- **Ein Shot = eine Aktion, 6–10 s.** Grok Imagine Video 1.5 kann bis 15 s, aber kurze Shots bleiben stabiler und passen zur Regel „Clip unter 15 s“.
- **Jeder Prompt-Block enthält:** Setting, Figuren, Camera, Action, Light (Kelvin, welche Farben leuchten dürfen, eine Hauptlichtquelle), Duration, Style. Figuren, Handys und Orte stehen in jedem Prompt mit **wortgleicher** Beschreibung (Tabelle A2), sonst springen Gesichter und Requisiten zwischen den Clips.
- **Nur Parodie-Figuren, keine echten Gesichter.** Kein GrapheneOS-Logo, keine Marken, kein FIAT-LUX-Schriftzug aus der KI.
- **Text im Bild nur, wo der Text der Witz ist, und auch dann in der Post.** KI-Video verstümmelt Schrift. Im Prompt steht „blank screen“, „blank plaque“ oder „blank slip“, der Text kommt im Schnitt als Overlay drauf.
- **Licht:** Genau eine klar lesbare Lichtquelle pro Shot, die auch in komprimiertem 720p hält. Orange (`#F7931A`) nur, wenn Sats oder Keys im Bild sind, die jemand selbst hält. Lila (`#7A3EE0`) nur bei Nostr. Bank-Grün wird von W1 bis W3 grüner und flacher, bis es ausgeht. Nichts blinkt öfter als 3× pro Sekunde.
- **Ton:** Grok erzeugt Ton mit. Für Witze und Stille den Ton in der Post selbst legen (siehe B-Top-Szenen). Gesprochene Zeilen nur in den Stimm-Szenen (Abschnitt C).
- **Workflow:** Erst Keyframe als Standbild (Grok Imagine Image), dann animieren (Image-to-Video). Für wiederkehrende Figuren ein Referenzblatt pro Figur anlegen und als Reference Image mitgeben (Video 1.5 nimmt bis zu 14 Referenzbilder sowie erstes und letztes Bild).

### A2. Feste Beschreibungen (wortgleich in jeden Prompt kopieren)
| Wer/Was | Prompt-Text (EN, wortgleich) | Hinweis |
|---|---|---|
| Spieler | the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible | Gesicht nie im Bild. Look [FELIX], hier Vorschlag |
| Spieler, Ego-Sicht | first-person view of the player's own hands in plain grey hoodie sleeves | |
| SicherPhone | a chunky gold-plated smartphone with rainbow RGB light strips along its edges | Legacy schreit in RGB und Gold |
| GrapheneOS-Handy | a plain matte black smartphone, no logo, no branding | Name im Spiel „GrapheneOS“, positiv, ohne Logo |
| Senhor Sicher | Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile | Filialleiter, Gegenspieler mit Gesicht |
| SicherBot | SicherBot, a flat green rectangular screen on the bank counter showing a simple smiling face icon | einzige perfekt glatte Stimme |
| Avó Lurdes | Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes | |
| Katze | a scruffy grey tabby cat with one torn ear | [Vorschlag], Look nirgends festgelegt |
| Maxi | the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin | trägt in W5 ebenfalls ein SicherPhone; kein Orange am Körper |
| Relay-Betreiber | the relay operator, an invented pale night-owl man in his thirties, faded black hoodie, headphones around his neck, dark circles under his eyes | |
| Mutter des Relay-Betreibers | his mother, an invented cheerful elderly woman in a floral blouse and reading glasses | |
| Rudi | Rudi, a figure in total silhouette, face never shown | Look [FELIX], bis dahin nur Silhouette |
| Dona Graça | Dona Graça, an invented warm middle-aged kiosk owner, dark curly hair, flowered apron | |
| Grauer Herr | a grey gentleman, an invented bank official in a grey suit and grey hat, expressionless | |
| Hafen | the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water | Ort der Wurf-Szene |
| Bank | the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter | Schild ohne Schrift, „FIAT LUX“ in Post |
| Cowork | the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants | |
| Lido | the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier | |
| Rudis Box | a small weathered wooden box with a rope handle | Optik [FELIX], Platzhalter |

### A3. Orte
- **Câmara de Lobos / Hafen:** Fischerboote, Steinkai, Hafenbecken. Hier fliegt in W4 das SicherPhone ins Wasser.
- **FIAT LUX:** Marmor, Neonröhren, grünes Schild. Von W1 bis W3 grüner und flacher, in W3 aus, in W6 dunkel.
- **Lido:** Meerwasserbecken, Steg, Brandung. Tischtennis, Bann, Nacht-Board.
- **Cowork:** Hof mit Tischtennis, Board, Router mit Katze, später Solar-Node.
- **Altstadt / Avós Balkon:** enge Gasse, Wäsche, Balkon an Balkon.

### A4. Licht und Farbe (Lichtregime-Grundsätze)
| Was | Farbe/Kelvin | Darf leuchten |
|---|---|---|
| Eigenes Geld, eigene Keys | Orange `#F7931A` | nur wenn im Bild |
| Bank, Euro, SicherBot | flaches Grün, Neon ~5000–6500 K, schattenlos | W1–W3, dann aus |
| SicherPhone | kaltes Display-Blau, RGB-Streifen | nie gleichzeitig mit einer zweiten Hauptquelle |
| GrapheneOS-Handy | gedimmt, warm, ohne Push | |
| Crew, die 21 | warmes 2700 K, kein Orange | |
| Nostr | Lila `#7A3EE0` | nur Nostr-Elemente |
| Tutorial-Cameo BTC Lessons | 4000 K Schreibtischlampe | |

### A5. Kamerasprache
- **Spieler:** Ego-Sicht für Entscheidungen (Hände, Handy), Über-die-Schulter für Orte. Nie das Gesicht.
- **Bank:** symmetrisch, frontal, statisch, leicht von unten auf Senhor Sicher.
- **Crew und eigene Infrastruktur:** Handkamera, nah, ruhig atmend.
- **Witze:** statische Totale oder Insert, deadpan, nach der Pointe 1–2 s stehen lassen. Keiner im Bild lacht.
- **Schnitt:** harte Schnitte, keine Überblendungen außer beim Wechsel kalt → warm.

---

## B. Wochen W1–W6, Shot für Shot

Format pro Shot: **Nummer · Dauer · Einstellung** – Aktion / Licht / Ton / Dialog, darunter der englische Prompt.
Szenen ohne festen Inhalt (**[FELIX]**) haben nur einen Platzhalter-Shot.

### W1 · Maps: Keys and Lightning
Gefühl: aus dem Grau in die Sonne, ruhig und etwas seltsam. Clip: 06:00 allein mit der Katze. Stimm-Szene: Senhor Sicher, „Der gehört Ihnen.“

#### W1-S0 · Ankunft, AGB-Wand (0:00–0:30, harte Regel)
[LICHTBLOCK Lichtregime] · Vorschlag: blasses Mittagslicht im Atlantikdunst ~6000 K; im Bild leuchtet nur das SicherPhone.

**W1-S0-1 · 7 s · Ego-Sicht, nah** – Das SicherPhone bootet in der Hand mit RGB-Fanfare. Licht: Display und RGB als einzige Quelle. Ton: lauter Boot-Jingle, Kofferrollen. Dialog: –
```
Setting: an airport forecourt in Madeira at midday, hazy Atlantic light.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges.
Camera: first-person, close, slight handheld.
Action: the phone boots up with a loud flashing rainbow animation, its RGB strips pulsing slowly.
Light: the phone's RGB glow is the only bright source; hazy flat daylight ~6000K in the background; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S0-2 · 8 s · Insert Display** – Eine endlose AGB-Wand scrollt. Text in Post: „Indem Sie atmen, stimmen Sie zu.“ [EN beim Lock]. Zwei Tasten: Zustimmen (riesig, gold) und Ablehnen (winzig). Ton: Scrollgeräusch, Hotline-Musik. Der Spieler drückt Ablehnen, das ist die erste Entscheidung, spätestens bei 0:30.
```
Setting: close-up of a smartphone screen.
Characters: a chunky gold-plated smartphone with rainbow RGB light strips along its edges, first-person view of the player's own hands in plain grey hoodie sleeves.
Camera: extreme close-up on the screen, static.
Action: an endless wall of tiny blank grey legal text scrolls up; a huge glossy gold button and a tiny grey button appear; a thumb presses the tiny grey button.
Light: the screen is the only bright source, cold and flat; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Blank text lines only, text is added in post.
```

#### W1-S1 · Kiosk von Dona Graça
[LICHTBLOCK Lichtregime] · Vorschlag: blasses Mittagslicht im Dunst ~6000 K. Graças Handy ist das einzige Orange.

**W1-S1-1 · 8 s · Halbnah** – Graça hält die graue Quittung hin (Text in Post: „Abroad fee 2.75 € · Fee for the fee 0.21 € · Thank you for your time.“). Ton: trockenes Piepen des Kartenlesers. Bark statt Dialog: GRAÇA „Euros, they print. These, nobody prints. Not even me.“ (Text, im Spiel als Untertitel)
```
Setting: a small airport kiosk in Madeira, hazy midday.
Characters: Dona Graça, an invented warm middle-aged kiosk owner, dark curly hair, flowered apron, the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible.
Camera: medium shot over the player's shoulder, static.
Action: Dona Graça hands over a long grey paper receipt with a faint amused smile.
Light: hazy flat daylight ~6000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Receipt is blank, text added in post.
```
**W1-S1-2 · 6 s · Insert** – Ihr Handy zeigt auf deins, Ping, +100,000 sats. Ihr Display glüht orange (Sats im Bild).
```
Setting: kiosk counter, hazy midday.
Characters: Dona Graça's hand holding a simple phone, first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges.
Camera: close insert, the two phones meet.
Action: she taps her phone towards the player's phone; her screen glows a soft warm orange.
Light: the orange screen glow is the only bright source (sats in frame); flat daylight fill ~6000K.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W1-S1b · Bankschalter, der Kuli (Stimm-Szene) · Zeitpunkt [FELIX]
[LICHTBLOCK Lichtregime] · Vorschlag: Neon flach grün ~6000 K, Senhor Sicher von unten im kalten Licht seines Headsets.

**W1-S1b-1 · 7 s · Frontal, leicht von unten** – Senhor Sicher hinter dem Marmor, ein Kuli an einer Kette am Schalter. Schild im Hintergrund (Text in Post, Weltgag ohne Beat): „Ihr Geld ist bei uns sicher. Vor Ihnen.“ [EN beim Lock]. Ton: Neonsummen.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, behind the counter; a cheap ballpoint pen on a short metal chain fixed to the counter.
Camera: frontal, symmetrical, slightly low angle, static.
Action: Senhor Sicher smiles politely at camera and slides the chained pen forward.
Light: flat green neon ~6000K as the only source, shadowless; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S1b-2 · 8 s · Nah** – Er knipst die Kette mit einer kleinen Zange ab und reicht den Kuli. Dialog (Stimme): SICHER „Der gehört Ihnen.“ [EN beim Lock] Danach Stille.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile.
Camera: close-up on his hands and smile, static.
Action: he snips the pen's chain with small pliers and holds the pen out towards camera, then stays perfectly still.
Light: flat green neon ~6000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W1-S2 · Taxistand, Lido, weißer Hase
[LICHTBLOCK Lichtregime] · Vorschlag: erste volle Sonne ~5500 K, harte kurze Schatten; im Tunnel dunkel, Tunnelende als einzige Quelle.

**W1-S2-1 · 8 s · Halbtotale** – CONVINCE! mit Senhor Tó am Taxi (Minispiel-Ende): Er nickt. Ton: Fahrtwind. Bark: TÓ (Text).
```
Setting: a taxi rank in Funchal, hard midday sun.
Characters: an invented grumpy older taxi driver with a grey moustache leaning on a yellow taxi, the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible.
Camera: medium wide, static, over the player's shoulder.
Action: the driver crosses his arms, hesitates, then gives one reluctant nod.
Light: hard sun ~5500K as the only source, short shadows; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S2-2 · 8 s · Totale, Tunnel** – Ein weißer Hase hüpft in einen Tunnel, die Kohorte folgt auf E-Scootern. Ton: Scooter-Surren. Bark GIGI „GM.“ (Opt-in nötig, sonst erfundene Figur).
```
Setting: a road tunnel entrance on a cliff coast road in Madeira.
Characters: a white rabbit; a group of invented young people on e-scooters.
Camera: wide, static, from the tunnel side.
Action: the white rabbit hops into the dark tunnel, the scooter group follows it in.
Light: the bright tunnel exit far ahead is the only light source, the tunnel is dark; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W1-S3 · Di 06:00, allein mit der Katze (CLIP W1)
[LICHTBLOCK Lichtregime] · Vorschlag: Blaue Stunde ~8000 K, nur der Zettel am Board warm angeleuchtet. Keine Musik.

**W1-S3-1 · 8 s · Totale, statisch** – Leerer Hof, Tischtennisplatte, der Spieler steht allein da, die Katze sitzt auf der Platte. Zettel (Text in Post): „Mandatory table tennis at 06:00“. Ton: Stille, ein Ball rollt aus.
```
Setting: the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants, empty, at dawn.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, standing alone holding a table tennis paddle; a scruffy grey tabby cat with one torn ear, sitting on the table.
Camera: wide, static, symmetrical.
Action: a single table tennis ball rolls slowly across the table and drops; nobody moves.
Light: cold blue dawn ~8000K ambient; a small warm spot on a paper note on the notice board is the only bright source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S3-2 · 6 s · Nah** – Die Katze gähnt. Schnitt.
```
Setting: the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants, empty, at dawn.
Characters: a scruffy grey tabby cat with one torn ear, on the table tennis table.
Camera: close-up, static.
Action: the cat yawns slowly, then looks at camera.
Light: cold blue dawn ~8000K, one soft source from the sky; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W1-S4 · Fr, Schreckschuss „Scheduled maintenance“ und Demo Day „Proof of Coffee“
[LICHTBLOCK Lichtregime] · Vorschlag: flaches Fluoreszenz-Grün ~6500 K, schattenlos; die Kaffeemaschine ist das einzige warme Licht (2700 K).

**W1-S4-1 · 8 s · Totale** – Alle Handys flach grün (Text in Post: „Scheduled maintenance. Thank you for your time.“). Ton: Neonbrummen.
```
Setting: the cowork interior, desks and laptops.
Characters: several invented crew members holding phones.
Camera: wide, static.
Action: every phone screen in the room turns flat fluorescent green at the same moment; everyone freezes and looks down.
Light: flat fluorescent green ~6500K from all screens acting as one source, shadowless; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W1-S4-2 · 7 s · Nah** – Die Kaffeemaschine gurgelt weiter, warm, nimmt Sats (Display orange). Bark GREY GENTLEMAN „Coupon refused. Not in the book.“
```
Setting: a cowork coffee corner.
Characters: an espresso machine; first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark.
Camera: close-up, slow push-in.
Action: the espresso machine keeps brewing; a small payment glow on the phone pulses once in orange.
Light: the warm 2700K lamp above the machine is the only source; orange only on the phone screen (sats in frame).
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
Hinweis: In W1 hält der Spieler noch das SicherPhone; die Sats-Zahlung läuft über die Wallet-App.

#### W1-S5 · Fr Nacht, Daily Digest, Rudi
[LICHTBLOCK Lichtregime] · Vorschlag: eine warme Lampe 2700 K, dunkles Fenster, Meer.

**W1-S5-1 · 8 s · Ego-Sicht** – Bett, Digest auf dem Handy (Text in Post: „Your card: 2,281.04 €. From Monday it buys 5 % fewer sats.“). Zwei Rudi-Nachrichten, eine bekommt orangen Siegel-Glanz, eine bleibt grau. RUDI (Text, keine Stimme in W1): „They took a slice. Not a fee. A habit. Hold what you hold.“ Ton: nur Brandung.
```
Setting: a small rented bedroom at night, dark window with the sea outside.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark.
Camera: first-person, close, still.
Action: two identical blank message bubbles appear; one gets a soft warm orange seal glow, the other stays grey.
Light: one warm 2700K bedside lamp as the main source; orange only on the valid seal (key in frame).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Message text added in post.
```

#### W1 · Minispiel Levada (≤ 60 s), Cameo BTC Lessons (Zeitpunkt [FELIX])
Keine Video-Shots, gespielt im Spiel. Levada-Licht: grüner Waldschatten, Wasser glitzert, wenn es fließt. BTC Lessons unter 4000-K-Schreibtischlampe, nur seine Zeile „…and never photograph it.“ SicherPhone-Unterbrechung W1 ist die AGB-Wand (vor dem Minispiel).

---

**W1-Mittwoch:** Gigi ist Kapitän. Beim Pitch ist die ganze Kohorte da. Pablo betreut die Presse, Jin legt die Kopie des Crew-Buchs bereit.

### W2 · Maps: Nostr
Gefühl: Das Grau sickert zurück, aber dein Name bleibt deiner. Clip: Relay-Betreiber bannt seine Mutter. Keine Stimm-Szene, der Relay-Betreiber hat nur Barks.

#### W2-S1 · Barreirinha, Poncha (Pflichtmission)
[LICHTBLOCK Lichtregime] · Vorschlag: Morgensonne auf roten Dächern ~5000 K; Euro-Zeile hauch-grün, Sats-Zeile orange.

**W2-S1-1 · 8 s · Halbnah** – Der Kellner schenkt Poncha nach, keiner sagt etwas. Digest (Text in Post): „Poncha: 3,000 sats, same as last week. On your card: €3.16 instead of €3.00.“ Ton: Gläserklirren.
```
Setting: a small bar terrace in Funchal's Barreirinha, red tile roofs, morning.
Characters: an invented waiter in a white shirt; the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible at a table.
Camera: medium, static.
Action: the waiter silently refills a small glass of amber poncha and walks away.
Light: morning sun ~5000K as the only source; no orange except a faint glow on the player's phone screen if sats are shown.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W2-S1b · Schalter: SicherBot (eigene Szene)
[LICHTBLOCK Lichtregime] · Vorschlag: SicherBot-Grün flacher als in W1, ~6500 K, einzige Quelle.

**W2-S1b-1 · 8 s · Frontal** – Der Spieler fragt dreimal (Text-Auswahl, z. B. nach dem Klo), SicherBot antwortet jedes Mal gleich. Dialog: SICHERBOT „Great question! Your money is safe.“ (perfekt glatt). Danach Stille. Ab hier liegt SicherBot als stummes, ausgegrautes Icon auf dem SicherPhone, ohne eigenen Beat. In W4 sinkt es mit dem Handy.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, greener and flatter than before.
Characters: SicherBot, a flat green rectangular screen on the bank counter showing a simple smiling face icon.
Camera: frontal, symmetrical, static, screen centred.
Action: the smiling face icon blinks once in exactly the same way three times in a row.
Light: the flat green screen ~6500K is the only source, shadowless; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W2-S1c · Das Inflationsdenkmal (eigene Szene, kein Text gesprochen)
[LICHTBLOCK Lichtregime] · Vorschlag: graues Mittagslicht ~6000 K, Messing ohne Glanz.

**W2-S1c-1 · 8 s · Halbtotale** – Ein grauer Herr zieht stumm ein Tuch von einem kleinen Denkmal. Ton: höflicher Einzelapplaus, Wind.
```
Setting: a small paved square in Funchal, overcast midday.
Characters: a grey gentleman, an invented bank official in a grey suit and grey hat, expressionless.
Camera: medium wide, static, frontal.
Action: the grey gentleman pulls a grey cloth off a small stone monument with a brass plaque, then stands still.
Light: flat overcast daylight ~6000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W2-S1c-2 · 8 s · Insert, Messingtafel** – Text in Post: „Baukosten 2 Mio. €“, durchgestrichen auf 4 Mio. €, dann 9 Mio. €, frischer Klebezettel. Kein Wort. [EN beim Lock]
```
Setting: close-up of a brass plaque on a stone monument.
Characters: none.
Camera: extreme close-up, very slow push-in.
Action: a fresh yellow sticky note is slapped onto the plaque by a gloved hand, covering older crossed-out lines.
Light: flat overcast daylight ~6000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Plaque and note are blank, numbers added in post.
```

#### W2-S2 · Cowork, Mapskys Talk, die Cloud stirbt
[LICHTBLOCK Lichtregime] · Vorschlag: Beamerkegel im Halbdunkel; dann ein einsames Standby-LED; dann Laptops warm 2700 K.

**W2-S2-1 · 8 s · Totale** – Der Beamer geht aus, ein Standby-LED bleibt („die Cloud“). Dann gehen Laptops nacheinander warm an. Bark MAPSKY „Nu. Who has a copy? Davai.“ [Vorschlag]
```
Setting: the cowork interior, dim, an audience on chairs.
Characters: invented crew members with laptops.
Camera: wide, static, from the back of the room.
Action: the projector beam dies, leaving one tiny standby LED; then laptops open one by one with a warm glow.
Light: first the single standby LED, then warm 2700K laptop screens; one source at a time; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

Nach dem Talk bleibt Mapsky dabei, alle Pins selbst zu signieren. Gigi streicht ihn aus der Gruppe. Die Karte auf Shadrachs Laptop bleibt offen.

#### W2-S3 · Lido, Tischtennis, der Bann (CLIP W2)
Siehe Top-Szene #3 (Abschnitt E), dort komplett mit 4 Shots.

#### W2-S4 · Do Nacht, Lido-Board
[LICHTBLOCK Lichtregime] · Vorschlag: eine Lampe am Steg 2700 K, Mondlicht; Rudis Nachricht als einziges warmes Display.

**W2-S4-1 · 8 s · Halbnah** – Der Spieler trägt ein Relay ein (Lila-Akzent: Nostr). RUDI (Text): „THEY printed again. The coffee costs more and they will call it weather. A package is already on the water.“ Ton: leises Druckerrattern.
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, at night, the pier with one lamp.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark.
Camera: medium over the shoulder, static.
Action: the player types; a small violet dot appears on the phone screen and stays.
Light: one warm 2700K pier lamp as the main source, moonlight on the Atlantic; violet only on the screen dot (Nostr).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W2-S5 · Fr, Demo Day „Die Rohrpost“
[LICHTBLOCK Lichtregime] · Vorschlag: innen Bank-Grün auf dem Projektor, draußen Grillglut, letztes Abendlicht.

**W2-S5-1 · 7 s · Insert** – Racoodnis Tonne quillt über. BRAINORB „He ate the invitation.“ (Bark)
```
Setting: a backyard behind the cowork at dusk.
Characters: a raccoon half inside an overflowing trash bin.
Camera: close, static.
Action: the raccoon pulls a small paper capsule out of the bin and chews on it.
Light: warm grill embers 2700K as the only source; no orange glow beyond the embers.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W2 · Minispiel Lido-Bann + SicherPhone
SicherPhone-Unterbrechung (≤ 3 s, wegdrückbar; das graue SicherBot-Icon liegt stumm auf dem Homescreen): mitten in der Wasserschlacht „Account suspended. Grund: ✨“ [EN beim Lock], dann trägst du ein anderes Relay ein und spielst weiter. **SicherCoins:** stummer Bildgag im Grey Shop (ein Regal, jede Woche weniger Coins für 10 €), kein Push, keine Zeile.

---

### W3 · Bail-in
Gefühl: Der Boden ist weg. Clip: Friseurstuhl. Stimm-Szene: Senhor Sicher „Wie immer, nur die Spitzen?“

#### W3-S1 · Kneipe, Kartenspiel, Rug Pull
[LICHTBLOCK Lichtregime] · Vorschlag: Kneipenlampe 2700 K über dem Tisch, nachgedruckte Karten flimmern grün, deine Hand bleibt warm.

**W3-S1-1 · 8 s · Aufsicht** – Die Bank legt neue Karten nach, sie flimmern grün. Schild (Text in Post): „Inflation is just prices expressing themselves.“
```
Setting: a small tavern table at night.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a hand of cards; a grey-suited dealer's hands.
Camera: top-down, static.
Action: the dealer's hands keep sliding freshly printed cards onto the pile; the new cards shimmer faintly green.
Light: one warm 2700K lamp above the table as the only source; faint green only on the new cards; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W3-S1-2 · 6 s · Totale** – Montag: der Boden der Wohnung, der Teppich ist weg. FRANCHOVY „fix: carpet ownership race condition.“ (Bark)
```
Setting: a small apartment living room, bare tiled floor with a clean rectangle where a rug used to be.
Characters: none.
Camera: wide, static.
Action: dust floats in the empty rectangle; nothing else moves.
Light: hard morning sun ~5500K through one window as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W3-S2 · Grey App Store, PonchaCoin-Miner, Battle-Pass-Push
[LICHTBLOCK Lichtregime] · Vorschlag: kaltes, gleichmäßiges Store-Licht ~6500 K, schattenlos.

**W3-S2-1 · 6 s · Ego-Sicht** – Mitten im Kartenspiel-Minispiel (≤ 3 s, wegdrückbar) der Push (Text in Post): „Season 3: Inflation. Premium-Tier: Zugriff auf Ihr eigenes Geld.“ [EN beim Lock]. Daumen wischt weg.
```
Setting: close-up of a smartphone screen.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges.
Camera: first-person, close.
Action: a glossy gold banner slides down from the top with fireworks; the thumb swipes it away instantly.
Light: the phone screen is the only bright source, cold; RGB strips flash twice, never more than 3 times per second; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Banner is blank, text added in post.
```

#### W3-S3a · Warteschlange, Automatenzettel (eigene Szene)
[LICHTBLOCK Lichtregime] · Vorschlag: FIAT LUX auf maximalem Grün über der Schlange, ~6500 K.

**W3-S3a-1 · 6 s · Halbnah** – SicherBot geht als Erstes aus, stumm. Ton: Ventilatorbrummen.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a long queue of invented customers, maximum flat green.
Characters: SicherBot, a flat green rectangular screen on the bank counter showing a simple smiling face icon.
Camera: medium, frontal, static.
Action: SicherBot's screen switches off silently to black; the queue does not react.
Light: flat green neon ~6500K as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W3-S3a-2 · 8 s · Groß-Close-up, mindestens 3 s Standbild** – Der Automat spuckt einen Zettel aus. Text in Post, groß, ≥ 3 s stehen lassen: „Danke für Ihre Spende an die Stabilität.“ [EN beim Lock]
```
Setting: a queue ticket machine in a bank.
Characters: none.
Camera: extreme close-up on the slot, static; hold the final frame.
Action: the machine prints a small white paper slip and it slides out and stops.
Light: flat green neon ~6500K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Slip is blank, text added in post.
```

#### W3-S3b · Bail-in-Schalter, Friseurstuhl (CLIP W3, Stimm-Szene)
Siehe Top-Szene #2 (Abschnitt E), dort komplett mit Lichtblock von Lichtregime.

#### W3-S4 · Demo Day „Die Gästezimmer“ · Inhalt [FELIX]
**W3-S4-1 · 6 s · Platzhalter** – Gästezimmer im Halbdunkel. [LICHTBLOCK Lichtregime]
```
Setting: a small guest room in half darkness.
Characters: invented crew members sitting on a bed with laptops.
Camera: wide, static.
Action: they look at one laptop together in silence.
Light: one warm 2700K desk lamp as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W3-S5 · Nacht, Cowork-Keller, Rudi
[LICHTBLOCK Lichtregime] · Vorschlag: eine warme Kellerlampe 2700 K; draußen nur orange Inseln. „I am going dark“ = 1 s Schwarz, 1 s kein Ton.

**W3-S5-1 · 8 s · Totale** – Alle flüstern unter einer Lampe, Tischtennis-Klacken. RUDI (Text): „THEY locked the door from the inside and called it a rescue. Pay with what still moves. I am going dark.“ Dann 1 s Schwarz.
```
Setting: a cowork basement with a table tennis table.
Characters: invented crew members huddled together.
Camera: wide, static, low.
Action: they lean in and whisper; a ball rolls slowly off the table; cut to black.
Light: one warm 2700K bulb above the table as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

---

### W4 · Mesh: Die leere Insel
Gefühl: Stolz, dann Stille, dann findest du deine Leute wieder. Clip: Bankleute in T-Pose. Stimm-Szene: Rudi an der Box (Wurf-Szene, Shot 4): „Hold what you hold.“
**Reihenfolge (ElonB, final):** Do Nacht S3a T-Pose im Mondlicht → harter Schnitt → S3c Billard, S4 Grat, S5 Demo Day → **S6 Fr Abend, Blaue Stunde: der Handywurf** (eigene Szene, am nächsten Abend). So kollidiert der Wurf nicht mit dem T-Pose-Clip.

#### W4-S1 · Altstadt, Avós Balkon
[LICHTBLOCK Lichtregime] · Vorschlag: Nachmittagslicht ~4500 K in enger Gasse, Wäsche im Gegenlicht; jeder Hop blitzt einmal kurz orange am nächsten Balkon.

**W4-S1-1 · 8 s · Halbtotale, Untersicht** – Avó reicht eine Nachricht im Korb zum Nachbarbalkon. Digest (Text): „Grandma is 3 hops ahead.“
```
Setting: a narrow old-town lane in Funchal, balconies facing each other, laundry lines.
Characters: Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes, on her balcony.
Camera: medium wide, low angle from the lane, static.
Action: Avó lowers a small basket on a string across to the neighbouring balcony.
Light: afternoon sun ~4500K backlighting the laundry as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W4-S1-2 · 8 s · Two-Shot** – Der Maxi redet auf Avó ein, sie unterbricht ihn mit einem Blick. AVÓ (Bark/Text): „Und was machst du, wenn der Strom weg ist?“ [EN beim Lock]
```
Setting: Avó Lurdes's small balcony, old town Funchal, afternoon.
Characters: Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes; the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin, gesturing excitedly.
Camera: two-shot, static, eye level.
Action: the Maxi talks with big gestures; Avó raises one hand and he stops mid-gesture.
Light: soft afternoon sun ~4500K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S2 · Das Schiff, Masthead Node
[LICHTBLOCK Lichtregime] · Vorschlag: harter Wind, Seitenlicht ~5500 K, Mast als Silhouette, die Antenne oben ist der einzige orange Punkt (eigener Node). BTC Lessons unter 4000 K.

**W4-S2-1 · 8 s · Totale, Untersicht** – Qiao Lan knotet die Antenne oben am Mast fest. QIAO LAN (Bark): „A net is just knots that trust each other.“ [Vorschlag]
```
Setting: a wooden sailing ship moored in Funchal harbour, a tall 25-metre mast, windy.
Characters: an invented calm woman sailor in a dark jacket at the top of the mast.
Camera: low angle from deck, wide, slight wind shake.
Action: she ties a small antenna to the masthead with a firm knot.
Light: hard side light ~5500K as the only source; one small orange dot on the antenna (own node).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S3a · Do Nacht, Mondlicht: Die Bankleute frieren ein (CLIP W4)
[LICHTBLOCK Lichtregime] · Vorschlag: Screens maximal grün, dann aus; eingefrorene Bankleute im flachen Grün, die Crew im Mondlicht. Danach harter Schnitt.

**W4-S3a-1 · 8 s · Totale, statisch** – Grün auf allen Screens, ein Ton. Die Bankleute frieren mitten im Schritt in der T-Pose ein, die Crew läuft durch sie hindurch weiter.
```
Setting: a seaside promenade in Funchal at night, a bank branch with green screens in the background.
Characters: three of a grey gentleman, an invented bank official in a grey suit and grey hat, expressionless, walking; invented crew members walking past.
Camera: wide, static, side-on.
Action: the grey gentlemen freeze mid-step in a perfect T-pose, arms straight out; the crew keeps walking past them without looking.
Light: moonlight ~4100K as the only source on the crew; the frozen men lit flat green from the screens; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S3c · Do Nacht: Billard über Banden (Minispiel)
[LICHTBLOCK Lichtregime] · Vorschlag: Billard unter einer Lampe 2700 K, jeder Bandenstoß leuchtet einmal kurz orange nach (eigene Nachricht).

**W4-S3c-1 · 8 s · Aufsicht** – Ein Stoß über drei Banden. Netzplan (Bark): „Single point of failure: one raccoon.“
```
Setting: a billiard table in a dark bar at night.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves with a cue.
Camera: top-down, static.
Action: the cue ball banks off three cushions; each cushion contact leaves a brief soft orange trace.
Light: one warm 2700K lamp above the table as the only source; orange only on the traces (the player's own message).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S4 · Nacht, der Grat
[LICHTBLOCK Lichtregime] · Vorschlag: Sterne über der Wolkendecke; Rudis Nachricht als einziges leuchtendes Display (noch auf dem SicherPhone, RGB-Streifen aus); jede neue Linie zieht einen orangen Strich.

**W4-S4-1 · 8 s · Totale** – Eine orange Linie piept auf, die Namen der Crew kommen zurück. RUDI (Text): „They cut the lines. Good. Lines were never yours. A crate is coming. Do NOT bless it. Get your nodes UP. HIGH. Higher than their towers.“
```
Setting: a mountain ridge in Madeira at night above a sea of clouds, stars.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark, only the screen glows.
Camera: wide, static, from behind.
Action: a thin orange line traces across the phone screen; the player lifts the phone slightly.
Light: starlight ambient; the cold phone screen is the only bright source; orange only on the line.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S5 · Fr, Demo Day „Let the signal out“
**W4-S5-1 · 8 s · Totale** – Raus aus der Kiste, eine Minute Tageslicht. SHADRACH (Bark): „The raccoon did a better site survey than all of you.“ [LICHTBLOCK Lichtregime] · Vorschlag: volles Tageslicht ~5500 K.
```
Setting: a cramped demo room door opening onto a bright Madeira hillside.
Characters: invented crew members.
Camera: wide, static, from inside.
Action: the door swings open and the crew walks out into full daylight.
Light: full daylight ~5500K through the door as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W4-S6 · Fr Abend, Blaue Stunde: Der Handywurf (eigene Szene, genau 4 Shots)
Siehe Top-Szene #1 (Abschnitt E), dort komplett mit Lichtblock von Lichtregime.

#### W4 · Mission Kiffen (freiwillig) · Ort [FELIX]
Kurz, keine Video-Shots. Angebot in der Szene von einer Crew-Figur, Antwort in der Szene „Nein danke“ ohne Popup. Effekte abschaltbar, nichts blinkt öfter als 3× pro Sekunde. Die Kampagne geht ohne die Mission voll durch.

---

### W5 · Unplug
Gefühl: Stille, und trotzdem läuft es. Clip: Katze auf dem Solar-Node. Keine Stimm-Szene: Avó bleibt vor und während ihres Blicks komplett stumm.
**Lichtfolge W5:** immer genau eine Quelle. Tag: Sonne. Abend: SicherPhone des Maxis (kalt) → aus → deine Sats/Keys (orange, klein) → Avós Kerze (2700 K).

#### W5-S1 · Liegeplatz 7 · Inhalt [FELIX]
**W5-S1-1 · 6 s · Platzhalter** – [LICHTBLOCK Lichtregime] · Vorschlag: bedeckt ~6000 K. Ton: Wind, Leinen, knarzendes Schiff.
```
Setting: berth 7 in Funchal harbour, an old wooden ship tied up, overcast.
Characters: none.
Camera: wide, static.
Action: mooring lines creak and tighten as the ship moves gently.
Light: overcast daylight ~6000K as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W5-S2 · Schalter des Melderegisters
**W5-S2-1 · 7 s · Halbnah** – Eine Wartenummer, die nie aufgerufen wird. Bark: „Three to five business days.“ [LICHTBLOCK Lichtregime] · Vorschlag: Behördenneon ~6500 K.
```
Setting: a bleak government registry office counter.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a paper queue ticket.
Camera: medium close, static.
Action: the number display above the counter flickers once and stays on the same number.
Light: flat office neon ~6500K as the only source; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Display and ticket blank, numbers in post.
```

#### W5-S3a · Fr, Unplug: Die Katze zieht auf den Solar-Node (CLIP W5)
[LICHTBLOCK Lichtregime] · Vorschlag: Screens schwarz, danach nur Tageslicht ~5500 K; die Katze in der Sonne.

**W5-S3a-1 · 7 s · Totale** – Alle Screens im Cowork gehen gleichzeitig schwarz. Ton: Funkstatik hart und kurz, dann Stille.
```
Setting: the cowork interior, many monitors and a router on a shelf.
Characters: a scruffy grey tabby cat with one torn ear, lying on the router.
Camera: wide, static.
Action: every screen goes black at the same instant; the cat lifts its head.
Light: daylight ~5500K through the windows as the only source after the screens die; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W5-S3a-2 · 9 s · Halbnah** – Die Katze steht auf, geht hinaus und legt sich auf den warmen Solar-Node. Daneben lädt dein GrapheneOS-Handy (eigene Infrastruktur, einziges Gerät mit Strom). Digest (Text): „The cat understood FIPS without a workshop.“
```
Setting: the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants, a small solar panel with a box-shaped node on the courtyard wall.
Characters: a scruffy grey tabby cat with one torn ear; a plain matte black smartphone, no logo, no branding, plugged in next to the node.
Camera: medium, static.
Action: the cat walks over and curls up on top of the sun-warmed solar node next to the charging phone.
Light: full sun ~5500K as the only source; the phone screen dim and warm; no orange.
Duration: 9 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W5-S3b · Minispiel Wasserwerfer aufs Schiff
Keine Video-Shots. Licht: Gischt im Gegenlicht. Keine SicherPhone-Unterbrechung (dein SicherPhone liegt im Hafenbecken).

#### W5-S3c · Abend: Stromausfall, Avós Kerze (Stimm-Szene)
[LICHTBLOCK Lichtregime] · Vorschlag siehe Lichtfolge oben. Katze und schwarzer SicherBot-Bildschirm stehen im Hintergrund, ohne eigenen Beat.

**W5-S3c-1 · 7 s · Insert** – Auf dem SicherPhone des Maxis (Text in Post): „Servers are shutting down. Thanks for playing!“
```
Setting: Avó Lurdes's small kitchen at dusk, a dark tablet-like screen on the shelf in the background.
Characters: the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin, holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges.
Camera: close insert over the Maxi's shoulder.
Action: a glossy farewell banner with confetti appears on the phone screen.
Light: the phone screen is the only bright source, cold blue; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Banner blank, text in post.
```
**W5-S3c-2 · 6 s · Halbnah** – Stromausfall. Das Handy des Maxis geht aus. Schwarz bis auf ein kleines oranges Glimmen: deine Sats und Keys auf deinem Handy.
```
Setting: Avó Lurdes's small kitchen, sudden blackout.
Characters: the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin, holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges; first-person view of the player's own hands in plain grey hoodie sleeves holding a plain matte black smartphone, no logo, no branding at the edge of frame.
Camera: medium, static.
Action: the Maxi's phone screen dies; the room goes dark; a small soft orange glow remains on the player's phone.
Light: after the blackout the small orange phone glow is the only source (sats and keys in frame).
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W5-S3c-3 · 8 s · Nah, stumm** – Avó zündet eine Kerze an. Kein Wort. Ton: Streichholz, Flamme.
```
Setting: Avó Lurdes's small dark kitchen, a black screen and a sleeping grey tabby cat barely visible in the background.
Characters: Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes.
Camera: close-up, static.
Action: Avó strikes a match and lights a single candle on the table.
Light: the candle flame 2700K becomes the only source, clear warm contour on her face; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W5-S3c-4 · 6 s · Nah, frontal, stumm** – Avó schaut den Spieler 2 s stumm an. Kein Ton außer der Flamme.
```
Setting: Avó Lurdes's small dark kitchen.
Characters: Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes, a small pile of old gold coins in front of her.
Camera: frontal close-up, eye level, static, looking into the lens.
Action: Avó looks silently into the camera for two seconds, perfectly still, the gold glinting.
Light: one candle 2700K as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W5-S3c-5 · 6 s · Two-Shot** – Der Maxi tastet im Dunkeln nach seinem Seed-Zettel, beide schauen sich an. Schnitt.
```
Setting: Avó Lurdes's small dark kitchen.
Characters: the Maxi, an invented young man in a black t-shirt with a cartoon moon print, cap backwards, over-eager grin, patting his pockets in panic; Avó Lurdes, an invented small elderly Madeiran grandmother, grey hair in a bun, black cardigan, small gold earrings, calm steady eyes, counting gold coins.
Camera: two-shot, static.
Action: the Maxi stops searching and looks at Avó; she looks back; hard cut.
Light: one candle 2700K as the only source; no orange.
Duration: 6 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W5 · Mission LSD (freiwillig, nach der Kerze)
Kurz, keine Video-Shots. Angebot in der Szene, „Nein danke“ in der Szene, kein Popup. Effekte abschaltbar, reduzierte Effekte als Option, nichts blinkt öfter als 3× pro Sekunde.

#### W5-S4 · Testballon und Rudi
[LICHTBLOCK Lichtregime] · Vorschlag: Tageslicht ~5500 K; der orange Testballon zieht jede Leitung nach (eigenes Netz).

**W5-S4-1 · 8 s · Totale** – Der orange Testballon steigt über die Bucht. RUDI (Text, Großbuchstaben, Funkstatik): „THE BOX WORKS TOO WELL. DO NOT TRUST WHAT YOU CANNOT READ. Balloons. Up. Now. …“
```
Setting: the bay of Funchal seen from a hill, afternoon.
Characters: invented crew members holding a tether line.
Camera: wide, slow tilt up.
Action: a small orange test balloon rises on its tether over the bay.
Light: afternoon sun ~5500K as the only source; orange only on the balloon (own network).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W5-S5 · Übergabe von Schlüsselbund und 21 Bällen
**W5-S5-1 · 7 s · Nah** – Racoodni bringt alle 21 Tischtennisbälle zurück. [LICHTBLOCK Lichtregime] · Vorschlag: Golden Hour ~3500 K.
```
Setting: the cowork courtyard in Funchal: whitewashed walls, a table tennis table, a cork notice board, potted banana plants, golden hour.
Characters: a raccoon carrying a cloth bag.
Camera: close, low, static.
Action: the raccoon drops a bag on the table and white table tennis balls roll out.
Light: golden-hour sun ~3500K as the only source; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

---

### W6 · Du bist der Kapitän
Gefühl: Auflösung, das wärmste Licht des Spiels. Keine Pushes mehr. Clip: Das U-Boot taucht auf. Stimm-Szene: Rudi am U-Boot (ruhig und klar).

#### W6-S1 · Dein eigener Walk
**W6-S1-1 · 8 s · Über die Schulter** – Der Spieler führt die Kohorte. [LICHTBLOCK Lichtregime] · Vorschlag: klares Morgenlicht ~5000 K.
```
Setting: a coastal path in Madeira, clear morning.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, walking ahead; invented crew members following.
Camera: over the shoulder, slow handheld follow.
Action: the player walks ahead and points down the path; the group follows.
Light: clear morning sun ~5000K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W6-S2 · Firmware-Check mit Shadrach (ohne Seed-Bot)
Der Seed-Bot ist nach W4 gewandert. Hier nur die Prüfung im Team. BTC LESSONS: „Verify the download. Always.“ (kein Extra-Satz).
**W6-S2-1 · 8 s · Nah** – Die Prüfsumme stimmt und leuchtet kurz orange. [LICHTBLOCK Lichtregime] · Vorschlag: Werkstattlampe 4000 K.
```
Setting: a small workshop bench with a hardware wallet and a laptop.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves; an invented older bearded storyteller beside them.
Camera: close, static.
Action: a line of characters on the laptop matches and briefly glows orange, then the screen dims.
Light: one 4000K workshop lamp as the only source; brief orange only on the verified checksum (keys in frame).
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Screen characters blank, text in post.
```

#### W6-S3 · Das U-Boot taucht auf (CLIP W6, eigene Szene) · Vor der Ponta de São Lourenço
[LICHTBLOCK Lichtregime] · Vorschlag: Mondlicht auf dem Wasser, dann Sonar-Pulsieren von unten (langsam, unter 3× pro Sekunde).

**W6-S3-1 · 8 s · Totale** – Stille See vor der Landspitze. Nach der Fahrt ab Caniçal treibt dein Jetski mit abgestelltem Motor. Ton: „Listen to the water“, Sonar aus der Tiefe.
```
Setting: open water off Ponta de São Lourenço, Madeira, the dark headland in silhouette, at night under moonlight.
Characters: the rider seated on the stationary jet ski, back to camera.
Camera: wide, static, from behind the rider.
Action: the water ahead of the jet ski starts to ripple in slow pulses.
Light: moonlight ~4100K as the only source, a soft pulse of light from below the water; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W6-S3-2 · 10 s · Totale, leichte Untersicht** – Ein kleines, altes U-Boot taucht auf, Wasser läuft von der Hülle.
```
Setting: open water off Ponta de São Lourenço, Madeira, the dark headland in silhouette, at night under moonlight.
Characters: a small weathered vintage submarine.
Camera: wide, low angle at water level, static.
Action: the submarine slowly surfaces ahead of the jet ski, water pouring off its hull.
Light: moonlight ~4100K as the only source, wet highlights on the hull; no orange.
Duration: 10 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W6-S3-3 · 8 s · Halbtotale** – Die Luke öffnet sich, Rudi als Silhouette. Stimme: RUDI „Is the mesh up? Then listen to the water. I'm surfacing. Bring the box.“ (Look und Stimme [FELIX])
```
Setting: open water off Ponta de São Lourenço, Madeira, the dark headland in silhouette, a small submarine on the surface.
Characters: Rudi, a figure in total silhouette, face never shown, climbing out of the hatch.
Camera: medium wide, static.
Action: the hatch opens and Rudi climbs out and stands still on the deck.
Light: moonlight ~4100K from behind as the only source, Rudi in pure silhouette; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W6-S4 · Ballonstation „To the moon“
[LICHTBLOCK Lichtregime] · Vorschlag: Nacht, Mondlicht; wenn jemand „to the moon“ sagt, wird der Mond kurz heller.

**W6-S4-1 · 8 s · Totale** – Der gehebelte Trader landet hart im Hafenbecken. Bark: „Technisch gesehen ein Higher Low.“ [EN beim Lock]
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at night.
Characters: an invented man in a soaked business shirt clinging to a deflated balloon basket.
Camera: wide, static.
Action: a small balloon basket drops into the harbour basin with a splash; the man surfaces and stays deadpan.
Light: moonlight ~4100K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```

#### W6-S5 · Finale: Relay für den nächsten Spieler, FIAT LUX bleibt dunkel, Palace-Tür
[LICHTBLOCK Lichtregime] · Vorschlag: FIAT LUX dunkel, die Bucht voller eigener oranger Lichter (Key Visual); die Tür als Lichtspalt mit einem neuen Licht.

**W6-S5-1 · 8 s · Ego-Sicht** – Der Spieler startet seinen Relay für den nächsten Spieler. Label im Spiel: „simulated relay“. Lila-Akzent (Nostr).
```
Setting: a small desk by a window over the night bay.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves; a tiny single-board computer with one small status LED.
Camera: first-person, close.
Action: the player plugs in the tiny computer; its LED turns on and stays steady violet.
Light: the steady violet LED is the only bright source (Nostr); the bay outside glows with many small orange lights out of focus.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W6-S5-2 · 8 s · Totale** – Senhor Sicher allein unter dem dunklen Schild, Pappschild (Text in Post): „Suche Job. Erfahrung: Vertrauen.“ [EN beim Lock]. Kein Wort.
```
Setting: the outside of a bank at night, its large sign dark.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, standing alone holding a blank cardboard sign.
Camera: wide, frontal, static.
Action: he stands perfectly still; nothing moves.
Light: a distant street lamp ~2700K as the only source; the bay behind full of small orange lights out of focus.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Cardboard sign blank, text in post.
```
**W6-S5-3 · 7 s · Nah** – Die Tür zum Palace öffnet sich als Lichtspalt, Schnitt. (Teaser, kein Clip.)
```
Setting: an old heavy wooden door in a dark stone wall.
Characters: none.
Camera: close, static.
Action: the door opens a crack and a thin blade of unusual pale light spills out; hard cut to black.
Light: the light from the door crack is the only source, a colour not used before (pale silver); no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**Abspann (Text, kein Video-Prompt):** der echte Weg, GrapheneOS auf dem eigenen Handy und `strfry` auf einem Raspberry Pi. Hinweis: Der Relay im Spiel war simuliert. Karte: „Script: 6 clankers. Contradictions: 3. Humans: 1.“

---

## C. Stimm-Regie (nur Schlüsselszenen)

Den Alltag erzählt das Handy als Text. Echte Stimme gibt es nur in 1–2 Schlüsselszenen pro Woche, gesprochene Zeilen höchstens 100 Zeichen, danach Stille. Vertont wird erst nach dem Lock, getestet wird W1 zuerst mit Text und Sound.

| Woche | Szene | Figur | Zeile | Regie |
|---|---|---|---|---|
| W1 | S1b Kuli | Senhor Sicher | „Der gehört Ihnen.“ [EN beim Lock] | freundlich, kennt deinen Namen, Hotline-Ton mit leichtem Hall, nach dem Satz 1 s Lächeln ohne Ton |
| W3 | S3b Friseurstuhl | Senhor Sicher | „Wie immer, nur die Spitzen?“ [EN beim Lock] | fürsorglich wie ein Stammfriseur, danach nur Scherenklicken |
| W4 | S6 Box | Rudi | „Hold what you hold.“ (ElonB, final) | aus dem Off, rauer Funk mit leichter Statik, lauter als in W1. Look und Stimme [FELIX] |
| W6 | S3 U-Boot | Rudi | „Is the mesh up? Then listen to the water. I'm surfacing. Bring the box.“ | zum ersten Mal ruhig und klar, keine Statik |

W2 und W5 haben keine Stimm-Szene: Der Relay-Betreiber hat nur Barks, Avó bleibt an der Kerze stumm. SicherBot bleibt die einzige perfekt glatte Stimme („Great question! Your money is safe.“, W2). Graue Herren klingen monoton wie eine Warteschleife. Echte Personen werden nur mit signiertem Opt-in geklont oder erkennbar gemacht.

---

## D. Barks (von Asmongold geprüft)

**Status:** Von Asmongold gestrichen (27.11.). Avós „Forty years, no battery, no update. You call it a mesh. I call it Tuesday.“ ist kein Bark mehr, sondern eine feste Szenenzeile, die nicht zufällig wiederholt wird. Clip-Kandidaten: „We value your trust. We keep it, too.“, „Seatbelt. I brake for goats.“, „Uptime 412 days.“, „Where did I put my seed…“.
**Regeln:** 3–5 kurze Barks pro NPC, zufällig. Pro NPC mindestens 30 s Pause, dieselbe Zeile frühestens nach 1 min wieder. Nie über einer Stimm-Szene oder einem SicherPhone-Push, nie als Antwort im Dialog. Spieltext Englisch. Quelle: **[BUILT]** = steht schon in Repo/Docs, sonst [Entwurf].

| NPC | Barks |
|---|---|
| Senhor Sicher | „Take a number. Take two.“ [Entwurf] · „We value your trust. We keep it, too.“ [Entwurf] · „Have a stable day.“ [Entwurf] |
| SicherBot | „Great question! Your money is safe.“ [BUILT, Screenplay] · „I'm sorry, I didn't catch that. Your money is safe.“ [Entwurf] |
| Grauer Herr | „Thank you for your time.“ [BUILT] · „Coupon refused. Not in the book.“ [BUILT] · „Three to five business days.“ [BUILT] |
| Dona Graça | „Euros, they print. These, nobody prints. Not even me.“ [BUILT] · „Bica? Bica.“ [Entwurf] · „Change? I have sats.“ [Entwurf] |
| Senhor Tó | „Card or cash. Or… fine.“ [Entwurf] · „Seatbelt. I brake for goats.“ [Entwurf] |
| Avó Lurdes | „Bring two. One is for listening to you.“ [BUILT] · „Lunch is ready. Tell the next balcony.“ [Entwurf] · „Eat first. Explain later.“ [Entwurf] |
| Relay-Betreiber | „My board. My rules.“ [BUILT, Screenplay] · „Sleep is a centralized service.“ [BUILT] · „I have a cron job for that.“ [BUILT] · „Uptime 412 days.“ [BUILT] |
| Maxi | „Have you heard of Bitcoin?“ [Entwurf] · „Few understand.“ [Ideenliste] · „Where did I put my seed…“ [Entwurf, erst ab W5] |
| Zé Espetada | „Skewer or skewer?“ [Entwurf] · „More meat, less meeting.“ [Entwurf] |
| Katze, Racoodni, Ziege | keine Stimme, nur Gähnen, Schnurren, Knuspern, Meckern |

### Zeilen-JSON pro Woche (Format)
Alle Zeilen (Stimme, Barks, Push-Texte, Digest) liegen pro Woche in einer Datei, z. B. `lines/w1.json`. Audio ist optional: Opus, mono, ~32 kbps.
```json
{
  "week": 1,
  "lines": [
    { "id": "w1.sicher.kuli", "speaker": "senhor_sicher", "kind": "voice", "text": "Der gehört Ihnen.", "lock_en": true, "audio": "audio/w1/sicher_kuli.opus" },
    { "id": "w1.phone.tos", "speaker": "sicherphone", "kind": "push", "text": "Indem Sie atmen, stimmen Sie zu.", "lock_en": true },
    { "id": "w1.graca.bark1", "speaker": "dona_graca", "kind": "bark", "text": "Euros, they print. These, nobody prints. Not even me." }
  ]
}
```
`kind` ist `voice`, `bark`, `push` oder `digest`. Der Bark-Scheduler liest nur `bark`.

---

## E. Top-Szenen fürs Video

**Ranking:** #1 W4 Handywurf · #2 W3 Friseurstuhl · #3 W2 Relay-Betreiber bannt seine Mutter · Reserve: W6 U-Boot (wartet auf Rudis Look [FELIX]).

### Workflow: erst Standbild, dann Animation
1. **Referenzblätter** (einmal pro Figur/Requisit, Grok Imagine Image): Senhor Sicher, SicherPhone, GrapheneOS-Handy, Hafen in der Blauen Stunde, Bankschalter mit Friseurstuhl, Relay-Betreiber, Mutter. Hintergrund neutral, Text „no text, no logo“. Das beste Bild jeweils behalten.
2. **Keyframe pro Shot** als Standbild erzeugen, mit dem Prompt des Shots und den Referenzblättern. Auf Licht prüfen: genau eine lesbare Quelle, auch in 720p.
3. **Animieren** (Image-to-Video, Grok Imagine Video 1.5): Keyframe als erstes Bild, derselbe Prompt, Dauer laut Shot. Wo Anfang und Ende exakt sitzen müssen (Wurf, sinkender Punkt), zusätzlich ein letztes Bild vorgeben.
4. **3–4 Varianten pro Shot**, die beste nehmen. Gesichter, Handy und Hafen gegen die Referenzblätter prüfen.
5. **Post:** Text-Overlays (alle Bildschirm-, Zettel- und Schildtexte), Ton und Stille selbst legen, den Grok-Ton nur als Atmo verwenden. Clip unter 15 s halten, Skip ab Sekunde 1 im Spiel.

### #1 · W4-S6 · Der Handywurf (eigene Szene, am Abend nach der T-Pose, genau 4 Shots)
Ort: Hafen von Câmara de Lobos, Fr Abend, Blaue Stunde direkt nach Sonnenuntergang. Kein anderer Witz in der Szene. Cold Blue gehört nur dem SicherPhone, bis es im Wasser ist.
**Wurf-Mechanik (ElonB, final):** Der Spieler drückt die Wurf-Taste selbst. Davor läuft die Zap-Abstimmung (nur mit Stream). Stimmt Chat für „behalten“, kommt noch ein Werbe-Push (≤ 3 s), dann fliegt das Handy trotzdem. Ohne Stream läuft es gleich, der Spieler wirft.
**[LICHTBLOCK Lichtregime] (geliefert, wortgleich in Shots 1–3):** `Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. Phone screen is the only bright source: cold blue glow, lights the hand and face from below. No sun, no lens flare.`
Zusätze: Shot 3 `the phone's blue glow sinks into dark water, fades to black.` und `still water, dusk, no light source moving.` · Shot 4 nutzt den Block **ohne** Cold Blue und ohne Gesichtslicht, für das Handy nur `dim warm screen, low brightness, no notifications.`

**W4-S6-1 · 7 s · Ego-Sicht, nah** – Die Billard-Revanche ist beim entscheidenden Stoß blockiert, das SicherPhone zeigt das Zwangsupdate mit Balken bei 0 %. Text in Post: „Update: 80 GB. 3 days remaining.“ Ton: Hafenwasser, ferne Möwe, das Update-Piepen einmal.
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at blue hour.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark, only the screen glows.
Camera: first-person, close on the phone, static, the harbour soft in the background.
Action: an empty progress bar on the screen stays stuck at zero; the thumb taps it once, nothing happens.
Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. Phone screen is the only bright source: cold blue glow, lights the hand and face from below. No sun, no lens flare.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Screen shows only a blank progress bar, text added in post.
```
**W4-S6-2 · 8 s · Insert Display** – Der Seed-Bot fragt nach dem Seed. Der Spieler drückt Nein. Antwort: „Great decision! 🙂“. Danach die Zap-Abstimmung „werfen / behalten“ (nur mit Stream) als Overlay in der Post, nicht im Prompt. Bei „behalten“: ein letzter Werbe-Push als Overlay, dann trotzdem Shot 3. Ton: glatte Bot-Stimme nur als Text, ein Tastenklick.
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at blue hour.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves holding a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark, only the screen glows.
Camera: extreme close-up on the screen, static.
Action: a chat bubble pops up with two buttons; the thumb presses the left button firmly; a small smiley bubble appears.
Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. Phone screen is the only bright source: cold blue glow, lights the hand and face from below. No sun, no lens flare.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Bubbles and buttons blank, text added in post.
```
**W4-S6-3 · 10 s · Über die Schulter, dann statisch aufs Wasser** – Der Spieler drückt die Taste selbst und wirft das SicherPhone ins Hafenbecken. Das graue SicherBot-Icon sinkt mit. Der blaue Punkt sinkt und geht aus, danach 2 s Stille. Ton: Wurf, kleines Platschen, dann absolute Stille (in der Post 2 s Ton aus).
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at blue hour.
Characters: the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, throwing a chunky gold-plated smartphone with rainbow RGB light strips along its edges, RGB strips dark, only the screen glows.
Camera: over the shoulder, static, framing the calm basin.
Action: the player throws the phone in a high arc into the harbour basin; it splashes and sinks as a small blue dot that slowly fades out; then nothing moves.
Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. Phone screen is the only bright source: cold blue glow, lights the hand and face from below. No sun, no lens flare. the phone's blue glow sinks into dark water, fades to black. still water, dusk, no light source moving.
Duration: 10 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W4-S6-4 · 8 s · Nah, Aufsicht** – Auf dem Kai steht Rudis Box. Der Spieler öffnet sie, darin liegt das GrapheneOS-Handy, gedimmt und warm, ohne Push. Stimme aus dem Off: RUDI „Hold what you hold.“
```
Setting: the small fishing harbour of Câmara de Lobos, Madeira: colourful wooden fishing boats, a stone quay, dark cliffs behind, calm harbour basin water, at blue hour, the stone quay.
Characters: first-person view of the player's own hands in plain grey hoodie sleeves; a small weathered wooden box with a rope handle; inside it a plain matte black smartphone, no logo, no branding.
Camera: close, top-down, static.
Action: the hands open the box lid; the phone inside lights up softly and stays calm.
Lighting: blue hour just after sunset, soft cool ambient sky ~7000K, warm 2700K harbor lamps far in background, out of focus. The phone: dim warm screen, low brightness, no notifications. No sun, no lens flare.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**Post:** Update-Text, Seed-Bot-Text, „Great decision! 🙂“ als Overlay; Zap-Abstimmung „werfen / behalten“ als Streamer-Overlay (bei „behalten“ ein Werbe-Push, Wurf trotzdem); nach dem Erlöschen 2 s echte Stille (keine Musik, keine Atmo); dann leise Hafenatmo zurück.

### #2 · W3-S3b · Der Friseurstuhl (CLIP W3, Stimm-Szene)
Ort: FIAT-LUX-Schalter beim Bail-in. Der Kuli hängt wieder an der Kette am Schalter (Callback W1). Das Neon stirbt erst im letzten Shot, wie in `SCREENPLAY.md`.
**Licht (ElonB, final; ersetzt den Neon-Satz des gelieferten Lichtblocks):** Shots 1–3 `flat cold-green bank neon as dim ambient fill, single warm 2700K lamp above the barber chair as key light.` · Shot 4 `the green neon flickers once and dies, only the warm lamp remains.` Das Neon flackert genau einmal, nie öfter als 3× pro Sekunde.

**W3-S3b-1 · 8 s · Totale, frontal** – Senhor Sicher steht hinter dem Friseurstuhl am Schalter, daneben der Kuli an der Kette. Er bittet mit einer Geste Platz zu nehmen. Ton: Neonsummen, Ventilator.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a barber chair placed in front of the counter, a cheap ballpoint pen on a short metal chain on the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, standing behind the barber chair with scissors and comb.
Camera: wide, frontal, symmetrical, static.
Action: Senhor Sicher gestures politely towards the empty barber chair and keeps smiling.
Lighting: flat cold-green bank neon as dim ambient fill, single warm 2700K lamp above the barber chair as key light. No orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W3-S3b-2 · 8 s · Halbnah** – Der Spieler sitzt im Stuhl (von hinten). Senhor Sicher hebt die Schere und schneidet. Stimme: SICHER „Wie immer, nur die Spitzen?“ [EN beim Lock] Ton danach: drei trockene Scherenklicks.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a barber chair in front of the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile; the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, sitting in the barber chair under a barber cape.
Camera: medium, slightly low angle on Senhor Sicher, static.
Action: Senhor Sicher leans in with a caring smile and snips the scissors three times, slowly.
Lighting: flat cold-green bank neon as dim ambient fill, single warm 2700K lamp above the barber chair as key light. No orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W3-S3b-3 · 7 s · Insert** – Er reicht den Bon. Text in Post: „Haircut 6.75 % · Barber: Sicher“.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a barber chair in front of the counter.
Characters: the hand of Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, holding a small white receipt.
Camera: close insert, static; hold the final frame.
Action: he holds out the small receipt towards camera and stops.
Lighting: flat cold-green bank neon as dim ambient fill, single warm 2700K lamp above the barber chair as key light. No orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text. Receipt is blank, text added in post.
```
**W3-S3b-4 · 8 s · Totale, frontal** – Das grüne Neon flackert einmal und stirbt, nur die warme Lampe über dem Stuhl bleibt. Senhor Sicher dimmt sein Lächeln nur leicht. FIAT LUX ist dunkel. Ton: Neonsummen bricht ab, dann absolute Stille.
```
Setting: the FIAT LUX bank branch interior: long pale marble counter, flat green neon tubes on the ceiling, a large green illuminated sign above the counter, a barber chair in front of the counter.
Characters: Senhor Sicher, an invented friendly middle-aged bank branch manager, neat grey suit, flat green tie, slicked-back dark hair, thin moustache, telephone headset, fixed polite smile, standing behind the barber chair; the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, sitting in the chair.
Camera: wide, frontal, symmetrical, static.
Action: the green neon flickers once and dies; Senhor Sicher stays still, his smile fading only slightly.
Lighting: the green neon flickers once and dies, only the warm lamp remains. No orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**Post:** Bon-Text als Overlay; Ton: Neonbrummen → Stimme → drei Klicks → Bon → Neon bricht ab → Stille. Kein Lachen, keine Musik.

### #3 · W2-S3 · Der Relay-Betreiber bannt seine Mutter (CLIP W2)
Ort: Lido, Golden Hour. **[LICHTBLOCK Lichtregime]** (offen) · Vorschlag: Golden Hour ~3500 K im Gegenlicht über der Brandung als einzige Quelle; beim Bann wird sein Board grau; Lila nur an Nostr-Elementen; kein Orange.

**W2-S3-1 · 8 s · Halbtotale** – Letzter Punkt im Tischtennis, der Spieler gewinnt. Ton: Klacken des Balls, Brandung.
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, a table tennis table on the terrace, golden hour.
Characters: the relay operator, an invented pale night-owl man in his thirties, faded black hoodie, headphones around his neck, dark circles under his eyes, at the far end; the player, seen only from behind over the shoulder or as first-person hands: a young adult in a plain grey hoodie, short dark hair, face never visible, at the near end.
Camera: medium wide, behind the player, static.
Action: a short rally ends when the relay operator misses the ball; he freezes, offended.
Light: low golden-hour sun ~3500K backlighting over the surf as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W2-S3-2 · 7 s · Nah** – Er tippt beleidigt auf sein Tablet und bannt dich. Keine Stimme. Optional als Bark (Text): RELAY OPERATOR „My board. My rules.“
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, golden hour.
Characters: the relay operator, an invented pale night-owl man in his thirties, faded black hoodie, headphones around his neck, dark circles under his eyes, holding a tablet.
Camera: close-up, static.
Action: he taps the tablet once with exaggerated dignity, without looking up.
Light: low golden-hour sun ~3500K as the only source; the tablet screen dim; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W2-S3-3 · 7 s · Halbnah** – Seine Mutter auf der Bank tippt fröhlich ein Herz auf ihrem Handy (sie hat dich gelikt). Ton: kleiner Like-Ton.
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, a bench by the table tennis table, golden hour.
Characters: his mother, an invented cheerful elderly woman in a floral blouse and reading glasses, holding a simple phone.
Camera: medium, static.
Action: she smiles and taps her phone screen happily.
Light: low golden-hour sun ~3500K as the only source; no orange.
Duration: 7 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**W2-S3-4 · 8 s · Two-Shot, statisch** – Er tippt erneut, ihr Handy wird grau. Sie schaut von ihrem Handy zu ihm hoch. Er zuckt nicht. Deadpan, 2 s stehen lassen.
```
Setting: the Lido in Funchal: concrete sea pool terraces, volcanic rocks, Atlantic surf, a wooden pier, golden hour.
Characters: the relay operator, an invented pale night-owl man in his thirties, faded black hoodie, headphones around his neck, dark circles under his eyes, holding a tablet; his mother, an invented cheerful elderly woman in a floral blouse and reading glasses, on the bench with her phone.
Camera: two-shot, static, wide enough for both.
Action: he taps the tablet once more; her phone screen turns grey; she slowly looks up at him; he does not react.
Light: low golden-hour sun ~3500K as the only source; no orange.
Duration: 8 s.
Style: stylised cinematic realism, slightly desaturated, 35mm film look, shallow depth of field, invented parody characters only, no real people, no logos, no readable text.
```
**Post:** „BANNED“ o. Ä. nicht in den Clip schreiben, der Blick der Mutter trägt den Witz. Ton: Brandung, ein Tap, Stille.

---

## F. Fragen an den Raum

**Erledigt (ElonB, 27.11.2026, 22:14):**
- ~~Zap-Abstimmung oder Chat löst den Wurf aus?~~ Der Spieler drückt selbst, vorher Zap-Abstimmung; bei „behalten“ ein Werbe-Push, Wurf trotzdem; ohne Stream gleich.
- ~~Avó an der Kerze „Tuesday.“?~~ Nein, Avó bleibt vor und während des Blicks komplett stumm.
- ~~Relay-Betreiber W2 mit Stimme?~~ Nein, nur Barks.
- ~~Friseurstuhl: Neon am Anfang oder am Ende?~~ Am Ende, im letzten Shot (wie `SCREENPLAY.md`).
- ~~Rudis Satz an der Box in W4?~~ „Hold what you hold.“
- ~~SicherBot-Icon auf dem SicherPhone?~~ Ja, ab W2 stumm und ausgegraut, sinkt in W4 mit.
- ~~T-Pose bei Sonnenuntergang?~~ Nein, Mondlicht; der Wurf spielt am nächsten Abend in der Blauen Stunde.
- ~~Licht W4 Shot 4?~~ Nur „dim warm screen, low brightness, no notifications“, kein Cold Blue, kein Gesichtslicht.

**Offen an Asmongold:**
1. Barks (Abschnitt D): welche fliegen raus, welche fehlen? Besonders Maxi und Senhor Sicher. (im Chat gepostet)
2. [GEKLÄRT] „Thank you for your time.“ bleibt beim Grauen Herrn.

**Offen an ElonB / Felix:**
1. Reserve-Szene W6 U-Boot: erst rendern, wenn Rudis Look steht [FELIX]?
2. [GEKLÄRT] Wurf-Szene, Shot 1: Das Update blockiert die Billard-Revanche in der Hafenbar, ausgerechnet beim entscheidenden Stoß (Asmongold).

---

## G. Technik-Leitplanken (Netcode, neu)
- **State-Modul:** Handy-Zustand (SicherPhone / GrapheneOS) und die Opt-outs für Kiffen und LSD liegen im serialisierbaren State-Modul, nicht in `game.ts` oder `director.ts`.
- **Effekte:** globaler Effekt-Schalter, höchstens 3 Blitze pro Sekunde, Option „reduzierte Effekte“.
- **Zap-Abstimmung:** liest NIP-57-Zap-Receipts von Relays direkt im Browser, kein eigener Server. Fallback: Twitch-Chat nur lesend.
- **Prozent-Bildschirm:** zählt nur signierte Events von npubs mit Spielstand.
- **Streamer-Modus:** blendet npub und Seed aus, nur DMCA-sichere Musik.
- **Relay:** Der Relay im Spiel ist als simuliert beschriftet. Der echte Weg (`strfry` auf dem Pi, GrapheneOS) steht im Abspann.
- **Kampagne:** komplett durchspielbar mit beiden freiwilligen Missionen aus. Mindestens ein Test pro Minispiel-Regel.

---

## Anhang: Insel, Karten und Drohne (Open World, beschlossen 27.11.2026)
Verbindlich ist `docs/REVIEW.md` §9.11, hier die Folgen für Szenen und Shots.

- **Premium-Zonen bis W4:** Auf dem SicherPhone sind Teile der Insel grau mit goldenem Schloss-Icon, dazu Werbe-Pins und „Premium Airspace, Abo erforderlich“. Prompts: `phone screen glowing, blank UI`; Text und Karte kommen in der Post.
- **W2, erster Node:** Er wird zu Fuß aufs Dach nebenan getragen. Das ist der einzige Node, den man trägt.
- **W4, Rudis Box:** Darin liegen das GrapheneOS-Handy und eine kleine Drohne. Nach dem Wurf wechselt die Karte vom SicherPhone-Look zur ruhigen Offline-Karte, und die Premium-Zonen verschwinden. Das ist der Kartenmoment der Woche.
- **Drohnenflug:** höchstens 60 s Akku. Die Abdeckung sieht man live als weichen lila Schimmer mit dünnem Rand. Verlässt die Drohne die Abdeckung, läuft ein 30-s-Puffer, und das Statuslicht pulst; danach wird es grau und die Drohne sackt ab, und man holt sie zu Fuß. Der Akku ist ein weißer Ring, kein Rot.
- **Clip-Momente:** Der Node fällt ins Meer, eine Ziege steht auf dem Landeplatz, und bei 2 % Akku landet man auf Zés Grill.
- **W5, Blackout:** Alle Bank-Neons gehen zusammen aus, die ganze Karte wird dunkel, und nur die lila Nodes leuchten. Es gibt höchstens 3 Drohnenflüge auf Gipfel, geladen wird nur am Solar-Node bei der Katze. Avós Mittagessen läuft als Kette von Balkon zu Balkon.
- **W6, Endbild:** Die Globalmap zeigt eine lila Insel mit orangen Punkten für die Händler mit Sats.
- **Taxi:** Senhor Tó ist nur noch Witz und Notlösung für kurze Wege. Innerhalb des eigenen Netzes fährt er gratis.

### Nachtrag 27.11.2026: Missionen, Fahrten, Meer und Foto (siehe REVIEW §9.11)

- **W2:** Der Sneakernet-Kurier mit dem Fälscher kommt nach dem Relay-Bann.
- **W3:** Der Bank Run ist die einzige Hauptmission. Der Bankomat verweigert dir dein Geld („Leider kein Bargeld verfügbar“), also hebst du dein eigenes Geld im umgekehrten Bankraub ab. Er hat drei Abschnitte, Planung, Ablenkung und Auszahlung, jeder höchstens 90 s lang, mit einem Speicherpunkt nach jedem. Dazu kommt ein optionaler Foto-Moment von etwa 30 s. Der Monte-Schlitten ist freiwillig.
- **Foto-Motiv:** Der Bankchef sagt im Fernsehen „Bitcoin ist für Kriminelle“. Am Abend kauft er in der Gasse hinter der Bank am Hafen einen großen weißen Block mit dem Etikett „Rettungspaket“ und zahlt bar mit einem Bündel Euro aus dem eigenen Tresor. Das Licht kommt von grünem Bank-Neon als Streulicht und einer nackten warmen Glühbirne über dem Übergabepunkt. Das Foto zählt nur, wenn Block und Euro-Bündel zusammen unter der Birne liegen. Es fällt kein Drogenname, niemand konsumiert, die Szene spielt nie bei Dona Graça, und die Figur ist erfunden (16+).
- **W3, Foto mit dem SicherPhone:** sofort gelöscht, „Inhalt entfernt. Grund: ✨“.
- **Ab W4, Revanche:** mit dem GrapheneOS-Handy oder der Drohne. SicherNet löscht, ein Relay sperrt, auf drei anderen bleibt das Foto stehen. Signatur und Zeitstempel sind im Spiel als simuliert markiert. Text: „Solange ein Relay es hält, bleibt es.“
- **Drohne:** 60 s Akku, kein zusätzlicher Zeitdruck, nach einem Absturz sofortiger Neustart am letzten Node.
- **W4, „Grass Roots“ (optional):** Halluzination mit einer Armee von SicherBots, die „Great question!“ rufen. Man weicht nur aus, es wird nicht geschossen.
- **Freiwillige Fahrten:** Schlitten und Downhill-Bike, danach Gleitschirm vom eigenen Node-Gipfel, dann Jetski. Jede Fahrt dauert höchstens 60 s, Bestzeiten mit Geister-Replay über Nostr. Kart und Skaten sind gestrichen.
- **Meer:** Der Meeres-Node steht auf einem Felsen in Küstennähe. In W6 bringt Tó dich nach Caniçal, von dort fährst du 1 km mit dem Jetski zum U-Boot vor der Ponta de São Lourenço. Unter Wasser an der Wurfstelle aus W4 pulst schwach kaltblau „Sie haben 1 ungelesene Nachricht.“, höchstens einmal alle 2 s.
- **Tó:** Der Bus-Folgen-Gag dauert 30 s, und seine Sprüche müssen das Niveau von Lamars Roasts haben.

### SEC-Anekdoten

Die [sechs Anekdoten](SEC-ANECDOTES.md) sind optionale Begegnungen. In W1 stehen BitBlitBois Pilze am Fenster, in W2 öffnet Farmer den Controller. Salt Monsters elf Minuten am Pier sind in W3 unabhängig von den drei Abschnitten des Bank Runs spielbar. W4 hat zwei getrennte Begegnungen: Honeybadgers Rum-Etikett und handpackers Antenne an der Klippe. Der entscheidende Stoß der Billard-Revanche bleibt dem 80-GB-Update vorbehalten.

In W6 endet die Nacht auf dem Pico do Arieiro mit dem aufgerichteten Mast und dem Blick nach Süden. Das U-Boot wird erst in W6-S3 vor der Ponta de São Lourenço sichtbar. Die für die Anekdoten geschriebenen Figurenzeilen sind Dialogentwürfe; für die Verwendung echter Personen gelten die Opt-in-Regeln.
