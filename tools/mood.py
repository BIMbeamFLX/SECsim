import json, html, os
R='/home/claude/moodsheet/project/'
W=1680
INK='#1d1c1b'; MUTE='#5a5754'; GROUND='#f2f0eb'; CARD='#ffffff'; ACC='#b24a12'
def e(s): return html.escape(s, quote=True)
HEAD='''<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>%s</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;700&display=swap">
<style>
body{margin:0}
a{color:#b24a12}a:hover{color:#7a300a}
</style>
</helmet>
'''
TAIL='''
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":%d,"height":%d}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
'''
def page(title, kicker, lead, body, h):
    s=HEAD%e(title)
    s+='<div style="width: %dpx; height: %dpx; box-sizing: border-box; padding: 60px; display: flex; flex-direction: column; gap: 32px; background: %s; color: %s; font-family: Inter, sans-serif">\n'%(W,h,GROUND,INK)
    s+='<div style="display: flex; flex-direction: column; gap: 10px">\n<div style="font-size: 14px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: %s">%s</div>\n<h1 style="margin: 0; font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 52px; line-height: 1.05">%s</h1>\n<p style="margin: 0; font-size: 18px; line-height: 1.45; color: %s; max-width: 1100px">%s</p>\n</div>\n'%(ACC,e(kicker),e(title),MUTE,e(lead))
    s+=body
    s+='</div>'
    s+=TAIL%(W,h)
    return s
def swatches(sw):
    s='<div style="display: grid; grid-template-columns: repeat(%d, 1fr); gap: 8px">\n'%len(sw)
    for hx,lab in sw:
        s+='<div style="display: flex; flex-direction: column; gap: 6px"><div style="height: 56px; border-radius: 6px; background: %s; border: 1px solid rgba(0,0,0,0.12)"></div><div style="font-size: 12px; line-height: 1.25; color: %s"><span style="font-weight: 600; color: %s">%s</span><br>%s</div></div>\n'%(hx,MUTE,INK,e(lab),hx)
    return s+'</div>\n'
def field(k,v):
    return '<div style="display: grid; grid-template-columns: 96px 1fr; gap: 12px; font-size: 14px; line-height: 1.45"><div style="font-weight: 600; color: %s">%s</div><div>%s</div></div>\n'%(MUTE,e(k),e(v))
def card(num,name,where,sw,fields):
    s='<div style="background: %s; border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 16px; border: 1px solid rgba(0,0,0,0.08)">\n'%CARD
    s+='<div style="display: flex; align-items: baseline; gap: 12px"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 26px; color: %s">%s</div><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 24px; line-height: 1.15">%s</div></div>\n'%(ACC,e(str(num)),e(name))
    s+='<div style="font-size: 14px; font-weight: 500; color: %s">%s</div>\n'%(MUTE,e(where))
    s+=swatches(sw)
    for k,v in fields: s+=field(k,v)
    return s+'</div>\n'
def grid(cards,cols=3):
    return '<div style="display: grid; grid-template-columns: repeat(%d, 1fr); gap: 24px; align-items: start">\n%s</div>\n'%(cols,''.join(cards))

Z={}
def z(n,name,where,sw,gel,veg,dichte,licht):
    Z[n]=(name,where,sw,[('Gelände',gel),('Vegetation',veg),('Streuung',dichte),('Stimmung',licht)])
z(1,'Südküste, Strand','0–20 m · Süd',[('#2b2a2c','Basaltkies nass'),('#5a5552','Geröll trocken'),('#8a7f73','Kies hell'),('#1f6f8b','Flachwasser'),('#e9e4d8','Gischt')],'Gerundeter Basaltkies 5–30 cm, nasser Saum dunkler, Blockwurf am Hangfuß.','Fast kahl. Meerfenchel, Wolfsmilch am Hangfuß, einzelne Tamarisken.','0–5 % Deckung','Hartes Licht, hohe Sonne, Brandung.')
z(2,'Bananengürtel','0–200 m · Süd',[('#6b3f2a','Rote Erde'),('#3b3a3a','Basaltmauer'),('#6fae3a','Bananenblatt'),('#2f6b2c','Schattengrün'),('#d9c24a','Fruchtstand')],'Terrassen 2–4 m hoch mit Trockenmauern, Bewässerungsrinnen aus Beton.','Banane im 2-m-Raster, Zuckerrohr, Papaya, Avocado, Passionsfrucht an Pergolen.','80–95 %, 3–5 m hoch','Warm, saftig, dicht.')
z(3,'Stadtgrün Funchal','0–300 m · Süd',[('#e8e2d4','Kalkpflaster'),('#2a2a2a','Basaltpflaster'),('#7a58b5','Jacaranda'),('#d83a7a','Bougainvillea'),('#3f7a3a','Palme')],'Schwarz-weißes Mosaikpflaster, Putzmauern, Asphalt.','Jacaranda-Alleen, Kanarische Dattelpalme, Bougainvillea, Strelitzie, Tulpenbaum, Drachenbaum.','Straßenbäume im 8–10-m-Raster','Gepflegt, farbig, Schatten unter Kronen.')
z(4,'Weinterrassen','200–600 m · Süd',[('#7a5a3c','Erde hell'),('#4a4744','Mauer'),('#8fb04a','Reblaub'),('#5f7a3a','Gemüsegrün'),('#c9b78a','Trockengras')],'Schmale Terrassen, Pergolen 1,8 m hoch, Feldwege aus Beton.','Rebe, Kartoffel, Kohl, Süßkartoffel, Bohnen; Mispel und Feige als Einzelbäume.','70 %, kleinteilig','Fleckig, Mosaik aus Parzellen.')
z(5,'Trockengebüsch','0–300 m · Süd, steil',[('#b08a5a','Tuff ocker'),('#5b4a40','Basalt verwittert'),('#8c9a5a','Wolfsmilch'),('#4f6b3f','Ölbaum'),('#c8b27a','Trockengras')],'Fels, Schutt, dünner Boden auf Steilhängen und Klippen.','Madeira-Ölbaum, Fischfang-Wolfsmilch, Kugelblume, Natternkopf, Feigenkaktus, Agave.','30–50 %, Büsche 1–3 m','Trocken, staubig, graugrün.')
z(6,'Forst','400–1000 m · Süd',[('#7a4a30','Erde rotbraun'),('#b9a98a','Rinde, Laubstreu'),('#6f8f7a','Eukalyptus'),('#2f4f2f','Kiefer'),('#d8c23a','Akazienblüte')],'Laubstreu, Rindenstreifen, Forstwege aus Erde.','Blauer Eukalyptus bis 30 m, Schwarzholz-Akazie, Strandkiefer, Besenginster.','85 %, hohe schlanke Stämme','Licht gefiltert, Duft, lichte Kronen.')
z(7,'Barbusano-Lorbeerwald','300–800 m Süd · 100–400 m Nord',[('#3a2c22','Walderde'),('#4a4a45','Fels bemoost'),('#3f6a3a','Laub'),('#1f3d28','Schatten'),('#8a2f2a','Junger Austrieb')],'Laubschicht, Wurzeln, steile Hänge.','Barbusano, Kanaren-Lorbeer, Kanaren-Stechpalme, Gagelbaum, Efeu.','90 %, Kronen 10–15 m','Dunkelgrün, ledrig glänzende Blätter.')
z(8,'Til-Nebelwald','800–1450 m Süd · 400–1400 m Nord',[('#1f1a16','Nasse Erde'),('#5f7a3a','Moos'),('#2a5a34','Laub'),('#16301f','Tiefe'),('#b8c4c0','Nebel')],'Durchnässt, Moospolster, Totholz, Rinnsale.','Stinklorbeer (Til), Indische Persea, Maiblumenbaum, Riesenfarne, Bartflechten.','95 %, 20–30 m hoch','Nebel an über 200 Tagen, tropfend, still.')
z(9,'Fanal','um 1150 m · Nordwest',[('#6a8a3a','Weidegras'),('#3a3a34','Stamm'),('#2f4a2a','Krone'),('#7a6a3a','Farn braun'),('#cfd6d4','Nebel')],'Kurzes Gras, Kuhpfade, flacher Kratersee.','Uralte knorrige Stinklorbeer-Solitäre, Adlerfarn, Baumheide am Rand.','Einzelbäume mit 20–40 m Abstand','Dichter Nebel, Silhouetten.')
z(10,'Levada-Schlucht','900–1300 m',[('#2a2a2a','Nasser Basalt'),('#6f6f66','Betonrinne'),('#4f8a3a','Moos hell'),('#1f4a2a','Farn'),('#dfeeee','Wasserfall')],'Felswand, Wasserrinne 0,5 m breit mit Pfad 0,6–1 m, Tunnel.','Farne, Moos, Lorbeer, Baumheide, Madeira-Storchschnabel.','Wände zu 100 % bewachsen','Feucht, eng, Wasser überall.')
z(11,'Baumheide','1300–1650 m',[('#2a211c','Torf'),('#6a6258','Fels'),('#4a5a34','Heide oliv'),('#2f3a26','Heide dunkel'),('#8a5a6a','Heidelbeerlaub')],'Torfiger Boden, Felsrippen, ausgewaschene Pfade.','Baumheide, Besenheide, Madeira-Heidelbeere, Flechten.','80 %, 2–5 m, knorrig','Wolkenfetzen, Wind, gedämpfte Farben.')
z(12,'Paul da Serra','1400–1500 m · Plateau',[('#6a5a3a','Boden braun'),('#9a9a52','Gras gelbgrün'),('#7a6a3a','Farn trocken'),('#d8c22a','Ginster'),('#c9d2d6','Wolken')],'Flach, Schotterstraße, Windräder, Viehgitter.','Gras, Adlerfarn, Stechginster, Besenginster, einzelne Heide.','90 %, unter 1 m','Weit, windig, Horizont.')
z(13,'Gipfel','1600–1862 m',[('#9a4a32','Roter Tuff'),('#c9a24a','Ocker Tuff'),('#4a4644','Basaltgang'),('#6a7a4a','Polster'),('#6a5aa8','Natternkopf')],'Zinnen, Grate, Steintreppen, Tunnel, Seilgeländer.','Polsterheide, Madeira-Grasnelke, Stolz von Madeira, Madeira-Veilchen.','15–30 %','Über den Wolken, klare harte Sonne.')
z(14,'Curral das Freiras','600–1000 m · Talkessel',[('#5a4a40','Felswand'),('#7a5a3c','Erde'),('#5f8a3a','Kastanienlaub'),('#3a5a2f','Schatten'),('#c98a3a','Herbstlaub')],'Senkrechte Wände über 500 m, Terrassen am Grund, Serpentinen.','Edelkastanie, Kirsche, Gemüsegärten, Eukalyptus an den Hängen.','70 % im Kessel','Eingeschlossen, lange Schatten.')
z(15,'Nordküsten-Klippen','0–300 m · Nord',[('#3a3a38','Fels nass'),('#4f8a3f','Hängebewuchs'),('#2f5a34','Dunkelgrün'),('#8ab04a','Schilfrohr'),('#e6f0f0','Wasserfall')],'Senkrecht, Wasserfälle bis auf die Straße, alte Küstenstraße im Fels, Tunnel.','Aeonium-Rosetten, Farne, Pfahlrohr, Gänsedistel, Lorbeer in Rinnen.','85 %','Dramatisch, feucht, Brandung.')
z(16,'Kulturland Nord','0–400 m · Nord',[('#3f2e22','Dunkle Erde'),('#5fa03a','Sattes Grün'),('#3a6a34','Heckengrün'),('#5a7ad8','Hortensie'),('#7a5ac0','Agapanthus')],'Kleine Parzellen, Hecken, strohgedeckte Schober.','Wein, Kartoffel, Mais, Korbweide, Apfel; Hortensien- und Agapanthus-Säume an Straßen.','90 %','Üppig, blau gesäumte Wege.')
z(17,'Lavaküste','0–20 m · Nordwest',[('#141416','Lava nass'),('#3a3a3e','Lava trocken'),('#1f7a8a','Becken türkis'),('#f0f4f4','Gischt'),('#6a8a5a','Meerfenchel')],'Scharfkantige Lava, Naturbecken, Betonstege.','Fast kahl. Meerfenchel, orange Flechten.','0–5 %','Schwarz gegen Türkis, Gischt.')
z(18,'Ponta de São Lourenço','0–160 m · Ost',[('#a8482e','Rot'),('#c99a4a','Ocker'),('#d9c88a','Hell'),('#3f3a38','Basaltgang'),('#9a9a5a','Trockengras')],'Baumlos, gebändertes Gestein, Erdpfad mit Holzstufen.','Trockengras, Disteln, Eiskraut, Levkoje; im Frühjahr kurz grün.','40 %, unter 0,5 m','Karg, windig, weite Sicht.')
z(19,'Hochfläche Ponta do Pargo','300–600 m · West',[('#6a4a34','Erde'),('#7aa04a','Weide'),('#4a6a3a','Farn'),('#2f4a34','Kiefer'),('#c9b88a','Trockengras')],'Sanfte Rücken, Feldwege, abrupte Klippe zum Meer.','Weidegras, Adlerfarn, Brombeere, Gruppen aus Kiefer und Eukalyptus.','85 %','Ruhig, Abendlicht, Leuchtturm.')
z(20,'Fajãs im Südwesten','0–50 m',[('#6a6058','Hangschutt'),('#2f2c2c','Kies'),('#6fae3a','Banane'),('#e0d8c8','Putz'),('#1f6f8b','Meer')],'Schuttfächer unter Klippen, Ufermauer aus Beton, Blockwurf.','Banane in Parzellen, Wein an Pergolen, Feigenkaktus am Hang.','60 %','Abgeschieden, Klippe im Rücken.')
z(21,'Ribeiras','alle Höhen',[('#5a5856','Blöcke grau'),('#8a8580','Kies hell'),('#9ab04a','Pfahlrohr'),('#4a7a3a','Weide'),('#5fa0a8','Wasser')],'Bett 10–40 m breit, Blöcke 0,3–2 m; in Städten Betonkanal.','Pfahlrohr, Weiden, Yams, Kapuzinerkresse.','Ufer 70 %','Meist wenig Wasser, nach Regen reißend.')

groups=[('ZonenSued','Küste und Süden','Zonen 1–6',[1,2,3,4,5,6],'Die sonnige Seite: Strand, Terrassen, Stadt und Forst bis 1000 m.'),
('ZonenWald','Wald und Nebel','Zonen 7–10',[7,8,9,10],'Der Lorbeerwald und seine Sonderformen im Wolkengürtel.'),
('ZonenHochland','Hochland','Zonen 11–14',[11,12,13,14],'Oberhalb des Waldes: Heide, Plateau, Gipfel und der Talkessel.'),
('ZonenNordOstWest','Norden, Osten, Westen','Zonen 15–21',[15,16,17,18,19,20,21],'Die Ränder der Insel und die Flussbetten, die alles verbinden.')]
files={}; boards={}
def rows_h(n,cols=3,rowh=560): return 60+150+32+((n+cols-1)//cols)*(rowh+24)+60
for fn,title,kick,ids,lead in groups:
    h=rows_h(len(ids))
    files[fn+'.dc.html']=page(title,'Moodsheet · '+kick,lead,grid([card(i,*Z[i]) for i in ids]),h)
    boards[fn+'.dc.html']=(h,title)

# Stadt
arch=[('#f4f1ea','Putz weiß'),('#e2b85a','Putz ocker'),('#d98a7a','Putz rosa'),('#3a3a3c','Basalt'),('#2f5d3a','Läden grün'),('#7a2a24','Läden rot'),('#b5512e','Ziegel neu'),('#8a4a34','Ziegel alt')]
def gcard(code,name,where,fields):
    s='<div style="background: %s; border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 14px; border: 1px solid rgba(0,0,0,0.08)">\n'%CARD
    s+='<div style="display: flex; align-items: baseline; gap: 12px"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 26px; color: %s">%s</div><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 24px; line-height: 1.15">%s</div></div>\n'%(ACC,e(code),e(name))
    s+='<div style="font-size: 14px; font-weight: 500; color: %s">%s</div>\n'%(MUTE,e(where))
    for k,v in fields: s+=field(k,v)
    return s+'</div>\n'
def palette(title,sw):
    return '<div style="background: %s; border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 16px; border: 1px solid rgba(0,0,0,0.08)"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 22px">%s</div>%s</div>\n'%(CARD,e(title),swatches(sw))
stadt=[
('A','Altstadt','Zona Velha, bis 300 m vom Hafen',[('Geschosse','2–3, Traufe 7–10 m'),('Straße','Gassen 3–5 m, Basaltkiesel-Pflaster, keine Gehwege'),('Dach','Walmdach, alte Ziegel, kaum Überstand'),('Fassade','Putz weiß oder ocker, Basalt-Gewände, schmale hohe Fenster'),('Details','Bemalte Türen, Holzläden, Laternen an der Wand, Bartische'),('Grün','Topfpflanzen, Bougainvillea über der Gasse')]),
('B','Zentrum','Rund um Kathedrale und Hauptstraße',[('Geschosse','3–4, Traufe 11–15 m'),('Straße','10–16 m, Mosaikpflaster schwarz-weiß, Plätze'),('Dach','Walmdach Ziegel, Gesims'),('Fassade','Putz weiß, Basalt-Sockel und Ecken, Balkone aus Schmiedeeisen'),('Details','Kirchen weiß mit Basaltkanten, Kioske, Brunnen'),('Grün','Jacaranda-Alleen, Palmen auf Plätzen')]),
('C','Hafen und Promenade','Uferlinie, Marina, Pier',[('Geschosse','1–2, Pavillons und Hallen'),('Straße','Promenade 15–25 m, Betonplatten, Ufermauer'),('Dach','Flach'),('Fassade','Glas, Beton, weiß'),('Details','Poller, Boote, Kräne, Liegeplatz des Piratenschiffs'),('Grün','Palmenreihe, Rasenflächen')]),
('D','Hotelzone','Lido, Klippenkante im Westen',[('Geschosse','6–12, Riegel quer zum Hang'),('Straße','12 m mit Gehwegen, Klippenpromenade'),('Dach','Flach mit Technik'),('Fassade','Weiß, Balkonraster, Glasbrüstung'),('Details','Pools, Sonnenschirme, Tiefgarageneinfahrten'),('Grün','Palmen, Hibiskus-Hecken, Rasen')]),
('E','Hangviertel','300–600 m, oberhalb des Zentrums',[('Geschosse','1–2, freistehend'),('Straße','5–7 m, sehr steil, Stützmauern, Treppenwege'),('Dach','Walmdach Ziegel neu, Überstand'),('Fassade','Putz weiß, cremefarben, vereinzelt rosa; Sockelband farbig'),('Details','Garagen im Sockel, Wassertanks, Wäscheleinen'),('Grün','Gärten mit Banane, Reben-Pergola, Zitrus')]),
('F','Quintas','Monte und einzelne Hanglagen',[('Geschosse','2, Herrenhaus mit Nebengebäuden'),('Straße','Zufahrt hinter Mauer und Tor'),('Dach','Walmdach, Türmchen'),('Fassade','Rosa oder ocker, weiße Faschen, grüne Läden'),('Details','Gartenmauern, Azulejo-Tafeln, Pavillon'),('Grün','Alter Park: Kamelien, Baumfarne, Drachenbaum')]),
]
rules_s=[('Zone A','Distanz zum Hafen unter 300 m und Höhe unter 40 m'),('Zone B','Distanz zum Zentrum unter 700 m, Hang unter 15 %'),('Zone C','Streifen 60 m ab Uferlinie'),('Zone D','Küstenstreifen westlich des Zentrums, Höhe 20–80 m'),('Zone E','Alles Bebaute zwischen 80 und 600 m Höhe'),('Zone F','Zufällig 1 pro 40 Parzellen in Zone E, Grundstück ab 2000 m²')]
def rules(title,rs):
    s='<div style="background: %s; border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 12px; border: 1px solid rgba(0,0,0,0.08)"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 22px">%s</div>\n'%(CARD,e(title))
    for k,v in rs: s+=field(k,v)
    return s+'</div>\n'
body='<div style="display: grid; grid-template-columns: 2fr 1fr; gap: 24px; align-items: start">'+palette('Baukasten-Palette Stadt',arch)+rules('Zonierung für den Generator',rules_s)+'</div>\n'+grid([gcard(*c) for c in stadt])
hS=60+150+32+330+24+2*(470+24)+60
files['Stadt.dc.html']=page('Design Guide Stadt','Funchal · sechs Zonen','Wie Funchal im Baukasten zerlegt wird. Jede Zone hat feste Regeln für Höhe, Straße, Dach und Fassade.',body,hS)
boards['Stadt.dc.html']=(hS,'Design Guide Stadt')
dorf=[
('1','Fischerdorf','Câmara de Lobos, Paul do Mar',[('Lage','Bucht oder Fajã, direkt am Wasser'),('Struktur','Dichte Reihen, Gassen 2–4 m, Hafenrampe'),('Häuser','1–2 Geschosse, schmal, bunt gestrichene Sockel'),('Details','Bunte Holzboote auf dem Kies, Netze, Trockengestelle'),('Grün','Kaum; Topfpflanzen, einzelne Palme')]),
('2','Hangdorf Süd','Ponta do Sol, Ribeira Brava, Calheta',[('Lage','Talmündung und Hänge darüber, 0–400 m'),('Struktur','Kern an der Kirche, dann Streusiedlung entlang der Straße'),('Häuser','1–2 Geschosse, weiß, Ziegel-Walmdach'),('Details','Stützmauern, Treppenwege, Wassertanks'),('Grün','Bananen- und Rebterrassen zwischen den Häusern')]),
('3','Norddorf','Santana, São Vicente, Porto da Cruz',[('Lage','Hangschultern und Talböden, 0–400 m'),('Struktur','Locker, Parzellen mit Hecken'),('Häuser','Weiß mit Basaltkanten; in Santana strohgedeckte Dreieckshäuser in Rot, Weiß, Blau'),('Details','Schober, Brunnen, Korbweiden-Bündel'),('Grün','Hortensien-Säume, Obstgärten')]),
('4','Fajã-Dorf','Jardim do Mar',[('Lage','Schuttfächer unter der Klippe'),('Struktur','Autofrei, Gassen 1,5–3 m, Ufermauer als Promenade'),('Häuser','1–2 Geschosse, eng, Innenhöfe'),('Details','Kapelle, kleine Bar, Surfbretter'),('Grün','Gärten hinter Mauern, Banane')]),
('5','Bergsiedlung','Curral das Freiras, Hochlagen',[('Lage','Talkessel, 600–1000 m'),('Struktur','Reihe entlang einer Straße, Terrassen darunter'),('Häuser','1–2 Geschosse, schlicht, Wellblech-Anbauten'),('Details','Kastanienstände, Forsthäuser, Viehzäune'),('Grün','Kastanien, Kirschen, Gemüse')]),
]
bau=[('Kirche','Weiß, Basalt-Ecken, ein Glockenturm, Vorplatz mit Mosaikpflaster'),('Dorfplatz','Bänke, ein großer Baum, Bar mit Tischen'),('Stützmauer','Basalt trocken geschichtet, 1–4 m, überall'),('Levada','Betonrinne 40–60 cm mit Pfad, quert das Dorf'),('Aussichtspunkt','Geländer, Tafel, Parkbucht'),('Schober','Kleine Steinhütte mit Strohdach am Feldrand')]
rules_d=[('Kern','Kirche auf den flachsten Punkt, Platz davor'),('Dichte','Fällt mit Distanz zum Kern und mit der Hangneigung'),('Über 35 %','Nur noch Terrassen und Einzelhäuser'),('Über 700 m','Im Süden keine Dörfer mehr, nur Einzelgebäude'),('Typ','Folgt der Klimazone: Zonen 1, 20 → Typ 1 oder 4; Zone 16 → Typ 3')]
body='<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: start">'+rules('Bausteine für jedes Dorf',bau)+rules('Zonierung für den Generator',rules_d)+'</div>\n'+grid([gcard(*c) for c in dorf])
hD=60+150+32+330+24+2*(430+24)+60
files['Dorf.dc.html']=page('Design Guide Dorf','Fünf Dorftypen','Dörfer entstehen aus einem Kern mit Kirche und Platz. Der Typ hängt an der Klimazone.',body,hD)
boards['Dorf.dc.html']=(hD,'Design Guide Dorf')

# Main overview with section diagram
def X(s,alt):  # s: 'S' or 'N'
    f=alt/1862.0
    return (140+f*(840-140)) if s=='S' else (1540-f*(1540-840))
def Y(alt): return 420-alt/1862.0*330
bandsS=[(0,300,'#b08a5a','1–5 Küste, Terrassen, Trockengebüsch'),(300,800,'#3f6a3a','6–7 Forst, Barbusano'),(800,1450,'#2a5a34','8, 10 Til-Nebelwald'),(1450,1650,'#4a5a34','11 Baumheide'),(1650,1862,'#9a4a32','13 Gipfel')]
bandsN=[(0,100,'#4f8a3f','15–17 Klippen, Kulturland, Lava'),(100,400,'#3f6a3a','7 Barbusano'),(400,1400,'#2a5a34','8–10 Til-Nebelwald, Fanal'),(1400,1650,'#4a5a34','11–12 Baumheide, Plateau'),(1650,1862,'#9a4a32','13 Gipfel')]
svg='<svg viewBox="0 0 1560 480" role="img" aria-label="Schnitt durch die Insel von Süd nach Nord mit Höhenstufen" style="width: 100%; height: auto; display: block">\n'
svg+='<rect x="0" y="%.0f" width="1560" height="%.0f" fill="#c9d2d6" opacity="0.45"></rect>\n'%(Y(1600),Y(800)-Y(1600))
svg+='<text x="20" y="%.0f" font-size="15" fill="#5a5754" font-family="Inter, sans-serif">Wolkengürtel 800–1600 m</text>\n'%(Y(1600)+20)
svg+='<polygon points="140,420 840,%.0f 1540,420" fill="#e6e2d8" stroke="none"></polygon>\n'%Y(1862)
svg+='<rect x="0" y="420" width="1560" height="6" fill="#1f6f8b"></rect>\n'
for side,bands in (('S',bandsS),('N',bandsN)):
    for a,b,c,lab in bands:
        svg+='<line x1="%.0f" y1="%.0f" x2="%.0f" y2="%.0f" stroke="%s" stroke-width="16" stroke-linecap="butt"></line>\n'%(X(side,a),Y(a),X(side,b),Y(b),c)
        mx=X(side,(a+b)/2); my=Y((a+b)/2)
        if side=='S': svg+='<text x="%.0f" y="%.0f" font-size="15" text-anchor="end" fill="#1d1c1b" font-family="Inter, sans-serif">%s · %d–%d m</text>\n'%(mx-22,my+2,e(lab),a,b)
        else: svg+='<text x="%.0f" y="%.0f" font-size="15" text-anchor="start" fill="#1d1c1b" font-family="Inter, sans-serif">%d–%d m · %s</text>\n'%(mx+22,my+2,a,b,e(lab))
svg+='<text x="140" y="456" font-size="16" font-weight="600" text-anchor="middle" fill="#1d1c1b" font-family="Inter, sans-serif">Südküste</text><text x="1540" y="456" font-size="16" font-weight="600" text-anchor="end" fill="#1d1c1b" font-family="Inter, sans-serif">Nordküste</text><text x="840" y="%.0f" font-size="16" font-weight="600" text-anchor="middle" fill="#1d1c1b" font-family="Inter, sans-serif">Pico Ruivo 1862 m</text>\n</svg>\n'%(Y(1862)-12)
dia='<div style="background: %s; border-radius: 12px; padding: 24px; border: 1px solid rgba(0,0,0,0.08); display: flex; flex-direction: column; gap: 12px"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 22px">Schnitt Süd–Nord: Höhenstufen</div>%s<div style="font-size: 14px; color: %s">Die Stufen liegen im Norden tiefer als im Süden, weil die Nordseite feuchter ist. Sonderzonen ohne feste Höhe: 14 Talkessel, 18 Ostspitze, 19 Westen, 20 Fajãs, 21 Ribeiras.</div></div>\n'%(CARD,svg,MUTE)
idx='<div style="background: %s; border-radius: 12px; padding: 24px; border: 1px solid rgba(0,0,0,0.08); display: flex; flex-direction: column; gap: 16px"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 22px">Alle 21 Zonen</div><div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 24px">\n'%CARD
for i in range(1,22):
    nm,wh,sw,_=Z[i]
    chips=''.join('<span style="display: inline-block; width: 18px; height: 18px; border-radius: 4px; background: %s; border: 1px solid rgba(0,0,0,0.12)"></span>'%hx for hx,_l in sw)
    idx+='<div style="display: flex; align-items: center; gap: 10px; font-size: 15px"><span style="font-weight: 700; color: %s; width: 24px">%d</span><span style="flex: 1">%s</span><span style="display: flex; gap: 3px" aria-hidden="true">%s</span></div>\n'%(ACC,i,e(nm),chips)
idx+='</div></div>\n'
gen=rules('Welche Zone gilt wo: Eingangsgrößen für den Generator',[('Höhe','Bestimmt die Stufe; Grenzen wie im Schnitt'),('Exposition','Nord- oder Südhang verschiebt die Grenzen um bis zu 400 m'),('Hangneigung','Über 100 % wird Fels oder Klippe, unter 10 % Kulturland oder Plateau'),('Küstendistanz','Unter 60 m: Strand, Lava oder Fajã'),('Länge Ost–West','Östlich von Caniçal trocken (Zone 18), Westen Weide (Zone 19)'),('Wasserläufe','Tallinien aus dem Geländemodell werden zu Zone 21')])
hM=60+150+32+620+24+420+24+330+60
files['Main.dc.html']=page('Moodsheets Madeira','SEC Simulator · Geländematerial und Vegetation','21 Zonen für die offene Welt, jede mit Farbpalette, Boden, Bewuchs und Stimmung. Farbwerte sind Startwerte für die Materialien und vor Ort oder an Fotos zu prüfen.',dia+idx+gen,hM)
boards['Main.dc.html']=(hM,'Übersicht')

order=['Main.dc.html','Stadt.dc.html','Dorf.dc.html','ZonenSued.dc.html','ZonenWald.dc.html','ZonenHochland.dc.html','ZonenNordOstWest.dc.html']
B={}; x=0
for fn in order[:3]:
    B[fn]={'x':x,'y':0,'w':W,'h':boards[fn][0],'title':boards[fn][1]}; x+=W+80
y2=max(boards[f][0] for f in order[:3])+120; x=0
for fn in order[3:]:
    B[fn]={'x':x,'y':y2,'w':W,'h':boards[fn][0],'title':boards[fn][1]}; x+=W+80
canvas={"v":3,"createdOnFiles":{"v":1,"at":"2026-11-20T13:45:00Z"},"title":"SEC Simulator – Moodsheets Madeira","launch":{"view":"canvas"},"pages":[],"boards":B,"order":order,"notes":{},"designSystems":[]}
json.dump(canvas,open(R+'canvas.json','w'),ensure_ascii=False,indent=1)
for fn,s in files.items(): open(R+fn,'w').write(s)
print({k:v[0] for k,v in boards.items()}); print(os.listdir(R))
