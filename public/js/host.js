// The manager: settings, the map and its points, the QR pages, and running the game.
import { RULES, RULE_GROUPS, SECONDS, STATIONS, TASKS, SPECIAL, MIN_PLAYERS, maxImpostors, LENS } from './catalog.js';
import { t, station } from './i18n.js';
import { $, esc, put, crew, icon, pop, ask, toast, mmss, awake, store } from './ui.js';
import { connect, call, say } from './net.js';
import { me, keep } from './account.js';
import { makeMap } from './mapview.js';
import { qrSvg, pdf, download } from './qr.js';
import { qrText } from './camera.js';
import { meetingHtml, overHtml } from './meeting.js';
import { feed, joinQr } from './display.js';
import { play as sfx } from './sound.js';

const TABS = ['settings', 'map', 'qr', 'start'], TICON = { settings: 'gear', map: 'map', qr: 'scan', start: 'phone' };
/** A smaller JPEG of a chosen picture. */
async function shrink(file) { const url = URL.createObjectURL(file); try { const i = new Image(); i.src = url; await i.decode(); for (let max = 1800, q = .84; ; max *= .8, q -= .05) { const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); if (b.size < 1_400_000) return { blob: b, w: c.width, h: c.height }; } } finally { URL.revokeObjectURL(url); } }

export function hostScreen(app, { code, ticket, fresh }, home) {
  app.innerHTML = '<main class="host"><nav class="tabs"></nav><div class="hbody"></div></main>'; const root = $('.host', app), nav = $('.tabs', app), body = $('.hbody', app); let v = null, tab = 'settings', mode = '', part = null, mv = null, mapKey = '', cur = null, first = fresh, stopped = false, houses = null, area = false; store.set('host', { code, ticket }); void awake(true);
  const again = () => { if (!document.hidden) void awake(true); }; document.addEventListener('visibilitychange', again);
  const quit = () => { if (stopped) return; stopped = true; part?.stop(); mv?.remove(); net.close(); document.removeEventListener('visibilitychange', again); void awake(false); home(); };
  const net = connect(code, ticket, { view, loc: () => part?.loc(), gone: (why) => { store.set('host', null); quit(); toast(t(why), 'bad'); } }), pic = () => `/api/rooms/${code}/map?v=${v.map.v}`;

  function view(n, events) {
    v = n; if (first) { first = false; if (me.rules) net.send('settings', { v: me.rules }); }
    for (const e of events) if (['meeting', 'sab', 'noise', 'start', 'kill'].includes(e.k)) sfx(e.k); else if (e.k === 'over') sfx('win'); else if (e.k === 'fixed') sfx('done');
    if (v.phase !== mode) { mode = v.phase; part?.stop(); part = null; dropMap(); body.replaceChildren(); body.__h = null; root.dataset.mode = mode; if (mode === 'lobby' && events.some((e) => e.k === 'lobby')) tab = 'start'; }
    draw();
  }
  const dropMap = () => { mv?.remove(); mv = null; mapKey = ''; };
  function draw() {
    if (!v || stopped) return; const lobby = mode === 'lobby'; put(nav, lobby ? `<button class="round" data-act="home" aria-label="${t('h_quit')}">${icon('back')}</button>${TABS.map((k) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${icon(TICON[k])}<span>${t(`h_${k}`)}</span></button>`).join('')}<span class="codebox" dir="ltr">${v.code}</span>` : '');
    if (mode === 'meeting') put(body, `${meetingHtml(v)}<div class="htools"><button class="btn" data-act="next">${t('next')}</button></div>`);
    if (mode === 'over') put(body, overHtml(v, null, `<button class="btn go" data-act="again">${t('h_again')}</button><button class="link" data-act="home">${t('h_quit')}</button>`));
    if (mode === 'play') { part ??= feed(body, net, () => `<div class="htools"><span class="secret">${t('h_secret')}</span><button class="btn" data-act="meeting">${t('h_meeting')}</button><button class="btn red" data-act="end">${t('h_end')}</button><span class="pin">${t('d_feed')}: <b dir="ltr">${v.pin}</b></span></div>`); part.view(v); }
    if (lobby) { if (tab !== 'map') dropMap(); ({ settings, map, qr, start })[tab](); }
  }
  // ---------------------------------------------------------------- settings
  function settings() {
    const r = v.settings, row = (k) => { const d = RULES[k], x = r[k], label = `<span>${t(`o_${k}`)}</span>`; if (Array.isArray(d)) return `<div class="opt">${label}<div class="step"><button data-set="${k}" data-d="-1" aria-label="−" ${x <= d[1] ? 'disabled' : ''}>−</button><b>${SECONDS.has(k) ? (x < 60 ? `${x} ${t('sec')}` : mmss(x)) : x}</b><button data-set="${k}" data-d="1" aria-label="+" ${x >= d[2] ? 'disabled' : ''}>+</button></div></div>`; if (d.of) return `<div class="opt">${label}<div class="seg">${d.of.map((o) => `<button data-set="${k}" data-o="${o}" class="${o === x ? 'on' : ''}">${t(`v_${o}`)}</button>`).join('')}</div></div>`; return `<div class="opt">${label}<button class="sw ${x ? 'on' : ''}" role="switch" aria-checked="${x}" aria-label="${t(`o_${k}`)}" data-set="${k}"><i></i></button></div>`; };
    put(body, `<div class="panels">${Object.entries(RULE_GROUPS).map(([g, keys]) => `<section class="card"><h2>${t(`g_${g}`)}</h2>${keys.filter((k) => r.sabotage || !['sabCd', 'reactor'].includes(k)).map(row).join('')}${g === 'roles' ? ['scientist', 'noisemaker', 'jester'].map((k) => `<p class="dim"><b>${t(`r_${k}`)}:</b> ${t(`rd_${k}`)}</p>`).join('') : ''}</section>`).join('')}</div>`);
  }
  // ---------------------------------------------------------------- the map and its points
  function map() {
    const kind = v.map.kind, todo = v.stations.filter((s) => !Number.isFinite(s.x)).length; if (!$('.hmap', body)) { body.__h = null; body.innerHTML = '<div class="hmap"><div class="mkinds"></div><div class="mwork"><div class="mbox"></div><div class="mlist"></div></div></div>'; dropMap(); }
    put($('.mkinds', body), `${['none', 'image', 'geo'].map((k) => `<button class="card ${k === kind ? 'on' : ''}" data-kind="${k}"><b>${t(`map_${k}`)}</b><small>${t(`map_${k}_d`)}</small></button>`).join('')}<div class="mtools">${kind === 'image' ? `<button class="btn" data-act="pick">${t('map_upload')}</button>` : ''}${kind === 'geo' || area ? `<button class="btn" data-act="here">${t('map_here')}</button><button class="btn go" data-act="area">${t('map_area')}</button><button class="btn" data-act="tiles">${mv?.sat === false ? t('sat') : t('street')}</button>` : ''}<button class="btn" data-act="shuffle">${t('shuffle')}</button><button class="btn" data-act="house">${t('house_save')}</button><button class="btn" data-act="houses">${t('houses')}</button></div>`);
    $('.hmap', body).dataset.kind = area ? 'geo' : kind; const list = $('.mlist', body); if (!list.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') put(list, `<p>${kind === 'none' ? t('map_none_d') : `${t('map_point')}${todo ? ` · ${t('map_left')}: <b>${todo}</b>` : ' ✓'}`}</p>${v.stations.map((s) => `<div class="stn ${cur === s.id ? 'on' : ''} ${kind !== 'none' && Number.isFinite(s.x) ? 'set' : ''}"><button data-stn="${s.id}">${STATIONS[s.id].icon} <b>${station(s.id)}</b><small>${TASKS[s.id] ? t(`len_${TASKS[s.id].len}`) : ''}</small></button><input data-desc="${s.id}" maxlength="80" value="${esc(s.desc ?? '')}" placeholder="${t('map_desc')}" aria-label="${station(s.id)}: ${t('map_desc')}"></div>`).join('')}`);
    const want = area ? { kind: 'geo', lat: 31.8, lng: 35, zoom: 8 } : v.map, key = JSON.stringify([want.kind, want.v, want.lat, want.lng]); if (want.kind === 'none') { dropMap(); return; } if (key !== mapKey) void openMap(want, key); else if (mv) points();
  }
  async function openMap(want, key) { dropMap(); mapKey = key; const box = $('.mbox', body); box.replaceChildren(); let x; try { x = await makeMap(box, { map: want, pic: pic(), controls: true }); } catch { mapKey = ''; return; } if (mapKey !== key || !box.isConnected) { x.remove(); return; } mv = x; mv.sat = true; mv.tap = (id) => { cur = id; draw(); }; points(); mv.m.on('click', (e) => { if (!cur || area) return; const p = mv.back(e.latlng); if (!mv.geo && (p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1)) return; net.send('station', { id: cur, x: p.x, y: p.y }); const i = v.stations.findIndex((s) => s.id === cur), rest = [...v.stations.slice(i + 1), ...v.stations.slice(0, i)].find((s) => !Number.isFinite(s.x)); cur = rest?.id ?? null; sfx('tap'); }); if (area) locate(); }
  const points = () => mv.points(area ? [] : v.stations, (id) => ({ cls: `${id === cur ? 'mine' : ''} ${SPECIAL[id] ? 'special' : ''}` })), locate = () => navigator.geolocation?.getCurrentPosition((p) => mv?.m.setView([p.coords.latitude, p.coords.longitude], 19, { animate: false }), () => toast(t('e_bad'), 'bad'), { enableHighAccuracy: true, timeout: 12e3 });
  const file = () => new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => ok(i.files[0]); i.click(); });
  async function picture() { const f = await file(); if (!f) return; try { const p = await shrink(f); await call(`rooms/${code}/map?t=${ticket}`, { method: 'PUT', raw: p.blob }); area = false; net.send('map', { v: { kind: 'image', w: p.w, h: p.h, v: Date.now() } }); } catch (e) { say(e.message.startsWith('e_') ? e : new Error('e_picture')); } }
  // ---------------------------------------------------------------- saved houses
  async function saveHouse() {
    let name; await pop(`<h2>${t('house_save')}</h2><p>${t('house_p')}</p><form method="dialog"><input maxlength="30" value="${esc(store.get('house')?.name ?? '')}" placeholder="${t('house_name')}" aria-label="${t('house_name')}" required><button class="btn go">${t('save')}</button></form><button class="link" data-v="">${t('cancel')}</button>`, { on: (d) => { $('form', d).onsubmit = () => { name = $('input', d).value.trim(); }; } }); if (!name) return;
    const old = store.get('house'), id = old?.name === name ? old.id : [...crypto.getRandomValues(new Uint8Array(10))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); try { await call(`maps/${id}`, { method: 'PUT', body: { name, settings: v.settings, map: v.map, stations: v.stations } }); if (v.map.kind === 'image') await call(`maps/${id}/pic`, { method: 'PUT', raw: await (await fetch(pic())).blob() }); store.set('house', { id, name }); toast(t('house_saved'), 'ok'); } catch (e) { say(e); }
  }
  async function openHouses() {
    try { houses = (await call('maps', { method: 'GET' })).maps; } catch (e) { say(e); return; }
    const r = await pop(`<header><h2>${t('houses')}</h2><button class="x" data-v="" aria-label="${t('close')}">✕</button></header>${houses.length ? `<ul class="places">${houses.map((h) => `<li>🏠<span>${esc(h.name)}<small>${t(`map_${h.map?.kind ?? 'none'}`)} · ${h.stations?.length ?? 0}</small></span><button class="btn go" data-v="+${h.id}">${t('house_load')}</button><button class="btn red" data-v="-${h.id}" aria-label="${t('del')}">✕</button></li>`).join('')}</ul>` : `<p>${t('house_none')}</p>`}`); if (!r) return; const h = houses.find((x) => x.id === r.slice(1));
    try { if (r[0] === '-') { if (await ask(t('house_del'), t('del'))) await call(`maps/${h.id}`, { method: 'DELETE' }); void openHouses(); return; } let m = h.map; if (m.kind === 'image') { await call(`rooms/${code}/map?t=${ticket}`, { method: 'PUT', raw: await call(`maps/${h.id}/pic`, { method: 'GET' }) }); m = { ...m, v: Date.now() }; } area = false; cur = null; net.send('load', { settings: h.settings, map: m, stations: h.stations }); store.set('house', { id: h.id, name: h.name }); } catch (e) { say(e); }
  }
  // ---------------------------------------------------------------- QR codes, players and the start
  function qr() { const group = (name, list) => (list.length ? `<h2>${name}</h2><div class="qrs">${list.map((s) => `<figure class="card">${qrSvg(qrText('q', s.id))}<figcaption><b>${STATIONS[s.id].icon} ${station(s.id)}</b><small>${esc(s.desc ?? '')}</small><i dir="ltr">${STATIONS[s.id].num}</i></figcaption></figure>`).join('')}</div>` : ''); put(body, `<div class="qrpage"><div class="qrhead"><p>${t('qr_p')}</p><button class="btn go" data-act="pdf">${t('qr_all')} · ${v.stations.length}</button></div>${LENS.map((l) => group(t(`len_${l}`), v.stations.filter((s) => TASKS[s.id]?.len === l))).join('')}${group(t('len_x'), v.stations.filter((s) => SPECIAL[s.id]))}</div>`); }
  function start() {
    const n = v.players.length, max = maxImpostors(n), few = n < MIN_PLAYERS, many = v.settings.impostors > max; put(body, `<div class="hstart"><section class="card howjoin"><p class="big">${t('h_joinat')}</p><p class="site" dir="ltr">${location.host}</p><b class="code" dir="ltr">${v.code}</b><div class="jqr">${joinQr(v.code)}</div><p>${t('h_pin')}</p><b class="pinbig" dir="ltr">${v.pin}</b></section>
      <section class="card"><h2>${t('players')} ${n}</h2>${n ? `<ul class="roles">${v.players.map((p) => `<li>${crew(p.color, 40)}<span>${esc(p.name)}${p.on ? '' : ' ⚠️'}</span><button class="btn" data-kick="${p.id}">${t('h_kick')}</button></li>`).join('')}</ul>` : `<p>${t('h_empty')}</p>`}<button class="btn go bigbtn" data-act="start" ${few || many ? 'disabled' : ''}>${t('h_startbtn')}</button>${few ? `<p>${t('h_needmore')}</p>` : many ? `<p>${t('h_max')} ${max} ${t('h_maximp')}</p>` : ''}</section></div>`);
  }
  let sent = 0; const rules = (r) => { v.settings = { ...v.settings, ...r }; clearTimeout(sent); sent = setTimeout(() => { net.send('settings', { v: v.settings }); keep({ rules: v.settings }); }, 250); settings(); };
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, a = d.act;
    if (d.tab) { tab = d.tab; body.__h = null; body.replaceChildren(); dropMap(); draw(); scrollTo(0, 0); } if (d.set) { const k = d.set, x = v.settings[k], r = RULES[k]; rules({ [k]: d.o ?? (d.d ? Math.max(r[1], Math.min(r[2], x + d.d * r[3])) : !x) }); }
    if (d.kind) { cur = null; if (d.kind === 'image') { if (v.map.kind !== 'image') void picture(); } else if (d.kind === 'geo') { if (v.map.kind !== 'geo') { area = true; draw(); } } else { area = false; net.send('map', { v: { kind: 'none' } }); draw(); } } if (d.stn) { cur = cur === d.stn ? null : d.stn; draw(); } if (d.kick && await ask(t('h_kick_q'), t('h_kick'))) net.send('kick', { id: d.kick });
    if (a === 'pick') void picture(); if (a === 'here') locate(); if (a === 'area' && mv) { const c = mv.m.getCenter(); area = false; net.send('map', { v: { kind: 'geo', lat: c.lat, lng: c.lng, zoom: mv.m.getZoom() } }); toast('✓', 'ok'); } if (a === 'tiles' && mv) { mv.sat = !mv.sat; mv.layer(mv.sat); draw(); } if (a === 'shuffle' && await ask(t('shuffle_q'), t('shuffle'))) net.send('shuffle'); if (a === 'house') void saveHouse(); if (a === 'houses') void openHouses();
    if (a === 'pdf') { b.disabled = true; try { await download(await pdf(v.stations), 'zayfan-qr.pdf'); } catch (x) { console.error(x); toast(t('e_bad'), 'bad'); } b.disabled = false; }
    if (a === 'start') net.send('start'); if (a === 'again') net.send('again'); if (a === 'next') net.send('next'); if (a === 'meeting') net.send('meeting'); if (a === 'end' && await ask(t('h_end_q'), t('h_end'))) net.send('end'); if (a === 'home') quit();
  });
  root.addEventListener('change', (e) => { const id = e.target.dataset?.desc; if (id) net.send('station', { id, desc: e.target.value.trim() }); }); root.addEventListener('focusout', () => setTimeout(() => { if (tab === 'map' && mode === 'lobby') draw(); }, 50)); return { quit };
}
