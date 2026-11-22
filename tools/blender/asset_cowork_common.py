"""Shared Blender helpers of the cowork-tech builds: material, export, LOD, manifest.

Imported by asset_devices_build.py and asset_cowork_build.py (both run inside Blender).
The per-prop manifest matches tools/blender/prop_build.py, so layers/props/library.ts can read
it (parsePropManifest); extra keys (group, kind, origin "top", collectible) are ignored there.
"""

from __future__ import annotations

import json
from pathlib import Path

import bpy
import numpy as np
from prop_specs import sha256_of

GROUP = "cowork-tech"
OUTPUT_DIR = Path("apps/web/public/assets/models") / GROUP


def reset_scene() -> None:
    """Start from an empty file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def positions_of(mesh: bpy.types.Mesh) -> np.ndarray:
    """Vertex positions as an (n, 3) array."""
    flat = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get("co", flat)
    return flat.reshape(-1, 3)


def triangle_count(mesh: bpy.types.Mesh) -> int:
    """Number of triangles after triangulation."""
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def principled(material: bpy.types.Material) -> bpy.types.Node | None:
    """The Principled BSDF node of a material."""
    if not material or not material.node_tree:
        return None
    return next((n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)


def load_image(path: Path, colour: bool) -> bpy.types.Image:
    """Load an image file with the right colour space."""
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return image


def textured_material(
    name: str,
    base: bpy.types.Image,
    orm: bpy.types.Image | None,
    normal: bpy.types.Image | None = None,
    emit: bpy.types.Image | None = None,
    emit_strength: float = 1.0,
    roughness: float = 0.6,
    clamp: bool = False,
) -> bpy.types.Material:
    """Material the glTF exporter writes as base colour, metal/rough, normal and emission maps.

    clamp writes CLAMP_TO_EDGE samplers (atlases: the far edge must not wrap onto the near one).
    """
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = True
    tree = material.node_tree
    node = principled(material)

    def image_node(image: bpy.types.Image) -> bpy.types.Node:
        made = tree.nodes.new("ShaderNodeTexImage")
        made.image = image
        if clamp:
            made.extension = "EXTEND"
        return made

    base_node = image_node(base)
    tree.links.new(base_node.outputs["Color"], node.inputs["Base Color"])
    if orm is not None:
        orm_node = image_node(orm)
        split = tree.nodes.new("ShaderNodeSeparateColor")
        tree.links.new(orm_node.outputs["Color"], split.inputs["Color"])
        tree.links.new(split.outputs["Green"], node.inputs["Roughness"])
        tree.links.new(split.outputs["Blue"], node.inputs["Metallic"])
    else:
        node.inputs["Roughness"].default_value = roughness
        node.inputs["Metallic"].default_value = 0.0
    if normal is not None:
        normal_node = image_node(normal)
        bump = tree.nodes.new("ShaderNodeNormalMap")
        tree.links.new(normal_node.outputs["Color"], bump.inputs["Color"])
        tree.links.new(bump.outputs["Normal"], node.inputs["Normal"])
    if emit is not None:
        emit_node = image_node(emit)
        tree.links.new(emit_node.outputs["Color"], node.inputs["Emission Color"])
        node.inputs["Emission Strength"].default_value = emit_strength
    return material


def export_glb(obj: bpy.types.Object, path: Path, with_images: bool, jpeg: bool = False) -> None:
    """Write one object as binary glTF in the frame of the props (y up, front +z)."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    image_format = ("JPEG" if jpeg else "AUTO") if with_images else "NONE"
    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_tangents=False,
        export_attributes=True,
        export_materials="EXPORT",
        export_image_format=image_format,
        export_jpeg_quality=88,
        export_vertex_color="NONE",
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )


def to_web(point: list[float] | np.ndarray) -> list[float]:
    """Blender (x, y, z up) to glTF (x, y up, z) coordinates, rounded to millimetres."""
    return [round(float(point[0]), 3), round(float(point[2]), 3), round(float(-point[1]), 3)]


def bounds_entry(points: np.ndarray) -> tuple[dict, dict, list[float]]:
    """size_m, bounds and apex of a point set in the web frame."""
    low = points.min(axis=0)
    high = points.max(axis=0)
    apex = points[int(np.argmax(points[:, 2]))]
    size = {
        "x": round(float(high[0] - low[0]), 3),
        "y": round(float(high[2] - low[2]), 3),
        "z": round(float(high[1] - low[1]), 3),
    }
    bounds = {
        "min": [round(float(low[0]), 3), round(float(low[2]), 3), round(float(-high[1]), 3)],
        "max": [round(float(high[0]), 3), round(float(high[2]), 3), round(float(-low[1]), 3)],
    }
    return size, bounds, to_web(apex)


def emissive_centre(obj: bpy.types.Object, mask: np.ndarray | None) -> list[float] | None:
    """Centre of the vertices flagged in mask (web frame), or None."""
    if mask is None or not mask.any():
        return None
    points = positions_of(obj.data)[mask]
    return to_web((points.min(axis=0) + points.max(axis=0)) / 2)


def file_entry(path: Path) -> dict[str, object]:
    """Bytes and sha256 of a written file."""
    return {"bytes": path.stat().st_size, "sha256": sha256_of(path)}


def write_manifest(folder: Path, manifest: dict) -> None:
    """Write manifest.json of one prop folder."""
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")


def write_index(out_dir: Path) -> list[str]:
    """Write <group>/manifest.json listing every complete prop folder; returns the names."""
    names: list[str] = []
    for folder in sorted(p for p in out_dir.iterdir() if p.is_dir()):
        manifest = folder / "manifest.json"
        if not manifest.is_file():
            continue
        data = json.loads(manifest.read_text(encoding="utf-8"))
        if all((folder / name).is_file() for name in data.get("files", {})):
            names.append(folder.name)
    index = {"version": 1, "group": GROUP, "props": names}
    (out_dir / "manifest.json").write_text(json.dumps(index, indent=1) + "\n", encoding="utf-8")
    return names
