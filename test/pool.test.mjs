import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTitle, buildPool } from '../server/pool.mjs';

test('normalizeTitle curăță diacritice, remaster și feat', () => {
  assert.equal(normalizeTitle('  Cântec (Remastered 2011) feat. X '), 'cantec');
});

test('buildPool: group din artistTypes, year din yearOverrides, overrides manuale, dedupe, filtru an, playlist', () => {
  const catalog = { songs: [
    { id: 's1', title: 'Call Me', artist: 'Blondie', year: 1980, group: false, art: 'a', deezerId: 1, isrc: 'I1' },
    { id: 's2', title: 'Make It Easy on Yourself', artist: 'The Walker Brothers', year: 1951, group: true, art: 'b', deezerId: 2, isrc: 'I2' },
    { id: 's3', title: 'Fara an', artist: 'X', year: 1900, group: false, art: null, deezerId: null, isrc: null },
    { id: 's4', title: 'Duplicat', artist: 'Y', year: 2000, group: false, art: null, deezerId: null, isrc: null },
  ]};
  const artistTypes = { artists: { 'blondie': { group: true } } };
  const yearOverrides = { songs: { 'make it easy on yourself|the walker brothers': 1965 } };
  const overrides = { s4: { year: 2001 } };
  const playlist = [
    { title: 'Duplicat', artist: 'Y', year: 2000, group: false },
    { title: 'Piesa Mea', artist: 'Ar', year: 2010, group: true },
    { title: 'Fara an', artist: 'Z', year: null, group: false },
  ];
  const pool = buildPool({ catalog, artistTypes, yearOverrides, overrides, playlist });
  const byId = Object.fromEntries(pool.map(s => [s.id, s]));
  assert.equal(pool.length, 4); // s1, s2, s4(2001), + piesa playlist
  assert.equal(byId.s1.group, true);
  assert.equal(byId.s2.year, 1965);
  assert.equal(byId.s4.year, 2001);
  const mine = pool.find(s => s.source === 'playlist');
  assert.equal(mine.title, 'Piesa Mea');
  assert.equal(mine.year, 2010);
  assert.ok(mine.id.startsWith('p-'));
  assert.equal(pool.filter(s => s.title === 'Duplicat').length, 1);
});
