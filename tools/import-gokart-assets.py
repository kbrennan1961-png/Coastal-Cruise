#!/usr/bin/env python3
"""Bake the four supplied Sketchfab go-karts into js/GoKartAssets.js.

Input: Blender-prepared GLBs from tools/prep-go-kart-glbs.py in the directory
passed as argv[1] (default /tmp/opencode/kart_glbs).  Every kart is rotated so
it drives toward +Z, then non-uniformly normalized to the exact same footprint
(2.40 m long, 1.65 m wide, 1.10 m tall) with wheels resting on Y=0.

Only baseColor textures are retained, downscaled to 256px (FNAF) or 128px
(modular) JPEG data URIs.  Solid-colour modular textures become flat colours.
Vertex colours for Copy Of Go Kart are preserved as a per-vertex RGB attribute.
"""
import base64
import hashlib
import io
import json
import math
import os
import struct
import sys
from pathlib import Path

try:
    from PIL import Image
except Exception as exc:  # pragma: no cover
    raise SystemExit("Pillow is required: %s" % exc)

ROOT = Path(__file__).resolve().parent.parent
GLB_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/opencode/kart_glbs")
OUT = ROOT / "js" / "GoKartAssets.js"

TARGET_W = 1.65   # X width
TARGET_H = 1.10   # Y height (bottom at 0)
TARGET_L = 2.40   # Z length (forward +Z)

COMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT2": 4, "MAT3": 9, "MAT4": 16}
DTYPE = {
    5120: ("b", 1), 5121: ("B", 1), 5122: ("h", 2),
    5123: ("H", 2), 5125: ("I", 4), 5126: ("f", 4),
}

# (model key, glb file, provenance key, Y rotation to face +Z, texture px)
SPECS = [
    ("gokart_fnaf_0", "fnaf0.glb", "fnaf_sb_go_karts", -math.pi / 2, 256),
    ("gokart_fnaf_2", "fnaf2.glb", "fnaf_sb_go_karts", -math.pi / 2, 256),
    ("gokart_fnaf_4", "fnaf4.glb", "fnaf_sb_go_karts", -math.pi / 2, 256),
    ("gokart_modular", "modular.glb", "modular_go-kart", 0.0, 128),
    ("gokart_copy", "copy.glb", "copy_of_go_kart", 0.0, 128),
    ("gokart_poly", "poly.glb", "go_kart_from_poly_by_google", math.pi / 2, 128),
]

PROVENANCE = {
    "fnaf_sb_go_karts": {
        "title": "Fnaf SB Go Karts",
        "author": "RISE OF PHOENIX (https://sketchfab.com/RisePhoenix)",
        "source": "https://sketchfab.com/3d-models/fnaf-sb-go-karts-db8a1e200ca249b4a690d5e29a50b94b",
        "license": "CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)",
    },
    "modular_go-kart": {
        "title": "Modular Go-kart",
        "author": "Jungle Jim (https://sketchfab.com/jungle_jim)",
        "source": "https://sketchfab.com/3d-models/modular-go-kart-35ed6acb8016410d9b2a32d41ef2ca54",
        "license": "CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)",
    },
    "copy_of_go_kart": {
        "title": "Copy Of Go Kart",
        "author": "natha_vergara (https://sketchfab.com/natha_vergara)",
        "source": "https://sketchfab.com/3d-models/copy-of-go-kart-a567199cff424d5ea440f25100a115b8",
        "license": "CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)",
    },
    "go_kart_from_poly_by_google": {
        "title": "Go kart from Poly by Google",
        "author": "IronEqual (https://sketchfab.com/ie-niels)",
        "source": "https://sketchfab.com/3d-models/go-kart-from-poly-by-google-b2ba89f4c1ab4062b94eb1ec61731ac8",
        "license": "CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)",
    },
}


def lin_to_srgb(c):
    c = max(0.0, min(1.0, float(c)))
    return 12.92 * c if c <= 0.0031308 else 1.055 * (c ** (1.0 / 2.4)) - 0.055


def rgb_hex(rgb):
    out = 0
    for c in rgb[:3]:
        out = (out << 8) | int(round(max(0.0, min(1.0, c)) * 255))
    return out


def read_glb(path):
    data = path.read_bytes()
    magic, ver, total = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67:
        raise ValueError("not a GLB: %s" % path)
    off, doc, blob = 12, None, None
    while off + 8 <= len(data):
        clen, ctype = struct.unpack_from("<II", data, off)
        chunk = data[off + 8:off + 8 + clen]
        off += 8 + clen
        if ctype == 0x4E4F534A:
            doc = json.loads(chunk.decode("utf-8"))
        elif ctype == 0x004E4942:
            blob = chunk
    if doc is None or blob is None:
        raise ValueError("incomplete GLB: %s" % path)
    return doc, blob


def read_accessor(doc, blob, index):
    acc = doc["accessors"][index]
    view = doc["bufferViews"][acc["bufferView"]]
    fmt, size = DTYPE[acc["componentType"]]
    comps = COMP[acc["type"]]
    count = acc["count"]
    stride = view.get("byteStride") or comps * size
    base = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    if acc["componentType"] == 5126:
        vals = []
        unpack = struct.Struct("<" + "f" * comps).unpack_from
        for i in range(count):
            vals.extend(unpack(blob, base + i * stride))
    else:
        vals = []
        unpack = struct.Struct("<" + fmt * comps).unpack_from
        norm = acc.get("normalized")
        limit = 255.0 if acc["componentType"] == 5121 else (65535.0 if acc["componentType"] == 5123 else 1.0)
        for i in range(count):
            row = unpack(blob, base + i * stride)
            vals.extend([v / limit for v in row] if norm else row)
    return vals, acc


def mat_mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def trs_matrix(n):
    if "matrix" in n:
        m = n["matrix"]
        return [[m[c * 4 + r] for c in range(4)] for r in range(4)]
    t = n.get("translation", [0, 0, 0])
    r = n.get("rotation", [0, 0, 0, 1])
    s = n.get("scale", [1, 1, 1])
    x, y, z, w = r
    R = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0],
         [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0],
         [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0],
         [0, 0, 0, 1]]
    S = [[s[0], 0, 0, 0], [0, s[1], 0, 0], [0, 0, s[2], 0], [0, 0, 0, 1]]
    T = [[1, 0, 0, t[0]], [0, 1, 0, t[1]], [0, 0, 1, t[2]], [0, 0, 0, 1]]
    return mat_mul(mat_mul(T, R), S)


def world_mats(doc):
    nodes = doc.get("nodes", [])
    out = {}

    def walk(i, P):
        M = mat_mul(P, trs_matrix(nodes[i]))
        out[i] = M
        for c in nodes[i].get("children", []):
            walk(c, M)

    ident = [[1 if i == j else 0 for j in range(4)] for i in range(4)]
    for root in doc.get("scenes", [{}])[doc.get("scene", 0)].get("nodes", []):
        walk(root, ident)
    return out


def xform_point(M, p):
    return [
        M[0][0] * p[0] + M[0][1] * p[1] + M[0][2] * p[2] + M[0][3],
        M[1][0] * p[0] + M[1][1] * p[1] + M[1][2] * p[2] + M[1][3],
        M[2][0] * p[0] + M[2][1] * p[1] + M[2][2] * p[2] + M[2][3],
    ]


def xform_dir(M, p):
    x = M[0][0] * p[0] + M[0][1] * p[1] + M[0][2] * p[2]
    y = M[1][0] * p[0] + M[1][1] * p[1] + M[1][2] * p[2]
    z = M[2][0] * p[0] + M[2][1] * p[1] + M[2][2] * p[2]
    l = math.sqrt(x * x + y * y + z * z) or 1.0
    return [x / l, y / l, z / l]


def b64_f32(vals):
    arr = struct.pack("<" + "f" * len(vals), *vals)
    return base64.b64encode(arr).decode("ascii")


def b64_index(vals, use32):
    fmt = "<" + ("I" if use32 else "H") * len(vals)
    return base64.b64encode(struct.pack(fmt, *vals)).decode("ascii")


class TextureBank:
    def __init__(self):
        self.textures = {}
        self.by_hash = {}

    def add_jpeg(self, img, max_px, quality):
        im = img.convert("RGB")
        if max(im.size) > max_px:
            scale = max_px / float(max(im.size))
            im = im.resize((max(1, int(im.size[0] * scale)), max(1, int(im.size[1] * scale))), Image.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=quality, optimize=True)
        raw = buf.getvalue()
        h = hashlib.sha1(raw).hexdigest()[:12]
        key = "gokart_tex_" + h
        if key not in self.textures:
            self.textures[key] = "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")
        return key

    def classify_or_add(self, img, max_px, quality, flat_threshold=10):
        im = img.convert("RGB")
        small = im.resize((48, 48), Image.BILINEAR)
        ext = small.getextrema()  # [(rmin,rmax),(gmin,gmax),(bmin,bmax)]
        spread = max(hi - lo for lo, hi in ext)
        if spread <= flat_threshold:
            avg = im.resize((1, 1), Image.BOX).getpixel((0, 0))
            return None, rgb_hex([v / 255.0 for v in avg])
        return self.add_jpeg(im, max_px, quality), None


def image_from_glb(doc, blob, image_index):
    img = doc["images"][image_index]
    bv = doc["bufferViews"][img["bufferView"]]
    raw = blob[bv.get("byteOffset", 0):bv.get("byteOffset", 0) + bv["byteLength"]]
    return Image.open(io.BytesIO(raw))


def material_texture_image(doc, mat):
    pbr = mat.get("pbrMetallicRoughness", {})
    texref = pbr.get("baseColorTexture")
    if not texref:
        return None
    tex = doc.get("textures", [])[texref["index"]]
    src = tex.get("source")
    if src is None:
        # extension e.g. KHR_texture_basisu
        ext = tex.get("extensions") or {}
        for v in ext.values():
            if isinstance(v, dict) and "source" in v:
                src = v["source"]
                break
    return src


def bake_kart(model_key, glb_name, prov_key, yaw, tex_px):
    doc, blob = read_glb(GLB_DIR / glb_name)
    mats_world = world_mats(doc)
    nodes = doc.get("nodes", [])
    texbank = TextureBank()

    raw_parts = []
    for ni, node in enumerate(nodes):
        if "mesh" not in node:
            continue
        M = mats_world[ni]
        mesh = doc["meshes"][node["mesh"]]
        for prim in mesh.get("primitives", []):
            attrs = prim["attributes"]
            if "POSITION" not in attrs:
                continue
            pos, _ = read_accessor(doc, blob, attrs["POSITION"])
            nrm, _ = read_accessor(doc, blob, attrs["NORMAL"]) if "NORMAL" in attrs else (None, None)
            uv, _ = read_accessor(doc, blob, attrs["TEXCOORD_0"]) if "TEXCOORD_0" in attrs else (None, None)
            idx, idx_acc = read_accessor(doc, blob, prim["indices"])
            col = None
            if "COLOR_0" in attrs:
                col_vals, col_acc = read_accessor(doc, blob, attrs["COLOR_0"])
                comps = COMP[col_acc["type"]]
                col = []
                for i in range(col_acc["count"]):
                    base = i * comps
                    col.extend(col_vals[base:base + 3])
            mi = prim.get("material", 0)
            mat = doc.get("materials", [{}])[mi] if doc.get("materials") else {}
            raw_parts.append({
                "name": mat.get("name", "part%d" % len(raw_parts)),
                "pos": pos, "nrm": nrm, "uv": uv, "idx": idx, "idx_type": idx_acc["componentType"],
                "col": col, "mat": mat, "matrix": M,
            })

    # Apply node world transforms + desired Y rotation.
    c, s = math.cos(yaw), math.sin(yaw)
    def rotY(p):
        return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]

    for part in raw_parts:
        M = part["matrix"]
        n = len(part["pos"]) // 3
        wp = []
        for i in range(n):
            p = xform_point(M, part["pos"][i * 3:i * 3 + 3])
            wp.extend(rotY(p))
        part["worldPos"] = wp
        if part["nrm"] is not None:
            nn = []
            for i in range(n):
                d = xform_dir(M, part["nrm"][i * 3:i * 3 + 3])
                nn.extend(rotY(d))
            part["worldNrm"] = nn
        else:
            part["worldNrm"] = None

    mn = [1e18, 1e18, 1e18]
    mx = [-1e18, -1e18, -1e18]
    for part in raw_parts:
        wp = part["worldPos"]
        for i in range(0, len(wp), 3):
            for k in range(3):
                if wp[i + k] < mn[k]:
                    mn[k] = wp[i + k]
                if wp[i + k] > mx[k]:
                    mx[k] = wp[i + k]
    src_size = [max(1e-6, mx[k] - mn[k]) for k in range(3)]
    sx = TARGET_W / src_size[0]
    sy = TARGET_H / src_size[1]
    sz = TARGET_L / src_size[2]
    cx = (mn[0] + mx[0]) * 0.5
    cz = (mn[2] + mx[2]) * 0.5
    min_y = mn[1]

    parts = []
    total_tris = 0
    for part in raw_parts:
        wp = part["worldPos"]
        wn = part["worldNrm"]
        n = len(wp) // 3
        pos_out = []
        nrm_out = []
        for i in range(n):
            px, py, pz = wp[i * 3], wp[i * 3 + 1], wp[i * 3 + 2]
            pos_out.extend([(px - cx) * sx, (py - min_y) * sy, (pz - cz) * sz])
            if wn is not None:
                nx, ny, nz = wn[i * 3], wn[i * 3 + 1], wn[i * 3 + 2]
                # Direction under non-uniform scale: component / scale, then normalize.
                dx, dy, dz = nx / sx, ny / sy, nz / sz
                l = math.sqrt(dx * dx + dy * dy + dz * dz) or 1.0
                nrm_out.extend([dx / l, dy / l, dz / l])
            else:
                nrm_out.extend([0.0, 1.0, 0.0])
        idx = [int(v) for v in part["idx"]]
        total_tris += len(idx) // 3
        use32 = max(idx) > 65535 if idx else False
        part_out = {
            "name": part["name"],
            "position": b64_f32(pos_out),
            "normal": b64_f32(nrm_out),
        }
        if part["uv"] is not None:
            part_out["uv"] = b64_f32(part["uv"])
        part_out["indexType"] = 5125 if use32 else 5123
        part_out["index"] = b64_index(idx, use32)

        mat = part["mat"]
        img_index = material_texture_image(doc, mat)
        if img_index is not None:
            img = image_from_glb(doc, blob, img_index)
            key, flat = texbank.classify_or_add(img, tex_px, 86 if tex_px >= 256 else 84,
                                                flat_threshold=8 if tex_px >= 256 else 10)
            if key:
                part_out["texture"] = key
            else:
                part_out["color"] = flat
        elif part["col"] is not None:
            part_out["vertexColors"] = True
            part_out["colors"] = b64_f32(part["col"])
            part_out["color"] = 0xffffff
        else:
            base = mat.get("pbrMetallicRoughness", {}).get("baseColorFactor")
            if base:
                srgb = [lin_to_srgb(v) for v in base[:3]]
                part_out["color"] = rgb_hex(srgb)
            else:
                part_out["color"] = 0xffffff
        parts.append(part_out)

    prov = dict(PROVENANCE[prov_key])
    return {
        "source": prov.get("title", model_key),
        "kind": "prop",
        "scale": 1,
        "triangles": total_tris,
        "parts": parts,
        "bounds": {
            "min": [-TARGET_W / 2, 0.0, -TARGET_L / 2],
            "max": [TARGET_W / 2, TARGET_H, TARGET_L / 2],
        },
        "dimensions": {"width": TARGET_W, "height": TARGET_H, "length": TARGET_L},
        "forward": "+Z",
        "provenance": prov,
    }, texbank.textures


def main():
    models = {}
    textures = {}
    for model_key, glb_name, prov_key, yaw, tex_px in SPECS:
        glb = GLB_DIR / glb_name
        if not glb.exists():
            raise SystemExit("Missing GLB %s (run tools/prep-go-kart-glbs.py first)" % glb)
        rec, texs = bake_kart(model_key, glb_name, prov_key, yaw, tex_px)
        models[model_key] = rec
        textures.update(texs)
        print("%-18s %-12s tris=%-5d parts=%-2d mats=%s size=%d" % (
            model_key, glb_name, rec["triangles"], len(rec["parts"]),
            [p.get("texture") or ("vc" if p.get("vertexColors") else "0x%06x" % p.get("color", 0xffffff)) for p in rec["parts"]][:4],
            sum(len(p["position"]) + len(p["index"]) for p in rec["parts"])))
    data = {
        "version": 1,
        "generatedBy": "tools/import-gokart-assets.py",
        "notes": "Offline-baked Sketchfab go-karts normalized to 2.40m x 1.65m x 1.10m, forward +Z, wheels at Y=0.",
        "textures": textures,
        "models": models,
    }
    js = (
        "/* Coastal Cruise - offline-baked Sketchfab go-karts for the Harbor Amusement Park circuit.\n"
        " * Sources: Fnaf SB Go Karts (RISE OF PHOENIX), Modular Go-kart (Jungle Jim),\n"
        " * Copy Of Go Kart (natha_vergara), Go kart from Poly by Google (IronEqual), all CC BY 4.0.\n"
        " * Generated by tools/import-gokart-assets.py; do not hand-edit. */\n"
        "(function () {\n"
        "  'use strict';\n"
        "  const CC = window.CC = window.CC || {};\n"
        "  const data = " + json.dumps(data, separators=(",", ":")) + ";\n"
        "  CC.GeneratedAssets = CC.GeneratedAssets || { textures: {}, models: {} };\n"
        "  Object.assign(CC.GeneratedAssets.textures, data.textures);\n"
        "  Object.assign(CC.GeneratedAssets.models, data.models);\n"
        "  CC.GoKartAssets = data;\n"
        "})();\n"
    )
    OUT.write_text(js)
    print("Wrote %s (%.1f KiB, models=%d, textures=%d)" % (
        OUT, len(js) / 1024.0, len(models), len(textures)))


if __name__ == "__main__":
    main()
