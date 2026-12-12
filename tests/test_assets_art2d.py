"""Offline tests for the 2D art pipeline: manifest, WebP conversion with exact alpha, pins."""

import io
import random
from pathlib import Path

import pytest
from PIL import Image, ImageDraw, ImageFilter

from tools.assets import art2d


def master_png(size: tuple[int, int] = (32, 24)) -> bytes:
    """A tiny RGBA master: transparent corners, a soft edge, an opaque orange centre."""
    image = Image.new("RGBA", size, (0, 0, 0, 0))
    w, h = size
    for x in range(2, w - 2):
        for y in range(2, h - 2):
            edge = x in (2, w - 3) or y in (2, h - 3)
            image.putpixel((x, y), (247, 147, 26, 128 if edge else 255))
    buffer = io.BytesIO()
    image.save(buffer, "PNG")
    return buffer.getvalue()


def row(**over: object) -> dict:
    """An unpinned manifest row for the order b9-test."""
    base = {
        "asset": "test-thing",
        "title": "Test thing",
        "batch": 9,
        "order": "b9-test",
        "source": "b9-test/b9-test.png",
        "path": "art2d/test/thing.webp",
        "width": 32,
        "height": 24,
        "quality": 88,
        "alpha": True,
        "origin": "test",
        "license": "own art of the SECsim project",
        "source_sha256": "",
        "bytes": 0,
        "sha256": "",
    }
    return base | over


def stage(tmp_path: Path, data: bytes) -> Path:
    """Put a master into a delivery folder and return that folder."""
    folder = tmp_path / "incoming" / "b9-test"
    folder.mkdir(parents=True)
    (folder / "b9-test.png").write_bytes(data)
    return folder.parent


def test_repo_manifest_is_pinned_and_skips_the_returned_files() -> None:
    entries = art2d.load_art()
    assert art2d.validate_art(entries) == []
    # Batch 5: the rabbit's two cutouts; batch 6: four day cards, the kick rental plate and
    # the tunnel still; batches 8 and 9: the coffee vendor; batch 10: Gigi's kick-off slides.
    assert len(entries) == 36 + 84 + 84 + 65 + 2 + 6 + 1 + 2 + 10
    orders = {entry["order"] for entry in entries}
    assert "b1-to-portrait" not in orders
    # The Ze sheet and A-pose are reference only; the parrot ships as an icon, not a picture.
    assert not {"b3-ze", "b3-ic-parrot"} & orders
    assert all(entry["path"].startswith("art2d/") for entry in entries)


def test_batch_2_ships_the_redone_files_and_keeps_the_heavy_rows_light() -> None:
    entries = art2d.load_art()
    walls = [f"b2-li-wall-{name}" for name in ("north", "east", "south", "west")]
    redone = {f"{order}/{order}-v2.png" for order in [*walls, "b2-li-audience"]} | {
        "b2-li-backs/b2-li-backs-bitblitboi-v2.png",
        "b2-mc-cup/b2-mc-cup-calm-v2.png",
        "b2-mc-cup/b2-mc-cup-splash-v2.png",
    }
    batch2 = [entry for entry in entries if entry["batch"] == 2]
    assert len(batch2) == 84
    assert {entry["source"] for entry in batch2 if "-v2" in entry["source"]} == redone
    weight = {entry["order"]: entry["bytes"] for entry in batch2 if entry["order"] in walls}
    assert len(weight) == 4 and max(weight.values()) < 200_000
    audience = next(entry for entry in batch2 if entry["order"] == "b2-li-audience")
    assert audience["bytes"] < 120_000


def test_batch_1_redos_replace_their_files_and_stay_light() -> None:
    entries = {entry["order"]: entry for entry in art2d.load_art() if entry["batch"] == 1}
    full = ["b1-loading", "b1-lockin-title", "b1-pp-backdrop", "b1-start-gate"]
    sources = {order: entries[order]["source"] for order in [*full, "b1-trolley"]}
    assert sources == {
        "b1-loading": "b1-loading/b1-loading-v2.png",
        "b1-lockin-title": "b1-lockin-title/b1-lockin-title-v2.png",
        "b1-pp-backdrop": "b1-pp-backdrop/b1-pp-backdrop-v2.png",
        "b1-start-gate": "b1-start-gate/b1-start-gate-v3.png",
        "b1-trolley": "b1-trolley/b1-trolley-v2.png",
    }
    # Native 1664x936 renders ship at their own size, never enlarged, at about 250 KB or less.
    for order in full:
        assert (entries[order]["width"], entries[order]["height"]) == (1664, 936)
        assert entries[order]["bytes"] < 285_000
    assert entries["b1-start-gate"]["path"] == "art2d/ui/start-gate.webp"


def test_no_row_carries_a_detail_waiver() -> None:
    assert [e["path"] for e in art2d.load_art() if e.get("detail_waiver")] == []


def test_the_vendor_cutout_is_cut_from_his_approved_a_pose() -> None:
    # Felix approved the A-pose on 2026-12-03 (VERDICTS-b8.md); the cut is the size of the
    # delivered b8-mv-cutout.webp, which concept_cutouts.py made from the same master.
    cutouts = [entry for entry in art2d.load_art() if entry.get("cutout")]
    assert [entry["asset"] for entry in cutouts] == ["cutouts-coffee-vendor"]
    vendor = cutouts[0]
    assert vendor["source"] == "b8-mv/b8-mv-apose.png"
    assert vendor["path"] == "art2d/cutouts/coffee-vendor.webp"
    assert (vendor["width"], vendor["height"], vendor["alpha"]) == (288, 480, True)


def test_batch_3_ships_every_accepted_picture_at_its_ordered_size() -> None:
    batch3 = [entry for entry in art2d.load_art() if entry["batch"] == 3]
    assert len(batch3) == 84
    assert len({entry["order"] for entry in batch3}) == 60
    assert all("-v" not in entry["source"] for entry in batch3)
    assert sum(entry["bytes"] for entry in batch3) < 2_000_000
    roots = {entry["path"].split("/")[1] for entry in batch3}
    assert roots == {
        "airport",
        "catch",
        "howto",
        "intro",
        "mesh",
        "minigames",
        "office",
        "rooms",
        "talks",
        "ui",
        "world",
    }


def test_batch_4_ships_every_accepted_picture_and_keeps_the_zine_in_budget() -> None:
    batch4 = [entry for entry in art2d.load_art() if entry["batch"] == 4]
    assert len(batch4) == 65
    assert len({entry["order"] for entry in batch4}) == 45
    assert all("-v" not in entry["source"] for entry in batch4)
    assert sum(entry["bytes"] for entry in batch4) < 1_800_000
    # The eight zine pages (cover and z0 to z6) at native size, together under 1.5 MB.
    zine = {entry["order"]: entry for entry in batch4 if entry["path"].startswith("art2d/zine/")}
    assert sorted(zine) == ["b4-zine-cover", *(f"b4-zine-z{i}" for i in range(7))]
    assert (zine["b4-zine-cover"]["width"], zine["b4-zine-cover"]["height"]) == (1664, 936)
    assert all((e["width"], e["height"]) == (1536, 1024) for o, e in zine.items() if o[-2] == "z")
    assert sum(entry["bytes"] for entry in zine.values()) < 1_500_000
    by_asset = {entry["asset"]: entry for entry in batch4}
    # Shrunk per slot: the atlas cell is 512x340, the pizza canvas reaches 1024 at most.
    assert (by_asset["bedroom-window"]["width"], by_asset["bedroom-window"]["height"]) == (768, 510)
    assert by_asset["office-pizza-top"]["bytes"] < 100_000
    # Zé's badge joins the crew portraits at the size of Dona Graça's.
    assert by_asset["portraits-ze"]["width"] == by_asset["portraits-ze"]["height"] == 160
    roots = {entry["path"].split("/")[1] for entry in batch4}
    assert roots == {
        "airport",
        "bedroom",
        "bench",
        "cabin",
        "howto",
        "missions",
        "office",
        "phone",
        "portraits",
        "rooms",
        "ui",
        "world",
        "zine",
    }


def test_validate_rejects_bad_paths_sources_and_sums() -> None:
    good = row()
    assert art2d.validate_art([good], pinned=False) == []
    assert art2d.validate_art([good])  # no sums yet
    assert art2d.validate_art([row(path="art2d/../x.webp")], pinned=False)
    assert art2d.validate_art([row(path="models/x.webp")], pinned=False)
    assert art2d.validate_art([row(path="art2d/x.png")], pinned=False)
    assert art2d.validate_art([row(source="other/b9-test.png")], pinned=False)
    assert art2d.validate_art([row(quality=0)], pinned=False)
    assert art2d.validate_art([row(width=True)], pinned=False)
    assert art2d.validate_art([good, good], pinned=False)


def test_webp_keeps_alpha_exact_so_opaque_stays_255() -> None:
    with Image.open(io.BytesIO(master_png())) as master:
        master.load()
        data = art2d.encode_webp(master, row())
        source_alpha = master.getchannel("A").tobytes()
    with Image.open(io.BytesIO(data)) as decoded:
        assert decoded.format == "WEBP"
        alpha = decoded.convert("RGBA").getchannel("A")
        assert alpha.tobytes() == source_alpha
        assert alpha.getpixel((16, 12)) == 255
        assert alpha.getpixel((0, 0)) == 0


def test_opaque_rows_scale_down_and_never_up() -> None:
    with Image.open(io.BytesIO(master_png())) as master:
        master.load()
        data = art2d.encode_webp(master, row(alpha=False, width=16, height=12))
        with pytest.raises(ValueError):
            art2d.encode_webp(master, row(width=64, height=48))
    with Image.open(io.BytesIO(data)) as decoded:
        assert decoded.size == (16, 12)
        assert decoded.mode == "RGB"


def test_rows_with_alpha_need_a_master_with_alpha() -> None:
    with pytest.raises(ValueError):
        art2d.encode_webp(Image.new("RGB", (32, 24)), row())


def test_pin_then_publish_and_check(tmp_path: Path) -> None:
    incoming = stage(tmp_path, master_png())
    root = tmp_path / "repo"
    entries = [row()]
    assert art2d.check(entries, root) == [entries[0]["path"]]
    assert art2d.publish(entries, incoming, root, pin=True) == []
    assert art2d.validate_art(entries) == []
    assert art2d.check(entries, root) == []
    target = art2d.target_of(entries[0], root)
    assert target == root / "apps/web/public/assets/art2d/test/thing.webp"
    assert art2d.publish(entries, incoming, root) == []
    target.write_bytes(b"changed")
    assert art2d.check(entries, root) == [entries[0]["path"]]


def white_ground_png() -> bytes:
    """A figure drawn on white like an A-pose concept: an ink outline, white inside it."""
    image = Image.new("RGB", (120, 200), (255, 255, 255))
    ImageDraw.Draw(image).rectangle((30, 20, 90, 190), outline=(30, 25, 20), width=4)
    buffer = io.BytesIO()
    image.save(buffer, "PNG")
    return buffer.getvalue()


def test_validate_wants_a_cutout_to_be_a_bool_with_alpha() -> None:
    assert art2d.validate_art([row(cutout=True)], pinned=False) == []
    assert art2d.validate_art([row(cutout="yes")], pinned=False)
    assert art2d.validate_art([row(cutout=True, alpha=False)], pinned=False)


def test_a_cutout_row_cuts_the_figure_from_its_white_ground(tmp_path: Path) -> None:
    incoming = stage(tmp_path, white_ground_png())
    root = tmp_path / "repo"
    # Without the cut the white page has no alpha to give the row.
    assert art2d.publish([row(width=61, height=171)], incoming, root, pin=True)
    entries = [row(cutout=True, width=61, height=171)]
    assert art2d.publish(entries, incoming, root, pin=True) == []
    with Image.open(art2d.target_of(entries[0], root)) as decoded:
        size = decoded.size
        alpha = decoded.convert("RGBA").getchannel("A")
    # Cropped to the outline; the white inside it stays as figure.
    assert size == (61, 171)
    assert alpha.getpixel((30, 85)) == 255
    assert alpha.getpixel((0, 170)) == 255


def test_publish_refuses_a_changed_master(tmp_path: Path) -> None:
    incoming = stage(tmp_path, master_png())
    root = tmp_path / "repo"
    entries = [row()]
    assert art2d.publish(entries, incoming, root, pin=True) == []
    (incoming / "b9-test" / "b9-test.png").write_bytes(master_png((32, 32)))
    problems = art2d.publish(entries, incoming, root)
    assert len(problems) == 1 and "master" in problems[0]


def noise(size: tuple[int, int], seed: int = 1) -> Image.Image:
    """An opaque grey picture with detail down to single pixels."""
    data = random.Random(seed).randbytes(size[0] * size[1])
    return Image.frombytes("L", size, data).convert("RGB")


def upscaled(size: tuple[int, int]) -> Image.Image:
    """A soft painting rendered at a quarter of the size and resampled up, like b1-loading."""
    small = noise((size[0] // 4, size[1] // 4)).filter(ImageFilter.GaussianBlur(1))
    return small.resize(size, Image.Resampling.LANCZOS)


def full_screen(**over: object) -> dict:
    """An opaque full-screen row at the smallest full-screen width."""
    width = art2d.FULL_SCREEN_WIDTH
    return row(alpha=False, width=width, height=width * 9 // 16) | over


def test_detail_gate_rejects_a_full_screen_master_resampled_up() -> None:
    entry = full_screen()
    size = (entry["width"], entry["height"])
    soft = upscaled(size)
    assert art2d.detail_rms(soft) < art2d.MIN_DETAIL_RMS
    with pytest.raises(ValueError, match="too soft"):
        art2d.encode_webp(soft, entry)
    sharp = noise(size)
    assert art2d.detail_rms(sharp) > art2d.MIN_DETAIL_RMS
    assert art2d.encode_webp(sharp, entry)


def test_detail_gate_keeps_a_waived_row_and_skips_small_pictures() -> None:
    entry = full_screen(detail_waiver="sent back as b9-test-v2")
    size = (entry["width"], entry["height"])
    soft = upscaled(size)
    assert art2d.encode_webp(soft, entry)
    assert art2d.encode_webp(upscaled((32, 24)), row(alpha=False))
    assert art2d.validate_art([full_screen(detail_waiver=" ")], pinned=False)
    assert art2d.validate_art([full_screen(detail_waiver="why")], pinned=False) == []
