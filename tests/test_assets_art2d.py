"""Offline tests for the 2D art pipeline: manifest, WebP conversion with exact alpha, pins."""

import io
from pathlib import Path

import pytest
from PIL import Image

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
    assert len(entries) == 35
    orders = {entry["order"] for entry in entries}
    assert not {"b1-start-gate", "b1-to-portrait"} & orders
    assert all(entry["path"].startswith("art2d/") for entry in entries)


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


def test_publish_refuses_a_changed_master(tmp_path: Path) -> None:
    incoming = stage(tmp_path, master_png())
    root = tmp_path / "repo"
    entries = [row()]
    assert art2d.publish(entries, incoming, root, pin=True) == []
    (incoming / "b9-test" / "b9-test.png").write_bytes(master_png((32, 32)))
    problems = art2d.publish(entries, incoming, root)
    assert len(problems) == 1 and "master" in problems[0]
