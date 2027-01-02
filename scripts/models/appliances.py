"""Generic kitchen appliances in real sizes, without any brand. Same convention as build_generic_models.py."""
from kit import BLACK_GLASS, BLACK_STEEL, BOTTLE, CHROME, DARK, LIGHT, OVEN_WINDOW, STEEL, STEEL_DARK, WHITE, ZONE, Model

GLASS_MM = 6


def induction(width, zones):
    """Frameless glass; every zone is a thin ring with a cross, as induction hobs are marked."""
    m = Model(); depth = 520
    m.box(30, -50, 30, width - 30, 0, depth - 30, DARK)
    m.box(0, 0, 0, width, GLASS_MM, depth, BLACK_GLASS)
    for x, z, r in zones:
        cx, cz = width * x, depth * z
        m.cyl(cx, GLASS_MM + 0.5, cz, r, 1, "y", ZONE, 48)
        m.cyl(cx, GLASS_MM + 1, cz, r - 4, 1, "y", BLACK_GLASS, 48)
        m.box(cx - 14, GLASS_MM + 1, cz - 1.5, cx + 14, GLASS_MM + 2, cz + 1.5, ZONE)
        m.box(cx - 1.5, GLASS_MM + 1, cz - 14, cx + 1.5, GLASS_MM + 2, cz + 14, ZONE)
    for i in range(7):                                         # slider of the touch control
        m.box(width / 2 - 100 + i * 30, GLASS_MM, depth - 38, width / 2 - 82 + i * 30, GLASS_MM + 1, depth - 30, ZONE)
    return m, f"Pllakë me induksion {width // 10}", "appliance", "worktop"


FOUR = [(0.27, 0.27, 90), (0.27, 0.68, 90), (0.73, 0.27, 75), (0.73, 0.68, 100)]
FIVE = [(0.17, 0.27, 85), (0.17, 0.68, 85), (0.5, 0.46, 130), (0.83, 0.27, 85), (0.83, 0.68, 85)]


def wall_hood_90():
    m = Model(); W, D = 900, 500
    m.box(0, 0, 0, W, 60, D, STEEL)
    m.box(40, 0, 60, W - 40, 2, D - 40, DARK)
    m.box(W / 2 - 150, 60, 0, W / 2 + 150, 760, 280, STEEL)
    for i in range(4):
        m.box(W / 2 - 60 + i * 34, 24, D, W / 2 - 44 + i * 34, 36, D + 2, DARK)
    return m, "Aspirator me oxhak 90", "appliance", "wall"


def built_in_hood(width):
    """Only the visible part: the flat plate below an upper cabinet."""
    m = Model(); W, D = width - 2, 300
    m.box(0, 12, 0, W, 40, D, STEEL_DARK)
    m.box(0, 0, 0, W, 12, D, STEEL)
    for x0, x1 in ((30, W / 2 - 8), (W / 2 + 8, W - 30)):
        m.box(x0, -2, 40, x1, 0, D - 70, DARK)
    for x in (70, W - 70):
        m.cyl(x, -1, D - 35, 18, 2, "y", LIGHT, 24)
    return m, f"Aspirator inkaso {width // 10}", "appliance", "wall"


def ceiling_hood():
    m = Model(); W, D = 900, 600
    m.box(20, -60, 20, W - 20, 0, D - 20, DARK)
    m.box(0, -90, 0, W, -60, D, WHITE)
    m.box(60, -94, 60, W - 60, -90, D - 60, STEEL)
    for x0, x1 in ((80, W - 80),):
        for z in (30, D - 42):
            m.box(x0, -93, z, x1, -90, z + 12, LIGHT)
    return m, "Aspirator tavani 90", "appliance", "ceiling"


def front(height):
    """Body and full black glass front of a built-in appliance."""
    m = Model(); W, D = 595, 560
    m.box(20, 0, 0, W - 20, height - 10, D - 22, DARK)
    m.box(0, 0, D - 22, W, height, D, BLACK_GLASS)
    return m, W, D


def black_oven(height, name):
    m, W, D = front(height)
    m.box(60, 50, D, W - 60, height - 130, D + 1, OVEN_WINDOW)
    m.box(40, height - 92, D + 28, W - 40, height - 78, D + 40, BLACK_STEEL)
    for x in (60, W - 72):
        m.box(x, height - 92, D, x + 12, height - 78, D + 28, BLACK_STEEL)
    m.box(W / 2 - 70, height - 52, D, W / 2 + 70, height - 24, D + 1, ZONE)   # display
    return m, name, "appliance", "niche"


def coffee_machine():
    m, W, D = front(450)
    m.box(150, 40, D, W - 150, 270, D + 1, STEEL_DARK)                       # recess
    m.box(150, 40, D + 1, W - 150, 58, D + 30, STEEL)                        # drip tray
    m.box(W / 2 - 45, 225, D + 1, W / 2 + 45, 290, D + 40, BLACK_STEEL)      # outlet
    for x in (-18, 18):
        m.cyl(W / 2 + x, 215, D + 24, 5, 20, "y", CHROME, 16)
    m.cyl(W / 2, 88, D + 16, 13, 60, "y", WHITE, 24)                         # cup
    m.box(W / 2 - 110, 340, D, W / 2 + 110, 400, D + 1, ZONE)
    return m, "Makinë kafeje inkaso 45", "appliance", "niche"


def fridge_70():
    m = Model(); W, H, D = 700, 2000, 680
    m.box(0, 0, 0, W, H, D - 22, STEEL_DARK)
    m.box(2, 20, D - 22, W - 2, 690, D, STEEL)
    m.box(2, 700, D - 22, W - 2, H - 2, D, STEEL)
    m.box(0, 0, D - 60, W, 20, D - 22, DARK)
    for y0, y1 in ((420, 670), (730, 1130)):
        m.box(W - 60, y0, D, W - 42, y1, D + 35, CHROME)
    return m, "Frigorifer 70", "appliance", "floor"


def wine_cooler(width, rows=6):
    """Stands below the worktop; the bottles lie with their ends to the glass."""
    m = Model(); W, H, D = width - 5, 815, 550
    m.box(0, 0, 0, W, H, D - 40, DARK)
    m.box(0, 90, D - 12, W, H, D - 10, OVEN_WINDOW)
    bar = 16 if width < 300 else 28
    for x0, x1, y0, y1 in ((0, bar, 90, H), (W - bar, W, 90, H), (bar, W - bar, 90, 90 + bar), (bar, W - bar, H - bar, H)):
        m.box(x0, y0, D - 10, x1, y1, D, BLACK_STEEL)
    m.box(0, 0, D - 60, W, 84, D - 40, BLACK_STEEL)
    count = max(1, int((W - 2 * bar) // 88))
    step = (H - 90 - 2 * bar) / rows
    for r in range(rows):
        y = 90 + bar + r * step
        m.box(bar, y + 4, D - 10, W - bar, y + 10, D - 6, STEEL)
        for c in range(count):
            x = W / 2 + (c - (count - 1) / 2) * 88
            m.cyl(x, y + 10 + 36, D - 9, 34, 4, "z", BOTTLE, 24)
            m.cyl(x, y + 10 + 36, D - 7, 13, 4, "z", STEEL_DARK, 16)
    m.box(W - bar + 2, 380, D, W - 4, 620, D + 22, CHROME)
    return m, f"Frigorifer vere {width // 10}", "appliance", "floor"


def dishwasher_45():
    m = Model(); W, H, D = 448, 815, 550
    m.box(0, 0, 0, W, H, D, STEEL_DARK)
    m.box(0, H - 60, D, W, H, D + 3, DARK)
    return m, "Pjatalarëse inkaso 45", "appliance", "niche"


def washing_machine():
    m = Model(); W, H, D = 600, 850, 580
    m.box(0, 0, 0, W, H, D, WHITE)
    m.box(0, H - 120, D, W, H - 118, D + 1, STEEL_DARK)
    m.box(25, H - 95, D, 190, H - 30, D + 1, STEEL)                          # drawer for powder
    m.cyl(W / 2, H - 62, D + 10, 28, 20, "z", CHROME, 32)
    m.box(W - 200, H - 85, D, W - 40, H - 40, D + 1, BLACK_GLASS)
    m.cyl(W / 2, 400, D + 8, 205, 16, "z", STEEL, 56)
    m.cyl(W / 2, 400, D + 18, 170, 8, "z", DARK, 56)
    m.cyl(W / 2, 400, D + 23, 145, 4, "z", OVEN_WINDOW, 56)
    return m, "Lavatriçe 60", "appliance", "floor"


def tall_tap(m, x, z, metal):
    m.cyl(x, 20, z, 26, 40, "y", metal)
    m.cyl(x, 190, z, 12, 300, "y", metal, 24)
    m.cyl(x, 340, z + 85, 12, 194, "z", metal, 24)
    m.cyl(x, 300, z + 170, 12, 80, "y", metal, 24)
    m.box(x + 22, 70, z - 7, x + 80, 84, z + 7, metal)


def straight_tap(m, x, z, metal):
    m.box(x - 24, 0, z - 24, x + 24, 8, z + 24, metal)
    m.box(x - 17, 8, z - 17, x + 17, 250, z + 17, metal)
    m.box(x - 15, 220, z + 17, x + 15, 246, z + 200, metal)
    m.box(x - 8, 250, z - 8, x + 8, 262, z + 60, metal)


def sink(bowls, name, metal=STEEL, floor=STEEL_DARK, tap=tall_tap, tap_metal=CHROME, rim=True, drainer=0):
    """`bowls`: widths from left to right. The worktop is not cut out, so a plate just above it shows the bottom."""
    m = Model(); D, depth, gap = 450, 200, 30
    W = sum(bowls) + gap * (len(bowls) - 1) + drainer
    edge, height = (15, 4) if rim else (0, 2)
    x = 0
    for w in bowls:
        for x0, z0, x1, z1 in ((x, 0, x + w, 16), (x, D - 16, x + w, D), (x, 16, x + 16, D - 16), (x + w - 16, 16, x + w, D - 16)):
            m.box(x0, -depth, z0, x1, height, z1, metal)
        m.box(x + 16, -depth, 16, x + w - 16, -depth + 6, D - 16, floor)
        m.box(x + 16, 0, 16, x + w - 16, 1, D - 16, floor)
        m.cyl(x + w / 2, 1.5, D / 2, 42, 1, "y", DARK, 32)
        m.cyl(x + w / 2, 2, D / 2, 30, 1, "y", metal, 32)
        x += w + gap
        if x < W:
            m.box(x - gap, -2, 0, x, height, D, metal)
    if drainer:
        m.box(W - drainer, 0, 0, W, 2, D, metal)
        for i in range(6):
            m.box(W - drainer + 30, 2, 60 + i * 60, W - 20, 4, 70 + i * 60, metal)
    if rim:
        for x0, z0, x1, z1 in ((-edge, -edge, W + edge, 0), (-edge, D, W + edge, D + edge), (-edge, 0, 0, D), (W, 0, W + edge, D)):
            m.box(x0, 0, z0, x1, height, z1, metal)
    tap(m, bowls[0] / 2 if len(bowls) == 1 else bowls[0] + gap / 2, -45, tap_metal)
    return m, name, "appliance", "worktop"


def tap_alone(tap, name, metal):
    m = Model()
    tap(m, 26, 26, metal)
    return m, name, "appliance", "worktop"


def led_strip():
    m = Model()
    m.box(0, 4, 0, 600, 12, 18, STEEL)
    m.box(2, 0, 2, 598, 4, 16, LIGHT)
    return m, "Shirit LED 60", "lighting", "wall"


APPLIANCES = {
    "induksion-60": lambda: induction(600, FOUR),
    "induksion-80": lambda: induction(800, FIVE),
    "induksion-90": lambda: induction(900, FIVE),
    "aspirator-90": wall_hood_90,
    "aspirator-inkaso-60": lambda: built_in_hood(600),
    "aspirator-inkaso-90": lambda: built_in_hood(900),
    "aspirator-tavani-90": ceiling_hood,
    "furre-zeze-60": lambda: black_oven(595, "Furrë e zezë 60"),
    "furre-kompakte-45": lambda: black_oven(450, "Furrë kompakte 45"),
    "makine-kafeje-45": coffee_machine,
    "frigorifer-70": fridge_70,
    "verore-15": lambda: wine_cooler(150),
    "verore-30": lambda: wine_cooler(300),
    "verore-60": lambda: wine_cooler(600),
    "pjatalarese-45": dishwasher_45,
    "lavatrice-60": washing_machine,
    "lavaman-1": lambda: sink([500], "Lavaman me një govatë", drainer=230),
    "lavaman-1-5": lambda: sink([440, 190], "Lavaman me një govatë e gjysmë"),
    "lavaman-2": lambda: sink([375, 375], "Lavaman me dy govata"),
    "lavaman-nen-banak": lambda: sink([500], "Lavaman nën banak", rim=False, tap=straight_tap),
    "lavaman-i-zi": lambda: sink([500], "Lavaman i zi", BLACK_STEEL, DARK, tap=straight_tap, tap_metal=BLACK_STEEL),
    "rubinet-larte": lambda: tap_alone(tall_tap, "Rubinet i lartë", CHROME),
    "rubinet-drejte": lambda: tap_alone(straight_tap, "Rubinet i drejtë", BLACK_STEEL),
    "shirit-led-60": led_strip,
}
