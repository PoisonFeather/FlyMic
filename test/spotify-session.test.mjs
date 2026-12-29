import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.mjs';

const songs = [
  { id: 's1', title: 'Call Me', artist: 'Blondie', year: 1980, group: true, genre: 'rock', source: 'hitster' },
  { id: 's2', title: 'Heart of Glass', artist: 'Blondie', year: 1978, group: true, genre: 'rock', source: 'hitster' },
  { id: 's3', title: 'Dup A', artist: 'Dup', year: 1990, group: false, genre: 'rock', source: 'hitster' },
  { id: 's4', title: 'Dup B', artist: 'Dup', year: 1991, group: false, genre: 'rock', source: 'hitster' },
  { id: 's5', title: 'Dup C', artist: 'Dup', year: 1992, group: false, genre: 'pop', source: 'hitster' },
];

async function withServer(fn) {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'flymic-sp-'));
  mkdirSync(path.join(dataDir, 'spotify'), { recursive: true });
  const app = createApp({ dataDir, songs });
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    await fn(base, dataDir);
  } finally {
    await new Promise((r) => srv.close(r));
  }
}

test('sesiunea Spotify: genul lipsă vine din bibliotecă și din sesiune, cel existent rămâne', async () => {
  await withServer(async (base, dataDir) => {
    const key = 'abcdefabcdef';
    const arr = [
      { title: 'Call Me (Remastered)', artist: 'Blondie', year: 1980 }, // titlu|artist → rock
      { title: 'New Song', artist: 'Blondie', year: 2000 }, // artist → rock (bibliotecă)
      { title: 'Mystery', artist: 'Dup', year: 2001 }, // artist mixt: dominant rock (2 vs 1), nu primul văzut
      { title: 'Explicit1', artist: 'Dup', year: 2002, genre: 'pop' }, // rămâne pop
      { title: 'SG1', artist: 'SessionOnly', year: 2005, genre: 'hiphop' },
      { title: 'SG2', artist: 'SessionOnly', year: 2006 }, // completat din sesiune → hiphop
      { title: 'Raw', artist: 'Zed', year: 2007, genre: 'Hip-Hop/Rap' }, // normalizat → hiphop
      { title: 'Mex', artist: 'Zed2', year: 2008, genre: 'Música Mexicana' }, // → latin
      { title: 'None', artist: 'Ghost', year: 2009 }, // rămâne null
    ];
    writeFileSync(path.join(dataDir, 'spotify', `${key}.json`), JSON.stringify(arr));
    const r = await fetch(`${base}/api/spotify/${key}`);
    assert.equal(r.status, 200);
    const { songs: out } = await r.json();
    const g = (t) => out.find((x) => x.title === t).genre;
    assert.equal(g('Call Me (Remastered)'), 'rock');
    assert.equal(g('New Song'), 'rock');
    assert.equal(g('Mystery'), 'rock');
    assert.equal(g('Explicit1'), 'pop');
    assert.equal(g('SG1'), 'hiphop');
    assert.equal(g('SG2'), 'hiphop');
    assert.equal(g('Raw'), 'hiphop');
    assert.equal(g('Mex'), 'latin');
    assert.equal(g('None'), null);
    assert.equal(out.length, 9);
  });
});
