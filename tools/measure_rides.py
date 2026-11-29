# /// script
# requires-python = ">=3.12"
# dependencies = ["playwright"]
# ///
"""Measure presented frame intervals on Funchal scooter rides using installed Chrome."""

import argparse
import json
import math
import sys
from itertools import pairwise
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

# Authored road coordinates, vehicle heading (radians), and local hour.
RIDES = (
    ("promenade", 520, 1119.85, -1.343, 17),
    ("centre", 658.95, 734.94, 0.6204, 13),  # Rua 5 de Outubro, towards the waterfront.
    ("arriaga", 304, 1078.6, 2.025, 17),
    ("evening", 520, 1119.85, -1.343, 19),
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

SAMPLE = """async (trackRoad) => {
  const game = window.__secsim;
  const start = game.scooter.getState();
  if (!start.mounted || document.hidden) throw Error('Expected a visible, mounted ride');
  const times = [];
  const trace = [];
  let maxMs = 0;
  let worstAt = null;
  let previous = await new Promise(requestAnimationFrame);
  const since = previous;
  let lastSample = since;
  // This westbound carriageway is monotone in x. Aim along the same lane through its bends.
  const promenade = Array.isArray(trackRoad) ? trackRoad : null;
  let segment = 0;
  if (trackRoad) trace.push([start.x, start.z]);
  game.scooter.drive({throttle: .85});
  try {
    await new Promise(done => {
      function record(now) {
        const interval = now - previous;
        times.push(interval);
        if (interval > maxMs) {
          maxMs = interval;
          const {x, z} = game.scooter.getState();
          worstAt = [Math.round(x), Math.round(z)];
        }
        previous = now;
        if (trackRoad && now - lastSample >= 200) {
          const p = game.scooter.getState();
          trace.push([p.x, p.z]);
          if (promenade && p.x < 401) {
            const aimX = p.x - 10;
            while (segment + 2 < promenade.length && promenade[segment + 1][0] > aimX) segment++;
            const [ax, az] = promenade[segment], [bx, bz] = promenade[segment + 1];
            const aimZ = az + (bz - az) * (aimX - ax) / (bx - ax) + 1;
            const error = p.heading - Math.atan2(aimX - p.x, aimZ - p.z);
            const correction = 1.5 * Math.atan2(Math.sin(error), Math.cos(error));
            const steer = Math.max(-1, Math.min(1, correction));
            game.scooter.drive({throttle: .85, steer});
          }
          lastSample = now;
        }
        if (now - since >= 12000) done();
        else requestAnimationFrame(record);
      }
      requestAnimationFrame(record);
    });
  } finally {
    game.scooter.drive(null);
  }
  const end = game.scooter.getState(), scene = game.getState();
  if (trackRoad) trace.push([end.x, end.z]);
  return {times, trace, worstAt, startEpochMs: performance.timeOrigin + since,
          endEpochMs: performance.timeOrigin + previous, endSpeedMps: end.speed,
          travelM: Math.hypot(start.x - end.x, start.z - end.z),
          drawCalls: scene.drawCalls, triangles: scene.triangles, render: scene.render};
}"""


def road_clearance(trace: list[list[float]], roads: list[dict]) -> float:
    """Return the smallest sampled clearance inside the mapped carriageway in metres."""
    segments = [
        (a, b, road["width_m"] / 2) for road in roads for a, b in pairwise(road["points"]) if a != b
    ]
    if not segments:
        raise ValueError("Missing ride carriageway in world/roads.json")
    minimum = math.inf
    for x, z in trace:
        clearance = -math.inf
        for (ax, az), (bx, bz), radius in segments:
            dx, dz = bx - ax, bz - az
            t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
            clearance = max(clearance, radius - math.hypot(x - ax - t * dx, z - az - t * dz))
        minimum = min(minimum, clearance)
    return minimum


def measure_coast(page: Page, screenshots: Path | None) -> list[dict]:
    """Fly a deck-height camera east for forty seconds and report each ten-second leg."""
    # Eye X/Z and target X/Z. The last target is the sea face of Forte de São Tiago.
    path = [
        [300, 1815, 86, 1680],
        [535, 1665, 475, 1150],
        [845, 1470, 810, 1110],
        [1190, 1360, 1140, 1120],
        [1550, 1270, 1540, 1155],
    ]
    intervals = page.evaluate(
        """async path => {
          const game = window.__secsim;
          function place([x,z,lookX,lookZ]) {
            game.photo({x,y:8,z,lookX,lookY:7,lookZ,fov:54});
          }
          game.scooter.drive(null);
          game.hideHud(true);
          game.setTime(16);
          place(path[0]);
          await new Promise(resolve => setTimeout(resolve, 1600));
          const legs = path.slice(1).map(() => ({ times: [], maxMs: 0 }));
          let last = await new Promise(requestAnimationFrame);
          const start = last;
          await new Promise(done => requestAnimationFrame(function frame(now) {
            const progress = (now - start) / 10000;
            const leg = Math.min(legs.length - 1, Math.floor(progress));
            const u = Math.min(1, progress - leg);
            const pose = path[leg].map((v,i) => v + u * (path[leg+1][i] - v));
            place(pose);
            const dt = now - last;
            const sample = legs[leg];
            sample.times.push(dt);
            if (dt > sample.maxMs) {
              sample.maxMs = dt;
              sample.worstAt = pose.slice(0, 2).map(Math.round);
            }
            last = now;
            if (progress >= legs.length) done();
            else requestAnimationFrame(frame);
          }));
          if (document.hidden) throw Error('Offshore route finished in a hidden tab');
          return legs;
        }""",
        path,
    )
    if screenshots:
        page.screenshot(path=screenshots / "coast-sao-tiago.jpg", quality=88)
    report = []
    for i, leg in enumerate(intervals):
        times = leg["times"]
        if not times:
            raise RuntimeError(f"No frame was presented during offshore leg {i + 1}")
        times.sort()
        report.append(
            {
                "from": path[i][:2],
                "to": path[i + 1][:2],
                "frames": len(times),
                "fps": round(1000 * len(times) / sum(times), 1),
                "p95Ms": round(times[math.ceil(0.95 * len(times)) - 1], 2),
                "p99Ms": round(times[math.ceil(0.99 * len(times)) - 1], 2),
                "maxMs": round(times[-1], 2),
                "worstAt": leg["worstAt"],
                "over16_7Ms": sum(t > 16.7 for t in times),
            }
        )
    return report


def main() -> None:
    """Print a JSON report for a locally served production build."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="Root URL of a running SECsim build")
    parser.add_argument("--quality", choices=["auto", "low", "medium", "high"], default="high")
    parser.add_argument("--scale", type=float, help="Fixed scene render scale, from 0.5 to 1")
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument(
        "--include-coast", action="store_true", help="Follow the rides with a moving offshore view"
    )
    parser.add_argument(
        "--return-pass",
        action="store_true",
        help="Repeat the four rides in reverse order in the same session",
    )
    parser.add_argument("--screenshots", type=Path, help="Optional directory for final ride views")
    adapter = parser.add_mutually_exclusive_group()
    adapter.add_argument(
        "--prefer-discrete",
        action="store_true",
        help="Ask Chrome for its high performance GPU on a hybrid laptop",
    )
    adapter.add_argument("--adapter-luid", help="Windows GPU LUID from chrome://gpu, HIGH,LOW")
    parser.add_argument(
        "--expect-gpu",
        choices=["integrated", "discrete", "software", "unknown"],
        help="Abort before measuring if the game's active WebGL adapter has a different class",
    )
    args = parser.parse_args()
    if args.adapter_luid is not None:
        words = args.adapter_luid.split(",")
        if (
            sys.platform != "win32"
            or len(words) != 2
            or not all(word.isascii() and word.isdecimal() for word in words)
        ):
            parser.error("--adapter-luid requires Windows and two comma-separated decimal words")
    if args.scale is not None and (args.quality == "auto" or not 0.5 <= args.scale <= 1):
        parser.error("--scale requires a fixed quality tier and a value from 0.5 to 1")
    scale_query = "" if args.scale is None else f"&scale={args.scale}"
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        switches = ["--force-high-performance-gpu"] if args.prefer_discrete else []
        if args.adapter_luid:
            switches.append(f"--use-adapter-luid={args.adapter_luid}")
        if (args.prefer_discrete or args.adapter_luid) and sys.platform == "win32":
            switches.append("--use-angle=d3d11")
        browser = playwright.chromium.launch(channel="chrome", args=switches)
        page = browser.new_page(viewport={"width": args.width, "height": args.height})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on(
            "console", lambda msg: errors.append(msg.text) if "Shader Error" in msg.text else None
        )
        page.goto(
            f"{args.url.rstrip('/')}/?intro=0&audio=0&quality={args.quality}{scale_query}",
            wait_until="domcontentloaded",
        )
        page.wait_for_function("!!window.__secsim?.scooter", timeout=120000)
        render = page.evaluate("window.__secsim.getState().render")
        if args.expect_gpu and render["gpu"] != args.expect_gpu:
            raise RuntimeError(
                f"Expected {args.expect_gpu} GPU, got {render['gpu']} ({render['gpuName']})"
            )
        roads = page.request.get(f"{args.url.rstrip('/')}/world/roads.json").json()["roads"]
        promenade = [
            r for r in roads if r["id"] in {"w167023049", "w316457938", "w166623131", "w166623137"}
        ]
        promenade_path = sorted(
            {tuple(p) for road in promenade for p in road["points"]}, reverse=True
        )
        mapped_routes = {
            "promenade": promenade,
            "evening": promenade,
            "centre": [
                r for r in roads if r.get("name") == "Rua 5 de Outubro" and r["kind"] == "secondary"
            ],
            "arriaga": [r for r in roads if r["id"] == "w54753782"],
        }
        report = {}
        itinerary = [(ride, "") for ride in RIDES]
        if args.return_pass:
            itinerary.extend((ride, "-repeat") for ride in reversed(RIDES))
        for (name, x, z, heading, hour), suffix in itinerary:
            # A pedestrian or car may block a launch. Only score a moving ride.
            carriageway = mapped_routes.get(name)
            for attempt in range(1, 3):
                page.evaluate(PLACE, [x, z, heading, hour])
                page.wait_for_timeout(4000)
                result = page.evaluate(
                    SAMPLE, promenade_path if carriageway is promenade else carriageway is not None
                )
                trace = result.pop("trace")
                result["attempts"] = attempt
                if carriageway is not None:
                    clearance = road_clearance(trace, carriageway)
                    result["minRoadClearanceM"] = round(clearance, 2)
                    if clearance < 0:
                        continue
                if name == "arriaga" and result["endSpeedMps"] < 1:
                    continue
                if result["travelM"] >= (100 if carriageway is promenade else 4):
                    break
            else:
                detail = (
                    f"{result['travelM']:.1f} m travelled, "
                    f"ending at {result['endSpeedMps']:.1f} m/s"
                )
                if carriageway is not None:
                    detail += f", {result['minRoadClearanceM']} m road clearance"
                raise RuntimeError(f"{name}: no valid ride after {attempt} attempts ({detail})")
            times = sorted(result.pop("times"))
            over_budget = sum(t > 16.7 for t in times)
            run_name = name + suffix
            report[run_name] = dict(
                result,
                frames=len(times),
                maxMs=round(times[-1], 2),
                over16_7Ms=over_budget,
                fps=round(len(times) * 1000 / sum(times), 1),
                p95Ms=round(times[math.ceil(len(times) * 0.95) - 1], 2),
                p99Ms=round(times[math.ceil(len(times) * 0.99) - 1], 2),
                overBudgetPct=round(100 * over_budget / len(times), 1),
            )
            if args.screenshots:
                page.screenshot(path=args.screenshots / f"{run_name}.jpg", quality=88)
        output = {
            "viewport": [args.width, args.height],
            "gpu": render["gpu"],
            "gpuName": render["gpuName"],
            "rides": report,
        }
        if args.include_coast:
            output["coast"] = measure_coast(page, args.screenshots)
        browser.close()
    print(json.dumps(output, indent=2))
    if errors:
        raise RuntimeError(errors)


if __name__ == "__main__":
    main()
