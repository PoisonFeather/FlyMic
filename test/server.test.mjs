import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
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

test('artist-art: caută pe Deezer, cachează pe disc, 404 pentru necunoscut', async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x01, 0xd9]);
  const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.startsWith('https://api.deezer.com/search/artist')) {
      calls.push(u);
      if (u.includes('Blondie')) {
        return json({ data: [{ id: 7, name: 'Blondie', picture_big: 'https://cdn-images.dzcdn.net/images/artist/abc/500x500-000000-80-0-0.jpg', picture_medium: 'https://cdn-images.dzcdn.net/images/artist/abc/250x250-000000-80-0-0.jpg' }] });
      }
      return json({ data: [] });
    }
    if (u.startsWith('https://cdn-images.dzcdn.net/')) {
      calls.push(u);
      return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    return realFetch(url, opts);
  };
  try {
    await withServer(async (base, dataDir) => {
      const r = await fetch(`${base}/api/artist-art?name=Blondie`);
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('content-type'), 'image/jpeg');
      assert.equal((await r.arrayBuffer()).byteLength, jpeg.length);
      // a doua cerere (altă capitalizare) vine din cache, fără Deezer
      const r2 = await fetch(`${base}/api/artist-art?name=blondie`);
      assert.equal(r2.status, 200);
      assert.equal(calls.filter((u) => u.startsWith('https://api.deezer.com')).length, 1);
      assert.ok(existsSync(path.join(dataDir, 'artist-art')));
      // necunoscut → 404 + cache negativ (a doua oară nu mai întreabă Deezer)
      const nf = await fetch(`${base}/api/artist-art?name=Nimeni%20Nicaieri`);
      assert.equal(nf.status, 404);
      const nf2 = await fetch(`${base}/api/artist-art?name=Nimeni%20Nicaieri`);
      assert.equal(nf2.status, 404);
      assert.equal(calls.filter((u) => u.startsWith('https://api.deezer.com')).length, 2);
      // nume lipsă/prea scurt → 400
      assert.equal((await fetch(`${base}/api/artist-art?name=`)).status, 400);
      assert.equal((await fetch(`${base}/api/artist-art?name=a`)).status, 400);
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('artist-art: nume de colaborare („X x Y") cade pe primul artist', async () => {
  const realFetch = globalThis.fetch;
  const calls = [];
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.startsWith('https://api.deezer.com/search/artist')) {
      calls.push(u);
      if (u.includes('Cineva')) return json({ data: [] });
      if (u.includes('Blondie')) return json({ data: [{ id: 7, name: 'Blondie', picture_big: 'https://cdn-images.dzcdn.net/images/artist/abc/500x500.jpg' }] });
      return json({ data: [] });
    }
    if (u.startsWith('https://cdn-images.dzcdn.net/')) return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    return realFetch(url, opts);
  };
  try {
    await withServer(async (base) => {
      const r = await fetch(`${base}/api/artist-art?name=${encodeURIComponent('Blondie x Alt Cineva')}`);
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('content-type'), 'image/jpeg');
      assert.equal(calls.filter((u) => u.startsWith('https://api.deezer.com')).length, 2);
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('artist-art: eroarea Deezer (cotă) nu scrie cache negativ, se reia după', async () => {
  const realFetch = globalThis.fetch;
  let mode = 'quota';
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.startsWith('https://api.deezer.com/search/artist')) {
      if (mode === 'quota') return json({ error: { type: 'Quota limit exceeded', message: 'Quota limit exceeded', code: 4 } });
      return json({ data: [{ id: 9, name: 'Nina', picture_medium: 'https://cdn-images.dzcdn.net/images/artist/x/250x250.jpg' }] });
    }
    if (u.startsWith('https://cdn-images.dzcdn.net/')) return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    return realFetch(url, opts);
  };
  try {
    await withServer(async (base, dataDir) => {
      const r1 = await fetch(`${base}/api/artist-art?name=Nina`);
      assert.equal(r1.status, 502);
      assert.equal(existsSync(path.join(dataDir, 'artist-art')), false);
      mode = 'ok';
      const r2 = await fetch(`${base}/api/artist-art?name=Nina`);
      assert.equal(r2.status, 200);
      assert.equal(r2.headers.get('content-type'), 'image/jpeg');
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('artist-art: cache vechi fără .bin pozitiv nu blochează, nume cu doar punctuație → 400', async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.startsWith('https://api.deezer.com/search/artist')) {
      calls++;
      return new Response(JSON.stringify({ data: [{ id: 5, name: 'Zaz', picture_medium: 'https://cdn-images.dzcdn.net/images/artist/z/250x250.jpg' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.startsWith('https://cdn-images.dzcdn.net/')) return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    return realFetch(url, opts);
  };
  try {
    await withServer(async (base, dataDir) => {
      assert.equal((await fetch(`${base}/api/artist-art?name=..`)).status, 400);
      assert.equal((await fetch(`${base}/api/artist-art?name=??`)).status, 400);
      const r = await fetch(`${base}/api/artist-art?name=Zaz`);
      assert.equal(r.status, 200);
      // meta pozitiv fără .bin (ex. .bin șters) → se re-descarcă, nu 404 permanent
      const dir = path.join(dataDir, 'artist-art');
      for (const f of readdirSync(dir)) if (f.endsWith('.bin')) unlinkSync(path.join(dir, f));
      const r2 = await fetch(`${base}/api/artist-art?name=Zaz`);
      assert.equal(r2.status, 200);
      assert.equal(calls, 2);
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});
