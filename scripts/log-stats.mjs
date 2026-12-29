#!/usr/bin/env node
// Sumar peste jurnalul de evenimente din data/logs/events-*.jsonl
// Usage: node scripts/log-stats.mjs [--data DIR] [--day YYYY-MM-DD] [--room CODE]
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const DATA = path.resolve(arg('--data', process.env.FLYMIC_DATA_DIR || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data')));
const day = arg('--day', null);
const room = arg('--room', null);

const dir = path.join(DATA, 'logs');
let files = [];
try { files = (await readdir(dir)).filter((f) => f.startsWith('events-') && f.endsWith('.jsonl')); } catch {}
if (day) files = files.filter((f) => f.includes(day));

const ev = [];
for (const f of files.sort()) {
  const txt = await readFile(path.join(dir, f), 'utf8');
  for (const line of txt.split('\n')) {
    if (!line.trim()) continue;
    try { ev.push(JSON.parse(line)); } catch {}
  }
}

const codeOf = (e) => (String(e.p || '').match(/^\/room\/([A-Z0-9]{4})/) || [])[1] || null;
const filtered = room ? ev.filter((e) => codeOf(e) === room.toUpperCase()) : ev;

const rooms = new Set(filtered.filter((e) => e.p === '/room' && e.st === 200).map((e) => e.room || e.code).filter(Boolean));
const created = filtered.filter((e) => e.m === 'POST' && e.p === '/room' && e.st === 200).length;
const joined = filtered.filter((e) => /\/join$/.test(e.p || '') && e.st === 200);
const buzz = filtered.filter((e) => /\/buzz$/.test(e.p || ''));
const answers = filtered.filter((e) => /\/answer$/.test(e.p || '') && e.st === 200);
const dunno = filtered.filter((e) => /\/dunno$/.test(e.p || '') && e.st === 200);
const states = filtered.filter((e) => /\/state$/.test(e.p || '') && e.m === 'POST' && e.st === 200);
const byPhase = {};
for (const e of states) byPhase[e.phase || 'clear'] = (byPhase[e.phase || 'clear'] || 0) + 1;
const byStatus = {};
for (const e of filtered) byStatus[e.st] = (byStatus[e.st] || 0) + 1;
const uas = {};
for (const e of filtered) { const k = String(e.ua || '?').slice(0, 28); uas[k] = (uas[k] || 0) + 1; }
const roomsActive = new Set(filtered.map(codeOf).filter(Boolean));
const answerOk = answers.filter((e) => e.ok === true).length;

console.log(`fișiere: ${files.length} | linii: ${ev.length} | filtrate: ${filtered.length}`);
console.log(`camere: ${created} create, ${roomsActive.size} active în log`);
console.log(`join-uri reușite: ${joined.length} (${new Set(joined.map((e) => e.name)).size} nume distincte)`);
console.log(`buzz: ${buzz.length} | răspunsuri: ${answers.length} (ok: ${answerOk}) | „nu știu": ${dunno.length}`);
console.log(`tranziții de fază: ${JSON.stringify(byPhase)}`);
console.log(`coduri HTTP: ${JSON.stringify(byStatus)}`);
console.log(`user-agent: ${JSON.stringify(uas)}`);
if (room) {
  console.log(`\ncamera ${room.toUpperCase()}: ${filtered.length} evenimente`);
  for (const e of filtered.slice(-40)) console.log(`${e.ts.slice(11, 19)} ${e.m} ${e.p} ${e.st}${e.name ? ' · ' + e.name : ''}${e.phase ? ' · ' + e.phase : ''}${e.guess !== undefined ? ' · „' + String(e.guess).slice(0, 30) + '"' : ''}`);
}
