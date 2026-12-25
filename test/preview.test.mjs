import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPreviewService } from '../server/preview.mjs';

const song = { id: 's1', title: 'Call Me', artist: 'Blondie', deezerId: 3153265 };

function tmpDir() {
  return mkdtempSync(path.join(os.tmpdir(), 'flymic-prev-'));
}

function itunesResult(over = {}) {
  return {
    trackName: 'Call Me',
    artistName: 'Blondie',
    previewUrl: 'https://itunes/preview.m4a',
    ...over,
  };
}

test('deezerId: descarcă preview mp3 și reapelarea nu mai face fetch', async () => {
  const dataDir = tmpDir();
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('api.deezer.com/track/3153265')) {
      return new Response(JSON.stringify({ preview: 'https://cdn.deezer/p.mp3' }), { status: 200 });
    }
    if (String(url) === 'https://cdn.deezer/p.mp3') {
      return new Response(Buffer.from('mp3bytes'), { status: 200 });
    }
    throw new Error('unexpected ' + url);
  };
  const svc = createPreviewService({ dataDir, fetchImpl: fakeFetch });
  const r1 = await svc.resolve(song);
  assert.equal(r1.available, true);
  assert.equal(r1.source, 'deezer');
  assert.equal(r1.mime, 'audio/mpeg');
  assert.ok(existsSync(r1.file));
  assert.equal(readFileSync(r1.file, 'utf8'), 'mp3bytes');
  const n = calls.length;
  const r2 = await svc.resolve(song);
  assert.equal(r2.available, true);
  assert.equal(r2.file, r1.file);
  assert.equal(calls.length, n, 'al doilea resolve trebuie să vină din cache');
});

test('fără deezerId: cade pe iTunes Search cu potrivire bună', async () => {
  const dataDir = tmpDir();
  const calls = [];
  const fakeFetch = async (url) => {
    calls.push(String(url));
    const u = String(url);
    if (u.startsWith('https://itunes.apple.com/search')) {
      return new Response(JSON.stringify({ results: [itunesResult(), itunesResult({ trackName: 'Altă Piesă', artistName: 'Alt Artist' })] }), { status: 200 });
    }
    if (u === 'https://itunes/preview.m4a') {
      return new Response(Buffer.from('m4abytes'), { status: 200 });
    }
    throw new Error('unexpected ' + url);
  };
  const svc = createPreviewService({ dataDir, fetchImpl: fakeFetch });
  const r = await svc.resolve({ id: 's2', title: 'Call Me', artist: 'Blondie', deezerId: null });
  assert.equal(r.available, true);
  assert.equal(r.source, 'itunes');
  assert.equal(r.mime, 'audio/mp4');
  assert.equal(readFileSync(r.file, 'utf8'), 'm4abytes');
});

test('nimic găsit → available:false + cache negativ', async () => {
  const dataDir = tmpDir();
  const fakeFetch = async (url) => {
    const u = String(url);
    if (u.includes('api.deezer.com/track/9')) return new Response('{}', { status: 200 });
    if (u.startsWith('https://itunes.apple.com/search')) return new Response(JSON.stringify({ results: [] }), { status: 200 });
    if (u.startsWith('https://api.deezer.com/search')) return new Response(JSON.stringify({ data: [] }), { status: 200 });
    throw new Error('unexpected ' + url);
  };
  const svc = createPreviewService({ dataDir, fetchImpl: fakeFetch });
  const r = await svc.resolve({ id: 's3', title: 'Nimic', artist: 'Nimeni', deezerId: 9 });
  assert.equal(r.available, false);
  const meta = JSON.parse(readFileSync(path.join(dataDir, 'previews', 's3.json'), 'utf8'));
  assert.equal(meta.available, false);
});

test('rezultat iTunes cu titlu complet diferit e respins', async () => {
  const dataDir = tmpDir();
  const fakeFetch = async (url) => {
    const u = String(url);
    if (u.startsWith('https://itunes.apple.com/search')) {
      return new Response(JSON.stringify({ results: [itunesResult({ trackName: 'Another Song', artistName: 'Someone' })] }), { status: 200 });
    }
    if (u.startsWith('https://api.deezer.com/search')) return new Response(JSON.stringify({ data: [] }), { status: 200 });
    throw new Error('unexpected ' + url);
  };
  const svc = createPreviewService({ dataDir, fetchImpl: fakeFetch });
  const r = await svc.resolve({ id: 's4', title: 'Call Me', artist: 'Blondie', deezerId: null });
  assert.equal(r.available, false);
});
