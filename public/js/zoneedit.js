// Marking the play area with a finger or a mouse: tap the corners one after the other, then drag them anywhere.
import { CELLS, MAX_CORNERS } from './zone.js';

/** changed(zone or null, closed) runs after every change. show(zone or null) draws the shape while it is being made. */
export function editZone(mv, zone, changed, show = (z) => mv.zone(z)) {
  const L = window.L, m = mv.m, marks = L.layerGroup().addTo(m), line = L.polyline([], { color: '#ffc94d', weight: 4, dashArray: '8 8', interactive: false }).addTo(m); let p = (zone?.p ?? []).map((a) => [...a]), cell = zone?.cell ?? 10, closed = p.length > 2, held = false;
  const value = () => (p.length > 2 ? { p, cell } : null), fix = (ll) => [+ll.lat.toFixed(7), +ll.lng.toFixed(7)], mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const look = () => { show(value()); line.setLatLngs(closed ? [] : p); }, done = () => { look(); dots(); changed(value(), closed); };
  const dot = (at, cls, on) => { const n = L.marker(at, { draggable: !!on.drag, autoPan: !!on.drag, icon: L.divIcon({ className: `corner ${cls}`, iconSize: [30, 30] }), zIndexOffset: cls === 'mid' ? 0 : 900 }).addTo(marks); n.on('dragstart', () => { held = true; on.start?.(); }); n.on('drag', () => { on.drag(fix(n.getLatLng())); look(); }); n.on('dragend', () => { setTimeout(() => { held = false; }); done(); }); n.on('click', () => { if (!held) on.click?.(); }); };
  function dots() {
    marks.clearLayers(); p.forEach((a, i) => dot(a, !closed && !i && p.length > 2 ? 'first' : '', { drag: (x) => { p[i] = x; }, click: () => { if (!closed) { if (!i && p.length > 2) { closed = true; done(); } } else if (p.length > 3) { p.splice(i, 1); done(); } } }));
    if (closed && p.length < MAX_CORNERS) p.forEach((a, i) => dot(mid(a, p[(i + 1) % p.length]), 'mid', { start: () => p.splice(i + 1, 0, a), drag: (x) => { p[i + 1] = x; } }));
  }
  const tap = (e) => { if (closed || held || p.length >= MAX_CORNERS) return; p.push(fix(e.latlng)); done(); }; m.on('click', tap); m.doubleClickZoom.disable(); look(); dots();
  return {
    get closed() { return closed; }, get count() { return p.length; }, value,
    undo() { p.pop(); done(); }, clear() { p = []; closed = false; done(); }, grow(d) { const i = CELLS.indexOf(cell); cell = CELLS[Math.max(0, Math.min(CELLS.length - 1, (i < 0 ? 1 : i) + d))]; done(); },
    stop() { m.off('click', tap); m.doubleClickZoom.enable(); marks.remove(); line.remove(); show(value()); },
  };
}
