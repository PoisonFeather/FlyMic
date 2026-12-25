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

test('group: multi-artist = grupă, artistTypes peste raw, vot majoritar, heuristică, _artists, artistExtra', () => {
  const catalog = { songs: [
    { id: 'm1', title: 'Duet', artist: 'Daft Punk feat. Pharrell', year: 2001, group: false },
    { id: 'm2', title: 'K1', artist: 'Korn', year: 1999, group: false },
    { id: 'm3', title: 'K2', artist: 'Korn', year: 2000, group: true },
    { id: 'm4', title: 'K3', artist: 'Korn', year: 2002, group: true },
    { id: 'm5', title: 'Carp', artist: 'The Carpenters', year: 1970, group: false },
    { id: 'm6', title: 'Slay', artist: 'Slayer', year: 1986, group: false },
    { id: 'm7', title: 'Mad', artist: 'Madonna', year: 1984, group: true },
    { id: 'm8', title: 'Suede1', artist: 'Suede', year: 1996, group: false },
    { id: 'm9', title: 'Solo', artist: 'Ed Sheeran', year: 2017, group: true },
  ] };
  const pool = buildPool({
    catalog,
    artistTypes: { artists: { madonna: { group: false }, 'ed sheeran': { group: false } } },
    artistExtra: { suede: { group: true } },
    overrides: { _artists: { slayer: { group: true } } },
  });
  const g = Object.fromEntries(pool.map(s => [s.id, s.group]));
  assert.equal(g.m1, true, 'feat → grupă');
  assert.equal(g.m2, true, 'vot majoritar Korn');
  assert.equal(g.m5, true, 'heuristica The');
  assert.equal(g.m6, true, '_artists override');
  assert.equal(g.m7, false, 'artistTypes peste raw');
  assert.equal(g.m8, true, 'artistExtra');
  assert.equal(g.m9, false, 'artistTypes solo');
});
