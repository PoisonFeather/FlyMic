import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.mjs';

const songs = [
  { id: 's1', title: 'Call Me', artist: 'Blondie', year: 1980, group: true, art: null, deezerId: 1, isrc: 'I1', source: 'hitster' },
  { id: 's2', title: 'Altă', artist: 'X', year: 1990, group: false, art: null, deezerId: null, isrc: null, source: 'hitster' },
];

async function withServer(fn, previewService) {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'flymic-srv-'));
  const app = createApp({ dataDir, songs, previewService });
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    await fn(base, dataDir);
  } finally {
    await new Promise((r) => srv.close(r));
  }
}

test('health + catalog', async () => {
  await withServer(async (base) => {
    const h = await fetch(`${base}/api/health`);
    assert.equal(h.status, 200);
    assert.deepEqual(await h.json(), { ok: true, songs: 2 });
    const c = await fetch(`${base}/api/catalog`);
    assert.equal(c.status, 200);
    const j = await c.json();
    assert.equal(j.count, 2);
    assert.equal(j.songs[0].deezerId, undefined);
    assert.equal(j.songs[0].title, 'Call Me');
  });
});

test('catalog gzip când clientul acceptă gzip', async () => {
  await withServer(async (base) => {
    const r = await fetch(`${base}/api/catalog`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(r.headers.get('content-encoding'), 'gzip');
    const j = await r.json();
    assert.equal(j.count, 2);
  });
});

test('preview inexistent și path traversal → 404', async () => {
  await withServer(async (base) => {
    const a = await fetch(`${base}/api/preview/nu-exista`);
    assert.equal(a.status, 404);
    assert.deepEqual(await a.json(), { error: 'unavailable' });
    const b = await fetch(`${base}/api/preview/..%2F..%2Fetc%2Fpasswd`);
    assert.equal(b.status, 404);
  });
});

test('preview servit din previewService cu content-type audio', async () => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'flymic-audio-'));
  const file = path.join(tmp, 's1.mp3');
  writeFileSync(file, Buffer.from('ID3fakeaudio'));
  const svc = {
    async resolve(song) {
      return song.id === 's1' ? { available: true, file, mime: 'audio/mpeg', source: 'deezer' } : { available: false };
    },
    prefetch() {},
  };
  await withServer(async (base) => {
    const r = await fetch(`${base}/api/preview/s1`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'audio/mpeg');
    assert.equal(await r.text(), 'ID3fakeaudio');
    const miss = await fetch(`${base}/api/preview/s2`);
    assert.equal(miss.status, 404);
  }, svc);
});

test('art lipsă → 404', async () => {
  await withServer(async (base) => {
    const r = await fetch(`${base}/api/art/s1`);
    assert.equal(r.status, 404);
    assert.deepEqual(await r.json(), { error: 'noart' });
  });
});

test('reloadPool încarcă catalogul nou la cald', async () => {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), 'flymic-srv-'));
  const app = createApp({ dataDir, songs, previewService: { resolve: async () => ({ available: false }), prefetch() {} } });
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    assert.equal((await (await fetch(`${base}/api/health`)).json()).songs, 2);
    app.locals.reloadPool([...songs, { id: 's3', title: 'Nou', artist: 'Z', year: 2001, group: false, art: null, deezerId: null, isrc: null, source: 'hitster' }]);
    assert.equal((await (await fetch(`${base}/api/health`)).json()).songs, 3);
    const cat = await (await fetch(`${base}/api/catalog`)).json();
    assert.equal(cat.count, 3);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});
