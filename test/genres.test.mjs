import test from 'node:test';
import assert from 'node:assert/strict';
import { normGenre } from '../server/genres.mjs';

test('normGenre: genuri iTunes uzuale', () => {
  assert.equal(normGenre('Pop'), 'pop');
  assert.equal(normGenre('Hip-Hop/Rap'), 'hiphop');
  assert.equal(normGenre('Dance'), 'electronic');
  assert.equal(normGenre('R&B/Soul'), 'rnb');
  assert.equal(normGenre('Rock'), 'rock');
  assert.equal(normGenre('Alternative'), 'indie');
  assert.equal(normGenre('Singer/Songwriter'), 'folk');
  assert.equal(normGenre('Soundtrack'), 'film');
});

test('normGenre: latin include genurile mexicane', () => {
  assert.equal(normGenre('Música Mexicana'), 'latin');
  assert.equal(normGenre('Regional Mexicano'), 'latin');
  assert.equal(normGenre('Corridos Tumbados'), 'latin');
});

test('normGenre: gol / necunoscut → null', () => {
  assert.equal(normGenre(''), null);
  assert.equal(normGenre(null), null);
  assert.equal(normGenre('Audiobooks'), null);
});
