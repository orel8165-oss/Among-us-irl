// The play area on a real map: a free shape, { p: [[lat, lng], ...], cell: metres }, with a grid inside. Squares are called B3: letter across, number down.
import { roomSpot, roomsOf } from './house.js';
export const CELLS = [5, 10, 20, 50, 100], MAX_CORNERS = 30, MAX_AREAS = 12, LINES = 26;
/** Seconds to come back after leaving the play area, before the manager is called. */
export const OUT_FOR = 15;
const M = 111320;

/** Everything about the grid, in metres from the top left corner. The squares grow when the area is too big for 26 across. */
export function gridOf({ p, cell }) {
  const lats = p.map((a) => a[0]), lngs = p.map((a) => a[1]), n = Math.max(...lats), s = Math.min(...lats), w = Math.min(...lngs), e = Math.max(...lngs), kx = M * Math.cos((n + s) / 2 * Math.PI / 180), W = Math.max(1, (e - w) * kx), H = Math.max(1, (n - s) * M);
  const need = Math.max(W, H) / LINES; let c = CELLS.find((x) => x >= cell && x >= need) ?? Math.ceil(need / 100) * 100; const cols = Math.ceil(W / c), rows = Math.ceil(H / c);
  const xy = (lat, lng) => [(lng - w) * kx, (n - lat) * M]; return { n, s, w, e, W, H, cell: c, cols, rows, xy, line: p.map((a) => xy(...a)) };
}
const inside = ([x, y], l) => { let on = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[i], [c, d] = l[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) on = !on; } return on; };
const name = (col, row) => `${String.fromCharCode(65 + col)}${row + 1}`;
export const inZone = (zone, lat, lng) => { const g = gridOf(zone); return inside(g.xy(lat, lng), g.line); };
/** The square a station is in, such as B3, or '' outside the area or without one. */
export function cellOf(map, s) { if (map?.kind !== 'geo' || !map.zone || !Number.isFinite(s?.x)) return ''; const g = gridOf(map.zone), at = g.xy(s.y, s.x); return inside(at, g.line) ? name(Math.floor(at[0] / g.cell), Math.floor(at[1] / g.cell)) : ''; }
const areaAt = (map, lat, lng, bad) => (map?.areas ?? []).find((a) => !!a.bad === bad && inZone(a, lat, lng));
/** Is the point in a forbidden place? */
export const isBad = (map, lat, lng) => !!areaAt(map, lat, lng, true);
/** What to call a point ({ x: lng, y: lat }): the named place, the square, or both. */
export function spotName(map, s) { if (map?.kind === 'house') return roomSpot(map, s); if (map?.kind !== 'geo' || !Number.isFinite(s?.x)) return ''; return [areaAt(map, s.y, s.x, false)?.name, cellOf(map, s)].filter(Boolean).join(' · '); }
/** The names of places that whoever found a body can choose from. */
export const placesOf = (map) => (map?.kind === 'house' ? roomsOf(map).map((r) => r.label) : (map?.areas ?? []).filter((a) => a.name && !a.bad).map((a) => a.name));
/** Metres from the nearest edge of a shape. */
function edge([x, y], l) { let d = Infinity; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const [a, b] = l[j], [c, e] = l[i], u = c - a, w = e - b, k = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * w) / (u * u + w * w || 1))); d = Math.min(d, Math.hypot(x - a - k * u, y - b - k * w)); } return d; }
/** 'zone' when a phone is outside the play area, 'bad' when it is in a forbidden place, or ''. Places are metres off, so up to 10 metres of doubt count as inside. */
export function breach(map, lat, lng, acc = 0) { if (map?.kind !== 'geo') return ''; if (isBad(map, lat, lng)) return 'bad'; if (!map.zone) return ''; const g = gridOf(map.zone), at = g.xy(lat, lng); return !inside(at, g.line) && edge(at, g.line) > Math.min(10, acc) ? 'zone' : ''; }
/** Places for stations, as far from each other and from `kept` as the area allows. kept and the answer: [{ x: lng, y: lat }]. */
export function spread(map, n, kept = []) {
  const g = gridOf(map.zone), step = Math.sqrt(g.W * g.H / 1600), bad = (map.areas ?? []).filter((a) => a.bad), all = [], back = ([x, y]) => ({ x: g.w + x / g.W * (g.e - g.w), y: g.n - y / g.H * (g.n - g.s) });
  for (let y = step / 2; y < g.H; y += step) for (let x = step / 2; x < g.W; x += step) { const a = [x + (Math.random() - .5) * step * .8, y + (Math.random() - .5) * step * .8]; if (!inside(a, g.line)) continue; const b = back(a); if (!isBad(map, b.y, b.x)) all.push({ a, b, d: Math.min(edge(a, g.line), ...bad.map((z) => edge(a, z.p.map((q) => g.xy(...q))))) * 2 }); }
  const out = [], near = (a) => { for (const c of all) c.d = Math.min(c.d, Math.hypot(c.a[0] - a[0], c.a[1] - a[1])); }; kept.forEach((s) => near(g.xy(s.y, s.x)));
  while (out.length < n && all.length) { const c = all.reduce((p, q) => (q.d > p.d ? q : p)); out.push(c.b); near(c.a); } return out;
}
/** Square metres. */
export function sizeOf(zone) { const { line: l } = gridOf(zone); let a = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) a += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return Math.round(Math.abs(a) / 2); }

let count = 0;
/** One drawing for the whole grid, so a phone moves one thing and not hundreds. */
export function zoneSvg(zone) {
  const g = gridOf(zone), c = g.cell, id = `zone${count++}`, pts = g.line.map((a) => a.map((v) => v.toFixed(2)).join()).join(' '); let d = '', text = '';
  for (let i = 1; i < g.cols; i++) d += `M${i * c} 0V${g.H}`; for (let i = 1; i < g.rows; i++) d += `M0 ${i * c}H${g.W}`;
  for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) if (inside([(x + .5) * c, (y + .5) * c], g.line)) text += `<text x="${(x + .5) * c}" y="${(y + .5) * c}">${name(x, y)}</text>`;
  const n = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); n.setAttribute('viewBox', `0 0 ${g.W} ${g.H}`); n.setAttribute('preserveAspectRatio', 'none'); n.setAttribute('class', 'zone');
  n.innerHTML = `<clipPath id="${id}"><polygon points="${pts}"/></clipPath><g clip-path="url(#${id})"><path d="${d}"/><g font-size="${c * .3}">${text}</g></g><polygon class="edge" points="${pts}"/>`; return { svg: n, bounds: [[g.s, g.w], [g.n, g.e]] };
}
