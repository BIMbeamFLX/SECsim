"""Offline tests for the concept cutouts: white ground out, white inside the outline kept."""

import numpy as np
from PIL import Image, ImageDraw

from tools.assets import concept_cutouts


def concept() -> Image.Image:
    """A white page with an ink-outlined figure whose middle is white like a light shirt."""
    image = Image.new("RGB", (120, 200), (255, 255, 255))
    draw = ImageDraw.Draw(image)
    draw.rectangle((30, 20, 90, 190), fill=(255, 255, 255), outline=(30, 25, 20), width=4)
    draw.rectangle((50, 150, 70, 190), fill=(90, 60, 40))
    return image


def test_ground_goes_and_the_white_inside_the_outline_stays() -> None:
    alpha = concept_cutouts.matte(np.asarray(concept()))
    assert alpha[5, 5] == 0 and alpha[195, 5] == 0
    assert alpha[100, 60] == 1  # the white "shirt" inside the ink line
    assert alpha[100, 31] == 1  # the ink line itself


def test_cutout_is_cropped_to_the_figure_with_feet_at_the_bottom() -> None:
    cutout = concept_cutouts.cut_concept(concept())
    assert cutout.mode == "RGBA"
    assert cutout.size == (61, 171)
    alpha = np.asarray(cutout.getchannel("A"))
    assert alpha[-1].max() == 255 and alpha[:, 0].max() == 255


def test_edges_lose_the_white_they_were_mixed_with() -> None:
    rgb = np.full((1, 2, 3), 255, np.uint8)
    rgb[0, 1] = (155, 155, 155)  # half ink (55) on white
    clean = concept_cutouts.unmix_white(rgb, np.array([[0.0, 0.5]], np.float32))
    assert tuple(clean[0, 1]) == (55, 55, 55)


def test_every_concept_names_an_approved_a_pose_master() -> None:
    assert concept_cutouts.CONCEPTS == {"ze": "b3-ze/b3-ze-apose-v2.png"}
