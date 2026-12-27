import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlist, libraryTracks } from '../server/libraryxml.mjs';

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple Computer//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Tracks</key>
  <dict>
    <key>1</key>
    <dict>
      <key>Track ID</key><integer>1</integer>
      <key>Name</key><string>Bohemian Rhapsody (Official Video)</string>
      <key>Artist</key><string>Queen</string>
      <key>Year</key><integer>1975</integer>
      <key>Kind</key><string>Apple Music AAC audio file</string>
    </dict>
    <key>2</key>
    <dict>
      <key>Track ID</key><integer>2</integer>
      <key>Name</key><string>Bohemian Rhapsody</string>
      <key>Artist</key><string>Queen</string>
      <key>Year</key><integer>1975</integer>
    </dict>
    <key>3</key>
    <dict>
      <key>Track ID</key><integer>3</integer>
      <key>Name</key><string>Live Clip</string>
      <key>Artist</key><string>Somebody</string>
      <key>Year</key><integer>2001</integer>
      <key>Kind</key><string>MPEG-4 video file</string>
    </dict>
    <key>4</key>
    <dict>
      <key>Track ID</key><integer>4</integer>
      <key>Name</key><string>Fara An</string>
      <key>Artist</key><string>Daft Punk</string>
    </dict>
    <key>5</key>
    <dict>
      <key>Track ID</key><integer>5</integer>
      <key>Name</key><string>Cu Release Date</string>
      <key>Artist</key><string>Blondie</string>
      <key>Release Date</key><string>1999-05-04T07:00:00Z</string>
    </dict>
    <key>6</key>
    <dict>
      <key>Track ID</key><integer>6</integer>
      <key>Name</key><string>Duet &amp; Dragoste</string>
      <key>Artist</key><string>Ed Sheeran &amp; Beyoncé</string>
      <key>Year</key><integer>2017</integer>
    </dict>
  </dict>
</dict>
</plist>`;

test('parsePlist citește dict/array/string/integer/entități', () => {
  const o = parsePlist(SAMPLE);
  const t = o.Tracks['1'];
  assert.equal(t.Name, 'Bohemian Rhapsody (Official Video)');
  assert.equal(t.Year, 1975);
  assert.equal(o.Tracks['6'].Artist, 'Ed Sheeran & Beyoncé');
});

test('libraryTracks: curăță titlul, sare video, fallback Release Date, dedupe, group', () => {
  const r = libraryTracks(SAMPLE, { artistTypes: { artists: { queen: { group: true } } } });
  const titles = r.tracks.map((t) => `${t.title}|${t.artist}|${t.year}|${t.group}`);
  assert.deepEqual(titles, [
    'Bohemian Rhapsody|Queen|1975|true',
    'Cu Release Date|Blondie|1999|false',
    'Duet & Dragoste|Ed Sheeran & Beyoncé|2017|true',
  ]);
  assert.equal(r.stats.kept, 3);
  assert.equal(r.stats.skippedNoYear, 1); // „Fara An" fără niciun an
});
