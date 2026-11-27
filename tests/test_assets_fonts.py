"""Offline tests for the UI font manifest: licences, pinned sources, subset range, credits."""

import copy
import io
import re
from pathlib import Path

import pytest

from tools.assets import credits, fonts

FONTS_TS = Path(__file__).resolve().parents[1] / "apps/web/src/fonts.ts"


def face(index: int = 0) -> dict:
    """A committed font entry, as a fresh copy."""
    return copy.deepcopy(fonts.load_fonts()[index])


def test_committed_manifest_is_valid_and_pinned() -> None:
    """Two open-licence faces, each with one woff2 and its licence text, all pinned."""
    entries = fonts.load_fonts()
    assert fonts.validate_fonts(entries) == []
    assert [entry["family"] for entry in entries] == ["Inter", "Chakra Petch"]
    assert {entry["license"] for entry in entries} <= fonts.OPEN_LICENSES


def test_only_open_licences() -> None:
    """A font without SIL OFL 1.1 or Apache 2.0 is refused."""
    entry = face()
    entry["license"] = "proprietary"
    assert any("licence" in error for error in fonts.validate_fonts([entry]))


def test_sources_come_from_a_pinned_google_fonts_commit() -> None:
    """A branch name instead of a commit, or another host, is refused."""
    entry = face()
    entry["source_url"] = entry["source_url"].replace(
        "5026800714d07231937d92eb4cceabf06e05d74e", "main"
    )
    assert any("source_url" in error for error in fonts.validate_fonts([entry]))
    entry = face()
    entry["license_source_url"] = "https://example.invalid/OFL.txt"
    assert any("license_source_url" in error for error in fonts.validate_fonts([entry]))


def test_outputs_stay_in_the_font_folder() -> None:
    """Files land under public/assets/fonts: one woff2, one licence text, no duplicates."""
    entry = face()
    entry["outputs"][0]["path"] = "apps/web/public/fonts/inter.woff2"
    assert any("bad output path" in error for error in fonts.validate_fonts([entry]))
    entry = face()
    entry["outputs"].pop()
    assert any("licence text" in error for error in fonts.validate_fonts([entry]))
    entries = [face(0), face(0)]
    assert any("duplicate" in error for error in fonts.validate_fonts(entries))


def test_unpinned_outputs_pass_only_while_pinning() -> None:
    """Missing sizes and sums are errors, except for the --pin run that writes them."""
    entry = face()
    entry["outputs"][0]["bytes"] = 0
    entry["outputs"][0]["sha256"] = ""
    assert any("not pinned" in error for error in fonts.validate_fonts([entry]))
    assert fonts.validate_fonts([entry], pinned=False) == []


def test_bad_axes_are_refused() -> None:
    """An axis span is two numbers, low to high, with a four-letter tag."""
    entry = face()
    entry["axes"] = {"wght": [800, 400]}
    assert any("bad axis" in error for error in fonts.validate_fonts([entry]))
    entry["axes"] = {"weight": [400, 800]}
    assert any("bad axis" in error for error in fonts.validate_fonts([entry]))


def test_unicode_range_covers_what_the_game_writes() -> None:
    """German and Portuguese letters, the times sign, the middle dot, dashes, euro, bitcoin."""
    points = set(fonts.parse_unicode_range(fonts.UNICODE_RANGE))
    for char in "äöüÄÖÜß×·–—…€₿ãõçÉ«»“”‘’→←°©":
        assert ord(char) in points, char
    assert ord("A") in points and ord("~") in points
    assert 0x0400 not in points  # no Cyrillic: Mapsky's Russian words are written in Latin


def test_parse_unicode_range_rejects_garbage() -> None:
    """Only U+XXXX and U+XXXX-YYYY parts, low to high."""
    assert fonts.parse_unicode_range("U+0041, U+0061-0063") == [0x41, 0x61, 0x62, 0x63]
    with pytest.raises(ValueError):
        fonts.parse_unicode_range("U+0063-0061")
    with pytest.raises(ValueError):
        fonts.parse_unicode_range("latin")


def test_client_uses_the_same_unicode_range_and_files() -> None:
    """apps/web/src/fonts.ts declares the pipeline's range and the pinned woff2 files."""
    source = FONTS_TS.read_text(encoding="utf-8")
    declared = re.search(r"UNICODE_RANGE =\s*'([^']+)'", source)
    assert declared and declared.group(1) == fonts.UNICODE_RANGE
    for entry in fonts.load_fonts():
        woff2 = next(o["path"] for o in entry["outputs"] if o["path"].endswith(".woff2"))
        assert woff2.removeprefix("apps/web/public/") in source
        assert f"family: '{entry['family']}'" in source


def test_credits_name_each_font_with_its_licence() -> None:
    """Each face is credited with author, SIL OFL 1.1 and the axis ranges it ships."""
    entries = credits.font_entries(fonts.load_fonts())
    assert [entry["title"] for entry in entries] == ["Inter 4.001", "Chakra Petch 1.000 Bold"]
    assert all(entry["kind"] == "font" and entry["license"] == "SIL OFL 1.1" for entry in entries)
    assert "wght 400 to 800" in entries[0]["changes"]
    assert "static weight" in entries[1]["changes"]
    committed = credits.json.loads(credits.OUTPUT.read_text(encoding="utf-8"))
    assert [a for a in committed["assets"] if a["kind"] == "font"] == entries


def test_subset_keeps_tabular_figures_and_the_range() -> None:
    """The cut font keeps tnum and the umlauts; runs only where a source font is installed."""
    pytest.importorskip("fontTools")
    from fontTools.ttLib import TTFont

    entry = face()
    source = fonts.ROOT / entry["source_path"]
    if not fonts.matches(source, entry["source_bytes"], entry["source_sha256"]):
        pytest.skip("source font not fetched (uv run python -m tools.assets.fonts --fetch)")
    data = fonts.subset_font(source.read_bytes(), {"wght": [400, 400]}, [0x41, 0xE4, 0xD7, 0x31])
    font = TTFont(io.BytesIO(data))
    assert font.flavor == "woff2"
    assert {0x41, 0xE4, 0xD7, 0x31} <= set(font.getBestCmap())
    features = {rec.FeatureTag for rec in font["GSUB"].table.FeatureList.FeatureRecord}
    assert "tnum" in features
