// Making a house: a description of its floors, and moving the rooms to where they really are.
import { t } from './i18n.js';
import { $, $$, el, esc, pop, toast } from './ui.js';
import { FLOOR_H, FLOOR_W, MAX_FLOORS, describe, readNames } from './house.js';

/** A form of floors and rooms. Resolves to { floors, files: { [k]: File } }, or null. */
export async function describeHouse(floors = []) {
  let out = null; const used = new Set(floors.map((f) => f.k)), newK = () => { let k = 1; while (used.has(k)) k++; used.add(k); return k; };
  const row = (f, i) => el(`<section class="card hfloor" data-k="${f.k}"><div class="hfhead"><input name="name" maxlength="20" value="${esc(f.name ?? (i ? `${t('floor')} ${i}` : t('floor0')))}" aria-label="${t('floor_name')}"><button type="button" class="x" data-del aria-label="${t('floor_del')}">✕</button></div><textarea name="rooms" rows="2" placeholder="${t('rooms_ex')}" aria-label="${t('rooms')}">${esc((f.rooms ?? []).map((r) => r.name).join(', '))}</textarea><label class="btn hfpic"><input type="file" accept="image/*" hidden><span>${t(f.pic ? 'plan_change' : 'plan_add')}</span></label>${f.pic ? `<label class="hfno"><input type="checkbox" name="nopic"> ${t('plan_remove')}</label>` : ''}</section>`);
  await pop(`<h2>${t('house_build')}</h2><p>${t('house_build_p')}</p><form method="dialog"><div class="hfloors"></div><button type="button" class="btn" data-add>+ ${t('floor_add')}</button><button class="btn go">${t('house_make')}</button></form><button class="link" data-v="">${t('cancel')}</button>`, { cls: 'wide', on: (d) => {
    const list = $('.hfloors', d), look = () => { $('[data-add]', d).disabled = list.children.length >= MAX_FLOORS; $$('[data-del]', list).forEach((b) => { b.hidden = list.children.length < 2; }); }, add = (f) => { list.append(row(f, list.children.length)); look(); }; (floors.length ? floors : [{ k: newK() }]).forEach(add);
    d.addEventListener('click', (e) => { if (e.target.closest('[data-add]')) { add({ k: newK() }); list.lastElementChild.scrollIntoView({ block: 'nearest' }); } const x = e.target.closest('[data-del]'); if (x) { x.closest('.hfloor').remove(); look(); } });
    d.addEventListener('change', (e) => { if (e.target.type === 'file') e.target.nextElementSibling.textContent = e.target.files[0] ? `✓ ${e.target.files[0].name.slice(0, 24)}` : t('plan_add'); });
    $('form', d).onsubmit = () => {
      const files = {}, rows = [...list.children], old = (r) => floors.find((f) => f.k === +r.dataset.k), nums = new Set(floors.flatMap((f) => f.rooms.map((r) => r.n)));
      out = { files, floors: rows.map((r, i) => { const f = old(r), k = +r.dataset.k, file = $('[type=file]', r).files[0], drop = $('[name=nopic]', r)?.checked && !file; if (file) files[k] = file; return { k, name: $('[name=name]', r).value.trim() || (i ? `${t('floor')} ${i}` : t('floor0')), w: f && !drop ? f.w : FLOOR_W, h: f && !drop ? f.h : FLOOR_H, pic: f && !drop ? f.pic : 0, ...(f?.fixed && { fixed: true }), rooms: describe(f, readNames($('[name=rooms]', r).value), nums) }; }) };
    };
  } }); return out;
}

/** Dragging rooms, and their corners. Returns { floors(), stop() }. Works on the floor that the map shows. */
export function arrangeRooms(mv, source) {
  const L = window.L, floors = structuredClone(source), marks = L.layerGroup().addTo(mv.m), snap = (v) => Math.round(v * 100) / 100, MIN = .06;
  const draw = () => {
    marks.clearLayers(); mv.bare(true); const f = floors.find((x) => x.k === mv.cur); if (!f) return; if (!f.rooms.length) toast(t('rooms_none'));
    for (const r of f.rooms) {
      const box = L.rectangle([[0, 0], [1, 1]], { color: '#ffc94d', weight: 3, fillColor: '#ffc94d', fillOpacity: .16, interactive: false }).addTo(marks), dots = [];
      const mark = (cls, html, at, drag) => { const n = L.marker([0, 0], { draggable: true, autoPan: true, icon: L.divIcon({ className: cls, html, iconSize: [30, 30] }) }).addTo(marks); n.on('drag', () => { const p = mv.back(n.getLatLng()); drag(Math.max(0, Math.min(1, snap(p.x))), Math.max(0, Math.min(1, snap(p.y)))); f.fixed = true; look(n); }); n.on('dragend', () => look()); dots.push([n, at]); };
      const look = (held) => { box.setBounds([mv.pos(r.x, r.y + r.h), mv.pos(r.x + r.w, r.y)]); for (const [n, at] of dots) if (n !== held) n.setLatLng(mv.pos(...at())); };
      mark('roommove', `<span>✥ ${esc(r.name)}</span>`, () => [r.x + r.w / 2, r.y + r.h / 2], (x, y) => { r.x = Math.max(0, Math.min(1 - r.w, snap(x - r.w / 2))); r.y = Math.max(0, Math.min(1 - r.h, snap(y - r.h / 2))); });
      mark('corner', '', () => [r.x, r.y], (x, y) => { const a = r.x + r.w, b = r.y + r.h; r.x = Math.min(x, a - MIN); r.y = Math.min(y, b - MIN); r.w = a - r.x; r.h = b - r.y; }); mark('corner', '', () => [r.x + r.w, r.y + r.h], (x, y) => { r.w = Math.max(MIN, x - r.x); r.h = Math.max(MIN, y - r.y); }); look();
    }
  }; mv.onfloor = draw; if (mv.solid) mv.show3d(false); draw(); return { floors: () => floors, stop() { mv.onfloor = null; marks.remove(); mv.bare(false); } };
}
