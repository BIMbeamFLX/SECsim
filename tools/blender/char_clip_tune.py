"""Tune the clips of a raw cast GLB (Blender export, float accessors) before packing.

The library clips read wrong on calm townspeople: the walk leans 13 to 17 degrees forwards
(a sneak), the jog is a slow-motion lunge with 25 to 33 cm of flight, and the desk sit holds
the arms of a steering wheel above the keyboard. This script edits the animation data only:
- lean: turn the upper body (at Spine02) about the lateral axis so the mean torso pitch
  (hips to neck) of the clip matches a target,
- stride: pull leg, arm and hip rotations towards their cycle mean (shorter steps), keep the
  lowest foot on its ground line and scale the flight phase,
- retime: scale the clip's time (cadence),
- desk: two-bone IK that puts both wrists at keyboard height in front of the hips.
Modified clips are rewritten as dense LINEAR channels; glTF-Transform's optimize (char_pack.py)
resamples them again.

Usage:
  python -I char_clip_tune.py <raw.glb> <out.glb> --spec <json> [--report <json>]
The spec maps clip names to operations, e.g.
  {"walk": {"lean": 4}, "run": {"stride": 0.55, "flight": 0.3, "lean": 10, "retime": 0.85},
   "sit": {"desk": [0.19, 0.42, 0.17]}}
desk = [wrist height above the hip joint, forward of it, half the wrist spacing], metres.
"""

from __future__ import annotations

import argparse
import json
import math
import struct
from pathlib import Path

import numpy as np

LEGS = [f"{s}{p}" for s in ("Left", "Right") for p in ("UpLeg", "Leg", "Foot", "ToeBase")]
FEET = ("LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase")
UP = np.array([0.0, 1.0, 0.0])


# --- quaternions (x, y, z, w), arrays of shape (..., 4) ----------------------------------


def qmul(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Hamilton product a * b."""
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack(
        [
            aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw,
            aw * bw - ax * bx - ay * by - az * bz,
        ],
        axis=-1,
    )


def qconj(q: np.ndarray) -> np.ndarray:
    """Inverse of a unit quaternion."""
    return q * np.array([-1.0, -1.0, -1.0, 1.0])


def qnorm(q: np.ndarray) -> np.ndarray:
    """Unit length."""
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def qrot(q: np.ndarray, v: np.ndarray) -> np.ndarray:
    """Rotate vectors v by q."""
    u = q[..., :3]
    w = q[..., 3:4]
    t = 2.0 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def qaxis(axis: np.ndarray, angle: np.ndarray | float) -> np.ndarray:
    """Rotation about unit axis (..., 3) by angle (radians)."""
    angle = np.asarray(angle, dtype=float)[..., None]
    return np.concatenate([axis * np.sin(angle / 2), np.cos(angle / 2)], axis=-1)


def qbetween(u: np.ndarray, v: np.ndarray) -> np.ndarray:
    """Shortest rotation that turns direction u into direction v."""
    u = u / np.linalg.norm(u, axis=-1, keepdims=True)
    v = v / np.linalg.norm(v, axis=-1, keepdims=True)
    w = 1.0 + np.sum(u * v, axis=-1, keepdims=True)
    return qnorm(np.concatenate([np.cross(u, v), w], axis=-1))


def slerp(a: np.ndarray, b: np.ndarray, t: float) -> np.ndarray:
    """Spherical interpolation from a to b, rows; t is a scalar."""
    d = np.sum(a * b, axis=-1, keepdims=True)
    b = np.where(d < 0, -b, b)
    d = np.abs(d).clip(-1.0, 1.0)
    theta = np.arccos(d)
    s = np.sin(theta)
    small = s < 1e-6
    wa = np.where(small, 1 - t, np.sin((1 - t) * theta) / np.where(small, 1, s))
    wb = np.where(small, t, np.sin(t * theta) / np.where(small, 1, s))
    return qnorm(wa * a + wb * b)


def qmean(q: np.ndarray) -> np.ndarray:
    """Normalised sum of sign-aligned rows."""
    ref = q[0]
    aligned = np.where((q @ ref)[:, None] < 0, -q, q)
    return qnorm(aligned.sum(axis=0))


# --- GLB ------------------------------------------------------------------------------------


class Glb:
    """A GLB with one buffer; accessors are read as float arrays and appended on write."""

    def __init__(self, path: Path) -> None:
        data = path.read_bytes()
        n = struct.unpack_from("<I", data, 12)[0]
        self.gltf = json.loads(data[20 : 20 + n])
        off = 20 + n
        m = struct.unpack_from("<I", data, off)[0]
        self.bin = bytearray(data[off + 8 : off + 8 + m])

    SIZE = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}

    def read(self, index: int) -> np.ndarray:
        """Accessor as float64 array (count, size) or (count,)."""
        acc = self.gltf["accessors"][index]
        if acc["componentType"] != 5126:
            raise ValueError(f"accessor {index} is not float")
        view = self.gltf["bufferViews"][acc["bufferView"]]
        size = self.SIZE[acc["type"]]
        start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = view.get("byteStride", 4 * size)
        rows = np.ndarray(
            (acc["count"], size), dtype="<f4", buffer=self.bin, offset=start, strides=(stride, 4)
        )
        out = rows.astype(np.float64)
        return out[:, 0] if size == 1 else out

    def add(self, values: np.ndarray, kind: str) -> int:
        """Append a float accessor; returns its index."""
        arr = np.ascontiguousarray(values, dtype="<f4")
        while len(self.bin) % 4:
            self.bin.append(0)
        offset = len(self.bin)
        self.bin += arr.tobytes()
        self.gltf["bufferViews"].append(
            {"buffer": 0, "byteOffset": offset, "byteLength": arr.nbytes}
        )
        flat = arr.reshape(len(arr), -1)
        acc = {
            "bufferView": len(self.gltf["bufferViews"]) - 1,
            "componentType": 5126,
            "count": len(arr),
            "type": kind,
        }
        if kind == "SCALAR":
            acc["min"], acc["max"] = [float(flat.min())], [float(flat.max())]
        self.gltf["accessors"].append(acc)
        return len(self.gltf["accessors"]) - 1

    def write(self, path: Path) -> None:
        """Write the GLB (one JSON and one BIN chunk)."""
        while len(self.bin) % 4:
            self.bin.append(0)
        self.gltf["buffers"][0]["byteLength"] = len(self.bin)
        js = json.dumps(self.gltf, separators=(",", ":")).encode()
        js += b" " * ((4 - len(js) % 4) % 4)
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        out = struct.pack("<III", 0x46546C67, 2, total)
        out += struct.pack("<II", len(js), 0x4E4F534A) + js
        out += struct.pack("<II", len(self.bin), 0x004E4942) + bytes(self.bin)
        path.write_bytes(out)


# --- clip ----------------------------------------------------------------------------------


class Clip:
    """Dense per-frame local TRS of every node of one animation, plus forward kinematics."""

    def __init__(self, glb: Glb, anim: dict) -> None:
        self.glb, self.anim = glb, anim
        nodes = glb.gltf["nodes"]
        self.names = [n.get("name", "") for n in nodes]
        self.index = {name: i for i, name in enumerate(self.names)}
        self.parent = [-1] * len(nodes)
        for i, n in enumerate(nodes):
            for c in n.get("children", []):
                self.parent[c] = i
        inputs = [glb.read(s["input"]) for s in anim["samplers"]]
        self.t = max(inputs, key=len)
        f = len(self.t)
        self.trs = {
            "translation": np.array([n.get("translation", [0, 0, 0]) for n in nodes], float),
            "rotation": np.array([n.get("rotation", [0, 0, 0, 1]) for n in nodes], float),
            "scale": np.array([n.get("scale", [1, 1, 1]) for n in nodes], float),
        }
        self.trs = {k: np.repeat(v[None], f, axis=0) for k, v in self.trs.items()}
        for ch in anim["channels"]:
            s = anim["samplers"][ch["sampler"]]
            times, vals = glb.read(s["input"]), glb.read(s["output"])
            path, node = ch["target"]["path"], ch["target"]["node"]
            self.trs[path][:, node] = sample(times, vals, s.get("interpolation", "LINEAR"), self.t)
        self.order = sorted(range(len(nodes)), key=self.depth)
        self.fk()

    def depth(self, i: int) -> int:
        """Number of ancestors."""
        d = 0
        while self.parent[i] >= 0:
            i = self.parent[i]
            d += 1
        return d

    def fk(self) -> None:
        """World rotation and position of every node in every frame (scale taken as 1)."""
        r, p = self.trs["rotation"].copy(), self.trs["translation"].copy()
        for i in self.order:
            j = self.parent[i]
            if j < 0:
                continue
            p[:, i] = p[:, j] + qrot(r[:, j], self.trs["translation"][:, i])
            r[:, i] = qmul(r[:, j], self.trs["rotation"][:, i])
        self.rw, self.pw = r, p

    def pos(self, name: str) -> np.ndarray:
        """World positions (frames, 3) of a joint."""
        return self.pw[:, self.index[name]]

    def write(self, retime: float = 1.0) -> None:
        """Replace all channels by dense LINEAR ones on one (scaled) time accessor."""
        t_acc = self.glb.add((self.t - self.t[0]) * retime + self.t[0], "SCALAR")
        samplers, channels = [], []
        kinds = {"translation": "VEC3", "rotation": "VEC4", "scale": "VEC3"}
        for ch in self.anim["channels"]:
            path, node = ch["target"]["path"], ch["target"]["node"]
            vals = self.trs[path][:, node]
            if path == "rotation":
                vals = qnorm(vals)
            samplers.append(
                {
                    "input": t_acc,
                    "output": self.glb.add(vals, kinds[path]),
                    "interpolation": "LINEAR",
                }
            )
            channels.append({"sampler": len(samplers) - 1, "target": ch["target"]})
        self.anim["samplers"], self.anim["channels"] = samplers, channels


def sample(times: np.ndarray, vals: np.ndarray, interp: str, at: np.ndarray) -> np.ndarray:
    """Values of a sampler at the given times (LINEAR or STEP; rotations renormalised)."""
    if len(times) == 1:
        return np.repeat(vals[:1], len(at), axis=0)
    if interp == "STEP":
        k = np.clip(np.searchsorted(times, at, side="right") - 1, 0, len(times) - 1)
        return vals[k]
    out = np.stack([np.interp(at, times, vals[:, c]) for c in range(vals.shape[1])], axis=1)
    return qnorm(out) if vals.shape[1] == 4 else out


# --- operations ----------------------------------------------------------------------------


def axes(clip: Clip) -> tuple[np.ndarray, np.ndarray]:
    """Forward (heels to toes, horizontal) and lateral (forward x up) world axes of the rest."""
    f = np.zeros(3)
    for side in ("Left", "Right"):
        f += clip.pos(f"{side}ToeBase")[0] - clip.pos(f"{side}Foot")[0]
    f[1] = 0.0
    f /= np.linalg.norm(f)
    lat = np.cross(f, UP)
    return f, lat / np.linalg.norm(lat)


def torso_pitch(clip: Clip, fwd: np.ndarray) -> np.ndarray:
    """Forward pitch of hips-to-neck per frame, degrees (positive leans forwards)."""
    v = clip.pos("neck") - clip.pos("Hips")
    return np.degrees(np.arctan2(v @ fwd, v @ UP))


def lowest_foot(clip: Clip) -> np.ndarray:
    """Height of the lowest ankle or ball joint per frame."""
    return np.min(np.stack([clip.pos(n)[:, 1] for n in FEET]), axis=0)


def op_lean(clip: Clip, target_deg: float) -> dict:
    """Turn the upper body so the mean torso pitch becomes target_deg."""
    fwd, lat = axes(clip)
    before = torso_pitch(clip, fwd)
    s, h = clip.index["Spine02"], clip.index["Hips"]
    # The neck turns about Spine02, not the hips: a few passes reach the target.
    for _ in range(4):
        delta = math.radians(float(torso_pitch(clip, fwd).mean()) - target_deg)
        # A positive turn about forward x up tips the upper body back.
        turn = qaxis(lat, delta)
        hips_w = clip.rw[:, h]
        local = clip.trs["rotation"][:, s]
        clip.trs["rotation"][:, s] = qnorm(
            qmul(qconj(hips_w), qmul(np.broadcast_to(turn, hips_w.shape), qmul(hips_w, local)))
        )
        clip.fk()
    after = torso_pitch(clip, fwd)
    return {"lean_deg": [round(float(before.mean()), 1), round(float(after.mean()), 1)]}


def op_stride(clip: Clip, k: float, flight: float) -> dict:
    """Shorter steps (leg and hip rotations towards their mean by k), flight scaled by flight.
    The arms keep their swing: pulled to their mean they stuck out forwards."""
    low_before = lowest_foot(clip)
    hips_y = clip.pos("Hips")[:, 1].copy()
    for name in LEGS + ["Hips"]:
        i = clip.index[name]
        q = clip.trs["rotation"][:, i]
        mean = np.broadcast_to(qmean(q), q.shape)
        clip.trs["rotation"][:, i] = slerp(mean, q, k)
    clip.fk()
    floor = low_before.min()
    want = floor + flight * (low_before - floor)
    clip.trs["translation"][:, clip.index["Hips"]][:, 1] += want - lowest_foot(clip)
    clip.fk()
    lift = clip.pos("Hips")[:, 1]
    return {
        "hip_lift_m": [
            round(float(hips_y.max() - hips_y.min()), 3),
            round(float(lift.max() - lift.min()), 3),
        ],
        "flight_m": [
            round(float(low_before.max() - floor), 3),
            round(float(lowest_foot(clip).max() - lowest_foot(clip).min()), 3),
        ],
    }


def op_desk(clip: Clip, up: float, forward: float, half: float) -> dict:
    """Two-bone IK: both wrists to keyboard height in front of the hip joint."""
    fwd, lat = axes(clip)
    hips = clip.pos("Hips")
    report = {}
    for side, sign in (("Left", 1.0), ("Right", -1.0)):
        # lat points to the figure's right (forward x up); the left hand lies on -lat.
        target = hips + UP * up + fwd * forward - lat * sign * half
        sh, ar, fa, ha = (clip.index[f"{side}{p}"] for p in ("Shoulder", "Arm", "ForeArm", "Hand"))
        before = np.linalg.norm(clip.pw[:, ha] - target, axis=1).max()
        s, e, h = clip.pw[:, ar], clip.pw[:, fa], clip.pw[:, ha]
        a = np.linalg.norm(e - s, axis=1)
        b = np.linalg.norm(h - e, axis=1)
        d = np.clip(np.linalg.norm(target - s, axis=1), np.abs(a - b) + 1e-3, a + b - 1e-3)
        se, he = s - e, h - e
        cur = np.arccos(
            np.clip(
                np.sum(se * he, 1) / (np.linalg.norm(se, axis=1) * np.linalg.norm(he, axis=1)),
                -1,
                1,
            )
        )
        want = np.arccos(np.clip((a * a + b * b - d * d) / (2 * a * b), -1, 1))
        n = np.cross(se, he)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        bend = qaxis(n, want - cur)
        h2 = e + qrot(bend, he)
        swing = qbetween(h2 - s, target - s)
        arm_w = qmul(swing, clip.rw[:, ar])
        fore_w = qmul(swing, qmul(bend, clip.rw[:, fa]))
        clip.trs["rotation"][:, ar] = qnorm(qmul(qconj(clip.rw[:, sh]), arm_w))
        clip.trs["rotation"][:, fa] = qnorm(qmul(qconj(arm_w), fore_w))
        clip.fk()
        after = np.linalg.norm(clip.pw[:, ha] - target, axis=1).max()
        report[side] = [round(float(before), 3), round(float(after), 3)]
    return {"wrist_error_m": report}


def tune(src: Path, dst: Path, spec: dict) -> dict:
    """Apply the spec to the clips of src and write dst; returns a report."""
    glb = Glb(src)
    report = {}
    for anim in glb.gltf["animations"]:
        ops = spec.get(anim["name"])
        if not ops:
            continue
        clip = Clip(glb, anim)
        rep: dict = {}
        if "stride" in ops:
            rep |= op_stride(clip, ops["stride"], ops.get("flight", 1.0))
        if "lean" in ops:
            rep |= op_lean(clip, ops["lean"])
        if "desk" in ops:
            rep |= op_desk(clip, *ops["desk"])
        clip.write(ops.get("retime", 1.0))
        rep["seconds"] = round(float(clip.t[-1] - clip.t[0]) * ops.get("retime", 1.0), 3)
        report[anim["name"]] = rep
    glb.write(dst)
    return report


def main() -> None:
    """Tune one file."""
    p = argparse.ArgumentParser()
    p.add_argument("src", type=Path)
    p.add_argument("dst", type=Path)
    p.add_argument("--spec", required=True, type=Path)
    p.add_argument("--report", type=Path)
    args = p.parse_args()
    report = tune(args.src, args.dst, json.loads(args.spec.read_text(encoding="utf-8")))
    if args.report:
        args.report.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({args.src.stem: report}))


if __name__ == "__main__":
    main()
