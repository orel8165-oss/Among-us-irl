// The play area on a real map: a free shape, { p: [[lat, lng], ...], cell: metres }, with a grid inside. Squares are called B3: letter across, number down.
export const CELLS = [5, 10, 20, 50, 100], MAX_CORNERS = 30, LINES = 26;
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
