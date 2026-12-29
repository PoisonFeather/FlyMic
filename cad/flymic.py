# /// script
# requires-python = ">=3.12"
# dependencies = ["cadquery"]
# ///
"""FlyMic v5 — mecanică simplă, printabilă 3D, asamblabilă din mână.

Semifabricate (bază + capac) cu o „baie" deschisă în bază:
  - `base`  = puck 200x130x46, gol pe interior, cu baie deschisă SUS (fără bolturi care
              să traverseze capacul). În baie stau: arcul (pe un scaun), pistonul, zăvorul
              pe 2 stâlpi, 2 pârghii pe câte 2 stâlpi, 4 stâlpi de șurub.
  - `lid`   = capac 200x130x4 + piedestal Ø48x34 (teacă Ø40 în care culisează platforma
              pistonului) + găurile butoanelor Ø50.6. Se pune de sus, se strânge cu 4 șuruburi M3.
  - `piston`= taler Ø36x8 cu canal R16 (z 16..20), tijă Ø20x39, platformă Ø39x5. Cursă 18 mm.
  - `latch` = zăvor plat în plan X-Z: dinte x 16.2..19.2 / z 16..20, pin Ø4 la (21.5, 33),
              pad α de 54 mm lat la x 30..40 / z 30..34 (apăsat de pârghii).
  - `lever_l/r` = pârghii plate (6 lat) pe pin Ø4 la x=-12, z=27; butonul apasă capătul din x=±62,
              capătul din x=38 ridică pad-ul zăvorului.
  - `pin` = 2x Ø3.9 (zăvor 22 mm, pârghii 16 mm).
  - `button`= Ø50x8.5 + tijă Ø10x16.
  - `mic`  = Ø54x175, fund plin de 4 mm (stă pe platformă), teacă Ø50 peste piedestal.
  - arc   = cumpărat: compresie OD 32, sârmă 2.2, 4 spire, liber 28 → armat 10 (cursă 18).
"""
from __future__ import annotations

import json
import math
import shutil
import zipfile
from pathlib import Path

import cadquery as cq

# ---- bază ----
PUCK_W, PUCK_D, PUCK_H, PUCK_R = 200.0, 130.0, 56.0, 42.0
WALL = 5.0
FLOOR = 4.0
POST_R = 5.0                        # stâlpi M3 Ø10
POST_FILLET = 10.0                  # filet la rădăcina stâlpilor (din Fusion)
LID_T = 6.0
LID_Z0 = PUCK_H                     # 56
LID_Z1 = PUCK_H + LID_T             # 62
SEAR_POST_FILLET = 5.0              # filet la rădăcina stâlpilor zăvorului
HOOK_FILLET = 7.5                   # filet la rădăcina cârligelor „T"

# ---- piedestal ----
PED_R = 24.0
PED_Z0 = LID_Z1                     # 62
PED_Z1 = 96.0
PED_BORE_R = 20.0
STEM_HOLE_R = 10.5                  # tijă Ø20 → gaură Ø21

# ---- butoane ----
BTN_X = 62.0
BTN_CAP_R = 25.0
BTN_CAP_H = 8.5
BTN_STEM_R = 5.0
BTN_STEM_LEN = 22.0
BTN_TOP_REST = LID_Z1 + 4.5         # capătul de sus al butonului în repaus (66.5)
BTN_RECESS = 4.0                    # buzunarul capului butonului în capac (z 58..62)
BTN_LIP_IN_R = 24.3                 # buza elastică de reținere (Ø48.6 < Ø50 = capul nu mai iese)
BTN_GUIDE_H = 8.0                   # gulerul de ghidaj al tijei sub capac
LEV_POST_T = 3.6                    # grosimea stâlpilor pârghiei (era 2.4)
LEV_POST_W = 6.0                    # lățimea stâlpilor (era 5.0)
LEV_POST_FILLET = 3.0
MIC_SLEEVE_R = 17.6                 # guler ghidaj microfon (joc total 1.2 mm, era 6)
MIC_SLEEVE_H = 6.0
BAND_HOOK_Z = 30.0                  # cârligele benzii elastice coborâte SUB planul pârghiilor (z 32..40)
BAND_HOOK_R = 3.5                   # tijă Ø7 de la capac la cârlig
BAND_HOOK_CLEAR = 3.0               # cât iese tija sub axul pinului
SPRING_FINGER_X = 35.1              # lamela care împinge zăvorul în canal
SPRING_FINGER_T = 0.8

# ---- piston (2 piese filetate: piston + platformă) ----
PLATE_R, PLATE_T = 18.0, 8.0        # taler
PLATE_GROOVE_R = 16.8
PLATE_GROOVE_Z0, PLATE_GROOVE_Z1 = 2.0, 6.0     # în coordonate locale talerului (0..8)
STEM_R = 10.0
STEM_LEN = 28.0                     # tija Ø20: 8..36
STEM_FILLET = 2.0                   # filet la rădăcina tije (din Fusion)
PLAT_R, PLAT_T = 19.5, 5.0
PISTON_ARMED_Z = 26.0               # taler 26..34, tijă 34..62, filet 62..73
TRAVEL = 22.0
# filetul nou, din Fusion: ≈ M12×1.75 (creastă Ø11.55, miez Ø9.84), 11 mm / ~6 spire
THREAD_Z0, THREAD_LEN, THREAD_R, THREAD_D, THREAD_PITCH = 36.0, 11.0, 4.65, 1.06, 1.75
BOSS_LEN = 10.0                     # butucul filetat al platformei (Ø24)
PLAT_FILLET = 2.0                   # filet R2 la îmbinarea butuc ↔ disc (din Fusion)
PLAT_OFFSET = THREAD_Z0 + BOSS_LEN  # 46 → platforma armată 72..77
PISTON_TOTAL = PLATE_T + STEM_LEN + THREAD_LEN   # 47

# ---- zăvor ----
SEAR_T = 5.8
SEAR_Y0, SEAR_Y1 = -2.8, 3.0        # 5.8 mm gros, 0.2 mm joc între stâlpi (din Fusion)
SEAR_GAP_HALF = 3.2                 # stâlpii din capac la ±3.2 (joc 6.4 − 5.8 = 0.6) ca zăvorul să basculeze liber
SEAR_PIN = (21.5, 38.0)
SEAR_PIN_R = 2.0
TOOTH = (17.0, 19.4, 28.6, 31.4)    # x0,x1,z0,z1 — 3 mm înălțime (0.6 joc sus/jos în canalul 28..32)
TOOTH_ARC = ((19.4, 28.6), (21.0, 29.8), (22.6, 31.4))   # racord R3 dinte → corp
TOOTH_LEAD = 0.7                     # teșitură de ghidare pe muchia de jos a dintelui
PAD = (30.0, 40.0, 40.0, 44.0, 30.0)  # x0,x1,z0,z1, half-y

# ---- pârghii ----
LEV_Z0, LEV_Z1 = 32.0, 40.0   # 8 mm grosime (rigid)
LEV_PIVOT_L = (-8.1, 36.0)   # intre butonul din stanga (-62) si pad-ul zavorului (35)
LEV_PIVOT_R = (47.0, 36.0)   # intre butonul din dreapta (62) si pad (35)
BEAM_Y = 27.0                       # axa grinzilor pârghiilor (y = ±27), în afara talerului R18
LEV_OUT = 68.0
LEV_TIP_X = 38.0
LEV_L_FILLET = 15.0                 # filet la colțul interior al pârghiei stângi (din Fusion)
LEV_L_PAD_R = 4.0                   # colțurile pad-ului stâng rotunjite
LEV_L_PAD_X0 = -48.0
LEV_R_PAD_X0 = 50.5                 # pad-ul drept 1 mm mai îngust (din Fusion)
LEV_R_BEAM_Y = -23.2                # marginea de sus a grinzii drepte
LEV_R_FILLET = 2.0

# ---- arcul ----
SPRING = {"od": 30.0, "wire": 2.5, "coils": 5.0, "free": 44.0, "armed": 22.0}   # arc OTEL (cumparat): d 2.5, OD 30, 3.5 spire, liber 32 -> armat 22
SPRING_G = 79.3e9       # otel arc 79.3 GPa (PETG ~1 GPa)
SPRING_G = 79.3e9
PLA = 1.24

# ---- microfon ----
MIC_R, MIC_CAP_R, MIC_LEN = 26.6, 33.5, 175.0
MIC_BORE_R = 25.0
MIC_STEM_R = 17.0        # tijă sub corp (intră în țeava piedestalului Ø40)
MIC_STEM_BORE_R = 15.0
MIC_STEM_LEN = 18.0      # cât intră în țeavă când e armat
MIC_ARMED_Z = PED_Z1 - MIC_STEM_LEN   # 78: corpul microfonului stă pe buza piedestalului
MIC_CAP_Z0, MIC_CAP_DOME_H = 100.0, 15.0
MIC_BOTTOM_T = 4.0


def cyl(radius, height, base=(0, 0, 0), direction=(0, 0, 1)):
    return cq.Solid.makeCylinder(radius, height, cq.Vector(*base), cq.Vector(*direction))


def box(x0, x1, y0, y1, z0, z1):
    return cq.Solid.makeBox(x1 - x0, y1 - y0, z1 - z0, cq.Vector(x0, y0, z0))


def rrect(w, d, r, z0, z1):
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
            arcs[idx - 1] = ((r_fn(zm), zm), (z + 0 * zm, r) if False else (r, z))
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


def _fillet_d(h: float, R: float) -> float:
    """Lățimea filetului (rază R) la înălțimea h deasupra planului: δ(h) = R − √(R² − (R−h)²)."""
    return R - math.sqrt(max(0.0, R * R - (R - h) ** 2))


def _fillet_heights(R: float, n: int = 14) -> list[float]:
    """Înălțimile secțiunilor pentru filet: mai dese lângă plan (δ crește nemărginit la h→0)."""
    return [R * (i / n) ** 2 for i in range(n + 1)]


def _post_fillet(poly: list[tuple[float, float]], root_z: float, R: float, sign: int = -1) -> cq.Shape:
    """Filet (rază R) la rădăcina unui stâlp poligonal: loft între contururile dilatate cu δ(h).
    `sign=-1` = filet sub plan (stâlpi care atârnă din capac), `+1` = deasupra (stâlpi pe podea).
    Include și miezul stâlpului (se fuzionează în corp)."""
    wires = []
    for h in _fillet_heights(R):
        d = _fillet_d(h, R)
        wp = cq.Workplane("XY").workplane(offset=root_z + sign * h).polyline(poly).close()
        wires.append(wp.offset2D(d).val() if d > 1e-6 else wp.val())
    return cq.Solid.makeLoft(wires, ruled=True)


def _stud_fillet(cx: float, cy: float, r0: float, root_z: float, R: float, sign: int = -1) -> cq.Shape:
    """Filet (rază R) la rădăcina unui știft cilindric de rază r0 (include miezul știftului)."""
    wires = []
    for h in _fillet_heights(R):
        wires.append(cq.Wire.makeCircle(r0 + _fillet_d(h, R), cq.Vector(cx, cy, root_z + sign * h), cq.Vector(0, 0, 1)))
    return cq.Solid.makeLoft(wires, ruled=True)


# ---------------------------------------------------------------- base
def base() -> cq.Shape:
    body = rrect(PUCK_W, PUCK_D, PUCK_R, 0.0, PUCK_H)
    bay = rrect(PUCK_W - 2 * WALL, PUCK_D - 2 * WALL, PUCK_R - WALL, FLOOR, PUCK_H + 1)
    body = body.cut(bay)
    # scaun arc
    body = body.cut(cyl(SPRING["od"] / 2 + 0.4, 2.0, base=(0, 0, FLOOR - 2.0)))
    # 4 stâlpi de șurub, cu filet R10 la rădăcină (din Fusion: nu mai crapă la strângere)
    for sx in (-80.0, 80.0):
        for sy in (-40.0, 40.0):
            body = body.fuse(cyl(POST_R, PUCK_H - FLOOR, base=(sx, sy, FLOOR)))
            body = body.fuse(_stud_fillet(sx, sy, POST_R, FLOOR, POST_FILLET, sign=+1))
    for sx in (-80.0, 80.0):
        for sy in (-40.0, 40.0):
            body = body.cut(cyl(1.5, 14, base=(sx, sy, PUCK_H - 12)))
    return body.clean()


# ---------------------------------------------------------------- lid
def lid() -> cq.Shape:
    body = rrect(PUCK_W, PUCK_D, PUCK_R, LID_Z0, LID_Z1)
    # piedestal + teacă
    body = body.fuse(cyl(PED_R, PED_Z1 - PED_Z0, base=(0, 0, PED_Z0)))
    body = body.cut(cyl(PED_BORE_R, PED_Z1 - LID_Z1 + 2, base=(0, 0, LID_Z1 - 1)))   # teava Ø40 doar deasupra capacului
    body = body.cut(cyl(STEM_HOLE_R, LID_T + 2, base=(0, 0, LID_Z0 - 1)))             # capac: doar gaura tijei Ø21 → talerul Ø36 se opreste aici
    # guler de ghidaj pentru tija microfonului: 2 inele Ø35.2 (sus și jos) → joc 1.2 mm în loc de 6
    for z0 in (PED_Z0, PED_Z1 - MIC_SLEEVE_H):
        body = body.fuse(cyl(PED_R, MIC_SLEEVE_H, base=(0, 0, z0)))
    for z0 in (PED_Z0, PED_Z1 - MIC_SLEEVE_H):
        body = body.cut(cyl(MIC_SLEEVE_R, MIC_SLEEVE_H, base=(0, 0, z0)))
    # butoane: buzunar pentru cap (4 mm) + gaură pentru tijă + guler de ghidaj + buze elastice de reținere
    for sx in (-1, 1):
        cx = sx * BTN_X
        body = body.cut(cyl(BTN_CAP_R + 0.3, BTN_RECESS + 1.0, base=(cx, 0, LID_Z1 - BTN_RECESS)))
        body = body.cut(cyl(BTN_STEM_R + 1.3, LID_T + 2, base=(cx, 0, LID_Z0 - 1)))
        # guler de ghidaj al tijei, sub capac
        body = body.fuse(cyl(BTN_STEM_R + 5.0, BTN_GUIDE_H, base=(cx, 0, LID_Z0 - BTN_GUIDE_H)))
        body = body.cut(cyl(BTN_STEM_R + 1.3, BTN_GUIDE_H + 2, base=(cx, 0, LID_Z0 - BTN_GUIDE_H - 1)))
        # buza de reținere: inel 24.3..26.0 la gura buzunarului, tăiat în 8 limbi elastice
        lip = cyl(BTN_CAP_R + 1.0, 1.2, base=(cx, 0, LID_Z1 - 1.2)).cut(cyl(BTN_LIP_IN_R, 1.2, base=(cx, 0, LID_Z1 - 1.2)))
        for ang in (0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5):
            slot = box(cx - 30, cx + 30, -0.7, 0.7, LID_Z1 - 1.3, LID_Z1 + 0.1).rotate(cq.Vector(cx, 0, 0), cq.Vector(cx, 0, 1), ang)
            lip = lip.cut(slot)
        body = body.fuse(lip)
    # stâlpi zăvor + pârghii, COBORÂȚI DIN CAPAC (scurți: ~20 mm, nu 35)
    px, pz = SEAR_PIN
    for y0, y1 in ((SEAR_GAP_HALF, SEAR_GAP_HALF + 5), (-SEAR_GAP_HALF - 5, -SEAR_GAP_HALF)):
        body = body.fuse(box(px - 3, px + 3, y0, y1, pz - 3, LID_Z0))
    lev_posts = []
    for (qx, sgn) in ((LEV_PIVOT_L[0], 1), (LEV_PIVOT_R[0], -1)):
        for (a, b) in ((sgn * BEAM_Y - 4.25 - LEV_POST_T, sgn * BEAM_Y - 4.25), (sgn * BEAM_Y + 4.25, sgn * BEAM_Y + 4.25 + LEV_POST_T)):
            y0, y1 = min(a, b), max(a, b)
            body = body.fuse(box(qx - LEV_POST_W / 2, qx + LEV_POST_W / 2, y0, y1, LEV_PIVOT_L[1] - 3, LID_Z0))
            lev_posts.append((qx, y0, y1))
    # filet la rădăcina stâlpilor pârghiilor (R3) — nu mai crapă la forfecare
    for (qx, y0, y1) in lev_posts:
        body = body.fuse(_post_fillet([(qx - LEV_POST_W / 2, y0), (qx + LEV_POST_W / 2, y0),
                                       (qx + LEV_POST_W / 2, y1), (qx - LEV_POST_W / 2, y1)], LID_Z0, LEV_POST_FILLET))
    # cârlige pentru banda elastică (varianta fără arc): 2 tije "T" pe dedesubtul capacului, la y = ±42
    for sy in (-1, 1):
        # cârligul benzii elastice e coborât la z=30 (sub pârghiile care stau la z 32..40):
        # banda merge orizontal pe sub leviere până în canalul talerului — nu mai intră în levier
        body = body.fuse(cyl(BAND_HOOK_R, LID_Z0 - (BAND_HOOK_Z - BAND_HOOK_CLEAR), base=(0, sy * 42.0, BAND_HOOK_Z - BAND_HOOK_CLEAR)))
        body = body.fuse(cyl(1.75, 16.0, base=(-8, sy * 42.0, BAND_HOOK_Z), direction=(1, 0, 0)))   # pin Ø3.5 pe X la z=30
    # (fără lamelă: ar bloca ridicarea pad-ului de către pârghie la apăsarea butonului; zăvorul se înțepe singur pe gravitație,
    #  pad-ul se sprijină pe pârghii iar dintele cade în canal — vezi SEAR_GAP_HALF 3.2 și dintele de 3 mm cu joc 0.6)
    # filete la rădăcina stâlpilor zăvorului (R5) și a cârligelor (R7.5) — din Fusion
    for cy0, cy1 in ((SEAR_GAP_HALF, SEAR_GAP_HALF + 5), (-SEAR_GAP_HALF - 5, -SEAR_GAP_HALF)):
        body = body.fuse(_post_fillet([(px - 3, cy0), (px + 3, cy0), (px + 3, cy1), (px - 3, cy1)],
                                      LID_Z0, SEAR_POST_FILLET))
    for sy in (-1, 1):
        body = body.fuse(_stud_fillet(0.0, sy * 42.0, BAND_HOOK_R, LID_Z0, HOOK_FILLET))
    # găurile pinilor
    body = body.cut(cyl(SEAR_PIN_R + 0.1, 24, base=(px, -12, pz), direction=(0, 1, 0)))
    for (qx, sgn) in ((LEV_PIVOT_L[0], 1), (LEV_PIVOT_R[0], -1)):
        body = body.cut(cyl(SEAR_PIN_R + 0.1, 22, base=(qx, sgn * BEAM_Y - 10, LEV_PIVOT_L[1]), direction=(0, 1, 0)))
    # găuri de șurub cu scaun
    for sx in (-80.0, 80.0):
        for sy in (-40.0, 40.0):
            body = body.cut(cyl(1.9, LID_T + 2, base=(sx, sy, LID_Z0 - 1)))
            body = body.cut(cyl(3.4, 2.2, base=(sx, sy, LID_Z1 - 2.2)))
    return body.clean()


# ---------------------------------------------------------------- piston
def _spiral(d: float, r: float, z0: float, z1: float, pitch: float = THREAD_PITCH) -> cq.Shape:
    """Filet rotund: cerc d/2 măturat pe o elice de rază r."""
    hel = cq.Wire.makeHelix(pitch=pitch, height=z1 - z0, radius=r)
    prof = cq.Workplane("XY").center(r, 0).circle(d / 2.0).wire().val()
    prof = prof.rotate(cq.Vector(r, 0, 0), cq.Vector(r + 1, 0, 0), 90)
    return cq.Solid.sweep(prof, [], hel, makeSolid=True).translate(cq.Vector(0, 0, z0))


def _ring_fillet(r0: float, z0: float, r_fillet: float) -> cq.Shape:
    """Filet toroidal (rază r_fillet) între un perete cilindric vertical de rază r0 (de la z0 în sus)
    și planul orizontal z = z0 — folosit la rădăcina tije pistonului."""
    pts = [(r0, z0), (r0 + r_fillet, z0)]
    arcs: dict[int, tuple] = {}

    def rf(z: float) -> float:
        return r0 + r_fillet - math.sqrt(max(0.0, r_fillet ** 2 - (z - z0 - r_fillet) ** 2))

    zs = [z0 + r_fillet * f for f in (0.0, 0.25, 0.5, 0.75, 1.0)]
    add_arc_chain(pts, arcs, rf, zs)
    return revolve_xz(pts, arcs)


def piston() -> cq.Shape:
    """Local z: taler 0..8, tijă Ø20 8..36, tijă filetată Ø11.5 36..47."""
    body = cyl(PLATE_R, PLATE_T)
    groove = cyl(PLATE_R + 1, PLATE_GROOVE_Z1 - PLATE_GROOVE_Z0, base=(0, 0, PLATE_GROOVE_Z0)).cut(
        cyl(PLATE_GROOVE_R, PLATE_GROOVE_Z1 - PLATE_GROOVE_Z0, base=(0, 0, PLATE_GROOVE_Z0))
    )
    body = body.cut(groove)
    body = body.fuse(cyl(STEM_R, STEM_LEN + 1, base=(0, 0, PLATE_T - 1)))
    body = body.fuse(_ring_fillet(STEM_R, PLATE_T, STEM_FILLET))          # filet R2 la rădăcina tije
    # tija filetată (≈ M12×1.75) pe 11 mm — platforma se înșurubează aici
    body = body.cut(cyl(STEM_R + 1.0, THREAD_LEN + 2, base=(0, 0, THREAD_Z0)))
    body = body.fuse(cyl(THREAD_R - 0.3, THREAD_LEN, base=(0, 0, THREAD_Z0)))
    body = body.fuse(_spiral(THREAD_D - 0.2, THREAD_R + 0.7, THREAD_Z0, THREAD_Z0 + THREAD_LEN))
    body = body.cut(box(-15, 15, -15, 15, THREAD_Z0 + THREAD_LEN, THREAD_Z0 + THREAD_LEN + 4))   # vârf plat la 47
    # canal pe dedesubt pentru banda elastică (9 mm lat, 2.5 mm adânc, pe Y, peste tot diametrul)
    body = body.cut(box(-4.5, 4.5, -PLATE_R - 1, PLATE_R + 1, -1.0, 2.5))
    return body.clean()


def platform() -> cq.Shape:
    """Platforma Ø39 (se înșurubează pe tija filetată). Local: disc 0..5, butuc Ø24 -10..0."""
    body = cyl(PLAT_R, PLAT_T)
    body = body.fuse(cyl(12.0, BOSS_LEN, base=(0, 0, -BOSS_LEN)))
    body = body.fuse(_stud_fillet(0.0, 0.0, 12.0, 0.0, PLAT_FILLET, sign=-1))    # filet R2 la butuc (Fusion)
    body = body.cut(cyl(THREAD_R + 0.48, BOSS_LEN + 2, base=(0, 0, -BOSS_LEN - 1)))
    body = body.cut(_spiral(THREAD_D + 0.4, THREAD_R + 0.7, -BOSS_LEN, 0.0))
    body = cq.Workplane(obj=body).faces(">Z").edges().chamfer(0.8).val()
    return body.clean()


# ---------------------------------------------------------------- latch
def latch() -> cq.Shape:
    """Zăvor plat în plan X-Z, 5.8 mm gros (0.2 mm joc între stâlpi), dinte cu racord R3."""
    px, pz = SEAR_PIN
    tx0, tx1, tz0, tz1 = TOOTH
    ax0, ax1, az0, az1, ay = PAD
    (p0, pm, p1) = TOOTH_ARC
    prof = (cq.Workplane("XY")
            .moveTo(tx0, tz0 + TOOTH_LEAD).lineTo(tx0 + TOOTH_LEAD, tz0).lineTo(p0[0], p0[1]).threePointArc(pm, p1)
            .lineTo(25.5, p1[1]).lineTo(25.5, 33.31).threePointArc((26.71, 37.55), (30.0, 40.5)).lineTo(30.0, az1)
            .lineTo(19.5, az1).lineTo(19.5, 42.0).lineTo(18.5, 42.0).lineTo(18.5, tz1)
            .lineTo(tx0, tz1).close().extrude(SEAR_Y1 - SEAR_Y0).val())
    body = prof.rotate(cq.Vector(0, 0, 0), cq.Vector(1, 0, 0), 90).translate(cq.Vector(0, -SEAR_Y0, 0))
    body = body.fuse(box(ax0, ax1, -ay, ay, az0, az1))                    # pad lat (y ±30)
    body = body.cut(cyl(SEAR_PIN_R, SEAR_T + 4, base=(px, SEAR_Y0 - 2, pz), direction=(0, 1, 0)))
    return body.clean()


# ---------------------------------------------------------------- levers
def lever(side: str) -> cq.Shape:
    """Pârghie plată în L, profil extrudat 8 mm. Filetele vin din Fusion:
    stânga = R15 la colțul interior + R4 pe colțurile pad-ului; dreapta = R2 + pad 1 mm mai îngust."""
    if side == "l":
        outline = [(-LEV_OUT, -17.0), (LEV_L_PAD_X0, -17.0), (LEV_L_PAD_X0, 23.0),
                   (LEV_TIP_X, 23.0), (LEV_TIP_X, 31.0), (-LEV_OUT, 31.0)]
        fillets = {(LEV_L_PAD_X0, 23.0): LEV_L_FILLET,
                   (-LEV_OUT, -17.0): LEV_L_PAD_R, (LEV_L_PAD_X0, -17.0): LEV_L_PAD_R,
                   (-LEV_OUT, 31.0): LEV_L_PAD_R}
        lx, lz = LEV_PIVOT_L
        yc = BEAM_Y
    else:
        outline = [(30.0, -31.0), (30.0, LEV_R_BEAM_Y), (LEV_R_PAD_X0, LEV_R_BEAM_Y),
                   (LEV_R_PAD_X0, 17.0), (LEV_OUT, 17.0), (LEV_OUT, -31.0)]
        fillets = {(LEV_R_PAD_X0, LEV_R_BEAM_Y): LEV_R_FILLET}
        lx, lz = LEV_PIVOT_R
        yc = -BEAM_Y
    body = cq.Workplane("XY").workplane(offset=LEV_Z0).polyline(outline).close().extrude(LEV_Z1 - LEV_Z0).val()
    for (fx, fy), r in fillets.items():
        sel = cq.selectors.BoxSelector((fx - 0.6, fy - 0.6, LEV_Z0 - 1), (fx + 0.6, fy + 0.6, LEV_Z1 + 1))
        body = cq.Workplane(obj=body).edges(sel).fillet(r).val()
    body = body.cut(cyl(SEAR_PIN_R, 16.0, base=(lx, yc - 8, lz), direction=(0, 1, 0)))
    return body.clean()


def pin(length: float = 22.0) -> cq.Shape:
    return cyl(SEAR_PIN_R - 0.05, length, base=(0, 0, 0))


def button() -> cq.Shape:
    """Local z: 0 = talpa capului (46), cap 0..8.5, tijă -16..0."""
    cap = cyl(BTN_CAP_R, BTN_CAP_H - 1.5)
    body = cap.fuse(cyl(BTN_STEM_R, BTN_STEM_LEN, base=(0, 0, -BTN_STEM_LEN)))
    body = cq.Workplane(obj=body).faces(">Z").edges().chamfer(1.4).val()
    return body.clean()


# ---------------------------------------------------------------- mic
def mic() -> cq.Shape:
    """Microfon: tija de jos (Ø38, intră în țeava piedestalului) + mâner conic Ø53 + cap sferic Ø67 cu grilaj.
    Originea STL = capătul tijei (z=0), deci când e armat în bază stă la z=66."""
    R = MIC_R
    H = MIC_CAP_R
    Z0 = MIC_STEM_LEN
    dome_h = H
    zc = Z0 + MIC_LEN - dome_h
    pts = [
        (0, Z0), (R - 1.4, Z0), (R, Z0 + 1.8), (R - 0.6, Z0 + 40.0), (R - 1.0, Z0 + 70.0), (R - 1.0, Z0 + 96.0),
        (R - 0.2, Z0 + 100.0), (R + 1.6, Z0 + 104.0), (H - 5.0, Z0 + 110.0), (H - 1.0, Z0 + 114.0), (H, Z0 + 118.0), (H, zc),
    ]

    def dome(z):
        t = (z - zc) / dome_h
        return 0.0 if t >= 1.0 else H * math.sqrt(max(0.0, 1.0 - t * t))

    arcs = {}
    add_arc_chain(pts, arcs, dome, [zc, zc + dome_h * 0.25, zc + dome_h * 0.5, zc + dome_h * 0.75, zc + dome_h * 0.9, Z0 + MIC_LEN])
    outer = revolve_xz(pts, arcs)
    # interior: se golește din corp (nu și tija), apoi dom interior în cap
    IN_HEAD = H - 2.5
    ip = [(0, Z0 + 4.0), (MIC_BORE_R, Z0 + 4.0), (MIC_BORE_R, Z0 + 108.0),
          (IN_HEAD - 1.0, Z0 + 116.0), (IN_HEAD, Z0 + 120.0), (IN_HEAD, zc)]

    def idome(z):
        t = (z - zc) / IN_HEAD
        return 2.0 if t >= 0.995 else IN_HEAD * math.sqrt(max(0.0, 1.0 - t * t))

    iarc = {}
    add_arc_chain(ip, iarc, idome, [zc, zc + IN_HEAD * 0.3, zc + IN_HEAD * 0.6, zc + IN_HEAD * 0.85, zc + IN_HEAD])
    ip.append((0.0, zc + IN_HEAD + 0.4))
    inner = revolve_xz(ip, iarc)
    solid = outer.cut(inner)
    # tija: margine teșită + scobitură pe dedesubt (rămâne perete 4 mm)
    solid = solid.fuse(cyl(MIC_STEM_R, Z0 + 0.5, base=(0, 0, 0)))
    solid = solid.cut(cyl(MIC_STEM_BORE_R, Z0 - 1.5, base=(0, 0, -1.0)))
    solid = cq.Workplane(obj=solid).faces("<Z").edges().chamfer(0.8).val()
    # grilaj: 22 fante verticale + 2 canale orizontale
    for k in range(22):
        ang = (360.0 / 22) * k
        slot = box(MIC_BORE_R - 0.5, H + 2.0, -1.7, 1.7, Z0 + 120.0, Z0 + 156.0)
        slot = slot.rotate(cq.Vector(0, 0, 0), cq.Vector(0, 0, 1), ang)
        solid = solid.cut(slot)
    for zg in (Z0 + 117.0, Z0 + 159.0):
        ring = cyl(H + 1, 2.0, base=(0, 0, zg - 1.0)).cut(cyl(H - 1.8, 2.0, base=(0, 0, zg - 1.0)))
        solid = solid.cut(ring)
    return solid.clean()


def spring() -> cq.Shape:
    """Arcul la lungimea armata (24 mm) — arc elicoidal printat."""
    d = SPRING["wire"]
    rm = (SPRING["od"] - d) / 2.0
    h = SPRING["armed"] - d
    helix = cq.Wire.makeHelix(pitch=h / SPRING["coils"], height=h, radius=rm)
    prof = cq.Workplane("XY").center(rm, 0).circle(d / 2.0).wire().val()
    prof = prof.rotate(cq.Vector(rm, 0, 0), cq.Vector(rm + 1, 0, 0), 90)
    return cq.Solid.sweep(prof, [], helix, makeSolid=True).clean()


def parts() -> dict[str, cq.Shape]:
    return {
        "base": base(),
        "lid": lid(),
        "piston": piston(),
        "platform": platform(),
        "latch": latch(),
        "lever_l": lever("l"),
        "lever_r": lever("r"),
        "pin": pin(22.0),
        "button": button(),
        "mic": mic(),
        "spring": spring(),
    }


def spring_rate() -> float:
    d = SPRING["wire"] / 1000.0
    dm = (SPRING["od"] - SPRING["wire"]) / 1000.0
    return SPRING_G * d**4 / (8 * dm**3 * SPRING["coils"])


def launch_estimate(mic_cm3: float, piston_cm3: float) -> dict:
    k = spring_rate()
    s1 = (SPRING["free"] - SPRING["armed"]) / 1000.0
    energy = 0.5 * k * s1 * s1
    mic_mass = mic_cm3 * PLA / 1000.0
    piston_mass = piston_cm3 * PLA / 1000.0
    m_eff = mic_mass + piston_mass + 0.008
    v = math.sqrt(2 * 0.85 * energy / m_eff)
    return {
        "spring_k_N_m": round(k, 1),
        "spring_force_armed_N": round(k * s1, 1),
        "energy_J": round(energy, 3),
        "mic_mass_g": round(mic_mass * 1000, 1),
        "piston_mass_g": round(piston_mass * 1000, 1),
        "v_m_s": round(v, 2),
        "apex_cm": round(v * v / (2 * 9.81) * 100),
    }


STEP_COLORS = {
    "base": (0.62, 0.65, 0.68),
    "lid": (0.78, 0.80, 0.82),
    "piston": (0.90, 0.55, 0.20),
    "platform": (0.95, 0.72, 0.30),
    "latch": (0.80, 0.25, 0.25),
    "lever_l": (0.25, 0.55, 0.85),
    "lever_r": (0.25, 0.75, 0.65),
    "pin": (0.95, 0.85, 0.20),
    "button": (0.35, 0.35, 0.38),
    "mic": (0.20, 0.20, 0.22),
    "spring": (0.55, 0.55, 0.60),
}


def _pin_y(length: float = 22.0) -> cq.Shape:
    """Pin along +Y (local z 0..length -> y 0..length)."""
    return pin(length).rotate(cq.Vector(0, 0, 0), cq.Vector(1, 0, 0), -90)


def assembly() -> cq.Assembly:
    """Assembled (armed) state: piston at z=26, mic at z=78, spring on the floor."""
    px, pz = SEAR_PIN
    lx, lz = LEV_PIVOT_L
    rx, rz = LEV_PIVOT_R
    items: list[tuple[str, cq.Shape]] = [
        ("base", base()),
        ("lid", lid()),
        ("spring", spring().translate(cq.Vector(0, 0, FLOOR + SPRING["wire"] / 2.0))),
        ("piston", piston().translate(cq.Vector(0, 0, PISTON_ARMED_Z))),
        ("platform", platform().translate(cq.Vector(0, 0, PISTON_ARMED_Z + PLAT_OFFSET))),
        ("latch", latch()),
        ("lever_l", lever("l")),
        ("lever_r", lever("r")),
        ("pin_latch", _pin_y(22.0).translate(cq.Vector(px, -11.0, pz))),
        ("pin_lever_l", _pin_y(22.0).translate(cq.Vector(lx, BEAM_Y - 11.0, lz))),
        ("pin_lever_r", _pin_y(22.0).translate(cq.Vector(rx, -BEAM_Y - 11.0, rz))),
        ("button_l", button().translate(cq.Vector(-BTN_X, 0, LID_Z1))),
        ("button_r", button().translate(cq.Vector(BTN_X, 0, LID_Z1))),
        ("mic", mic().translate(cq.Vector(0, 0, MIC_ARMED_Z))),
    ]
    assy = cq.Assembly(name="flymic")
    for name, shape in items:
        key = "pin" if name.startswith("pin") else "button" if name.startswith("button") else name
        r, g, b = STEP_COLORS[key]
        assy.add(shape, name=name, color=cq.Color(r, g, b))
    return assy


def export_steps(shapes: dict[str, cq.Shape], out: Path = Path("step"), public: Path = Path("public/step")) -> None:
    """Write STEP files for Fusion 360: one per part plus the assembled model."""
    out.mkdir(exist_ok=True)
    files: list[Path] = []
    for name, shape in shapes.items():
        path = out / f"{name}.step"
        cq.exporters.export(shape, str(path), exportType="STEP")
        files.append(path)
    asm_path = out / "flymic_assembly.step"
    assembly().export(str(asm_path))
    files.append(asm_path)
    public.mkdir(parents=True, exist_ok=True)
    for path in files:
        shutil.copy2(path, public / path.name)
    with zipfile.ZipFile(public / "flymic-step.zip", "w", zipfile.ZIP_DEFLATED) as zf:
        for path in files:
            zf.write(path, path.name)


def main() -> None:
    out = Path("stl")
    out.mkdir(exist_ok=True)
    vols = {}
    rep = []
    shapes = parts()
    for name, shape in shapes.items():
        if not shape.isValid():
            raise SystemExit(f"{name}: invalid solid")
        bb = shape.BoundingBox()
        vols[name] = shape.Volume()
        rep.append({
            "name": name,
            "bbox": [[round(bb.xmin, 2), round(bb.ymin, 2), round(bb.zmin, 2)],
                      [round(bb.xmax, 2), round(bb.ymax, 2), round(bb.zmax, 2)]],
            "size": [round(bb.xlen, 1), round(bb.ylen, 1), round(bb.zlen, 1)],
            "volume_cm3": round(shape.Volume() / 1000),
            "solids": len(shape.Solids()),
        })
        cq.exporters.export(shape, str(out / f"{name}.stl"), tolerance=0.05, angularTolerance=0.2)
        print(f"{name:9s} {bb.xlen:6.1f}×{bb.ylen:6.1f}×{bb.zlen:6.1f}  {shape.Volume() / 1000:6.0f} cm³  solids={len(shape.Solids())}")
    (out / "report.json").write_text(json.dumps(rep, indent=1))
    est = launch_estimate(vols["mic"] / 1000, (vols["piston"] + vols["platform"]) / 1000)
    (out / "launch.json").write_text(json.dumps(est, indent=1))
    print("launch:", est)
    export_steps(shapes)
    print(f"step: {len(shapes)} piese + flymic_assembly.step (step/ si public/step/)")


if __name__ == "__main__":
    main()
