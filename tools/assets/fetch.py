"""Network and file side: resolve the catalog, download by manifest, verify hashes."""

import hashlib
import json
import logging
import zipfile
from collections.abc import Callable
from itertools import groupby
from pathlib import Path
from urllib.parse import urljoin, urlsplit

import httpx

from . import catalog, core
from .core import Entry

log = logging.getLogger("assets")

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = Path(__file__).with_name("manifest.json")
CACHE = ROOT / ".cache" / "assets"
USER_AGENT = "secsim-assets/0.1"
API = "https://api.polyhaven.com/files/"
MAX_REDIRECTS = 3

Skipped = list[tuple[str, str]]


class SkipError(Exception):
    """An asset cannot be fetched under the rules; it is skipped and reported."""


def make_client() -> httpx.Client:
    """Create the HTTP client: generic user agent, redirects handled by hand."""
    headers = {"User-Agent": USER_AGENT}
    return httpx.Client(headers=headers, timeout=120.0, follow_redirects=False)


def hash_file(path: Path, algo: str = "sha256") -> str:
    """Return the hex digest of a file."""
    digest = hashlib.new(algo)
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def download_file(client: httpx.Client, url: str, dest: Path) -> None:
    """Stream url to dest. Refuses foreign hosts, redirects to them, and oversize bodies."""
    for _ in range(MAX_REDIRECTS + 1):
        if not core.is_allowed_url(url):
            raise SkipError(f"host not allowed: {urlsplit(url).hostname}")
        with client.stream("GET", url) as response:
            if response.is_redirect:
                url = urljoin(url, response.headers.get("location", ""))
                continue
            if response.status_code != 200:
                raise SkipError(f"HTTP {response.status_code} for {url}")
            declared = int(response.headers.get("content-length", "0"))
            if declared > core.MAX_FILE_BYTES:
                raise SkipError(f"file too large: {declared} bytes for {url}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            part = dest.with_name(dest.name + ".part")
            written = 0
            with part.open("wb") as handle:
                for chunk in response.iter_bytes(1 << 16):
                    written += len(chunk)
                    if written > core.MAX_FILE_BYTES:
                        handle.close()
                        part.unlink()
                        raise SkipError(f"file too large: over {written} bytes for {url}")
                    handle.write(chunk)
            part.replace(dest)
            return
    raise SkipError(f"too many redirects for {url}")


def fetch_polyhaven_files(client: httpx.Client, asset: str) -> dict:
    """Return the Poly Haven file listing of an asset."""
    response = client.get(API + asset)
    if response.status_code != 200:
        raise SkipError(f"HTTP {response.status_code} for {API}{asset}")
    data = response.json()
    if not isinstance(data, dict) or not data:
        raise SkipError(f"empty file listing for {asset}")
    return data


def cache_zip_path(url: str) -> Path:
    """Return the cache location of an ambientCG zip, one directory per asset file."""
    file_name = urlsplit(url).query.removeprefix("file=")
    if not core.is_safe_member(file_name) or not file_name.endswith(".zip"):
        raise SkipError(f"bad zip name: {file_name}")
    return CACHE / "ambientcg" / file_name.removesuffix(".zip") / file_name


def ensure_zip(client: httpx.Client, url: str) -> Path:
    """Download an ambientCG zip into the cache unless it is already there."""
    path = cache_zip_path(url)
    if not path.exists():
        log.info("download %s", url)
        download_file(client, url, path)
    return path


def extract_member(zip_path: Path, member: str, dest: Path) -> None:
    """Write one checked zip member to dest. Never uses extractall, never runs anything."""
    if not core.is_safe_member(member) or not core.has_kept_ext(member):
        raise SkipError(f"unsafe or unwanted zip member: {member}")
    with zipfile.ZipFile(zip_path) as archive:
        info = archive.getinfo(member)
        if info.file_size > core.MAX_FILE_BYTES:
            raise SkipError(f"zip member too large: {member} {info.file_size} bytes")
        dest.parent.mkdir(parents=True, exist_ok=True)
        with archive.open(info) as source:
            dest.write_bytes(source.read(core.MAX_FILE_BYTES + 1))


def plan_ambientcg(client: httpx.Client, asset: str, name: str, kind: str) -> list[Entry]:
    """Plan an ambientCG asset by reading the member list of its zip."""
    url = core.ambientcg_url(asset, "2K-JPG.zip" if kind == "texture" else "2K-HDR.zip")
    with zipfile.ZipFile(ensure_zip(client, url)) as archive:
        sizes = {info.filename: info.file_size for info in archive.infolist()}
    if kind == "texture":
        picked = core.pick_ambientcg_texture_members(list(sizes))
    else:
        member = core.pick_ambientcg_hdri_member(list(sizes))
        picked = {member.rsplit(".", 1)[1].lower(): member}
    entries = []
    for rel, member in picked.items():
        path = core.build_target_path(kind, name, rel)
        entry = core._entry(asset, kind, "ambientcg", url, path, sizes[member])
        entries.append(entry | {"member": member})
    return entries


def resolve_catalog(client: httpx.Client) -> tuple[list[Entry], Skipped]:
    """Turn the catalog into manifest entries (without sha256) via API and zip listings."""
    jobs: list[tuple[str, str, Callable[[], list[Entry]]]] = []

    def polyhaven(items: dict[str, str], plan: Callable[..., list[Entry]]) -> None:
        for asset, name in items.items():
            jobs.append(
                (asset, name, lambda a=asset, n=name: plan(a, n, fetch_polyhaven_files(client, a)))
            )

    def ambientcg(items: dict[str, str], kind: str) -> None:
        for asset, name in items.items():
            jobs.append((asset, name, lambda a=asset, n=name: plan_ambientcg(client, a, n, kind)))

    polyhaven(catalog.POLYHAVEN_TEXTURES, core.plan_polyhaven_texture)
    ambientcg(catalog.AMBIENTCG_TEXTURES, "texture")
    polyhaven(catalog.POLYHAVEN_HDRIS, core.plan_polyhaven_hdri)
    ambientcg(catalog.AMBIENTCG_HDRIS, "hdri")
    polyhaven(catalog.POLYHAVEN_MODELS, core.plan_polyhaven_model)
    for asset, item in catalog.POLYPIZZA_MODELS.items():
        jobs.append((asset, asset, lambda a=asset, i=item: [core.plan_polypizza_model(a, i)]))

    entries: list[Entry] = []
    skipped: Skipped = []
    for asset, _name, job in jobs:
        try:
            planned = job()
            too_big = [e for e in planned if e["bytes"] > core.MAX_FILE_BYTES]
            if too_big:
                raise SkipError(f"file too large: {too_big[0]['bytes']} bytes {too_big[0]['url']}")
            entries.extend(planned)
        except (SkipError, KeyError, ValueError, httpx.HTTPError, zipfile.BadZipFile) as exc:
            skipped.append((asset, f"{type(exc).__name__}: {exc}"))
    return entries, skipped


def _matches(path: Path, entry: Entry) -> bool:
    """Return True if the file on disk is the one the entry describes."""
    if not path.is_file() or path.stat().st_size != entry["bytes"]:
        return False
    if entry["sha256"]:
        return hash_file(path) == entry["sha256"]
    if entry.get("md5"):
        return hash_file(path, "md5") == entry["md5"]
    return False


def ensure_entry(client: httpx.Client, entry: Entry) -> bool:
    """Make the file of one entry present and verified. Returns True if it was fetched."""
    dest = ROOT / entry["path"]
    if _matches(dest, entry):
        return False
    if "member" in entry:
        extract_member(ensure_zip(client, entry["url"]), entry["member"], dest)
    else:
        log.info("download %s", entry["url"])
        download_file(client, entry["url"], dest)
    has_reference = bool(entry["sha256"] or entry.get("md5"))
    if dest.stat().st_size != entry["bytes"] or (has_reference and not _matches(dest, entry)):
        dest.unlink()
        raise SkipError(f"size or hash mismatch for {entry['path']}")
    return True


def ensure_all(client: httpx.Client, entries: list[Entry]) -> tuple[list[Entry], Skipped, int]:
    """Fetch asset by asset under the total size limit. Returns (done, skipped, fetched)."""
    done: list[Entry] = []
    skipped: Skipped = []
    total = fetched = 0
    for asset, group in groupby(entries, key=lambda e: e["asset"]):
        files = list(group)
        size = sum(e["bytes"] for e in files)
        try:
            if total + size > core.MAX_TOTAL_BYTES:
                raise SkipError(f"total would exceed limit: {total + size} bytes")
            for entry in files:
                fetched += ensure_entry(client, entry)
                entry["sha256"] = entry["sha256"] or hash_file(ROOT / entry["path"])
        except (SkipError, KeyError, httpx.HTTPError, zipfile.BadZipFile, OSError) as exc:
            skipped.append((asset, f"{type(exc).__name__}: {exc}"))
            continue
        total += size
        done.extend(files)
    return done, skipped, fetched


def load_manifest() -> list[Entry]:
    """Load and validate the manifest."""
    entries = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else []
    errors = core.validate_manifest(entries)
    if errors:
        raise ValueError("invalid manifest: " + "; ".join(errors[:5]))
    return entries


def write_manifest(entries: list[Entry]) -> None:
    """Write the manifest without transient keys."""
    clean = [{k: v for k, v in entry.items() if k != "md5"} for entry in entries]
    errors = core.validate_manifest(clean)
    if errors:
        raise ValueError("refusing to write invalid manifest: " + "; ".join(errors[:5]))
    MANIFEST.write_text(json.dumps(clean, indent=2) + "\n", encoding="utf-8")


def run(resolve: bool) -> int:
    """Fetch everything. With resolve, rebuild the manifest from the catalog first."""
    skipped: Skipped = []
    with make_client() as client:
        if resolve:
            entries, skipped = resolve_catalog(client)
        else:
            entries = load_manifest()
            if not entries:
                log.error("manifest is empty, run with --resolve first")
                return 1
        done, more, fetched = ensure_all(client, entries)
    skipped += more
    if resolve:
        write_manifest(done)
    total = sum(e["bytes"] for e in done)
    log.info("%d files ok (%d fetched now), %.1f MB", len(done), fetched, total / 1e6)
    for asset, reason in skipped:
        log.warning("SKIPPED %s: %s", asset, reason)
    return 1 if skipped else 0
