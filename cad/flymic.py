# /// script
# requires-python = ">=3.12"
# dependencies = ["cadquery"]
# ///
"""FlyMic v4 — puck-shaped launcher with top buttons (like the Hitster base).

Layout: a low rounded-rectangle puck (200x130x46) with two big round buttons on the top plate,
a short pedestal (Ø48x60) in the middle that the microphone slides over, and the spring launcher
inside the pedestal. The latch (sear) holds the PISTON; the buttons push two rocking levers that
lift a small vertical rod which trips the sear tail.

All dimensions in millimetres. Z is up, the puck sits on z=0.
Run: bash scripts/cad.sh
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import cadquery as cq

# ----------------------------------------------------------------------------
# Parameters
# ----------------------------------------------------------------------------

# Puck base
PUCK_W = 200.0
PUCK_D = 130.0
PUCK_H = 46.0
PUCK_R = 42.0
PUCK_WALL = 6.0
PLATE_T = 4.0            # top plate thickness (z 42..46)
LED_Z0, LED_Z1, LED_D = 14.0, 26.0, 2.5

# Buttons (two, on top)
BTN_X = 62.0
BTN_CAP_R = 25.0
BTN_CAP_H = 8.5
BTN_STEM_R = 5.0
BTN_STEM_LEN = 11.0

# Pedestal (mic dock + mechanism housing)
PED_R = 24.0
PED_Z0 = PUCK_H
PED_Z1 = 106.0
CHAMBER_R = 17.0
CHAMBER_Z0 = 48.0                # chamber floor (spring seat at 45.5..48)
CHAMBER_Z1 = 98.0                # piston stop ring starts here
SEAT_R = 15.8
SEAT_D = 2.5

# Mic
MIC_R = 27.0
MIC_CAP_R = 27.8
MIC_LEN = 175.0
MIC_WALL = 2.2
MIC_BORE_R = 24.8
MIC_CAP_Z0 = 100.0
MIC_CAP_DOME_H = 15.0

# Mic plug (inserted in the mic bottom; the piston pushes it)
PLUG_R = 24.6
PLUG_T = 5.0
PLUG_Z_IN_MIC = 8.0              # plug bottom, in mic-local z
PLUG_SOCKET_R = 9.6
PLUG_SOCKET_H = 3.6

# Piston (inside the pedestal chamber)
PISTON_R = 16.6
PISTON_T = 6.0
PISTON_GROOVE_R = 14.6
PISTON_GROOVE_Z0, PISTON_GROOVE_Z1 = 1.6, 5.0
PISTON_BOSS_R = 9.0
PISTON_BOSS_H = 3.0

# Sear (latch, flat part in the x-z plane)
SEAR_T = 7.0
SEAR_PIN = (18.5, 80.2)
SEAR_PIN_R = 2.05
SEAR_TOOTH = (15.0, 19.6, 69.0, 73.0)     # x0, x1, z0, z1 (engages the piston groove)
SEAR_TAIL = (17.6, 21.0, 74.0, 79.0)
SEAR_LINK = (16.6, 21.0, 74.0, 84.0)      # body around the pivot
SEAR_TONGUE = (0.9, 4.0, 5.5)             # flexure: thickness, width(y), length
SLOT = (13.8, 23.0, 3.6, 62.0, 84.6)      # x0, x1, half-y, z0, z1

# Push rod (vertical, lifted by the levers)
PUSH_X = 20.4
ROD_R = 2.1
ROD_LEN = 39.0                    # from the head top to the rod top
ROD_HEAD_R = 3.6
ROD_HEAD_T = 3.5
ROD_CHANNEL_R = 2.5              # hole through the plate / pedestal wall

# Rocking levers under the plate
LEV_Z0, LEV_Z1 = 27.0, 32.0
LEV_PIVOT_X_L = 6.75               # left lever pivot (between button -62 and tip 20.5)
LEV_PIVOT_X_R = 28.4              # right lever pivot
LEV_PIVOT_Z = 29.5
LEV_PEG_R = 1.6
LEV_TIP_X = 24.0
LEV_OUTER_X = 68.0

# Assembly positions
PISTON_ARMED_Z = 68.0             # piston bottom when armed
PLUG_BOTTOM_ARMED = PISTON_ARMED_Z + PISTON_T          # 74
MIC_BOTTOM_ARMED = PLUG_BOTTOM_ARMED - PLUG_Z_IN_MIC   # 66

# Spring (OD 31, wire 2.2, 6 coils, free 46, armed 20)
SPRING = {"od": 31.0, "wire": 2.2, "coils": 6.0, "free": 46.0, "armed": 20.0}
SPRING_G = 79.3e9
PLA = 1.24


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------

def cyl(radius, height, base=(0, 0, 0), direction=(0, 0, 1)):
    return cq.Solid.makeCylinder(radius, height, cq.Vector(*base), cq.Vector(*direction))


def box(x0, x1, y0, y1, z0, z1):
    return cq.Solid.makeBox(x1 - x0, y1 - y0, z1 - z0, cq.Vector(x0, y0, z0))


def rrect(w, d, r, z0, z1):
    """Rounded rectangle prism."""
    s = cq.Workplane("XY").workplane(offset=z0).rect(w, d).extrude(z1 - z0)
    return s.edges("|Z").fillet(r).val()


def add_arc_chain(pts, arcs, r_fn, zs):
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


def revolve_xz(pts, arcs=None):
    wp = cq.Workplane("XZ").moveTo(*pts[0])
    arcs = arcs or {}
    i = 1
    while i < len(pts):
        if (i - 1) in arcs:
            mid, end = arcs[i - 1]
            try:
                wp = wp.threePointArc(mid, end)
            except Exception:
                wp = wp.lineTo(*end)
            i += 1
            continue
        wp = wp.lineTo(*pts[i])
        i += 1
    return wp.close().revolve(360, (0, 0, 0), (0, 1, 0)).val()


# ----------------------------------------------------------------------------
# Puck base (built whole, split later)
# ----------------------------------------------------------------------------

def lever_rib_ys(px: float):
    """Y ranges of the ribs that carry each lever's pivot pegs."""
    if px == LEV_PIVOT_X_L:
        # left lever occupies y -10..-4 (pegs stick out to -12 and -2)
        return ((-14.0, -12.0), (-2.0, 0.0))
    # right lever occupies y 4..10 (pegs to 2 and 12)
    return ((0.0, 2.0), (12.0, 14.0))


def puck_solid() -> cq.Solid:
    body = rrect(PUCK_W, PUCK_D, PUCK_R, 0.0, PUCK_H)
    inner = rrect(PUCK_W - 2 * PUCK_WALL, PUCK_D - 2 * PUCK_WALL, PUCK_R - PUCK_WALL, -1.0, PUCK_H - PLATE_T)
    body = body.cut(inner)
    ring = rrect(PUCK_W + 2, PUCK_D + 2, PUCK_R + 1, LED_Z0, LED_Z1).cut(
        rrect(PUCK_W - 2 * LED_D, PUCK_D - 2 * LED_D, PUCK_R - LED_D, LED_Z0, LED_Z1)
    )
    body = body.cut(ring)
    for sx in (-1, 1):
        body = body.cut(cyl(BTN_CAP_R + 0.3, 8.0, base=(sx * BTN_X, 0, PUCK_H - PLATE_T - 1)))
    ped = cyl(PED_R, PED_Z1 - PED_Z0, base=(0, 0, PED_Z0))
    ped = cq.Workplane(obj=ped).faces(">Z").edges().chamfer(1.5).val()
    body = body.fuse(ped)
    body = body.cut(cyl(CHAMBER_R, CHAMBER_Z1 - CHAMBER_Z0, base=(0, 0, CHAMBER_Z0)))
    body = body.cut(cyl(SEAT_R, SEAT_D + 1, base=(0, 0, CHAMBER_Z0 - SEAT_D)))
    sx0, sx1, sy, sz0, sz1 = SLOT
    body = body.cut(box(sx0, sx1, -sy, sy, sz0, sz1))
    body = body.cut(cyl(SEAR_PIN_R + 0.1, 2 * PED_R + 2, base=(SEAR_PIN[0], -PED_R - 1, SEAR_PIN[1]), direction=(0, 1, 0)))
    body = body.cut(cyl(ROD_CHANNEL_R, 48.0, base=(PUSH_X, 0, 38.0)))
    for px in (LEV_PIVOT_X_L, LEV_PIVOT_X_R):
        for (y0, y1) in lever_rib_ys(px):
            rib = box(px - 3.0, px + 3.0, y0, y1, LEV_Z0 - 4.0, PUCK_H - PLATE_T + 0.5)
            body = body.fuse(rib)
            body = body.cut(cyl(LEV_PEG_R + 0.15, y1 - y0 + 2, base=(px, y0 - 1.0, LEV_PIVOT_Z), direction=(0, 1, 0)))
    return body.clean()


def base_half(side: str) -> cq.Shape:
    solid = puck_solid()
    cutter = box(-200, 200, 0, 200, -5, 200) if side == "a" else box(-200, 200, -200, 0, -5, 200)
    half = solid.intersect(cutter)
    if side == "a":
        for x in (-95.5, 95.5):
            for z in (15.0, 35.0):
                half = half.fuse(cyl(1.6, 5.5, base=(x, 0.5, z), direction=(0, -1, 0)))
    else:
        for x in (-95.5, 95.5):
            for z in (15.0, 35.0):
                half = half.cut(cyl(1.75, 6.8, base=(x, 0.6, z), direction=(0, -1, 0)))
    return half.clean()


# ----------------------------------------------------------------------------
# Moving parts
# ----------------------------------------------------------------------------

def mic() -> cq.Shape:
    """Hollow microphone (open bottom, closed capsule dome), 175 mm tall."""
    R = MIC_R
    pts = [
        (0, 0),
        (R - 1.2, 0),
        (R, 1.4),
        (R, MIC_CAP_Z0),
        (MIC_CAP_R, MIC_CAP_Z0 + 1.0),
        (MIC_CAP_R, MIC_LEN - MIC_CAP_DOME_H),
    ]
    arcs = {1: ((R - 0.5, 0.25), (R, 1.4))}

    def dome(z):
        t = (z - (MIC_LEN - MIC_CAP_DOME_H)) / MIC_CAP_DOME_H
        if t >= 1.0:
            return 0.0
        return MIC_CAP_R * math.sqrt(max(0.0, 1.0 - t * t))

    zc = MIC_LEN - MIC_CAP_DOME_H
    add_arc_chain(pts, arcs, dome, [zc, zc + 4.0, zc + 8.0, zc + 11.5, zc + 13.6, MIC_LEN])
    outer = revolve_xz(pts, arcs)
    # inner cavity: straight bore up to the dome start, then a scaled dome.
    # NOTE: the cutting solid must not end in a degenerate apex point (OCCT boolean returns null),
    # so the dome ends at r=2 and closes with a short cone to the axis.
    ip = [(0, -1.0), (MIC_BORE_R, -1.0), (MIC_BORE_R, zc)]
    iarc = {}
    t_dome = 13.0

    def idome(z):
        t = (z - zc) / t_dome
        if t >= 0.995:
            return 2.0
        return MIC_BORE_R * math.sqrt(max(0.0, 1.0 - t * t))

    add_arc_chain(ip, iarc, idome, [zc, zc + 4.0, zc + 8.0, zc + 11.0, zc + 12.5, zc + t_dome])
    ip.append((0.0, zc + t_dome + 0.6))
    inner = revolve_xz(ip, iarc)
    solid = outer.cut(inner)
    for zc2 in (118.0, 130.0, 142.0):
        ring = cyl(MIC_CAP_R + 1, 2.2, base=(0, 0, zc2 - 1.1)).cut(cyl(MIC_CAP_R - 0.7, 2.2, base=(0, 0, zc2 - 1.1)))
        solid = solid.cut(ring)
    return solid.clean()


def mic_plug() -> cq.Shape:
    disc = cyl(PLUG_R, PLUG_T)
    socket = cyl(PLUG_SOCKET_R, PLUG_SOCKET_H + 1, base=(0, 0, -1.0))
    body = disc.cut(socket)
    return cq.Workplane(obj=body).faces(">Z").edges().chamfer(0.8).val()


def piston() -> cq.Shape:
    body = cyl(PISTON_R, PISTON_T)
    groove = cyl(PISTON_R + 1, PISTON_GROOVE_Z1 - PISTON_GROOVE_Z0, base=(0, 0, PISTON_GROOVE_Z0)).cut(
        cyl(PISTON_GROOVE_R, PISTON_GROOVE_Z1 - PISTON_GROOVE_Z0, base=(0, 0, PISTON_GROOVE_Z0))
    )
    body = body.cut(groove)
    boss = cyl(PISTON_BOSS_R, PISTON_BOSS_H, base=(0, 0, PISTON_T - 0.5))
    body = body.fuse(boss)
    body = cq.Workplane(obj=body).faces(">Z").edges().chamfer(0.6).val()
    body = cq.Workplane(obj=body).faces("<Z").edges().chamfer(0.9).val()
    return body.clean()


def sear() -> cq.Shape:
    px, pz = SEAR_PIN
    h = SEAR_T / 2.0
    tx0, tx1, tz0, tz1 = SEAR_TOOTH
    y0, y1, z0, z1 = SEAR_TAIL
    lx0, lx1, lz0, lz1 = SEAR_LINK
    parts = [
        box(tx0, tx1, -h, h, tz0, tz1),
        box(16.8, tx1, -h, h, tz1 - 2.0, lz0 + 1.0),   # bridge tooth -> link (clear of the piston R16.6)
        box(y0, y1, -h, h, z0, z1),
        box(lx0, lx1, -h, h, lz0, lz1),
        cyl(4.0, SEAR_T, base=(px, -h, pz), direction=(0, 1, 0)),
    ]
    body = parts[0]
    for p in parts[1:]:
        body = body.fuse(p)
    t_th, t_w, t_len = SEAR_TONGUE
    body = body.fuse(box(y1 - t_th, y1, -t_w / 2, t_w / 2, z1 - 0.5, z1 + t_len))
    body = body.cut(cyl(SEAR_PIN_R, SEAR_T + 4, base=(px, -h - 2, pz), direction=(0, 1, 0)))
    return body.clean()


def push_rod() -> cq.Shape:
    head = cyl(ROD_HEAD_R, ROD_HEAD_T)
    stem = cyl(ROD_R, ROD_LEN, base=(0, 0, ROD_HEAD_T - 0.5))
    return head.fuse(stem).clean()


def lever(side: str) -> cq.Shape:
    px = LEV_PIVOT_X_L if side == "l" else LEV_PIVOT_X_R
    if side == "l":
        y0, y1 = -10.0, -4.0
        x0, x1 = -LEV_OUTER_X, LEV_TIP_X
    else:
        y0, y1 = 4.0, 10.0
        x0, x1 = LEV_TIP_X - 7.0, LEV_OUTER_X
    body = box(x0, x1, y0, y1, LEV_Z0, LEV_Z1)
    body = body.fuse(cyl(LEV_PEG_R, 2.2, base=(px, y0 - 2.2, LEV_PIVOT_Z), direction=(0, 1, 0)))
    body = body.fuse(cyl(LEV_PEG_R, 2.2, base=(px, y1, LEV_PIVOT_Z), direction=(0, 1, 0)))
    return cq.Workplane(obj=body).edges("|Y").fillet(0.8).val()


def spring() -> cq.Shape:
    """Arcul elicoidal, desenat la lungimea armata (20 mm): OD 31, sarma 2.2, 6 spire."""
    d = SPRING["wire"]
    rm = (SPRING["od"] - d) / 2.0
    h = SPRING["armed"] - d
    pitch = h / SPRING["coils"]
    helix = cq.Wire.makeHelix(pitch=pitch, height=h, radius=rm)
    circle = cq.Workplane("XZ").center(rm, 0).circle(d / 2.0).wire().val() if False else None
    # section perpendicular to the helix start (helix starts at (rm,0,0) going +Z)
    prof = cq.Workplane("XY").workplane(offset=0).center(rm, 0).circle(d / 2.0).wire().val()
    # rotate the profile so it is normal to the start tangent (+Z) -> put it in the XZ plane
    prof = prof.rotate(cq.Vector(rm, 0, 0), cq.Vector(rm + 1, 0, 0), 90)
    body = cq.Solid.sweep(prof, [], helix, makeSolid=True)
    return body.clean()


def button() -> cq.Shape:
    cap = cyl(BTN_CAP_R, BTN_CAP_H - 1.5)
    stem = cyl(BTN_STEM_R, BTN_STEM_LEN, base=(0, 0, -BTN_STEM_LEN + 0.5))
    body = cap.fuse(stem)
    body = cq.Workplane(obj=body).faces(">Z").edges().chamfer(1.4).val()
    return body.clean()


# ----------------------------------------------------------------------------
# Assembly + metrics
# ----------------------------------------------------------------------------

def parts() -> dict[str, cq.Shape]:
    return {
        "base_a": base_half("a"),
        "base_b": base_half("b"),
        "button": button(),
        "lever_l": lever("l"),
        "lever_r": lever("r"),
        "push_rod": push_rod(),
        "sear": sear(),
        "piston": piston(),
        "mic": mic(),
        "mic_plug": mic_plug(),
        "spring": spring(),
    }


def spring_rate() -> float:
    d = SPRING["wire"] / 1000.0
    dm = (SPRING["od"] - SPRING["wire"]) / 1000.0
    return SPRING_G * d**4 / (8 * dm**3 * SPRING["coils"])


def launch_estimate(mic_vol_cm3: float, plug_vol_cm3: float, piston_vol_cm3: float) -> dict:
    k = spring_rate()
    s1 = (SPRING["free"] - SPRING["armed"]) / 1000.0
    energy = 0.5 * k * s1 * s1
    mic_mass = (mic_vol_cm3 + plug_vol_cm3) * PLA / 1000.0
    piston_mass = piston_vol_cm3 * PLA / 1000.0
    wire_len = math.pi * (SPRING["od"] - SPRING["wire"]) / 1000.0 * SPRING["coils"]
    spring_m = wire_len * math.pi * (SPRING["wire"] / 2000.0) ** 2 * 7850.0
    m_eff = mic_mass + piston_mass + spring_m / 3
    v = math.sqrt(2 * 0.85 * energy / m_eff)
    return {
        "spring_k_N_m": round(k, 1),
        "spring_force_armed_N": round(k * s1, 1),
        "energy_J": round(energy, 3),
        "mic_mass_g": round(mic_mass * 1000, 1),
        "v_m_s": round(v, 2),
        "apex_cm": round(v * v / (2 * 9.81) * 100),
    }


def main() -> None:
    out = Path("stl")
    out.mkdir(exist_ok=True)
    report = []
    vols = {}
    for name, shape in parts().items():
        if not shape.isValid():
            raise SystemExit(f"{name}: invalid solid")
        bb = shape.BoundingBox()
        v = shape.Volume()
        vols[name] = v
        report.append(
            {
                "name": name,
                "bbox": [
                    [round(bb.xmin, 2), round(bb.ymin, 2), round(bb.zmin, 2)],
                    [round(bb.xmax, 2), round(bb.ymax, 2), round(bb.zmax, 2)],
                ],
                "size": [round(bb.xlen, 1), round(bb.ylen, 1), round(bb.zlen, 1)],
                "volume_cm3": round(v / 1000),
                "solids": len(shape.Solids()),
            }
        )
        cq.exporters.export(shape, str(out / f"{name}.stl"), tolerance=0.05, angularTolerance=0.2)
        print(f"{name:11s} {bb.xlen:6.1f}×{bb.ylen:6.1f}×{bb.zlen:6.1f}  {v / 1000:6.0f} cm³  solids={len(shape.Solids())}")
    (out / "report.json").write_text(json.dumps(report, indent=1))
    est = launch_estimate(vols["mic"] / 1000, vols["mic_plug"] / 1000, vols["piston"] / 1000)
    (out / "launch.json").write_text(json.dumps(est, indent=1))
    print("launch:", est)


if __name__ == "__main__":
    main()
