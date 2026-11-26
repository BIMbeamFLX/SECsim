"""Music: tracks streamed from their artist's host, with a local fallback copy, in music.json.

The game streams each track from the artist's own host (Wavlake, through the OP3 play counter),
so every play counts for the artist. The copy built here is only the fallback when the stream
fails (offline, host down, a napplet without network) and the source of video renders.

    uv run python -m tools.assets.music            build the copies from the source file
    uv run python -m tools.assets.music --pin      build and write their sizes and sums
    uv run python -m tools.assets.music --check    verify the installed copies
    ... --root DIR                                  another checkout (source and asset folders)

A copy is loudness normalised (two-pass loudnorm, about -16 LUFS integrated), its metadata and
the embedded cover art are stripped. The source file is only read, never changed.
"""

import argparse
import hashlib
import json
import logging
import re
import subprocess
import sys
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import urlsplit

from . import core

log = logging.getLogger("assets.music")

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("music.json")
MUSIC_KEYS = frozenset(
    {
        "asset",
        "title",
        "artist",
        "album",
        "page_url",
        "media_url",
        "stream_url",
        "license",
        "source_path",
        "source_bytes",
        "source_sha256",
        "duration_s",
        "source_lufs",
        "target_lufs",
        "outputs",
    }
)
OUTPUT_KEYS = frozenset({"path", "codec", "bitrate_kbps", "bytes", "sha256"})
CODECS = {".ogg": "libopus", ".mp3": "libmp3lame"}
MUSIC_PREFIX = f"{core.ASSET_ROOT}/audio/"
PAGE_HOSTS = frozenset({"wavlake.com"})
MEDIA_HOSTS = frozenset({"d12wklypp119aj.cloudfront.net"})
# OP3, the open podcast prefix analytics service Wavlake uses: it counts the play, then 302s.
OP3_PREFIX = "https://op3.dev/e,pg="
# Highest true peak of a copy, dBTP.
TRUE_PEAK_DB = -1.5
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")
_LOUDNORM_RE = re.compile(r"\{[^{}]*\"input_i\"[^{}]*\}", re.S)

Entry = dict[str, Any]


def load_music(path: Path = MANIFEST) -> list[Entry]:
    """Read the music manifest."""
    return json.loads(path.read_text(encoding="utf-8"))


def _https_on(url: object, hosts: frozenset[str]) -> bool:
    parts = urlsplit(str(url))
    return parts.scheme == "https" and parts.hostname in hosts


def _validate_output(index: int, out: object, seen: set[str]) -> list[str]:
    if not isinstance(out, dict) or OUTPUT_KEYS - out.keys():
        return [f"[{index}] output without keys {sorted(OUTPUT_KEYS)}"]
    errors: list[str] = []
    path = str(out["path"])
    suffix = PurePosixPath(path).suffix
    if not path.startswith(MUSIC_PREFIX) or not core.is_safe_member(path):
        errors.append(f"[{index}] bad output path: {path}")
    elif CODECS.get(suffix) != out["codec"]:
        errors.append(f"[{index}] codec {out['codec']} does not fit {path}")
    if path in seen:
        errors.append(f"[{index}] duplicate output: {path}")
    seen.add(path)
    rate = out["bitrate_kbps"]
    if not isinstance(rate, int) or isinstance(rate, bool) or not 64 <= rate <= 320:
        errors.append(f"[{index}] bad bitrate: {rate}")
    size = out["bytes"]
    if not isinstance(size, int) or isinstance(size, bool) or not 0 < size <= core.MAX_FILE_BYTES:
        errors.append(f"[{index}] output not pinned (bytes): {path}")
    if not _SHA_RE.match(str(out["sha256"])):
        errors.append(f"[{index}] output not pinned (sha256): {path}")
    return errors


def validate_music(entries: object, pinned: bool = True) -> list[str]:
    """Return the problems of a music manifest; empty means valid. pinned=False skips the pins."""
    if not isinstance(entries, list):
        return ["manifest is not a list"]
    errors: list[str] = []
    seen: set[str] = set()
    for i, entry in enumerate(entries):
        if not isinstance(entry, dict):
            errors.append(f"[{i}] not an object")
            continue
        missing = MUSIC_KEYS - entry.keys()
        if missing:
            errors.append(f"[{i}] missing keys: {sorted(missing)}")
            continue
        if not _https_on(entry["page_url"], PAGE_HOSTS):
            errors.append(f"[{i}] page_url is not an https Wavlake page")
        if not _https_on(entry["media_url"], MEDIA_HOSTS):
            errors.append(f"[{i}] media_url is not on the Wavlake media host")
        stream = str(entry["stream_url"])
        if not (stream.startswith(OP3_PREFIX) and stream.endswith("/" + str(entry["media_url"]))):
            errors.append(f"[{i}] stream_url is not the OP3 counter in front of media_url")
        if "consent" not in str(entry["license"]):
            errors.append(f"[{i}] licence note does not record the artist's consent")
        if not _SHA_RE.match(str(entry["source_sha256"])):
            errors.append(f"[{i}] bad source sha256")
        outputs = entry["outputs"]
        if not isinstance(outputs, list) or not outputs:
            errors.append(f"[{i}] no outputs")
            continue
        for out in outputs:
            problems = _validate_output(i, out, seen)
            if not pinned:
                problems = [p for p in problems if "not pinned" not in p]
            errors.extend(problems)
    return errors


def sha256_of(path: Path) -> str:
    """Return the sha256 hex digest of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def matches(path: Path, size: int, sha: str) -> bool:
    """True if the file exists with this size and sum."""
    return path.is_file() and path.stat().st_size == size and sha256_of(path) == sha


def parse_loudnorm(text: str) -> dict[str, str]:
    """The measurement block that loudnorm prints in its first pass (print_format=json)."""
    found = _LOUDNORM_RE.findall(text)
    if not found:
        raise ValueError("no loudnorm measurement in the ffmpeg output")
    return {key: str(value) for key, value in json.loads(found[-1]).items()}


def loudnorm_filter(target_lufs: float, measured: dict[str, str] | None = None) -> str:
    """The loudnorm filter: the measuring pass without numbers, the linear pass with them."""
    base = f"loudnorm=I={target_lufs:g}:TP={TRUE_PEAK_DB:g}:LRA=11"
    if measured is None:
        return f"{base}:print_format=json"
    return (
        f"{base}:measured_I={measured['input_i']}:measured_TP={measured['input_tp']}"
        f":measured_LRA={measured['input_lra']}:measured_thresh={measured['input_thresh']}"
        f":offset={measured['target_offset']}:linear=true"
    )


def encode_args(source: Path, target: Path, out: Entry, audio_filter: str) -> list[str]:
    """ffmpeg arguments for one copy: audio only, no tags or cover, 48 kHz stereo, bit-exact."""
    return [
        "ffmpeg",
        "-hide_banner",
        "-nostdin",
        "-y",
        "-i",
        str(source),
        "-map",
        "0:a:0",
        "-map_metadata",
        "-1",
        "-vn",
        "-af",
        audio_filter,
        "-ar",
        "48000",
        "-ac",
        "2",
        "-c:a",
        str(out["codec"]),
        "-b:a",
        f"{out['bitrate_kbps']}k",
        "-fflags",
        "+bitexact",
        "-flags:a",
        "+bitexact",
        str(target),
    ]


def measure(source: Path, target_lufs: float) -> dict[str, str]:
    """First loudnorm pass over the source."""
    args = ["ffmpeg", "-hide_banner", "-nostdin", "-i", str(source), "-map", "0:a:0"]
    args += ["-af", loudnorm_filter(target_lufs), "-f", "null", "-"]
    run = subprocess.run(args, capture_output=True, text=True, check=True)
    return parse_loudnorm(run.stderr)


def build(entry: Entry, root: Path = ROOT) -> Entry:
    """Build every copy of an entry from its pinned source; returns the entry with new pins."""
    source = root / entry["source_path"]
    if not matches(source, entry["source_bytes"], entry["source_sha256"]):
        raise FileNotFoundError(f"source missing or changed: {entry['source_path']}")
    measured = measure(source, float(entry["target_lufs"]))
    log.info("%s: %s LUFS measured", entry["asset"], measured["input_i"])
    audio_filter = loudnorm_filter(float(entry["target_lufs"]), measured)
    outputs = []
    for out in entry["outputs"]:
        target = root / out["path"]
        target.parent.mkdir(parents=True, exist_ok=True)
        temp = target.with_name(f".{target.name}.part{target.suffix}")
        args = encode_args(source, temp, out, audio_filter)
        subprocess.run(args, capture_output=True, check=True)
        temp.replace(target)
        outputs.append({**out, "bytes": target.stat().st_size, "sha256": sha256_of(target)})
        log.info("built %s (%d bytes)", out["path"], target.stat().st_size)
    return {**entry, "outputs": outputs}


def check(entries: list[Entry], root: Path = ROOT) -> list[str]:
    """Return the copies that are missing or differ from their pin."""
    return [
        out["path"]
        for entry in entries
        for out in entry["outputs"]
        if not matches(root / out["path"], out["bytes"], out["sha256"])
    ]


def render(entries: list[Entry]) -> str:
    """Serialise the manifest the way it is committed."""
    return json.dumps(entries, indent=1, ensure_ascii=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    """Build, pin or verify the music copies of the manifest."""
    parser = argparse.ArgumentParser(prog="tools.assets.music", description=__doc__)
    parser.add_argument("--check", action="store_true", help="only verify installed copies")
    parser.add_argument("--pin", action="store_true", help="write sizes and sums after building")
    parser.add_argument(
        "--root", type=Path, default=ROOT, help="checkout with the source and asset folders"
    )
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    entries = load_music()
    errors = validate_music(entries, pinned=not args.pin)
    for error in errors:
        log.error(error)
    if errors:
        return 1
    if args.check:
        bad = check(entries, args.root)
        for path in bad:
            log.error("missing or changed: %s", path)
        if not bad:
            log.info("%d music copies in place", sum(len(e["outputs"]) for e in entries))
        return 1 if bad else 0
    built = [build(entry, args.root) for entry in entries]
    if args.pin:
        MANIFEST.write_text(render(built), encoding="utf-8", newline="\n")
        log.info("pinned %s", MANIFEST.name)
        return 0
    # Without --pin the new copies must equal the pinned ones (the encode is bit-exact).
    bad = check(entries, args.root)
    for path in bad:
        log.error("built copy differs from its pin: %s", path)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
