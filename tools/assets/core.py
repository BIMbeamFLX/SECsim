"""Pure helpers: path safety, manifest validation, target paths, source parsing. No I/O."""

import re
from pathlib import PurePosixPath
from typing import Any
from urllib.parse import urlsplit

ALLOWED_HOSTS = frozenset(
    {
        "api.polyhaven.com",
        "dl.polyhaven.org",
        "ambientcg.com",
        # ambientcg.com/get redirects here; approved by the owner as its download host.
        "acg-download.struffelproductions.com",
        # Poly Pizza model files (Quaternius figures and cars, CC0).
        "static.poly.pizza",
    }
)
KEEP_EXT = frozenset({"jpg", "png", "hdr", "exr", "gltf", "bin", "glb"})
MAX_FILE_BYTES = 60 * 1024 * 1024
MAX_TOTAL_BYTES = 700 * 1024 * 1024
ASSET_ROOT = "apps/web/public/assets"
# Raw model downloads are build inputs for tools/blender, never shipped: kept outside public/.
SOURCE_ROOT = "assets-incoming/polyhaven"
LICENSE = "CC0-1.0"
KIND_ROOTS = {
    "texture": f"{ASSET_ROOT}/textures",
    "hdri": f"{ASSET_ROOT}/hdri",
    "model": f"{SOURCE_ROOT}/models",
}
SOURCES = frozenset({"polyhaven", "ambientcg", "polypizza"})
# Raw model downloads of sources other than Poly Haven: one folder per model id.
MODEL_SOURCE_ROOTS = {"polypizza": "assets-incoming/polypizza"}
POLYPIZZA_PAGE = "https://poly.pizza/m/"
MANIFEST_KEYS = frozenset(
    {"asset", "kind", "source", "page_url", "url", "license", "path", "bytes", "sha256"}
)

# Poly Haven API map name -> target file stem.
POLYHAVEN_MAPS = {"Diffuse": "diff", "nor_gl": "nor", "arm": "arm"}
# ambientCG zip member suffix -> target file stem.
AMBIENTCG_MAPS = {
    "Color": "diff",
    "NormalGL": "nor",
    "Roughness": "rough",
    "AmbientOcclusion": "ao",
}

_NAME_RE = re.compile(r"^[a-z0-9_]+$")
_MODEL_ID_RE = re.compile(r"^[A-Za-z0-9]+$")
_SHA_RE = re.compile(r"^[0-9a-f]{64}$")

Entry = dict[str, Any]


def is_allowed_url(url: str) -> bool:
    """Return True if url is https on one of the allowed hosts."""
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.hostname in ALLOWED_HOSTS


def is_safe_member(name: str) -> bool:
    """Return True if a zip member or include path is relative and stays inside its root."""
    if not name or "\\" in name or "\x00" in name or ":" in name:
        return False
    if name.startswith("/"):
        return False
    parts = name.split("/")
    return all(part not in ("", ".", "..") for part in parts)


def has_kept_ext(name: str) -> bool:
    """Return True if the file type is one we keep."""
    return PurePosixPath(name).suffix.lower().lstrip(".") in KEEP_EXT


def build_target_path(kind: str, name: str, rel: str | None = None) -> str:
    """Build the repo-relative target path for a file of an asset."""
    if kind not in KIND_ROOTS:
        raise ValueError(f"unknown kind: {kind}")
    if not _NAME_RE.match(name):
        raise ValueError(f"bad registry name: {name}")
    base = PurePosixPath(KIND_ROOTS[kind])
    if kind == "hdri":
        if rel not in ("hdr", "exr"):
            raise ValueError(f"bad hdri extension: {rel}")
        return str(base / f"{name}.{rel}")
    if rel is None or not is_safe_member(rel) or not has_kept_ext(rel):
        raise ValueError(f"unsafe or unwanted file: {rel}")
    return str(base / name / rel)


def path_root(kind: str, source: str) -> str:
    """Folder a manifest entry of this kind and source must live in ('?' if none)."""
    if kind == "model" and source in MODEL_SOURCE_ROOTS:
        return MODEL_SOURCE_ROOTS[source]
    return KIND_ROOTS.get(kind, "?")


def validate_manifest(entries: object) -> list[str]:
    """Return a list of problems found in a manifest; empty means valid."""
    if not isinstance(entries, list):
        return ["manifest is not a list"]
    errors: list[str] = []
    seen: set[str] = set()
    for i, entry in enumerate(entries):
        if not isinstance(entry, dict):
            errors.append(f"[{i}] not an object")
            continue
        missing = MANIFEST_KEYS - entry.keys()
        if missing:
            errors.append(f"[{i}] missing keys: {sorted(missing)}")
            continue
        path = str(entry["path"])
        prefix = f"{path_root(str(entry['kind']), str(entry['source']))}/"
        if entry["kind"] not in KIND_ROOTS:
            errors.append(f"[{i}] bad kind: {entry['kind']}")
        elif not path.startswith(prefix) or not is_safe_member(path) or not has_kept_ext(path):
            errors.append(f"[{i}] bad path: {path}")
        if path in seen:
            errors.append(f"[{i}] duplicate path: {path}")
        seen.add(path)
        if entry["source"] not in SOURCES:
            errors.append(f"[{i}] bad source: {entry['source']}")
        if not is_allowed_url(str(entry["url"])):
            errors.append(f"[{i}] url not allowed: {entry['url']}")
        if entry["license"] != LICENSE:
            errors.append(f"[{i}] bad license: {entry['license']}")
        size = entry["bytes"]
        if not isinstance(size, int) or isinstance(size, bool) or not 0 < size <= MAX_FILE_BYTES:
            errors.append(f"[{i}] bad bytes: {size}")
        if not _SHA_RE.match(str(entry["sha256"])):
            errors.append(f"[{i}] bad sha256")
        member = entry.get("member")
        if member is not None and not is_safe_member(str(member)):
            errors.append(f"[{i}] unsafe member: {member}")
    return errors


def _entry(asset: str, kind: str, source: str, url: str, path: str, size: int) -> Entry:
    """Build a manifest entry without a hash."""
    pages = {
        "polyhaven": f"https://polyhaven.com/a/{asset}",
        "ambientcg": f"https://ambientcg.com/view?id={asset}",
        "polypizza": POLYPIZZA_PAGE,
    }
    return {
        "asset": asset,
        "kind": kind,
        "source": source,
        "page_url": pages[source],
        "url": url,
        "license": LICENSE,
        "path": path,
        "bytes": size,
        "sha256": "",
    }


def _polyhaven_file(node: object, what: str) -> tuple[str, int, str]:
    """Extract (url, size, md5) from a Poly Haven file node."""
    if not isinstance(node, dict) or "url" not in node or "size" not in node:
        raise KeyError(f"not listed by the API: {what}")
    return str(node["url"]), int(node["size"]), str(node.get("md5", ""))


def _dig(data: object, *keys: str) -> object:
    """Walk nested dicts; return None if any key is missing."""
    for key in keys:
        if not isinstance(data, dict):
            return None
        data = data.get(key)
    return data


def plan_polyhaven_texture(asset: str, name: str, files: dict[str, Any]) -> list[Entry]:
    """Plan the three 2K JPG maps of a Poly Haven texture. Entries carry a transient 'md5'."""
    entries = []
    for api_map, stem in POLYHAVEN_MAPS.items():
        what = f"{api_map}/2k/jpg"
        url, size, md5 = _polyhaven_file(_dig(files, api_map, "2k", "jpg"), what)
        path = build_target_path("texture", name, f"{stem}.jpg")
        entries.append(_entry(asset, "texture", "polyhaven", url, path, size) | {"md5": md5})
    return entries


def plan_polyhaven_hdri(asset: str, name: str, files: dict[str, Any]) -> list[Entry]:
    """Plan the 2K HDRI of a Poly Haven sky: .hdr if listed, else .exr."""
    for ext in ("hdr", "exr"):
        node = _dig(files, "hdri", "2k", ext)
        if node is not None:
            url, size, md5 = _polyhaven_file(node, f"hdri/2k/{ext}")
            path = build_target_path("hdri", name, ext)
            return [_entry(asset, "hdri", "polyhaven", url, path, size) | {"md5": md5}]
    raise KeyError("not listed by the API: hdri/2k/hdr|exr")


def plan_polyhaven_model(asset: str, name: str, files: dict[str, Any]) -> list[Entry]:
    """Plan the glTF (1k textures) of a Poly Haven model with all listed include files."""
    node = _dig(files, "gltf", "1k", "gltf")
    url, size, md5 = _polyhaven_file(node, "gltf/1k/gltf")
    gltf_name = PurePosixPath(urlsplit(url).path).name
    planned = [(gltf_name, url, size, md5)]
    includes = _dig(node, "include") or {}
    if not isinstance(includes, dict):
        raise KeyError("gltf/1k/gltf include is not an object")
    for rel in sorted(includes):
        planned.append((rel, *_polyhaven_file(includes[rel], f"include {rel}")))
    entries = []
    for rel, file_url, file_size, file_md5 in planned:
        path = build_target_path("model", name, rel)
        entry = _entry(asset, "model", "polyhaven", file_url, path, file_size)
        entries.append(entry | {"md5": file_md5})
    return entries


def plan_polypizza_model(asset: str, item: dict[str, Any]) -> Entry:
    """Plan the GLB of a Poly Pizza model from its catalog item (id, url, bytes, sha256)."""
    model_id = str(item["id"])
    if not _MODEL_ID_RE.match(model_id):
        raise ValueError(f"bad Poly Pizza id: {model_id}")
    path = f"{MODEL_SOURCE_ROOTS['polypizza']}/{model_id}/model.glb"
    entry = _entry(asset, "model", "polypizza", str(item["url"]), path, int(item["bytes"]))
    return entry | {"page_url": POLYPIZZA_PAGE + model_id, "sha256": str(item["sha256"])}


def ambientcg_url(asset: str, variant: str) -> str:
    """Build the ambientCG download URL for a file variant such as '1K-JPG.zip'."""
    return f"https://ambientcg.com/get?file={asset}_{variant}"


def pick_ambientcg_texture_members(members: list[str]) -> dict[str, str]:
    """Map target file names (diff.jpg, ...) to zip member names. Raises if a map is missing."""
    picked: dict[str, str] = {}
    for member in members:
        if not is_safe_member(member) or "/" in member:
            continue
        stem = PurePosixPath(member).stem
        if PurePosixPath(member).suffix.lower() != ".jpg" or "_" not in stem:
            continue
        target = AMBIENTCG_MAPS.get(stem.rsplit("_", 1)[1])
        if target and f"{target}.jpg" not in picked:
            picked[f"{target}.jpg"] = member
    for required in ("diff.jpg", "nor.jpg", "rough.jpg"):
        if required not in picked:
            raise KeyError(f"zip has no map for {required}")
    return picked


def pick_ambientcg_hdri_member(members: list[str]) -> str:
    """Pick the HDRI file inside an ambientCG zip: .hdr preferred, else .exr."""
    for ext in (".hdr", ".exr"):
        for member in sorted(members):
            if is_safe_member(member) and member.lower().endswith(ext):
                return member
    raise KeyError("zip has no .hdr or .exr")
