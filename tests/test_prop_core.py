"""Pure helpers of the prop build (tools/blender/prop_core.py); no Blender."""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools" / "blender"))

import prop_core as core  # noqa: E402


def prism(
    radius: float, height: float, sides: int = 8, z0: float = 0.0, flat_y: bool = False
) -> tuple[np.ndarray, np.ndarray]:
    """Closed upright prism round the z axis; flat_y squeezes it into a sheet."""
    angles = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.stack([np.cos(angles) * radius, np.sin(angles) * radius], axis=1)
    if flat_y:
        ring[:, 1] *= 0.01
    bottom = np.column_stack([ring, np.full(sides, z0)])
    top = np.column_stack([ring, np.full(sides, z0 + height)])
    points = np.vstack([bottom, top])
    tris = []
    for k in range(sides):
        n = (k + 1) % sides
        tris += [[k, n, sides + n], [k, sides + n, sides + k]]
    return points, np.array(tris)


def lamp(
    mast_radius: float = 0.04, flat: bool = False, gap: float = 0.0
) -> tuple[np.ndarray, np.ndarray]:
    """Post of 4 m with a wide head on top; the post may be a sheet or split by a gap."""
    if gap:
        low_p, low_t = prism(mast_radius, 2.0, flat_y=flat)
        up_p, up_t = prism(mast_radius, 2.0 - gap, z0=2.0 + gap, flat_y=flat)
        post_p = np.vstack([low_p, up_p])
        post_t = np.vstack([low_t, up_t + len(low_p)])
    else:
        post_p, post_t = prism(mast_radius, 4.0, flat_y=flat)
    head_p, head_t = prism(0.3, 0.5, z0=4.0)
    return np.vstack([post_p, head_p]), np.vstack([post_t, head_t + len(post_p)])


def test_cut_extent_of_a_post():
    points, tris = prism(0.05, 4.0)
    ext = core.slice_extents(points, tris, np.array([1.0, 3.0, 5.0]))
    assert ext[0, 0] > 0.09 and ext[0, 1] > 0.09
    assert np.allclose(ext[2], 0)


def test_missing_post_is_lost():
    full = lamp()
    head_only = prism(0.3, 0.5, z0=4.0)
    lost = core.lost_slices(full, head_only)
    assert lost and min(lost) < 1.0 and max(lost) < 4.0


def test_flat_post_is_lost_round_post_kept():
    full = lamp()
    assert core.lost_slices(full, lamp(flat=True))
    assert core.lost_slices(full, lamp(mast_radius=0.03)) == []


def test_small_seam_between_parts_is_not_a_loss():
    full = lamp()
    assert core.lost_slices(full, lamp(gap=0.01)) == []
    assert core.lost_slices(full, lamp(gap=0.4))


def test_widen_posts_pushes_thin_parts_out_and_keeps_the_axis():
    points = np.array([[0.02, 0.0, 1.0], [0.0, -0.01, 2.0], [0.3, 0.0, 4.0], [0.0, 0.0, 4.5]])
    out, moved = core.widen_posts(points, 0.05)
    assert moved == 2
    assert np.allclose(np.hypot(out[:2, 0], out[:2, 1]), 0.05)
    assert np.allclose(out[2:], points[2:])
    assert np.allclose(out[:, 2], points[:, 2])
