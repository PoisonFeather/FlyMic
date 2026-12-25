import test from 'node:test';
import assert from 'node:assert/strict';
import modeling from '@jscad/modeling';
import { micHalf, micHeadRing } from '../cad/mic.mjs';
import { baseBody, piston, latchHook, latchLever, buttonCap } from '../cad/base.mjs';
import { D } from '../cad/dims.mjs';

const { measurements } = modeling;
const bbox = (g) => measurements.measureBoundingBox(g);
const volume = (g) => measurements.measureVolume(g);
const span = (b) => [b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]];

const parts = () => ({
  micHalfA: micHalf('a'),
  micHalfB: micHalf('b'),
  micHeadRing: micHeadRing(),
  baseBody: baseBody(),
  piston: piston(),
  latchHook: latchHook(),
  latchLever: latchLever(),
  buttonCap: buttonCap(),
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

test('microfon: jumătățile au înălțime ~190 mm și volum plauzibil', () => {
  for (const g of [micHalf('a'), micHalf('b')]) {
    const [, , sz] = span(bbox(g));
    assert.ok(sz > 185 && sz < 195, `înălțime ${sz.toFixed(1)}`);
    const v = volume(g);
    assert.ok(v > 30000 && v < 250000, `volum ${v.toFixed(0)}`);
  }
});

test('baza: înălțime ~150, diametru ~95', () => {
  const g = baseBody();
  const b = bbox(g);
  const [sx, , sz] = span(b);
  assert.ok(sz > 140 && sz < 160, `înălțime ${sz.toFixed(1)}`);
  assert.ok(sx > 90 && sx < 100, `diametru ${sx.toFixed(1)}`);
});

test('pistonul încape în tub și are gaura pentru tijă', () => {
  const g = piston();
  const [sx, sy] = span(bbox(g));
  assert.ok(sx <= 2 * D.base.tubeR && sy <= 2 * D.base.tubeR);
  const expected = Math.PI * (D.base.pistonR ** 2 - (D.base.rodR + 0.4) ** 2) * D.base.pistonH;
  const v = volume(g);
  assert.ok(Math.abs(v - expected) / expected < 0.08, `volum ${v.toFixed(0)} vs ~${expected.toFixed(0)}`);
});
