# /// script
# requires-python = ">=3.12"
# dependencies = ["cadquery"]
# ///
"""FlyMic launcher v3 — parametric CadQuery model.

Build all parts, print metrics, and export STL files to stl/.
Run with: bash scripts/cad.sh
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import cadquery as cq

# ---------------------------------------------------------------------------
# Parameters (mm)
# ---------------------------------------------------------------------------

# Mic (sits in the barrel, launched upward)
MIC_HANDLE_R = 21.0          # handle radius
MIC_HANDLE_TOP = 122.0       # handle ends here, ball silhouette continues
MIC_HEAD_R = 32.0            # head ellipsoid radius at its widest
MIC_HEAD_Z = 152.0           # height of the head's widest point
MIC_TOP_Z = 190.0            # top of the mic
MIC_WALL = 2.6               # wall thickness
MIC_HOLLOW_Z0 = 14.5         # inner cavity starts above the latch groove
MIC_GROOVE_Z0 = 7.0          # latch groove bottom
MIC_GROOVE_Z1 = 13.0         # latch groove top (load face)
MIC_GROOVE_R = 17.0          # latch groove root radius
MIC_SOCKET_R = 16.0          # bottom socket for the piston spigot
MIC_SOCKET_H = 14.0
MIC_HEAD_RZ = 38.0           # vertical half axis of the head ellipsoid
MIC_BALLAST_R = 8.0          # ballast pocket radius in the head
MIC_BALLAST_Z0 = 148.0
MIC_BALLAST_Z1 = 178.0
MIC_PIN_R = 0.9
MIC_PIN_LEN = 6.0
MIC_PIN_Y = 19.7
MIC_PIN_ZS = (40.0, 100.0)
MIC_RING_R_OUT = 33.0
MIC_RING_R_IN = 30.6
MIC_RING_H = 8.0

# Base (shell, two halves, split at y = 0)
BASE_R = 45.0                # outer radius
BASE_FOOT_R = 48.5           # flared foot radius
BASE_FOOT_H = 16.0           # the foot curve ends here
BASE_H = 150.0
BASE_WALL = 3.5
BASE_TOP_R = 31.0            # flat top face outer radius (the dome crown)
BASE_GUIDE_COLLAR_R = 30.0   # raised dock collar around the guide bore
BASE_BEVEL_Z = 100.0         # the ellipsoid dome starts here
BASE_BORE_R = 21.6           # upper guide bore
BASE_CHAMBER_R = 23.0        # inner chamber
BASE_BARREL_R = 25.0         # barrel outer radius
BASE_STOP_Z = 138.0          # piston stop step
BASE_ROOF_Z = 141.0          # cavity ceiling (top roof underside)
BASE_FLOOR_T = 8.0
BASE_Tower_Y = 8.0           # sear tower half width
BASE_TOWER_X1 = 39.5         # tower outer edge (inside the dome wall)
BASE_TOWER_Z0 = 70.0
BASE_TOWER_Z1 = 126.0
BASE_SLOT_X0 = 19.5
BASE_SLOT_Y = 4.7
BASE_SLOT_Z0 = 78.0
BASE_SLOT_Z1 = 126.0
BASE_BUTTON_BOSS_R = 15.0    # round bezel on the +X face
BASE_BUTTON_BOSS_H = 9.0
BASE_BUTTON_SEAT_R = 14.4    # counterbore where the button cap sits
BASE_BUTTON_SEAT_X0 = 48.5
BASE_BUTTON_Z = 109.0
BASE_BUTTON_BORE_R = 6.2
BASE_DECOR_Z = (88.0,)
BASE_DECOR_D = 0.8
BASE_BORE_X0 = 37.0          # button bore starts here (it also clears the sear tail area)
BASE_H_BORE_LEN = BASE_R + BASE_BUTTON_BOSS_H - BASE_BORE_X0 + 1.0
BASE_DOWEL_R = 1.5
BASE_DOWEL_LEN = 5.0
BASE_DOWEL_POS = ((43.2, 35.0), (-43.2, 35.0), (43.2, 62.0), (-43.2, 62.0))

# Floor plate (insert, holds the spring seat and the guide rod)
FLOOR_R = 41.2
FLOOR_T = 8.0
SEAT_R = 20.2
SEAT_DEPTH = 3.0
ROD_R = 8.0
ROD_H = 58.0

# Piston
PISTON_R = 22.4
PISTON_T = 5.0
PISTON_SKIRT_R = 16.0
PISTON_SKIRT_H = 10.0
PISTON_SPIGOT_R = 15.4
PISTON_SPIGOT_H = 5.0

# Sear (latch)
SEAR_T = 8.6
SEAR_PIVOT = (34.0, 101.0)
SEAR_PIVOT_R = 2.05
SEAR_TOOTH = (17.2, 25.2, 85.4, 90.0)   # x0, x1, z0, z1
SEAR_TAIL_X = 44.0
SEAR_TAIL_Z = 118.0

# Button
BTN_CAP_R = 13.0
BTN_CAP_T = 6.0
BTN_DOME_H = 3.5
BTN_STEM_R = 5.9
BTN_STEM_LEN = 8.0

# Pivot pin
PIN_R = 1.95
PIN_LEN = 16.0
PIN_HEAD_R = 3.5
PIN_HEAD_T = 2.0

# Compression spring (OD 38, wire 2.2, 16 coils, free 150)
SPRING = {"od": 38.0, "wire": 2.2, "coils": 16, "free": 150.0, "armed": 67.0, "release": 128.0}
SPRING_G = 79.3e9
PLA_DENSITY = 1.24           # g/cm3


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

def cyl(radius: float, height: float, base=(0, 0, 0), direction=(0, 0, 1)):
    return cq.Solid.makeCylinder(radius, height, cq.Vector(*base), cq.Vector(*direction))


def box(x0, x1, y0, y1, z0, z1):
    return cq.Solid.makeBox(x1 - x0, y1 - y0, z1 - z0, cq.Vector(x0, y0, z0))


def revolve_xz(pts, arcs=None):
    """Revolve a profile drawn in (r, z) around the Z axis.

    pts: list of (>0, z) points (a closed profile is built with the axis).
    arcs: dict {index: (mid_point, end_point)} that replace the line from
    pts[index] with a three-point arc to end_point.
    """
    wp = cq.Workplane("XZ").moveTo(*pts[0])
    arcs = arcs or {}
    i = 1
    start = pts[0]
    while i < len(pts):
        if (i - 1) in arcs:
            mid, end = arcs[i - 1]
            try:
                wp = wp.threePointArc(mid, end)
            except Exception as e:
                print(f"[arc fallback] idx={i-1} mid={mid} end={end} err={type(e).__name__}")
                try:
                    wp = wp.lineTo(*end)
                except Exception as e2:
                    print(f"[arc FAILED] idx={i-1} end={end} prev={start} err={e2}")
                    raise
                print("[line fallback ok]")
            start = end
            i += 1
            continue
        nxt = pts[i]
        wp = wp.lineTo(*nxt)
        start = nxt
        i += 1
    wp = wp.close()
    return wp.revolve(360, (0, 0, 0), (0, 1, 0)).val()


# ---------------------------------------------------------------------------
# Mic
# ---------------------------------------------------------------------------

def head_radius(z: float) -> float:
    """Radius of the ellipsoid head silhouette at height z."""
    dz = (z - MIC_HEAD_Z) / MIC_HEAD_RZ
    if abs(dz) >= 1.0:
        return 0.0
    return MIC_HEAD_R * math.sqrt(1.0 - dz * dz)


def inner_head_radius(z: float) -> float:
    """Inner (hollow) head silhouette: the same ellipsoid offset by the wall thickness."""
    rx = MIC_HEAD_R - MIC_WALL
    rz = MIC_HEAD_RZ - MIC_WALL
    dz = (z - MIC_HEAD_Z) / rz
    if abs(dz) >= 1.0:
        return 0.0
    return rx * math.sqrt(1.0 - dz * dz)


def add_arc_chain(pts, arcs, r_fn, zs):
    """Append a smooth silhouette (r_fn sampled at each z in zs) as three-point arcs.

    If the first sample equals the last existing point, the chain continues from it.
    """
    prev_z = None
    for z in zs:
        r = r_fn(z)
        if prev_z is None and pts and abs(pts[-1][0] - r) < 1e-6 and abs(pts[-1][1] - z) < 1e-6:
            prev_z = z
            continue
        idx = len(pts)
        if prev_z is not None:
            zm = (prev_z + z) / 2.0
            arcs[idx - 1] = ((r_fn(zm), zm), (r, z))
        pts.append((r, z))
        prev_z = z


def mic_outer() -> cq.Solid:
    r = MIC_HANDLE_R
    g0, g1, gr = MIC_GROOVE_Z0, MIC_GROOVE_Z1, MIC_GROOVE_R
    z_join = MIC_HEAD_Z - MIC_HEAD_RZ * math.sqrt(1.0 - (r / MIC_HEAD_R) ** 2)
    pts = [
        (0, 0),
        (r - 2.4, 0),
        (r, 2.4),
        (r, g0 - 0.8),
        (gr + 0.9, g0),        # chamfer into the groove
        (gr, g0 + 0.9),
        (gr, g1 - 0.6),        # groove root (vertical)
        (gr + 0.6, g1),        # load face starts here
        (r - 0.6, g1),         # horizontal load face
        (r, g1 + 0.6),         # chamfer out of the groove
        (r, z_join),
    ]
    arcs = {1: ((r - 0.4, 1.0), (r, 2.4))}
    add_arc_chain(pts, arcs, head_radius, [z_join, 130.0, 138.0, 145.0, 150.0, 155.0, 161.0, 168.0, 174.0, 179.0, 183.0, 186.0, 188.0, 189.3, 190.0])
    return revolve_xz(pts, arcs)


def mic_inner() -> cq.Solid:
    r = MIC_HANDLE_R - MIC_WALL
    z0 = MIC_HOLLOW_Z0
    rx_in = MIC_HEAD_R - MIC_WALL
    rz_in = MIC_HEAD_RZ - MIC_WALL
    z_join = MIC_HEAD_Z - rz_in * math.sqrt(1.0 - (r / rx_in) ** 2)
    pts = [
        (0, z0),
        (r, z0),
        (r, z_join),
    ]
    arcs = {}
    add_arc_chain(pts, arcs, inner_head_radius, [z_join, 132.0, 140.0, 147.0, 153.0, 160.0, 168.0, 175.0, 180.0, 183.5, 186.0, MIC_HEAD_Z + rz_in])
    return revolve_xz(pts, arcs)


def mic_solid() -> cq.Solid:
    solid = mic_outer().cut(mic_inner())
    # bottom socket for the piston spigot (it holds the mic centered while armed)
    solid = solid.cut(cyl(MIC_SOCKET_R, MIC_SOCKET_H + 1, base=(0, 0, -1)))
    # grille rings on the head (cosmetic)
    for zc in (145.0, 152.0):
        rr = head_radius(zc)
        ring = cyl(rr + 2.0, 1.6, base=(0, 0, zc - 0.8)).cut(cyl(rr - 0.7, 1.6, base=(0, 0, zc - 0.8)))
        solid = solid.cut(ring)
    # ballast pocket inside the head
    solid = solid.cut(cyl(MIC_BALLAST_R, MIC_BALLAST_Z1 - MIC_BALLAST_Z0, base=(0, 0, MIC_BALLAST_Z0)))
    return solid


def mic_half(side: str) -> cq.Shape:
    solid = mic_solid()
    cutter = box(0, 80, -80, 80, -5, 200) if side == "a" else box(-80, 0, -80, 80, -5, 200)
    half = solid.intersect(cutter)
    if side == "a":
        pins = []
        for z in MIC_PIN_ZS:
            for y in (MIC_PIN_Y, -MIC_PIN_Y):
                pins.append(cyl(MIC_PIN_R, MIC_PIN_LEN, base=(0, y, z), direction=(1, 0, 0)))
        shape = half
        for p in pins:
            shape = shape.fuse(p)
    else:
        shape = half
        for z in MIC_PIN_ZS:
            for y in (MIC_PIN_Y, -MIC_PIN_Y):
                shape = shape.cut(cyl(MIC_PIN_R + 0.2, MIC_PIN_LEN + 1.5, base=(-1.5, y, z), direction=(1, 0, 0)))
    return shape.clean()


def mic_head_ring() -> cq.Shape:
    return cyl(MIC_RING_R_OUT, MIC_RING_H).cut(cyl(MIC_RING_R_IN, MIC_RING_H + 1, base=(0, 0, -0.5)))


# ---------------------------------------------------------------------------
# Base shell (one solid, split later in two halves)
# ---------------------------------------------------------------------------

def base_outline() -> cq.Solid:
    """Outer body of revolution: rounded foot, ellipsoid dome top, lead-in chamfer."""
    R, H = BASE_R, BASE_H
    T = BASE_TOP_R
    z0 = BASE_BEVEL_Z
    span = H - z0

    def dome(z):
        dz = (z - z0) / span
        if dz >= 1.0:
            return T
        return T + (R - T) * math.sqrt(1.0 - dz * dz)

    pts = [
        (0, 0),
        (R + 3.5 - 2.0, 0),
        (R + 3.5, 2.0),
        (R + 3.5, 7.0),
        (R, 20.0),
        (R, z0),
    ]
    arcs = {
        1: ((R + 3.5 - 1.6, 0.6), (R + 3.5, 2.0)),
        3: ((46.2, 11.0), (R, 20.0)),
    }
    add_arc_chain(pts, arcs, dome, [z0, z0 + 12, z0 + 24, z0 + 34, z0 + 41, z0 + 46, H])
    pts.append((BASE_BORE_R + 1.2, H))
    pts.append((BASE_BORE_R, H - 1.2))
    pts.append((BASE_BORE_R, 0))
    return revolve_xz(pts, arcs)


def cavity_solid() -> cq.Solid:
    """The empty space inside the shell: an annulus that follows the dome, plus the open bottom."""
    R, W, H = BASE_R, BASE_WALL, BASE_H
    z0 = BASE_BEVEL_Z
    span = H - z0
    T = BASE_TOP_R

    def dome_in(z):
        dz = (z - z0) / span
        if dz >= 1.0:
            return T - W
        return T - W + (R - T) * math.sqrt(1.0 - dz * dz)

    pts = [
        (BASE_BORE_R, -1.0),
        (R - W, -1.0),
        (R - W, z0),
    ]
    arcs = {}
    add_arc_chain(pts, arcs, dome_in, [z0, z0 + 12, z0 + 24, z0 + 34, z0 + 41, z0 + 46, H])
    pts.append((BASE_BARREL_R, H))
    pts.append((BASE_BARREL_R, BASE_FLOOR_T))
    pts.append((BASE_BORE_R, BASE_FLOOR_T))
    return revolve_xz(pts, arcs)


def base_solid() -> cq.Solid:
    s = base_outline()
    # remove the cavity (the shell stays as a wall around the barrel)
    s = s.cut(cavity_solid())
    # inner chamber (the barrel wall is the material between R23 and R25)
    s = s.cut(cyl(BASE_CHAMBER_R, BASE_STOP_Z - BASE_FLOOR_T, base=(0, 0, BASE_FLOOR_T)))

    # tower for the sear (overlaps the barrel wall so the fuse joins)
    tower = box(BASE_BARREL_R - 1.5, BASE_TOWER_X1, -BASE_Tower_Y, BASE_Tower_Y, BASE_TOWER_Z0, BASE_TOWER_Z1)
    s = s.fuse(tower)
    # vertical channel for the sear (hidden inside the tower, open on the split face)
    s = s.cut(box(BASE_SLOT_X0, BASE_R - BASE_WALL, -BASE_SLOT_Y, BASE_SLOT_Y, BASE_SLOT_Z0, BASE_SLOT_Z1))
    # the sear tail reaches the button bore: a short window through the shell wall, behind the button boss
    s = s.cut(box(BASE_SLOT_X0, BASE_R + 1, -BASE_SLOT_Y, BASE_SLOT_Y, 100.0, 120.0))
    # the channel must reach the chamber side: the barrel wall inside the channel is already gone
    # pivot hole (axis along Y)
    s = s.cut(cyl(SEAR_PIVOT_R, 2 * (BASE_Tower_Y + 1), base=(SEAR_PIVOT[0], -BASE_Tower_Y - 1, SEAR_PIVOT[1]), direction=(0, 1, 0)))

    # button bezel on the +X face, its seat (counterbore) and the stem bore
    boss = cyl(BASE_BUTTON_BOSS_R, BASE_BUTTON_BOSS_H + 0.5, base=(BASE_R - 0.5, 0, BASE_BUTTON_Z), direction=(1, 0, 0))
    s = s.fuse(boss)
    seat = cyl(BASE_BUTTON_SEAT_R, BASE_R + BASE_BUTTON_BOSS_H - BASE_BUTTON_SEAT_X0 + 1.0, base=(BASE_BUTTON_SEAT_X0, 0, BASE_BUTTON_Z), direction=(1, 0, 0))
    s = s.cut(seat)
    s = s.cut(cyl(BASE_BUTTON_BORE_R, BASE_H_BORE_LEN, base=(BASE_BORE_X0, 0, BASE_BUTTON_Z), direction=(1, 0, 0)))

    # raised dock collar around the guide bore (visual: "put the microphone here")
    collar = cyl(BASE_GUIDE_COLLAR_R, 4.5, base=(0, 0, BASE_H - 0.5)).cut(cyl(BASE_BORE_R, 7.0, base=(0, 0, BASE_H - 1.0)))
    s = s.fuse(collar)
    s = cq.Workplane(obj=s).faces(">Z").edges().chamfer(0.8).val()

    # decorative grooves on the shell wall
    for z in BASE_DECOR_Z:
        ring = cyl(BASE_R + 1, 1.4, base=(0, 0, z - 0.7)).cut(cyl(BASE_R - BASE_DECOR_D, 1.4, base=(0, 0, z - 0.7)))
        s = s.cut(ring)

    return s.clean()


def base_half(side: str) -> cq.Shape:
    solid = base_solid()
    cutter = box(-80, 80, 0, 80, -5, 200) if side == "a" else box(-80, 80, -80, 0, -5, 200)
    half = solid.intersect(cutter)
    if side == "a":
        for x, z in BASE_DOWEL_POS:
            half = half.fuse(cyl(BASE_DOWEL_R, BASE_DOWEL_LEN + 0.5, base=(x, -BASE_DOWEL_LEN, z), direction=(0, 1, 0)))
    else:
        for x, z in BASE_DOWEL_POS:
            half = half.cut(cyl(BASE_DOWEL_R + 0.15, BASE_DOWEL_LEN + 1.5, base=(x, -BASE_DOWEL_LEN - 1.0, z), direction=(0, 1, 0)))
    return half.clean()


# ---------------------------------------------------------------------------
# Floor plate, piston, sear, button, pin
# ---------------------------------------------------------------------------

def floor_plate() -> cq.Shape:
    disc = cq.Workplane(obj=cyl(FLOOR_R, FLOOR_T)).edges("%CIRCLE").chamfer(0.8).val()
    seat = cyl(SEAT_R, SEAT_DEPTH + 1, base=(0, 0, FLOOR_T - SEAT_DEPTH))
    rod = cyl(ROD_R, ROD_H, base=(0, 0, FLOOR_T - SEAT_DEPTH - 1.0))
    rod = cq.Workplane(obj=rod).faces(">Z").edges().chamfer(1.0).val()
    plate = disc.cut(seat)
    return plate.fuse(rod).clean()


def piston() -> cq.Shape:
    skirt = cyl(PISTON_SKIRT_R, PISTON_SKIRT_H + 1)
    plate = cyl(PISTON_R, PISTON_T, base=(0, 0, PISTON_SKIRT_H))
    spigot = cyl(PISTON_SPIGOT_R, PISTON_SPIGOT_H + 1, base=(0, 0, PISTON_SKIRT_H + PISTON_T))
    body = skirt.fuse(plate).fuse(spigot)
    blind = cyl(PISTON_SKIRT_R - 3.5, PISTON_SKIRT_H + 1.0, base=(0, 0, -1))
    body = body.cut(blind)
    body = cq.Workplane(obj=body).faces(">Z").edges().chamfer(1.0).val()
    return body.clean()


def sear() -> cq.Shape:
    tx0, tx1, tz0, tz1 = SEAR_TOOTH
    px, pz = SEAR_PIVOT
    tooth = box(tx0, tx1, -SEAR_T / 2, SEAR_T / 2, tz0, tz1)
    arm = box(tx1 - 1.6, 34.5, -SEAR_T / 2, SEAR_T / 2, 88.0, 96.0)
    boss = cyl(6.5, SEAR_T, base=(px, -SEAR_T / 2, pz), direction=(0, 1, 0))
    tail = box(px, SEAR_TAIL_X, -SEAR_T / 2, SEAR_T / 2, pz, SEAR_TAIL_Z)
    body = tooth.fuse(arm).fuse(boss).fuse(tail)
    hole = cyl(SEAR_PIVOT_R, SEAR_T + 4, base=(px, -SEAR_T / 2 - 2, pz), direction=(0, 1, 0))
    return body.cut(hole).clean()


def button() -> cq.Shape:
    """Domed push button. Local: stem tip at x=0, axis along +X."""
    r_cap = BTN_CAP_R
    pts = [
        (0, 0),
        (BTN_STEM_R, 0),
        (BTN_STEM_R, BTN_STEM_LEN),
        (r_cap, BTN_STEM_LEN),
        (r_cap + 0.6, BTN_STEM_LEN + 0.6),
        (r_cap + 0.6, BTN_STEM_LEN + BTN_CAP_T - 1.2),
        (r_cap - 0.8, BTN_STEM_LEN + BTN_CAP_T),
        (0, BTN_STEM_LEN + BTN_CAP_T + BTN_DOME_H),
    ]
    arcs = {
        3: ((r_cap + 0.35, BTN_STEM_LEN + 0.15), (r_cap + 0.6, BTN_STEM_LEN + 0.6)),
        5: ((r_cap + 0.3, BTN_STEM_LEN + BTN_CAP_T - 0.5), (r_cap - 0.8, BTN_STEM_LEN + BTN_CAP_T)),
        6: ((r_cap - 4.5, BTN_STEM_LEN + BTN_CAP_T + BTN_DOME_H - 0.6), (0, BTN_STEM_LEN + BTN_CAP_T + BTN_DOME_H)),
    }
    solid = revolve_xz(pts, arcs)
    # rotate: Z axis -> X axis; keep the tip at the origin
    solid = solid.rotate(cq.Vector(0, 0, 0), cq.Vector(0, 1, 0), 90)
    return solid.clean()


def pivot_pin() -> cq.Shape:
    body = cyl(PIN_R, PIN_LEN, base=(0, -PIN_LEN / 2, 0), direction=(0, 1, 0))
    head = cyl(PIN_HEAD_R, PIN_HEAD_T, base=(0, -PIN_LEN / 2 - PIN_HEAD_T, 0), direction=(0, 1, 0))
    return body.fuse(head).clean()


# ---------------------------------------------------------------------------
# Build, report, export
# ---------------------------------------------------------------------------

def parts() -> dict[str, cq.Shape]:
    return {
        "mic_a": mic_half("a"),
        "mic_b": mic_half("b"),
        "mic_head_ring": mic_head_ring(),
        "base_a": base_half("a"),
        "base_b": base_half("b"),
        "floor_plate": floor_plate(),
        "piston": piston(),
        "sear": sear(),
        "button": button(),
        "pivot_pin": pivot_pin(),
    }


def spring_rate() -> float:
    d = SPRING["wire"] / 1000.0
    dm = (SPRING["od"] - SPRING["wire"]) / 1000.0
    return SPRING_G * d**4 / (8 * dm**3 * SPRING["coils"])


def spring_mass() -> float:
    length = math.pi * (SPRING["od"] - SPRING["wire"]) / 1000.0 * SPRING["coils"]
    return length * math.pi * (SPRING["wire"] / 2000.0) ** 2 * 7850.0


def launch_estimate(mic_volume_cm3: float, piston_volume_cm3: float) -> dict:
    k = spring_rate()
    s1 = (SPRING["free"] - SPRING["armed"]) / 1000.0
    s2 = (SPRING["free"] - SPRING["release"]) / 1000.0
    energy = 0.5 * k * (s1**2 - s2**2)
    mic_mass = mic_volume_cm3 * PLA_DENSITY / 1000.0
    piston_mass = piston_volume_cm3 * PLA_DENSITY / 1000.0
    spring_m = spring_mass()
    m_eff = mic_mass + piston_mass + spring_m / 3
    v = math.sqrt(2 * 0.85 * energy / m_eff)
    return {
        "spring_k_N_m": round(k, 1),
        "spring_mass_g": round(spring_m * 1000, 1),
        "energy_J": round(energy, 3),
        "mic_mass_g": round(mic_mass * 1000, 1),
        "v_m_s": round(v, 2),
        "apex_cm": round(v * v / (2 * 9.81) * 100),
    }


def main() -> None:
    out_dir = Path("stl")
    out_dir.mkdir(exist_ok=True)
    report = []
    vols = {}
    for name, shape in parts().items():
        if not shape.isValid():
            raise SystemExit(f"{name}: invalid solid")
        bb = shape.BoundingBox()
        vol = shape.Volume()
        vols[name] = vol
        report.append(
            {
                "name": name,
                "bbox": [
                    [round(bb.xmin, 2), round(bb.ymin, 2), round(bb.zmin, 2)],
                    [round(bb.xmax, 2), round(bb.ymax, 2), round(bb.zmax, 2)],
                ],
                "size": [round(bb.xlen, 1), round(bb.ylen, 1), round(bb.zlen, 1)],
                "volume_cm3": round(vol / 1000.0),
                "solids": len(shape.Solids()),
            }
        )
        cq.exporters.export(shape, str(out_dir / f"{name}.stl"), tolerance=0.05, angularTolerance=0.2)
        print(f"{name:14s} {bb.xlen:6.1f}×{bb.ylen:6.1f}×{bb.zlen:6.1f} mm  {vol / 1000:6.0f} cm³  solids={len(shape.Solids())}")
    (out_dir / "report.json").write_text(json.dumps(report, indent=1))
    mic_vol = (vols["mic_a"] + vols["mic_b"]) / 1000.0
    est = launch_estimate(mic_vol, vols["piston"] / 1000.0)
    (out_dir / "launch.json").write_text(json.dumps({"mic_volume_cm3": round(mic_vol), **est}, indent=1))
    print("mic:", est)


if __name__ == "__main__":
    main()
