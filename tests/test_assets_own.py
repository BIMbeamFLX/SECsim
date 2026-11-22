"""Offline tests for the own-files manifest: validation, install from staging, check."""

import hashlib
from pathlib import Path

from tools.assets import own


def entry_for(data: bytes, rel: str = "models/roster/a.glb") -> dict:
    """Build an own-files entry for some bytes at a path below the asset folder."""
    return {
        "asset": Path(rel).stem,
        "path": f"apps/web/public/assets/{rel}",
        "source": "roster",
        "origin": "test",
        "license": "own asset of the project owner",
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
    }


def test_repo_manifest_is_valid_and_has_the_cast_and_roster() -> None:
    entries = own.load_own()
    assert own.validate_own(entries) == []
    names = {e["asset"] for e in entries}
    assert {"builder", "brainorb", "franchovy", "bitblitboi", "shadrach", "pablo"} <= names
    assert not {"kai", "mira"} & names


def test_validate_rejects_bad_paths_sources_and_sums() -> None:
    good = entry_for(b"x")
    assert own.validate_own([good]) == []
    assert own.validate_own([{**good, "path": "apps/web/public/models/a.glb"}])
    assert own.validate_own([{**good, "path": "apps/web/public/assets/models/../x.glb"}])
    assert own.validate_own([{**good, "path": "apps/web/public/assets/models/a.png"}])
    assert own.validate_own([{**good, "source": "web"}])
    assert own.validate_own([{**good, "sha256": "abc"}])
    assert own.validate_own([good, good])


def test_install_takes_mirrored_or_sha_named_files_and_skips_wrong_bytes(tmp_path: Path) -> None:
    a, b = b"figure a", b"figure b"
    ea, eb = entry_for(a, "models/cast/set/a.glb"), entry_for(b, "models/roster/b.glb")
    mirror = tmp_path / "mirror" / "models" / "cast" / "set"
    mirror.mkdir(parents=True)
    (mirror / "a.glb").write_bytes(a)
    blossom = tmp_path / "blossom"
    blossom.mkdir()
    (blossom / f"{eb['sha256']}.glb").write_bytes(b)
    (blossom / "b.glb").write_bytes(b"other bytes")
    root = tmp_path / "repo"
    assert own.check([ea, eb], root) == [ea["path"], eb["path"]]
    assert own.install([ea, eb], [tmp_path / "mirror", blossom], root) == []
    assert own.check([ea, eb], root) == []
    assert (root / eb["path"]).read_bytes() == b
    assert (blossom / "b.glb").read_bytes() == b"other bytes"


def test_install_reports_what_no_folder_holds(tmp_path: Path) -> None:
    missing = entry_for(b"nowhere")
    assert own.install([missing], [tmp_path], tmp_path / "repo") == [missing["path"]]
