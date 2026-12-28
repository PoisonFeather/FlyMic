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
piston = mv(V.piston().fuse(V.platform().translate(cq.Vector(0, 0, V.PLAT_OFFSET))), V.PISTON_ARMED_Z)
latch = V.latch()
lev_l = V.lever("l")
lev_r = V.lever("r")
btn_l = mv(V.button(), V.LID_Z1, dx=-V.BTN_X)   # talpa capului pe fata de sus a capacului
btn_press = mv(V.button(), V.LID_Z1 - 4.0, dx=-V.BTN_X)

chk("piston armed ∩ base", piston, base)
chk("piston armed ∩ lid", piston, lid)
# pistonul trebuie sa poata intra de sus prin teava Ø40 pana in baie
# (pistonul se monteaza de jos: tija prin gaura Ø21 a capacului; talerul Ø36 nu mai trece prin capac)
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
# pârghie stângă: butonul la x=-62 → pin la (-2,27), contact la x=35
lx, lz = V.LEV_PIVOT_L
for ang, lbl in ((-4.25, "stânga (buton apăsat)"), (4.25, "stânga (liber)")):
    rl = rot_y(lev_l, lx, lz, ang)
    probe = rot_y(cq.Solid.makeBox(4, 4, 4, cq.Vector(33, 25, 40)), lx, lz, ang).BoundingBox()
    print(f"lever_l {lbl} {ang:+.1f}°: contact x=35 z={probe.zmin:.2f} (rest 40.0), ∩ latch={v(rl.intersect(latch)):.0f}")
# pârghie dreaptă: butonul la x=62 → pin la (45.8,27), contact la x=35
rx, rz = V.LEV_PIVOT_R
for ang, lbl in ((15.3, "dreapta (buton apăsat)"), (-15.3, "dreapta (liber)")):
    rr = rot_y(lev_r, rx, rz, ang)
    probe = rot_y(cq.Solid.makeBox(4, 4, 4, cq.Vector(33, -25, 40)), rx, rz, ang).BoundingBox()
    print(f"lever_r {lbl} {ang:+.1f}°: contact x=35 z={probe.zmin:.2f} (rest 40.0), ∩ latch={v(rr.intersect(latch)):.0f}")
chk("lever_r ∩ base", lev_r, base)
chk("lever_r ∩ lid", lev_r, lid)
chk("lever_r ∩ latch", lev_r, latch)
chk("lever_r ∩ piston", lev_r, piston)
chk("lever_r ∩ lever_l", lev_r, lev_l)

# microfonul armat: tija intră în țeava piedestalului și stă pe platformă (z=66)
mic = mv(V.mic(), V.MIC_ARMED_Z)
print(f"captiv: taler Ø{2*V.PLATE_R:.0f} > gaura capac Ø{2*V.STEM_HOLE_R:.0f}; la z=52 talerul dă în capac {v(mv(V.piston().fuse(V.platform().translate(cq.Vector(0,0,V.PLAT_OFFSET))), 52.0).intersect(lid)):.0f} mm³ → nu poate ieși")
# talerul nu ajunge la capătul geometric al cursei (22 mm): filetele R5 de la stâlpii zăvorului
# din capac îl opresc înainte — căutăm primul z fără contact
z_stop = V.PISTON_ARMED_Z + V.TRAVEL
while z_stop > V.PISTON_ARMED_Z and v(mv(V.piston(), z_stop).intersect(lid)) > 0:
    z_stop -= 0.1
print(f"contact taler-capac la z={z_stop:.1f} → cursă utilă {z_stop - V.PISTON_ARMED_Z:.1f} mm (geometric {V.TRAVEL:.0f})")
chk(f"piston eliberat (z={z_stop:.1f}) ∩ lid", mv(V.piston(), z_stop), lid)
chk("cârlige elastic (capac) ∩ base", lid, base)
chk("mic armat ∩ base", mic, base)
chk("mic armat ∩ lid (tija in teava Ø40)", mic, lid)
chk("mic armat ∩ piston (pe platforma)", mic, piston)
chk("mic armat ∩ latch", mic, latch)
chk("mic armat ∩ parghii", mic, lev_l.fuse(lev_r))
mic_up = mv(V.mic(), V.MIC_ARMED_Z + V.TRAVEL)
chk("mic eliberat (z=100) ∩ lid", mic_up, lid)
