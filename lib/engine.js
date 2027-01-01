// The rules of the game. Pure: no network, no clock and no storage, so tests/engine.test.mjs can play whole games.
// The server owns the state. A phone only ever receives view(), which leaves out what its player must not know.
import { TASKS, STATIONS, LENS, byLen, ROLES, SABS, COLORS, clean, defaults, MIN_PLAYERS, MAX_PLAYERS, maxImpostors } from '../public/js/catalog.js';
import { MAX_AREAS, OUT_FOR, placesOf, spotName } from '../public/js/zone.js';
import { cleanFloors, floorOf, roomById } from '../public/js/house.js';

const REVEAL = 8e3, RESULT = 9e3, VITALS_FOR = 8e3, VITALS_CD = 30e3, GRACE = 1500;
const id = (n = 8) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; for (const b of crypto.getRandomValues(new Uint8Array(n))) s += a[b % a.length]; return s; };
const mix = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Something the player did that the rules do not allow. The message is a key in the site's i18n.js. */
export class Refuse extends Error {}
const need = (ok, key) => { if (!ok) throw new Refuse(key); };
const num = (v, a, b) => (Number.isFinite(v) && v >= a && v <= b ? v : undefined);

export function create(code, host, now) {
  const s = { code, host, pin: String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000), created: now, phase: 'lobby', settings: defaults(), map: { kind: 'none' }, stations: [], players: {}, log: [], events: [], n: 0 };
  pool(s); return s;
}
const all = (s) => Object.values(s.players);
const unplace = (x) => { delete x.x; delete x.y; delete x.f; };
const inGame = (s) => all(s).filter((p) => p.role);
export const living = (s) => inGame(s).filter((p) => !p.death && !p.left);
const running = (s) => s.phase === 'play' || s.phase === 'meeting';
const teamOf = (p) => ROLES[p.role]?.team;
const say = (s, k, a = {}) => { s.log.push({ at: s.now, k, ...a }); if (s.log.length > 600) s.log.shift(); };
/** to: 'all', 'full' (those who may know everything) or a player's id. */
const tell = (s, e, to = 'all') => s.events.push({ to, e });

// ---------------------------------------------------------------- the lobby
/** Draws which task stations are in the house. Stations that stay keep their place on the map. */
export function pool(s, redraw = false) {
  const r = s.settings, old = new Map(s.stations.map((x) => [x.id, x])), ids = [];
  const amount = { s: r.short, m: r.medium, l: r.long }, times = { few: 1, some: 1.6, all: 99 }[r.spread];
  for (const len of LENS) {
    const every = byLen(len), want = amount[len] ? Math.min(every.length, Math.ceil(amount[len] * times) + (r.spread === 'some' ? 1 : 0)) : 0;
    const kept = redraw ? [] : every.filter((t) => old.has(t)), rest = mix(every.filter((t) => !kept.includes(t)));
    ids.push(...[...kept, ...rest].slice(0, want));
  }
  ids.push('emergency'); if (r.sabotage) ids.push('lights', 'comms', 'reactor1', 'reactor2');
  s.stations = ids.map((x) => old.get(x) ?? { id: x });
}
export function join(s, uid, name, color) {
  let p = all(s).find((x) => x.uid === uid);
  if (!p) {
    need(s.phase === 'lobby', 'e_started'); need(all(s).length < MAX_PLAYERS, 'e_full');
    p = { id: id(5), uid, ticket: id(24), name: '', color: 0 }; s.players[p.id] = p; p.color = free(s, p, color);
  }
  if (s.phase === 'lobby') { p.name = unique(s, p, name); if (Number.isInteger(color)) p.color = free(s, p, color); }
  return p;
}
function unique(s, p, name) { const base = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 16) || '?'; let n = base, i = 2; while (all(s).some((x) => x !== p && x.name === n)) n = `${base} ${i++}`; return n; }
function free(s, p, want) { const used = new Set(all(s).filter((x) => x !== p).map((x) => x.color)); if (COLORS[want] && !used.has(want)) return want; return COLORS.findIndex((_, i) => !used.has(i)); }

// ---------------------------------------------------------------- what the manager does
export const HOST = {
  settings(s, m) { need(s.phase === 'lobby', 'e_started'); s.settings = clean({ ...s.settings, ...m.v }); pool(s); },
  shuffle(s) { need(s.phase === 'lobby', 'e_started'); pool(s, true); },
  map(s, m) {
    need(s.phase === 'lobby', 'e_started'); const k = m.v?.kind; need(['none', 'image', 'geo', 'house'].includes(k), 'e_bad'); const floors = k === 'house' && cleanFloors(m.v.floors); need(floors !== null, 'e_bad');
    const lat = num(m.v.lat, -85, 85), lng = num(m.v.lng, -180, 180); if (k === 'geo') need(lat !== undefined && lng !== undefined, 'e_bad');
    const shape = (z) => { const p = (Array.isArray(z?.p) ? z.p.slice(0, 30) : []).map((a) => [num(a?.[0], -85, 85), num(a?.[1], -180, 180)]); return p.length > 2 && !p.flat().includes(undefined) && p; }, p = shape(m.v.zone), zone = p && { p, cell: num(m.v.zone.cell, 1, 1000) ?? 10 }; // the play area
    const areas = (Array.isArray(m.v.areas) ? m.v.areas.slice(0, MAX_AREAS) : []).map((a) => ({ p: shape(a), name: String(a?.name ?? '').trim().slice(0, 24), ...(a?.bad === true && { bad: true }) })).filter((a) => a.p && (a.name || a.bad)); // parts of it with a name, and places nobody may enter
    if (k !== s.map.kind) for (const x of s.stations) unplace(x);
    s.map = k === 'house' ? { kind: k, floors } : k === 'geo' ? { kind: k, lat, lng, zoom: num(m.v.zoom, 1, 22) ?? 18, ...(zone && { zone }), ...(areas.length && { areas }) } : k === 'image' ? { kind: k, w: num(m.v.w, 1, 1e4) ?? 1000, h: num(m.v.h, 1, 1e4) ?? 1000, v: num(m.v.v, 0, 1e15) ?? 0 } : { kind: k };
    if (floors) for (const x of s.stations) if (!floorOf(s.map, x.f)) unplace(x); // its floor is gone
  },
  /** x and y are 0 to 1 on a picture or on the floor f of a house, and longitude and latitude on a real map. */
  station(s, m) { const x = s.stations.find((t) => t.id === m.id); need(x && s.phase === 'lobby', 'e_bad'); if ('x' in m) { const a = num(m.x, -180, 180), b = num(m.y, -90, 90); const floor = s.map.kind !== 'house' || floorOf(s.map, m.f); if (a === undefined || b === undefined || !floor) unplace(x); else { x.x = a; x.y = b; if (floor.k) x.f = floor.k; } } if (typeof m.desc === 'string') x.desc = m.desc.slice(0, 80); },
  /** Many stations at once. */
  place(s, m) { for (const x of Array.isArray(m.v) ? m.v.slice(0, 40) : []) HOST.station(s, { id: x?.id, x: x?.x, y: x?.y, f: x?.f }); },
  /** A saved house: its stations, in place of a new draw. */
  load(s, m) {
    need(s.phase === 'lobby', 'e_started'); s.settings = clean(m.settings); HOST.map(s, { v: m.map });
    s.stations = (Array.isArray(m.stations) ? m.stations : []).filter((x) => Object.hasOwn(STATIONS, x?.id)).slice(0, 40).map((x) => ({ id: x.id, x: num(x.x, -180, 180), y: num(x.y, -90, 90), ...(floorOf(s.map, x.f) && { f: x.f }), desc: String(x.desc ?? '').slice(0, 80) })); if (s.map.kind === 'house') for (const x of s.stations) if (!x.f) unplace(x); pool(s);
  },
  start(s) {
    const r = s.settings, list = mix(all(s)); need(s.phase === 'lobby', 'e_started'); need(list.length >= MIN_PLAYERS, 'e_few'); need(r.impostors <= maxImpostors(list.length), 'e_impostors');
    need(r.short + r.medium + r.long > 0, 'e_tasks');
    const roles = [...Array(r.impostors).fill('impostor'), ...['jester', 'scientist', 'noisemaker'].flatMap((k) => Array(r[k]).fill(k))].slice(0, list.length);
    const decks = Object.fromEntries(LENS.map((l) => [l, []])), draw = (len, n) => { // everyone's tasks come from one shuffled deck, so all stations get used
      const ids = s.stations.map((x) => x.id).filter((t) => TASKS[t]?.len === len), out = [];
      while (out.length < Math.min(n, ids.length)) { if (!decks[len].length) decks[len] = mix(ids); const i = decks[len].findIndex((t) => !out.includes(t)); if (i < 0) decks[len] = mix(ids); else out.push(...decks[len].splice(i, 1)); } return out;
    };
    s.gid = id(10); s.phase = 'play'; s.playAt = s.began = s.now + REVEAL; s.over = null; s.meeting = null; s.sab = null; s.log = [];
    s.sabAt = s.playAt + r.sabCd * 1e3; s.emergencyAt = s.playAt + r.emergencyCd * 1e3;
    list.forEach((p, i) => Object.assign(p, { role: roles[i] ?? 'crew', tasks: [...draw('s', r.short), ...draw('m', r.medium), ...draw('l', r.long)].map((t) => ({ id: t, done: false })), death: null, left: false, meets: r.meetings, killAt: s.playAt + r.killCd * 1e3, vitalsAt: 0, vitals: 0, last: null, out: null, trail: [], kills: 0, right: 0, fixes: 0 }));
    s.barSeen = 0; say(s, 'start'); tell(s, { k: 'start' });
  },
  kick(s, m) { const p = s.players[m.id]; need(p, 'e_bad'); if (!running(s)) { delete s.players[p.id]; tell(s, { k: 'kicked' }, p.id); return; } p.left = true; p.death ??= { at: s.now, by: null, known: true, found: true }; p.death.known = p.death.found = true; p.out = null; say(s, 'left', { p: p.id }); hold(s, p.id); if (s.meeting?.votes) allVoted(s); judge(s); },
  meeting(s) { need(s.phase === 'play', 'e_notnow'); meet(s, { why: 'host' }); },
  next(s) { need(s.meeting, 'e_notnow'); s.meeting.until = s.now; tick(s, s.now); },
  end(s) { need(running(s), 'e_notnow'); finish(s, null, 'host'); },
  again(s) { need(s.phase === 'over', 'e_notnow'); s.phase = 'lobby'; s.over = null; s.meeting = null; s.sab = null; for (const p of all(s)) { if (p.left) delete s.players[p.id]; else { p.role = null; p.tasks = []; p.death = null; } } tell(s, { k: 'lobby' }); },
};

// ---------------------------------------------------------------- what a player does
const alive = (s, p) => need(running(s) && p.role && !p.death && !p.left, 'e_dead');
const inPlay = (s) => { need(s.phase === 'play', 'e_notnow'); need(s.now >= s.playAt - GRACE, 'e_notnow'); };
export const PLAYER = {
  color(s, p, m) { need(s.phase === 'lobby', 'e_started'); p.color = free(s, p, m.v); },
  leave(s, p) { if (running(s)) HOST.kick(s, { id: p.id }); else delete s.players[p.id]; },
  /** Every scan, of a station or of a room, says where the player is, for those who watch. */
  at(s, p, m) { if (running(s) && (Object.hasOwn(STATIONS, m.id) || roomById(s.map, m.id))) { p.last = { id: m.id, at: s.now }; if (p.trail?.length < 200 && !p.death) p.trail.push([s.now, m.id]); } },
  /** The phone says that its player left the play area ('zone'), walked into a forbidden place ('bad') or is back (''). Nobody dies of it: a phone's place can be metres off. */
  out(s, p, m) { if (s.phase !== 'play' || p.death || p.left || !p.role || !['zone', 'bad', ''].includes(m.v) || (p.out?.v ?? '') === m.v) return; const was = p.out; p.out = m.v ? { v: m.v, at: was?.at ?? s.now, late: was?.late } : null; if (!was) { say(s, 'out', { p: p.id }); tell(s, { k: 'out', p: p.id, v: m.v }, 'full'); } else if (!m.v) say(s, 'in', { p: p.id }); },
  /** Whoever found the body can say in which of the named places it was. */
  where(s, p, m) { const v = s.meeting, name = placesOf(s.map)[m.v]; need(v?.why === 'body' && v.by === p.id && name, 'e_bad'); v.where = name; },
  task(s, p, m) {
    inPlay(s); const t = p.tasks?.find((x) => x.id === m.id); need(t, 'e_nottask'); need(!p.death || p.death.found, 'e_notnow'); if (t.done) return;
    t.done = true; if (!p.death) p.last = { id: t.id, at: s.now }; if (teamOf(p) !== 'crew') return; // an impostor only pretends
    say(s, 'task', { p: p.id, t: t.id }); if (p.tasks.every((x) => x.done)) { say(s, 'alltasks', { p: p.id }); tell(s, { k: 'alltasks' }, p.id); } judge(s);
  },
  /** The victim says it on their own phone, after the impostor touched them. */
  killed(s, p) {
    alive(s, p); inPlay(s); need(teamOf(p) !== 'impostor', 'e_bad'); const imps = living(s).filter((x) => x.role === 'impostor'), ready = imps.filter((x) => x.killAt <= s.now + GRACE); need(ready.length, 'e_cooldown');
    p.death = { at: s.now, by: null, known: false, found: false, token: id(10) }; p.out = null; hold(s, p.id); if (imps.length === 1) credit(s, p, imps[0]);
    say(s, 'killed', { p: p.id, by: p.death.by }); if (p.role === 'noisemaker') tell(s, { k: 'noise', p: p.id, at: p.last?.id }); tell(s, { k: 'kill', p: p.id }, 'full'); judge(s);
  },
  killer(s, p, m) { need(p.death && !p.death.by && !p.left, 'e_notnow'); const k = s.players[m.id]; need(k?.role === 'impostor', 'e_notkiller'); credit(s, p, k); for (const e of s.log) if (e.k === 'killed' && e.p === p.id) e.by = k.id; },
  report(s, p, m) { alive(s, p); inPlay(s); const b = inGame(s).find((x) => x.death?.token && x.death.token === m.token); need(b, 'e_nobody'); need(!b.death.found, 'e_reported'); const lat = num(m.lat, -85, 85), lng = num(m.lng, -180, 180); meet(s, { why: 'body', by: p.id, body: b.id, where: lat === undefined || lng === undefined ? '' : spotName(s.map, { x: lng, y: lat }) }); },
  emergency(s, p) { alive(s, p); inPlay(s); need(!s.sab, 'e_sabotage'); need(p.meets > 0, 'e_nomeets'); need(s.now >= s.emergencyAt - GRACE, 'e_wait'); p.meets--; meet(s, { why: 'button', by: p.id }); },
  vote(s, p, m) { alive(s, p); const v = s.meeting; need(v?.stage === 'vote', 'e_notnow'); need(!(p.id in v.votes), 'e_voted'); need(m.id === 'skip' || (s.players[m.id] && living(s).includes(s.players[m.id])), 'e_bad'); v.votes[p.id] = m.id; allVoted(s); },
  vitals(s, p) { alive(s, p); inPlay(s); need(p.role === 'scientist' && s.now >= p.vitalsAt, 'e_wait'); p.vitals = s.now + VITALS_FOR; p.vitalsAt = p.vitals + VITALS_CD; },
  sab(s, p, m) {
    alive(s, p); inPlay(s); need(p.role === 'impostor' && s.settings.sabotage && SABS.includes(m.v), 'e_bad'); need(!s.sab, 'e_sabotage'); need(s.now >= s.sabAt, 'e_wait');
    s.sab = { type: m.v, by: p.id, until: m.v === 'reactor' ? s.now + s.settings.reactor * 1e3 : 0, holds: {} }; say(s, 'sab', { v: m.v, p: p.id }); tell(s, { k: 'sab', v: m.v });
  },
  fix(s, p, m) { alive(s, p); inPlay(s); need(s.sab && s.sab.type === m.v && m.v !== 'reactor', 'e_nosab'); fixed(s, [p]); },
  /** Two different players hold the two reactor pads at the same time. */
  hold(s, p, m) {
    alive(s, p); if (s.sab?.type !== 'reactor' || s.phase !== 'play') return; hold(s, p.id); if (!m.on || !['reactor1', 'reactor2'].includes(m.v)) return;
    s.sab.holds[m.v] = p.id; const { reactor1: a, reactor2: b } = s.sab.holds; if (a && b) fixed(s, [s.players[a], s.players[b]]);
  },
};
export function hold(s, pid) { if (s.sab) for (const k of Object.keys(s.sab.holds)) if (s.sab.holds[k] === pid) delete s.sab.holds[k]; }
function credit(s, p, k) { p.death.by = k.id; k.kills++; k.killAt = Math.max(s.now, p.death.at) + s.settings.killCd * 1e3; }
function fixed(s, by) { for (const p of by) p.fixes++; say(s, 'fixed', { v: s.sab.type, p: by[0].id }); tell(s, { k: 'fixed', v: s.sab.type }); s.sab = null; s.sabAt = s.now + s.settings.sabCd * 1e3; }

// ---------------------------------------------------------------- meetings
function meet(s, how) {
  const dead = inGame(s).filter((p) => p.death && !p.death.found).map((p) => p.id); for (const d of dead) Object.assign(s.players[d].death, { found: true, known: true, token: null });
  for (const p of all(s)) p.out = null; s.sab = null; s.barSeen = progress(s).done; s.phase = 'meeting'; s.meeting = { ...how, dead, stage: '', until: 0, votes: {}, n: ++s.n }; say(s, 'meeting', { why: how.why, p: how.by, b: how.body }); tell(s, { k: 'meeting', why: how.why }); stage(s, 'gather');
}
function stage(s, name) {
  const v = s.meeting, len = { gather: s.settings.gather, discuss: s.settings.discuss, vote: s.settings.vote }[name]; v.stage = name; v.until = s.now + (name === 'result' ? RESULT : len * 1e3);
  if (!len && name === 'gather') stage(s, 'discuss'); else if (!len && name === 'discuss') stage(s, 'vote'); else if (name === 'vote') tell(s, { k: 'vote' });
}
function allVoted(s) { if (s.meeting?.stage === 'vote' && living(s).every((p) => p.id in s.meeting.votes)) count(s); }
function count(s) {
  const v = s.meeting, sum = {}; for (const [who, x] of Object.entries(v.votes)) sum[x] = (sum[x] ?? 0) + 1;
  const top = Math.max(0, ...Object.values(sum)), first = Object.keys(sum).filter((k) => sum[k] === top), out = top && first.length === 1 && first[0] !== 'skip' ? s.players[first[0]] : null;
  v.result = { out: out && !out.left ? out.id : null, tie: first.length > 1 };
  if (v.result.out) { for (const [who, x] of Object.entries(v.votes)) if (x === out.id && teamOf(out) === 'impostor' && teamOf(s.players[who]) !== 'impostor') s.players[who].right++; out.death = { at: s.now, by: null, voted: true, known: true, found: true }; }
  v.result.left = living(s).filter((p) => p.role === 'impostor').length; say(s, 'voted', { p: v.result.out }); stage(s, 'result'); tell(s, { k: 'result', out: v.result.out });
}
function back(s) {
  const out = s.players[s.meeting.result?.out]; s.phase = 'play'; s.meeting = null; s.playAt = s.now; const r = s.settings;
  if (out?.role === 'jester') { finish(s, 'jester', 'jester', out.id); return; }
  for (const p of living(s)) p.killAt = s.now + r.killCd * 1e3; s.emergencyAt = s.now + r.emergencyCd * 1e3; s.sabAt = s.now + r.sabCd * 1e3; tell(s, { k: 'back' }); judge(s);
}

// ---------------------------------------------------------------- the end
export function progress(s) { const list = inGame(s).filter((p) => teamOf(p) === 'crew' && !p.left).flatMap((p) => p.tasks); return { done: list.filter((t) => t.done).length, total: list.length }; }
function judge(s) {
  if (s.phase !== 'play') return; const live = living(s), bad = live.filter((p) => p.role === 'impostor').length, bar = progress(s);
  if (!bad) finish(s, 'crew', 'impostors'); else if (bad >= live.length - bad) finish(s, 'impostor', 'kills'); else if (bar.total && bar.done === bar.total) finish(s, 'crew', 'tasks');
}
function finish(s, winner, why, who = null) {
  s.phase = 'over'; s.sab = null; s.meeting = null; const xp = {};
  if (winner) for (const p of inGame(s)) {
    if (p.left) continue; const won = teamOf(p) === winner && (winner !== 'jester' || p.id === who), done = teamOf(p) === 'crew' ? p.tasks.filter((t) => t.done).length : 0;
    const parts = { play: 50, win: won ? 100 : 0, tasks: done * 10, kills: p.kills * 25, votes: p.right * 20, fixes: p.fixes * 15 }; xp[p.id] = { won, done, kills: p.kills, parts, sum: Object.values(parts).reduce((a, b) => a + b, 0) };
  }
  s.over = { winner, why, who, gid: s.gid, at: s.now, xp }; say(s, 'over', { v: winner }); tell(s, { k: 'over' });
}

// ---------------------------------------------------------------- time
/** Does everything whose time has come. */
export function tick(s, now) {
  s.now = now;
  if (s.phase === 'meeting' && now >= s.meeting.until) { const g = s.meeting.stage; if (g === 'gather') stage(s, s.settings.discuss ? 'discuss' : 'vote'); else if (g === 'discuss') stage(s, 'vote'); else if (g === 'vote') count(s); else back(s); return true; }
  if (s.phase === 'play' && s.sab?.until && now >= s.sab.until) { finish(s, 'impostor', 'reactor'); return true; }
  const o = s.phase === 'play' && all(s).find((p) => p.out && !p.out.late && now >= p.out.at + OUT_FOR * 1e3); if (o) { o.out.late = true; say(s, 'late', { p: o.id }); tell(s, { k: 'late', p: o.id }, 'full'); return true; }
  const v = all(s).find((p) => p.vitals && now >= p.vitals); if (v) { v.vitals = 0; return true; } return false;
}
/** When tick() has something to do next, or 0. */
export function nextAt(s) { const t = [s.meeting?.until, s.sab?.until, ...all(s).flatMap((p) => [p.vitals, s.phase === 'play' && p.out && !p.out.late && p.out.at + OUT_FOR * 1e3])].filter(Boolean); return running(s) && t.length ? Math.min(...t) : 0; }

/** who: { kind: 'host' | 'player' | 'map' | 'feed', id }. Throws Refuse. */
export function act(s, who, m, now) {
  s.now = now; const p = who.kind === 'player' ? s.players[who.id] : null, set = who.kind === 'host' ? HOST : p ? PLAYER : {};
  need(Object.hasOwn(set, m.a), 'e_bad'); if (p) set[m.a](s, p, m); else set[m.a](s, m);
}

// ---------------------------------------------------------------- after the game, and during it
/** Everything the replay on the map needs, apart from the places that the Room kept. */
export const replay = (s) => ({ gid: s.gid, from: s.began ?? s.playAt, to: s.over.at, log: s.log.filter((e) => ['killed', 'meeting', 'voted', 'left', 'late'].includes(e.k)), trails: Object.fromEntries(inGame(s).map((p) => [p.id, p.trail ?? []])) });
/** Live pictures go from a player who is still in the game to the manager or to a found dead player, and never to anyone else. */
export function mayLink(s, a, b) {
  const watches = (w) => w.kind === 'host' || (w.kind === 'player' && !!s.players[w.id]?.death?.found), films = (w) => w.kind === 'player' && !!s.players[w.id]?.role && !s.players[w.id].death?.found && !s.players[w.id].left;
  return s.settings.live !== false && running(s) && ((watches(a) && films(b)) || (films(a) && watches(b)));
}

// ---------------------------------------------------------------- what each screen may know
export const sees = (s, who) => who.kind === 'host' || who.kind === 'feed' || s.phase === 'over' || !!(who.kind === 'player' && s.players[who.id]?.death?.found);
export function view(s, who, online = new Set()) {
  const full = sees(s, who), me = who.kind === 'player' ? s.players[who.id] : null, bar = progress(s), r = s.settings, imp = me?.role === 'impostor', v = s.meeting;
  const showBar = full || r.bar === 'always' ? bar : r.bar === 'meetings' ? { done: s.phase === 'meeting' ? bar.done : s.barSeen, total: bar.total } : null;
  const out = {
    code: s.code, phase: s.phase, kind: who.kind, full, settings: r, map: s.map, stations: s.stations, bar: s.phase === 'lobby' ? null : showBar, gid: s.gid, playAt: s.playAt,
    players: all(s).map((p) => ({
      id: p.id, name: p.name, color: p.color, on: online.has(p.id), dead: !!p.death?.known, left: !!p.left || undefined, ...(imp && p.role === 'impostor' && { role: p.role }),
      ...(me?.vitals > s.now && { vital: !p.death }),
      ...(full && p.role && { role: p.role, dead: !!p.death, death: p.death && { at: p.death.at, by: p.death.by, voted: p.death.voted, found: p.death.found }, tasks: p.tasks, last: p.last, kills: p.kills, ...(p.out && { out: p.out }) }),
    })),
    sab: s.sab && { type: s.sab.type, until: s.sab.until, holds: Object.keys(s.sab.holds) },
    meeting: v && { why: v.why, by: v.by, body: v.body, where: v.where, dead: v.dead, stage: v.stage, until: v.until, n: v.n, voted: Object.keys(v.votes), ...(v.stage === 'result' && { result: { out: v.result.out, tie: v.result.tie, ...(r.confirm && v.result.out && { role: s.players[v.result.out].role, left: v.result.left }) }, votes: r.anonymous ? Object.values(v.votes).reduce((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {}) : v.votes }) },
    over: s.over && { ...s.over, me: me && s.over.xp[me.id], xp: undefined },
  };
  if (who.kind === 'host') out.pin = s.pin; if (full) out.log = s.log.slice(-60);
  if (me) out.me = { id: me.id, name: me.name, color: me.color, role: me.role, tasks: me.tasks, vote: v?.votes[me.id], meets: me.meets, emergencyAt: s.emergencyAt, dead: !!me.death, found: !!me.death?.found, voted: !!me.death?.voted, left: me.left, ...(me.out && { out: me.out }),
    ...(me.death && !me.death.found && { token: me.death.token, askKiller: !me.death.by }), ...(me.death?.by && { by: me.death.by }), ...(imp && { killAt: me.killAt, sabAt: s.sabAt }), ...(me.role === 'scientist' && { vitals: me.vitals, vitalsAt: me.vitalsAt }) };
  return out;
}
