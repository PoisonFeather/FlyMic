#!/usr/bin/env node
// Exportă toate piesele CAD în stl/*.stl, scrie stl/report.json și estimarea de lansare.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import modeling from '@jscad/modeling';
import { serialize } from '@jscad/stl-serializer';
import { micHalf, micHeadRing } from '../cad/mic.mjs';
import { baseShell, floorPlate, piston, sear, button, pivotPin } from '../cad/base.mjs';
import { D } from '../cad/dims.mjs';
import { launchEstimate, micMassFromVolume } from '../cad/launch.mjs';

const { measurements } = modeling;

const parts = {
  mic_shell_a: micHalf('a'),
  mic_shell_b: micHalf('b'),
  mic_head_ring: micHeadRing(),
  base_shell: baseShell(),
  floor_plate: floorPlate(),
  piston: piston(),
  sear: sear(),
  button: button(),
  pivot_pin: pivotPin(),
};

const outDir = 'stl';
mkdirSync(outDir, { recursive: true });
const report = [];
let micVolume = 0;
for (const [name, geom] of Object.entries(parts)) {
  const buf = serialize({ binary: true }, geom);
  writeFileSync(path.join(outDir, `${name}.stl`), Buffer.concat(buf.map((x) => Buffer.from(x))));
  const bb = measurements.measureBoundingBox(geom);
  const vol = measurements.measureVolume(geom);
  if (name.startsWith('mic_shell')) micVolume += vol;
  const span = [bb[1][0] - bb[0][0], bb[1][1] - bb[0][1], bb[1][2] - bb[0][2]].map((v) => Math.round(v * 10) / 10);
  report.push({ name, bbox: bb.map((p) => p.map((v) => Math.round(v * 10) / 10)), size: span, volume_cm3: Math.round(vol / 1000) });
  console.log(`${name}.stl  ${span.join('×')} mm  ${(vol / 1000).toFixed(0)} cm³`);
}
writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));

// Estimare lansare cu masa reală a microfonului (PLA, fără lest)
const micMassKg = micMassFromVolume(micVolume / 1000);
const est = launchEstimate({ micMassKg, spring: D.spring });
console.log(
  `\nArc: k=${est.k.toFixed(0)} N/m, masa arc ${(est.mSpring * 1000).toFixed(0)} g, mic ${(micMassKg * 1000).toFixed(0)} g, ` +
    `E=${est.E.toFixed(2)} J → v=${est.v.toFixed(2)} m/s → săritură ≈ ${(est.h * 100).toFixed(0)} cm`,
);
writeFileSync(path.join(outDir, 'launch.json'), JSON.stringify({ micMassKg, ...est }, null, 1));
console.log(`scris ${outDir}/report.json (${report.length} piese)`);
