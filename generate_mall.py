import numpy as np
import json
import struct
import math
import os
from PIL import Image, ImageDraw, ImageFont
import io

class GLBBuilder:
    def __init__(self):
        self.nodes = []
        self.meshes = []
        self.materials = []
        self.textures = []
        self.images = []
        self.samplers = []
        self.buffers = bytearray()
        self.buffer_views = []
        self.accessors = []
        self.scene_nodes = []

        self.samplers.append({
            "magFilter": 9729,
            "minFilter": 9987,
            "wrapS": 10497,
            "wrapT": 10497
        })

    def _align4(self):
        while len(self.buffers) % 4 != 0:
            self.buffers.append(0)

    def add_buffer_view(self, data_bytes, target=None):
        self._align4()
        offset = len(self.buffers)
        self.buffers.extend(data_bytes)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(data_bytes)}
        if target is not None:
            bv["target"] = target
        idx = len(self.buffer_views)
        self.buffer_views.append(bv)
        return idx

    def add_accessor(self, bv_idx, component_type, count, acc_type, min_vals=None, max_vals=None):
        acc = {"bufferView": bv_idx, "componentType": component_type, "count": count, "type": acc_type}
        if min_vals is not None:
            acc["min"] = [float(x) for x in min_vals]
        if max_vals is not None:
            acc["max"] = [float(x) for x in max_vals]
        idx = len(self.accessors)
        self.accessors.append(acc)
        return idx

    def add_image_png(self, pil_img):
        buf = io.BytesIO()
        pil_img.save(buf, format="PNG", optimize=True)
        png_bytes = buf.getvalue()
        bv_idx = self.add_buffer_view(png_bytes)
        img_idx = len(self.images)
        self.images.append({"mimeType": "image/png", "bufferView": bv_idx})
        tex_idx = len(self.textures)
        self.textures.append({"sampler": 0, "source": img_idx})
        return tex_idx

    def add_material(self, name, base_color=(0.8, 0.8, 0.8, 1.0), metallic=0.0, roughness=0.8,
                     base_tex=None, emissive=(0.0, 0.0, 0.0), emissive_tex=None,
                     double_sided=False, alpha_mode="OPAQUE"):
        pbr = {
            "baseColorFactor": [float(x) for x in base_color],
            "metallicFactor": float(metallic),
            "roughnessFactor": float(roughness)
        }
        if base_tex is not None:
            pbr["baseColorTexture"] = {"index": base_tex}
        mat = {
            "name": name,
            "pbrMetallicRoughness": pbr,
            "doubleSided": double_sided,
            "alphaMode": alpha_mode
        }
        if any(e > 0.0 for e in emissive) or emissive_tex is not None:
            mat["emissiveFactor"] = [float(x) for x in emissive]
            if emissive_tex is not None:
                mat["emissiveTexture"] = {"index": emissive_tex}
        idx = len(self.materials)
        self.materials.append(mat)
        return idx

    def add_mesh(self, name, primitives):
        gltf_prims = []
        for p in primitives:
            pos = np.asarray(p["positions"], dtype=np.float32)
            nrm = np.asarray(p["normals"], dtype=np.float32)
            uv = np.asarray(p["uvs"], dtype=np.float32)
            idx = np.asarray(p["indices"], dtype=np.uint32).flatten()

            pos_bv = self.add_buffer_view(pos.tobytes(), target=34962)
            nrm_bv = self.add_buffer_view(nrm.tobytes(), target=34962)
            uv_bv  = self.add_buffer_view(uv.tobytes(),  target=34962)
            idx_bv = self.add_buffer_view(idx.tobytes(), target=34963)

            pos_acc = self.add_accessor(pos_bv, 5126, len(pos), "VEC3", pos.min(axis=0), pos.max(axis=0))
            nrm_acc = self.add_accessor(nrm_bv, 5126, len(nrm), "VEC3")
            uv_acc  = self.add_accessor(uv_bv,  5126, len(uv),  "VEC2")
            idx_acc = self.add_accessor(idx_bv, 5125, len(idx), "SCALAR")
            if idx.max() < 65535:
                idx_u16 = idx.astype(np.uint16)
                self._align4()
                offset = len(self.buffers)
                self.buffers.extend(idx_u16.tobytes())
                self.buffer_views[idx_bv] = {"buffer": 0, "byteOffset": offset, "byteLength": len(idx_u16) * 2, "target": 34963}
                self.accessors[idx_acc]["componentType"] = 5123

            gltf_prims.append({
                "attributes": {"POSITION": pos_acc, "NORMAL": nrm_acc, "TEXCOORD_0": uv_acc},
                "indices": idx_acc,
                "material": p["material_idx"]
            })
        mesh_idx = len(self.meshes)
        self.meshes.append({"name": name, "primitives": gltf_prims})
        return mesh_idx

    def add_node(self, name, mesh_idx=None, children=None, parent_node_idx=None):
        node = {"name": name}
        if mesh_idx is not None:
            node["mesh"] = mesh_idx
        if children:
            node["children"] = children
        idx = len(self.nodes)
        self.nodes.append(node)
        if parent_node_idx is not None:
            self.nodes[parent_node_idx].setdefault("children", []).append(idx)
        else:
            self.scene_nodes.append(idx)
        return idx

    def build_glb(self, filepath):
        gltf = {
            "asset": {"version": "2.0", "generator": "IndianShoppingMallBuilder-ThreeJS-Mobile"},
            "scene": 0,
            "scenes": [{"name": "MallScene", "nodes": self.scene_nodes}],
            "nodes": self.nodes,
            "meshes": self.meshes,
            "materials": self.materials,
            "textures": self.textures,
            "images": self.images,
            "samplers": self.samplers,
            "bufferViews": self.buffer_views,
            "accessors": self.accessors,
            "buffers": [{"byteLength": len(self.buffers)}]
        }
        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4 != 0:
            json_bytes += b" "
        self._align4()
        bin_bytes = bytes(self.buffers)
        total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
        header = struct.pack("<III", 0x46546C67, 2, total_length)
        json_chunk = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
        bin_chunk = struct.pack("<II", len(bin_bytes), 0x004E4942) + bin_bytes
        with open(filepath, "wb") as f:
            f.write(header + json_chunk + bin_chunk)
        return os.path.getsize(filepath)

class MeshCollector:
    def __init__(self):
        self.pos = []
        self.nrm = []
        self.uv = []
        self.idx = []
        self.vcount = 0

    def add_box(self, center, size, uv_scale=1.0):
        cx, cy, cz = center
        sx, sy, sz = size
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        faces = [
            ([(-hx,-hy, hz),( hx,-hy, hz),( hx, hy, hz),(-hx, hy, hz)], (0,0,1), sx, sy),
            ([( hx,-hy,-hz),(-hx,-hy,-hz),(-hx, hy,-hz),( hx, hy,-hz)], (0,0,-1), sx, sy),
            ([( hx,-hy, hz),( hx,-hy,-hz),( hx, hy,-hz),( hx, hy, hz)], (1,0,0), sz, sy),
            ([(-hx,-hy,-hz),(-hx,-hy, hz),(-hx, hy, hz),(-hx, hy,-hz)], (-1,0,0), sz, sy),
            ([(-hx, hy, hz),( hx, hy, hz),( hx, hy,-hz),(-hx, hy,-hz)], (0,1,0), sx, sz),
            ([(-hx,-hy,-hz),( hx,-hy,-hz),( hx,-hy, hz),(-hx,-hy, hz)], (0,-1,0), sx, sz),
        ]
        for corners, n, u_len, v_len in faces:
            base = self.vcount
            uvs = [(0,0), (u_len*uv_scale, 0), (u_len*uv_scale, v_len*uv_scale), (0, v_len*uv_scale)]
            for (x,y,z), (u,v) in zip(corners, uvs):
                self.pos.append((cx+x, cy+y, cz+z))
                self.nrm.append(n)
                self.uv.append((u,v))
            self.idx.extend([base, base+1, base+2, base, base+2, base+3])
            self.vcount += 4

    def add_quad(self, p0, p1, p2, p3, uv_scale=1.0):
        v0 = np.array(p0, dtype=np.float32)
        v1 = np.array(p1, dtype=np.float32)
        v2 = np.array(p2, dtype=np.float32)
        n = np.cross(v1 - v0, v2 - v0)
        norm = np.linalg.norm(n)
        n = (n / norm) if norm > 1e-8 else np.array([0,1,0], dtype=np.float32)
        u_len = float(np.linalg.norm(v1 - v0))
        v_len = float(np.linalg.norm(np.array(p3) - v0))
        base = self.vcount
        for p, (u,v) in zip([p0,p1,p2,p3], [(0,0),(u_len*uv_scale,0),(u_len*uv_scale,v_len*uv_scale),(0,v_len*uv_scale)]):
            self.pos.append(p)
            self.nrm.append(tuple(n))
            self.uv.append((u,v))
        self.idx.extend([base, base+1, base+2, base, base+2, base+3])
        self.vcount += 4

    def add_ramp(self, x0, x1, y0, y1, z0, z1, width, steps=1):
        hz = width * 0.5
        for i in range(steps):
            t0 = i / steps
            t1 = (i + 1) / steps
            xa = x0 + (x1 - x0) * t0
            xb = x0 + (x1 - x0) * t1
            ya = y0 + (y1 - y0) * t0
            yb = y0 + (y1 - y0) * t1
            if (x1 - x0) >= 0:
                self.add_quad((xa, ya, z0-hz), (xa, ya, z0+hz), (xb, yb, z0+hz), (xb, yb, z0-hz), uv_scale=0.5)
                self.add_quad((xb, yb-0.35, z0-hz), (xb, yb-0.35, z0+hz), (xa, ya-0.35, z0+hz), (xa, ya-0.35, z0-hz), uv_scale=0.5)
            else:
                self.add_quad((xa, ya, z0-hz), (xb, yb, z0-hz), (xb, yb, z0+hz), (xa, ya, z0+hz), uv_scale=0.5)
                self.add_quad((xb, yb-0.35, z0-hz), (xa, ya-0.35, z0-hz), (xa, ya-0.35, z0+hz), (xb, yb-0.35, z0+hz), uv_scale=0.5)

    def to_primitive(self, material_idx):
        return {"positions": self.pos, "normals": self.nrm, "uvs": self.uv, "indices": self.idx, "material_idx": material_idx}

def make_marble_tile_texture(size=256):
    rng = np.random.default_rng(42)
    yy, xx = np.mgrid[0:size, 0:size]
    vein = np.sin(xx * 0.04 + np.cos(yy * 0.06) * 2.2) * 8.0 + rng.normal(0, 2.5, (size, size))
    arr = np.zeros((size, size, 3), dtype=np.float32)
    arr[..., 0] = 236.0 + vein
    arr[..., 1] = 232.0 + vein
    arr[..., 2] = 225.0 + vein
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(img)
    half = size // 2
    grout = (175, 170, 162)
    draw.rectangle([0, 0, size-1, 2], fill=grout)
    draw.rectangle([0, half-1, size-1, half+1], fill=grout)
    draw.rectangle([0, 0, 2, size-1], fill=grout)
    draw.rectangle([half-1, 0, half+1, size-1], fill=grout)
    return img

def make_sign_texture(title, subtitle, bg_rgb, fg_rgb=(255,255,255), accent_rgb=(245,180,40), title_size=44, subtitle_size=22):
    w, h = 1024, 256
    img = Image.new("RGBA", (w, h), (18, 25, 43, 255))
    draw = ImageDraw.Draw(img)
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    font_size = 180
    try:
        font = ImageFont.truetype(font_path, font_size)
        while font_size > 20:
            bounds = draw.textbbox((0, 0), title, font=font, stroke_width=2)
            if bounds[2] - bounds[0] <= 960 and bounds[3] - bounds[1] <= 190:
                break
            font_size -= 2
            font = ImageFont.truetype(font_path, font_size)
    except Exception:
        font = ImageFont.load_default()
    bounds = draw.textbbox((0, 0), title, font=font, stroke_width=2)
    tw, th = bounds[2] - bounds[0], bounds[3] - bounds[1]
    x = (w - tw) / 2 - bounds[0]
    y = (h - th) / 2 - bounds[1]
    draw.text((x, y), title, font=font, fill=(255, 210, 65, 255),
              stroke_width=2, stroke_fill=(255, 255, 255, 255))
    return img

def make_skylight_texture(size=256):
    img = Image.new("RGB", (size, size), (235, 246, 255))
    draw = ImageDraw.Draw(img)
    step = 64
    for i in range(0, size, step):
        draw.rectangle([i, 0, i+4, size], fill=(120, 130, 142))
        draw.rectangle([0, i, size, i+4], fill=(120, 130, 142))
    return img

def make_facade_texture(size=256):
    img = Image.new("RGB", (size, size), (222, 206, 184))
    draw = ImageDraw.Draw(img)
    for y in range(0, size, 32):
        shade = 216 if (y // 32) % 2 == 0 else 228
        draw.rectangle([0, y, size, y+30], fill=(shade, shade-16, shade-38))
        draw.rectangle([0, y+30, size, y+32], fill=(175, 160, 142))
    return img

if __name__ == "__main__":
    MALL_W, MALL_D, FL_H, SLAB_T = 84.0, 64.0, 6.2, 0.6
    Y0, Y1, Y2, Y3 = 0.0, FL_H, FL_H * 2.0, FL_H * 3.0

    builder = GLBBuilder()
    marble_tex = builder.add_image_png(make_marble_tile_texture(256))
    facade_tex = builder.add_image_png(make_facade_texture(256))
    sky_tex    = builder.add_image_png(make_skylight_texture(256))

    mat_floor_marble = builder.add_material("MarbleFloor", base_color=(1,1,1,1), metallic=0.05, roughness=0.22, base_tex=marble_tex)
    mat_facade_stone = builder.add_material("SandstoneFacade", base_color=(1,1,1,1), metallic=0.0, roughness=0.75, base_tex=facade_tex)
    mat_glass_facade = builder.add_material(
        "ModernBlueGlassFacade",
        base_color=(0.38, 0.70, 0.88, 0.32),
        metallic=0.35, roughness=0.12,
        double_sided=True, alpha_mode="OPAQUE"
    )
    mat_wall_cream   = builder.add_material("InteriorWallCream", base_color=(0.94, 0.91, 0.86, 1.0), metallic=0.0, roughness=0.82)
    mat_pillar_dark  = builder.add_material("ArchitecturalPillar", base_color=(0.24, 0.26, 0.30, 1.0), metallic=0.35, roughness=0.45)
    mat_steel_trim   = builder.add_material("BrushedSteel", base_color=(0.72, 0.75, 0.78, 1.0), metallic=0.88, roughness=0.28)
    mat_glass_rail   = builder.add_material("GlassBalcony", base_color=(0.72, 0.88, 0.95, 0.35), metallic=0.1, roughness=0.08, double_sided=True, alpha_mode="BLEND")
    mat_glass_door   = builder.add_material("EntranceGlass", base_color=(0.65, 0.85, 0.94, 0.28), metallic=0.15, roughness=0.06, double_sided=True, alpha_mode="BLEND")
    mat_skylight     = builder.add_material("SkylightGlass", base_color=(1,1,1,0.75), metallic=0.05, roughness=0.15, base_tex=sky_tex, emissive=(0.55, 0.65, 0.75), double_sided=True, alpha_mode="BLEND")
    mat_light_strip  = builder.add_material("LEDLightStrip", base_color=(1,1,1,1), metallic=0.0, roughness=0.2, emissive=(1.0, 0.95, 0.85))
    mat_info_desk    = builder.add_material("InfoDeskGold", base_color=(0.82, 0.62, 0.24, 1.0), metallic=0.65, roughness=0.32)
    mat_escalator    = builder.add_material("EscalatorSteps", base_color=(0.45, 0.48, 0.52, 1.0), metallic=0.75, roughness=0.38)
    mat_elev_shaft   = builder.add_material("ElevatorShaft", base_color=(0.30, 0.33, 0.37, 1.0), metallic=0.5, roughness=0.45)

    # Colorful outdoor mall environment materials
    outdoor_mats = {
        "asphalt": builder.add_material("Parking_Asphalt", base_color=(0.16, 0.19, 0.22, 1), roughness=0.95),
        "concrete": builder.add_material("Outdoor_Concrete", base_color=(0.62, 0.65, 0.66, 1), roughness=0.9),
        "grass": builder.add_material("Garden_Grass", base_color=(0.12, 0.38, 0.16, 1), roughness=1.0),
        "leaf_dark": builder.add_material("Tree_Leaves_Dark", base_color=(0.06, 0.28, 0.10, 1), roughness=0.9),
        "leaf_light": builder.add_material("Tree_Leaves_Light", base_color=(0.20, 0.48, 0.12, 1), roughness=0.9),
        "trunk": builder.add_material("Tree_Trunk", base_color=(0.28, 0.14, 0.07, 1), roughness=1.0),
        "line": builder.add_material("Parking_Lines", base_color=(1.0, 0.88, 0.28, 1), emissive=(0.12, 0.09, 0.01)),
        "flower_red": builder.add_material("Flower_Red", base_color=(0.9, 0.06, 0.12, 1), roughness=0.7),
        "flower_yellow": builder.add_material("Flower_Yellow", base_color=(1.0, 0.72, 0.05, 1), roughness=0.7),
        "flower_pink": builder.add_material("Flower_Pink", base_color=(1.0, 0.18, 0.48, 1), roughness=0.7),
        "car_red": builder.add_material("Car_Red", base_color=(0.82, 0.035, 0.045, 1), metallic=0.55, roughness=0.28),
        "car_blue": builder.add_material("Car_Blue", base_color=(0.025, 0.20, 0.78, 1), metallic=0.6, roughness=0.25),
        "car_yellow": builder.add_material("Car_Yellow", base_color=(1.0, 0.62, 0.025, 1), metallic=0.45, roughness=0.3),
        "car_white": builder.add_material("Car_White", base_color=(0.88, 0.91, 0.94, 1), metallic=0.5, roughness=0.25),
        "car_green": builder.add_material("Car_Green", base_color=(0.025, 0.48, 0.20, 1), metallic=0.5, roughness=0.28),
        "car_glass": builder.add_material("Car_Glass", base_color=(0.10, 0.20, 0.27, 1), metallic=0.35, roughness=0.16),
        "tire": builder.add_material("Car_Tires", base_color=(0.025, 0.028, 0.032, 1), roughness=0.95),
        "wheel": builder.add_material("Wheel_Rims", base_color=(0.65, 0.69, 0.72, 1), metallic=0.85, roughness=0.25),
        "entrance_glow": builder.add_material("Entrance_Color_LED", base_color=(0.1, 0.8, 1, 1), emissive=(0.2, 0.8, 1.0)),
    }

    shop_mats = {
        "fashion": builder.add_material("ShopAccentFashion", base_color=(0.68, 0.16, 0.28, 1.0), metallic=0.1, roughness=0.5),
        "electronics": builder.add_material("ShopAccentTech", base_color=(0.10, 0.32, 0.68, 1.0), metallic=0.25, roughness=0.35),
        "supermarket": builder.add_material("ShopAccentGrocery", base_color=(0.14, 0.56, 0.28, 1.0), metallic=0.05, roughness=0.6),
        "food": builder.add_material("ShopAccentFood", base_color=(0.86, 0.42, 0.10, 1.0), metallic=0.1, roughness=0.5),
        "cinema": builder.add_material("ShopAccentCinema", base_color=(0.38, 0.14, 0.56, 1.0), metallic=0.2, roughness=0.4),
    }

    def add_sign_mesh(name, title, subtitle, bg_rgb, accent_rgb, center, size_xyz, yaw_deg=0.0, title_size=44, subtitle_size=22):
        tex = builder.add_image_png(make_sign_texture(title, subtitle, bg_rgb, accent_rgb=accent_rgb, title_size=title_size, subtitle_size=subtitle_size))
        mat = builder.add_material(f"Sign_{name}", base_color=(1,1,1,1), metallic=0.1, roughness=0.35, base_tex=tex, emissive=(0.18, 0.18, 0.18), double_sided=True, alpha_mode="BLEND")
        mc = MeshCollector()
        sx, sy, sz = size_xyz
        mc.add_quad(
            (-sx*0.5, -sy*0.5, 0),
            ( sx*0.5, -sy*0.5, 0),
            ( sx*0.5,  sy*0.5, 0),
            (-sx*0.5,  sy*0.5, 0)
        )
        # Full transparent lettering texture on one front-facing surface.
        mc.uv[:4] = [(0,1), (1,1), (1,0), (0,0)]
        rad = math.radians(yaw_deg)
        c, s = math.cos(rad), math.sin(rad)
        cx, cy, cz = center
        pos_t = [(x*c - z*s + cx, y+cy, x*s + z*c + cz) for (x,y,z) in mc.pos]
        nrm_t = [(nx*c - nz*s, ny, nx*s + nz*c) for (nx,ny,nz) in mc.nrm]
        mesh_idx = builder.add_mesh(name, [{"positions": pos_t, "normals": nrm_t, "uvs": mc.uv, "indices": mc.idx, "material_idx": mat}])
        builder.add_node(name, mesh_idx=mesh_idx)

    shell_floors = MeshCollector()
    shell_facade = MeshCollector()
    shell_pillars = MeshCollector()
    shell_glass_ext = MeshCollector()

    shell_floors.add_box((0, -SLAB_T*0.5, 0), (MALL_W, SLAB_T, MALL_D), uv_scale=0.25)

    def add_atrium_slab(y_level, hole_w=32.0, hole_d=22.0):
        hw, hd = hole_w * 0.5, hole_d * 0.5
        cy = y_level + SLAB_T * 0.5
        shell_floors.add_box((-MALL_W*0.5 + (MALL_W*0.5 - hw)*0.5, cy, 0), (MALL_W*0.5 - hw, SLAB_T, MALL_D), uv_scale=0.25)
        shell_floors.add_box((MALL_W*0.5 - (MALL_W*0.5 - hw)*0.5, cy, 0), (MALL_W*0.5 - hw, SLAB_T, MALL_D), uv_scale=0.25)
        shell_floors.add_box((0, cy, MALL_D*0.5 - (MALL_D*0.5 - hd)*0.5), (hole_w, SLAB_T, MALL_D*0.5 - hd), uv_scale=0.25)
        shell_floors.add_box((0, cy, -MALL_D*0.5 + (MALL_D*0.5 - hd)*0.5), (hole_w, SLAB_T, MALL_D*0.5 - hd), uv_scale=0.25)

    add_atrium_slab(Y1, hole_w=30.0, hole_d=20.0)
    add_atrium_slab(Y2, hole_w=34.0, hole_d=24.0)
    add_atrium_slab(Y3, hole_w=28.0, hole_d=18.0)

    door_w = 12.0
    side_w = (MALL_W - door_w) * 0.5
    shell_facade.add_box((0, Y3*0.5, -MALL_D*0.5), (MALL_W, Y3, 0.8), uv_scale=0.15)
    shell_facade.add_box((-MALL_W*0.5, Y3*0.5, 0), (0.8, Y3, MALL_D), uv_scale=0.15)
    shell_facade.add_box(( MALL_W*0.5, Y3*0.5, 0), (0.8, Y3, MALL_D), uv_scale=0.15)
    shell_facade.add_box((-door_w*0.5 - side_w*0.5, Y3*0.5, MALL_D*0.5), (side_w, Y3, 0.8), uv_scale=0.15)
    shell_facade.add_box(( door_w*0.5 + side_w*0.5, Y3*0.5, MALL_D*0.5), (side_w, Y3, 0.8), uv_scale=0.15)
    shell_facade.add_box((0, Y1 + (Y3-Y1)*0.5, MALL_D*0.5), (door_w, Y3-Y1, 0.8), uv_scale=0.15)
    # Modern mall glass facade: metallic vertical mullions and floor bands
    for x in range(-40, 41, 5):
        shell_pillars.add_box((x, Y3*0.5, 32.48), (0.14, Y3, 0.18))
        shell_pillars.add_box((x, Y3*0.5, -32.48), (0.14, Y3, 0.18))

    for z in range(-30, 31, 5):
        shell_pillars.add_box((42.48, Y3*0.5, z), (0.18, Y3, 0.14))
        shell_pillars.add_box((-42.48, Y3*0.5, z), (0.18, Y3, 0.14))

    for y in (Y1, Y2):
        shell_pillars.add_box((0, y, 32.5), (84, 0.22, 0.22))
        shell_pillars.add_box((0, y, -32.5), (84, 0.22, 0.22))
        shell_pillars.add_box((42.5, y, 0), (0.22, 0.22, 64))
        shell_pillars.add_box((-42.5, y, 0), (0.22, 0.22, 64))

    shell_glass_ext.add_box((-2.2, 1.6, MALL_D*0.5), (4.2, 3.2, 0.12))
    shell_glass_ext.add_box(( 2.2, 1.6, MALL_D*0.5), (4.2, 3.2, 0.12))

    for px in [-15.0, -5.0, 5.0, 15.0]:
        for pz in [-10.0, 10.0]:
            shell_pillars.add_box((px, Y3*0.5, pz), (1.1, Y3, 1.1), uv_scale=0.3)

    sky_mesh = MeshCollector()
    sky_mesh.add_box((0, Y3 + SLAB_T*0.5, 0), (28.0, 0.15, 18.0), uv_scale=0.15)

    led_mesh = MeshCollector()
    for z_pos in [-22.0, -14.0, 14.0, 22.0]:
        led_mesh.add_box((0, Y1 - 0.12, z_pos), (56.0, 0.12, 0.35))
        led_mesh.add_box((0, Y2 - 0.12, z_pos), (56.0, 0.12, 0.35))
        led_mesh.add_box((0, Y3 - 0.12, z_pos), (56.0, 0.12, 0.35))

    rail_glass = MeshCollector()
    rail_steel = MeshCollector()
    def add_balcony_railing(y_base, hole_w, hole_d):
        hw, hd = hole_w * 0.5, hole_d * 0.5
        h = 1.15
        for z_side in (-hd, hd):
            rail_glass.add_box((0, y_base + h*0.5, z_side), (hole_w, h, 0.06))
            rail_steel.add_box((0, y_base + h, z_side), (hole_w, 0.08, 0.12))
        for x_side in (-hw, hw):
            rail_glass.add_box((x_side, y_base + h*0.5, 0), (0.06, h, hole_d))
            rail_steel.add_box((x_side, y_base + h, 0), (0.12, 0.08, hole_d))

    add_balcony_railing(Y1 + SLAB_T, 30.0, 20.0)
    add_balcony_railing(Y2 + SLAB_T, 34.0, 24.0)

    esc_mesh = MeshCollector()
    elev_mesh = MeshCollector()
    for floor_y in (Y0, Y1):
        esc_mesh.add_ramp(-21.0, -14.5, floor_y, floor_y + FL_H, -4.0, -4.0, width=1.6, steps=8)
        esc_mesh.add_ramp(-14.5, -21.0, floor_y + FL_H, floor_y, 4.0, 4.0, width=1.6, steps=8)
    for ex in (18.5, 22.5):
        elev_mesh.add_box((ex, Y3*0.5, 0.0), (3.2, Y3, 3.2), uv_scale=0.25)

    info_mesh = MeshCollector()
    info_mesh.add_box((0.0, 0.55, 14.0), (6.5, 1.1, 2.2))
    info_mesh.add_box((0.0, 1.14, 14.0), (6.8, 0.08, 2.4))

    shop_walls = MeshCollector()
    shop_accents = {k: MeshCollector() for k in shop_mats}

    # REAL SHOP INTERIORS: counters, racks, shelves and products
    mat_shop_fixture = builder.add_material(
        "ShopDisplayFurniture",
        base_color=(0.16, 0.19, 0.23, 1.0),
        metallic=0.65, roughness=0.35
    )
    mat_shop_products = builder.add_material(
        "ShopProducts",
        base_color=(0.88, 0.56, 0.12, 1.0),
        metallic=0.12, roughness=0.55
    )
    shop_fixtures = MeshCollector()
    shop_products = MeshCollector()

    def add_store_unit(name, title, subtitle, category, center, size_xz, y_base, facing="south"):
        cx, cz = center
        sx, sz = size_xz
        h = FL_H - SLAB_T - 0.3
        cy = y_base + h * 0.5
        if facing == "south":
            shop_walls.add_box((cx, cy, cz - sz*0.5), (sx, h, 0.25), uv_scale=0.2)
            shop_walls.add_box((cx - sx*0.5, cy, cz), (0.25, h, sz), uv_scale=0.2)
            shop_walls.add_box((cx + sx*0.5, cy, cz), (0.25, h, sz), uv_scale=0.2)
            add_sign_mesh(name, title, subtitle, (28, 32, 46), (245, 185, 45), (cx, y_base + h - 0.45, cz + sz*0.5 + 0.22), (min(sx*0.58, 6.2), 0.82, 0.12), yaw_deg=0.0, title_size=72, subtitle_size=20)
        elif facing == "north":
            shop_walls.add_box((cx, cy, cz + sz*0.5), (sx, h, 0.25), uv_scale=0.2)
            shop_walls.add_box((cx - sx*0.5, cy, cz), (0.25, h, sz), uv_scale=0.2)
            shop_walls.add_box((cx + sx*0.5, cy, cz), (0.25, h, sz), uv_scale=0.2)
            add_sign_mesh(name, title, subtitle, (28, 32, 46), (245, 185, 45), (cx, y_base + h - 0.45, cz - sz*0.5 - 0.22), (min(sx*0.58, 6.2), 0.82, 0.12), yaw_deg=180.0, title_size=72, subtitle_size=20)

        # Two complete display racks along the shop sides
        rack_width = min(2.8, sx * 0.25)
        for side in (-1, 1):
            rx = cx + side * sx * 0.31
            rz = cz
            shop_fixtures.add_box(
                (rx, y_base + 1.45, rz),
                (rack_width, 0.12, sz * 0.68)
            )
            for level in (0.65, 1.35, 2.05):
                shop_fixtures.add_box(
                    (rx, y_base + level, rz),
                    (rack_width, 0.10, sz * 0.68)
                )
            for dz in (-sz * 0.32, sz * 0.32):
                shop_fixtures.add_box(
                    (rx, y_base + 1.35, rz + dz),
                    (rack_width, 2.7, 0.10)
                )

            # Visible products on all three shelf levels
            for level in (0.82, 1.52, 2.22):
                for item in range(4):
                    px = rx - rack_width * 0.38 + item * rack_width * 0.25
                    pz = rz - sz * 0.22 + (item % 2) * sz * 0.12
                    shop_products.add_box(
                        (px, y_base + level, pz),
                        (0.30, 0.38, 0.30)
                    )

        # Front service / billing counter
        counter_z = cz + (1 if facing == "north" else -1) * sz * 0.23
        shop_fixtures.add_box(
            (cx, y_base + 0.58, counter_z),
            (sx * 0.48, 1.16, 0.85)
        )
        shop_fixtures.add_box(
            (cx, y_base + 1.18, counter_z),
            (sx * 0.50, 0.10, 0.90)
        )

        # Small display units on the counter
        for item in range(4):
            px = cx - sx * 0.18 + item * sx * 0.12
            shop_products.add_box(
                (px, y_base + 1.42, counter_z),
                (0.38, 0.38, 0.38)
            )

    add_store_unit("Sign_Fashion", "VASTRA HUB", "ETHNIC & MODERN WEAR", "fashion", (-26, 22), (14, 10), Y0, "north")
    add_store_unit("Sign_Tech", "ELECTRO INDIA", "SMARTPHONES & APPLIANCES", "electronics", (26, 22), (14, 10), Y0, "north")
    add_store_unit("Sign_Supermarket", "BHARAT FRESH", "SUPERMARKET & GROCERY", "supermarket", (-26, -22), (18, 12), Y0, "south")
    add_store_unit("Sign_FoodCourt", "MASALA CHOWK", "FOOD COURT & RESTAURANTS", "food", (22, -22), (24, 12), Y0, "south")

    add_store_unit("Sign_F1_A", "ROYAL SILKS", "BRIDAL & FESTIVE", "fashion", (-24, 22), (15, 10), Y1+SLAB_T, "north")
    add_store_unit("Sign_F1_B", "DIGI WORLD", "LAPTOPS & AUDIO", "electronics", (24, 22), (15, 10), Y1+SLAB_T, "north")
    add_store_unit("Sign_F1_C", "URBAN THREADS", "STREETWEAR", "fashion", (-24, -22), (15, 10), Y1+SLAB_T, "south")
    add_store_unit("Sign_F1_D", "CHAAT & COFFEE", "CAFE LOUNGE", "food", (24, -22), (15, 10), Y1+SLAB_T, "south")

    add_store_unit("Sign_F2_A", "PVR / CINEPLEX", "PREMIUM SCREENS", "cinema", (-20, -22), (26, 10), Y2+SLAB_T, "south")
    add_store_unit("Sign_F2_B", "GAME ZONE", "ARCADE & VR ARENA", "electronics", (22, -22), (20, 10), Y2+SLAB_T, "south")
    add_store_unit("Sign_F2_C", "KIDS KINGDOM", "TOYS & PLAY", "supermarket", (-24, 22), (16, 10), Y2+SLAB_T, "north")
    add_store_unit("Sign_F2_D", "SKY GRILL", "ROOFTOP DINING", "food", (24, 22), (16, 10), Y2+SLAB_T, "north")

    # Outdoor mall grounds
    outdoor_meshes = {k: MeshCollector() for k in outdoor_mats}

    def outdoor_box(material, center, size):
        outdoor_meshes[material].add_box(center, size, uv_scale=0.5)

    # Landscaped campus and front parking
    outdoor_box("grass", (0, -0.66, 0), (170, 0.12, 190))
    outdoor_box("asphalt", (0, -0.615, 61), (82, 0.12, 54))
    outdoor_box("concrete", (0, -0.585, 34.5), (30, 0.12, 5))
    outdoor_box("concrete", (0, -0.585, 89), (88, 0.12, 3))

    # Parking markings
    for x in range(-35, 36, 7):
        outdoor_box("line", (x, -0.555, 61), (0.13, 0.035, 49))
    for x in (-39, 39):
        outdoor_box("line", (x, -0.555, 61), (0.18, 0.035, 49))
    for z in (43, 79):
        outdoor_box("line", (0, -0.555, z), (78, 0.035, 0.16))

    # Ten colorful parked cars
    car_colors = ["car_red", "car_blue", "car_yellow", "car_white", "car_green"]
    car_positions = [(-31,50),(-17,50),(-3,50),(11,50),(25,50),
                     (-24,70),(-10,70),(4,70),(18,70),(32,70)]
    for i, (cx, cz) in enumerate(car_positions):
        outdoor_box(car_colors[i % 5], (cx,0.02,cz), (2.05,0.78,4.1))
        outdoor_box(car_colors[i % 5], (cx,0.52,cz-0.15), (1.72,0.72,2.15))
        outdoor_box("car_glass", (cx,0.56,cz-0.15), (1.76,0.48,2.18))
        for wx in (-1.08,1.08):
            for wz in (-1.35,1.35):
                outdoor_box("tire", (cx+wx,-0.17,cz+wz), (0.28,0.72,0.72))
                outdoor_box("wheel", (cx+wx*1.13,-0.17,cz+wz), (0.07,0.42,0.42))

    # Trees on both sides
    tree_positions = [(-55,z) for z in (-25,-5,15,35)] + [(55,z) for z in (-25,-5,15,35)]
    tree_positions += [(-43,43),(43,43),(-43,82),(43,82)]
    for i, (tx,tz) in enumerate(tree_positions):
        outdoor_box("trunk", (tx,1.65,tz), (0.55,3.3,0.55))
        leaf = "leaf_dark" if i % 2 == 0 else "leaf_light"
        outdoor_box(leaf, (tx,4.15,tz), (3.5,3.1,3.5))
        outdoor_box("leaf_light" if leaf == "leaf_dark" else "leaf_dark",
                    (tx-0.85,4.0,tz+0.35), (1.8,1.8,1.8))

    # Colorful flower beds
    flower_colors = ["flower_red","flower_yellow","flower_pink"]
    for side in (-1,1):
        for z in (-22,0,22,42,82):
            bx = side*47
            outdoor_box("grass", (bx,-0.58,z), (5.5,0.18,7))
            for j in range(5):
                outdoor_box(flower_colors[j%3],
                    (bx-1.8+j*0.9,-0.32,z+(0.8 if j%2 else -0.8)),
                    (0.48,0.42,0.48))

    # Illuminated entrance frame
    outdoor_box("entrance_glow", (-7.2,4.8,33), (0.22,8.8,0.3))
    outdoor_box("entrance_glow", (7.2,4.8,33), (0.22,8.8,0.3))
    outdoor_box("entrance_glow", (0,9.15,33), (14.6,0.22,0.3))

    # Premium modern mall entrance canopy and illuminated branding
    entrance_decor = MeshCollector()
    entrance_decor.add_box((0, 7.0, 33.0), (22.0, 0.32, 5.0))
    entrance_decor.add_box((0, 7.2, 30.5), (22.0, 0.12, 0.18))
    entrance_decor.add_box((-10.7, 5.4, 33.0), (0.28, 3.5, 4.8))
    entrance_decor.add_box((10.7, 5.4, 33.0), (0.28, 3.5, 4.8))

    # Decorative colored LED bands around the front facade
    for y, color in ((6.2, "entrance_glow"), (12.4, "entrance_glow"), (18.5, "entrance_glow")):
        outdoor_box(color, (0, y, 32.95), (83.0, 0.10, 0.16))
        outdoor_box(color, (-42.0, y, 0), (0.16, 0.10, 64.0))
        outdoor_box(color, (42.0, y, 0), (0.16, 0.10, 64.0))

    # Main illuminated mall sign
    add_sign_mesh(
        "MainMallBrand",
        "CITY MALL",
        "FASHION  •  FOOD  •  ENTERTAINMENT",
        (8, 24, 42),
        (35, 210, 255),
        (0, 25.0, 33.15),
        (26.0, 5.0, 0.55),
        title_size=150, subtitle_size=26
    )

    root_structure = builder.add_node("MallStructure")
    root_shell     = builder.add_node("ExteriorAndAtrium", parent_node_idx=root_structure)
    root_railings  = builder.add_node("BalconyRailings", parent_node_idx=root_structure)
    root_circ      = builder.add_node("Circulation", parent_node_idx=root_structure)
    root_stores    = builder.add_node("RetailStores", parent_node_idx=root_structure)

    def attach(parent_idx, name, collector, mat_idx):
        if collector.vcount > 0:
            m_idx = builder.add_mesh(name, [collector.to_primitive(mat_idx)])
            builder.add_node(name, mesh_idx=m_idx, parent_node_idx=parent_idx)

    sign_nodes = [i for i, node in enumerate(builder.nodes) if node.get("name") == "MainMallBrand"]
    for sign_idx in sign_nodes:
        builder.nodes[sign_idx]["parent_node_idx"] = root_shell

    root_outdoor = builder.add_node("MallOutdoorEnvironment", parent_node_idx=root_structure)

    for material_name, collector in outdoor_meshes.items():
        attach(root_outdoor, f"Outdoor_{material_name}", collector, outdoor_mats[material_name])

    attach(root_shell, "EntranceCanopy", entrance_decor, mat_steel_trim)
    attach(root_shell, "FloorsAndSlabs", shell_floors, mat_floor_marble)
    attach(root_shell, "ExteriorGlassFacade", shell_facade, mat_glass_facade)
    attach(root_shell, "StructuralPillars", shell_pillars, mat_pillar_dark)
    attach(root_shell, "EntranceGlassDoors", shell_glass_ext, mat_glass_door)
    attach(root_shell, "SkylightRoof", sky_mesh, mat_skylight)
    attach(root_shell, "CeilingLEDStrips", led_mesh, mat_light_strip)

    attach(root_railings, "BalconyGlass", rail_glass, mat_glass_rail)
    attach(root_railings, "BalconyHandrails", rail_steel, mat_steel_trim)

    attach(root_circ, "Escalators", esc_mesh, mat_escalator)
    attach(root_circ, "ElevatorShafts", elev_mesh, mat_elev_shaft)
    attach(root_circ, "InformationDesk", info_mesh, mat_info_desk)

    attach(root_stores, "StoreWalls", shop_walls, mat_wall_cream)
    attach(root_stores, "ShopDisplayFurniture", shop_fixtures, mat_shop_fixture)
    attach(root_stores, "ShopProductsAndDisplays", shop_products, mat_shop_products)
    for k, col in shop_accents.items():
        attach(root_stores, f"StoreAccent_{k}", col, shop_mats[k])

    out_glb = "public/indian_shopping_mall.glb"
    size_bytes = builder.build_glb(out_glb)
    print(f"Exported {out_glb}: {size_bytes / (1024*1024):.2f} MB")
