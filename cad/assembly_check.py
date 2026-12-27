# /// script
# requires-python = ">=3.12"
# dependencies = ["cadquery"]
# /// Assembly check for the FlyMic v5 (open-bay, two-shell) design.
import importlib.util

import cadquery as cq

spec = importlib.util.spec_from_file_location("flymic", "cad/flymic.py")
V = importlib.util.module_from_spec(spec)
spec.loader.exec_module(V)


def mv(s, dz=0.0, dy=0.0, dx=0.0):
    return s.translate(cq.Vector(dx, dy, dz))


def v(s):
    try:
        return s.Volume()
    except Exception:
        return -1.0


def chk(name, a, b):
    i = a.intersect(b)
    vol = v(i)
    extra = ""
    if vol >= 1:
        bb = i.BoundingBox()
        extra = f" bbox=({bb.xmin:.1f},{bb.ymin:.1f},{bb.zmin:.1f})-({bb.xmax:.1f},{bb.ymax:.1f},{bb.zmax:.1f})"
    print(f"{'OK' if vol < 1 else 'COLLIDE':8s} {name:46s} {vol:8.1f} mm³{extra}")


def rot_y(shape, cx, cz, deg):
    return shape.rotate(cq.Vector(cx, 0, cz), cq.Vector(cx, 1, cz), deg)


base = V.base()
lid = V.lid()
piston = mv(V.piston(), V.PISTON_ARMED_Z)
latch = V.latch()
lev_l = V.lever("l")
lev_r = V.lever("r")
btn_l = mv(V.button(), V.LID_Z0, dx=-V.BTN_X)
btn_press = mv(V.button(), V.LID_Z0 - 4.0, dx=-V.BTN_X)

chk("piston armed ∩ base", piston, base)
chk("piston armed ∩ lid", piston, lid)
chk("latch ∩ base", latch, base)
chk("latch ∩ piston (tooth in groove)", latch, piston)
chk("latch ∩ lid", latch, lid)
chk("lever_l ∩ base", lev_l, base)
chk("lever_r ∩ base", lev_r, base)
chk("lever_l ∩ piston", lev_l, piston)
chk("lever_l ∩ latch (touch at pad)", lev_l, latch)
chk("lever_l ∩ lever_r", lev_l, lev_r)
chk("lever_l ∩ lid", lev_l, lid)
chk("button rest ∩ base", btn_l, base)
chk("button rest ∩ lid", btn_l, lid)
chk("button rest ∩ lever_l", btn_l, lev_l)

# mișcări
px, pz = V.SEAR_PIN
rot = rot_y(latch, px, pz, -12.2)
bb = rot.BoundingBox()
print(f"latch rotit -12.2°: xmin={bb.xmin:.1f} (trebuie > 18.0 = eliberat), ∩ base={v(rot.intersect(base)):.1f}, ∩ piston={v(rot.intersect(piston)):.1f}")
# pârghia: butonul apasă la x=-62 → capătul din x=38 urcă
lx, lz = V.LEV_PIVOT
for ang in (2.0, -2.0):
    rl = rot_y(lev_l, lx, lz, ang)
    bbl = rl.BoundingBox()
    print(f"lever_l rotit {ang:+.1f}°: zmax capăt x>30 = {bbl.zmax:.2f} (rest 30.0), zmin = {bbl.zmin:.2f}")
