"""Join the contact sheet cells of asset_cowork_sheet.py into one captioned image (PIL).

Run: uv run python tools/blender/asset_cowork_sheet_compose.py <cells-folder> <out.png> [columns]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CAPTION_H = 78
BACKGROUND = (246, 245, 242)
INK = (28, 28, 30)
MUTED = (96, 96, 100)


def caption(row: dict) -> tuple[str, str, str]:
    """Three caption lines: name, triangles and size, texture and bytes."""
    size = row["size_m"]
    tris = row["triangles"]
    kb = sum(row["bytes"].values()) / 1024
    first = f"{row['name']}  ({row['license']}, {row['author']})"
    second = (
        f"LOD0 {tris['lod0']} / LOD1 {tris['lod1']} tris, "
        f"{size['x']:.2f} x {size['y']:.2f} x {size['z']:.2f} m"
    )
    third = f"{row['texture_px']} px, {kb:.0f} KB all files, beside a {row['reference']}"
    return first, second, third


def main() -> int:
    """Compose the sheet: title, overview, then the cells in a grid with captions."""
    cells = Path(sys.argv[1])
    out = Path(sys.argv[2])
    columns = int(sys.argv[3]) if len(sys.argv) > 3 else 4
    rows = json.loads((cells / "cells.json").read_text(encoding="utf-8"))
    images = [Image.open(cells / f"{row['name']}.png").convert("RGB") for row in rows]
    cell_w, cell_h = images[0].size
    overview = Image.open(cells / "_overview.png").convert("RGB")
    scale = cell_w * columns / overview.width
    overview = overview.resize((cell_w * columns, int(overview.height * scale)))
    grid_rows = (len(rows) + columns - 1) // columns
    title_h = 70
    height = title_h + overview.height + grid_rows * (cell_h + CAPTION_H)
    sheet = Image.new("RGB", (cell_w * columns, height), BACKGROUND)
    draw = ImageDraw.Draw(sheet)
    big = ImageFont.load_default(size=30)
    small = ImageFont.load_default(size=17)
    draw.text(
        (16, 12), "cowork-tech: all models, LOD0 left and LOD1 right, daylight", font=big, fill=INK
    )
    draw.text(
        (16, 46),
        "Overview at true scale with a 1.75 m figure; small items beside a 0.1 m cube.",
        font=small,
        fill=MUTED,
    )
    sheet.paste(overview, (0, title_h))
    top = title_h + overview.height
    for i, (row, image) in enumerate(zip(rows, images, strict=True)):
        x = (i % columns) * cell_w
        y = top + (i // columns) * (cell_h + CAPTION_H)
        sheet.paste(image, (x, y))
        first, second, third = caption(row)
        detail = ImageFont.load_default(size=14)
        draw.text((x + 10, y + cell_h + 6), first, font=small, fill=INK)
        draw.text((x + 10, y + cell_h + 30), second, font=detail, fill=MUTED)
        draw.text((x + 10, y + cell_h + 50), third, font=detail, fill=MUTED)
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, optimize=True)
    print(out, sheet.size)
    return 0


if __name__ == "__main__":
    sys.exit(main())
