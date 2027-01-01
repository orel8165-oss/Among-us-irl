// One map for every use: a real map, a picture of the house, or a house that the site draws when there is neither.
import { STATIONS } from './catalog.js';
import { station } from './i18n.js';
import { crew, esc } from './ui.js';
import { zoneSvg } from './zone.js';

const L = () => window.L;
const load = () => (load.p ??= new Promise((ok, no) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'vendor/leaflet.css'; document.head.append(c); const s = document.createElement('script'); s.src = 'vendor/leaflet.js'; s.onload = ok; s.onerror = () => { load.p = null; no(new Error('leaflet')); }; document.head.append(s); }));
const SAT = ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', 'Tiles © Esri, Maxar, Earthstar Geographics'], STREET = ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', '© OpenStreetMap'];

// ---------------------------------------------------------------- the drawn house. Its rooms hold the stations when the manager gave no map
const ROOMS = [[40, 50, 300, 220], [340, 50, 260, 220], [600, 50, 360, 220], [40, 270, 220, 260], [260, 270, 440, 260], [700, 270, 260, 260], [40, 530, 380, 220], [420, 530, 220, 220], [640, 530, 320, 220]];
const SPOTS = [.25, .75].flatMap((a) => [.3, .75].map((b) => [a, b])), SW = 1000, SH = 800;
export const houseSpot = (i) => { const r = ROOMS[(i * 4 + Math.floor(i / 9)) % 9], [a, b] = SPOTS[Math.floor(i / 9) % 4]; return { x: (r[0] + r[2] * a) / SW, y: (r[1] + r[3] * b) / SH }; };
function house() {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = SW; c.height = SH; x.fillStyle = '#2f5a3c'; x.fillRect(0, 0, SW, SH); for (let i = 0; i < 260; i++) { x.fillStyle = i % 2 ? '#3a6b48' : '#28502f'; x.fillRect((i * 397) % SW, (i * 211) % SH, 5, 5); }
  const FLOOR = ['#c9a574', '#dfe3dc', '#b98d62', '#a9c0c4', '#cfae7e', '#d8c7a4', '#b5946c', '#e6dccb', '#9fb79a']; ROOMS.forEach((r, i) => { x.save(); x.beginPath(); x.rect(...r); x.clip(); x.fillStyle = FLOOR[i]; x.fillRect(...r); x.strokeStyle = 'rgba(10,23,25,.13)'; x.lineWidth = 2; const tile = i % 3 === 1; for (let g = 0; g < 1000; g += tile ? 44 : 24) { x.beginPath(); x.moveTo(r[0], r[1] + g); x.lineTo(r[0] + r[2], r[1] + g); if (tile) { x.moveTo(r[0] + g, r[1]); x.lineTo(r[0] + g, r[1] + r[3]); } x.stroke(); } x.fillStyle = 'rgba(255,107,87,.28)'; if (!tile) x.fillRect(r[0] + r[2] * .3, r[1] + r[3] * .35, r[2] * .4, r[3] * .3); x.restore(); x.strokeStyle = '#0a1719'; x.lineWidth = 12; x.strokeRect(...r); });
  ROOMS.forEach((r, i) => { x.fillStyle = FLOOR[i]; if (i % 3 < 2) x.fillRect(r[0] + r[2] - 8, r[1] + r[3] * .42, 16, 56); if (i < 6) x.fillRect(r[0] + Math.min(90, r[2] * .4), r[1] + r[3] - 8, 56, 16); }); return c.toDataURL('image/png');
}

/**
 * v: { map, stations }. pic: address of the house picture. Returns the Leaflet map with a few helpers.
 * pos(x, y) turns a station's place into the map's own, and back(latlng) does the opposite.
 */
export async function makeMap(box, { map, pic, stations = [], locked = false, controls = false }) {
  await load(); const geo = map.kind === 'geo', w = map.kind === 'image' ? map.w : SW, h = map.kind === 'image' ? map.h : SH, k = 1000 / Math.max(w, h);
  const m = L().map(box, { crs: geo ? L().CRS.EPSG3857 : L().CRS.Simple, zoomControl: controls, attributionControl: geo, minZoom: geo ? 3 : -4, maxZoom: geo ? 22 : 4, zoomSnap: geo ? 1 : 0, dragging: !locked, touchZoom: !locked, scrollWheelZoom: !locked, doubleClickZoom: !locked, boxZoom: false, keyboard: false, fadeAnimation: false });
  const pos = (x, y) => (geo ? L().latLng(y, x) : L().latLng(-y * h * k, x * w * k)), back = (p) => (geo ? { x: p.lng, y: p.lat } : { x: p.lng / w / k, y: -p.lat / h / k }), marks = L().layerGroup().addTo(m), people = {}; let tiles;
  const layer = (sat) => { tiles?.remove(); const [u, a] = sat ? SAT : STREET; tiles = L().tileLayer(u, { attribution: a, maxNativeZoom: sat ? 18 : 19, maxZoom: 22 }).addTo(m); };
  if (geo) { m.attributionControl.setPrefix(''); layer(true); m.setView([map.lat, map.lng], map.zoom); } else { const b = L().latLngBounds(pos(0, 1), pos(1, 0)); L().imageOverlay(map.kind === 'image' ? pic : house(), b).addTo(m); m.setMaxBounds(b.pad(.35)); m.fitBounds(b, { animate: false }); }
  /** Where a station is, or null when nobody has placed it. */
  const where = (s, i) => (Number.isFinite(s?.x) ? pos(s.x, s.y) : map.kind === 'none' ? pos(houseSpot(i).x, houseSpot(i).y) : null), spot = (id) => { const i = stations.findIndex((s) => s.id === id); return i < 0 ? null : where(stations[i], i); };
  const api = {
    m, pos, back, geo, layer, spot, w: w * k, h: h * k,
    /** look(id) gives { cls, label }, or null to leave the station out. */
    points(list, look = () => ({})) { stations = list; marks.clearLayers(); list.forEach((s, i) => { const p = where(s, i), o = look(s.id); if (!p || !o) return; const n = L().marker(p, { draggable: !!api.moved, icon: L().divIcon({ className: `pin ${o.cls ?? ''}`, html: `<i>${STATIONS[s.id].icon}</i>${o.label === false ? '' : `<span>${esc(station(s.id))}</span>`}`, iconSize: [36, 36], iconAnchor: [18, 18] }), zIndexOffset: o.cls?.includes('mine') ? 500 : 0 }).addTo(marks); if (api.tap) n.on('click', () => api.tap(s.id)); if (api.moved) { n.on('dragstart', () => { api.held = true; }); n.on('dragend', () => { api.held = false; api.moved(s.id, back(n.getLatLng())); }); } }); },
    /** A person on the map. at: a map place, or null to remove. */
    person(p, at, cls = '') { const old = people[p.id]; if (!at) { old?.remove(); delete people[p.id]; return; } const key = `${p.color}${p.name}${cls}`; if (old && old.key === key) { old.setLatLng(at); return; } old?.remove(); const n = people[p.id] = L().marker(at, { icon: L().divIcon({ className: `who ${cls}`, html: `${crew(p.color, 38, cls.includes('dead') ? 'dead' : '')}<span>${esc(p.name)}</span>`, iconSize: [38, 38], iconAnchor: [19, 30] }), zIndexOffset: 1000 }).addTo(m); n.key = key; if (api.pick) n.on('click', () => api.pick(p.id)); },
    keepPeople(ids) { for (const id of Object.keys(people)) if (!ids.has(id)) { people[id].remove(); delete people[id]; } },
    frame() { if (api.area) { m.fitBounds(api.area.pad(.06), { animate: false, maxZoom: 21 }); return; } const ps = stations.map((s, i) => where(s, i)).filter(Boolean); if (geo && ps.length > 1) m.fitBounds(L().latLngBounds(ps).pad(.35), { animate: false, maxZoom: 20 }); },
    resize: () => { m.invalidateSize({ animate: false }); if (!geo) m.fitBounds(L().latLngBounds(pos(0, 1), pos(1, 0)), { animate: false }); }, remove: () => { ro.disconnect(); m.remove(); },
  };
  /** Draws the play area, or takes it away. Everything outside it goes dark. */
  let drawn = []; api.zone = (z) => {
    drawn.forEach((x) => x.remove()); drawn = []; api.area = null; if (!geo || !z) return; const { svg, bounds } = zoneSvg(z); api.area = L().latLngBounds(bounds);
    drawn = [L().polygon([[[85, -540], [85, 540], [-85, 540], [-85, -540]], z.p], { stroke: false, fillColor: '#0a1719', fillOpacity: .55, interactive: false }).addTo(m), L().svgOverlay(svg, bounds, { interactive: false }).addTo(m)];
  };
  /** Parts of the area that have a name, and forbidden places in red. */
  let spots = []; const patch = (a) => { const o = a.bad ? { color: '#ff3b30', weight: 3, dashArray: '9 7', fillColor: '#e0261b', fillOpacity: .42 } : { color: '#59e0e6', weight: 2, fillColor: '#59e0e6', fillOpacity: .13 }, n = a.p.length; return [L().polygon(a.p, { ...o, interactive: false }).addTo(m), L().marker([a.p.reduce((x, q) => x + q[0], 0) / n, a.p.reduce((x, q) => x + q[1], 0) / n], { interactive: false, zIndexOffset: -900, icon: L().divIcon({ className: `aname ${a.bad ? 'bad' : ''}`, html: `<span>${a.bad ? '⛔ ' : ''}${esc(a.name ?? '')}</span>`, iconSize: [0, 0] }) }).addTo(m)]; };
  api.areas = (list) => { spots.forEach((x) => x.remove()); spots = geo ? (list ?? []).flatMap(patch) : []; }; let sketch = []; api.sketch = (a) => { sketch.forEach((x) => x.remove()); sketch = a ? patch(a) : []; };
  api.zone(map.zone); api.areas(map.areas);
  let first = true; const ro = new ResizeObserver(() => { if (first) { first = false; return; } api.resize(); }); ro.observe(box); api.points(stations); return api;
}
/** Which way every player can be placed: live, or by the last code they scanned. */
export function placeOf(mv, p, locs) { const l = locs?.[p.id]; if (mv.geo && l && !p.dead) return { at: mv.pos(l[1], l[0]), when: l[3], live: true }; const s = p.last && mv.spot(p.last.id); if (!s) return null; const n = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0) % 8, d = mv.geo ? 2e-5 : 26; return { at: window.L.latLng(s.lat + Math.sin(n) * d, s.lng + Math.cos(n) * d), when: p.last.at, id: p.last.id }; }
