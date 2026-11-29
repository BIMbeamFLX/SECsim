# /// script
# requires-python = ">=3.12"
# dependencies = ["playwright"]
# ///
"""Measure presented frame intervals on Funchal scooter rides using installed Chrome."""

import argparse
import json
import math
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

# Authored road coordinates, vehicle heading (radians), and local hour.
RIDES = (
    ("promenade", 485.67, 1138.24, -1.445, 17),
    ("centre", 624.61, 952.96, 2.0677, 13),
    ("arriaga", 377, 1041, 2.03, 17),
    ("evening", 485.67, 1138.24, -1.445, 19),
)

PLACE = """([x, z, heading, hour]) => {
  const game = window.__secsim;
  game.setTime(hour);
  game.scooter.drive(null);
  if (!game.scooter.teleportTo(x, z, heading)) throw Error('Invalid scooter start');
  if (!game.scooter.getState().mounted) {
    game.teleportTo(x, z);
    game.scooter.mount();
  }
  game.setView({yaw: heading + Math.PI, pitch: .20, distance: 7});
}"""

SAMPLE = """async () => {
  const game = window.__secsim;
  const start = game.scooter.getState();
  if (!start.mounted || document.hidden) throw Error('Expected a visible, mounted ride');
  const times = [];
  let previous = await new Promise(requestAnimationFrame);
  const since = previous;
  game.scooter.drive({throttle: .85});
  try {
    await new Promise(done => {
      function record(now) {
        times.push(now - previous);
        previous = now;
        if (now - since >= 12000) done();
        else requestAnimationFrame(record);
      }
      requestAnimationFrame(record);
    });
  } finally {
    game.scooter.drive(null);
  }
  const end = game.scooter.getState(), scene = game.getState();
  return {times, travelM: Math.hypot(start.x - end.x, start.z - end.z),
          drawCalls: scene.drawCalls, triangles: scene.triangles, render: scene.render};
}"""


def main() -> None:
    """Print a JSON report for a locally served production build."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="Root URL of a running SECsim build")
    parser.add_argument("--quality", choices=["auto", "low", "medium", "high"], default="high")
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument("--screenshots", type=Path, help="Optional directory for final ride views")
    parser.add_argument(
        "--prefer-discrete",
        action="store_true",
        help="Ask Chrome for its high performance GPU on a hybrid laptop",
    )
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        switches = ["--force-high-performance-gpu"] if args.prefer_discrete else []
        if args.prefer_discrete and sys.platform == "win32":
            switches.append("--use-angle=d3d11")
        browser = playwright.chromium.launch(channel="chrome", args=switches)
        page = browser.new_page(viewport={"width": args.width, "height": args.height})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on(
            "console", lambda msg: errors.append(msg.text) if "Shader Error" in msg.text else None
        )
        page.goto(
            f"{args.url.rstrip('/')}/?intro=0&audio=0&quality={args.quality}",
            wait_until="domcontentloaded",
        )
        page.wait_for_function("!!window.__secsim?.scooter", timeout=120000)
        report = {}
        for name, x, z, heading, hour in RIDES:
            # A pedestrian or car may block a launch. Only score a moving ride.
            for attempt in range(1, 3):
                page.evaluate(PLACE, [x, z, heading, hour])
                page.wait_for_timeout(4000)
                result = page.evaluate(SAMPLE)
                result["attempts"] = attempt
                if result["travelM"] >= 4:
                    break
            else:
                raise RuntimeError(f"{name}: scooter did not travel through the scene")
            times = sorted(result.pop("times"))
            report[name] = dict(
                result,
                fps=round(len(times) * 1000 / sum(times), 1),
                p95Ms=round(times[math.ceil(len(times) * 0.95) - 1], 2),
                p99Ms=round(times[math.ceil(len(times) * 0.99) - 1], 2),
            )
            if args.screenshots:
                page.screenshot(path=args.screenshots / f"{name}.jpg", quality=88)
        browser.close()
    print(json.dumps({"viewport": [args.width, args.height], "rides": report}, indent=2))
    if errors:
        raise RuntimeError(errors)


if __name__ == "__main__":
    main()
