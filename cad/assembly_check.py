# /// script
# requires-python = ">=3.12"
# dependencies = ["cadquery"]
# ///
"""Assembly interference check for the FlyMic v3 model."""
import sys

sys.path.insert(0, "cad")
import cadquery as cq  # noqa: E402
import flymic as F  # noqa: E402


def moved(shape, dx=0, dy=0, dz=0):
    return shape.translate(cq.Vector(dx, dy, dz))


def vol(s):
    try:
        return s.Volume()
    except Exception:
        return -1


def check(name, a, b):
    inter = a.intersect(b)
    v = vol(inter)
    flag = "OK" if v < 1 else "COLLIDE"
    extra = ""
    if v >= 1:
        bb = inter.BoundingBox()
        extra = f" bbox=({bb.xmin:.1f},{bb.ymin:.1f},{bb.zmin:.1f})-({bb.xmax:.1f},{bb.ymax:.1f},{bb.zmax:.1f})"
    print(f"{flag:8s} {name:42s} {v:8.1f} mm³{extra}")


base = F.base_half("a").fuse(F.base_half("b")).clean()
floor = F.floor_plate()
piston = F.piston()
sear = F.sear()
button = F.button()
mic = F.mic_half("a").fuse(F.mic_half("b")).clean()

check("floor plate ∩ base", floor, base)
check("piston armed (z+62) ∩ base", moved(piston, 0, 0, 62), base)
check("sear rest ∩ base", sear, base)
check("button rest (x+44, z+109) ∩ base", moved(button, 44, 0, 109), base)
check("mic armed (z+77) ∩ base", moved(mic, 0, 0, 77), base)
check("mic in guide (z+118) ∩ base", moved(mic, 0, 0, 118), base)
check("mic armed ∩ piston armed", moved(mic, 0, 0, 77), moved(piston, 0, 0, 62))
check("mic armed ∩ sear rest (tooth in groove)", moved(mic, 0, 0, 77), sear)

# sear rotated (release) must clear the chamber radius R21
for deg in (20, 25):
    rot = sear.rotate(cq.Vector(F.SEAR_PIVOT[0], 0, F.SEAR_PIVOT[1]), cq.Vector(F.SEAR_PIVOT[0], 1, F.SEAR_PIVOT[1]), -deg)
    bb = rot.BoundingBox()
    print(
        f"sear rotated {deg}°: xmin={bb.xmin:.1f} zmin={bb.zmin:.1f} (release needs xmin > 21.4), "
        f"∩ base = {vol(rot.intersect(base)):.1f} mm³, ∩ piston armed = {vol(rot.intersect(moved(piston, 0, 0, 62))):.1f} mm³"
    )

# button pressed 3.2 mm must not pass through the boss face
pressed = moved(button, 44 - 3.2, 0, 109)
check("button pressed 3.2 mm ∩ base", pressed, base)

# nozzle: base halves must not overlap each other
check("base_a ∩ base_b", F.base_half("a"), F.base_half("b"))
check("mic_a ∩ mic_b", F.mic_half("a"), F.mic_half("b"))
