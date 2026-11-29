"""Bake the ocean reflection atlas from the same three.js GLBs loaded by the game.

Start the web dev server, then run:
uv run --with pillow --with playwright python -m tools.bake.waterfront_reflections <dev-url>

Uses Chromium installed by Playwright. Pass --channel chrome to use installed Chrome.
"""

import argparse
import base64
from io import BytesIO
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

OUTPUT = (
    Path(__file__).resolve().parents[2] / "apps/web/public/models/world/waterfront-reflections.webp"
)
IMPORTS = """
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script>
"""
BAKE = """async () => {
  const T = await import('/node_modules/three/build/three.module.js');
  const {GLTFLoader} = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
  const {paintTiagoBattery} = await import('/src/world/layers/landmarks/funchalForts.ts');
  const size = 128;
  const atlas = document.createElement('canvas');
  atlas.width = size * 8;
  atlas.height = size * 4;
  const context = atlas.getContext('2d');
  const renderer = new T.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: true});
  renderer.setClearColor(0, 0);
  renderer.setSize(size, size);
  const models = '/models/world/';
  const loader = new GLTFLoader();
  const ship = (await loader.loadAsync(models + 'funchal-carrack/lod0.glb')).scene;
  const forts = (await loader.loadAsync(models + 'funchal-forts.glb')).scene;
  const tiagoNodes = /Tiago|Curtainw1571749618|UpperGallery|TidalBasalt/;
  const tiago = [forts, [1533, 0, 1145], 124, 32, tiagoNodes];
  const sites = [
    [ship, [0, 0, 0], 50, 34, null],
    tiago,
    [forts, [-30, 0, 1755], 78, 24, /Molhe|Curtainw165551867|Curtainw746954604/],
    tiago, // Emission only, with all visible geometry retained for occlusion.
  ];
  for (const [row, [model, origin, width, height, match]] of sites.entries()) {
    const scene = new T.Scene();
    const asset = model.clone();
    if (match) {
      for (const child of asset.children) child.visible = match.test(child.name);
    }
    const sky = new T.HemisphereLight(0xffffff, 0xb2a78d, 1.15);
    const sun = new T.DirectionalLight(0xfff1d3, 1.4);
    sun.position.set(-2, 4, 3);
    if (row === 1 || row === 3) paintTiagoBattery(asset, {value: row === 3 ? 1 : 0});
    scene.add(asset);
    if (row !== 3) scene.add(sky, sun);
    const camera = new T.OrthographicCamera(-width / 2, width / 2, height, 0, 0.1, 400);
    for (let i = 0; i < 8; i++) {
      const theta = i * Math.PI / 4;
      camera.position.set(origin[0] + 150 * Math.sin(theta), 0, origin[2] + 150 * Math.cos(theta));
      camera.lookAt(...origin);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      context.drawImage(renderer.domElement, i * size, row * size);
    }
  }
  renderer.dispose();
  return atlas.toDataURL();
}"""


def bake_waterfront(url: str, channel: str | None, output: Path) -> None:
    """Render eight waterline elevations per asset, retaining transparent gaps and rigging."""
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=channel, args=["--enable-unsafe-swiftshader"])
        page = browser.new_page()
        page.route(
            "**/bake-reflections.html",
            lambda route: route.fulfill(body=IMPORTS, content_type="text/html"),
        )
        page.goto(url.rstrip("/") + "/bake-reflections.html")
        encoded = page.evaluate(BAKE).split(",", 1)[1]
        browser.close()
    with Image.open(BytesIO(base64.b64decode(encoded))) as atlas:
        atlas.save(output, quality=78, method=6)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="running web dev server, for example http://localhost:5173")
    parser.add_argument("--channel", default=None)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    bake_waterfront(args.url, args.channel, args.output)
