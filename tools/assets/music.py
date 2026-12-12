"""Music: tracks streamed from their artist's host, with a local fallback copy, in music.json.

The game streams each track from the artist's own host (Wavlake, through the OP3 play counter),
so every play counts for the artist. The copy built here is only the fallback when the stream
fails (offline, host down, a napplet without network) and the source of video renders. A track
with "on_air": false is held (its "hold" says why): it gets no copy and never reaches the game's
data, apps/web/src/audio/soundtrack.data.ts, which this tool writes from the on-air tracks.
The copy folders (COPY_DIRS) hold the copies of on-air tracks and nothing else, because the
asset server hosts them as they are: any other file there (a copy built before its track was
held, a leftover of a broken build) fails the check, and --prune or --pin removes it. The app's
production build (apps/web/dist/) gets the same folders, because Vite copies public/ into it,
so the check fails on such a file there too, and in every other build named with --dist (a
review build anywhere on the disk). In a build it vets only these music folders, nothing else
the build carries. This tool never changes a build: build the app again (Vite empties dist/
first) or delete it.
Every entry's page and feed must name the track and the album of its media URL. Every entry
carries the screen that cleared or held it ("screen": date, verdict, its themes in our own
words, who screened it) and its slot on WEB5 FM: the cohort weeks whose playlist carries it
("weeks", 1 to 6) and whether it also plays at night ("night"); a held track has neither.

    uv run python -m tools.assets.music            build missing copies, compare them with the pins
    uv run python -m tools.assets.music --pin      build missing copies, write pins and the data,
                                                    remove files no on-air track names
    uv run python -m tools.assets.music --check    verify the copies, their folders and the data
    uv run python -m tools.assets.music --prune    only remove files no on-air track names
    uv run python -m tools.assets.music --data     only write the data file
    ... --root DIR                                  another checkout (source and asset folders)
    ... --check --dist BUILD                        check that production build too (repeatable)

A copy is loudness normalised (two-pass loudnorm, about -16 LUFS integrated), its metadata and
the embedded cover art are stripped. A copy that already matches its pin is never rebuilt. The
source file is only read, never changed.
"""

import argparse
import base64
import binascii
import datetime
import hashlib
import json
import logging
import re
import subprocess
import sys
from collections import defaultdict
from collections.abc import Sequence
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import urlsplit

from . import core

log = logging.getLogger("assets.music")

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("music.json")
# The game's view of the on-air tracks, written by write_data().
DATA_FILE = ROOT / "apps/web/src/audio/soundtrack.data.ts"
MUSIC_KEYS = frozenset(
    {
        "asset",
        "title",
        "artist",
        "album",
        "album_tracks",
        "page_url",
        "feed_url",
        "feed_guid",
        "media_url",
        "stream_url",
        "license",
        "source_path",
        "source_bytes",
        "source_sha256",
        "duration_s",
        "source_lufs",
        "target_lufs",
        "on_air",
        "hold",
        "weeks",
        "night",
        "screen",
        "outputs",
    }
)
OUTPUT_KEYS = frozenset({"path", "codec", "bitrate_kbps", "bytes", "sha256"})
# The screen of a track: when, the verdict, its themes in our own words (never a lyric), by whom.
SCREEN_KEYS = frozenset({"date", "verdict", "themes", "by"})
# An on-air track was screened "on-air"; a held one "hold" (decided) or "ask-felix" (his call).
HELD_VERDICTS = frozenset({"hold", "ask-felix"})
# The cohort's weeks; the radio plays a week's tracks (and at night only its night tracks).
WEEKS = (1, 2, 3, 4, 5, 6)
CODECS = {".ogg": "libopus", ".mp3": "libmp3lame"}
MIME_TYPES = {"libopus": "audio/ogg; codecs=opus", "libmp3lame": "audio/mpeg"}
MUSIC_PREFIX = f"{core.ASSET_ROOT}/audio/"
# The folders the copies live in. Only this tool writes there, and a file there that no on-air
# track names is an error (strays): audio/voice belongs to tools.assets.voice.
COPY_DIRS = (f"{MUSIC_PREFIX}theme", f"{MUSIC_PREFIX}soundtrack")
# Copies are served from the asset base: their paths in the game drop this prefix.
PUBLIC_PREFIX = "apps/web/public/"
# The app's production build in a checkout (Vite's outDir). Vite copies public/ into it, so a
# build made before a hold still carries the held track's copy, and serve-private.mjs serves it
# as it is. The check reads it and every build named with --dist; nothing here writes there.
DIST_DIR = "apps/web/dist"
# The copy folders as they land in a build: the only part of a build the check reads.
BUILD_COPY_DIRS = tuple(folder.removeprefix(PUBLIC_PREFIX) for folder in COPY_DIRS)
# Files a build never holds but the app's source folder does: its index.html is Vite's
# entry, not a build, so --dist one segment short of the build is refused.
SOURCE_MARKERS = ("package.json", "vite.config.ts", "src")
# The theme opens the manifest and the station; the intro and the pause menu play it.
THEME_ASSET = "webfivefourthreetwoone"
PAGE_HOSTS = frozenset({"wavlake.com"})
FEED_HOSTS = frozenset({"feeds.wavlake.com", "wavlake.com"})
# Wavlake's media hosts: CloudFront (the theme's URL of 2026-11-26) and the feeds' stream host.
CLOUDFRONT = "d12wklypp119aj.cloudfront.net"
STREAM_HOST = "stream.wavlake.com"
MEDIA_HOSTS = frozenset({CLOUDFRONT, STREAM_HOST})
# Nostr kinds in Wavlake's naddr links: a track page and an album feed (NIP-19 naddr, bech32).
TRACK_KIND = 36787
ALBUM_KIND = 34139
_BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
_BECH32_GEN = (0x3B6A57B2, 0x26508E6D, 0x1EA119FA, 0x3D4233DD, 0x2A1462B3)
# OP3, the open podcast prefix analytics service Wavlake uses: it counts the play, then 302s.
OP3_PREFIX = "https://op3.dev/e,pg="
# All copies together, bytes: the theme in Opus and MP3, every other track in Opus 64 kbps.
BUDGET_BYTES = 64 * 1024 * 1024
# Highest true peak of a copy, dBTP.
TRUE_PEAK_DB = -1.5
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")
_PUBKEY_RE = re.compile(r"^[0-9a-f]{64}$")
_GUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_ASSET_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_LOUDNORM_RE = re.compile(r"\{[^{}]*\"input_i\"[^{}]*\}", re.S)

Entry = dict[str, Any]


def load_music(path: Path = MANIFEST) -> list[Entry]:
    """Read the music manifest."""
    return json.loads(path.read_text(encoding="utf-8"))


def _https_on(url: object, hosts: frozenset[str]) -> bool:
    """An https URL on exactly one of the hosts: no user info, no port."""
    parts = urlsplit(str(url))
    return parts.scheme == "https" and parts.netloc in hosts


def _is_count(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value > 0


def _is_number(value: object) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool)


def _bech32_polymod(values: list[int]) -> int:
    check = 1
    for value in values:
        top = check >> 25
        check = (check & 0x1FFFFFF) << 5 ^ value
        for i, gen in enumerate(_BECH32_GEN):
            check ^= gen if (top >> i) & 1 else 0
    return check


def naddr_fields(text: str) -> dict[str, Any] | None:
    """Kind, pubkey and d tag of a NIP-19 naddr; None if it is not one or its checksum fails."""
    hrp, _, data = text.rpartition("1")
    if hrp != "naddr" or len(data) < 7 or any(char not in _BECH32 for char in data):
        return None
    values = [_BECH32.index(char) for char in data]
    expanded = [ord(char) >> 5 for char in hrp] + [0] + [ord(char) & 31 for char in hrp]
    if _bech32_polymod(expanded + values) != 1:
        return None
    raw = bytearray()
    acc = bits = 0
    for value in values[:-6]:
        acc, bits = ((acc << 5) | value) & 0xFFF, bits + 5
        if bits >= 8:
            bits -= 8
            raw.append((acc >> bits) & 0xFF)
    fields: dict[str, Any] = {}
    at = 0
    while at + 2 <= len(raw):
        tag, size = raw[at], raw[at + 1]
        value = bytes(raw[at + 2 : at + 2 + size])
        at += 2 + size
        if tag == 0:
            fields["d"] = value.decode("utf-8", "replace")
        elif tag == 2:
            fields["pubkey"] = value.hex()
        elif tag == 3:
            fields["kind"] = int.from_bytes(value, "big")
    return fields


def _uuid_in(segment: str) -> str | None:
    """The UUID a base64 path segment of a stream.wavlake.com media URL spells out."""
    try:
        text = base64.b64decode(segment + "=" * (-len(segment) % 4), validate=True).decode()
    except (binascii.Error, UnicodeDecodeError):
        return None
    return text if _GUID_RE.match(text) else None


def media_ids(media_url: str) -> dict[str, str]:
    """Track id of a media URL; on stream.wavlake.com also the owner's pubkey and the album id."""
    parts = urlsplit(media_url)
    path = PurePosixPath(parts.path)
    if parts.netloc == CLOUDFRONT and str(path.parent) == "/track" and path.suffix == ".mp3":
        return {"track": path.stem} if _GUID_RE.match(path.stem) else {}
    # /v1/feed-audio/<pubkey>/<album id in base64>/<track id in base64>.mp3
    pieces = parts.path.split("/")
    if parts.netloc != STREAM_HOST or len(pieces) != 6 or pieces[1:3] != ["v1", "feed-audio"]:
        return {}
    album, track = _uuid_in(pieces[4]), _uuid_in(pieces[5].removesuffix(".mp3"))
    if not (album and track and _PUBKEY_RE.match(pieces[3])):
        return {}
    return {"pubkey": pieces[3], "album": album, "track": track}


def page_track(page_url: str, pubkey: str | None = None) -> str | None:
    """The track id a Wavlake track page names: /track/<id>, or /track/naddr1... (its d tag)."""
    path = PurePosixPath(urlsplit(page_url).path)
    if str(path.parent) != "/track":
        return None
    if _GUID_RE.match(path.name):
        return path.name
    fields = naddr_fields(path.name)
    if not fields or fields.get("kind") != TRACK_KIND:
        return None
    if pubkey is not None and fields.get("pubkey") != pubkey:
        return None
    return fields.get("d")


def _validate_ids(index: int, entry: Entry) -> list[str]:
    """The page and the feed belong to the media URL's track and album."""
    ids = media_ids(str(entry["media_url"]))
    if "track" not in ids:
        return [f"[{index}] media_url does not name a Wavlake track"]
    errors: list[str] = []
    if page_track(str(entry["page_url"]), ids.get("pubkey")) != ids["track"]:
        errors.append(f"[{index}] page_url is not the page of the media's track {ids['track']}")
    if "album" in ids:
        feed = naddr_fields(PurePosixPath(urlsplit(str(entry["feed_url"])).path).name) or {}
        album = (feed.get("kind"), feed.get("pubkey"), feed.get("d"))
        if album != (ALBUM_KIND, ids["pubkey"], ids["album"]):
            errors.append(f"[{index}] feed_url is not the feed of the media's album {ids['album']}")
    return errors


def stream_urls(feed_guid: str, media_url: str) -> set[str]:
    """The two OP3 forms in front of a media URL: with its scheme, or without it as feeds do."""
    prefix = f"{OP3_PREFIX}{feed_guid}/"
    return {prefix + media_url, prefix + media_url.removeprefix("https://")}


def _validate_output(index: int, out: object, seen: set[str]) -> list[str]:
    if not isinstance(out, dict) or OUTPUT_KEYS - out.keys():
        return [f"[{index}] output without keys {sorted(OUTPUT_KEYS)}"]
    errors: list[str] = []
    path = str(out["path"])
    suffix = PurePosixPath(path).suffix
    # Only in a copy folder, which the stray check scans.
    if str(PurePosixPath(path).parent) not in COPY_DIRS or not core.is_safe_member(path):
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
    if not _is_count(size) or size > core.MAX_FILE_BYTES:
        errors.append(f"[{index}] output not pinned (bytes): {path}")
    if not _SHA_RE.match(str(out["sha256"])):
        errors.append(f"[{index}] output not pinned (sha256): {path}")
    return errors


def _validate_track(index: int, entry: Entry, pinned: bool) -> list[str]:
    """Problems of one track's own fields: ids, hosts, the OP3 form, the source and the hold."""
    errors: list[str] = []
    if not _ASSET_RE.match(str(entry["asset"])):
        errors.append(f"[{index}] bad asset id: {entry['asset']}")
    for key in ("title", "artist", "album"):
        if not isinstance(entry[key], str) or not entry[key].strip():
            errors.append(f"[{index}] empty {key}")
    if not _is_count(entry["album_tracks"]):
        errors.append(f"[{index}] album_tracks is not the release's number of tracks")
    if not _https_on(entry["page_url"], PAGE_HOSTS):
        errors.append(f"[{index}] page_url is not an https Wavlake page")
    if not _https_on(entry["feed_url"], FEED_HOSTS):
        errors.append(f"[{index}] feed_url is not an https Wavlake feed")
    if not _https_on(entry["media_url"], MEDIA_HOSTS):
        errors.append(f"[{index}] media_url is not on a Wavlake media host")
    else:
        errors.extend(_validate_ids(index, entry))
    guid = str(entry["feed_guid"])
    if not _GUID_RE.match(guid):
        errors.append(f"[{index}] feed_guid is not the album feed's guid")
    if str(entry["stream_url"]) not in stream_urls(guid, str(entry["media_url"])):
        errors.append(
            f"[{index}] stream_url is not the OP3 counter (pg= the feed guid) in front of media_url"
        )
    if "consent" not in str(entry["license"]):
        errors.append(f"[{index}] licence note does not record the artist's consent")
    if not _SHA_RE.match(str(entry["source_sha256"])):
        errors.append(f"[{index}] bad source sha256")
    if not _is_count(entry["source_bytes"]):
        errors.append(f"[{index}] bad source_bytes")
    if not _is_number(entry["duration_s"]) or entry["duration_s"] <= 0:
        errors.append(f"[{index}] bad duration_s")
    if not _is_number(entry["target_lufs"]):
        errors.append(f"[{index}] bad target_lufs")
    lufs = entry["source_lufs"]
    if lufs is None and pinned:
        errors.append(f"[{index}] source loudness not measured (source_lufs)")
    elif lufs is not None and not _is_number(lufs):
        errors.append(f"[{index}] bad source_lufs")
    on_air, hold = entry["on_air"], entry["hold"]
    if not isinstance(on_air, bool) or not isinstance(hold, str):
        errors.append(f"[{index}] on_air must be true or false and hold a text")
        return errors
    if on_air and hold:
        errors.append(f"[{index}] an on-air track carries a hold reason")
    elif not on_air and not hold.strip():
        errors.append(f"[{index}] a held track needs a hold reason")
    return errors + _validate_screen(index, entry) + _validate_slot(index, entry)


def _iso_date(value: object) -> bool:
    """True for a real calendar date written YYYY-MM-DD."""
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return False
    try:
        datetime.date.fromisoformat(value)
    except ValueError:
        return False
    return True


def _validate_screen(index: int, entry: Entry) -> list[str]:
    """The screen that cleared or held the track: an on-air track was screened "on-air"."""
    screen = entry["screen"]
    if not isinstance(screen, dict) or SCREEN_KEYS - screen.keys():
        return [f"[{index}] screen without keys {sorted(SCREEN_KEYS)}"]
    errors: list[str] = []
    if not _iso_date(screen["date"]):
        errors.append(f"[{index}] screen date is not a date (YYYY-MM-DD)")
    for key in ("themes", "by"):
        if not isinstance(screen[key], str) or not screen[key].strip():
            errors.append(f"[{index}] screen {key} is empty")
    verdict = screen["verdict"]
    if entry["on_air"] and verdict != "on-air":
        errors.append(f"[{index}] an on-air track needs the screen verdict on-air, not {verdict}")
    elif not entry["on_air"] and verdict not in HELD_VERDICTS:
        errors.append(f"[{index}] a held track needs the screen verdict hold or ask-felix")
    return errors


def _validate_slot(index: int, entry: Entry) -> list[str]:
    """The track's weeks and night on the radio: an on-air track has weeks, a held one none."""
    weeks, night = entry["weeks"], entry["night"]
    if not isinstance(night, bool):
        return [f"[{index}] night must be true or false"]
    if (
        not isinstance(weeks, list)
        or not all(isinstance(week, int) and not isinstance(week, bool) for week in weeks)
        or any(week not in WEEKS for week in weeks)
        or weeks != sorted(set(weeks))
    ):
        return [f"[{index}] weeks must be distinct weeks of {WEEKS} in order"]
    if entry["on_air"] and not weeks:
        return [f"[{index}] an on-air track plays in at least one week"]
    if not entry["on_air"] and (weeks or night):
        return [f"[{index}] a held track has no weeks and no night"]
    if entry["asset"] == THEME_ASSET and (tuple(weeks) != WEEKS or not night):
        return [f"[{index}] the theme plays every week, day and night"]
    return []


def validate_music(entries: object, pinned: bool = True) -> list[str]:
    """Return the problems of a music manifest; empty means valid. pinned=False skips the pins."""
    if not isinstance(entries, list) or not entries:
        return ["manifest is not a list of tracks"]
    errors: list[str] = []
    seen: set[str] = set()
    assets: set[str] = set()
    releases: dict[str, list[Entry]] = defaultdict(list)
    total = 0
    for i, entry in enumerate(entries):
        if not isinstance(entry, dict):
            errors.append(f"[{i}] not an object")
            continue
        missing = MUSIC_KEYS - entry.keys()
        if missing:
            errors.append(f"[{i}] missing keys: {sorted(missing)}")
            continue
        errors.extend(_validate_track(i, entry, pinned))
        releases[str(entry["feed_guid"])].append(entry)
        if entry["asset"] in assets:
            errors.append(f"[{i}] duplicate asset: {entry['asset']}")
        assets.add(entry["asset"])
        outputs = entry["outputs"]
        if not isinstance(outputs, list):
            errors.append(f"[{i}] outputs is not a list")
            continue
        if entry["on_air"] is True and not outputs:
            errors.append(f"[{i}] no outputs")
        if entry["on_air"] is False and outputs:
            errors.append(f"[{i}] a held track gets no copy")
        for out in outputs:
            problems = _validate_output(i, out, seen)
            if not pinned:
                problems = [p for p in problems if "not pinned" not in p]
            errors.extend(problems)
            if isinstance(out, dict) and _is_count(out.get("bytes")):
                total += out["bytes"]
    for guid, tracks in releases.items():
        if len({str((t["album"], t["feed_url"], t["album_tracks"])) for t in tracks}) > 1:
            errors.append(f"release {guid}: its tracks name different albums, feeds or sizes")
        elif _is_count(tracks[0]["album_tracks"]) and len(tracks) > tracks[0]["album_tracks"]:
            errors.append(f"release {guid}: more tracks than its album_tracks")
    first = entries[0]
    if not isinstance(first, dict) or first.get("asset") != THEME_ASSET or not first.get("on_air"):
        errors.append(f"[0] the theme ({THEME_ASSET}) comes first and stays on air")
    if total > BUDGET_BYTES:
        errors.append(f"the copies take {total} bytes, over the budget of {BUDGET_BYTES}")
    return errors


def sha256_of(path: Path) -> str:
    """Return the sha256 hex digest of a file."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def matches(path: Path, size: int, sha: str) -> bool:
    """True if the file exists with this size and sum."""
    return path.is_file() and path.stat().st_size == size and sha256_of(path) == sha


def _pinned_match(root: Path, out: Entry) -> bool:
    if not _is_count(out["bytes"]) or not _SHA_RE.match(str(out["sha256"])):
        return False
    return matches(root / out["path"], out["bytes"], out["sha256"])


def needs_build(entry: Entry, root: Path = ROOT) -> bool:
    """True if the source loudness is unknown or a copy is missing or differs from its pin."""
    if entry["source_lufs"] is None:
        return True
    return not all(_pinned_match(root, out) for out in entry["outputs"])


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
    """Measure the pinned source and build every copy; returns the entry with the new pins."""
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
    return {**entry, "source_lufs": round(float(measured["input_i"]), 1), "outputs": outputs}


def strays(entries: list[Entry], root: Path = ROOT, dist: Path | None = None) -> list[str]:
    """Files in the copy folders that no on-air track names, in order.

    A copy built before its track was held, or a leftover of a broken build: the game never
    loads it, but the asset server hosts the folders as they are. Without dist: the copy
    folders below root (COPY_DIRS), as repo paths. With dist, a production build: its copy
    folders (BUILD_COPY_DIRS), as paths below it. Names compare without case, so on a Windows
    disk a pinned copy is never taken for a stray.
    """
    if dist is None:
        base, folders, drop = root, COPY_DIRS, ""
    else:
        base, folders, drop = dist, BUILD_COPY_DIRS, PUBLIC_PREFIX
    wanted = {
        str(out["path"]).removeprefix(drop).casefold()
        for entry in entries
        if entry["on_air"] is True
        for out in entry["outputs"]
    }
    found: list[str] = []
    for folder in folders:
        here = base / folder
        if not here.is_dir():
            continue
        for path in here.rglob("*"):
            name = f"{folder}/{path.relative_to(here).as_posix()}"
            if path.is_file() and name.casefold() not in wanted:
                found.append(name)
    return sorted(found)


def _label(dist: Path, root: Path) -> str:
    """A build's name in messages: its repo path below root, else its absolute path."""
    dist, root = dist.resolve(), root.resolve()
    return dist.relative_to(root).as_posix() if dist.is_relative_to(root) else dist.as_posix()


def prune(entries: list[Entry], root: Path = ROOT) -> list[str]:
    """Delete the strays (strays()) and return their paths; a pinned copy and a build stay."""
    removed = strays(entries, root)
    for name in removed:
        (root / name).unlink()
        log.info("removed %s: no on-air track names it", name)
    return removed


def check(entries: list[Entry], root: Path = ROOT, dists: Sequence[Path] = ()) -> list[str]:
    """Return the problems of the copies: missing or differing from their pin, and the strays.

    Strays count in the copy folders and in every production build checked: root's own
    (DIST_DIR, if built) and each of dists (--dist), which must hold an index.html and none of
    the app's sources (SOURCE_MARKERS). Of a build
    only its copy folders are read. --prune removes only the strays of the copy folders; a
    build is never changed here, it is built again or deleted.
    """
    problems = [
        f"missing or changed: {out['path']}"
        for entry in entries
        for out in entry["outputs"]
        if not matches(root / out["path"], out["bytes"], out["sha256"])
    ]
    problems += [f"no on-air track names it (--prune): {name}" for name in strays(entries, root)]
    own = (root / DIST_DIR).resolve()
    named = {dist.resolve() for dist in dists}
    for dist in [own, *sorted(named - {own})]:
        label = _label(dist, root)
        if dist in named and not (dist / "index.html").is_file():
            problems.append(f"not a production build, no index.html (--dist): {label}")
            continue
        if dist in named and any((dist / name).exists() for name in SOURCE_MARKERS):
            problems.append(f"not a production build, the app's sources (--dist): {label}")
            continue
        if not dist.is_dir():
            continue
        again = f"build the app again or delete {label}"
        problems += [
            f"no on-air track names it ({again}): {label}/{name}"
            for name in strays(entries, root, dist)
        ]
    return problems


def render(entries: list[Entry]) -> str:
    """Serialise the manifest the way it is committed."""
    return json.dumps(entries, indent=1, ensure_ascii=False) + "\n"


def soundtrack(entries: list[Entry]) -> list[Entry]:
    """The game's view of the on-air tracks, theme first: no held track, no source data.

    Weeks and night go along: music.json is the one source of WEB5 FM's week and night
    playlists (the game's rotation reads them from the data file this view becomes).
    """
    return [
        {
            "id": entry["asset"],
            "title": entry["title"],
            "artist": entry["artist"],
            "album": entry["album"],
            "pageUrl": entry["page_url"],
            "streamUrl": entry["stream_url"],
            "fallback": [
                {"path": out["path"].removeprefix(PUBLIC_PREFIX), "type": MIME_TYPES[out["codec"]]}
                for out in entry["outputs"]
            ],
            "durationS": entry["duration_s"],
            "streamGainDb": round(float(entry["target_lufs"]) - float(entry["source_lufs"]), 1),
            "weeks": list(entry["weeks"]),
            "night": entry["night"],
        }
        for entry in entries
        if entry["on_air"] is True
    ]


DATA_HEAD = """/**
 * Generated by tools/assets/music.py from tools/assets/music.json; do not edit by hand.
 * The soundtrack: Zazawowow's songs on Wavlake that are on air in the game, the theme first
 * (Felix, 2026-12-09). Each streams from Wavlake through the OP3 play counter, so every play
 * counts for the artist; a copy below the asset base plays only when the stream fails. Held
 * tracks ("on_air": false in music.json) are never written here. Weeks and night place each
 * track on WEB5 FM (rotation.ts): a week's playlist, and at night only its night tracks.
 */

/** One track of the soundtrack. */
export interface SoundtrackTrack {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  /** Track page on Wavlake: listen and support (value for value, no affiliate). */
  readonly pageUrl: string;
  /** The album feed's media URL behind the OP3 counter (pg= the feed's guid). */
  readonly streamUrl: string;
  /** Copies below the asset base, in order of preference. */
  readonly fallback: readonly { readonly path: string; readonly type: string }[];
  readonly durationS: number;
  /** Stream gain to the level of the copy: copy target minus source loudness, dB. */
  readonly streamGainDb: number;
  /** The cohort weeks (1 to 6) whose playlist carries the track. */
  readonly weeks: readonly number[];
  /** True if the track also plays at night (the town's lamps on). */
  readonly night: boolean;
}

export const SOUNDTRACK: readonly SoundtrackTrack[] = [
"""
# Longest line of the generated file, characters (the house limit for code).
DATA_WIDTH = 100


def _ts_string(value: str) -> str:
    """A TypeScript string literal: single quotes, double quotes around an apostrophe."""
    if "'" in value and '"' not in value:
        return json.dumps(value, ensure_ascii=False)
    return "'" + value.replace("\\", "\\\\").replace("'", "\\'") + "'"


def _chunks(text: str, width: int) -> list[str]:
    """Cut text after slashes into pieces of at most width characters, and before an inner URL.

    A run without a slash that is longer than width (an naddr) fills its piece and goes on.
    """
    pieces: list[str] = []
    piece = ""
    for token in re.findall(r"https://|[^/]*/|[^/]+$", text):
        if piece and (token == "https://" or len(piece) + len(token) > width >= len(token)):
            pieces.append(piece)
            piece = ""
        while len(piece) + len(token) > width:
            cut = width - len(piece)
            pieces.append(piece + token[:cut])
            piece, token = "", token[cut:]
        piece += token
    return [*pieces, piece] if piece else pieces


def _ts_property(key: str, value: str, indent: str) -> list[str]:
    """One string property; a long one goes on the next lines, cut after slashes."""
    line = f"{indent}{key}: {_ts_string(value)},"
    if len(line) <= DATA_WIDTH:
        return [line]
    inner = indent + "  "
    pieces = _chunks(value, DATA_WIDTH - len(inner) - 4)
    body = [f"{inner}{_ts_string(piece)} +" for piece in pieces]
    body[-1] = body[-1].removesuffix(" +") + ","
    return [f"{indent}{key}:", *body]


def render_soundtrack(entries: list[Entry]) -> str:
    """The TypeScript module with the on-air tracks, as write_data() commits it."""
    lines: list[str] = []
    for track in soundtrack(entries):
        lines.append("  {")
        for key in ("id", "title", "artist", "album", "pageUrl", "streamUrl"):
            lines += _ts_property(key, track[key], "    ")
        copies = [
            f"{{ path: {_ts_string(copy['path'])}, type: {_ts_string(copy['type'])} }}"
            for copy in track["fallback"]
        ]
        one = f"    fallback: [{', '.join(copies)}],"
        if len(one) <= DATA_WIDTH:
            lines.append(one)
        else:
            lines.append("    fallback: [")
            for text, copy in zip(copies, track["fallback"], strict=True):
                if len(f"      {text},") <= DATA_WIDTH:
                    lines.append(f"      {text},")
                    continue
                lines.append("      {")
                lines += _ts_property("path", copy["path"], "        ")
                lines += _ts_property("type", copy["type"], "        ")
                lines.append("      },")
            lines.append("    ],")
        lines.append(f"    durationS: {track['durationS']:g},")
        lines.append(f"    streamGainDb: {track['streamGainDb']:g},")
        lines.append(f"    weeks: [{', '.join(str(week) for week in track['weeks'])}],")
        lines.append(f"    night: {'true' if track['night'] else 'false'},")
        lines.append("  },")
    return DATA_HEAD + "\n".join(lines) + "\n];\n"


def write_data(entries: list[Entry], path: Path = DATA_FILE) -> None:
    """Write the game's soundtrack data from the manifest."""
    path.write_text(render_soundtrack(entries), encoding="utf-8", newline="\n")
    log.info("wrote %s (%d tracks on air)", path.name, len(soundtrack(entries)))


def data_current(entries: list[Entry], path: Path = DATA_FILE) -> bool:
    """True if the committed data file is what the manifest renders."""
    return path.is_file() and path.read_text(encoding="utf-8") == render_soundtrack(entries)


def main(argv: list[str] | None = None) -> int:
    """Build, pin, prune or verify the music copies and the game's soundtrack data."""
    parser = argparse.ArgumentParser(prog="tools.assets.music", description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="only verify copies and data file")
    mode.add_argument("--pin", action="store_true", help="write sizes, sums and the data file")
    mode.add_argument(
        "--prune", action="store_true", help="only remove files no on-air track names"
    )
    mode.add_argument("--data", action="store_true", help="only write the data file")
    parser.add_argument(
        "--root", type=Path, default=ROOT, help="checkout with the source and asset folders"
    )
    parser.add_argument(
        "--dist",
        action="append",
        type=Path,
        default=[],
        metavar="BUILD",
        help="also check this production build, anywhere on the disk (repeatable)",
    )
    args = parser.parse_args(argv)
    if args.dist and (args.pin or args.prune or args.data):
        parser.error("--dist goes with --check or the plain run: no mode changes a build")
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    entries = load_music()
    errors = validate_music(entries, pinned=not args.pin)
    for error in errors:
        log.error(error)
    if errors:
        return 1
    if args.data:
        write_data(entries)
        return 0
    if args.prune:
        log.info("%d files removed from the copy folders", len(prune(entries, args.root)))
        return 0
    if args.check:
        problems = check(entries, args.root, args.dist)
        for problem in problems:
            log.error(problem)
        current = data_current(entries)
        if not current:
            log.error("%s is out of date (run with --data)", DATA_FILE.name)
        if not problems and current:
            copies = sum(len(e["outputs"]) for e in entries)
            log.info(
                "%d music copies in place, no other file in the copy folders (public/ and"
                " the builds'), data current",
                copies,
            )
        return 0 if not problems and current else 1
    built = [
        build(entry, args.root) if needs_build(entry, args.root) else entry for entry in entries
    ]
    if args.pin:
        errors = validate_music(built)
        for error in errors:
            log.error(error)
        if errors:
            return 1
        MANIFEST.write_text(render(built), encoding="utf-8", newline="\n")
        write_data(built)
        # A track just held loses its copy here.
        prune(built, args.root)
        log.info("pinned %s", MANIFEST.name)
        return 0
    # Without --pin the new copies must equal the pinned ones (the encode is bit-exact).
    problems = check(entries, args.root, args.dist)
    for problem in problems:
        log.error(problem)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
