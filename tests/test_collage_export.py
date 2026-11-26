"""The committed game-island heightfield (data/collage_height.png, issue #6)."""

import hashlib
import json
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from tools.bake.collage import export

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
BAKED = ROOT / "apps" / "web" / "public" / "world-collage"


def committed() -> tuple[np.ndarray, dict]:
    meta = json.loads((DATA / export.META).read_text(encoding="utf-8"))
    return np.array(Image.open(DATA / export.PNG)), meta


def test_png_matches_its_meta() -> None:
    codes, meta = committed()
    assert codes.dtype == np.uint16
    assert codes.shape == (meta["grid"]["rows"], meta["grid"]["cols"]) == (609, 1281)
    assert meta["grid"]["cell_m"] == 25.0
    assert meta["layout"] == "v5"
    digest = hashlib.sha256(codes.astype("<u2").tobytes()).hexdigest()
    assert digest == meta["sha256_codes_le"]


def test_island_figures() -> None:
    codes, meta = committed()
    assert export.land_km2(codes, meta, None) == pytest.approx(174.2, abs=0.1)
    cores = [p["core_rect_m"] for p in meta["patches"]]
    assert export.land_km2(codes, meta, cores) == pytest.approx(57.7, abs=0.1)
    assert export.heights_of(codes, meta).max() == pytest.approx(1861.3, abs=0.05)


def test_attribution_and_frame_note() -> None:
    _, meta = committed()
    assert "© OpenStreetMap contributors" in meta["attribution"]
    assert "U.S. Geological Survey" in meta["attribution"]
    assert any("only inside a core" in note for note in meta["notes"])
    assert len(meta["patches"]) == 15


@pytest.mark.skipif(not (BAKED / "height.u16").exists(), reason="collage not baked")
def test_codes_equal_the_bake(tmp_path: Path) -> None:
    codes, meta = committed()
    baked, _ = export.read_codes(BAKED)
    assert np.array_equal(codes, baked)
    fresh = export.export(BAKED, tmp_path)
    assert fresh["sha256_codes_le"] == meta["sha256_codes_le"]
