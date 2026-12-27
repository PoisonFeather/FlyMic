// Microfonul: două jumătăți tăiate pe planul X=0 (stânga/dreapta), canal de prindere, teșitură la bază.
import modeling from '@jscad/modeling';
import { D, SEG } from './dims.mjs';

const { primitives, booleans, transforms } = modeling;
const { cylinder, cylinderElliptic, sphere, cuboid } = primitives;
const { union, subtract, intersect } = booleans;
const { translate, rotate, scale } = transforms;

function ellipsoid(rx, ry, rz, center) {
  return translate(center, scale([rx, ry, rz], sphere({ radius: 1, segments: SEG })));
}

function alongX(radius, len, center) {
  return translate(center, rotate([0, Math.PI / 2, 0], cylinder({ radius, height: len, segments: 24 })));
}

const frustum = (r0, r1, height, centerZ) =>
  translate([0, 0, centerZ], cylinderElliptic({ height, startRadius: [r0, r0], endRadius: [r1, r1], segments: SEG }));

/** Solidul complet al microfonului, cu piciorul la z=0 și vârful la z=190. */
function micSolid() {
  const m = D.mic;

  // exterior: teșitură conică (z 0..chamferH) + mâner (z = chamferH..118) + cap elipsoid
  const foot = frustum(m.chamferR0, m.handleR, m.chamferH, m.chamferH / 2);
  const handle = cylinder({
    radius: m.handleR,
    height: m.handleLen - m.chamferH,
    segments: SEG,
    center: [0, 0, (m.handleLen + m.chamferH) / 2],
  });
  const head = ellipsoid(m.headR, m.headR, m.headRz, [0, 0, m.headCz]);
  const outer = union(foot, handle, head);

  // interior: mâner gol (de la z=hollowZ0 până în cap) + cap gol
  const innerR = m.handleR - m.wall;
  const innerHandle = cylinder({
    radius: innerR,
    height: m.handleLen - m.hollowZ0 + 5,
    segments: SEG,
    center: [0, 0, m.hollowZ0 + (m.handleLen - m.hollowZ0 + 5) / 2],
  });
  const innerHead = ellipsoid(m.headR - m.wall, m.headR - m.wall, m.headRz - m.wall, [0, 0, m.headCz]);
  let solid = subtract(outer, union(innerHandle, innerHead));

  // canalul de prindere (inelar) în care intră falca zăvorului
  const groove = cylinder({
    radius: m.grooveRootR,
    height: m.grooveZ1 - m.grooveZ0,
    segments: SEG,
    center: [0, 0, (m.grooveZ0 + m.grooveZ1) / 2],
  });
  solid = subtract(solid, groove);

  // buzunarul de lest din cap (monede / piulițe M8) — se umple înainte de lipirea jumătăților
  const weightPocket = cylinder({
    radius: m.weightR,
    height: m.weightZ1 - m.weightZ0,
    segments: 32,
    center: [0, 0, (m.weightZ0 + m.weightZ1) / 2],
  });
  solid = subtract(solid, weightPocket);

  return solid;
}

/** O jumătate a microfonului: side 'a' → x>=0, side 'b' → x<=0. Piesele de aliniere pe planul X=0. */
export function micHalf(side) {
  const m = D.mic;
  const solid = micSolid();
  const half = intersect(solid, translate([side === 'a' ? 110 : -110, 0, 100], cuboid({ size: [220, 300, 300] })));
  if (side === 'a') {
    const pins = m.pinZs.flatMap((z) => [
      alongX(m.pinR, m.pinLen, [m.pinLen / 2, m.pinY, z]),
      alongX(m.pinR, m.pinLen, [m.pinLen / 2, -m.pinY, z]),
    ]);
    return union(half, ...pins);
  }
  const holes = m.pinZs.flatMap((z) => [
    alongX(m.pinR + 0.25, m.pinLen + 1, [-m.pinLen / 2, m.pinY, z]),
    alongX(m.pinR + 0.25, m.pinLen + 1, [-m.pinLen / 2, -m.pinY, z]),
  ]);
  return subtract(half, ...holes);
}

/** Inel din spumă EVA / TPU pentru cap (protecție la prindere). */
export function micHeadRing() {
  const m = D.mic;
  const outer = cylinder({ radius: m.ringRout, height: m.ringH, segments: SEG, center: [0, 0, m.ringH / 2] });
  const inner = cylinder({ radius: m.ringRin, height: m.ringH + 2, segments: SEG, center: [0, 0, m.ringH / 2] });
  return subtract(outer, inner);
}
