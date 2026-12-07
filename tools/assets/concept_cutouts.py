"""Cut world cutouts from approved A-pose concepts on white (batch 1c style, assets-incoming/2d).

The concept master stays in the gitignored delivery folder and is only read. The white ground
is whatever near-white touches the picture border; a light shirt inside the ink outline stays.
The edge is feathered by its distance from white and un-mixed from the white ground, so no
pale fringe shows over the world. The cutout is cropped to the figure, feet at the bottom,
and saved like the Street cutouts (at most 400x480, WebP) for npc/castIllustration.ts.

    uv run python -m tools.assets.concept_cutouts                 cut every concept
    uv run python -m tools.assets.concept_cutouts --from DIR      read the masters elsewhere
"""

import argparse
import logging
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

log = logging.getLogger("assets")

ROOT = Path(__file__).resolve().parents[2]
INCOMING = ROOT / "assets-incoming" / "2d"
OUT = ROOT / "apps/web/src/npc/cutouts"
# Cutout id (castIllustration) -> approved A-pose master below assets-incoming/2d.
CONCEPTS: dict[str, str] = {
    # Ze Espetada, the barbecue chef: v2 approved by Felix on 2026-12-01 (VERDICTS-b3.md).
    "ze": "b3-ze/b3-ze-apose-v2.png",
}
# Distance from white (0-255, largest channel gap) below which a border-connected pixel is
# ground, and above which an edge pixel is fully opaque.
GROUND = 14
SOLID = 60
BOX = (400, 480)


def matte(rgb: np.ndarray) -> np.ndarray:
    """Alpha 0-1 for a figure on white: border-connected near-white is ground, edges feather."""
    gap = 255 - rgb.astype(np.int16).min(axis=2)
    # Flood the near-white from a one-pixel white frame, so every border-touching patch is ground
    # and white enclosed by the ink outline (a light shirt) stays figure.
    near = np.pad(np.where(gap < GROUND, 255, 0).astype(np.uint8), 1, constant_values=255)
    flood = Image.fromarray(near).copy()  # fromarray may share a read-only buffer
    ImageDraw.floodfill(flood, (0, 0), 128)
    ground_img = flood.point(lambda v: 255 if v == 128 else 0).crop(
        (1, 1, flood.width - 1, flood.height - 1)
    )
    ground = np.asarray(ground_img) > 0
    # Feather only a thin ring along the ground: inside it, alpha follows the distance from white.
    ring = ~ground & (np.asarray(ground_img.filter(ImageFilter.MaxFilter(5))) > 0)
    alpha = (~ground).astype(np.float32)
    alpha[ring] = np.clip((gap[ring] - GROUND) / (SOLID - GROUND), 0, 1)
    return alpha


def unmix_white(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Remove the white ground mixed into semi-transparent edge pixels."""
    a = np.maximum(alpha, 1 / 255)[..., None]
    clean = (rgb.astype(np.float32) - (1 - a) * 255) / a
    return np.clip(np.where(alpha[..., None] > 0, clean, rgb), 0, 255).astype(np.uint8)


def cut_concept(master: Image.Image) -> Image.Image:
    """Return the cutout of one concept: RGBA, cropped to the figure, at most BOX."""
    rgb = np.asarray(master.convert("RGB"))
    alpha = matte(rgb)
    image = Image.fromarray(unmix_white(rgb, alpha))
    image.putalpha(Image.fromarray(np.round(alpha * 255).astype(np.uint8)))
    box = image.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if box is None:
        raise ValueError("no figure found on the white ground")
    image = image.crop(box)
    image.thumbnail(BOX, Image.Resampling.LANCZOS)
    return image


def main(argv: list[str] | None = None) -> int:
    """Cut every concept of CONCEPTS into apps/web/src/npc/cutouts."""
    parser = argparse.ArgumentParser(prog="tools.assets.concept_cutouts", description=__doc__)
    parser.add_argument("--from", dest="incoming", type=Path, default=INCOMING)
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    for name, source in CONCEPTS.items():
        with Image.open(args.incoming / source) as master:
            cutout = cut_concept(master)
        target = OUT / f"{name}.webp"
        cutout.save(target, quality=92, method=6)
        log.info("%s %dx%d from %s", target.name, cutout.width, cutout.height, source)
    return 0


if __name__ == "__main__":
    sys.exit(main())
