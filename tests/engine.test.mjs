import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join, act, tick, nextAt, view, living, progress, mayLink, replay, Refuse } from '../lib/engine.js';
import { TASKS, byLen } from '../public/js/catalog.js';
import { describe, layout, roomsOf, spreadHouse } from '../public/js/house.js';
import { breach, cellOf, gridOf, inZone, sizeOf, spotName, spread } from '../public/js/zone.js';

function game(n = 6, settings = {}) {
  const s = create('12345', { uid: 'h' }, 0), g = { s, t: 1000 };
  g.host = (a, m = {}) => act(s, { kind: 'host' }, { a, ...m }, g.t); g.do = (p, a, m = {}) => act(s, { kind: 'player', id: p.id }, { a, ...m }, g.t); g.go = (ms) => { const end = g.t + ms; for (let k = 0; k < 50; k++) { const at = nextAt(s); if (!at || at > end) break; g.t = Math.max(g.t, at); tick(s, g.t); } g.t = end; };
  g.view = (p) => { s.now = g.t; return view(s, { kind: 'player', id: p.id }); }; g.role = (r) => living(s).filter((p) => p.role === r); g.no = (key, fn) => assert.throws(fn, (e) => e instanceof Refuse && e.message === key, key);
  for (let i = 0; i < n; i++) join(s, `u${i}`, `P${i}`); g.host('settings', { v: settings }); g.start = () => { g.host('start'); g.go(8000 + 200000); return g; }; return g;
}

test('names and colors never clash, and the same account gets its player back', () => {
  const g = game(0); const a = join(g.s, 'a', 'דני', 3), b = join(g.s, 'b', 'דני', 3); assert.notEqual(a.name, b.name); assert.notEqual(a.color, b.color); assert.equal(join(g.s, 'a', 'דני'), a);
  for (let i = 0; i < 18; i++) join(g.s, `x${i}`, 'x'); assert.equal(new Set(Object.values(g.s.players).map((p) => p.color)).size, 20); g.no('e_full', () => join(g.s, 'z', 'z'));
});
test('tasks: right amounts, no repeats for a player, different between players, all from placed stations', () => {
  const g = game(8, { short: 3, medium: 2, long: 2 }).start(), ids = new Set(g.s.stations.map((x) => x.id)), sets = new Set();
  for (const p of Object.values(g.s.players)) { const t = p.tasks.map((x) => x.id); assert.equal(new Set(t).size, 7); for (const [l, n] of [['s', 3], ['m', 2], ['l', 2]]) assert.equal(t.filter((x) => TASKS[x].len === l).length, n); assert.ok(t.every((x) => ids.has(x))); sets.add(t.sort().join()); }
  assert.ok(sets.size > 3);
});
test('the drawn stations keep their place when settings change', () => { const g = game(3); g.host('map', { v: { kind: 'image' } }); const id = g.s.stations[0].id; g.host('station', { id, x: .5, y: .2, desc: 'מטבח' }); g.host('settings', { v: { short: 4 } }); assert.deepEqual(g.s.stations.find((x) => x.id === id), { id, x: .5, y: .2, desc: 'מטבח' }); });
test('kill, body, scan, meeting, vote, ejection, crew wins', () => {
  const g = game(6).start(), [imp] = g.role('impostor'), [v, w, ...rest] = g.role('crew');
  g.do(v, 'killed'); assert.equal(v.death.by, imp.id); assert.equal(g.view(w).players.find((p) => p.id === v.id).dead, false, 'nobody else learns of the death'); assert.equal(g.view(w).players.find((p) => p.id === imp.id).role, undefined);
  g.no('e_cooldown', () => g.do(w, 'killed')); g.no('e_nobody', () => g.do(w, 'report', { token: 'nope' })); const { token } = g.view(v).me; assert.ok(token); assert.equal(g.view(w).me.token, undefined);
  g.do(w, 'report', { token }); assert.equal(g.s.phase, 'meeting'); assert.equal(g.view(w).players.find((p) => p.id === v.id).dead, true); assert.equal(g.view(v).full, true);
  g.no('e_notnow', () => g.do(w, 'vote', { id: imp.id })); g.go(60000); assert.equal(g.s.meeting.stage, 'vote'); g.no('e_dead', () => g.do(v, 'vote', { id: imp.id }));
  for (const p of [w, ...rest]) g.do(p, 'vote', { id: imp.id }); assert.equal(g.view(w).meeting.votes, undefined, 'votes stay hidden until the result'); g.do(imp, 'vote', { id: 'skip' }); // the last vote ends the voting at once
  assert.equal(g.s.meeting.stage, 'result'); const r = g.view(w).meeting; assert.equal(r.result.out, imp.id); assert.equal(r.result.role, 'impostor'); assert.equal(r.votes[w.id], imp.id); g.go(10000);
  assert.equal(g.s.over.winner, 'crew'); assert.equal(g.view(w).over.me.won, true); assert.equal(g.view(imp).over.me.won, false); assert.ok(g.view(w).over.me.sum >= 170);
});
test('voting ends by itself when the time is up; ties and skips eject nobody; confirm off hides the role', () => {
  const g = game(6, { confirm: false }).start(), [a, b, c] = g.role('crew'), [imp] = g.role('impostor'); g.do(a, 'emergency'); g.go(60000); g.do(a, 'vote', { id: b.id }); g.do(b, 'vote', { id: a.id }); g.no('e_voted', () => g.do(b, 'vote', { id: c.id })); g.go(60000);
  assert.equal(g.s.meeting.stage, 'result'); assert.equal(g.s.meeting.result.out, null); g.go(9000); assert.equal(g.s.phase, 'play'); g.no('e_nomeets', () => g.do(a, 'emergency')); g.no('e_wait', () => g.do(b, 'emergency'));
  g.go(40000); g.do(b, 'emergency'); g.go(60000); g.do(a, 'vote', { id: c.id }); g.go(60000); assert.equal(c.death.voted, true); assert.equal(g.view(a).meeting.result.role, undefined); assert.ok(imp);
});
for (const [n, k] of [[5, 1], [7, 2], [20, 4]]) test(`${k} impostors of ${n} win once they are as many as the others`, () => {
  const g = game(n, { impostors: k }).start(); while (g.s.phase === 'play') { const c = g.role('crew'); assert.ok(c.length > k); g.go(200000); g.do(c[0], 'killed'); if (k > 1) { assert.equal(g.view(c[0]).me.askKiller, true); if (g.s.phase === 'play') { g.no('e_notkiller', () => g.do(c[0], 'killer', { id: c[1].id })); g.do(c[0], 'killer', { id: g.role('impostor')[0].id }); } } }
  assert.equal(g.s.over.winner, 'impostor'); assert.equal(living(g.s).length, k * 2);
});
test('all tasks done wins, ghosts keep working, an impostor only pretends', () => {
  const g = game(5).start(), [imp] = g.role('impostor'), crew = g.role('crew'), dead = crew[0]; g.do(dead, 'killed'); g.no('e_notnow', () => g.do(dead, 'task', { id: dead.tasks[0].id }));
  g.do(crew[1], 'report', { token: dead.death.token }); g.go(140000); assert.equal(g.s.phase, 'play'); g.no('e_nottask', () => g.do(crew[1], 'task', { id: byLen('s').find((t) => !crew[1].tasks.some((x) => x.id === t)) }));
  for (const t of imp.tasks) g.do(imp, 'task', { id: t.id }); assert.equal(progress(g.s).done, 0); for (const p of crew) for (const t of p.tasks) g.do(p, 'task', { id: t.id }); assert.deepEqual([g.s.over.winner, g.s.over.why], ['crew', 'tasks']);
});
test('sabotage: reactor needs two players, time out wins for the impostors, a meeting stops it', () => {
  const g = game(6).start(), [imp] = g.role('impostor'), [a, b] = g.role('crew'); g.no('e_bad', () => g.do(a, 'sab', { v: 'lights' })); g.do(imp, 'sab', { v: 'reactor' }); g.no('e_sabotage', () => g.do(a, 'emergency'));
  g.do(a, 'hold', { v: 'reactor1', on: true }); g.do(a, 'hold', { v: 'reactor2', on: true }); assert.ok(g.s.sab, 'one player cannot hold both'); g.do(b, 'hold', { v: 'reactor1', on: true }); assert.equal(g.s.sab, null); g.no('e_wait', () => g.do(imp, 'sab', { v: 'lights' }));
  g.go(50000); g.do(imp, 'sab', { v: 'lights' }); g.do(b, 'fix', { v: 'lights' }); g.go(50000); g.do(imp, 'sab', { v: 'reactor' }); g.go(76000); assert.deepEqual([g.s.over.winner, g.s.over.why], ['impostor', 'reactor']);
});
test('jester wins when voted out; scientist sees who is alive for a moment', () => {
  const g = game(6, { jester: 1, scientist: 1 }).start(), [j] = g.role('jester'), [sc] = g.role('scientist'), [c] = g.role('crew'); g.do(c, 'killed'); assert.equal(g.view(sc).players[0].vital, undefined); g.do(sc, 'vitals'); assert.equal(g.view(sc).players.find((p) => p.id === c.id).vital, false); g.go(9000); assert.equal(g.view(sc).players[0].vital, undefined);
  g.do(sc, 'emergency'); g.go(60000); for (const p of living(g.s)) if (g.s.meeting.stage === 'vote') g.do(p, 'vote', { id: j.id }); g.go(9000); assert.equal(g.s.over.winner, 'jester'); assert.equal(g.view(j).over.me.won, true);
});
test('a player who leaves takes their tasks with them, and the room can play again', () => {
  const g = game(6).start(), [a, b] = g.role('crew'); const total = progress(g.s).total; g.host('kick', { id: a.id }); assert.equal(progress(g.s).total, total - 4); g.host('end'); assert.equal(g.s.over.winner, null); assert.equal(g.view(b).over.me, undefined); g.host('again'); assert.equal(Object.keys(g.s.players).length, 5); g.host('start'); assert.equal(g.s.phase, 'play');
});
test('no secrets for living players or for the open map screen', () => {
  const g = game(8, { impostors: 2 }).start(), [c] = g.role('crew'), [i, j] = g.role('impostor'); for (const who of [{ kind: 'player', id: c.id }, { kind: 'map' }]) { const v = view(g.s, who); assert.ok(v.players.every((p) => !('role' in p) && !('tasks' in p) && !('last' in p))); assert.ok(!('pin' in v) && !('log' in v)); assert.ok(!JSON.stringify(v).includes(c.ticket)); }
  assert.equal(g.view(i).players.filter((p) => p.role === 'impostor').length, 2); assert.ok(j);
});
test('a play area of any shape, with a grid', () => {
  const g = game(4), at = (x, y) => [32 - y / 111320, 34.8 + x / (111320 * Math.cos(32 * Math.PI / 180))], p = [[0, 0], [100, 0], [100, 40], [40, 40], [40, 100], [0, 100]].map((a) => at(...a)), geo = { kind: 'geo', lat: 32, lng: 34.8, zoom: 19 }; // the shape of an L
  g.host('map', { v: { ...geo, zone: { p, cell: 20 } } }); const map = g.s.map; assert.equal(map.zone.p.length, 6); assert.ok(Math.abs(sizeOf(map.zone) - 6400) < 40);
  assert.ok(inZone(map.zone, ...at(20, 90))); assert.ok(!inZone(map.zone, ...at(80, 80)), 'the corner that is cut out'); const [la, ln] = at(70, 30); assert.equal(cellOf(map, { x: ln, y: la }), 'D2'); assert.equal(cellOf(map, { x: 35, y: 32 }), ''); assert.equal(cellOf({ kind: 'none' }, {}), '');
  assert.ok(gridOf({ p: [at(0, 0), at(9000, 0), at(0, 9000)], cell: 5 }).cols <= 26, 'a big area gets bigger squares');
  for (const bad of [{ p: p.slice(0, 2) }, { p: [[1, 2], [3, 'x'], [4, 5]] }, { p: 'x' }, 7]) { g.host('map', { v: { ...geo, zone: bad } }); assert.equal(g.s.map.zone, undefined); }
});
// 100 by 100 metres, a pool in one corner and a named yard in another
const AT = (x, y) => [32 - y / 111320, 34.8 + x / (111320 * Math.cos(32 * Math.PI / 180))], BOX = (x, y, w, h = w) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((a) => AT(...a));
const PARK = { kind: 'geo', lat: 32, lng: 34.8, zoom: 19, zone: { p: BOX(0, 0, 100), cell: 20 }, areas: [{ p: BOX(60, 60, 30), name: 'בריכה', bad: true }, { p: BOX(0, 0, 40), name: 'חצר' }, { p: BOX(1, 1, 5), name: '' }] };
test('named and forbidden places, and leaving the area', () => {
  const g = game(6); g.host('map', { v: PARK }); const map = g.s.map; assert.equal(map.areas.length, 2, 'a place with no name that is not forbidden says nothing'); const p = (x, y) => { const [a, b] = AT(x, y); return { x: b, y: a }; };
  assert.equal(spotName(map, p(10, 10)), 'חצר · A1'); assert.equal(spotName(map, p(50, 10)), 'C1'); assert.equal(breach(map, ...AT(50, 50), 5), ''); assert.equal(breach(map, ...AT(70, 70), 50), 'bad'); assert.equal(breach(map, ...AT(106, 50), 8), '', 'inside the doubt'); assert.equal(breach(map, ...AT(106, 50), 3), 'zone'); assert.equal(breach(map, ...AT(120, 50), 90), 'zone');
  g.start(); const [a, b] = g.role('crew'); g.do(a, 'out', { v: 'zone' }); assert.equal(g.view(a).me.out.v, 'zone'); assert.ok(!JSON.stringify(g.view(b).players).includes('"out"'), 'others are not told'); g.go(10e3); g.do(a, 'out', { v: '' }); g.go(20e3); assert.ok(!g.s.log.some((e) => e.k === 'late'));
  g.do(a, 'out', { v: 'zone' }); g.go(5e3); g.do(a, 'out', { v: 'bad' }); g.go(10e3 + 1); assert.ok(a.out.late, 'the same 15 seconds go on'); assert.equal(a.death, null, 'a warning only'); assert.equal(g.s.log.filter((e) => e.k === 'late').length, 1);
  const [lat, lng] = AT(10, 10); g.do(b, 'killed'); assert.equal(nextAt(g.s), 0); g.do(a, 'report', { token: b.death.token, lat, lng }); assert.equal(g.s.meeting.where, 'חצר · A1'); assert.equal(a.out, null); g.no('e_bad', () => g.do(a, 'where', { v: 0 + 9 })); g.no('e_bad', () => g.do(g.role('impostor')[0], 'where', { v: 1 })); g.do(a, 'where', { v: 0 }); assert.equal(g.view(a).meeting.where, 'חצר');
});
test('stations spread over the area and stay out of the pool', () => {
  const g = game(4); g.host('map', { v: PARK }); const map = g.s.map, n = g.s.stations.length, l = spread(map, n), m = (a, b) => Math.hypot((a.y - b.y) * 111320, (a.x - b.x) * 111320 * Math.cos(32 * Math.PI / 180)); assert.equal(l.length, n); for (const s of l) assert.equal(breach(map, s.y, s.x), '');
  const close = Math.min(...l.flatMap((a, i) => l.slice(i + 1).map((b) => m(a, b)))); assert.ok(close > 10, `closest pair ${close}`); g.host('place', { v: g.s.stations.map((s, i) => ({ id: s.id, ...l[i] })) }); assert.ok(g.s.stations.every((s) => cellOf(map, s)));
});
test('live pictures only go to the manager and to the dead who were found', () => {
  const g = game(6).start(), [a, b, c] = g.role('crew'), w = (p) => ({ kind: 'player', id: p.id }), host = { kind: 'host' }; assert.ok(mayLink(g.s, host, w(a)) && mayLink(g.s, w(a), host)); assert.ok(!mayLink(g.s, w(a), w(b))); g.do(b, 'killed'); assert.ok(!mayLink(g.s, w(b), w(a)), 'not found yet'); g.do(a, 'report', { token: b.death.token }); assert.ok(mayLink(g.s, w(b), w(c))); assert.ok(!mayLink(g.s, { kind: 'map' }, w(a)) && !mayLink(g.s, { kind: 'feed' }, w(a)));
  g.s.settings.live = false; assert.ok(!mayLink(g.s, host, w(a))); g.host('end'); const r = replay(g.s); assert.ok(r.log.some((e) => e.k === 'killed' && e.p === b.id)); assert.ok(r.to > r.from && a.id in r.trails); g.s.playAt = 9e9; assert.ok(replay(g.s).from < r.log[0].at, 'from the start of the game, not from the last meeting');
});
test('a house with floors: rooms, codes, places, and a floor that goes away', () => {
  const g = game(6), used = new Set(), rooms = (...n) => describe(null, n, used), floors = [{ k: 1, name: 'קרקע', rooms: rooms('סלון', 'מטבח') }, { k: 2, name: 'קומה 1', rooms: rooms('חדר שינה', 'מקלחת', 'מרפסת') }]; g.no('e_bad', () => g.host('map', { v: { kind: 'house', floors: [] } })); g.host('map', { v: { kind: 'house', floors } }); const all = roomsOf(g.s.map); assert.deepEqual(all.map((r) => r.num), [601, 602, 603, 604, 605]);
  for (let n = 1; n <= 16; n++) assert.ok(Math.abs(layout(n).reduce((a, r) => a + r.w * r.h, 0) - 1) < 1e-9 && layout(n).length === n, `${n} rooms fill the floor`);
  const l = spreadHouse(g.s.map, g.s.stations.length); g.host('place', { v: g.s.stations.map((s, i) => ({ id: s.id, ...l[i] })) }); assert.ok(g.s.stations.every((s) => spotName(g.s.map, s).includes(' · '))); const per = all.map((r) => l.filter((s) => spotName(g.s.map, s) === r.label).length); assert.ok(Math.max(...per) - Math.min(...per) <= 1, 'shared fairly');
  const f = g.s.map.floors[0], again = describe({ ...f, fixed: true }, ['מטבח', 'סלון', 'ממ״ד'], new Set(all.map((r) => r.n))); assert.deepEqual(again.map((r) => r.n), [2, 1, 6], 'rooms keep their code'); assert.equal(again[0].x, f.rooms[1].x); assert.equal(describe(f, ['סלון', 'מטבחון'], new Set([1, 2]))[1].n, 2, 'a new name');
  g.start(); const [a, b] = g.role('crew'); g.do(a, 'at', { id: 'room3' }); assert.equal(a.last.id, 'room3'); g.do(a, 'at', { id: 'room99' }); assert.equal(a.last.id, 'room3'); g.do(b, 'killed'); g.do(a, 'report', { token: b.death.token }); g.do(a, 'where', { v: 1 }); assert.equal(g.s.meeting.where, 'מטבח · קרקע'); g.host('end'); g.host('again');
  const up = g.s.stations.filter((s) => s.f === 2).length, n = g.s.stations.length; assert.ok(up); g.host('map', { v: { kind: 'house', floors: [g.s.map.floors[0]] } }); assert.equal(g.s.stations.filter((s) => Number.isFinite(s.x)).length, n - up); g.host('map', { v: { kind: 'none' } }); assert.ok(g.s.stations.every((s) => !('f' in s)));
});
