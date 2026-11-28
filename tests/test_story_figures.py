import io
import json
import struct
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

MODELS = Path(__file__).resolve().parents[1] / "apps/web/public/models/story"


@pytest.mark.parametrize(
    "name", ["rudi", "bowline", "mapsky", "sicher", "graca", "avo", "maxi", "senhor-to", "racoodni"]
)
def test_story_figure_ships_with_its_painted_surface(name: str) -> None:
    data = (MODELS / f"{name}.glb").read_bytes()
    magic, version, total, meta_length, chunk = struct.unpack_from("<4s4I", data)
    assert (magic, version, total, chunk) == (b"glTF", 2, len(data), 0x4E4F534A)
    doc = json.loads(data[20 : 20 + meta_length])
    binary = memoryview(data)[28 + meta_length :]
    assert doc["nodes"][0]["name"] == name
    primitive = doc["meshes"][0]["primitives"][0]
    for key in ["POSITION", "NORMAL", "TEXCOORD_0"]:
        attr = doc["accessors"][primitive["attributes"][key]]
        view = doc["bufferViews"][attr["bufferView"]]
        floats = np.frombuffer(binary[view["byteOffset"] :][: view["byteLength"]], dtype="<f4")
        assert np.isfinite(floats).all()
        if key == "POSITION":
            vertices = floats.reshape(-1, 3)
            minimum, maximum = (0.44, 0.5) if name == "racoodni" else (1.45, 1.9)
            assert minimum < vertices[:, 1].max() < maximum
            assert abs(vertices[:, 1].min()) < 0.04
            assert 0.12 < vertices[:, 2].max() - vertices[:, 2].min() < 0.8
            assert 500 < len(vertices) // 3 <= 1700
    image = doc["bufferViews"][doc["images"][0]["bufferView"]]
    with Image.open(io.BytesIO(binary[image["byteOffset"] :][: image["byteLength"]])) as atlas:
        atlas.verify()
