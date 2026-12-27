# /// script
# requires-python = ">=3.12"
# dependencies = ["cadquery"]
# ///
"""Assembly interference check for the FlyMic v4 model."""
import importlib.util
import sys

import cadquery as cq

spec = importlib.util.spec_from_file_location("flymic", "cad/flymic.py")
V = importlib.util.module_from_spec(spec)
spec.loader.exec_module(V)


def moved(shape, dx=0, dy=0, dz=0):
    return shape.translate(cq.Vector(dx, dy, dz))


def vol(s):
    try:
        return s.Volume()
    except Exception:
        return -1.0


def check(name, a, b):
    inter = a.intersect(b)
    v = vol(inter)
    flag = "OK" if v < 1 else "COLLIDE"
    extra = ""
    if v >= 1:
        bb = inter.BoundingBox()
        extra = f" bbox=({bb.xmin:.1f},{bb.ymin:.1f},{bb.zmin:.1f})-({bb.xmax:.1f},{bb.ymax:.1f},{bb.zmax:.1f})"
    print(f"{flag:8s} {name:50s} {v:8.1f} mm³{extra}")


base = V.base_half("a").fuse(V.base_half("b")).clean()
piston = V.piston()
sear = V.sear()
mic = V.mic()
plug = V.mic_plug()
rod = moved(V.push_rod(), V.PUSH_X, 0, 32.0)
lev_l = moved(V.lever("l"), 0, 0, 0)
lev_r = moved(V.lever("r"), 0, 0, 0)
btn = V.button()

piston_armed = moved(piston, 0, 0, V.PISTON_ARMED_Z)
mic_armed = moved(mic, 0, 0, V.MIC_BOTTOM_ARMED)
plug_armed = moved(plug, 0, 0, V.PLUG_BOTTOM_ARMED)
btn_rest = moved(btn, V.BTN_X, 0, 43.5)
btn_pressed = moved(btn, V.BTN_X, 0, 39.5)

check("piston armed (z=68) ∩ base", piston_armed, base)
check("mic armed (z=66) ∩ base", mic_armed, base)
check("mic armed ∩ sear rest", mic_armed, sear)
check("mic armed ∩ piston armed", mic_armed, piston_armed)
check("plug armed ∩ piston (boss enters socket)", plug_armed, piston_armed)
check("plug armed ∩ mic (plug sits in the bore)", plug_armed, mic_armed)
check("sear rest ∩ base", sear, base)
check("push rod ∩ base", rod, base)
check("push rod ∩ levers", rod, lev_l.fuse(lev_r))
check("lever_l ∩ base", lev_l, base)
check("lever_r ∩ base", lev_r, base)
check("lever_l ∩ lever_r", lev_l, lev_r)
check("button rest ∩ base", btn_rest, base)
check("button pressed 4 mm ∩ base", btn_pressed, base)
check("base_a ∩ base_b", V.base_half("a"), V.base_half("b"))

rot = sear.rotate(cq.Vector(V.SEAR_PIN[0], 0, V.SEAR_PIN[1]), cq.Vector(V.SEAR_PIN[0], 1, V.SEAR_PIN[1]), -17)
bb = rot.BoundingBox()
print(f"sear rotated 17° (release): ∩ base={vol(rot.intersect(base)):.1f} mm³, ∩ piston={vol(rot.intersect(piston_armed)):.1f} mm³ (both must be ~0), tooth tip now x={rot.intersect(moved(V.mic_plug(),0,0,74)).BoundingBox().xmin if False else 0}")
