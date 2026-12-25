import modeling from '@jscad/modeling';
import { D, SEG } from './dims.mjs';

const { primitives, booleans, transforms } = modeling;
const { cylinder, sphere, cuboid } = primitives;
const { union, subtract, intersect } = booleans;
const { translate, rotate, scale } = transforms;

function ellipsoid(rx, ry, rz, center) {
  return translate(center, scale([rx, ry, rz], sphere({ radius: 1, segments: SEG })));
}

function pinAlongY(radius, len, center) {
  // cilindru cu axa de-a lungul lui Y, centrat în `center`
  return translate(center, rotate([Math.PI / 2, 0, 0], cylinder({ radius, height: len, segments: 24 })));
}

function micSolid() {
  const m = D.mic;
  const handle = cylinder({ radius: m.handleR, height: m.handleLen, segments: SEG, center: [0, 0, m.handleLen / 2] });
  const collar = cylinder({
    radius: m.collarR,
    height: m.collarZ1 - m.collarZ0,
    segments: SEG,
    center: [0, 0, (m.collarZ0 + m.collarZ1) / 2],
  });
  const head = ellipsoid(m.headR, m.headR, m.headRz, [0, 0, m.headCz]);
  const outer = union(handle, collar, head);

  const innerR = m.handleR - m.wall;
  const inner = cylinder({
    radius: innerR,
    height: m.handleLen - 2 * m.wall,
    segments: SEG,
    center: [0, 0, m.wall + (m.handleLen - 2 * m.wall) / 2],
  });
  const hollowHead = ellipsoid(m.headR - m.wall, m.headR - m.wall, m.headRz - m.wall, [0, 0, m.headCz]);
  const pocket = cylinder({ radius: m.weightPocketR, height: m.weightPocketH + 2, segments: 32, center: [0, 0, (m.weightPocketH + 2) / 2 - 1] });
  return subtract(union(outer), union(inner, hollowHead, pocket));
}

/** O jumătate a microfonului (tăiat pe planul Y=0). side: 'a' (y>=0) sau 'b' (y<=0). */
export function micHalf(side) {
  const m = D.mic;
  const solid = micSolid();
  const half = intersect(solid, translate([0, side === 'a' ? 55 : -55, 100], cuboid({ size: [200, 110, 300] })));
  if (side === 'a') {
    // pini de aliniere pe fața de tăiere (în peretele mânerului)
    const pins = m.pinZs.flatMap((z) => [
      pinAlongY(m.pinR, m.pinLen, [m.pinX, m.pinLen / 2, z]),
      pinAlongY(m.pinR, m.pinLen, [-m.pinX, m.pinLen / 2, z]),
    ]);
    return union(half, ...pins);
  }
  // găuri de aliniere în jumătatea B
  const holes = m.pinZs.flatMap((z) => [
    pinAlongY(m.pinR + 0.25, m.pinLen + 1, [m.pinX, -m.pinLen / 2, z]),
    pinAlongY(m.pinR + 0.25, m.pinLen + 1, [-m.pinX, -m.pinLen / 2, z]),
  ]);
  return subtract(half, ...holes);
}

/** Inel din spumă EVA (șablon de decupat) / manșetă TPU opțională pentru cap. */
export function micHeadRing() {
  const m = D.mic;
  const outer = cylinder({ radius: m.ringRout, height: m.ringH, segments: SEG, center: [0, 0, m.ringH / 2] });
  const inner = cylinder({ radius: m.ringRin, height: m.ringH + 2, segments: SEG, center: [0, 0, m.ringH / 2] });
  return subtract(outer, inner);
}
