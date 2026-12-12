# Madeira at street level

The route needs to make sense from a scooter. Look for the basalt arch on the way out of the cowork, the green awnings at the market and the blue sign above the Lido gate. The images here are game captures. The linked photographs informed the shapes, colours and materials. No photographs ship with the game.

| The market from the west | The boats below the grill |
| --- | --- |
| ![Mercado dos Lavradores from the street](img/madeira/market.jpg) | ![Câmara de Lobos bay with painted fishing boats](img/madeira/harbour.jpg) |
| Avenida Arriaga | The Lido rental stop |
| ![Calçada along Avenida Arriaga](img/madeira/arriaga.jpg) | ![Ticket window and scooter stand at the Lido](img/readme/lido.jpg) |

## What to look for on the route

| Stop and photo references | In the game |
| --- | --- |
| [Funchal City Hall](https://visitmadeira.com/en/what-to-do/culture-passionates/heritage/monuments-and-architecture/funchal-city-hall/) and [Quinta Jardins do Lago](https://www.yonder.fr/hotels/hotels-du-mois/quinta-jardins-do-lago-a-madere-un-hotel-5-etoiles-luxuriant) | The fictional cowork borrows the courtyard paving, stone portals and climbing flowers. The walls meet the slope on both sides of the gate. The centre stays clear for the descent. |
| [Rua da Carreira](https://commons.wikimedia.org/wiki/Category:Rua_da_Carreira) and [Rua Dr. Fernão de Ornelas](https://www.jm-madeira.pt/regiao/jm-e-888-jmfm-estao-hoje-na-fernao-de-ornelas-a-rua-que-leva-a-festa-FE15226388) | Dark setts, pale diamonds, iron rails and flower boxes mark the streets leading east. Facade details follow the side facing the named street. |
| [Avenida Arriaga](https://visitmadeira.com/en/what-to-do/experiencing-the-city-of-funchal/exploring-the-city/funchal-streets/avenida-arriaga/) and [the waterfront](https://galenbeck.de/Reiseberichte/MadeiraOktober2007/07.html) | Basalt waves on Arriaga give way to a quieter border on the stone paths at the marina. |
| [Mercado dos Lavradores](https://www.visitmadeira.com/en/what-to-do/culture-passionates/heritage/monuments-and-architecture/mercado-dos-lavradores/) and [the west entrance photographed by Tony Hisgett](https://commons.wikimedia.org/wiki/File:Mercado_dos_Lavradores_visto_da_Rua_Brigadeiro_Oudinot_%2853659430935%29.jpg) | The OSM footprint carries a lettered stone entrance, tile panels and ribbon windows. Green canopies pick out the coffee side. The gate stays closed to match the collision boundary. |
| [Painted doors in the Old Town](https://visitmadeira.com/en/what-to-do/experiencing-the-city-of-funchal/exploring-the-city/funchal-streets/funchal-downtown/) | An original blue and white sea and mountain scene on Rua de Santa Maria. |
| [Lido bathing complex](https://www.visitmadeira.com/en/what-to-do/experiencing-the-city-of-funchal/enjoying-the-sea/lido-bathing-complex/) | A low ticket office, palms, basalt edging, loungers, parasols and a pool slide identify the seafront. The stand and its approach stay clear. |
| [Câmara de Lobos Bay](https://visitmadeira.com/en/where-to-go/madeira/south-coast/camara-de-lobos/camara-de-lobos-bay/) and [the slipway](https://visitmadeira.com/media/acxn2acx/camaradelobos_vila38.jpg) | Twenty striped xavelhas, a slipway, a mole light, waterfront homes and café terraces frame the barbecue. The bay is compressed into a separate scene. Distant hills remain simplified. |

The pass covers exteriors and selected connecting streets. The airport, cathedral and bank retain their existing models. Nearby geometry uses the existing render batches where possible. The courtyard adds one nearby draw call. The bay stays at six.

## Frame time checks

Headless Chrome on an RTX 4080 Laptop GPU, High preset, 1920 × 1080, render scale and pixel ratio 1. Each fixed camera used 30 warm-up frames before sampling animation frame intervals. The Week 1 target is 20.8 ms at p95.

| Camera | Frames | p95 |
| --- | ---: | ---: |
| Câmara bay | 240 | 7.1 ms |
| Câmara arrival | 240 | 14.1 ms |
| Mercado entrance | 180 | 14.4 ms |
| Rua da Carreira | 180 | 14.4 ms |
| Cowork gate | 180 | 14.6 ms |

The rental check used **E** and verified the 500 sat rental plus 1 sat fee. A separate ten-second ride placed the mounted player on the first straight and drove about 79 m under normal physics. The 1,415 frame intervals measured 7.1 ms at p95 with a 28 ms peak.

After final boat, slipway and marina adjustments, the two bay views measured 7.1 ms at p95 at 1152 × 648. Low preset smoke checks covered the bay, market, Arriaga, gate and rental. These development samples cover one machine and selected views. A continuous benchmark of the whole Walk remains open.
