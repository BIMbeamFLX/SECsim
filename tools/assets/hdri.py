"""Radiance .hdr (RGBE) read, box downsample and write, for the smaller sky files per tier."""

import logging
from pathlib import Path

import numpy as np

log = logging.getLogger("assets")

# Widths the client asks for, one per quality tier (sky.ts HDRI_WIDTH).
HDRI_WIDTHS = (1024, 512, 256)
_MIN_RUN = 4
_MAX_RUN = 127
_MAX_LITERAL = 128


def _parse_header(data: bytes) -> tuple[int, int, int]:
    """Return (width, height, offset of the pixel data) of an RGBE file."""
    end = data.find(b"\n\n")
    if not data.startswith(b"#?") or end < 0:
        raise ValueError("not a Radiance file")
    if b"FORMAT=32-bit_rle_rgbe" not in data[:end]:
        raise ValueError("only 32-bit_rle_rgbe is supported")
    line_end = data.index(b"\n", end + 2)
    parts = data[end + 2 : line_end].split()
    if len(parts) != 4 or parts[0] != b"-Y" or parts[2] != b"+X":
        raise ValueError(f"unsupported orientation: {data[end + 2 : line_end]!r}")
    return int(parts[3]), int(parts[1]), line_end + 1


def decode_rgbe(data: bytes) -> np.ndarray:
    """Decode an RGBE file to linear float32 RGB, shape (height, width, 3), row 0 on top."""
    width, height, pos = _parse_header(data)
    raw = np.frombuffer(data, dtype=np.uint8)
    pixels = np.zeros((height, 4, width), dtype=np.uint8)
    for y in range(height):
        marker = data[pos : pos + 4]
        rle = 8 <= width <= 0x7FFF and marker[:2] == b"\x02\x02" and marker[2] < 128
        if not rle:
            flat = raw[pos : pos + width * 4].reshape(width, 4)
            pixels[y] = flat.T
            pos += width * 4
            continue
        if (marker[2] << 8 | marker[3]) != width:
            raise ValueError(f"scanline {y}: wrong width")
        pos += 4
        for channel in range(4):
            x = 0
            while x < width:
                count = data[pos]
                pos += 1
                if count > 128:
                    count -= 128
                    pixels[y, channel, x : x + count] = data[pos]
                    pos += 1
                else:
                    pixels[y, channel, x : x + count] = raw[pos : pos + count]
                    pos += count
                x += count
            if x != width:
                raise ValueError(f"scanline {y}: run overflows the line")
    mantissa = pixels[:, :3, :].astype(np.float32)
    exponent = pixels[:, 3, :].astype(np.int32)
    scale = np.where(exponent > 0, np.ldexp(1.0, exponent - 136), 0.0).astype(np.float32)
    rgb = (mantissa + 0.5) * scale[:, None, :]
    return np.ascontiguousarray(rgb.transpose(0, 2, 1))


def _encode_channel(values: bytes) -> bytes:
    """Run-length encode one channel of a scanline the way Radiance does."""
    out = bytearray()
    count = len(values)
    i = 0
    while i < count:
        run_start, run_length = count, 0
        j = i
        while j < count:
            k = j + 1
            while k < count and values[k] == values[j] and k - j < _MAX_RUN:
                k += 1
            if k - j >= _MIN_RUN:
                run_start, run_length = j, k - j
                break
            j = k
        while i < run_start:
            chunk = min(_MAX_LITERAL, run_start - i)
            out.append(chunk)
            out += values[i : i + chunk]
            i += chunk
        if run_length:
            out.append(128 + run_length)
            out.append(values[run_start])
            i = run_start + run_length
    return bytes(out)


def encode_rgbe(rgb: np.ndarray) -> bytes:
    """Encode linear float RGB, shape (height, width, 3), as a run-length RGBE file."""
    height, width, _ = rgb.shape
    peak = rgb.max(axis=2)
    fraction, exponent = np.frexp(peak)
    visible = peak > 1e-32
    scale = np.where(visible, fraction * 256.0 / np.where(visible, peak, 1.0), 0.0)
    mantissa = np.clip(rgb * scale[:, :, None], 0, 255).astype(np.uint8)
    rgbe = np.zeros((height, width, 4), dtype=np.uint8)
    rgbe[:, :, :3] = mantissa
    rgbe[:, :, 3] = np.where(visible, exponent + 128, 0).astype(np.uint8)
    header = f"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {height} +X {width}\n".encode()
    body = bytearray(header)
    rle = 8 <= width <= 0x7FFF
    for y in range(height):
        if not rle:
            body += rgbe[y].tobytes()
            continue
        body += bytes((2, 2, width >> 8, width & 0xFF))
        for channel in range(4):
            body += _encode_channel(rgbe[y, :, channel].tobytes())
    return bytes(body)


def downsample(rgb: np.ndarray, factor: int) -> np.ndarray:
    """Average blocks of factor x factor pixels in linear light."""
    height, width, _ = rgb.shape
    rows, cols = height // factor, width // factor
    blocks = rgb[: rows * factor, : cols * factor].reshape(rows, factor, cols, factor, 3)
    return blocks.mean(axis=(1, 3), dtype=np.float64).astype(np.float32)


def tier_path(source: Path, width: int) -> Path:
    """Path of the copy of a sky file that is width pixels wide: day.hdr -> day_512.hdr."""
    return source.with_name(f"{source.stem}_{width}{source.suffix}")


def derive_hdri(source: Path, widths: tuple[int, ...] = HDRI_WIDTHS) -> list[Path]:
    """Write the smaller copies of one .hdr that are missing or older. Returns written paths."""
    targets = [tier_path(source, width) for width in widths]
    stamp = source.stat().st_mtime
    if all(t.is_file() and t.stat().st_mtime >= stamp for t in targets):
        return []
    rgb = decode_rgbe(source.read_bytes())
    written = []
    for width, target in zip(widths, targets, strict=True):
        factor = rgb.shape[1] // width
        if factor < 1 or rgb.shape[1] % width:
            log.warning("SKIPPED %s: %d px is not a divisor of the width", target.name, width)
            continue
        small = rgb if factor == 1 else downsample(rgb, factor)
        target.write_bytes(encode_rgbe(small))
        written.append(target)
        log.info("hdri %s %dx%d", target.as_posix(), small.shape[1], small.shape[0])
    return written
