import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpotifyEmbed, parseAppleMusicPage, detectPlaylistUrl } from '../server/playlist.mjs';

test('parseSpotifyEmbed extrage nume + track-uri', () => {
  const html = readFileSync(new URL('./fixtures/spotify-embed.html', import.meta.url), 'utf8');
  const r = parseSpotifyEmbed(html);
  assert.equal(r.name, 'Test List');
  assert.deepEqual(r.tracks, [
    { title: 'Song A', artist: 'Artist A', spotifyId: 'abc123' },
    { title: 'Song B', artist: 'Artist B', spotifyId: 'def456' },
  ]);
});

test('parseAppleMusicPage extrage track cu year', () => {
  const html = readFileSync(new URL('./fixtures/apple-playlist.html', import.meta.url), 'utf8');
  const r = parseAppleMusicPage(html);
  assert.equal(r.name, 'Apple Test');
  assert.equal(r.tracks.length, 1);
  assert.deepEqual(r.tracks[0], { title: 'Song C', artist: 'Band C', album: 'Alb', year: 1987, appleId: null });
});

test('parseAppleMusicPage: JSON-LD real (fără artist) → păstrează appleId din url', () => {
  const html = readFileSync(new URL('./fixtures/apple-real.html', import.meta.url), 'utf8');
  const r = parseAppleMusicPage(html);
  assert.equal(r.name, 'Top 100: USA');
  assert.equal(r.tracks.length, 2);
  assert.deepEqual(r.tracks[0], { title: 'All I Want for Christmas Is You', artist: '', album: null, year: null, appleId: '585972803' });
  assert.equal(r.tracks[1].appleId, '1440935468');
});

test('detectPlaylistUrl', () => {
  assert.equal(detectPlaylistUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=x'), 'spotify');
  assert.equal(detectPlaylistUrl('https://music.apple.com/ro/playlist/test-pl/pl.u-abc'), 'apple');
  assert.equal(detectPlaylistUrl('https://example.com/playlist'), null);
});
