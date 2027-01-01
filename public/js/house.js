// A house with floors: map = { kind: 'house', floors: [{ k, name, w, h, pic, fixed, rooms: [{ n, name, x, y, w, h }] }] }, the lowest floor first.
// k names a floor for good, and n a room, because their pictures and printed codes must survive changes. Places inside a floor are 0 to 1. The server uses this file too.
export const MAX_FLOORS = 6, MAX_ROOMS = 16, FLOOR_W = 1000, FLOOR_H = 760;
const num = (v, a, b) => (Number.isFinite(v) && v >= a && v <= b ? v : undefined), word = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 20);

/** Only what belongs in a house, or null. */
export function cleanFloors(list) {
  const ks = new Set(), ns = new Set(), out = []; for (const f of Array.isArray(list) ? list.slice(0, MAX_FLOORS) : []) {
    const k = num(f?.k, 1, 99); if (!Number.isInteger(k) || ks.has(k)) continue; ks.add(k); const rooms = [];
    for (const r of Array.isArray(f.rooms) ? f.rooms.slice(0, MAX_ROOMS) : []) { const n = num(r?.n, 1, 99), [x, y, w, h] = [num(r?.x, 0, 1), num(r?.y, 0, 1), num(r?.w, .02, 1), num(r?.h, .02, 1)]; if (!Number.isInteger(n) || ns.has(n) || !word(r.name) || [x, y, w, h].includes(undefined)) continue; ns.add(n); rooms.push({ n, name: word(r.name), x, y, w, h }); }
    out.push({ k, name: word(f.name) || String(out.length), w: num(f.w, 1, 1e4) ?? FLOOR_W, h: num(f.h, 1, 1e4) ?? FLOOR_H, pic: num(f.pic, 0, 1e15) ?? 0, ...(f.fixed === true && { fixed: true }), rooms });
  } return out.length ? out : null;
}
export const floorOf = (map, k) => map?.floors?.find((f) => f.k === k);
/** Every room, with its code: { id: 'room7', num: 607, k, label }. */
export const roomsOf = (map) => (map?.kind === 'house' ? map.floors.flatMap((f) => f.rooms.map((r) => ({ ...r, id: `room${r.n}`, num: 600 + r.n, k: f.k, floor: f.name, label: map.floors.length > 1 ? `${r.name} · ${f.name}` : r.name }))) : []);
export const roomById = (map, id) => roomsOf(map).find((r) => r.id === id);
/** What to call a point ({ x, y, f }): its room, its floor, or both. */
export function roomSpot(map, s) {
  const f = floorOf(map, s?.f); if (!f || !Number.isFinite(s.x)) return ''; const r = f.rooms.filter((a) => s.x >= a.x && s.x <= a.x + a.w && s.y >= a.y && s.y <= a.y + a.h).sort((a, b) => a.w * a.h - b.w * b.h)[0]; return [r?.name, (map.floors.length > 1 || !r) && f.name].filter(Boolean).join(' · ');
}
/** n rooms that fill a floor, side by side. */
export function layout(n) { const rows = n < 3 ? 1 : n < 7 ? 2 : n < 13 ? 3 : 4, out = []; for (let r = 0, left = n; r < rows; r++) { const c = Math.ceil(left / (rows - r)); left -= c; for (let i = 0; i < c; i++) { const cut = (j) => (j === 0 || j === c ? j / c : j / c + (r % 2 ? -.06 : .06) / c); out.push({ x: cut(i), y: r / rows, w: cut(i + 1) - cut(i), h: 1 / rows }); } } return out; }
export const readNames = (text) => String(text ?? '').split(/[,،;\n]+/).map(word).filter(Boolean).slice(0, MAX_ROOMS);
/** The rooms of a floor after its description changed. Rooms keep their number and, once the manager arranged them, their place. used: numbers that are taken. */
export function describe(floor, names, used) {
  const old = [...(floor?.rooms ?? [])], same = old.length === names.length, free = () => { let n = 1; while (used.has(n)) n++; used.add(n); return n; }, auto = layout(names.length), rest = [...old];
  const found = names.map((name, i) => { const j = rest.findIndex((r) => r.name === name); return j >= 0 ? rest.splice(j, 1)[0] : same && !names.includes(old[i].name) ? old[i] : null; });
  return names.map((name, i) => { const r = found[i], at = floor?.fixed ? r ?? { x: .36 + (i % 4) * .04, y: .36 + (i % 4) * .04, w: .26, h: .26 } : auto[i]; return { n: r?.n ?? free(), name, x: at.x, y: at.y, w: at.w, h: at.h }; });
}
const SLOTS = [[.3, .36], [.7, .68], [.7, .32], [.3, .72], [.5, .52]];
/** Places for n stations, shared fairly between the rooms. kept: stations that stay. */
export function spreadHouse(map, n, kept = []) {
  const all = map.floors.flatMap((f) => (f.rooms.length ? f.rooms : [{ x: .12, y: .12, w: .76, h: .76 }, { x: .12, y: .12, w: .76, h: .76 }]).map((r) => ({ r, k: f.k, free: f.rooms.length > 0, n: kept.filter((s) => s.f === f.k && s.x >= r.x && s.x <= r.x + r.w && s.y >= r.y && s.y <= r.y + r.h).length, o: Math.random() }))), out = [];
  while (out.length < n) { const a = all.reduce((p, q) => (q.n + q.o < p.n + p.o ? q : p)), [x, y] = a.free ? SLOTS[a.n % SLOTS.length] : [Math.random(), Math.random()]; out.push({ x: a.r.x + a.r.w * x, y: a.r.y + a.r.h * y, f: a.k }); a.n++; } return out;
}
