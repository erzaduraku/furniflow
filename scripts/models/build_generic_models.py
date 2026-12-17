"""Builds simple, real-size GLB models (and 256 px library pictures) of kitchen appliances and furniture for FurniFlow.

Convention (same as the cabinet engine): metres, origin at the back-left-bottom corner,
x = width (right), y = height (up), z = depth (towards the front; the front face is at z = depth).
Run from the repo root: python scripts/models/build_generic_models.py
"""
import json
import os

import numpy as np
import trimesh
from PIL import Image
from trimesh.visual.material import PBRMaterial

OUT = "public/models/objekte"
PICS = "public/library/objekte"
os.makedirs(OUT, exist_ok=True)
os.makedirs(PICS, exist_ok=True)


def mat(name, rgb, metal=0.0, rough=0.6):
    return PBRMaterial(name=name, baseColorFactor=[*rgb, 1.0], metallicFactor=metal, roughnessFactor=rough)


STEEL = mat("steel", (0.74, 0.75, 0.76), 0.85, 0.32)
STEEL_DARK = mat("steel_dark", (0.42, 0.43, 0.44), 0.85, 0.35)
CHROME = mat("chrome", (0.9, 0.9, 0.92), 1.0, 0.12)
BLACK_GLASS = mat("black_glass", (0.025, 0.027, 0.03), 0.0, 0.06)
OVEN_WINDOW = mat("oven_window", (0.06, 0.07, 0.08), 0.0, 0.05)
DARK = mat("dark", (0.1, 0.1, 0.11), 0.2, 0.5)
WHITE = mat("white", (0.93, 0.93, 0.92), 0.0, 0.35)
ZONE = mat("hob_zone", (0.22, 0.22, 0.24), 0.0, 0.2)
WALNUT = mat("walnut", (0.33, 0.22, 0.15), 0.0, 0.6)
FABRIC = mat("fabric", (0.55, 0.53, 0.5), 0.0, 0.95)
STONE = mat("stone", (0.86, 0.85, 0.82), 0.0, 0.3)
BRASS = mat("brass", (0.78, 0.6, 0.32), 1.0, 0.3)
SCREEN = mat("screen", (0.02, 0.03, 0.05), 0.0, 0.1)


def mm(v):
    return v / 1000.0


class Model:
    def __init__(self):
        self.parts = []

    def box(self, x0, y0, z0, x1, y1, z1, material):
        m = trimesh.creation.box(extents=[mm(x1 - x0), mm(y1 - y0), mm(z1 - z0)])
        m.apply_translation([mm(x0 + x1) / 2, mm(y0 + y1) / 2, mm(z0 + z1) / 2])
        self._add(m, material)

    def cyl(self, cx, cy, cz, r, h, axis, material, sections=40):
        m = trimesh.creation.cylinder(radius=mm(r), height=mm(h), sections=sections)
        if axis == "y":
            m.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [1, 0, 0]))
        elif axis == "x":
            m.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, [0, 1, 0]))
        m.apply_translation([mm(cx), mm(cy), mm(cz)])
        self._add(m, material)

    def cone(self, cx, cy_top, cz, r, h, material, sections=40):
        """Lamp-shade cone: apex at the top (cy_top), open base h below it."""
        m = trimesh.creation.cone(radius=mm(r), height=mm(h), sections=sections)
        m.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0]))
        top = m.vertices[:, 1].max()
        if np.sum(np.isclose(m.vertices[:, 1], top)) > 1:
            # the wide base ended up on top: flip so the apex points up
            m.apply_transform(trimesh.transformations.rotation_matrix(np.pi, [1, 0, 0]))
        m.apply_translation([mm(cx), mm(cy_top) - m.vertices[:, 1].max(), mm(cz)])
        self._add(m, material)

    def _add(self, m, material):
        m.visual = trimesh.visual.TextureVisuals(material=material)
        self.parts.append(m)

    def shift_y(self, dy):
        for p in self.parts:
            p.apply_translation([0, mm(dy), 0])

    def export(self, path):
        scene = trimesh.Scene()
        for i, p in enumerate(self.parts):
            scene.add_geometry(p, node_name=f"part_{i}")
        scene.export(path, file_type="glb")
        b = scene.bounds
        return [round((b[1][k] - b[0][k]) * 1000) for k in range(3)]


def fridge():
    m = Model(); W, H, D = 600, 1850, 650
    m.box(0, 0, 0, W, H, D - 20, STEEL_DARK)
    m.box(2, 20, D - 20, W - 2, 1180, D, STEEL)          # freezer door (bottom)
    m.box(2, 1190, D - 20, W - 2, H - 2, D, STEEL)        # fridge door (top)
    m.box(0, 0, D - 60, W, 20, D - 20, DARK)              # plinth grille
    for y0, y1 in ((900, 1150), (1230, 1550)):
        m.box(W - 60, y0, D, W - 40, y1, D + 35, CHROME)
    return m, "Frigorifer 60", "appliance", "floor"


def american_fridge():
    m = Model(); W, H, D = 910, 1780, 720
    m.box(0, 0, 0, W, H, D - 25, STEEL_DARK)
    half = W / 2
    m.box(2, 20, D - 25, half - 2, H - 2, D, STEEL)
    m.box(half + 2, 20, D - 25, W - 2, H - 2, D, STEEL)
    m.box(110, 1000, D, 330, 1330, D + 6, BLACK_GLASS)    # water/ice dispenser
    m.box(half - 40, 600, D, half - 25, 1500, D + 35, CHROME)
    m.box(half + 25, 600, D, half + 40, 1500, D + 35, CHROME)
    m.box(0, 0, D - 60, W, 20, D - 25, DARK)
    return m, "Frigorifer amerikan", "appliance", "floor"


def oven(height=595, name="Furrë inkaso 60", micro=False):
    m = Model(); W, H, D = 595, height, 560
    m.box(20, 0, 0, W - 20, H - 10, D - 22, DARK)          # body behind the front
    m.box(0, 0, D - 22, W, H, D, BLACK_GLASS)                # glass front
    if micro:
        m.box(40, 50, D, 400, H - 60, D + 2, OVEN_WINDOW)
        m.box(440, 60, D, 560, H - 60, D + 2, STEEL)
    else:
        m.box(0, H - 95, D, W, H, D + 2, STEEL)              # control strip
        m.cyl(110, H - 48, D + 12, 18, 20, "z", CHROME)
        m.cyl(W - 110, H - 48, D + 12, 18, 20, "z", CHROME)
        m.box(80, 120, D, W - 80, H - 150, D + 2, OVEN_WINDOW)
        m.box(70, H - 125, D + 25, W - 70, H - 110, D + 40, CHROME)  # handle
        m.box(90, H - 125, D, 100, H - 110, D + 25, CHROME)
        m.box(W - 100, H - 125, D, W - 90, H - 110, D + 25, CHROME)
    return m, name, "appliance", "niche"


def hob(width=600, depth=520, zones=4, with_extractor=False, name="Pllakë gatimi 60"):
    m = Model(); T = 6
    m.box(30, -50, 30, width - 30, 0, depth - 30, DARK)      # body under the worktop
    m.box(0, 0, 0, width, T, depth, BLACK_GLASS)
    if with_extractor:
        m.box(width / 2 - 90, T, 60, width / 2 + 90, T + 1, depth - 60, STEEL_DARK)
        for i in range(9):
            z = 80 + i * (depth - 160) / 8
            m.box(width / 2 - 80, T + 1, z, width / 2 + 80, T + 2, z + 8, DARK)
        centers = [(width * 0.2, depth * 0.3, 95), (width * 0.2, depth * 0.72, 80), (width * 0.8, depth * 0.3, 95), (width * 0.8, depth * 0.72, 80)]
    else:
        centers = [(width * 0.28, depth * 0.3, 105), (width * 0.28, depth * 0.72, 85), (width * 0.72, depth * 0.3, 85), (width * 0.72, depth * 0.72, 105)][:zones]
    for cx, cz, r in centers:
        m.cyl(cx, T + 0.5, cz, r, 1, "y", ZONE, 64)
        m.cyl(cx, T + 1.0, cz, r - 8, 1, "y", BLACK_GLASS, 64)
    m.box(width / 2 - 90, T, depth - 45, width / 2 + 90, T + 1, depth - 25, ZONE)  # touch controls
    return m, name, "appliance", "worktop"


def hood():
    m = Model(); W, D = 600, 500
    m.box(0, 0, 0, W, 60, D, STEEL)                          # canopy
    m.box(40, 0, 60, W - 40, 2, D - 40, DARK)               # filters
    m.box(W / 2 - 130, 60, 0, W / 2 + 130, 760, 280, STEEL)  # chimney
    return m, "Aspirator me oxhak 60", "appliance", "wall"


def sink():
    m = Model(); W, D, depth = 500, 450, 200
    m.box(0, -depth, 0, W, 0, 20, STEEL)                     # bowl walls
    m.box(0, -depth, D - 20, W, 0, D, STEEL)
    m.box(0, -depth, 20, 20, 0, D - 20, STEEL)
    m.box(W - 20, -depth, 20, W, 0, D - 20, STEEL)
    m.box(20, -depth, 20, W - 20, -depth + 6, D - 20, STEEL_DARK)
    m.cyl(W / 2, -depth + 7, D / 2, 45, 2, "y", DARK)
    # rim on the worktop (a frame, the bowl stays open)
    m.box(-15, 0, -15, W + 15, 4, 20, STEEL)
    m.box(-15, 0, D - 20, W + 15, 4, D + 15, STEEL)
    m.box(-15, 0, 20, 20, 4, D - 20, STEEL)
    m.box(W - 20, 0, 20, W + 15, 4, D - 20, STEEL)
    # faucet behind the bowl
    fx, fz = W / 2, -45
    m.cyl(fx, 20, fz, 28, 40, "y", CHROME)
    m.cyl(fx, 200, fz, 14, 320, "y", CHROME)
    m.cyl(fx, 360, fz + 90, 13, 190, "z", CHROME)
    m.cyl(fx, 330, fz + 180, 13, 60, "y", CHROME)
    m.box(fx + 25, 120, fz - 8, fx + 85, 135, fz + 8, CHROME)
    return m, "Lavaman me rubinet", "appliance", "worktop"


def dishwasher():
    m = Model(); W, H, D = 598, 815, 550
    m.box(0, 0, 0, W, H, D, STEEL_DARK)
    m.box(0, H - 60, D, W, H, D + 3, DARK)
    return m, "Pjatalarëse inkaso 60", "appliance", "niche"


def tv():
    m = Model(); W, H, D = 1450, 840, 30
    m.box(0, 0, 0, W, H, D, DARK)
    m.box(8, 8, D, W - 8, H - 8, D + 2, SCREEN)
    return m, "TV 65\"", "decor", "wall"


def chair():
    m = Model(); W, D = 460, 520
    for x in (30, W - 60):
        for z in (40, D - 70):
            m.box(x, 0, z, x + 30, 450, z + 30, WALNUT)
            m.box(x + 4, 0, z + 4, x + 26, 30, z + 26, BRASS)
    m.box(10, 450, 20, W - 10, 510, D - 10, FABRIC)
    m.box(20, 510, 10, W - 20, 900, 70, FABRIC)
    return m, "Karrige", "furniture", "floor"


def table():
    m = Model(); W, H, D = 1800, 750, 900
    m.box(0, H - 30, 0, W, H, D, STONE)
    for x0 in (150, W - 230):
        m.box(x0, 0, 100, x0 + 80, H - 30, D - 100, WALNUT)
    m.box(150, H - 90, D / 2 - 20, W - 150, H - 30, D / 2 + 20, WALNUT)
    return m, "Tavolinë buke 180", "furniture", "floor"


def pendant():
    m = Model()
    m.cyl(150, 1000, 150, 2, 700, "y", DARK, 12)             # cable from the ceiling (y = 1350 at the top)
    m.cyl(150, 1345, 150, 40, 10, "y", DARK)                 # ceiling rose
    m.cone(150, 650, 150, 150, 220, DARK, 48)                # shade
    m.cyl(150, 440, 150, 140, 4, "y", BRASS, 48)             # inner ring
    m.shift_y(-1350)                                         # origin at the ceiling, the lamp hangs below
    return m, "Llambë e varur", "lighting", "ceiling"


def spot():
    m = Model()
    m.box(0, 290, 0, 120, 300, 120, DARK)                    # ceiling adapter
    m.box(50, 230, 50, 70, 290, 70, DARK)                    # stem
    m.cyl(60, 140, 60, 55, 180, "y", DARK)                   # spot body
    m.cyl(60, 49, 60, 48, 2, "y", WHITE)                     # lens
    m.shift_y(-300)                                          # origin at the ceiling
    return m, "Spot", "lighting", "ceiling"


BUILDERS = {
    "frigorifer-60": fridge,
    "frigorifer-amerikan": american_fridge,
    "furre-60": lambda: oven(),
    "mikrovale-60": lambda: oven(380, "Mikrovalë inkaso 60", micro=True),
    "pllake-gatimi-60": lambda: hob(),
    "pllake-me-aspirator-80": lambda: hob(800, 520, with_extractor=True, name="Pllakë me aspirator 80"),
    "aspirator-60": hood,
    "lavaman-rubinet": sink,
    "pjatalarese-60": dishwasher,
    "tv-65": tv,
    "karrige": chair,
    "tavoline-buke-180": table,
    "llambe-varur": pendant,
    "spot": spot,
}


def render_picture(meshes, path, size=256):
    """Small software z-buffer renderer for the library picture (no GPU or display needed)."""
    S = size * 2
    tris, info = [], []
    for g in meshes:
        m = g.visual.material
        base = np.array(m.baseColorFactor[:3], float)
        base = base / 255 if base.max() > 1 else base
        for f, n in zip(g.faces, g.face_normals):
            tris.append(g.vertices[f]); info.append((base, n, float(m.metallicFactor or 0), float(m.roughnessFactor or 0.6)))
    V = np.concatenate(tris); mn, mx = V.min(0), V.max(0); ctr = (mn + mx) / 2; rad = np.linalg.norm(mx - mn) / 2
    d = np.array([-0.75, 0.55, 1.15]); d /= np.linalg.norm(d)
    eye = ctr + d * rad * 2.6
    fwd = ctr - eye; fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    R = np.array([right, up, -fwd])
    img = np.ones((S, S, 3)); zb = np.full((S, S), -1e9)
    L = np.array([-0.3, 0.8, 0.6]); L /= np.linalg.norm(L)
    scale = S / (rad * 2.3)
    for t, (base, n, met, rough) in zip(tris, info):
        p = (t - eye) @ R.T
        xs = S / 2 + p[:, 0] * scale; ys = S / 2 - p[:, 1] * scale; zs = p[:, 2]
        x0, x1 = int(max(0, np.floor(xs.min()))), int(min(S - 1, np.ceil(xs.max())))
        y0, y1 = int(max(0, np.floor(ys.min()))), int(min(S - 1, np.ceil(ys.max())))
        if x1 < x0 or y1 < y0:
            continue
        den = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if abs(den) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        a = ((ys[1] - ys[2]) * (X - xs[2]) + (xs[2] - xs[1]) * (Y - ys[2])) / den
        b = ((ys[2] - ys[0]) * (X - xs[2]) + (xs[0] - xs[2]) * (Y - ys[2])) / den
        c = 1 - a - b
        inside = (a >= -1e-4) & (b >= -1e-4) & (c >= -1e-4)
        z = a * zs[0] + b * zs[1] + c * zs[2]
        sub = zb[y0:y1 + 1, x0:x1 + 1]
        upd = inside & (z > sub)
        if not upd.any():
            continue
        nn = n if n @ d > 0 else -n
        h = L + d; h /= np.linalg.norm(h)
        spec = max(0, nn @ h) ** (8 + 120 * (1 - rough)) * (0.25 + 0.75 * met)
        col = base * (0.35 + 0.65 * max(0, nn @ L)) * (1 - 0.4 * met) + spec * (0.6 if met > 0.5 else 0.25) + base * met * 0.25
        sub[upd] = z[upd]
        img[y0:y1 + 1, x0:x1 + 1][upd] = np.clip(col, 0, 1)
    Image.fromarray((img * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS).save(path)


ORIGIN = {
    "floor": "back-left-bottom corner on the floor",
    "niche": "back-left-bottom corner of the appliance (fits a cabinet niche)",
    "wall": "back-left-bottom corner against the wall",
    "worktop": "back-left corner on the worktop surface (parts below the worktop have negative y)",
    "ceiling": "back-left corner at the ceiling (the object hangs below, negative y)",
}

catalog = []
for oid, build in BUILDERS.items():
    model, name, category, mount = build()
    size = model.export(os.path.join(OUT, f"{oid}.glb"))
    render_picture(model.parts, os.path.join(PICS, f"{oid}.png"))
    catalog.append({"id": oid, "name": name, "category": category, "mounting": mount, "file": f"/models/objekte/{oid}.glb",
                    "sizeMm": {"width": size[0], "height": size[1], "depth": size[2]}, "origin": ORIGIN[mount]})
    print(f"{oid:26s} {size}")
with open(os.path.join(OUT, "catalog.json"), "w", encoding="utf-8") as f:
    json.dump(catalog, f, ensure_ascii=False, indent=2)
