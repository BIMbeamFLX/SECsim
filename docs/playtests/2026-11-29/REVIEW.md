# Funchal in motion

The [game capture](promenade-ride.webm) follows a scooter under the jacarandas, then cuts to São Tiago and the black sails of the carrack. The ship is also shown in a [still from the water](carrack.jpg).

## Art direction

Keep the silhouette readable from the opposite quay. The black sails and orange Bitcoin mark identify the crew. Yellow stone and dark basalt identify São Tiago. The violet in the street comes from flowering trees. Give these cues time on screen. Wind moves along the crowns, and ripples break up the silhouettes reflected in the harbour.

## Ride measurements

Chrome on Windows, production build, HUD enabled, 1920 × 1080 viewport. Each route has four seconds to settle, followed by twelve seconds of scooter input. FPS is measured from animation frame intervals. The 95th percentile includes slow frames during travel. The separate video capture is encoded at up to 30 FPS.

| GPU and setting | Route | Travel (m) | Average FPS | p95 (ms) | End scene scale | Attempts |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| RTX 4080 Laptop · High | promenade | 142 | 98.9 | 16.6 | 100% | 1 |
| RTX 4080 Laptop · High | centre | 62 | 115.9 | 12.5 | 100% | 1 |
| RTX 4080 Laptop · High | evening | 126 | 112.6 | 12.5 | 100% | 1 |
| Intel UHD · Auto | promenade | 142 | 58.0 | 20.9 | 58% | 1 |
| Intel UHD · Auto | centre | 86 | 66.2 | 20.8 | 53% | 1 |
| Intel UHD · Auto | evening | 147 | 60.0 | 20.9 | 58% | 1 |

Scene scale is the final linear resolution relative to the viewport. Auto can change it during a ride. For a repeat measurement, serve the production build locally and run:

```sh
uv run tools/measure_rides.py http://127.0.0.1:4173 --prefer-discrete --quality high
uv run tools/measure_rides.py http://127.0.0.1:4173 --quality auto
```
