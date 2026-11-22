"""Pack a raw figure GLB from char_mpfb_build.py for the game.

Steps: alpha modes from the material roles (char_glb_fix.py), textures to N px WebP, optional
simplify (LOD), meshopt compression with quantised attributes. Needs the glTF-Transform 4.5
CLI; set GLTF_TRANSFORM to its command (default: "npx gltf-transform").

Usage:
  python -I char_pack.py <raw.glb> <out.glb> [--px 512] [--ratio 1.0] [--preview <glb>]
--preview keeps a copy before meshopt (Blender's importer reads WebP but not meshopt).
"""

from __future__ import annotations

import argparse
import os
import shlex
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent


def run(cmd: list[str]) -> None:
    """Run a command and stop on failure."""
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)


def main() -> None:
    """Pack one figure."""
    p = argparse.ArgumentParser()
    p.add_argument("src", type=Path)
    p.add_argument("dst", type=Path)
    p.add_argument("--px", type=int, default=512)
    p.add_argument("--ratio", type=float, default=1.0)
    p.add_argument("--preview", type=Path)
    args = p.parse_args()
    gt = shlex.split(os.environ.get("GLTF_TRANSFORM", "npx gltf-transform"), posix=False)
    if shutil.which(gt[0]) is None:
        sys.exit(f"glTF-Transform not found: {gt[0]}")
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        run([sys.executable, "-I", str(HERE / "char_glb_fix.py"), str(args.src), str(t / "a.glb")])
        run(
            [
                *gt,
                "resize",
                str(t / "a.glb"),
                str(t / "b.glb"),
                "--width",
                str(args.px),
                "--height",
                str(args.px),
            ]
        )
        run([*gt, "webp", str(t / "b.glb"), str(t / "c.glb"), "--quality", "82"])
        step = t / "c.glb"
        if args.ratio < 1.0:
            run(
                [
                    *gt,
                    "simplify",
                    str(step),
                    str(t / "d.glb"),
                    "--ratio",
                    str(args.ratio),
                    "--error",
                    "0.0015",
                ]
            )
            step = t / "d.glb"
        if args.preview:
            shutil.copyfile(step, args.preview)
        run(
            [
                *gt,
                "optimize",
                str(step),
                str(args.dst),
                "--compress",
                "meshopt",
                "--texture-compress",
                "false",
                "--simplify",
                "false",
            ]
        )
    print(f"{args.dst} {args.dst.stat().st_size} bytes")


if __name__ == "__main__":
    main()
