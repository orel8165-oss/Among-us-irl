// The house in three dimensions: floors above each other, with their walls, stations and players. Drag to turn it, tap a floor to open it.
import { STATIONS } from './catalog.js';
import { station } from './i18n.js';
import { el, esc, crew } from './ui.js';

const WALL = 26, GAP = 152, SIZE = 300, COLOR = ['#c9a574', '#a9c0c4', '#cfae7e', '#b5c9a3', '#d8c7a4', '#b98d62', '#dfe3dc', '#c3b0d1'];
/** A floor as a picture: its rooms with their names. over: on top of an uploaded plan, so mostly see-through. */
export function drawFloor(f, over) {
  const k = 1400 / Math.max(f.w, f.h), W = Math.round(f.w * k), H = Math.round(f.h * k), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; if (!over) { x.fillStyle = '#54707a'; x.fillRect(0, 0, W, H); }
  for (const r of f.rooms) { const q = [r.x * W, r.y * H, r.w * W, r.h * H]; x.save(); x.beginPath(); x.rect(...q); x.clip(); x.fillStyle = COLOR[r.n % COLOR.length]; x.globalAlpha = over ? .18 : 1; x.fillRect(...q); x.globalAlpha = over ? 0 : .12; x.strokeStyle = '#0a1719'; x.lineWidth = 2; for (let g = 0; g < q[3]; g += 34) { x.beginPath(); x.moveTo(q[0], q[1] + g); x.lineTo(q[0] + q[2], q[1] + g); x.stroke(); } x.restore(); x.strokeStyle = '#0a1719'; x.lineWidth = over ? 6 : 12; x.strokeRect(...q); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; for (const r of f.rooms) { const w = r.w * W, h = r.h * H; let s = Math.min(52, h * .3); x.font = `800 ${s}px Rubik, sans-serif`; s *= Math.min(1, w * .86 / x.measureText(r.name).width); x.font = `800 ${s}px Rubik, sans-serif`; x.strokeStyle = '#fffaf0cc'; x.lineWidth = s * .2; x.fillStyle = '#0a1719'; const at = [(r.x + r.w / 2) * W, r.y * H + Math.min(h / 2, s * .75 + 12)]; x.strokeText(r.name, ...at); x.fillText(r.name, ...at); }
  if (!over) { x.strokeStyle = '#0a1719'; x.lineWidth = 16; x.strokeRect(0, 0, W, H); } return c.toDataURL('image/png');
}
/** pic(floor) is the address of an uploaded plan. on: { floor(k), pick(player id), tap(station id) }. */
export function house3d(map, pic, on) {
  const root = el('<div class="h3" dir="ltr"><div class="h3s"></div></div>'), scene = root.firstElementChild, floors = {}, people = {}, n = map.floors.length; let rx = 66, rz = -32, pins = [];
  map.floors.forEach((f, i) => {
    const u = SIZE / Math.max(f.w, f.h), W = f.w * u, H = f.h * u, z = (i - (n - 1) / 2) * GAP, at = `translate(${-W / 2}px,${-H / 2}px) translateZ(${z}px)`, d = el(`<div class="h3f" data-f="${f.k}" style="width:${W}px;height:${H}px;transform:${at}"></div>`), img = [drawFloor(f, !!f.pic), f.pic && pic(f)].filter(Boolean); d.style.backgroundImage = img.map((s) => `url("${s}")`).join(',');
    const lines = new Map(), wall = (x, y, len, up, out) => { const key = [x, y, len].map((v) => Math.round(v / 3)).join() + up; if (len > 2 && !lines.has(key)) lines.set(key, `<i class="${out ? 'out' : ''}" style="width:${len.toFixed(1)}px;height:${WALL}px;transform:translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) ${up ? 'rotateZ(90deg) ' : ''}rotateX(90deg)"></i>`); };
    wall(0, 0, W, false, true); wall(0, H, W, false, true); wall(0, 0, H, true, true); wall(W, 0, H, true, true); for (const r of f.rooms) { const [x, y, w, h] = [r.x * W, r.y * H, r.w * W, r.h * H]; wall(x, y, w, false); wall(x, y + h, w, false); wall(x, y, h, true); wall(x + w, y, h, true); }
    d.innerHTML = [...lines.values()].join('') + `<div class="h3b h3n" style="--x:0px;--y:0px;--z:0px"><b>${esc(f.name)}</b></div>`; scene.append(d); floors[f.k] = { d, W, H };
  });
  const turn = () => { const a = rz * Math.PI / 180, b = rx * Math.PI / 180, f = Object.values(floors), W = Math.max(...f.map((x) => x.W)), H = Math.max(...f.map((x) => x.H)), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = W * c + H * s, h = (W * s + H * c) * Math.cos(b) + ((n - 1) * GAP + WALL * 2) * Math.sin(b), k = Math.max(.3, Math.min(3, (root.clientWidth - 90) / w, (root.clientHeight - 90) / h)); scene.style.cssText = `--rx:${rx}deg;--rz:${rz}deg;--k:${1 / k};transform:scale(${k}) rotateX(${rx}deg) rotateZ(${rz}deg)`; };
  let from = null, moved = false; root.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY, rx, rz }; moved = false; });
  root.addEventListener('pointermove', (e) => { if (!from) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; if (!moved && Math.hypot(dx, dy) < 8) return; if (!moved) { moved = true; root.setPointerCapture(e.pointerId); } rz = from.rz - dx * .5; rx = Math.max(25, Math.min(78, from.rx - dy * .3)); turn(); }); for (const k of ['pointerup', 'pointercancel']) root.addEventListener(k, () => { from = null; });
  root.addEventListener('click', (e) => { e.stopPropagation(); if (moved) { moved = false; return; } const q = (s) => e.target.closest(s), w = q('[data-who]'), p = q('[data-pin]'), f = q('[data-f]'); if (w && on.pick) on.pick(w.dataset.who); else if (p && on.tap) on.tap(p.dataset.pin); else if (f) on.floor(+f.dataset.f); });
  const size = new ResizeObserver(turn); size.observe(root); const put = (n, k, x, y) => { const f = floors[k]; if (n.parentNode !== f.d) f.d.append(n); n.style.setProperty('--x', `${x * f.W}px`); n.style.setProperty('--y', `${y * f.H}px`); };
  return {
    root, turn,
    points(list, look) { pins.forEach((x) => x.remove()); pins = []; for (const s of list) { const o = floors[s.f] && Number.isFinite(s.x) && look(s.id); if (!o) continue; const n = el(`<div class="h3b"><button class="h3p ${o.cls ?? ''}" data-pin="${s.id}" aria-label="${esc(station(s.id))}">${STATIONS[s.id].icon}</button></div>`); put(n, s.f, s.x, s.y); pins.push(n); } },
    /** x and y are 0 to 1 on the floor k. No k: take the player away. */
    person(p, k, x, y, cls) { const key = `${p.color}${p.name}${cls}${p.note ?? ''}`; let n = people[p.id]; if (!floors[k]) { n?.remove(); delete people[p.id]; return; } if (n?.key !== key) { n?.remove(); n = people[p.id] = el(`<div class="h3b"><button class="h3w who ${cls}" data-who="${p.id}">${crew(p.color, 32, cls.includes('dead') ? 'dead' : '')}<span>${esc(p.name)}${p.note ? `<small>${p.note}</small>` : ''}</span></button></div>`); n.key = key; } put(n, k, x, y); },
    keep(ids) { for (const id of Object.keys(people)) if (!ids.has(id)) { people[id].remove(); delete people[id]; } }, remove() { size.disconnect(); root.remove(); },
  };
}
