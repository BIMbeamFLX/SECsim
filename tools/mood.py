import json, html, os
R='/home/claude/moodsheet/project/'
W=1680
INK='#1d1c1b'; MUTE='#5a5754'; GROUND='#f2f0eb'; CARD='#ffffff'; ACC='#b24a12'
def e(s): return html.escape(s, quote=True)
HEAD='''<!doctype html>
<html lang="en">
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
def z(n,name,where,sw,terrain,veg,scatter,mood):
    Z[n]=(name,where,sw,[('Terrain',terrain),('Vegetation',veg),('Scatter',scatter),('Mood',mood)])
z(1,'South coast, beach','0–20 m · south',[('#2b2a2c','Wet basalt shingle'),('#5a5552','Dry scree'),('#8a7f73','Pale gravel'),('#1f6f8b','Shallow water'),('#e9e4d8','Spray')],'Rounded basalt shingle 5–30 cm, darker wet fringe, riprap at the foot of the slope.','Almost bare. Rock samphire, spurge at the foot of the slope, single tamarisks.','0–5 % cover','Hard light, high sun, surf.')
z(2,'Banana belt','0–200 m · south',[('#6b3f2a','Red earth'),('#3b3a3a','Basalt wall'),('#6fae3a','Banana leaf'),('#2f6b2c','Shade green'),('#d9c24a','Fruit bunch')],'Terraces 2–4 m high with dry-stone walls, concrete irrigation channels.','Banana on a 2 m grid, sugar cane, papaya, avocado, passion fruit on pergolas.','80–95 %, 3–5 m high','Warm, lush, dense.')
z(3,'Funchal city green','0–300 m · south',[('#e8e2d4','Limestone paving'),('#2a2a2a','Basalt paving'),('#7a58b5','Jacaranda'),('#d83a7a','Bougainvillea'),('#3f7a3a','Palm')],'Black and white mosaic paving, rendered walls, asphalt.','Jacaranda avenues, Canary Island date palm, bougainvillea, bird of paradise, African tulip tree, dragon tree.','Street trees on an 8–10 m grid','Tidy, colourful, shade under the crowns.')
z(4,'Vine terraces','200–600 m · south',[('#7a5a3c','Pale earth'),('#4a4744','Wall'),('#8fb04a','Vine leaves'),('#5f7a3a','Vegetable green'),('#c9b78a','Dry grass')],'Narrow terraces, pergolas 1.8 m high, concrete farm tracks.','Vine, potato, cabbage, sweet potato, beans; loquat and fig as single trees.','70 %, small plots','Patchy, a mosaic of plots.')
z(5,'Dry scrub','0–300 m · south, steep',[('#b08a5a','Ochre tuff'),('#5b4a40','Weathered basalt'),('#8c9a5a','Spurge'),('#4f6b3f','Olive tree'),('#c8b27a','Dry grass')],'Rock, debris, thin soil on steep slopes and cliffs.','Madeira wild olive, fish-poison spurge, globe daisy, viper\'s bugloss, prickly pear, agave.','30–50 %, shrubs 1–3 m','Dry, dusty, grey-green.')
z(6,'Plantation forest','400–1000 m · south',[('#7a4a30','Red-brown earth'),('#b9a98a','Bark, leaf litter'),('#6f8f7a','Eucalyptus'),('#2f4f2f','Pine'),('#d8c23a','Acacia blossom')],'Leaf litter, strips of bark, dirt forest tracks.','Blue gum up to 30 m, blackwood acacia, maritime pine, common broom.','85 %, tall slender trunks','Filtered light, scent, open crowns.')
z(7,'Barbusano laurel forest','300–800 m south · 100–400 m north',[('#3a2c22','Forest soil'),('#4a4a45','Mossy rock'),('#3f6a3a','Foliage'),('#1f3d28','Shade'),('#8a2f2a','Young shoots')],'Leaf layer, roots, steep slopes.','Barbusano, Canary laurel, Canary holly, firetree, ivy.','90 %, crowns 10–15 m','Dark green, glossy leathery leaves.')
z(8,'Til cloud forest','800–1450 m south · 400–1400 m north',[('#1f1a16','Wet earth'),('#5f7a3a','Moss'),('#2a5a34','Foliage'),('#16301f','Depth'),('#b8c4c0','Fog')],'Soaked, moss cushions, deadwood, rivulets.','Stinkwood (til), Madeira mahogany (Persea indica), lily-of-the-valley tree, giant ferns, beard lichens.','95 %, 20–30 m high','Fog on over 200 days, dripping, quiet.')
z(9,'Fanal','about 1150 m · north-west',[('#6a8a3a','Pasture grass'),('#3a3a34','Trunk'),('#2f4a2a','Crown'),('#7a6a3a','Brown fern'),('#cfd6d4','Fog')],'Short grass, cow paths, shallow crater lake.','Ancient gnarled solitary stinkwoods, bracken, tree heath at the edge.','Single trees 20–40 m apart','Dense fog, silhouettes.')
z(10,'Levada gorge','900–1300 m',[('#2a2a2a','Wet basalt'),('#6f6f66','Concrete channel'),('#4f8a3a','Light moss'),('#1f4a2a','Fern'),('#dfeeee','Waterfall')],'Rock face, water channel 0.5 m wide with a 0.6–1 m path, tunnels.','Ferns, moss, laurel, tree heath, Madeira cranesbill.','Walls 100 % overgrown','Damp, narrow, water everywhere.')
z(11,'Tree heath','1300–1650 m',[('#2a211c','Peat'),('#6a6258','Rock'),('#4a5a34','Olive heath'),('#2f3a26','Dark heath'),('#8a5a6a','Blueberry leaves')],'Peaty soil, rock ribs, washed-out paths.','Tree heath, besom heath, Madeira blueberry, lichens.','80 %, 2–5 m, gnarled','Wisps of cloud, wind, muted colours.')
z(12,'Paul da Serra','1400–1500 m · plateau',[('#6a5a3a','Brown soil'),('#9a9a52','Yellow-green grass'),('#7a6a3a','Dry fern'),('#d8c22a','Gorse'),('#c9d2d6','Clouds')],'Flat, gravel road, wind turbines, cattle grids.','Grass, bracken, gorse, common broom, scattered heath.','90 %, under 1 m','Wide, windy, horizon.')
z(13,'Summits','1600–1862 m',[('#9a4a32','Red tuff'),('#c9a24a','Ochre tuff'),('#4a4644','Basalt dyke'),('#6a7a4a','Cushion plants'),('#6a5aa8','Viper\'s bugloss')],'Pinnacles, ridges, stone stairs, tunnels, rope railings.','Cushion heath, Madeira thrift, pride of Madeira, Madeira violet.','15–30 %','Above the clouds, clear hard sun.')
z(14,'Curral das Freiras','600–1000 m · valley basin',[('#5a4a40','Rock face'),('#7a5a3c','Earth'),('#5f8a3a','Chestnut leaves'),('#3a5a2f','Shade'),('#c98a3a','Autumn leaves')],'Sheer walls over 500 m, terraces on the floor, hairpin bends.','Sweet chestnut, cherry, vegetable gardens, eucalyptus on the slopes.','70 % in the basin','Enclosed, long shadows.')
z(15,'North coast cliffs','0–300 m · north',[('#3a3a38','Wet rock'),('#4f8a3f','Hanging plants'),('#2f5a34','Dark green'),('#8ab04a','Reed'),('#e6f0f0','Waterfall')],'Sheer, waterfalls onto the road, old coast road cut into the rock, tunnels.','Aeonium rosettes, ferns, giant cane, sow thistle, laurel in gullies.','85 %','Dramatic, damp, surf.')
z(16,'North farmland','0–400 m · north',[('#3f2e22','Dark earth'),('#5fa03a','Rich green'),('#3a6a34','Hedge green'),('#5a7ad8','Hydrangea'),('#7a5ac0','Agapanthus')],'Small plots, hedges, thatched sheds.','Vine, potato, maize, osier, apple; hydrangea and agapanthus verges along roads.','90 %','Lush, paths lined with blue.')
z(17,'Lava coast','0–20 m · north-west',[('#141416','Wet lava'),('#3a3a3e','Dry lava'),('#1f7a8a','Turquoise pool'),('#f0f4f4','Spray'),('#6a8a5a','Rock samphire')],'Sharp-edged lava, natural pools, concrete walkways.','Almost bare. Rock samphire, orange lichens.','0–5 %','Black against turquoise, spray.')
z(18,'Ponta de São Lourenço','0–160 m · east',[('#a8482e','Red'),('#c99a4a','Ochre'),('#d9c88a','Pale'),('#3f3a38','Basalt dyke'),('#9a9a5a','Dry grass')],'Treeless, banded rock, dirt path with timber steps.','Dry grass, thistles, ice plant, stock; briefly green in spring.','40 %, under 0.5 m','Barren, windy, wide views.')
z(19,'Ponta do Pargo upland','300–600 m · west',[('#6a4a34','Earth'),('#7aa04a','Pasture'),('#4a6a3a','Fern'),('#2f4a34','Pine'),('#c9b88a','Dry grass')],'Gentle ridges, farm tracks, abrupt cliff to the sea.','Pasture grass, bracken, bramble, clumps of pine and eucalyptus.','85 %','Calm, evening light, lighthouse.')
z(20,'Fajãs in the south-west','0–50 m',[('#6a6058','Slope debris'),('#2f2c2c','Shingle'),('#6fae3a','Banana'),('#e0d8c8','Render'),('#1f6f8b','Sea')],'Debris fans below cliffs, concrete sea wall, riprap.','Banana in plots, vines on pergolas, prickly pear on the slope.','60 %','Remote, cliff at your back.')
z(21,'Ribeiras','all altitudes',[('#5a5856','Grey boulders'),('#8a8580','Pale gravel'),('#9ab04a','Giant cane'),('#4a7a3a','Willow'),('#5fa0a8','Water')],'Bed 10–40 m wide, boulders 0.3–2 m; concrete channel in towns.','Giant cane, willows, yams, nasturtium.','Banks 70 %','Usually little water, torrential after rain.')

groups=[('ZonesSouth','Coast and South','Zones 1–6',[1,2,3,4,5,6],'The sunny side: beach, terraces, city and plantation forest up to 1000 m.'),
('ZonesForest','Forest and Fog','Zones 7–10',[7,8,9,10],'The laurel forest and its special forms in the cloud belt.'),
('ZonesHighlands','Highlands','Zones 11–14',[11,12,13,14],'Above the forest: heath, plateau, summits and the valley basin.'),
('ZonesNorthEastWest','North, East, West','Zones 15–21',[15,16,17,18,19,20,21],'The edges of the island and the riverbeds that connect everything.')]
files={}; boards={}
def rows_h(n,cols=3,rowh=560): return 60+150+32+((n+cols-1)//cols)*(rowh+24)+60
for fn,title,kick,ids,lead in groups:
    h=rows_h(len(ids))
    files[fn+'.dc.html']=page(title,'Moodsheet · '+kick,lead,grid([card(i,*Z[i]) for i in ids]),h)
    boards[fn+'.dc.html']=(h,title)

# City
arch=[('#f4f1ea','White render'),('#e2b85a','Ochre render'),('#d98a7a','Pink render'),('#3a3a3c','Basalt'),('#2f5d3a','Green shutters'),('#7a2a24','Red shutters'),('#b5512e','New tiles'),('#8a4a34','Old tiles')]
def gcard(code,name,where,fields):
    s='<div style="background: %s; border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 14px; border: 1px solid rgba(0,0,0,0.08)">\n'%CARD
    s+='<div style="display: flex; align-items: baseline; gap: 12px"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 26px; color: %s">%s</div><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 24px; line-height: 1.15">%s</div></div>\n'%(ACC,e(code),e(name))
    s+='<div style="font-size: 14px; font-weight: 500; color: %s">%s</div>\n'%(MUTE,e(where))
    for k,v in fields: s+=field(k,v)
    return s+'</div>\n'
def palette(title,sw):
    return '<div style="background: %s; border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 16px; border: 1px solid rgba(0,0,0,0.08)"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 22px">%s</div>%s</div>\n'%(CARD,e(title),swatches(sw))
city=[
('A','Old Town','Zona Velha, up to 300 m from the harbour',[('Storeys','2–3, eaves at 7–10 m'),('Street','Lanes 3–5 m, basalt cobble paving, no pavements'),('Roof','Hipped roof, old tiles, almost no overhang'),('Facade','White or ochre render, basalt surrounds, tall narrow windows'),('Details','Painted doors, wooden shutters, wall lanterns, bar tables'),('Greenery','Potted plants, bougainvillea over the lane')]),
('B','Centre','Around the cathedral and the main street',[('Storeys','3–4, eaves at 11–15 m'),('Street','10–16 m, black and white mosaic paving, squares'),('Roof','Hipped tile roof, cornice'),('Facade','White render, basalt plinth and corners, wrought-iron balconies'),('Details','White churches with basalt edges, kiosks, fountains'),('Greenery','Jacaranda avenues, palms on squares')]),
('C','Harbour and Promenade','Waterfront, marina, pier',[('Storeys','1–2, pavilions and halls'),('Street','Promenade 15–25 m, concrete slabs, sea wall'),('Roof','Flat'),('Facade','Glass, concrete, white'),('Details','Bollards, boats, cranes, berth of the pirate ship'),('Greenery','Row of palms, lawns')]),
('D','Hotel Zone','Lido, cliff edge in the west',[('Storeys','6–12, slab blocks across the slope'),('Street','12 m with pavements, cliff promenade'),('Roof','Flat with plant rooms'),('Facade','White, balcony grid, glass balustrades'),('Details','Pools, parasols, underground car park entrances'),('Greenery','Palms, hibiscus hedges, lawn')]),
('E','Hillside Quarter','300–600 m, above the centre',[('Storeys','1–2, detached'),('Street','5–7 m, very steep, retaining walls, stepped paths'),('Roof','Hipped roof, new tiles, overhang'),('Facade','White or cream render, the odd pink one; coloured plinth band'),('Details','Garages in the base, water tanks, washing lines'),('Greenery','Gardens with banana, vine pergola, citrus')]),
('F','Quintas','Monte and single hillside plots',[('Storeys','2, manor house with outbuildings'),('Street','Drive behind a wall and gate'),('Roof','Hipped roof, turrets'),('Facade','Pink or ochre, white window surrounds, green shutters'),('Details','Garden walls, azulejo panels, pavilion'),('Greenery','Old park: camellias, tree ferns, dragon tree')]),
]
rules_city=[('Zone A','Distance to the harbour under 300 m and altitude under 40 m'),('Zone B','Distance to the centre under 700 m, slope under 15 %'),('Zone C','Strip of 60 m from the waterline'),('Zone D','Coastal strip west of the centre, altitude 20–80 m'),('Zone E','Everything built up between 80 and 600 m altitude'),('Zone F','Random 1 in 40 plots in zone E, plot of 2000 m² or more')]
def rules(title,rs):
    s='<div style="background: %s; border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 12px; border: 1px solid rgba(0,0,0,0.08)"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 22px">%s</div>\n'%(CARD,e(title))
    for k,v in rs: s+=field(k,v)
    return s+'</div>\n'
body='<div style="display: grid; grid-template-columns: 2fr 1fr; gap: 24px; align-items: start">'+palette('Kit palette city',arch)+rules('Zoning for the generator',rules_city)+'</div>\n'+grid([gcard(*c) for c in city])
hS=60+150+32+330+24+2*(470+24)+60
files['City.dc.html']=page('Design Guide City','Funchal · six zones','How Funchal is broken down into the kit. Each zone has fixed rules for height, street, roof and facade.',body,hS)
boards['City.dc.html']=(hS,'Design Guide City')
village=[
('1','Fishing village','Câmara de Lobos, Paul do Mar',[('Setting','Bay or fajã, right on the water'),('Layout','Dense rows, lanes 2–4 m, harbour ramp'),('Houses','1–2 storeys, narrow, brightly painted plinths'),('Details','Colourful wooden boats on the shingle, nets, drying racks'),('Greenery','Hardly any; potted plants, a single palm')]),
('2','South hillside village','Ponta do Sol, Ribeira Brava, Calheta',[('Setting','Valley mouth and the slopes above, 0–400 m'),('Layout','Core at the church, then scattered houses along the road'),('Houses','1–2 storeys, white, hipped tile roof'),('Details','Retaining walls, stepped paths, water tanks'),('Greenery','Banana and vine terraces between the houses')]),
('3','North village','Santana, São Vicente, Porto da Cruz',[('Setting','Slope shoulders and valley floors, 0–400 m'),('Layout','Loose, plots with hedges'),('Houses','White with basalt edges; in Santana thatched A-frame houses in red, white, blue'),('Details','Field sheds, wells, bundles of osier'),('Greenery','Hydrangea verges, orchards')]),
('4','Fajã village','Jardim do Mar',[('Setting','Debris fan below the cliff'),('Layout','Car-free, lanes 1.5–3 m, sea wall as promenade'),('Houses','1–2 storeys, tight, inner courtyards'),('Details','Chapel, small bar, surfboards'),('Greenery','Gardens behind walls, banana')]),
('5','Mountain settlement','Curral das Freiras, high ground',[('Setting','Valley basin, 600–1000 m'),('Layout','Row along one road, terraces below'),('Houses','1–2 storeys, plain, corrugated-iron extensions'),('Details','Chestnut stalls, forester houses, cattle fences'),('Greenery','Chestnuts, cherries, vegetables')]),
]
elements=[('Church','White, basalt corners, one bell tower, forecourt with mosaic paving'),('Village square','Benches, one large tree, bar with tables'),('Retaining wall','Dry-laid basalt, 1–4 m, everywhere'),('Levada','Concrete channel 40–60 cm with a path, crosses the village'),('Viewpoint','Railing, sign board, lay-by'),('Field shed','Small stone hut with a thatched roof at the edge of a field')]
rules_village=[('Core','Church on the flattest point, square in front'),('Density','Falls with distance to the core and with the slope'),('Over 35 %','Only terraces and single houses'),('Over 700 m','No more villages in the south, only single buildings'),('Type','Follows the climate zone: zones 1, 20 → type 1 or 4; zone 16 → type 3')]
body='<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: start">'+rules('Elements for every village',elements)+rules('Zoning for the generator',rules_village)+'</div>\n'+grid([gcard(*c) for c in village])
hD=60+150+32+330+24+2*(430+24)+60
files['Village.dc.html']=page('Design Guide Village','Five village types','Villages grow from a core with a church and a square. The type depends on the climate zone.',body,hD)
boards['Village.dc.html']=(hD,'Design Guide Village')

# Main overview with section diagram
def X(s,alt):  # s: 'S' or 'N'
    f=alt/1862.0
    return (140+f*(840-140)) if s=='S' else (1540-f*(1540-840))
def Y(alt): return 420-alt/1862.0*330
bandsS=[(0,300,'#b08a5a','1–5 coast, terraces, dry scrub'),(300,800,'#3f6a3a','6–7 plantation forest, barbusano'),(800,1450,'#2a5a34','8, 10 til cloud forest'),(1450,1650,'#4a5a34','11 tree heath'),(1650,1862,'#9a4a32','13 summits')]
bandsN=[(0,100,'#4f8a3f','15–17 cliffs, farmland, lava'),(100,400,'#3f6a3a','7 barbusano'),(400,1400,'#2a5a34','8–10 til cloud forest, Fanal'),(1400,1650,'#4a5a34','11–12 tree heath, plateau'),(1650,1862,'#9a4a32','13 summits')]
svg='<svg viewBox="0 0 1560 480" role="img" aria-label="Section through the island from south to north with altitude bands" style="width: 100%; height: auto; display: block">\n'
svg+='<rect x="0" y="%.0f" width="1560" height="%.0f" fill="#c9d2d6" opacity="0.45"></rect>\n'%(Y(1600),Y(800)-Y(1600))
svg+='<text x="20" y="%.0f" font-size="15" fill="#5a5754" font-family="Inter, sans-serif">Cloud belt 800–1600 m</text>\n'%(Y(1600)+20)
svg+='<polygon points="140,420 840,%.0f 1540,420" fill="#e6e2d8" stroke="none"></polygon>\n'%Y(1862)
svg+='<rect x="0" y="420" width="1560" height="6" fill="#1f6f8b"></rect>\n'
for side,bands in (('S',bandsS),('N',bandsN)):
    for a,b,c,lab in bands:
        svg+='<line x1="%.0f" y1="%.0f" x2="%.0f" y2="%.0f" stroke="%s" stroke-width="16" stroke-linecap="butt"></line>\n'%(X(side,a),Y(a),X(side,b),Y(b),c)
        mx=X(side,(a+b)/2); my=Y((a+b)/2)
        if side=='S': svg+='<text x="%.0f" y="%.0f" font-size="15" text-anchor="end" fill="#1d1c1b" font-family="Inter, sans-serif">%s · %d–%d m</text>\n'%(mx-22,my+2,e(lab),a,b)
        else: svg+='<text x="%.0f" y="%.0f" font-size="15" text-anchor="start" fill="#1d1c1b" font-family="Inter, sans-serif">%d–%d m · %s</text>\n'%(mx+22,my+2,a,b,e(lab))
svg+='<text x="140" y="456" font-size="16" font-weight="600" text-anchor="middle" fill="#1d1c1b" font-family="Inter, sans-serif">South coast</text><text x="1540" y="456" font-size="16" font-weight="600" text-anchor="end" fill="#1d1c1b" font-family="Inter, sans-serif">North coast</text><text x="840" y="%.0f" font-size="16" font-weight="600" text-anchor="middle" fill="#1d1c1b" font-family="Inter, sans-serif">Pico Ruivo 1862 m</text>\n</svg>\n'%(Y(1862)-12)
dia='<div style="background: %s; border-radius: 12px; padding: 24px; border: 1px solid rgba(0,0,0,0.08); display: flex; flex-direction: column; gap: 12px"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 22px">Section south–north: altitude bands</div>%s<div style="font-size: 14px; color: %s">The bands lie lower in the north than in the south because the north side is wetter. Special zones without a fixed altitude: 14 valley basin, 18 eastern tip, 19 west, 20 fajãs, 21 ribeiras.</div></div>\n'%(CARD,svg,MUTE)
idx='<div style="background: %s; border-radius: 12px; padding: 24px; border: 1px solid rgba(0,0,0,0.08); display: flex; flex-direction: column; gap: 16px"><div style="font-family: \'Space Grotesk\', sans-serif; font-weight: 700; font-size: 22px">All 21 zones</div><div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 24px">\n'%CARD
for i in range(1,22):
    nm,wh,sw,_=Z[i]
    chips=''.join('<span style="display: inline-block; width: 18px; height: 18px; border-radius: 4px; background: %s; border: 1px solid rgba(0,0,0,0.12)"></span>'%hx for hx,_l in sw)
    idx+='<div style="display: flex; align-items: center; gap: 10px; font-size: 15px"><span style="font-weight: 700; color: %s; width: 24px">%d</span><span style="flex: 1">%s</span><span style="display: flex; gap: 3px" aria-hidden="true">%s</span></div>\n'%(ACC,i,e(nm),chips)
idx+='</div></div>\n'
gen=rules('Which zone applies where: inputs for the generator',[('Altitude','Sets the band; limits as in the section'),('Aspect','A north or south slope shifts the limits by up to 400 m'),('Slope','Over 100 % becomes rock or cliff, under 10 % farmland or plateau'),('Coast distance','Under 60 m: beach, lava or fajã'),('Longitude east–west','East of Caniçal dry (zone 18), west pasture (zone 19)'),('Watercourses','Valley lines from the terrain model become zone 21')])
hM=60+150+32+620+24+420+24+330+60
files['Main.dc.html']=page('Moodsheets Madeira','SEC Simulator · terrain material and vegetation','21 zones for the open world, each with a colour palette, ground, plant cover and mood. Colour values are starting values for the materials, to be checked on site or against photos.',dia+idx+gen,hM)
boards['Main.dc.html']=(hM,'Overview')

order=['Main.dc.html','City.dc.html','Village.dc.html','ZonesSouth.dc.html','ZonesForest.dc.html','ZonesHighlands.dc.html','ZonesNorthEastWest.dc.html']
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
