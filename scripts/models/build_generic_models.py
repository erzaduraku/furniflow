"""Builds simple, real-size GLB models (and 256 px library pictures) of kitchen appliances and furniture for FurniFlow.

Convention (same as the cabinet engine): metres, origin at the back-left-bottom corner,
x = width (right), y = height (up), z = depth (towards the front; the front face is at z = depth).
Run from the repo root: python scripts/models/build_generic_models.py [id ...]
With ids only those files are written; catalog.json always lists every model.
"""
import json
import os
import sys

from appliances import APPLIANCES
from kit import BLACK_GLASS, BRASS, CHROME, DARK, FABRIC, OVEN_WINDOW, SCREEN, STEEL, STEEL_DARK, STONE, WALNUT, WHITE, ZONE, Model, render_picture

OUT = "public/models/objekte"
PICS = "public/library/objekte"
os.makedirs(OUT, exist_ok=True)
os.makedirs(PICS, exist_ok=True)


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
    # the worktop is not cut out: a plate just above it shows the bottom of the bowl
    m.box(20, 0, 20, W - 20, 1, D - 20, STEEL_DARK)
    m.cyl(W / 2, 1.5, D / 2, 42, 1, "y", DARK, 32)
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
    **APPLIANCES,
}


ORIGIN = {
    "floor": "back-left-bottom corner on the floor",
    "niche": "back-left-bottom corner of the appliance (fits a cabinet niche)",
    "wall": "back-left-bottom corner against the wall",
    "worktop": "back-left corner on the worktop surface (parts below the worktop have negative y)",
    "ceiling": "back-left corner at the ceiling (the object hangs below, negative y)",
}

only = set(sys.argv[1:])
catalog = []
for oid, build in BUILDERS.items():
    model, name, category, mount = build()
    size = model.size()
    if not only or oid in only:
        model.export(os.path.join(OUT, f"{oid}.glb"))
        render_picture(model.parts, os.path.join(PICS, f"{oid}.png"))
        print(f"{oid:26s} {model.bounds()}")
    catalog.append({"id": oid, "name": name, "category": category, "mounting": mount, "file": f"/models/objekte/{oid}.glb",
                    "sizeMm": {"width": size[0], "height": size[1], "depth": size[2]}, "origin": ORIGIN[mount]})
with open(os.path.join(OUT, "catalog.json"), "w", encoding="utf-8") as f:
    json.dump(catalog, f, ensure_ascii=False, indent=2)
