"""Geometric QA for the balloon maps: text bounding boxes, overlaps, off-canvas runs.

Checking a layout by eye does not scale and does not catch a 5 px collision. This reads the
real bboxes out of the live matplotlib renderer, intersects them pairwise, and checks that
nothing runs past the canvas edge. Run it after any change to the map scripts:

    python3 tools/balloon-maps/qa-layout.py map-launch-sites
    python3 tools/balloon-maps/qa-layout.py map-hop-reach

It imports the map module, which renders and writes the PNG, then audits what was drawn.
Exit status is non-zero when a defect is found, so it can gate a build.
"""
import importlib
import itertools
import sys
from pathlib import Path

import matplotlib
import matplotlib.pyplot as plt


def audit(modname: str) -> int:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    importlib.import_module(modname)
    fig = plt.gcf()
    fig.canvas.draw()
    renderer = fig.canvas.get_renderer()
    width, height = fig.canvas.get_width_height()

    texts = []
    for text in fig.findobj(matplotlib.text.Text):
        content = text.get_text().strip()
        if not content:
            continue
        bbox = text.get_window_extent(renderer=renderer)
        if bbox.width <= 0 or bbox.height <= 0:
            continue
        texts.append((content, bbox))

    print(f"--- {modname}: {len(texts)} text objects on {width}x{height} canvas")
    defects = 0
    for content, bbox in texts:
        if (
            bbox.x0 < -1
            or bbox.y0 < -1
            or bbox.x1 > width + 1
            or bbox.y1 > height + 1
        ):
            print(
                f"  OFF-CANVAS  {content!r:<52} "
                f"x[{bbox.x0:6.0f},{bbox.x1:6.0f}] y[{bbox.y0:6.0f},{bbox.y1:6.0f}]"
            )
            defects += 1
    for (a_text, a_box), (b_text, b_box) in itertools.combinations(texts, 2):
        overlap_x = min(a_box.x1, b_box.x1) - max(a_box.x0, b_box.x0)
        overlap_y = min(a_box.y1, b_box.y1) - max(a_box.y0, b_box.y0)
        if overlap_x > 1 and overlap_y > 1:
            print(f"  OVERLAP     {a_text!r} x {b_text!r}  by {overlap_x:.0f}x{overlap_y:.0f} px")
            defects += 1
    print(f"  -> {defects} layout defects")
    plt.close(fig)
    return defects


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: qa-layout.py <map-module-name>")
    raise SystemExit(1 if audit(sys.argv[1]) else 0)
