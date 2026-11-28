# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy", "opencv-python-headless", "pillow"]
# ///
"""Export Street fallback figures from the registered illustrations and retouched alpha mattes."""

from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCES = ROOT / "design/assets/cast/street"
MATTES = Path(__file__).with_name("street_mattes")
OUT = ROOT / "apps/web/src/npc/cutouts"


def export_cutout(matte_path: Path) -> None:
    """Keep the reference colours and the transparent edge painted for this character."""
    with Image.open(SOURCES / f"{matte_path.stem}.webp") as source:
        rgb = np.asarray(source.convert("RGB"))
    with Image.open(matte_path) as source:
        matte = source.convert("L")
    if rgb.shape[:2] != (matte.height, matte.width):
        raise ValueError(f"Reference dimensions changed for {matte_path.stem}")

    if matte_path.stem == "gigi":
        # The registry's cream caption crosses the dark shoe at the bottom of the illustration.
        y = np.arange(matte.height)[:, None]
        strip = (y > matte.height * 0.873) & (y < matte.height * 0.897)
        lettering = np.uint8(strip & (rgb.min(axis=2) > 110) & (np.asarray(matte) > 0)) * 255
        stroke = cv2.dilate(lettering, np.ones((3, 3), np.uint8))
        rgb = cv2.inpaint(rgb, stroke, 3, cv2.INPAINT_TELEA)

    image = Image.fromarray(rgb)
    image.putalpha(matte)
    image = image.crop(matte.getbbox())
    image.thumbnail((400, 480), Image.Resampling.LANCZOS)
    image.save(OUT / f"{matte_path.stem}.webp", quality=92, method=6)


if __name__ == "__main__":
    for path in sorted(MATTES.glob("*.png")):
        export_cutout(path)
