import test from 'node:test';
import assert from 'node:assert/strict';
import modeling from '@jscad/modeling';
import { micHalf, micHeadRing } from '../cad/mic.mjs';
import { baseShell, floorPlate, piston, sear, button, pivotPin } from '../cad/base.mjs';
import { D } from '../cad/dims.mjs';
import { springRate, launchEstimate, micMassFromVolume } from '../cad/launch.mjs';

const { measurements } = modeling;
const bbox = (g) => measurements.measureBoundingBox(g);
const volume = (g) => measurements.measureVolume(g);
const span = (b) => [b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]];

const parts = () => ({
  micHalfA: micHalf('a'),
  micHalfB: micHalf('b'),
  micHeadRing: micHeadRing(),
  baseShell: baseShell(),
  floorPlate: floorPlate(),
  piston: piston(),
  sear: sear(),
  button: button(),
  pivotPin: pivotPin(),
});

test('toate piesele au geometrie validă și încap pe pat 220×220', () => {
  for (const [name, g] of Object.entries(parts())) {
    assert.ok(g.polygons.length > 0, `${name}: fără poligoane`);
    const [sx, sy, sz] = span(bbox(g));
    assert.ok(sx <= 220 && sy <= 220 && sz <= 220, `${name}: prea mare ${sx.toFixed(0)}×${sy.toFixed(0)}×${sz.toFixed(0)}`);
    assert.ok(volume(g) > 0, `${name}: volum zero`);
    console.log(`${name}: ${sx.toFixed(0)}×${sy.toFixed(0)}×${sz.toFixed(0)} mm, ${(volume(g) / 1000).toFixed(0)} cm³`);
  }
});

test('microfon: jumătățile au ~190 mm înălțime și volum plauzibil', () => {
  for (const g of [micHalf('a'), micHalf('b')]) {
    const [, , sz] = span(bbox(g));
    assert.ok(sz > 185 && sz < 195, `înălțime ${sz.toFixed(1)}`);
    const v = volume(g);
    assert.ok(v > 30000 && v < 250000, `volum ${v.toFixed(0)}`);
  }
});

test('microfon: jumătatea e tăiată pe X=0; capul are Ø60, mânerul Ø42', () => {
  const solid = micHalf('a');
  const b = bbox(solid);
  assert.ok(b[0][0] >= -0.01, `x min ${b[0][0]}`);
  assert.ok(Math.abs(b[1][0] - D.mic.headR) < 0.01, `x max ${b[1][0]}`); // capul e cel mai lat
  assert.ok(Math.abs(D.mic.grooveRootR - 17) < 0.01 && D.mic.grooveRootR < D.mic.handleR - 3.5, 'canalul prea adânc');
});

test('baza: Ø90×150, talpa încape în cochilie, pistonul în cameră', () => {
  const g = baseShell();
  const b = bbox(g);
  const [sx, sy, sz] = span(b);
  assert.ok(sz > 145 && sz < 155, `înălțime ${sz.toFixed(1)}`);
  assert.ok(sx > 88 && sx < 100, `diametru X ${sx.toFixed(1)}`); // include bossul butonului (+7)
  assert.ok(sy > 88 && sy < 92, `diametru Y ${sy.toFixed(1)}`);

  const fp = bbox(floorPlate());
  const [fx, , fz] = span(fp);
  assert.ok(fx <= 2 * (D.base.outerR - D.base.wall), `talpa ${fx.toFixed(1)} > interioul cochiliei`);
  assert.ok(fz > D.base.floorT + D.base.rodH - 1, `tija tălpii prea scurtă (${fz.toFixed(1)})`);

  const ps = span(bbox(piston()));
  assert.ok(ps[0] <= 2 * D.base.chamberR, 'pistonul nu încape în cameră');
  assert.ok(ps[0] > 2 * D.base.boreR - 0.01, 'pistonul ar trebui să fie oprit de treapta Ø43.2');
});

test('zăvorul are grosimea sub lățimea canalului și falca în raza canalului microfonului', () => {
  const s = sear();
  const b = bbox(s);
  assert.ok(b[1][1] - b[0][1] <= 2 * D.base.slotY - 0.2, 'zăvorul nu intră în canal');
  assert.ok(Math.abs(b[0][0] - D.sear.toothX0) < 0.01, `vârful falcii la ${b[0][0]}`);
  // falca ajunge sub R21 (mânerul) până aproape de fundul canalului (R17) → prinde buza canalului
  assert.ok(D.sear.toothX0 <= D.mic.grooveRootR + 0.5, 'falca nu ajunge în canalul microfonului');
  assert.ok(D.sear.toothX1 > D.mic.handleR, 'brațul falcii nu iese din mâner');
});

test('butonul: tija încape în alezajul bossului (Ø11.8 < Ø12.4), capacul e mai lat', () => {
  const stemOnly = modeling.booleans.intersect(
    button(),
    modeling.primitives.cuboid({ size: [D.button.stemLen - 1, 60, 60], center: [(D.button.stemLen - 1) / 2, 0, 0] }),
  );
  const stemY = span(bbox(stemOnly))[1];
  assert.ok(Math.abs(stemY - 2 * D.button.stemR) < 0.05, `tija Ø${stemY.toFixed(1)}`);
  assert.ok(stemY < 2 * (D.button.stemR + 0.3) - 0.3, `tija Ø${stemY.toFixed(1)} nu încape în alezajul Ø${(2 * (D.button.stemR + 0.3)).toFixed(1)}`);
  const total = span(bbox(button()));
  assert.ok(Math.abs(total[0] - (D.button.stemLen + D.button.capT)) < 0.01, `lungime buton ${total[0].toFixed(1)}`);
});

test('arc: k în intervalul util, săritura estimată 0.5–1.0 m', () => {
  const k = springRate(D.spring);
  assert.ok(k > 250 && k < 400, `k=${k.toFixed(0)} N/m`);
  const micMassKg = micMassFromVolume(2 * 38); // ~2×38 cm³ jumătăți
  const est = launchEstimate({ micMassKg, spring: D.spring });
  assert.ok(est.v > 3 && est.v < 5, `v=${est.v.toFixed(2)} m/s`);
  assert.ok(est.h > 0.5 && est.h < 1.0, `h=${(est.h * 100).toFixed(0)} cm`);
  console.log(`k=${est.k.toFixed(0)} N/m, mic=${(micMassKg * 1000).toFixed(0)} g, v=${est.v.toFixed(2)} m/s, h=${(est.h * 100).toFixed(0)} cm`);
});
