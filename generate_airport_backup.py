#!/usr/bin/env python3
"""
Standalone pure-Python glTF 2.0 (.glb) generator for an Indian International Airport.
Designed for non-root ARM64 Android Termux using only Python stdlib + numpy (+ optional Pillow).
Outputs: indian_international_airport.glb (Y=0 walkable ground, ~160x140 units).
"""

from __future__ import annotations

import io
import json
import math
import struct
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import numpy as np

try:
    from PIL import Image, ImageDraw, ImageFont
    HAS_PIL = True
except ImportError:
    HAS_PIL = False


@dataclass
class MeshData:
    name: str
    positions: np.ndarray
    normals: np.ndarray
    uvs: np.ndarray
    indices: np.ndarray
    material_index: int = 0


@dataclass
class MaterialSpec:
    name: str
    base_color: Tuple[float, float, float, float]
    metallic: float = 0.0
    roughness: float = 0.8
    emissive: Tuple[float, float, float] = (0.0, 0.0, 0.0)
    alpha_mode: str = "OPAQUE"
    double_sided: bool = False
    texture_rgba: Optional[np.ndarray] = None


class SceneBuilder:
    def __init__(self) -> None:
        self.materials: List[MaterialSpec] = []
        self.meshes: List[MeshData] = []
        self._mat_cache: Dict[str, int] = {}

    def get_or_create_material(
        self,
        name: str,
        base_color: Tuple[float, float, float, float],
        metallic: float = 0.0,
        roughness: float = 0.8,
        emissive: Tuple[float, float, float] = (0.0, 0.0, 0.0),
        alpha_mode: str = "OPAQUE",
        double_sided: bool = False,
        texture_rgba: Optional[np.ndarray] = None,
    ) -> int:
        if name in self._mat_cache:
            return self._mat_cache[name]
        idx = len(self.materials)
        self.materials.append(
            MaterialSpec(
                name=name,
                base_color=base_color,
                metallic=metallic,
                roughness=roughness,
                emissive=emissive,
                alpha_mode=alpha_mode,
                double_sided=double_sided,
                texture_rgba=texture_rgba,
            )
        )
        self._mat_cache[name] = idx
        return idx

    def add_mesh(self, mesh: MeshData) -> None:
        if mesh.indices.size == 0 or mesh.positions.shape[0] == 0:
            return
        self.meshes.append(mesh)


def _compute_smooth_or_flat_normals(pos: np.ndarray, idx: np.ndarray) -> np.ndarray:
    tris = idx.reshape(-1, 3)
    v0 = pos[tris[:, 0]]
    v1 = pos[tris[:, 1]]
    v2 = pos[tris[:, 2]]
    fn = np.cross(v1 - v0, v2 - v0)
    normals = np.zeros_like(pos, dtype=np.float32)
    np.add.at(normals, tris[:, 0], fn)
    np.add.at(normals, tris[:, 1], fn)
    np.add.at(normals, tris[:, 2], fn)
    lens = np.linalg.norm(normals, axis=1, keepdims=True)
    lens = np.where(lens < 1e-8, 1.0, lens)
    return (normals / lens).astype(np.float32)


def make_box(name: str, center: Tuple[float, float, float], size: Tuple[float, float, float], material_index: int = 0, uv_scale: float = 0.25) -> MeshData:
    cx, cy, cz = center
    sx, sy, sz = size
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    faces = [
        ([(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)], (0, 0, 1), (sx, sy)),
        ([(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)], (0, 0, -1), (sx, sy)),
        ([(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)], (1, 0, 0), (sz, sy)),
        ([(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)], (-1, 0, 0), (sz, sy)),
        ([(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)], (0, 1, 0), (sx, sz)),
        ([(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)], (0, -1, 0), (sx, sz)),
    ]
    pos_list, nrm_list, uv_list, idx_list = [], [], [], []
    base_v = 0
    for verts, nrm, (u_dim, v_dim) in faces:
        u_max = max(0.05, u_dim * uv_scale)
        v_max = max(0.05, v_dim * uv_scale)
        for (vx, vy, vz), (uu, vv) in zip(verts, [(0.0, 0.0), (u_max, 0.0), (u_max, v_max), (0.0, v_max)]):
            pos_list.append((cx + vx, cy + vy, cz + vz))
            nrm_list.append(nrm)
            uv_list.append((uu, v_max - vv))
        idx_list.extend([base_v, base_v + 1, base_v + 2, base_v, base_v + 2, base_v + 3])
        base_v += 4
    return MeshData(name, np.array(pos_list, np.float32), np.array(nrm_list, np.float32), np.array(uv_list, np.float32), np.array(idx_list, np.uint32), material_index)


def make_cylinder_x(name: str, center: Tuple[float, float, float], radius_y: float, radius_z: float, length_x: float, segments: int, material_index: int = 0, cap_ends: bool = True) -> MeshData:
    cx, cy, cz = center
    hx = length_x * 0.5
    positions, uvs, indices = [], [], []
    for i in range(segments + 1):
        theta = (2.0 * math.pi * i) / segments
        u = i / segments
        py = cy + radius_y * math.cos(theta)
        pz = cz + radius_z * math.sin(theta)
        positions.extend([(cx - hx, py, pz), (cx + hx, py, pz)])
        uvs.extend([(0.0, u), (1.0, u)])
    for i in range(segments):
        a = i * 2
        indices.extend([a, a + 2, a + 3, a, a + 3, a + 1])
    if cap_ends:
        lc = len(positions); positions.append((cx - hx, cy, cz)); uvs.append((0.5, 0.5))
        for i in range(segments):
            indices.extend([lc, ((i + 1) % segments) * 2, i * 2])
        rc = len(positions); positions.append((cx + hx, cy, cz)); uvs.append((0.5, 0.5))
        for i in range(segments):
            indices.extend([rc, i * 2 + 1, ((i + 1) % segments) * 2 + 1])
    pos_arr = np.array(positions, np.float32)
    idx_arr = np.array(indices, np.uint32)
    return MeshData(name, pos_arr, _compute_smooth_or_flat_normals(pos_arr, idx_arr), np.array(uvs, np.float32), idx_arr, material_index)


def make_cylinder_y(name: str, center: Tuple[float, float, float], radius: float, height: float, segments: int, material_index: int = 0) -> MeshData:
    cx, cy, cz = center
    hy = height * 0.5
    positions, uvs, indices = [], [], []
    for i in range(segments + 1):
        theta = (2.0 * math.pi * i) / segments
        u = i / segments
        px = cx + radius * math.cos(theta)
        pz = cz + radius * math.sin(theta)
        positions.extend([(px, cy - hy, pz), (px, cy + hy, pz)])
        uvs.extend([(u, 0.0), (u, 1.0)])
    for i in range(segments):
        a = i * 2
        indices.extend([a, a + 1, a + 3, a, a + 3, a + 2])
    top = len(positions); positions.append((cx, cy + hy, cz)); uvs.append((0.5, 0.5))
    for i in range(segments):
        indices.extend([top, ((i + 1) % segments) * 2 + 1, i * 2 + 1])
    pos_arr = np.array(positions, np.float32)
    idx_arr = np.array(indices, np.uint32)
    return MeshData(name, pos_arr, _compute_smooth_or_flat_normals(pos_arr, idx_arr), np.array(uvs, np.float32), idx_arr, material_index)


def combine_meshes(name: str, parts: List[MeshData], material_index: Optional[int] = None) -> MeshData:
    pos_parts, nrm_parts, uv_parts, idx_parts = [], [], [], []
    offset = 0
    mat = material_index if material_index is not None else (parts[0].material_index if parts else 0)
    for p in parts:
        if p.indices.size == 0:
            continue
        pos_parts.append(p.positions); nrm_parts.append(p.normals); uv_parts.append(p.uvs); idx_parts.append(p.indices + offset)
        offset += p.positions.shape[0]
    return MeshData(name, np.vstack(pos_parts).astype(np.float32), np.vstack(nrm_parts).astype(np.float32), np.vstack(uv_parts).astype(np.float32), np.concatenate(idx_parts).astype(np.uint32), mat)


def make_sign_texture(text: str, bg_rgb=(12, 54, 110), fg_rgb=(255, 214, 72)) -> np.ndarray:
    w, h = 512, 128
    if HAS_PIL:
        img = Image.new("RGBA", (w, h), (*bg_rgb, 255))
        draw = ImageDraw.Draw(img)
        draw.rectangle([6, 6, w - 6, h - 6], outline=(*fg_rgb, 255), width=4)
        font = ImageFont.load_default()
        bbox = draw.textbbox((0, 0), text, font=font)
        txt_layer = Image.new("RGBA", (max(1, bbox[2] - bbox[0] + 8), max(1, bbox[3] - bbox[1] + 4)), (0, 0, 0, 0))
        ImageDraw.Draw(txt_layer).text((4, 2), text, fill=(*fg_rgb, 255), font=font)
        scale = min((w - 48) / max(1, txt_layer.width), (h - 24) / max(1, txt_layer.height))
        txt_resized = txt_layer.resize((max(1, int(txt_layer.width * scale)), max(1, int(txt_layer.height * scale))), Image.Resampling.NEAREST)
        img.alpha_composite(txt_resized, ((w - txt_resized.width) // 2, (h - txt_resized.height) // 2))
        return np.asarray(img, dtype=np.uint8)
    arr = np.zeros((h, w, 4), dtype=np.uint8)
    arr[:, :, :3] = bg_rgb; arr[:, :, 3] = 255
    arr[6:12, :, :3] = fg_rgb; arr[-12:-6, :, :3] = fg_rgb
    return arr


def encode_png(rgba: np.ndarray) -> bytes:
    if HAS_PIL:
        buf = io.BytesIO()
        Image.fromarray(rgba, mode="RGBA").save(buf, format="PNG", optimize=True)
        return buf.getvalue()
    import zlib
    h, w, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack("!IIBBBBB", w, h, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, level=6)) + chunk(b"IEND", b"")


def build_airport_scene() -> SceneBuilder:
    sb = SceneBuilder()
    mat_floor = sb.get_or_create_material("Concourse_Tile", (0.86, 0.85, 0.82, 1.0), 0.05, 0.35)
    mat_apron = sb.get_or_create_material("Apron_Concrete", (0.34, 0.35, 0.37, 1.0), 0.0, 0.88)
    mat_runway = sb.get_or_create_material("Runway_Asphalt", (0.16, 0.17, 0.19, 1.0), 0.0, 0.92)
    mat_road = sb.get_or_create_material("Service_Road", (0.24, 0.25, 0.27, 1.0), 0.0, 0.85)
    mat_steel = sb.get_or_create_material("Structural_Steel", (0.62, 0.65, 0.69, 1.0), 0.85, 0.32)
    mat_roof = sb.get_or_create_material("Terminal_Roof", (0.82, 0.84, 0.87, 1.0), 0.45, 0.45, double_sided=True)
    mat_glass = sb.get_or_create_material("Curtain_Glass", (0.45, 0.72, 0.86, 0.36), 0.1, 0.08, alpha_mode="BLEND", double_sided=True)
    mat_desk = sb.get_or_create_material("Counter_Desk", (0.93, 0.92, 0.89, 1.0), 0.1, 0.5)
    mat_screen = sb.get_or_create_material("Display_Screen", (0.12, 0.45, 0.95, 1.0), roughness=0.2, emissive=(0.15, 0.55, 1.0))
    mat_belt = sb.get_or_create_material("Baggage_Belt", (0.18, 0.19, 0.21, 1.0), roughness=0.75)
    mat_seat = sb.get_or_create_material("Lounge_Seat", (0.14, 0.28, 0.58, 1.0), roughness=0.65)
    mat_shop = sb.get_or_create_material("DutyFree_Warm", (0.76, 0.52, 0.26, 1.0), roughness=0.55)
    mat_fence = sb.get_or_create_material("Perimeter_Fence", (0.55, 0.57, 0.60, 1.0), 0.7, 0.5, double_sided=True)
    mat_white_line = sb.get_or_create_material("Runway_White", (0.95, 0.95, 0.95, 1.0), roughness=0.6)
    mat_yellow_line = sb.get_or_create_material("Taxi_Yellow", (0.96, 0.76, 0.08, 1.0), roughness=0.6)
    mat_light_edge = sb.get_or_create_material("Edge_Light", (1.0, 0.95, 0.82, 1.0), emissive=(2.2, 2.0, 1.5))
    mat_light_app = sb.get_or_create_material("Approach_Light", (1.0, 0.55, 0.12, 1.0), emissive=(2.5, 1.2, 0.2))
    mat_fuse = sb.get_or_create_material("Aircraft_Fuselage", (0.96, 0.97, 0.98, 1.0), 0.2, 0.28)
    mat_saffron = sb.get_or_create_material("Livery_Saffron", (0.95, 0.45, 0.08, 1.0), 0.15, 0.35)
    mat_navy = sb.get_or_create_material("Livery_Navy", (0.07, 0.18, 0.46, 1.0), 0.2, 0.35)
    mat_livery_green = sb.get_or_create_material("Livery_Emerald_Green", (0.04, 0.48, 0.25, 1.0), 0.15, 0.32)
    mat_engine = sb.get_or_create_material("Engine_Cowl", (0.22, 0.24, 0.28, 1.0), 0.75, 0.3)
    mat_fan = sb.get_or_create_material("Engine_Fan", (0.55, 0.58, 0.62, 1.0), 0.9, 0.22)
    mat_tire = sb.get_or_create_material("Tire_Rubber", (0.09, 0.09, 0.10, 1.0), roughness=0.9)
    mat_bridge = sb.get_or_create_material("Jet_Bridge", (0.86, 0.88, 0.90, 1.0), 0.35, 0.45)
    mat_cargo = sb.get_or_create_material("Cargo_Building", (0.42, 0.48, 0.56, 1.0), roughness=0.75)
    mat_fuel = sb.get_or_create_material("Fuel_Tank", (0.85, 0.86, 0.88, 1.0), 0.6, 0.4)

    # Premium airport exterior materials
    mat_grass = sb.get_or_create_material("Exterior_Landscape_Grass", (0.12, 0.34, 0.16, 1.0), roughness=0.95)
    mat_palm = sb.get_or_create_material("Palm_Trunk", (0.38, 0.22, 0.11, 1.0), roughness=0.9)
    mat_leaf = sb.get_or_create_material("Tropical_Palm_Leaves", (0.08, 0.29, 0.12, 1.0), roughness=0.85, double_sided=True)
    mat_planter = sb.get_or_create_material("Garden_Planter_Stone", (0.65, 0.67, 0.68, 1.0), 0.15, 0.65)
    mat_curb = sb.get_or_create_material("Airport_Curb_Stone", (0.78, 0.79, 0.77, 1.0), 0.05, 0.8)
    mat_road_mark = sb.get_or_create_material("Dropoff_Road_Marking", (0.96, 0.96, 0.91, 1.0), roughness=0.7)
    mat_gold = sb.get_or_create_material("Airport_Champagne_Metal", (0.72, 0.55, 0.27, 1.0), 0.75, 0.3)
    mat_lamp = sb.get_or_create_material("Exterior_LED_Warm", (1.0, 0.83, 0.55, 1.0), emissive=(2.5, 1.8, 0.9))
    mat_sign_blue = sb.get_or_create_material("Airport_Sign_Navy", (0.025, 0.10, 0.27, 1.0), 0.25, 0.35)

    sb.add_mesh(make_box("Apron_Ground", (0.0, -0.25, 0.0), (160.0, 0.5, 140.0), mat_apron, 0.05))
    sb.add_mesh(make_box("Concourse_Floor", (0.0, 0.02, -14.0), (76.0, 0.04, 34.0), mat_floor, 0.2))

    # Premium passenger drop-off and landscaped terminal frontage
    exterior_parts = [
        make_box("Passenger_Dropoff_Road", (0.0, 0.035, 17.0), (148.0, 0.06, 15.0), mat_road, 0.08),
        make_box("Road_Central_Median", (0.0, 0.18, 17.0), (146.0, 0.30, 1.5), mat_curb, 0.3),
        make_box("Road_Outer_Curb_North", (0.0, 0.12, 9.0), (148.0, 0.20, 0.35), mat_curb, 0.3),
        make_box("Road_Outer_Curb_South", (0.0, 0.12, 25.0), (148.0, 0.20, 0.35), mat_curb, 0.3),
        make_box("Garden_Island_West", (-57.0, 0.10, 31.0), (30.0, 0.18, 8.0), mat_grass, 0.1),
        make_box("Garden_Island_Center", (0.0, 0.10, 31.0), (34.0, 0.18, 8.0), mat_grass, 0.1),
        make_box("Garden_Island_East", (57.0, 0.10, 31.0), (30.0, 0.18, 8.0), mat_grass, 0.1),
    ]
    for x in range(-68, 69, 8):
        exterior_parts.append(make_box("Dropoff_Lane_Dash", (x, 0.085, 13.0), (4.0, 0.025, 0.16), mat_road_mark, 1.0))
        exterior_parts.append(make_box("Dropoff_Lane_Dash", (x, 0.085, 21.0), (4.0, 0.025, 0.16), mat_road_mark, 1.0))
    for x in range(-12, 13, 3):
        exterior_parts.append(make_box("Entrance_Crosswalk", (x, 0.09, 8.0), (1.3, 0.025, 2.2), mat_road_mark, 1.0))
    sb.add_mesh(combine_meshes("Airport_Dropoff_Road_And_Gardens", exterior_parts))

    # Grand international airport entrance signage and lighting
    frontage_parts = [
        make_box("Airport_Entrance_Sign_Frame", (0.0, 7.0, 5.0), (30.0, 5.0, 0.8), mat_gold, 0.2),
        make_box("Airport_Entrance_Sign_Face", (0.0, 7.0, 5.48), (29.2, 4.2, 0.16), mat_sign_blue, 0.3),
        make_box("Airport_Entrance_Sign_Lower_Trim", (0.0, 4.35, 5.0), (30.0, 0.22, 0.8), mat_gold, 0.5),
    ]
    sign_mat = sb.get_or_create_material(
        "Airport_Entrance_Lettering",
        (1.0, 1.0, 1.0, 1.0),
        roughness=0.35,
        emissive=(0.45, 0.55, 0.75),
        texture_rgba=make_sign_texture("INTERNATIONAL AIRPORT", (8, 35, 78), (255, 255, 255))
    )
    frontage_parts.append(make_box("International_Airport_Lettering", (0.0, 7.0, 5.59), (27.0, 3.6, 0.08), sign_mat, 1.0))

    for lx in (-68, -34, 34, 68):
        frontage_parts.extend([
            make_cylinder_y("Streetlight_Pole", (lx, 4.0, 27.0), 0.13, 8.0, 10, mat_steel),
            make_box("Streetlight_Arm", (lx, 7.9, 26.0), (1.8, 0.16, 0.16), mat_steel, 0.5),
            make_box("Streetlight_LED", (lx, 7.78, 25.2), (1.2, 0.16, 0.65), mat_lamp, 0.5),
        ])
    sb.add_mesh(combine_meshes("Airport_Grand_Entrance_Sign_And_Streetlights", frontage_parts))
    sb.add_mesh(make_box("Runway_Strip", (0.0, 0.02, 54.0), (156.0, 0.04, 18.0), mat_runway, 0.05))
    sb.add_mesh(make_box("Service_Road_North", (0.0, 0.02, -38.0), (156.0, 0.04, 7.0), mat_road, 0.1))
    sb.add_mesh(make_box("Service_Road_Apron", (0.0, 0.02, 40.0), (156.0, 0.04, 6.0), mat_road, 0.1))

    runway_parts = []
    for x in range(-72, 73, 12):
        runway_parts.append(make_box("CL", (x, 0.05, 54.0), (6.0, 0.02, 0.6), mat_white_line, 1.0))
        runway_parts.append(make_box("EL_N", (x, 0.25, 45.2), (0.6, 0.4, 0.6), mat_light_edge, 1.0))
        runway_parts.append(make_box("EL_S", (x, 0.25, 62.8), (0.6, 0.4, 0.6), mat_light_edge, 1.0))
    for x in (-68, 68):
        for z_off in (-4.5, -1.5, 1.5, 4.5):
            runway_parts.append(make_box("THR", (x, 0.05, 54.0 + z_off), (8.0, 0.02, 1.1), mat_white_line, 1.0))
    for i in range(5):
        runway_parts.append(make_box("APP", (-76.0 - i * 0.8, 0.35, 54.0), (0.7, 0.5, 0.7), mat_light_app, 1.0))
    sb.add_mesh(combine_meshes("Runway_Markings_And_Lights", runway_parts))

    taxi_parts = [make_box("TaxiAxis", (0.0, 0.05, 43.0), (150.0, 0.02, 0.55), mat_yellow_line, 1.0)]
    for gx in (-22.0, 0.0, 22.0):
        taxi_parts.append(make_box("LeadIn", (gx, 0.05, 32.0), (0.45, 0.02, 22.0), mat_yellow_line, 1.0))
        taxi_parts.append(make_box("StopBar", (gx, 0.05, 14.0), (8.0, 0.02, 0.5), mat_yellow_line, 1.0))
    sb.add_mesh(combine_meshes("Taxiway_Guidance_Lines", taxi_parts))

    sb.add_mesh(combine_meshes("Boundary_Fencing", [
        make_box("F_N", (0.0, 1.2, -69.5), (159.0, 2.4, 0.2), mat_fence, 0.3),
        make_box("F_S", (0.0, 1.2, 69.5), (159.0, 2.4, 0.2), mat_fence, 0.3),
        make_box("F_W", (-79.5, 1.2, 0.0), (0.2, 2.4, 139.0), mat_fence, 0.3),
        make_box("F_E", (79.5, 1.2, 0.0), (0.2, 2.4, 139.0), mat_fence, 0.3),
    ]))

    # Premium T2-inspired lotus columns with champagne-gold detailing
    col_parts = []
    for x in (-36, -24, -12, 0, 12, 24, 36):
        for z in (-30, -18, -6, 2):
            col_parts.extend([
                make_cylinder_y("Lotus_Column_Shaft", (x, 4.25, z), 0.58, 8.1, 24, mat_steel),
                make_cylinder_y("Column_Base", (x, 0.35, z), 0.92, 0.45, 24, mat_roof),
                make_cylinder_y("Column_Gold_Base_Ring", (x, 0.68, z), 0.72, 0.12, 24, mat_gold),
                make_cylinder_y("Lotus_Capital_Lower", (x, 8.35, z), 1.05, 0.32, 24, mat_roof),
                make_cylinder_y("Lotus_Capital_Flare", (x, 8.58, z), 1.42, 0.22, 24, mat_steel),
                make_cylinder_y("Lotus_Capital_Gold_Ring", (x, 8.76, z), 1.18, 0.10, 24, mat_gold),
            ])
    sb.add_mesh(combine_meshes("Terminal_Lotus_Columns", col_parts))

    # Broad roof canopy with layered fascia and a visible coffered underside
    sb.add_mesh(make_box("Terminal_Roof_Canopy", (0.0, 9.3, -14.0), (80.0, 0.8, 38.0), mat_roof, 0.1))
    roof_trim_parts = [
        make_box("Roof_Front_Fascia", (0.0, 9.78, 4.8), (81.0, 0.42, 0.42), mat_navy, 0.3),
        make_box("Roof_Rear_Fascia", (0.0, 9.78, -32.8), (81.0, 0.42, 0.42), mat_navy, 0.3),
        make_box("Roof_West_Fascia", (-39.8, 9.78, -14.0), (0.42, 0.42, 37.5), mat_navy, 0.3),
        make_box("Roof_East_Fascia", (39.8, 9.78, -14.0), (0.42, 0.42, 37.5), mat_navy, 0.3),
        make_box("Terminal_Roof_Trim", (0.0, 9.98, 4.45), (80.0, 0.16, 0.22), mat_saffron, 0.2),
    ]
    for z in range(-30, 3, 4):
        roof_trim_parts.append(make_box("Coffered_Roof_Rib_X", (0.0, 8.86, float(z)), (77.0, 0.14, 0.16), mat_steel, 0.5))
    for x in range(-36, 37, 4):
        roof_trim_parts.append(make_box("Coffered_Roof_Rib_Z", (float(x), 8.86, -14.0), (0.16, 0.14, 35.0), mat_steel, 0.5))
    sb.add_mesh(combine_meshes("Terminal_Roof_Fascia_And_Coffers", roof_trim_parts))

    # Transparent curtain walls with fine structural mullions
    glass_parts = [
        make_box("Glass_W", (-37.5, 4.5, -14.0), (0.3, 8.8, 33.0), mat_glass, 0.2),
        make_box("Glass_E", (37.5, 4.5, -14.0), (0.3, 8.8, 33.0), mat_glass, 0.2),
        make_box("Glass_S_L", (-24.5, 4.5, 2.8), (25.0, 8.8, 0.3), mat_glass, 0.2),
        make_box("Glass_S_R", (24.5, 4.5, 2.8), (25.0, 8.8, 0.3), mat_glass, 0.2),
        make_box("Glass_S_Transom", (0.0, 7.6, 2.8), (24.0, 2.6, 0.3), mat_glass, 0.2),
        make_box("Glass_N_L", (-24.5, 4.5, -30.8), (25.0, 8.8, 0.3), mat_glass, 0.2),
        make_box("Glass_N_R", (24.5, 4.5, -30.8), (25.0, 8.8, 0.3), mat_glass, 0.2),
    ]
    for z in range(-30, 3, 4):
        for x in (-37.25, 37.25):
            glass_parts.append(make_box("Side_Glass_Mullion", (x, 4.5, float(z)), (0.12, 8.8, 0.16), mat_steel, 0.5))
    for x in range(-36, 37, 4):
        glass_parts.append(make_box("Front_Glass_Mullion", (float(x), 4.5, 2.62), (0.14, 8.8, 0.12), mat_steel, 0.5))
        glass_parts.append(make_box("Rear_Glass_Mullion", (float(x), 4.5, -30.62), (0.14, 8.8, 0.12), mat_steel, 0.5))
    sb.add_mesh(combine_meshes("Terminal_Glass_Curtain_And_Mullions", glass_parts))

    checkin_parts, screen_parts = [], []
    for island_x in (-26.0, -14.0, 14.0, 26.0):
        checkin_parts.append(make_box("Desk", (island_x, 0.6, -6.0), (6.0, 1.2, 1.4), mat_desk, 0.5))
        for sx in (-2.0, 0.0, 2.0):
            screen_parts.append(make_box("PC", (island_x + sx, 1.45, -5.8), (0.65, 0.45, 0.12), mat_screen, 1.0))
    sb.add_mesh(combine_meshes("CheckIn_Counters_And_Desks", checkin_parts))
    for bx in (-12.0, 12.0):
        screen_parts.append(make_box("FIDS", (bx, 4.2, -12.0), (6.5, 1.5, 0.3), mat_screen, 1.0))
    sb.add_mesh(combine_meshes("Flight_Information_Displays", screen_parts))

    sec_parts = []
    for gx in (-6.0, -2.0, 2.0, 6.0):
        sec_parts.extend([
            make_box("Gate_L", (gx - 0.55, 1.15, -15.5), (0.14, 2.3, 0.9), mat_steel, 1.0),
            make_box("Gate_R", (gx + 0.55, 1.15, -15.5), (0.14, 2.3, 0.9), mat_steel, 1.0),
            make_box("Gate_T", (gx, 2.32, -15.5), (1.24, 0.16, 0.9), mat_steel, 1.0),
        ])
    for ix in (-18.0, -14.0, -10.0, 10.0, 14.0, 18.0):
        sec_parts.append(make_box("Imm_Booth", (ix, 1.3, -20.0), (2.4, 2.6, 1.6), mat_desk, 0.5))
    sb.add_mesh(combine_meshes("Security_And_Immigration", sec_parts))
    sb.add_mesh(combine_meshes("Baggage_Conveyor_Belts", [make_box("Belt", (0.0, 0.45, bz), (22.0, 0.5, 1.5), mat_belt, 0.4) for bz in (-25.5, -28.0)]))

    seat_parts = [make_box("Seat", (sx, 0.35, rz), (2.4, 0.7, 0.75), mat_seat, 0.8) for rz in (-1.0, -9.5) for sx in range(-30, 31, 4) if not (-6 <= sx <= 6 and rz == -1.0)]
    sb.add_mesh(combine_meshes("Waiting_Lounge_Seats", seat_parts))
    sb.add_mesh(combine_meshes("Shops_Lounges_And_Cores", [
        make_box("DutyFree", (-31.5, 1.8, -15.0), (5.5, 3.6, 7.0), mat_shop, 0.4),
        make_box("Cafe", (31.5, 1.8, -15.0), (5.5, 3.6, 7.0), mat_shop, 0.4),
        make_box("Restrooms", (-31.5, 1.6, -25.5), (5.5, 3.2, 5.0), mat_desk, 0.4),
        make_box("Escalator_Core", (31.5, 1.6, -25.5), (5.5, 3.2, 5.0), mat_steel, 0.4),
    ]))

    for s_name, label, pos, dims in [
        ("Sign_DEPARTURES", "DEPARTURES", (0.0, 5.6, 3.15), (11.0, 2.2, 0.25)),
        ("Sign_ARRIVALS", "ARRIVALS", (0.0, 5.6, -31.15), (11.0, 2.2, 0.25)),
        ("Sign_SECURITY", "SECURITY", (0.0, 3.3, -15.0), (7.5, 1.3, 0.2)),
        ("Sign_GATES", "GATES A1-A6", (22.0, 5.2, 3.15), (8.5, 1.7, 0.2)),
        ("Sign_BAGGAGE", "BAGGAGE CLAIM", (0.0, 3.4, -24.2), (9.5, 1.4, 0.2)),
    ]:
        mat_s = sb.get_or_create_material(f"Mat_{s_name}", (1.0, 1.0, 1.0, 1.0), roughness=0.4, emissive=(0.18, 0.18, 0.18), texture_rgba=make_sign_texture(label))
        sb.add_mesh(make_box(s_name, pos, dims, mat_s, 1.0))

    sb.add_mesh(make_box("Passenger_Boarding_Bridge", (14.0, 3.2, 11.0), (3.2, 2.6, 15.0), mat_bridge, 0.4))
    ax, az = 18.0, 27.5
    sb.add_mesh(combine_meshes("Aircraft_Fuselage_And_Livery", [
        make_cylinder_x("Fuselage", (ax, 4.4, az), 2.35, 2.35, 34.0, 24, mat_fuse, True),
        make_cylinder_x("Nose", (ax + 18.8, 4.2, az), 1.45, 1.45, 4.2, 18, mat_fuse, True),
        make_cylinder_x("TailCone", (ax - 19.5, 5.1, az), 1.15, 1.15, 6.2, 16, mat_fuse, True),
        make_box("Stripe_Saffron", (ax, 4.9, az), (33.5, 0.45, 4.76), mat_saffron, 0.2),
        make_box("Stripe_Navy", (ax, 4.2, az), (33.5, 0.35, 4.78), mat_navy, 0.2),
        make_box("Stripe_Emerald", (ax, 3.75, az), (33.5, 0.22, 4.78), mat_livery_green, 0.2),
        *[make_box("Passenger_Window", (ax - 14.0 + wi * 2.35, 5.25, az + 2.30), (0.82, 0.48, 0.12), mat_navy, 1.0) for wi in range(13)],
        make_box("Cockpit_Windshield", (ax + 17.0, 5.15, az + 1.45), (2.3, 1.0, 0.16), mat_navy, 0.8),
        make_box("Door_L", (ax + 8.5, 4.1, az + 2.32), (1.2, 2.1, 0.18), mat_navy, 1.0),
        make_box("Cargo_Door", (ax - 6.0, 3.2, az + 2.32), (2.2, 1.3, 0.18), mat_steel, 1.0),
    ]))
    sb.add_mesh(combine_meshes("Aircraft_Wings_And_Stabilizers", [
        make_box("Wing_L", (ax + 1.0, 3.6, az + 11.5), (6.5, 0.55, 18.5), mat_fuse, 0.2),
        make_box("Wing_R", (ax + 1.0, 3.6, az - 11.5), (6.5, 0.55, 18.5), mat_fuse, 0.2),
        make_box("Winglet_L", (ax - 1.2, 5.6, az + 20.6), (2.2, 3.8, 0.35), mat_saffron, 0.4),
        make_box("Winglet_R", (ax - 1.2, 5.6, az - 20.6), (2.2, 3.8, 0.35), mat_saffron, 0.4),
        make_box("V_Tail", (ax - 18.2, 9.8, az), (6.8, 8.2, 0.55), mat_navy, 0.25),
        make_box("Tail_Saffron_Band", (ax - 18.2, 11.2, az + 0.30), (6.5, 1.2, 0.12), mat_saffron, 0.3),
        make_box("Tail_Green_Band", (ax - 18.2, 8.7, az + 0.30), (6.5, 1.2, 0.12), mat_livery_green, 0.3),
        make_box("H_Tail_L", (ax - 19.6, 5.8, az + 4.8), (3.2, 0.35, 7.6), mat_fuse, 0.3),
        make_box("H_Tail_R", (ax - 19.6, 5.8, az - 4.8), (3.2, 0.35, 7.6), mat_fuse, 0.3),
    ]))
    eng = []
    for ez in (az + 8.5, az - 8.5):
        eng.extend([
            make_cylinder_x("Nacelle", (ax + 3.2, 2.35, ez), 1.35, 1.35, 5.6, 20, mat_engine, False),
            make_cylinder_x("FanDisk", (ax + 5.6, 2.35, ez), 1.18, 1.18, 0.4, 18, mat_fan, True),
            make_box("Pylon", (ax + 2.4, 3.1, ez), (3.4, 1.2, 0.65), mat_steel, 0.5),
        ])
    sb.add_mesh(combine_meshes("Aircraft_Jet_Engines", eng))
    gear = []
    for gx, gz, sh in ((ax + 14.5, az, 3.1), (ax + 0.5, az + 4.2, 3.4), (ax + 0.5, az - 4.2, 3.4)):
        gear.extend([
            make_cylinder_y("Strut", (gx, sh * 0.5, gz), 0.22, sh, 10, mat_steel),
            make_cylinder_x("Wheel", (gx, 0.62, gz), 0.62, 0.62, 0.55, 14, mat_tire, True),
        ])
    sb.add_mesh(combine_meshes("Aircraft_Landing_Gear", gear))

    sb.add_mesh(combine_meshes("Control_Tower", [
        make_box("ATC_Base", (-52.0, 4.0, -18.0), (12.0, 8.0, 12.0), mat_desk, 0.2),
        make_cylinder_y("ATC_Shaft", (-52.0, 18.0, -18.0), 3.4, 20.0, 16, mat_fuse),
        make_cylinder_y("ATC_Cab", (-52.0, 30.2, -18.0), 5.2, 4.2, 16, mat_glass),
        make_cylinder_y("ATC_Roof", (-52.0, 32.6, -18.0), 5.6, 0.9, 16, mat_steel),
        make_cylinder_y("ATC_Mast", (-52.0, 37.5, -18.0), 0.16, 9.0, 8, mat_steel),
    ]))
    sb.add_mesh(combine_meshes("Cargo_Terminal", [
        make_box("Cargo_Hall", (58.0, 5.5, -18.0), (26.0, 11.0, 22.0), mat_cargo, 0.15),
        make_box("Cargo_Roof", (58.0, 11.3, -18.0), (27.2, 0.6, 23.2), mat_steel, 0.15),
    ]))
    sb.add_mesh(combine_meshes("Fuel_Service_Area", [
        make_cylinder_y("Tank_1", (-62.0, 3.5, 22.0), 4.5, 7.0, 16, mat_fuel),
        make_cylinder_y("Tank_2", (-48.0, 3.5, 22.0), 4.5, 7.0, 16, mat_fuel),
        make_box("Fuel_Bund", (-55.0, 0.4, 22.0), (26.0, 0.8, 14.0), mat_apron, 0.2),
    ]))
    gse = []
    for cx, cz in ((-8.0, 16.0), (-5.2, 16.0), (-2.4, 16.0), (34.0, 19.0), (37.5, 19.0)):
        gse.extend([
            make_box("Cart", (cx, 0.65, cz), (1.8, 1.3, 3.2), mat_steel, 0.6),
            make_box("Tractor_Cab", (cx, 1.1, cz - 2.2), (1.6, 1.6, 1.6), mat_saffron, 0.6),
        ])
    sb.add_mesh(combine_meshes("Ground_Support_And_Baggage_Carts", gse))
    return sb


def export_glb(scene: SceneBuilder, output_path: str) -> None:
    bin_buf = bytearray()
    def pad4(b: bytearray) -> None:
        while len(b) % 4 != 0:
            b.append(0)
    buffer_views, accessors, images, textures, gltf_materials, gltf_meshes, gltf_nodes = [], [], [], [], [], [], []
    def add_view(data: bytes, target: Optional[int] = None) -> int:
        pad4(bin_buf); off = len(bin_buf); bin_buf.extend(data)
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target is not None: v["target"] = target
        buffer_views.append(v); return len(buffer_views) - 1

    for mat in scene.materials:
        pbr = {"baseColorFactor": list(mat.base_color), "metallicFactor": mat.metallic, "roughnessFactor": mat.roughness}
        if mat.texture_rgba is not None:
            img_idx = len(images); images.append({"bufferView": add_view(encode_png(mat.texture_rgba)), "mimeType": "image/png"})
            tex_idx = len(textures); textures.append({"source": img_idx})
            pbr["baseColorTexture"] = {"index": tex_idx}
        gm = {"name": mat.name, "pbrMetallicRoughness": pbr, "doubleSided": mat.double_sided}
        if mat.alpha_mode != "OPAQUE": gm["alphaMode"] = mat.alpha_mode
        if any(c > 0.0 for c in mat.emissive): gm["emissiveFactor"] = list(mat.emissive)
        gltf_materials.append(gm)

    for m in scene.meshes:
        pos, nrm, uv, idx = m.positions.astype(np.float32), m.normals.astype(np.float32), m.uvs.astype(np.float32), m.indices.astype(np.uint32)
        pa = len(accessors); accessors.append({"bufferView": add_view(pos.tobytes(), 34962), "componentType": 5126, "count": int(pos.shape[0]), "type": "VEC3", "min": pos.min(axis=0).tolist(), "max": pos.max(axis=0).tolist()})
        na = len(accessors); accessors.append({"bufferView": add_view(nrm.tobytes(), 34962), "componentType": 5126, "count": int(nrm.shape[0]), "type": "VEC3"})
        ua = len(accessors); accessors.append({"bufferView": add_view(uv.tobytes(), 34962), "componentType": 5126, "count": int(uv.shape[0]), "type": "VEC2"})
        ia = len(accessors); accessors.append({"bufferView": add_view(idx.tobytes(), 34963), "componentType": 5125, "count": int(idx.shape[0]), "type": "SCALAR"})
        mi = len(gltf_meshes); gltf_meshes.append({"name": m.name, "primitives": [{"attributes": {"POSITION": pa, "NORMAL": na, "TEXCOORD_0": ua}, "indices": ia, "material": m.material_index}]})
        gltf_nodes.append({"name": m.name, "mesh": mi})

    pad4(bin_buf)
    gltf_json = {"asset": {"version": "2.0", "generator": "generate_airport.py"}, "scene": 0, "scenes": [{"name": "IndianInternationalAirport", "nodes": list(range(len(gltf_nodes)))}], "nodes": gltf_nodes, "meshes": gltf_meshes, "materials": gltf_materials, "textures": textures, "images": images, "buffers": [{"byteLength": len(bin_buf)}], "bufferViews": buffer_views, "accessors": accessors}
    jb = json.dumps(gltf_json, separators=(",", ":")).encode("utf-8")
    while len(jb) % 4 != 0: jb += b" "
    with open(output_path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(bin_buf)))
        f.write(struct.pack("<II", len(jb), 0x4E4F534A) + jb)
        f.write(struct.pack("<II", len(bin_buf), 0x004E4942) + bytes(bin_buf))


def main() -> None:
    scene = build_airport_scene()
    export_glb(scene, "indian_international_airport.glb")
    print(f"Exported indian_international_airport.glb | Objects: {len(scene.meshes)} | Triangles: {sum(m.indices.size // 3 for m in scene.meshes)}")


if __name__ == "__main__":
    main()
