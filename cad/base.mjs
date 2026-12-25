import modeling from '@jscad/modeling';
import { D, SEG } from './dims.mjs';

const { primitives, booleans, transforms } = modeling;
const { cylinder, cuboid } = primitives;
const { union, subtract } = booleans;
const { translate, rotate } = transforms;

function alongY(geom) {
  return rotate([Math.PI / 2, 0, 0], geom);
}

/** Baza: carcasă Ø95×150, tub de ghidaj, scaun de arc, tijă centrală, fereastră zăvor, gaură buton. */
export function baseBody() {
  const b = D.base;
  const body = cylinder({ radius: b.outerR, height: b.h, segments: SEG, center: [0, 0, b.h / 2] });
  const cavity = cylinder({
    radius: b.outerR - b.wall,
    height: b.h - b.floorH - 3,
    segments: SEG,
    center: [0, 0, b.floorH + (b.h - b.floorH - 3) / 2],
  });
  let base = subtract(body, cavity);

  const tubeOuter = cylinder({
    radius: b.tubeR + b.tubeWall,
    height: b.h - b.floorH,
    segments: SEG,
    center: [0, 0, b.floorH + (b.h - b.floorH) / 2],
  });
  base = union(base, tubeOuter);

  const tubeInner = cylinder({
    radius: b.tubeR,
    height: b.h - b.floorH + 5,
    segments: SEG,
    center: [0, 0, b.floorH + (b.h - b.floorH + 5) / 2],
  });
  base = subtract(base, tubeInner);

  // scaun de arc (adâncitură în podea)
  const seat = cylinder({ radius: b.springSeatR, height: b.springSeatDepth, segments: SEG, center: [0, 0, b.floorH - b.springSeatDepth / 2] });
  base = subtract(base, seat);

  // tija centrală de ghidare a arcului
  const rod = cylinder({ radius: b.rodR, height: b.rodH, segments: 32, center: [0, 0, b.floorH + b.rodH / 2] });
  base = union(base, rod);

  // fereastra zăvorului (prin tubul de ghidaj și peretele exterior, pe +X)
  const winH = b.windowZ1 - b.windowZ0;
  const window = cuboid({ size: [34, b.windowW, winH], center: [32, 0, (b.windowZ0 + b.windowZ1) / 2] });
  base = subtract(base, window);

  // gaura butonului (prin peretele exterior, pe +X, la z=buttonZ)
  const buttonHole = translate([b.outerR, 0, b.buttonZ], rotate([0, Math.PI / 2, 0], cylinder({ radius: b.buttonHoleR, height: 30, segments: 32 })));
  base = subtract(base, buttonHole);

  return base;
}

/** Talerul de lansare dintre arc și microfon (găurit pentru tija centrală). */
export function piston() {
  const b = D.base;
  const disc = cylinder({ radius: b.pistonR, height: b.pistonH, segments: SEG, center: [0, 0, b.pistonH / 2] });
  const hole = cylinder({ radius: b.rodR + 0.4, height: b.pistonH + 2, segments: 32, center: [0, 0, b.pistonH / 2] });
  return subtract(disc, hole);
}

/** Zăvorul basculant: braț + falcă în L + gaură de pivot. */
export function latchHook() {
  const l = D.latch;
  const arm = translate([l.armLen / 2, 0, l.armT / 2], cuboid({ size: [l.armLen, l.armW, l.armT] }));
  const lip = translate([l.lipLen / 2, 0, l.lipH / 2], cuboid({ size: [l.lipLen, l.armW, l.lipH] }));
  const pivot = translate([l.armLen - 4, 0, l.armT / 2], alongY(cylinder({ radius: l.pivotR, height: l.armW + 2, segments: 24 })));
  return subtract(union(arm, lip), pivot);
}

/** Levierul care leagă butonul de zăvor (două găuri de pivot). */
export function latchLever() {
  const v = D.lever;
  const bar = translate([0, 0, v.len / 2], cuboid({ size: [v.w, v.t, v.len] }));
  const holeA = translate([0, 0, 4], alongY(cylinder({ radius: v.holeR, height: v.t + 2, segments: 24 })));
  const holeB = translate([0, 0, v.len - 4], alongY(cylinder({ radius: v.holeR, height: v.t + 2, segments: 24 })));
  return subtract(bar, holeA, holeB);
}

/** Butonul din perete (capac + tijă, axa pe X). */
export function buttonCap() {
  const btn = D.button;
  const cap = cylinder({ radius: btn.capR, height: btn.capT, segments: SEG, center: [0, 0, btn.capT / 2] });
  const stem = cylinder({ radius: btn.stemR, height: btn.stemT, segments: 32, center: [0, 0, btn.capT + btn.stemT / 2] });
  return rotate([0, Math.PI / 2, 0], union(cap, stem));
}
