# /// script
# requires-python = ">=3.12"
# dependencies = ["playwright"]
# ///
"""Measure presented frame intervals on Funchal scooter rides using installed Chrome.

The "walk" route rides the Monday Walk on the rental kick (W1-DEMO-SPEC row 10, TECH-WALK
section 7): from the Lido row along the route's points to the cut at 981 m, with the riders,
the herd and its bell, then stands 20 s on the barbecue stage. "walk-full" rides it at full
throttle the whole way, as a new player who never brakes, and fails unless it reaches the cut.
"""

import argparse
import json
import math
import re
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

# The Walk's baked points: the RIDE_PATH array of the game's walk/route.ts.
WALK_ROUTE_TS = Path(__file__).resolve().parents[1] / "apps" / "web" / "src" / "walk" / "route.ts"
# TECH-WALK section 7: the Walk's p95 stays on the promenade's step of the 240 Hz timer, 20.8 ms
# on Intel UHD at quality auto (measured 20.8 to 20.9; the next step is 25.0 ms), and at or
# under 16.7 ms on a discrete GPU at high.
WALK_P95_BUDGET_MS = {"integrated": 20.9, "discrete": 16.7}
WALK_STAND_S = 20
# The cut ends the Walk here (walk/route.ts CUT_AT_M), metres along.
WALK_CUT_M = 981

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


# Rides the kick along the route like a player: aims 5 m ahead, slows for bends (unless `full`:
# full throttle throughout), rings the bell at the herd, backs out of a stall. Frames count
# until the cut ends the step.
WALK_SAMPLE = """async ({points, timeoutMs, full}) => {
  const game = window.__secsim;
  const along = [0];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i];
    along.push(along[i - 1] + Math.hypot(bx - ax, bz - az));
  }
  const length = along[along.length - 1];
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function pointAt(m) {
    const d = Math.max(0, Math.min(length, m));
    let i = 0;
    while (i + 2 < points.length && along[i + 1] < d) i++;
    const u = (d - along[i]) / Math.max(along[i + 1] - along[i], 1e-9);
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    return [ax + (bx - ax) * u, az + (bz - az) * u];
  }
  const headingAt = m => {
    const [ax, az] = pointAt(m), [bx, bz] = pointAt(m + 2);
    return Math.atan2(bx - ax, bz - az);
  };
  let fixM = 0;
  function locate(x, z) {
    let best = Infinity;
    for (let i = 0; i + 1 < points.length; i++) {
      if (along[i + 1] < fixM - 20 || along[i] > fixM + 40) continue;
      const [ax, az] = points[i], [bx, bz] = points[i + 1];
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      const gap = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (gap < best) {
        best = gap;
        fixM = along[i] + t * (along[i + 1] - along[i]);
      }
    }
  }
  const start = game.scooter.getState();
  if (!start.mounted || document.hidden) throw Error('Expected a visible ride on the kick');
  const times = [];
  let maxMs = 0, worstAt = null, rang = false, reversals = 0, stallS = 0, backS = 0;
  let previous = await new Promise(requestAnimationFrame);
  const since = previous;
  try {
    await new Promise((done, fail) => {
      function record(now) {
        const interval = now - previous;
        previous = now;
        if (game.story.objective()?.id !== 'follow-rabbit') return done();
        if (now - since > timeoutMs) return fail(Error(`Walk stuck at ${fixM.toFixed(0)} m`));
        times.push(interval);
        const p = game.scooter.getState();
        if (interval > maxMs) {
          maxMs = interval;
          worstAt = [Math.round(p.x), Math.round(p.z)];
        }
        if (!p.mounted) return fail(Error(`Off the kick at ${fixM.toFixed(0)} m`));
        locate(p.x, p.z);
        rang = game.w1.monday.bell() || rang;
        let bend = 0;
        for (let k = 2; k <= 16; k += 2) {
          bend = Math.max(bend, Math.abs(wrap(headingAt(fixM + k) - headingAt(fixM))));
        }
        const limit = full ? Infinity : bend > 1.2 ? 3.5 : bend > 0.6 ? 6 : 10;
        const [tx, tz] = pointAt(fixM + 5);
        const error = wrap(Math.atan2(tx - p.x, tz - p.z) - p.heading);
        const dt = interval / 1000;
        stallS = p.speed < 0.3 && backS <= 0 ? stallS + dt : 0;
        if (stallS > 1.2) {
          stallS = 0;
          backS = 1;
          reversals++;
        }
        if (backS > 0) {
          backS -= dt;
          game.scooter.drive({throttle: -1, steer: error > 0 ? -1 : 1});
        } else {
          const steep = !full && Math.abs(error) > 1;
          const throttle = p.speed > limit + 0.5 ? -0.5 : steep ? 0.35 : 1;
          game.scooter.drive({throttle, steer: Math.max(-1, Math.min(1, -2 * error))});
        }
        requestAnimationFrame(record);
      }
      requestAnimationFrame(record);
    });
  } finally {
    game.scooter.drive(null);
  }
  const scene = game.getState();
  return {times, worstAt, rang, reversals, reachedM: Math.round(fixM),
          startEpochMs: performance.timeOrigin + since,
          endEpochMs: performance.timeOrigin + previous,
          drawCalls: scene.drawCalls, triangles: scene.triangles, render: scene.render};
}"""

# Frame intervals while the player stands, for seconds.
STAND_SAMPLE = """async (seconds) => {
  const times = [];
  let previous = await new Promise(requestAnimationFrame);
  const since = previous;
  await new Promise(done => requestAnimationFrame(function record(now) {
    times.push(now - previous);
    previous = now;
    if (now - since >= seconds * 1000) done();
    else requestAnimationFrame(record);
  }));
  if (document.hidden) throw Error('The stand finished in a hidden tab');
  const scene = window.__secsim.getState();
  return {times, drawCalls: scene.drawCalls, triangles: scene.triangles, render: scene.render};
}"""


def walk_route(source: Path = WALK_ROUTE_TS) -> list[list[float]]:
    """Return the Walk's [x, z] points, read from the RIDE_PATH array of walk/route.ts."""
    body = re.search(r"const RIDE_PATH\b[^=]*=\s*\[(.*?)\];", source.read_text("utf-8"), re.S)
    pairs = re.findall(r"\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]", body.group(1) if body else "")
    if len(pairs) < 2:
        raise ValueError(f"No RIDE_PATH points in {source}")
    return [[float(x), float(z)] for x, z in pairs]


def frame_stats(times: list[float]) -> dict:
    """Summarise frame intervals in milliseconds: count, FPS, p95, p99, max and over 16.7 ms."""
    if not times:
        raise RuntimeError("No frame was presented")
    times = sorted(times)
    over_budget = sum(t > 16.7 for t in times)
    return {
        "frames": len(times),
        "maxMs": round(times[-1], 2),
        "over16_7Ms": over_budget,
        "fps": round(len(times) * 1000 / sum(times), 1),
        "p95Ms": round(times[math.ceil(len(times) * 0.95) - 1], 2),
        "p99Ms": round(times[math.ceil(len(times) * 0.99) - 1], 2),
        "overBudgetPct": round(100 * over_budget / len(times), 1),
    }


def walk_budget(gpu: str, override: float | None = None) -> float | None:
    """The Walk's p95 budget in milliseconds for this GPU class, or None without one."""
    return override if override is not None else WALK_P95_BUDGET_MS.get(gpu)


def measure_walk(
    page: Page,
    url: str,
    query: str,
    budget: float | None,
    screenshots: Path | None,
    full: bool = False,
) -> dict:
    """Ride the Walk from the Lido row to the cut, then stand on the stage; report both.

    With `full` the kick rides at full throttle the whole way and only the ride is reported.
    """
    page.goto(f"{url}/?{query}&howto=0&step=rent-kick", wait_until="domcontentloaded")
    page.wait_for_function(
        "window.__secsim?.story?.objective()?.id === 'rent-kick'", timeout=180000
    )
    page.wait_for_timeout(4000)
    if not page.evaluate("window.__secsim.w1.monday.unlock()"):
        raise RuntimeError("walk: the kick did not unlock at the row")
    page.wait_for_function(
        "window.__secsim.story.objective()?.id === 'follow-rabbit'"
        " && window.__secsim.scooter.getState().mounted",
        timeout=20000,
    )
    # The crew mounts its kicks and the near city settles.
    page.wait_for_timeout(3000)
    sample = {"points": walk_route(), "timeoutMs": 240000, "full": full}
    result = page.evaluate(WALK_SAMPLE, sample)
    walk = dict(result, **frame_stats(result.pop("times")))
    if full:
        # The step ends at the cut (981 m); a stall fails above with "Walk stuck".
        if result["reachedM"] < WALK_CUT_M:
            raise RuntimeError(f"walk-full: ended at {result['reachedM']} m")
        return {"walk-full": walk}
    walk["p95BudgetMs"] = budget
    walk["withinBudget"] = None if budget is None else walk["p95Ms"] <= budget
    report = {"walk": walk}
    if screenshots:
        page.screenshot(path=screenshots / "walk-cut.jpg", quality=88)
    # The cut, then the stage at 17:30: the step after the Walk's beat.
    page.wait_for_function(
        "!['follow-rabbit', null, undefined].includes(window.__secsim.story.objective()?.id)",
        timeout=30000,
    )
    page.wait_for_timeout(3000)
    stand = page.evaluate(STAND_SAMPLE, WALK_STAND_S)
    stand["step"] = page.evaluate("window.__secsim.story.objective()?.id ?? null")
    report["walk-stage"] = dict(stand, **frame_stats(stand.pop("times")))
    if screenshots:
        page.screenshot(path=screenshots / "walk-stage.jpg", quality=88)
    return report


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
    parser.add_argument(
        "--routes",
        default="",
        help="Comma-separated rides (promenade, centre, arriaga, evening, walk); default all",
    )
    parser.add_argument(
        "--walk-budget-ms",
        type=float,
        help="The walk's p95 budget instead of the one for the GPU class",
    )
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
    routes = {name.strip() for name in args.routes.split(",") if name.strip()}
    known = {ride[0] for ride in RIDES} | {"walk", "walk-full"}
    if routes - known:
        parser.error(f"--routes: unknown {', '.join(sorted(routes - known))}")
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        switches = ["--disable-sync"]
        if args.prefer_discrete:
            switches.append("--force-high-performance-gpu")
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
        rides = [ride for ride in RIDES if not routes or ride[0] in routes]
        itinerary = [(ride, "") for ride in rides]
        if args.return_pass:
            itinerary.extend((ride, "-repeat") for ride in reversed(rides))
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
            run_name = name + suffix
            report[run_name] = dict(result, **frame_stats(result.pop("times")))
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
        if not routes or "walk" in routes:
            query = f"intro=0&audio=0&quality={args.quality}{scale_query}"
            budget = walk_budget(render["gpu"], args.walk_budget_ms)
            report.update(measure_walk(page, args.url.rstrip("/"), query, budget, args.screenshots))
        if "walk-full" in routes:
            query = f"intro=0&audio=0&quality={args.quality}{scale_query}"
            ride = measure_walk(page, args.url.rstrip("/"), query, None, None, full=True)
            report.update(ride)
        browser.close()
    print(json.dumps(output, indent=2))
    if errors:
        raise RuntimeError(errors)


if __name__ == "__main__":
    main()
