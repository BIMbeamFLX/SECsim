"""Voice clips: short cuts of a speaker's own recording, in voice.json.

A clip is a verbatim line cut from a pinned source recording (kept in the gitignored inbox
assets-incoming/), never a synthetic voice. Each clip gets a fixed gain towards the target
loudness, capped so its true peak stays below the limit, short fades, mono 48 kHz, and ships as
Opus with an MP3 fallback below the asset base. The source is only read, never changed.

The game's table of the clips (VOICE_CLIPS in apps/web/src/talks/voice.data.ts) is written from
the manifest too, between "// voice:start" and "// voice:end": --pin rewrites it with the pins,
--table alone (no source needed).

    uv run python -m tools.assets.voice            build the clips from their sources
    uv run python -m tools.assets.voice --pin      build, write gains, sizes, sums and the table
    uv run python -m tools.assets.voice --check    verify the installed clips
    uv run python -m tools.assets.voice --table    write only the game's table
    ... --root DIR                                  another checkout (source and asset folders)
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

from . import core

log = logging.getLogger("assets.voice")

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("voice.json")
# The game's table of the clips, its marker rows and its longest row.
TABLE = ROOT / "apps" / "web" / "src" / "talks" / "voice.data.ts"
TABLE_START = "// voice:start"
TABLE_END = "// voice:end"
TABLE_WIDTH = 100
SOURCE_KEYS = frozenset(
    {
        "source",
        "speaker",
        "title",
        "author",
        "page_url",
        "media_url",
        "license",
        "license_url",
        "release",
        "source_path",
        "source_bytes",
        "source_sha256",
        "source_lufs",
        "target_lufs",
    }
)
CLIP_KEYS = frozenset({"clip", "source", "text", "start_s", "end_s", "gain_db", "outputs"})
OUTPUT_KEYS = frozenset({"path", "codec", "bitrate_kbps", "bytes", "sha256"})
CODECS = {".ogg": "libopus", ".mp3": "libmp3lame"}
VOICE_PREFIX = f"{core.ASSET_ROOT}/audio/voice/"
INBOX = "assets-incoming/"
LICENSES = {"CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/"}
# True peak a clip is gained to, dBTP (0.5 dB below the -1.5 dBTP limit, for codec overshoot),
# and the longest clip, seconds.
TRUE_PEAK_DB = -2.0
MAX_CLIP_S = 12.0
FADE_IN_S = 0.008
FADE_OUT_S = 0.04
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")
_ID_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
_PEAK_RE = re.compile(r"Peak:\s+(-?[\d.]+|-inf)\s+dBFS")

Entry = dict[str, Any]


def load_voice(path: Path = MANIFEST) -> Entry:
    """Read the voice manifest: {"sources": [...], "clips": [...]}."""
    return json.loads(path.read_text(encoding="utf-8"))


def _validate_source(index: int, src: object) -> list[str]:
    if not isinstance(src, dict):
        return [f"source [{index}] not an object"]
    missing = SOURCE_KEYS - src.keys()
    if missing:
        return [f"source [{index}] missing keys: {sorted(missing)}"]
    errors = []
    if not _ID_RE.match(str(src["source"])):
        errors.append(f"source [{index}] bad id: {src['source']}")
    if LICENSES.get(str(src["license"])) != src["license_url"]:
        errors.append(f"source [{index}] licence is not one of {sorted(LICENSES)} with its URL")
    if not str(src["release"]).strip():
        errors.append(f"source [{index}] has no release note (a real voice needs its owner's yes)")
    path = str(src["source_path"])
    if not path.startswith(INBOX) or not core.is_safe_member(path):
        errors.append(f"source [{index}] is not in the gitignored inbox: {path}")
    for key in ("page_url", "media_url"):
        if not str(src[key]).startswith("https://"):
            errors.append(f"source [{index}] {key} is not https")
    if not _SHA_RE.match(str(src["source_sha256"])):
        errors.append(f"source [{index}] bad source sha256")
    return errors


def _validate_output(name: str, out: object, seen: set[str], pinned: bool) -> list[str]:
    if not isinstance(out, dict) or OUTPUT_KEYS - out.keys():
        return [f"{name}: output without keys {sorted(OUTPUT_KEYS)}"]
    errors: list[str] = []
    path = str(out["path"])
    if not path.startswith(VOICE_PREFIX) or not core.is_safe_member(path):
        errors.append(f"{name}: bad output path: {path}")
    elif CODECS.get(PurePosixPath(path).suffix) != out["codec"]:
        errors.append(f"{name}: codec {out['codec']} does not fit {path}")
    if path in seen:
        errors.append(f"{name}: duplicate output: {path}")
    seen.add(path)
    rate = out["bitrate_kbps"]
    if not isinstance(rate, int) or isinstance(rate, bool) or not 24 <= rate <= 128:
        errors.append(f"{name}: bad bitrate: {rate}")
    if pinned:
        size = out["bytes"]
        if not isinstance(size, int) or isinstance(size, bool) or not 0 < size <= 1024 * 1024:
            errors.append(f"{name}: output not pinned (bytes): {path}")
        if not _SHA_RE.match(str(out["sha256"])):
            errors.append(f"{name}: output not pinned (sha256): {path}")
    return errors


def validate_voice(manifest: object, pinned: bool = True) -> list[str]:
    """Return the problems of a voice manifest; empty means valid. pinned=False skips the pins.

    A source may stand without clips yet: they are cut once the lines they voice exist.
    """
    if not isinstance(manifest, dict) or not all(
        isinstance(manifest.get(key), list) for key in ("sources", "clips")
    ):
        return ["manifest is not {sources, clips}"]
    errors: list[str] = []
    sources: dict[str, Entry] = {}
    for i, src in enumerate(manifest["sources"]):
        problems = _validate_source(i, src)
        errors.extend(problems)
        if not problems:
            sources[str(src["source"])] = src
    clips = manifest["clips"]
    ids: set[str] = set()
    seen: set[str] = set()
    for i, clip in enumerate(clips):
        if not isinstance(clip, dict):
            errors.append(f"clip [{i}] not an object")
            continue
        if CLIP_KEYS - clip.keys():
            errors.append(f"clip [{i}] missing keys: {sorted(CLIP_KEYS - clip.keys())}")
            continue
        name = str(clip["clip"])
        if not _ID_RE.match(name) or name in ids:
            errors.append(f"clip [{i}] bad or duplicate id: {name}")
        ids.add(name)
        src = sources.get(str(clip["source"]))
        if src is None:
            errors.append(f"{name}: unknown source {clip['source']}")
        elif not name.startswith(f"{src['speaker']}-"):
            errors.append(f"{name}: id does not start with the speaker '{src['speaker']}-'")
        start, end = clip["start_s"], clip["end_s"]
        if not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in (start, end)):
            errors.append(f"{name}: start_s and end_s must be numbers")
        elif not 0 <= start < end or end - start > MAX_CLIP_S:
            errors.append(f"{name}: bad span {start} to {end} (at most {MAX_CLIP_S:g} s)")
        if not str(clip["text"]).strip():
            errors.append(f"{name}: no text")
        gain = clip["gain_db"]
        if pinned and (not isinstance(gain, (int, float)) or isinstance(gain, bool)):
            errors.append(f"{name}: gain not pinned")
        outputs = clip["outputs"]
        if not isinstance(outputs, list) or not outputs:
            errors.append(f"{name}: no outputs")
            continue
        for out in outputs:
            errors.extend(_validate_output(name, out, seen, pinned))
    return errors


def sha256_of(path: Path) -> str:
    """Return the sha256 hex digest of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def matches(path: Path, size: int, sha: str) -> bool:
    """True if the file exists with this size and sum."""
    return path.is_file() and path.stat().st_size == size and sha256_of(path) == sha


def cut_args(source: Path, clip: Entry) -> list[str]:
    """ffmpeg input arguments that read exactly the clip's span of its source."""
    span = float(clip["end_s"]) - float(clip["start_s"])
    return ["-ss", f"{float(clip['start_s']):.3f}", "-t", f"{span:.3f}", "-i", str(source)]


def clip_filter(clip: Entry, gain_db: float) -> str:
    """Gain, fades and the mono mix of one clip."""
    span = float(clip["end_s"]) - float(clip["start_s"])
    return (
        f"volume={gain_db:.2f}dB,afade=t=in:st=0:d={FADE_IN_S:g},"
        f"afade=t=out:st={span - FADE_OUT_S:.3f}:d={FADE_OUT_S:g}"
    )


def true_peak(source: Path, clip: Entry) -> float:
    """True peak of the clip's span in dBTP, before any gain."""
    args = ["ffmpeg", "-hide_banner", "-nostdin", *cut_args(source, clip)]
    args += ["-map", "0:a:0", "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"]
    run = subprocess.run(args, capture_output=True, text=True, check=True)
    found = _PEAK_RE.findall(run.stderr)
    if not found:
        raise ValueError("no true peak in the ffmpeg output")
    return float("-inf") if found[-1] == "-inf" else float(found[-1])


def gain_for(src: Entry, peak_db: float) -> float:
    """The source's loudness gain, capped so the clip's true peak stays at the limit."""
    want = float(src["target_lufs"]) - float(src["source_lufs"])
    return round(min(want, TRUE_PEAK_DB - peak_db), 2)


def encode_args(source: Path, target: Path, clip: Entry, out: Entry, gain_db: float) -> list[str]:
    """ffmpeg arguments for one file of a clip: mono 48 kHz, no tags, bit-exact."""
    return [
        "ffmpeg",
        "-hide_banner",
        "-nostdin",
        "-y",
        *cut_args(source, clip),
        "-map",
        "0:a:0",
        "-map_metadata",
        "-1",
        "-vn",
        "-af",
        clip_filter(clip, gain_db),
        "-ar",
        "48000",
        "-ac",
        "1",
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


def build(manifest: Entry, root: Path = ROOT) -> Entry:
    """Build every clip from its pinned source; returns the manifest with new gains and pins."""
    sources = {str(s["source"]): s for s in manifest["sources"]}
    for src in sources.values():
        if not matches(root / src["source_path"], src["source_bytes"], src["source_sha256"]):
            raise FileNotFoundError(f"source missing or changed: {src['source_path']}")
    clips = []
    for clip in manifest["clips"]:
        src = sources[str(clip["source"])]
        source = root / src["source_path"]
        gain = gain_for(src, true_peak(source, clip))
        outputs = []
        for out in clip["outputs"]:
            target = root / out["path"]
            target.parent.mkdir(parents=True, exist_ok=True)
            temp = target.with_name(f".{target.name}.part{target.suffix}")
            subprocess.run(
                encode_args(source, temp, clip, out, gain), capture_output=True, check=True
            )
            temp.replace(target)
            outputs.append({**out, "bytes": target.stat().st_size, "sha256": sha256_of(target)})
        log.info("built %s (%+.2f dB)", clip["clip"], gain)
        clips.append({**clip, "gain_db": gain, "outputs": outputs})
    return {**manifest, "clips": clips}


def check(manifest: Entry, root: Path = ROOT) -> list[str]:
    """Return the clip files that are missing or differ from their pin."""
    return [
        out["path"]
        for clip in manifest["clips"]
        for out in clip["outputs"]
        if not matches(root / out["path"], out["bytes"], out["sha256"])
    ]


def render(manifest: Entry) -> str:
    """Serialise the manifest the way it is committed."""
    return json.dumps(manifest, indent=1, ensure_ascii=False) + "\n"


def _ts_string(text: str) -> str:
    """A TypeScript string literal: single quotes, double quotes when the text has an apostrophe."""
    body = text.replace("\\", "\\\\")
    if "'" in body and '"' not in body:
        return f'"{body}"'
    return "'" + body.replace("'", "\\'") + "'"


def _ts_text(text: str, indent: str) -> list[str]:
    """Rows of a string argument; a long one breaks into 'part ' + chunks at spaces."""
    if len(f"{indent}{_ts_string(text)},") <= TABLE_WIDTH:
        return [f"{indent}{_ts_string(text)},"]
    chunks: list[str] = []
    chunk = ""
    for word in text.split(" "):
        if chunk and len(f"{indent}{_ts_string(f'{chunk} {word} ')} +") > TABLE_WIDTH:
            chunks.append(f"{chunk} ")
            chunk = word
        else:
            chunk = f"{chunk} {word}" if chunk else word
    chunks.append(chunk)
    return [
        f"{indent}{_ts_string(part)}{' +' if i < len(chunks) - 1 else ','}"
        for i, part in enumerate(chunks)
    ]


def _file_name(clip: Entry, speaker: str) -> str:
    """The name the table's clip() takes: the clip's Opus file and its MP3 under one name."""
    paths = [str(out["path"]) for out in clip["outputs"]]
    name = PurePosixPath(paths[0]).stem if paths else ""
    folder = f"{VOICE_PREFIX}{speaker}/"
    if paths != [f"{folder}{name}.ogg", f"{folder}{name}.mp3"]:
        raise ValueError(f"{clip['clip']}: the table writes {folder}<name>.ogg, then <name>.mp3")
    return name


def table(manifest: Entry) -> list[str]:
    """The rows of VOICE_CLIPS for apps/web/src/talks/voice.data.ts, marker rows included.

    One entry per clip in manifest order: its id, then clip(speaker, file name, length in s
    (end_s minus start_s), words). clip() in voice.data.ts turns the name into the Opus file and
    its MP3 fallback below the asset base.
    """
    speakers = {str(src["source"]): str(src["speaker"]) for src in manifest["sources"]}
    entries: list[str] = []
    for clip in manifest["clips"]:
        speaker = speakers[str(clip["source"])]
        key = _ts_string(str(clip["clip"]))
        head = [
            _ts_string(speaker),
            _ts_string(_file_name(clip, speaker)),
            f"{float(clip['end_s']) - float(clip['start_s']):.3f}",
        ]
        row = f"  {key}: clip({', '.join([*head, _ts_string(str(clip['text']))])}),"
        if len(row) <= TABLE_WIDTH:
            entries.append(row)
            continue
        entries += [f"  {key}: clip(", *(f"    {arg}," for arg in head)]
        entries += [*_ts_text(str(clip["text"]), "    "), "  ),"]
    declare = (
        "export const VOICE_CLIPS: "
        "Readonly<Record<string, VoiceClip & { speaker: VoiceSpeaker }>> ="
    )
    return [
        f"{TABLE_START} · written by tools/assets/voice.py from voice.json; never edit by hand.",
        "/** Every voice clip by its manifest id: speaker, words, length and files. */",
        *([f"{declare} {{", *entries, "};"] if entries else [f"{declare} {{}};"]),
        TABLE_END,
    ]


def _table_span(rows: list[str]) -> tuple[int, int]:
    """The indexes of the marker rows of the table; each must stand once, start before end."""
    starts = [i for i, row in enumerate(rows) if row.lstrip().startswith(TABLE_START)]
    ends = [i for i, row in enumerate(rows) if row.lstrip().startswith(TABLE_END)]
    if len(starts) != 1 or len(ends) != 1 or ends[0] < starts[0]:
        raise ValueError(f"the table needs one {TABLE_START!r} row and one {TABLE_END!r} after it")
    return starts[0], ends[0]


def table_in(path: Path = TABLE) -> list[str]:
    """The table's rows as the file has them, marker rows included."""
    rows = path.read_text(encoding="utf-8").splitlines()
    start, end = _table_span(rows)
    return rows[start : end + 1]


def write_table(manifest: Entry, path: Path = TABLE) -> None:
    """Replace the table in the file with the manifest's, keeping the file's line ends."""
    text = path.read_bytes().decode("utf-8")
    eol = "\r\n" if "\r\n" in text else "\n"
    rows = text.split(eol)
    start, end = _table_span(rows)
    rows[start : end + 1] = table(manifest)
    path.write_bytes(eol.join(rows).encode("utf-8"))


def main(argv: list[str] | None = None) -> int:
    """Build, pin or verify the voice clips of the manifest."""
    parser = argparse.ArgumentParser(prog="tools.assets.voice", description=__doc__)
    parser.add_argument("--check", action="store_true", help="only verify installed clips")
    parser.add_argument("--pin", action="store_true", help="write gains, sizes, sums and table")
    parser.add_argument("--table", action="store_true", help="only write the game's table")
    parser.add_argument(
        "--root", type=Path, default=ROOT, help="checkout with the source and asset folders"
    )
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    manifest = load_voice()
    errors = validate_voice(manifest, pinned=not args.pin)
    for error in errors:
        log.error(error)
    if errors:
        return 1
    if args.table:
        write_table(manifest)
        log.info("wrote %d clips to %s", len(manifest["clips"]), TABLE.name)
        return 0
    if args.check:
        bad = check(manifest, args.root)
        for path in bad:
            log.error("missing or changed: %s", path)
        if not bad:
            log.info("%d voice files in place", sum(len(c["outputs"]) for c in manifest["clips"]))
        return 1 if bad else 0
    built = build(manifest, args.root)
    if args.pin:
        MANIFEST.write_text(render(built), encoding="utf-8", newline="\n")
        write_table(built)
        log.info("pinned %s and wrote its table to %s", MANIFEST.name, TABLE.name)
        return 0
    # Without --pin the new files must equal the pinned ones (the encode is bit-exact).
    bad = check(manifest, args.root)
    for path in bad:
        log.error("built clip differs from its pin: %s", path)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
