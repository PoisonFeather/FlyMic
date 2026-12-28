import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswer, checkArtist, normTitle, normArtist, scoreAnswer } from '../public/js/answer.mjs';

test('titlu: fără diacritice și fără paranteze', () => {
  assert.equal(normTitle('Bună Dimineața (feat. X) [Live]'), 'buna dimineata');
  assert.equal(normTitle('Ready to Die (2005 Remaster)'), 'ready to die');
  assert.equal(normTitle('Song - Radio Edit'), 'song');
  assert.ok(checkAnswer('title', 'buna dimineata', 'Bună Dimineața'));
  assert.ok(checkAnswer('title', 'Ready to die', 'Ready to Die (2005 Remaster)'));
});

test('titlu: greșeli mici de tastare trec', () => {
  assert.ok(checkAnswer('title', 'smells like teen spirt', 'Smells Like Teen Spirit'));
  assert.ok(checkAnswer('title', 'bohemian rapsody', 'Bohemian Rhapsody'));
  assert.ok(checkAnswer('title', 'lose yourself', 'Lose Yourself'));
});

test('titlu: răspuns parțial sau greșit nu trece', () => {
  assert.equal(checkAnswer('title', 'teen spirit', 'Smells Like Teen Spirit'), false);
  assert.equal(checkAnswer('title', 'lose', 'Lose Yourself'), false);
  assert.equal(checkAnswer('title', 'bohemian', 'Bohemian Rhapsody'), false);
  assert.equal(checkAnswer('title', 'something else entirely', 'Lose Yourself'), false);
  assert.equal(checkAnswer('title', '', 'Lose Yourself'), false);
});

test('artist: punctuație și listă de interpreți', () => {
  assert.equal(normArtist('The Notorious B.I.G.'), 'the notorious b i g');
  assert.ok(checkArtist('notorious big', 'The Notorious B.I.G.'));
  assert.ok(checkArtist('ac/dc', 'AC/DC'));
  assert.ok(checkArtist('david guetta', 'David Guetta & Bebe Rexha'));
  assert.ok(checkArtist('Timbaland', 'Timbaland'));
  assert.equal(checkArtist('metallica', 'Nirvana'), false);
  assert.equal(checkArtist('nirvanna', 'Nirvana'), true); // aproape
});

test('scor: 0..1 și monoton', () => {
  assert.equal(scoreAnswer('title', 'x', ''), 0);
  assert.ok(scoreAnswer('title', 'lose yourself', 'Lose Yourself') >= 1);
  assert.ok(scoreAnswer('title', 'lose yoursel', 'Lose Yourself') > 0.9);
});
