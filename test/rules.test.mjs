import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/js/rules.mjs';

const S = (id, year, source = 'hitster') => ({ id, year, source, title: 'T' + id, artist: 'A' + id });

const songs = [
  S('a', 1980), S('b', 1990), S('c', 1975), S('d', 2000), S('e', 1960),
  S('f', 2010), S('g', 2020), S('h', 1965), S('i', 1985), S('j', 1995),
  S('p1', 2005, 'playlist'), S('p2', 2015, 'playlist'),
];

const seqRng = (seq) => {
  let i = 0;
  return () => (i < seq.length ? seq[i++] : 0.5);
};

test('createGame: 2 carduri de start distincte, priority = anul mai mic, faza idle', () => {
  // rng: 0 → ia primul element, 0 → iar primul de după excludere...
  const st = R.createGame({ songs, rng: () => 0 });
  assert.equal(st.phase, 'idle');
  assert.ok(st.timelines[0].length === 1 && st.timelines[1].length === 1);
  assert.notEqual(st.timelines[0][0], st.timelines[1][0]);
  assert.equal(st.used.length, 2);
  const y0 = songs.find((s) => s.id === st.timelines[0][0]).year;
  const y1 = songs.find((s) => s.id === st.timelines[1][0]).year;
  assert.equal(st.priority, y0 <= y1 ? 0 : 1);
});

test('drawSong: piesă nefolosită, faza listening', () => {
  let st = R.createGame({ songs, rng: seqRng([0.1, 0.2, 0.3]) });
  st = R.drawSong(st, songs, () => 0);
  assert.equal(st.phase, 'listening');
  assert.ok(st.current);
  assert.equal(st.used.length, 3);
  assert.equal(st.used.includes(st.current), true);
});

test('drawSong pe deck gol aruncă deck empty', () => {
  const st = { ...R.createGame({ songs: [S('x', 1970), S('y', 1980)], rng: () => 0 }), phase: 'idle' };
  assert.throws(() => R.drawSong(st, [S('x', 1970), S('y', 1980)], () => 0), /deck empty/);
});

test('launch: culoare deterministă din rng, faza catch', () => {
  let st = R.createGame({ songs, rng: () => 0 });
  st = R.drawSong(st, songs, () => 0);
  const launched = R.launch(st, () => 0.9);
  assert.equal(launched.phase, 'catch');
  assert.equal(launched.colour, 'yellow');
  assert.equal(R.launch(st, () => 0.01).colour, 'pink');
});

test('catchBy: faza challenge, catcher=answering, attempts 1', () => {
  let st = R.createGame({ songs, rng: () => 0 });
  st = R.drawSong(st, songs, () => 0);
  st = R.launch(st, () => 0);
  st = R.catchBy(st, 1);
  assert.equal(st.phase, 'challenge');
  assert.equal(st.catcher, 1);
  assert.equal(st.answering, 1);
  assert.equal(st.attempts, 1);
});

test('answer corect → place pentru echipa care răspunde', () => {
  let st = R.createGame({ songs, rng: () => 0 });
  st = R.drawSong(st, songs, () => 0);
  st = R.launch(st, () => 0);
  st = R.catchBy(st, 0);
  st = R.answer(st, true);
  assert.equal(st.phase, 'place');
  assert.equal(st.placementTeam, 0);
});

test('answer greșit → a doua șansă pentru cealaltă echipă', () => {
  let st = R.createGame({ songs, rng: () => 0.5 });
  st = R.drawSong(st, songs, () => 0);
  st = R.launch(st, () => 0);
  st = R.catchBy(st, 0);
  st = R.answer(st, false);
  assert.equal(st.phase, 'challenge');
  assert.equal(st.attempts, 2);
  assert.equal(st.answering, 1);
});

test('answer greșit de două ori → revealed, plasare ratată', () => {
  let st = R.createGame({ songs, rng: () => 0.5 });
  st = R.drawSong(st, songs, () => 0);
  st = R.launch(st, () => 0);
  st = R.catchBy(st, 0);
  st = R.answer(st, false);
  st = R.answer(st, false);
  assert.equal(st.phase, 'revealed');
  assert.deepEqual(st.last, { songId: st.current, correct: false, placed: false });
  assert.equal(st.placementTeam, null);
});

test('place valid între doi ani → acceptat, timeline actualizat', () => {
  let st = { ...R.createGame({ songs, rng: () => 0 }), phase: 'place', current: 'b', placementTeam: 0, timelines: [['a'], ['c']] };
  // a=1980, b=1990 → după 1980 e valid
  st = R.place(st, songs, 1);
  assert.equal(st.last.placed, true);
  assert.deepEqual(st.timelines[0], ['a', 'b']);
  assert.equal(st.phase, 'revealed');
});

test('place invalid → plasare ratată, timeline neschimbat', () => {
  let st = { ...R.createGame({ songs, rng: () => 0 }), phase: 'place', current: 'e', placementTeam: 1, timelines: [['a'], ['a']] };
  // e=1960 pus după 1980 e greșit
  st = R.place(st, songs, 1);
  assert.equal(st.last.placed, false);
  assert.deepEqual(st.timelines[1], ['a']);
});

test('an egal acceptat pe ambele părți', () => {
  const eq = [...songs, S('k', 1980)];
  let st = { ...R.createGame({ songs: eq, rng: () => 0 }), phase: 'place', current: 'k', placementTeam: 0, timelines: [['a'], ['a']] };
  assert.equal(R.validSlot(st, eq, 0), true);
  assert.equal(R.validSlot(st, eq, 1), true);
  assert.equal(R.place(st, eq, 0).timelines[0][0], 'k');
});

test('victorie la 8 carduri (start + 7 plasări)', () => {
  const timeline = ['c', 'e', 'a', 'i', 'b', 'j', 'd']; // 1975,1960... nu; construim crescător
  const start = ['e', 'h', 'c', 'a', 'i', 'b', 'j']; // 1960,1965,1975,1980,1985,1990,1995
  let st = { ...R.createGame({ songs, rng: () => 0 }), phase: 'place', current: 'd', placementTeam: 0, timelines: [start, ['a']] };
  st = R.place(st, songs, 7); // 2000 după 1995
  assert.equal(st.last.placed, true);
  assert.equal(st.phase, 'won');
  assert.equal(st.winner, 0);
  assert.equal(st.timelines[0].length, 8);
  void timeline;
});

test('nextRound resetează runda și întoarce idle', () => {
  let st = { ...R.createGame({ songs, rng: () => 0 }), phase: 'revealed', current: 'a', colour: 'pink', catcher: 0, answering: 0, attempts: 2, placementTeam: 0, last: { songId: 'a', correct: true, placed: true } };
  st = R.nextRound(st);
  assert.equal(st.phase, 'idle');
  assert.equal(st.current, null);
  assert.equal(st.colour, null);
  assert.equal(st.last, null);
});

test('missedCatch → listening cu culoarea păstrată, launch ulterior o păstrează', () => {
  let st = R.createGame({ songs, rng: () => 0 });
  st = R.drawSong(st, songs, () => 0);
  st = R.launch(st, () => 0.9); // yellow
  st = R.missedCatch(st);
  assert.equal(st.phase, 'listening');
  assert.equal(st.colour, 'yellow');
  const again = R.launch(st, () => 0.01); // ar vrea pink, dar păstrează yellow
  assert.equal(again.colour, 'yellow');
  assert.equal(again.phase, 'catch');
});

test('validSlot pe margini și în afara limitelor', () => {
  const st = { ...R.createGame({ songs, rng: () => 0 }), phase: 'place', current: 'e', placementTeam: 0, timelines: [['a'], ['b']] };
  assert.equal(R.validSlot(st, songs, 0), true); // 1960 înainte de 1980
  assert.equal(R.validSlot(st, songs, 1), false);
  assert.equal(R.validSlot(st, songs, -1), false);
  assert.equal(R.validSlot(st, songs, 5), false);
});

test('drawSong cu playlistShare:1 alege din playlist cât are piese, apoi cade pe hitster', () => {
  let st = { ...R.createGame({ songs, rng: () => 0 }), phase: 'idle', playlistShare: 1 };
  st = R.drawSong(st, songs, () => 0.42);
  assert.equal(songs.find((s) => s.id === st.current).source, 'playlist');
  st = R.drawSong({ ...st, phase: 'idle' }, songs, () => 0.42);
  assert.equal(songs.find((s) => s.id === st.current).source, 'playlist');
  assert.notEqual(st.used.at(-1), st.used.at(-2));
  // urnele playlist goale
  st = R.drawSong({ ...st, phase: 'idle' }, songs, () => 0.42);
  assert.equal(songs.find((s) => s.id === st.current).source, 'hitster');
  assert.equal(new Set(st.used).size, st.used.length);
});

test('3 echipe: 3 carduri de start, rotație până la a treia greșeală', () => {
  let st = R.createGame({ songs, names: ['A', 'B', 'C'], rng: () => 0 });
  assert.equal(st.names.length, 3);
  assert.equal(st.timelines.length, 3);
  assert.equal(st.used.length, 3);
  assert.equal(new Set(st.used).size, 3);
  st = R.drawSong(st, songs, () => 0);
  st = R.launch(st, () => 0);
  st = R.catchBy(st, 2);
  assert.equal(st.answering, 2);
  st = R.answer(st, false);
  assert.equal(st.attempts, 2);
  assert.equal(st.answering, 0);
  assert.equal(st.phase, 'challenge');
  st = R.answer(st, false);
  assert.equal(st.attempts, 3);
  assert.equal(st.answering, 1);
  st = R.answer(st, false);
  assert.equal(st.phase, 'revealed');
});

test('4 echipe: fiecare primește start; validSlot refuză echipa inexistentă', () => {
  const st = R.createGame({ songs, names: ['A', 'B', 'C', 'D'], rng: () => 0.1 });
  assert.equal(st.timelines.length, 4);
  assert.equal(new Set(st.used).size, 4);
  const bad = { ...st, phase: 'place', current: 'b', placementTeam: 4, timelines: [['a'], ['a'], ['a'], ['a']] };
  assert.equal(R.validSlot(bad, songs, 0), false);
  const good = { ...st, phase: 'place', current: 'b', placementTeam: 3, timelines: [['a'], ['a'], ['a'], ['a']] };
  assert.equal(R.validSlot(good, songs, 1), true);
  assert.equal(R.place(good, songs, 1).timelines[3].length, 2);
});

test('validSlot: 2017 nu poate fi pus înainte de 2013, iar vecin fără an în listă = respins (nu acceptat)', () => {
  const lib = [...songs, S('y13', 2013), S('y17', 2017)];
  const st = { ...R.createGame({ songs: lib, rng: () => 0 }), phase: 'place', current: 'y17', placementTeam: 0, timelines: [['i', 'y13', 'f'], ['a']] };
  // timeline [1985, 2013, 2010->f?] — folosim unul sortat: 1985, 2013, 2020
  const st2 = { ...st, timelines: [['i', 'y13', 'g'], ['a']] };
  assert.equal(R.validSlot(st2, lib, 1), false); // între 1985 și 2013 → 2017 nu încape
  assert.equal(R.validSlot(st2, lib, 0), false); // înainte de 1985
  assert.equal(R.validSlot(st2, lib, 2), true);  // între 2013 și 2020
  assert.equal(R.validSlot(st2, lib, 3), false); // după 2020
  // vecin cu an necunoscut (nu e în lista de piese) → respins, nu acceptat pe încredere
  assert.equal(R.validSlot(st2, songs.filter((s) => s.id !== 'y13'), 2), false);
  assert.equal(R.validSlot(st2, songs.filter((s) => s.id !== 'y13'), 1), false);
});
