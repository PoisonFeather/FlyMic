#!/usr/bin/env node
// Exportă toate piesele CAD în stl/*.stl și scrie stl/report.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import modeling from '@jscad/modeling';
import { serialize } from '@jscad/stl-serializer';
import { micHalf, micHeadRing } from '../cad/mic.mjs';
import { baseBody, piston, latchHook, latchLever, buttonCap } from '../cad/base.mjs';

const { measurements } = modeling;

const parts = {
  mic_shell_a: micHalf('a'),
  mic_shell_b: micHalf('b'),
  mic_head_ring: micHeadRing(),
  base_body: baseBody(),
  piston: piston(),
  latch_hook: latchHook(),
  latch_lever: latchLever(),
  button_cap: buttonCap(),
};

const outDir = 'stl';
mkdirSync(outDir, { recursive: true });
const report = [];
for (const [name, geom] of Object.entries(parts)) {
  const buf = serialize({ binary: true }, geom);
  writeFileSync(path.join(outDir, `${name}.stl`), Buffer.concat(buf.map((x) => Buffer.from(x))));
  const bb = measurements.measureBoundingBox(geom);
  const vol = measurements.measureVolume(geom);
  const span = [bb[1][0] - bb[0][0], bb[1][1] - bb[0][1], bb[1][2] - bb[0][2]].map((v) => Math.round(v * 10) / 10);
  report.push({ name, bbox: bb.map((p) => p.map((v) => Math.round(v * 10) / 10)), size: span, volume_cm3: Math.round(vol / 1000) });
  console.log(`${name}.stl  ${span.join('×')} mm  ${(vol / 1000).toFixed(0)} cm³`);
}
writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
console.log(`scris ${outDir}/report.json (${report.length} piese)`);
