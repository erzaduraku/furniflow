"""Materials, shapes and the picture renderer that the model scripts share. Lengths are millimetres."""
import numpy as np
import trimesh
from PIL import Image
from trimesh.visual.material import PBRMaterial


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
BLACK_STEEL = mat("black_steel", (0.07, 0.07, 0.075), 0.5, 0.45)
BOTTLE = mat("bottle", (0.07, 0.13, 0.09), 0.0, 0.15)
LIGHT = PBRMaterial(name="led", baseColorFactor=[1.0, 0.95, 0.85, 1.0], metallicFactor=0.0, roughnessFactor=0.4, emissiveFactor=[1.0, 0.88, 0.68])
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

    def bounds(self):
        """Lowest and highest corner, as the catalog of the app stores them."""
        return [[round(float(v) * 1000) for v in c] for c in (np.min([p.bounds[0] for p in self.parts], axis=0), np.max([p.bounds[1] for p in self.parts], axis=0))]

    def size(self):
        low, high = self.bounds()
        return [high[k] - low[k] for k in range(3)]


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
