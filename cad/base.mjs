// Baza lansatorului FlyMic v2: cochilie cu canal de zăvor, talpă cu scaun de arc, piston, zăvor (sear),
// buton-împingător și pin de pivot. Vezi README secțiunea „Mecanism".
import modeling from '@jscad/modeling';
import { D, SEG } from './dims.mjs';

const { primitives, booleans, transforms } = modeling;
const { cylinder, cuboid } = primitives;
const { union, subtract } = booleans;
const { translate, rotate } = transforms;

const box = (x0, x1, y0, y1, z0, z1) =>
  cuboid({ size: [x1 - x0, y1 - y0, z1 - z0], center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
const cylZ = (r, z0, z1, seg = SEG) => cylinder({ radius: r, height: z1 - z0, segments: seg, center: [0, 0, (z0 + z1) / 2] });
/** Cilindru cu axa de-a lungul lui Y, centrat în (x, z). */
const cylY = (r, len, x, z, seg = 24) => translate([x, 0, z], rotate([Math.PI / 2, 0, 0], cylinder({ radius: r, height: len, segments: seg })));
/** Cilindru cu axa de-a lungul lui X, centrat în (y, z), pornind de la x0. */
const cylX = (r, len, x0, y, z, seg = 24) => translate([x0 + len / 2, y, z], rotate([0, Math.PI / 2, 0], cylinder({ radius: r, height: len, segments: seg })));

/**
 * Cochilia bazei (o singură piesă, se printează cu susul pe pat):
 * perete Ø90×150, disc de sus cu ghidaj Ø43.2, baril cu cameră Ø46 (treaptă de oprire la z=138),
 * blocul zăvorului cu canal vertical, gaură de pivot, bossul butonului cu alezaj Ø12.4.
 */
export function baseShell() {
  const b = D.base;
  const shellWall = subtract(cylZ(b.outerR, 0, b.h), cylZ(b.outerR - b.wall, 0, b.h));
  const topDisc = cylZ(b.outerR, b.h - b.topDisc, b.h);
  const barrelOuter = cylZ(b.barrelR, b.barrelZ0, b.h - b.topDisc + 1);
  const chamber = cylZ(b.chamberR, b.barrelZ0, b.stopZ);
  const barrel = subtract(barrelOuter, chamber);
  const tower = box(b.barrelR, b.outerR - b.wall, -b.towerY, b.towerY, b.towerZ0, b.h);

  let g = union(shellWall, topDisc, barrel, tower);

  // ghidajul de sus (Ø43.2) de la treapta de oprire până sus
  g = subtract(g, cylZ(b.boreR, b.stopZ, b.h + 1));
  // canalul zăvorului: x = 19.5..46, y = ±4.7, z = 78..150 (deschis sus și în afară)
  g = subtract(g, box(b.slotX0, b.outerR + 1, -b.slotY, b.slotY, b.slotZ0, b.h + 1));
  // fereastra din baril la nivelul falcii: canalul taie deja peretele barilului (x 19.5..25) pe toată înălțimea
  // gaura pivotului prin pereții canalului
  g = subtract(g, cylY(D.sear.pivotHoleR, 2 * (b.towerY + 1), D.sear.pivotX, D.sear.pivotZ));

  // bossul butonului + alezajul de trecere al tijei butonului
  const boss = box(b.outerR, b.bossX1, -b.bossY, b.bossY, b.bossZ0, b.h);
  g = union(g, boss);
  g = subtract(g, cylX(D.button.stemR + 0.3, b.bossX1 - b.outerR + 3, b.outerR - 2, 0, D.button.pushZ));

  return g;
}

/** Talpa separată (se montează din jos în cochilie): disc Ø82.4×8, scaun de arc, tijă de ghidare.**/
export function floorPlate() {
  const b = D.base;
  const disc = cylZ(b.outerR - b.wall - 0.3, 0, b.floorT);
  const seat = cylZ(b.springSeatR, b.floorT - b.springSeatDepth, b.floorT + 1);
  const rod = cylZ(b.rodR, b.floorT, b.floorT + b.rodH);
  return union(subtract(disc, seat), rod);
}

/** Pistonul: fustă (ghidează arcul) + taler Ø44.8×5 (ghidează în cameră) + butuc Ø35 (centrează microfonul). */
export function piston() {
  const b = D.base;
  const skirt = cylZ(b.skirtR, 0, b.skirtH);
  const plate = cylZ(b.pistonR, b.skirtH, b.skirtH + b.pistonT);
  const spigot = cylZ(b.spigotR, b.skirtH + b.pistonT, b.skirtH + b.pistonT + b.spigotH);
  const blind = cylZ(b.skirtR - 3.5, -1, b.skirtH + 1); // gaura oarbă pentru tija tălpii (R8)
  return subtract(union(skirt, plate, spigot), blind);
}

/**
 * Zăvorul (sear): piesă plată (8.6 mm grosime) cu:
 *  - falcă (x 17.2..25.2, z 85.4..90) care intră în canalul microfonului;
 *  - braț + butuc de pivot la (34, 101);
 *  - coadă până la x=44, z=118 — pe fața din afară (x=44, z≈109) împinge tija butonului.
 */
export function sear() {
  const s = D.sear;
  const t = s.t / 2;
  const tooth = box(s.toothX0, s.toothX1, -t, t, s.toothZ0, s.toothZ1);
  const arm = box(s.toothX1 - 1, 38, -t, t, s.toothZ0 + 1.5, 95.5);
  const boss = cylY(6.5, s.t, s.pivotX, s.pivotZ, 32);
  const tail = box(s.pivotX, s.tailX1, -t, t, s.pivotZ, s.tailZ1);
  const hole = cylY(s.pivotHoleR, s.t + 4, s.pivotX, s.pivotZ);
  return subtract(union(tooth, arm, boss, tail), hole);
}

/**
 * Butonul: capac Ø24×6 (în afară) + tijă Ø11.8×12 (trece prin alezajul din boss și împinge coada zăvorului).
 * Local: x=0 e vârful tijei, capacul e la x=12..18.
 */
export function button() {
  const bu = D.button;
  const stem = cylX(bu.stemR, bu.stemLen, 0, 0, 0, 32);
  const cap = cylX(bu.capR, bu.capT, bu.stemLen, 0, 0, SEG);
  return union(stem, cap);
}

/** Pinul de pivot (Ø3.9×16 cu capăt Ø7×2) — intră prin pereții canalului și prin zăvor. */
export function pivotPin() {
  const p = D.pin;
  const body = cylX(p.r, p.len, -p.len / 2, 0, 0, 24);
  const head = cylX(p.headR, p.headT, -p.len / 2 - p.headT, 0, 0, 24);
  return union(body, head);
}
