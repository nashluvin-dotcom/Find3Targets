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



def make_tapered_column(name: str, center: Tuple[float, float, float],
                        radius_bottom: float, radius_top: float,
                        height: float, segments: int,
                        material_index: int = 0) -> MeshData:
    cx, cy, cz = center
    half = height * 0.5
    positions, uvs, indices = [], [], []
    for i in range(segments + 1):
        angle = 2.0 * math.pi * i / segments
        x, z = math.cos(angle), math.sin(angle)
        positions.extend([
            (cx + radius_bottom * x, cy - half, cz + radius_bottom * z),
            (cx + radius_top * x, cy + half, cz + radius_top * z)
        ])
        u = i / segments
        uvs.extend([(u, 0.0), (u, 1.0)])
    for i in range(segments):
        a = i * 2
        indices.extend([a, a + 1, a + 3, a, a + 3, a + 2])
    pos = np.asarray(positions, dtype=np.float32)
    idx = np.asarray(indices, dtype=np.uint32)
    return MeshData(name, pos, _compute_smooth_or_flat_normals(pos, idx),
                    np.asarray(uvs, dtype=np.float32), idx, material_index)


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

    # Reference airport materials
    concrete = sb.get_or_create_material("Airport_Concrete", (0.38, 0.40, 0.43, 1), 0.0, 0.9)
    marble = sb.get_or_create_material("Terminal_Marble", (0.88, 0.87, 0.83, 1), 0.05, 0.32)
    steel = sb.get_or_create_material("Dark_Structural_Steel", (0.19, 0.23, 0.29, 1), 0.75, 0.35)
    metal = sb.get_or_create_material("White_Metal", (0.83, 0.86, 0.89, 1), 0.55, 0.35)
    gold = sb.get_or_create_material("Champagne_Gold", (0.72, 0.53, 0.25, 1), 0.8, 0.28)
    blue = sb.get_or_create_material("Airport_Brand_Blue", (0.025, 0.10, 0.28, 1), 0.25, 0.3)
    sky = sb.get_or_create_material("Sky_Accent", (0.08, 0.48, 0.72, 1), 0.25, 0.3)
    glass = sb.get_or_create_material("Terminal_Glass", (0.48, 0.72, 0.84, 0.38), 0.1, 0.12, alpha_mode="BLEND", double_sided=True)
    clear = sb.get_or_create_material("Clear_Glass", (0.72, 0.86, 0.92, 0.22), 0.05, 0.08, alpha_mode="BLEND", double_sided=True)
    screen = sb.get_or_create_material("Digital_Screens", (0.025, 0.20, 0.42, 1), 0.1, 0.2, emissive=(0.08, 0.28, 0.65))
    seat = sb.get_or_create_material("Lounge_Seats", (0.08, 0.20, 0.39, 1), 0.1, 0.65)
    belt = sb.get_or_create_material("Baggage_Belt", (0.12, 0.14, 0.17, 1), 0.1, 0.8)
    shop = sb.get_or_create_material("Shop_Warm", (0.72, 0.43, 0.18, 1), 0.15, 0.55)
    road = sb.get_or_create_material("Road_Asphalt", (0.20, 0.22, 0.25, 1), 0, 0.95)
    runway = sb.get_or_create_material("Runway_Asphalt", (0.12, 0.13, 0.15, 1), 0, 0.95)
    white = sb.get_or_create_material("Road_Markings", (0.94, 0.94, 0.91, 1), 0, 0.65)
    yellow = sb.get_or_create_material("Taxiway_Yellow", (0.98, 0.72, 0.08, 1), 0, 0.6)
    fuse = sb.get_or_create_material("Aircraft_White", (0.94, 0.96, 0.98, 1), 0.2, 0.3)
    saffron = sb.get_or_create_material("Aircraft_Saffron", (0.96, 0.43, 0.07, 1), 0.1, 0.35)
    green = sb.get_or_create_material("Aircraft_Green", (0.04, 0.43, 0.22, 1), 0.1, 0.35)
    navy = sb.get_or_create_material("Aircraft_Navy", (0.035, 0.12, 0.34, 1), 0.2, 0.35)
    tire = sb.get_or_create_material("Aircraft_Tires", (0.055, 0.06, 0.07, 1), 0, 0.95)
    cargo = sb.get_or_create_material("Cargo_Terminal", (0.43, 0.49, 0.56, 1), 0.1, 0.8)

    def box(name, pos, size, mat, uv=0.25):
        sb.add_mesh(make_box(name, pos, size, mat, uv))

    def batch(name, parts):
        if parts:
            sb.add_mesh(combine_meshes(name, parts))

    # Airport ground, apron, taxiway and runway
    box("Airport_Ground", (0, -0.45, -35), (460, 0.5, 420), concrete, 0.08)
    box("Aircraft_Apron", (0, -0.12, -62), (240, 0.18, 88), concrete, 0.12)
    box("Main_Runway", (0, -0.08, -124), (340, 0.16, 26), runway, 0.12)
    box("Taxiway", (12, -0.04, -100), (18, 0.08, 22), road, 0.12)
    box("Dropoff_Road", (0, -0.08, 46), (220, 0.16, 20), road, 0.1)
    box("Terminal_Front_Plaza", (0, -0.02, 32), (140, 0.08, 10), marble, 0.12)
    road_marks = []
    for x in range(-104, 105, 12):
        road_marks.append(make_box("Dropoff_Lane_Marking", (x, 0.015, 46), (5, 0.025, 0.18), white, 1))
    for x in range(-160, 161, 20):
        road_marks.append(make_box("Runway_Center_Marking", (x, 0.015, -124), (10, 0.025, 0.45), white, 1))
    for z in (-112, -136):
        road_marks.append(make_box("Runway_Edge_Marking", (0, 0.015, z), (330, 0.025, 0.22), white, 1))
    road_marks.append(make_box("Taxiway_Center_Line", (12, 0.02, -100), (0.35, 0.03, 22), yellow, 1))
    batch("Airport_Road_And_Runway_Markings", road_marks)

    # T2 terminal marble floor and glass envelope
    box("Terminal_Marble_Floor", (0, 0.04, 1), (92, 0.08, 50), marble, 0.18)
    glass_parts = [
        make_box("West_Glass_Wall", (-46, 7.5, 1), (0.28, 15, 50), glass, 0.5),
        make_box("East_Glass_Wall", (46, 7.5, 1), (0.28, 15, 50), glass, 0.5),
        make_box("Rear_Glass_Left", (-24, 7.5, -24), (44, 15, 0.28), glass, 0.5),
        make_box("Rear_Glass_Right", (24, 7.5, -24), (44, 15, 0.28), glass, 0.5),
        make_box("Front_Glass_Left", (-31, 7.5, 26), (30, 15, 0.28), glass, 0.5),
        make_box("Front_Glass_Right", (31, 7.5, 26), (30, 15, 0.28), glass, 0.5),
        make_box("Front_Glass_Transom", (0, 13.8, 26), (32, 2.4, 0.28), glass, 0.5),
    ]
    for z in range(-20, 25, 5):
        for x in (-45.78, 45.78):
            glass_parts.append(make_box("Side_Glass_Mullion", (x, 7.5, z), (0.13, 15, 0.18), metal, 1))
    for x in range(-42, 43, 6):
        glass_parts.append(make_box("Front_Glass_Mullion", (x, 7.5, 25.78), (0.16, 15, 0.14), metal, 1))
        glass_parts.append(make_box("Rear_Glass_Mullion", (x, 7.5, -23.78), (0.16, 15, 0.14), metal, 1))
    batch("Terminal_Curtain_Glass_Walls", glass_parts)

    # Large overhanging T2 canopy and fascia
    box("T2_Canopy_Roof", (0, 15.2, 1), (112, 1.4, 68), metal, 0.08)
    roof_parts = [
        make_box("Front_Blue_Fascia", (0, 14.65, 35), (112, 1.0, 0.55), blue, 0.5),
        make_box("Rear_Blue_Fascia", (0, 14.65, -33), (112, 1.0, 0.55), blue, 0.5),
        make_box("West_Canopy_Fascia", (-55.7, 14.65, 1), (0.55, 1.0, 68), blue, 0.5),
        make_box("East_Canopy_Fascia", (55.7, 14.65, 1), (0.55, 1.0, 68), blue, 0.5),
        make_box("Sky_Accent_Front", (0, 15.85, 34.5), (108, 0.22, 0.25), sky, 0.5),
    ]
    for z in range(-28, 34, 4):
        roof_parts.append(make_box("Coffered_Roof_Rib", (0, 14.42, z), (108, 0.14, 0.18), steel, 0.5))
    for x in range(-52, 53, 4):
        roof_parts.append(make_box("Coffered_Roof_Cross_Rib", (x, 14.42, 1), (0.16, 0.14, 64), steel, 0.5))
    batch("T2_Canopy_Coffers_And_Fascia", roof_parts)

    # Lotus columns: exterior and interior rows
    lotus = []
    for x in (-34, -17, 17, 34):
        for z in (31.5, 7.5):
            lotus.extend([
                make_cylinder_y("Lotus_Column_Shaft", (x, 5.6, z), 0.95, 11.2, 16, metal),
                make_cylinder_y("Lotus_Column_Base", (x, 0.35, z), 1.35, 0.7, 16, metal),
                make_cylinder_y("Lotus_Column_Gold_Ring", (x, 1.0, z), 1.05, 0.18, 16, gold),
                make_tapered_column("Lotus_Flared_Capital", (x, 12.7, z), 1.0, 4.2, 3.4, 16, metal),
                make_cylinder_y("Lotus_Capital_Gold_Ring", (x, 14.35, z), 4.0, 0.18, 20, gold),
            ])
    batch("T2_Lotus_Columns", lotus)

    # Airport signage
    for name, label, pos, dims in [
        ("International_Airport_Sign", "INTERNATIONAL AIRPORT", (0, 11.0, 25.45), (28, 4.0, 0.2)),
        ("Departures_Sign", "DEPARTURES", (-23, 10.0, 5), (12, 2.4, 0.25)),
        ("Arrivals_Sign", "ARRIVALS", (23, 10.0, -22.8), (12, 2.4, 0.25)),
        ("Security_Sign", "SECURITY", (0, 5.0, -3.0), (9, 1.8, 0.22)),
        ("Gates_Sign", "GATES A1 - A4", (22, 9.0, -20.0), (13, 2.2, 0.22)),
    ]:
        sign_mat = sb.get_or_create_material(
            "Texture_" + name, (1, 1, 1, 1), roughness=0.4,
            emissive=(0.12, 0.16, 0.22),
            texture_rgba=make_sign_texture(label, (8, 35, 78), (255, 255, 255))
        )
        box(name, pos, dims, sign_mat, 1)

    # Check-in islands and digital monitors
    checkin = []
    for x in (-18, 12, 28):
        checkin.extend([
            make_box("Checkin_Counter", (x, 0.75, 14), (10, 1.5, 2.0), metal, 0.5),
            make_box("Checkin_Blue_Front", (x, 0.65, 12.96), (9.6, 0.7, 0.12), blue, 0.5),
        ])
        for dx in (-3, 0, 3):
            checkin.append(make_box("Checkin_Monitor", (x + dx, 1.85, 14), (0.9, 0.8, 0.18), screen, 1))
    batch("Checkin_Islands", checkin)

    fids = []
    for x in (-12, 12):
        fids.extend([
            make_box("Flight_Information_Display", (x, 5.4, 8.5), (8, 2.5, 0.35), screen, 1),
            make_box("FIDS_Support", (x, 3.9, 8.5), (0.22, 1.5, 0.22), steel, 1),
        ])
    batch("Flight_Information_Displays", fids)

    # Baggage claim and information desk
    batch("Baggage_Claim", [
        make_box("Baggage_Carousel_Base", (-34, 0.55, 12), (14, 1.1, 3.2), belt, 0.5),
        make_box("Baggage_Carousel_Belt", (-34, 1.15, 12), (14.5, 0.18, 3.5), steel, 0.5),
        make_box("Baggage_Luggage_One", (-38, 1.8, 12), (1.5, 1.2, 1.0), shop, 0.5),
        make_box("Baggage_Luggage_Two", (-31, 1.8, 12), (1.2, 1.2, 0.9), blue, 0.5),
    ])
    batch("Information_Desk", [
        make_box("Info_Desk_Counter", (0, 0.8, 1), (8, 1.6, 2.0), metal, 0.5),
        make_box("Info_Desk_Front", (0, 0.8, 0.0), (7.6, 0.8, 0.12), blue, 0.5),
        make_box("Info_Desk_Screen", (0, 1.9, 1), (2.0, 0.8, 0.15), screen, 1),
    ])

    # Security screening lanes
    security = []
    for x in (-12, -6, 0, 6, 12):
        security.extend([
            make_box("Security_Conveyor", (x, 0.65, -4), (3.5, 1.3, 1.8), steel, 0.5),
            make_box("Security_Scanner", (x, 1.8, -4), (1.2, 2.3, 1.6), metal, 0.5),
            make_box("Security_Display", (x, 3.1, -4), (0.8, 0.5, 0.12), screen, 1),
        ])
    batch("Security_Screening", security)

    # Lounge seating and boarding gates
    lounge = []
    for z in (-14, -17.5):
        for x in range(-14, 17, 4):
            lounge.extend([
                make_box("Lounge_Seat_Base", (x, 0.55, z), (2.6, 0.45, 0.9), steel, 0.5),
                make_box("Lounge_Seat_Back", (x, 1.15, z - 0.32), (2.6, 1.0, 0.25), seat, 0.5),
            ])
    batch("Passenger_Lounge_Seats", lounge)
    gates = []
    for i, x in enumerate((-18, -6, 6, 18), 1):
        gates.extend([
            make_box("Boarding_Gate_Pillar", (x, 2.0, -22.5), (0.35, 4, 1.0), steel, 0.5),
            make_box("Boarding_Gate_Display", (x, 4.5, -22.5), (3.2, 1.1, 0.25), blue, 0.5),
        ])
    batch("Boarding_Gates_A1_A4", gates)

    # Duty Free, Mumbai Cafe and glass elevator
    batch("Airport_Shops", [
        make_box("Duty_Free_Shop", (-36, 2.0, -15), (9, 4, 7), shop, 0.5),
        make_box("Duty_Free_Glass", (-36, 2.2, -11.35), (8, 3.4, 0.12), clear, 0.5),
        make_box("Mumbai_Cafe", (36, 2.0, -15), (9, 4, 7), shop, 0.5),
        make_box("Cafe_Glass_Front", (36, 2.2, -11.35), (8, 3.4, 0.12), clear, 0.5),
    ])
    batch("Glass_Elevator", [
        make_box("Elevator_Shaft", (39, 5, 4), (5, 10, 5), clear, 0.5),
        make_box("Elevator_Frame_Left", (36.35, 5, 4), (0.18, 10, 5.2), metal, 0.5),
        make_box("Elevator_Frame_Right", (41.65, 5, 4), (0.18, 10, 5.2), metal, 0.5),
        make_box("Elevator_Roof", (39, 10.1, 4), (5.5, 0.25, 5.5), metal, 0.5),
    ])

    # Passenger aircraft with Indian tricolour livery
    ax, az = 12.0, -48.0
    batch("Passenger_Aircraft_Fuselage", [
        make_cylinder_x("Aircraft_Fuselage", (ax, 4.4, az), 2.35, 2.35, 34, 28, fuse, True),
        make_cylinder_x("Aircraft_Nose", (ax + 18.5, 4.2, az), 1.45, 1.45, 4.5, 20, fuse, True),
        make_cylinder_x("Aircraft_Tail_Cone", (ax - 19, 5.0, az), 1.2, 1.2, 5.5, 18, fuse, True),
        make_box("Aircraft_Saffron_Livery", (ax, 4.95, az), (33, 0.42, 4.72), saffron, 0.3),
        make_box("Aircraft_Navy_Livery", (ax, 4.35, az), (33, 0.34, 4.76), navy, 0.3),
        make_box("Aircraft_Green_Livery", (ax, 3.85, az), (33, 0.24, 4.76), green, 0.3),
        *[make_box("Aircraft_Cabin_Window", (ax - 14 + i * 2.3, 5.25, az + 2.3), (0.8, 0.42, 0.12), navy, 1) for i in range(13)],
        make_box("Aircraft_Cockpit_Windows", (ax + 17, 5.2, az + 1.5), (2.3, 0.9, 0.15), navy, 1),
    ])
    batch("Aircraft_Wings_And_Tail", [
        make_box("Aircraft_Main_Wing", (ax + 1, 3.6, az), (7, 0.55, 38), fuse, 0.3),
        make_box("Aircraft_Tail_Fin", (ax - 18, 9.3, az), (6.5, 8.0, 0.6), navy, 0.3),
        make_box("Aircraft_Horizontal_Tail", (ax - 19, 5.8, az), (4, 0.4, 15), fuse, 0.3),
        make_box("Aircraft_Tail_Saffron", (ax - 18, 11.5, az + 0.35), (6.2, 1.0, 0.15), saffron, 0.5),
        make_box("Aircraft_Tail_Green", (ax - 18, 8.7, az + 0.35), (6.2, 1.0, 0.15), green, 0.5),
    ])
    engines = []
    for ez in (az + 9, az - 9):
        engines.extend([
            make_cylinder_x("Aircraft_Engine", (ax + 3, 2.35, ez), 1.35, 1.35, 5.5, 20, steel, False),
            make_cylinder_x("Aircraft_Engine_Fan", (ax + 5.8, 2.35, ez), 1.12, 1.12, 0.25, 20, metal, True),
        ])
    batch("Aircraft_Jet_Engines", engines)
    landing = []
    for gx, gz, height in ((ax + 14, az, 3.1), (ax + 1, az + 5, 3.4), (ax + 1, az - 5, 3.4)):
        landing.extend([
            make_cylinder_y("Aircraft_Landing_Strut", (gx, height / 2, gz), 0.18, height, 10, metal),
            make_cylinder_x("Aircraft_Landing_Wheel", (gx, 0.55, gz), 0.58, 0.58, 0.5, 14, tire, True),
        ])
    batch("Aircraft_Landing_Gear", landing)

    # Jet bridge, airport bus and fuel service truck
    batch("Aircraft_Jet_Bridge", [
        make_box("Jet_Bridge_Corridor", (12, 4.4, -33), (3.2, 2.6, 15), metal, 0.5),
        make_box("Jet_Bridge_Glass", (12, 4.5, -25.45), (2.5, 1.7, 0.12), clear, 0.5),
        make_box("Jet_Bridge_Support", (12, 1.8, -34), (0.6, 3.6, 0.6), steel, 0.5),
    ])
    batch("Airport_Service_Bus", [
        make_box("Airport_Bus_Body", (-14, 1.8, -38), (9, 3.6, 3.2), white, 0.5),
        make_box("Airport_Bus_Windows", (-14, 2.5, -36.35), (7.8, 1.4, 0.12), blue, 0.5),
        make_cylinder_x("Airport_Bus_Wheel_One", (-17, 0.65, -39.3), 0.65, 0.65, 0.35, 14, tire, True),
        make_cylinder_x("Airport_Bus_Wheel_Two", (-11, 0.65, -39.3), 0.65, 0.65, 0.35, 14, tire, True),
    ])
    batch("Airport_Fuel_Truck", [
        make_box("Fuel_Truck_Cab", (34, 1.4, -42), (3.2, 2.8, 3.2), saffron, 0.5),
        make_box("Fuel_Truck_Tank", (38, 1.8, -42), (5.5, 2.8, 3.0), metal, 0.5),
        make_cylinder_x("Fuel_Truck_Wheel_A", (33, 0.55, -43.5), 0.55, 0.55, 0.35, 12, tire, True),
        make_cylinder_x("Fuel_Truck_Wheel_B", (38, 0.55, -43.5), 0.55, 0.55, 0.35, 12, tire, True),
    ])

    # Air traffic control tower
    batch("Air_Traffic_Control_Tower", [
        make_box("ATC_Tower_Base", (-54, 4, -66), (12, 8, 12), metal, 0.5),
        make_cylinder_y("ATC_Tower_Shaft", (-54, 17, -66), 3.2, 18, 16, metal),
        make_cylinder_y("ATC_Glass_Cabin", (-54, 28, -66), 5.0, 4.0, 16, clear),
        make_cylinder_y("ATC_Roof", (-54, 30.2, -66), 5.5, 0.6, 16, steel),
        make_cylinder_y("ATC_Antenna", (-54, 35, -66), 0.14, 9, 8, steel),
    ])

    # Cargo terminal
    batch("Airport_Cargo_Terminal", [
        make_box("Cargo_Hall", (84, 5.5, -78), (30, 11, 24), cargo, 0.15),
        make_box("Cargo_Roof", (84, 11.3, -78), (31.5, 0.6, 25.5), steel, 0.15),
        make_box("Cargo_Front_Shutter", (84, 3.2, -65.85), (8, 6.4, 0.18), blue, 0.5),
    ])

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
