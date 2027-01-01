// The whole game again, on the map: where everyone walked and where the kills were.
import { COLORS, SPECIAL } from './catalog.js';
import { t } from './i18n.js';
import { $, pop, toast } from './ui.js';
import { call, say } from './net.js';
import { makeMap } from './mapview.js';
import { logLine } from './display.js';

const GAP = 30e3, LENGTH = 60; // a longer silence than GAP is not walked in a straight line; a whole game takes about LENGTH seconds
/** Game time without the meetings. Returns { length, real(ms), play(at) }. */
export function timeline({ from, to, log }) {
  const parts = []; let a = from; for (const e of log) if (e.k === 'meeting') { parts.push([a, e.at]); const end = log.find((x) => x.k === 'voted' && x.at >= e.at); a = end ? end.at : to; } if (a < to) parts.push([a, to]); const length = parts.reduce((n, [x, y]) => n + y - x, 0);
  return { length, real(ms) { for (const [x, y] of parts) { if (ms <= y - x) return x + ms; ms -= y - x; } return to; }, play(at) { let n = 0; for (const [x, y] of parts) { if (at <= x) return n; if (at <= y) return n + at - x; n += y - x; } return n; } };
}
/** Where someone was: [lat, lng] between two readings, or null. list: [[at, lat, lng], ...] in order. */
export function placeAt(list, at) { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m][0] <= at) a = m + 1; else b = m; } const p = list[a - 1], q = list[a]; if (!p) return null; if (!q || q[0] - p[0] > GAP) return p.slice(1); if (p[3] !== q[3]) return p.slice(1); const k = (at - p[0]) / (q[0] - p[0]); return [p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k, p[3]]; }

export async function openReplay(v, ticket) {
  let d; try { d = await call(`rooms/${v.code}/replay?t=${encodeURIComponent(ticket)}`, { method: 'GET' }); } catch (e) { say(e); return; }
  let mv, run = 0; await pop(`<header><h2>${t('replay')}</h2><button class="x" data-v="" aria-label="${t('close')}">✕</button></header><div class="mapbox"></div><p class="rnow" role="status"></p><div class="rbar" dir="ltr"><button class="round rplay" type="button"></button><input type="range" min="0" max="1000" value="0" aria-label="${t('replay')}"><b class="num"></b><button class="btn rspeed" type="button">×1</button><button class="btn rkill" type="button">💀 ⏭</button></div>`, { cls: 'mapp replay', on: async (box) => {
    try { mv = await makeMap($('.mapbox', box), { map: v.map, pic: `/api/rooms/${v.code}/map?v=${v.map.v}`, controls: true, solid: true }); } catch { toast(t('e_offline'), 'bad'); return; } if (!box.isConnected || !box.open) { mv.remove(); mv = null; return; }
    mv.points(v.stations, (id) => ({ cls: SPECIAL[id] ? 'special dim' : 'dim', label: false })); mv.frame(); const L = window.L, time = timeline(d), ways = {}, deaths = {}, lines = {};
    // phones with no GPS, and games with no real map, go by the codes that were scanned
    for (const p of v.players) { const own = mv.geo ? d.places.filter((x) => x[0] === p.id).map((x) => x.slice(1)).sort((a, b) => a[0] - b[0]) : []; ways[p.id] = own.length ? own : (d.trails[p.id] ?? []).map(([at, id]) => { const s = mv.spot(id); return s && [at, s.lat, s.lng, s.f]; }).filter(Boolean); lines[p.id] = L.polyline([], { color: COLORS[p.color], weight: 4, opacity: .65, interactive: false }).addTo(mv.m); }
    const kills = d.log.filter((e) => e.k === 'killed').map((e) => ({ ...e, where: placeAt(ways[e.p] ?? [], e.at) })); for (const e of d.log) if (['killed', 'left'].includes(e.k) || (e.k === 'voted' && e.p)) deaths[e.p] ??= { at: e.at, body: e.k === 'killed', gone: e.k === 'killed' ? d.log.find((x) => x.k === 'meeting' && x.at >= e.at)?.at ?? Infinity : e.at };
    const marks = kills.filter((k) => k.where).map((k) => { const n = L.marker([k.where[0], k.where[1]], { icon: L.divIcon({ className: 'killspot', html: '💀', iconSize: [34, 34] }), interactive: false, zIndexOffset: 800 }); n.at = k.at; n.f = k.where[2]; return n; });
    const range = $('input', box), playBtn = $('.rplay', box), now = $('.rnow', box), clockBox = $('.num', box), SPEED = [1, 2, 4, .5], base = Math.max(1, time.length / 1000 / LENGTH); let ms = 0, on = true, speed = 0, last = performance.now(), drawnAt = 0;
    const here = (f) => !mv.tall || f === mv.cur, point = (w) => { const p = L.latLng(w[0], w[1]); p.f = w[2]; return p; }; mv.onfloor = () => show(true);
    const show = (slow) => {
      const at = time.real(ms), ids = new Set(); for (const p of v.players) { const x = deaths[p.id], dead = x && at >= x.at, w = dead && at >= x.gone ? null : placeAt(ways[p.id], dead ? x.at : at); if (w) { ids.add(p.id); mv.person(p, point(w), `${p.role === 'impostor' ? 'imp' : ''} ${dead ? 'dead' : ''} live`); } if (slow) { const end = dead ? x.at : at; lines[p.id].setLatLngs([...ways[p.id].filter((q) => q[0] <= end && here(q[3])).map((q) => [q[1], q[2]]), ...(w && here(w[2]) ? [[w[0], w[1]]] : [])]); } }
      mv.keepPeople(ids); for (const n of marks) if (n.at <= at && here(n.f)) n.addTo(mv.m); else n.remove(); if (!slow) return;
      const e = d.log.findLast((x) => x.at <= at && time.play(at) - time.play(x.at) < 4000 * base); now.innerHTML = e ? logLine({ players: v.players }, e) : ''; clockBox.textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`; if (document.activeElement !== range || on) range.value = time.length ? ms / time.length * 1000 : 0; playBtn.textContent = on ? '⏸' : '▶'; playBtn.setAttribute('aria-label', t(on ? 'pause' : 'play'));
    };
    const frame = (n) => { if (!mv) return; const dt = Math.min(200, n - last); last = n; if (on) { ms = Math.min(time.length, ms + dt * base * SPEED[speed]); const slow = n - drawnAt > 120 || ms >= time.length; if (slow) drawnAt = n; if (ms >= time.length) on = false; show(slow); } run = requestAnimationFrame(frame); };
    playBtn.onclick = () => { if (!on && ms >= time.length) ms = 0; on = !on; show(true); }; range.oninput = () => { on = false; ms = range.value / 1000 * time.length; show(true); }; $('.rspeed', box).onclick = (e) => { speed = (speed + 1) % SPEED.length; e.target.textContent = `×${SPEED[speed]}`; };
    const jump = $('.rkill', box); jump.hidden = !kills.length; jump.onclick = () => { const lead = 3000 * base, next = kills.map((k) => time.play(k.at)).find((x) => x - lead > ms + 500) ?? time.play(kills[0].at); ms = Math.max(0, next - lead); on = true; show(true); };
    if (!Object.values(ways).some((w) => w.length)) toast(t('replay_none')); show(true); run = requestAnimationFrame(frame);
  } }); cancelAnimationFrame(run); mv?.remove(); mv = null;
}
