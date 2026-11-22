"""Join the row renders of asset_vehicles_sheet.py into one labelled contact sheet (Pillow).

Run with the project Python (no Blender):
  uv run python tools/blender/asset_vehicles_compose.py <rows folder> <sheet.png>
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

LABEL_W = 330
ROW_H = 300


def font(size: int) -> ImageFont.ImageFont:
    """A TrueType font if one is installed, else Pillow's default."""
    for name in ("arial.ttf", "DejaVuSans.ttf", "segoeui.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def compose(rows_dir: Path, out: Path) -> None:
    """Stack the line-up and one row per vehicle, each with a text column on the left."""
    rows = json.loads((rows_dir / "rows.json").read_text(encoding="utf-8"))
    big = font(26)
    small = font(18)
    tiles: list[Image.Image] = []
    lineup = rows_dir / "lineup.png"
    width = 0
    if lineup.is_file():
        image = Image.open(lineup).convert("RGB")
        tiles.append(image)
        width = image.width
    for row in rows:
        image = Image.open(rows_dir / f"row_{row['name']}.png").convert("RGB")
        image = image.resize((round(image.width * ROW_H / image.height), ROW_H))
        tile = Image.new("RGB", (LABEL_W + image.width, ROW_H), (24, 26, 30))
        tile.paste(image, (LABEL_W, 0))
        draw = ImageDraw.Draw(tile)
        tris = row["triangles"]
        size = row["size_m"]
        draw.text((16, 20), row["name"], fill=(240, 240, 240), font=big)
        lines = [
            f"lod0 {tris['lod0']} tris",
            f"lod1 {tris['lod1']} tris",
            f"lod2 {tris['lod2']} tris",
            f"{size['z']:.2f} x {size['x']:.2f} x {size['y']:.2f} m",
            "(length x width x height)",
            "figure 1.75 m",
        ]
        for i, line in enumerate(lines):
            draw.text((16, 70 + i * 32), line, fill=(200, 205, 210), font=small)
        tiles.append(tile)
        width = max(width, tile.width)
    sheet = Image.new("RGB", (width, sum(t.height for t in tiles)), (24, 26, 30))
    y = 0
    for tile in tiles:
        sheet.paste(tile, ((width - tile.width) // 2 if tile.width < width else 0, y))
        y += tile.height
    sheet.save(out, optimize=True)
    print(f"wrote {out} {sheet.size}")


if __name__ == "__main__":
    compose(Path(sys.argv[1]), Path(sys.argv[2]))
