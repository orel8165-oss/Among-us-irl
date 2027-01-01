// The player's phone, from the lobby to the end of the game.
import { TASKS, SPECIAL, STATIONS, COLORS } from './catalog.js';
import { t, station } from './i18n.js';
import { $, el, esc, put, crew, icon, pop, ask, tellPop, closePops, toast, until, left, clock, awake, store } from './ui.js';
import { connect } from './net.js';
import { cam, watch, readQr, rec, camOk } from './camera.js';
import { play as game } from './minigames.js';
import { play as sfx } from './sound.js';
import { award } from './account.js';
import { meetingHtml, overHtml, barHtml, sabHtml, replayBtn } from './meeting.js';
import { makeMap, placeName } from './mapview.js';
import { roomById } from './house.js';
import { OUT_FOR, breach, spotName } from './zone.js';
import { liveSource } from './live.js';
import { openReplay } from './replay.js';
import { qrSvg } from './qr.js';
import { qrText } from './camera.js';
import { ghostScreen } from './ghost.js';

/** A mini game in a window of its own. Resolves true when it was finished. */
export function doTask(id) {
  let stop, won = false; const p = pop(`<header><h2>${STATIONS[id].icon} ${station(id)}</h2><button class="x" data-v="" aria-label="${t('close')}">✕</button></header><p class="how">${t(`g_${id}`)}</p><div class="gbox"></div>`, { cls: 'task', on: (d) => { stop = game(id, $('.gbox', d), () => { won = true; sfx('done', 60); $('.gbox', d).append(el(`<div class="stamp">${t('done')}</div>`)); setTimeout(() => d.close(), 850); }, store.get('fast') === 1); } });
  return p.then(() => { stop?.(); return won; });
}
/** The scanning window of the camera screen. Resolves with { kind, id }, or null. */
export function typeNumber() {
  return pop(`<h2>${t('typenum')}</h2><p>${t('typenum_p')}</p><form method="dialog"><input name="n" dir="ltr" autocomplete="off" autocapitalize="none" maxlength="12" aria-label="${t('typenum')}"><button class="btn go" data-go>${t('ok')}</button></form><button class="link" data-v="">${t('cancel')}</button>`, { on: (d) => { $('form', d).onsubmit = () => { typeNumber.last = $('input', d).value.trim().toLowerCase(); }; $('input', d).focus(); } }).then(() => { const s = typeNumber.last; typeNumber.last = null; if (!s) return null; const id = Object.keys(STATIONS).find((k) => String(STATIONS[k].num) === s); if (/^6\d\d$/.test(s)) return { kind: 'q', id: `room${+s - 600}` }; return id ? { kind: 'q', id } : { kind: 'b', id: s }; });
}

export function playerScreen(app, { code, ticket }, home) {
  app.innerHTML = `<main class="game"><video muted playsinline></video><div class="dark"></div><div class="hud"></div><div class="layer"></div><div class="outbar" role="alert" hidden></div></main>`; const video = $('video', app), hud = $('.hud', app), layer = $('.layer', app), root = $('.game', app);
  let mode = '', v = null, sel = null, scanning = null, seenRole = '', ghost = null, geo = null, sentAt = 0, up = null, fix = null, strayed = null, askedOut = 0, gone = false, busy = false, quiet = 0, later; store.set('last', { code, ticket });
  const net = connect(code, ticket, { view, loc: (id) => ghost?.loc(id), gone: (why) => { store.set('last', null); quit(); toast(t(why), 'bad'); } });
  cam.video = video; cam.lost = () => { if (['play', 'reveal'].includes(mode)) void startCam(); }; rec.failed = () => toast(t('rec_full'), 'bad'); void awake(true);
  const wake = () => { if (!document.hidden && !gone) { void awake(true); if (needsCam() && !cam.stream?.active) void startCam(); } }; document.addEventListener('visibilitychange', wake);
  const live = liveSource(net, () => cam.stream, (n) => root.classList.toggle('watched', n > 0)), siren = setInterval(() => { if (strayed) sfx('warn', 500); }, 1000);
  const needsCam = () => ['play', 'reveal', 'meeting'].includes(mode) && !v.me.dead, sound = () => v?.settings.record !== false;
  function quit() { if (gone) return; gone = true; clearInterval(siren); live.stop(); stopScan(); ghost?.stop(); ghost = null; if (geo !== null) navigator.geolocation.clearWatch(geo); document.removeEventListener('visibilitychange', wake); closePops(); net.close(); cam.stop(); cam.video = null; cam.lost = null; void awake(false); home(); }
  async function startCam(facing) { try { await cam.start(facing, sound()); store.set('cam', 1); cam.attach(video); live.swap(); if (v) record(); if (v) draw(); return true; } catch { if (v) draw(); return false; } }
  function record() { const on = v.settings.record && ['play', 'meeting'].includes(v.phase) && !v.me.found && cam.stream; if (on) rec.start({ code, gid: v.gid, name: v.me.name }); else if (rec.on) void rec.stop(); }
  function place() { const want = v.map.kind === 'geo' && ['play', 'meeting'].includes(v.phase) && !v.me.dead; if (want && geo === null && navigator.geolocation) geo = navigator.geolocation.watchPosition((p) => { fix = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; stray(); if (Date.now() - sentAt < 3500) return; sentAt = Date.now(); net.send('loc', { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); }, () => {}, { enableHighAccuracy: true, maximumAge: 3000 }); else if (!want && geo !== null) { navigator.geolocation.clearWatch(geo); geo = null; } }
  /** Outside the play area or in a forbidden place: a loud countdown here, and a word to the manager. A reading that is far too rough says nothing. */
  function stray() {
    const on = mode === 'play' && v.map.kind === 'geo' && !left(v.playAt), good = fix && fix.acc <= 40 && Date.now() - fix.at < 30e3, now = !on ? '' : good ? breach(v.map, fix.lat, fix.lng, fix.acc) : strayed?.v ?? '', bar = $('.outbar', root);
    if (on && now !== (v.me.out?.v ?? '') && Date.now() - askedOut > 2000) { askedOut = Date.now(); net.send('out', { v: now }); } if (now && !strayed) sfx('warn', [400, 100, 400]); if (!now && strayed && on) { sfx('done', 80); toast(t('out_back'), 'ok'); }
    strayed = now ? { v: now, at: v.me.out?.at ?? strayed?.at ?? clock.now() } : null; bar.hidden = !strayed; if (!strayed) return; const end = strayed.at + OUT_FOR * 1e3; put(bar, `<h2>${t(now === 'bad' ? 'out_you_bad' : 'out_you')}</h2>${left(end) ? until(end) : `<p>${t('out_told')}</p>`}<p>${t('out_p')}</p>`);
  }

  // ---------------------------------------------------------------- the server's view decides which screen is open
  const modeOf = () => { const m = v.me; if (v.phase === 'lobby') return 'lobby'; if (v.phase === 'over') return 'over'; if (v.phase === 'meeting') return 'meeting'; if (m.dead) return m.found ? 'ghost' : 'body'; if (left(v.playAt) > 0 && seenRole !== v.gid) return 'reveal'; return 'play'; };
  function view(next, events) {
    v = next; if (v.kind !== 'player') return; const now = modeOf(); for (const e of events) event(e);
    if (now !== mode) { if (mode !== 'reveal' || now !== 'play') closePops(); stopScan(); mode = now; sel = null; root.dataset.mode = mode; layer.__h = hud.__h = null; if (ghost && mode !== 'ghost') { ghost.stop(); ghost = null; layer.replaceChildren(); } if (mode === 'over') { up = award(v.over, v.me.role); void rec.stop().then(() => { if (mode === 'over') cam.stop(); }); sfx(v.over.me?.won ? 'win' : 'lose', [100, 60, 100]); } if (mode === 'ghost') cam.stop(); if (needsCam() && !cam.stream) void startCam('environment'); if (mode === 'reveal') setTimeout(() => { if (mode === 'reveal' && !gone) view(v, []); }, left(v.playAt) * 1000 + 100); }
    if (!needsCam() || v.settings.live === false) live.stop(); if (mode !== 'ghost') record(); place(); stray(); draw(); redraw();
  }
  /** A cooldown that ends changes what the role window offers. */
  function redraw() { clearTimeout(later); const m = v.me, next = [m.killAt, m.sabAt, m.vitalsAt, m.vitals, strayed && strayed.at + OUT_FOR * 1e3].filter((x) => x && left(x) > 0); if (next.length) later = setTimeout(() => { if (gone) return; stray(); draw(); redraw(); }, left(Math.min(...next)) * 1000 + 60); }
  function event(e) {
    if (e.k === 'meeting') sfx('meeting', [400, 150, 400, 150, 400]); if (e.k === 'start') sfx('start', 300); if (e.k === 'vote' && !v.me.dead) sfx('vote', 120); if (e.k === 'back') sfx('tap'); if (e.k === 'sab') sfx('sab', [200, 100, 200]); if (e.k === 'fixed') { sfx('done'); toast(t('sab_fixed'), 'ok'); if ($('.pop.pad')) closePops(); }
    if (e.k === 'noise') { const p = v.players.find((x) => x.id === e.p); sfx('noise', [300, 100, 300, 100, 300]); toast(`${t('noise')} ${p?.name ?? ''}${e.at ? ` · ${t('lastseen')} ${placeName(v, e.at)}` : ''}`, 'bad'); }
    if (e.k === 'alltasks') setTimeout(() => { if (['play', 'ghost'].includes(mode) && !gone) void tellPop(t('alltasks'), v.me.dead ? '' : t('alltasks_p'), crew(v.me.color, 90)); }, 950);
  }
  function draw() {
    if (gone) return; const m = v.me, others = v.players.filter((p) => p.id !== m.id); root.classList.toggle('blind', mode === 'play' && v.sab?.type === 'lights' && m.role !== 'impostor');
    if (mode !== 'play') put(hud, '');
    if (mode === 'lobby') put(layer, `<section class="sheet lobby"><header><h1>${t('lobby_wait')}</h1><b class="code" dir="ltr">${v.code}</b></header><div class="meline">${crew(m.color, 84)}<div><h2>${esc(m.name)}</h2><p>${t('pick_color')}</p><div class="colors">${COLORS.map((c, i) => `<button data-act="color" data-id="${i}" style="--c:${c}" aria-label="${i + 1}" ${v.players.some((p) => p.color === i && p.id !== m.id) ? 'disabled' : ''} class="${i === m.color ? 'on' : ''}"></button>`).join('')}</div></div></div>
      <div class="card">${cam.stream ? `<p class="okline">✓ ${t('perm_ok')}</p>` : cam.error ? `<p>${t('perm_no')}</p><button class="btn" data-act="cam">${t('perm')}</button>` : `<p>${t('perm_d')}</p><button class="btn go" data-act="cam">${t('perm')}</button>`}${v.map.kind === 'geo' ? `<p>${t('perm_loc')}</p>` : ''}${v.map.kind === 'house' ? `<p>${t('rooms_hint')}</p>` : ''}${v.settings.live === false ? '' : `<p>${t('live_p')}</p>`}</div><h2>${t('players')} ${v.players.length}</h2><div class="chips">${v.players.map((p) => `<span class="chip ${p.on ? '' : 'off'}">${crew(p.color, 28)}${esc(p.name)}</span>`).join('')}</div><button class="link" data-act="leave">${t('leave')}</button></section>`);
    if (mode === 'reveal') put(layer, `<section class="reveal r-${m.role}" data-act="hide"><p>${left(v.playAt) ? until(v.playAt) : ''}</p>${crew(m.color, 150)}<h1>${t(`r_${m.role}`)}</h1><p class="big">${t(`rd_${m.role}`)}</p>${mates(others)}<p class="dim">${t('tap_role')}</p></section>`);
    if (mode === 'meeting') put(layer, meetingHtml(v, sel)); if (mode === 'over') put(layer, overHtml(v, up, `<p>${t('wait_again')}</p>${replayBtn()}<button class="btn" data-act="clips">${icon('film')} ${t('clips')}</button><button class="link" data-act="leave">${t('leave')}</button>`));
    if (mode === 'body') put(layer, `<section class="body">${m.askKiller ? `<h1>${t('who_killed')}</h1><p>${t('who_killed_p')}</p><div class="chips">${others.filter((p) => !p.dead && !p.left).map((p) => `<button class="chip" data-act="killer" data-id="${p.id}">${crew(p.color, 28)}${esc(p.name)}</button>`).join('')}</div>` : `<h1>${t('body')}</h1><p>${t('body_p')}</p>`}<div class="bodyqr">${qrSvg(qrText('b', m.token))}<b dir="ltr">${m.token}</b></div></section>`);
    if (mode === 'ghost') { if (!ghost) ghost = ghostScreen(layer, net, doTask, () => act('leave')); ghost.view(v); }
    if (mode === 'play') { put(layer, ''); hudDraw(m); }
  }
  const mates = (others) => { const l = others.filter((p) => p.role === 'impostor'); return v.me.role === 'impostor' && l.length ? `<p>${t('mates')}</p><div class="chips">${l.map((p) => `<span class="chip">${crew(p.color, 28)}${esc(p.name)}</span>`).join('')}</div>` : ''; };
  function hudDraw(m) {
    const hide = v.sab?.type === 'comms' && m.role !== 'impostor', desc = (id) => { const s = v.stations.find((x) => x.id === id); return [spotName(v.map, s), s?.desc].filter(Boolean).join(' · '); };
    put(hud, `<div class="top">${barHtml(v)}${sabHtml(v)}</div><details class="tasks" ${store.get('tasksShut') ? '' : 'open'}><summary>${t('mytasks')} <b dir="ltr">${m.tasks.filter((x) => x.done).length}/${m.tasks.length}</b></summary>${hide ? `<p>${t('sab_comms')}</p>` : `<ul>${m.tasks.map((x) => `<li class="${x.done ? 'done' : ''}">${TASKS[x.id].icon} <span>${station(x.id)}${desc(x.id) ? `<small>${esc(desc(x.id))}</small>` : ''}</span></li>`).join('')}</ul>`}</details>
      <div class="cambtns"><button class="round" data-act="flip" aria-label="${t('flip')}">${icon('flip')}</button><span class="watchdot">${t('live_on')}</span>${rec.on ? `<span class="recdot">${t('rec')}</span>` : ''}</div>${cam.stream ? '' : `<div class="nocam"><p>${t(cam.error ? 'perm_no' : 'loading')}</p>${cam.error ? `<button class="btn" data-act="cam">${t('perm')}</button>` : ''}</div>`}
      <div class="finder"><i></i><p>${t('scan_hint')}</p><button class="btn" data-act="num">${icon('num')} ${t('typenum')}</button></div>
      <nav class="dock"><button data-act="role">${icon('gear')}<span>${t('myrole')}</span></button><button data-act="map" ${hide || (v.sab?.type === 'lights' && m.role !== 'impostor') ? 'disabled' : ''}>${icon('map')}<span>${t('map')}</span></button><button class="main" data-act="scan">${icon('scan', 34)}<span>${t('scan')}</span></button><button class="kill" data-hold="killed">${icon('skull')}<span>${t('iwaskilled')}</span></button></nav>`);
    if ($('.pop.role')) put($('.pop.role .in'), roleHtml());
  }
  const roleHtml = () => { const m = v.me, others = v.players.filter((p) => p.id !== m.id); return `<header><h2 class="r-${m.role}">${t(`r_${m.role}`)}</h2><button class="x" data-v="" aria-label="${t('close')}">✕</button></header><p>${t(`rd_${m.role}`)}</p>${mates(others)}
    ${m.role === 'impostor' ? `<p class="cd">${left(m.killAt) ? `${t('killcd')} ${until(m.killAt)}` : `<b class="r-impostor">${t('killready')}</b>`}</p>${v.settings.sabotage ? `<h3>${t('sabotage')}</h3><p class="cd">${v.sab ? t('e_sabotage') : left(m.sabAt) ? `${t('sabcd')} ${until(m.sabAt)}` : ''}</p><div class="row3">${['lights', 'comms', 'reactor'].map((k) => `<button class="btn red" data-act="sab" data-id="${k}" data-ready="${m.sabAt}" disabled ${v.sab ? 'hidden' : ''}>${STATIONS[k]?.icon ?? '♨️'}<br>${t(`s_${k}`)}</button>`).join('')}</div>` : ''}` : ''}
    ${m.role === 'scientist' ? (m.vitals > 0 && left(m.vitals) ? `<p>${until(m.vitals)}</p><ul class="roles">${v.players.map((p) => `<li>${crew(p.color, 26, p.vital === false ? 'dead' : '')}<span>${esc(p.name)}</span><b class="${p.vital ? 'good' : 'badc'}">${t(p.vital ? 'alive' : 'dead')}</b></li>`).join('')}</ul>` : `${left(m.vitalsAt) ? `<p class="cd">${t('vitals_cd')} ${until(m.vitalsAt)}</p>` : ''}<button class="btn go" data-act="vitals" data-ready="${m.vitalsAt}" disabled>${icon('heart')} ${t('vitals')}</button>`) : ''}<button class="link" data-act="leave">${t('leave')}</button>`; };

  // ---------------------------------------------------------------- scanning
  function stopScan() { scanning?.(); scanning = null; root.classList.remove('scanning'); }
  async function startScan() { if (scanning) { stopScan(); return; } if (!cam.stream || cam.facing !== 'environment') { root.classList.add('scanning'); if (!await startCam('environment')) { root.classList.add('scanning'); scanning = () => {}; return; } } if (mode !== 'play') return; root.classList.add('scanning'); scanning = watch(video, (text) => { const q = readQr(text); if (!q) { if (Date.now() - quiet > 2500) { quiet = Date.now(); toast(t('badqr'), 'bad'); } return false; } stopScan(); void got(q); return true; }); }
  async function got(q) {
    if (busy || mode !== 'play') return; busy = true; sfx('tap', 40);
    try {
      if (q.kind === 'b') { net.send('report', { token: q.id, ...(fix && Date.now() - fix.at < 20e3 && fix.acc <= 40 && { lat: fix.lat, lng: fix.lng }) }); return; } const id = q.id, m = v.me, room = roomById(v.map, id); if (room) { net.send('at', { id }); sfx('done', 60); toast(`📍 ${room.label}`, 'ok'); return; } if (!STATIONS[id]) { toast(t('badqr'), 'bad'); return; } net.send('at', { id });
      if (id === 'emergency') { const ok = await pop(`<h2>${t('emergency')}</h2><p>${t('emergency_left')}: <b>${m.meets}</b></p>${v.sab ? `<p>${t('emergency_sab')}</p>` : left(m.emergencyAt) ? `<p>${t('emergency_wait')} ${until(m.emergencyAt)}</p>` : ''}<button class="ebtn" data-v="1" ${v.sab || !m.meets ? 'disabled' : `data-ready="${m.emergencyAt}" disabled`}>${t('emergency_btn')}</button><button class="link" data-v="">${t('cancel')}</button>`, { cls: 'emerg' }); if (ok) net.send('emergency'); return; }
      if (id.startsWith('reactor')) { if (v.sab?.type !== 'reactor') { await tellPop(t('nothing_fix')); return; } await pad(id); return; }
      if (SPECIAL[id]) { if (v.sab?.type !== id) { await tellPop(t('nothing_fix')); return; } if (await doTask(id)) net.send('fix', { v: id }); return; }
      const mine = m.tasks.find((x) => x.id === id); if (!mine) { sfx('no'); await tellPop(t('notyours'), t('notyours_p'), `<div class="huge">${STATIONS[id].icon}</div>`); return; } if (mine.done) { await tellPop(t('already')); return; } if (await doTask(id)) net.send('task', { id });
    } finally { busy = false; }
  }
  const pad = (id) => pop(`<h2>${station(id)}</h2><p>${t('pad')}</p><button class="handpad" aria-label="${station(id)}">🖐️</button><button class="link" data-v="">${t('cancel')}</button>`, { cls: 'pad', on: (d) => { const b = $('.handpad', d), set = (on) => { b.classList.toggle('on', on); net.send('hold', { v: id, on }); }; b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); }; b.onpointerup = b.onpointercancel = () => set(false); b.oncontextmenu = (e) => e.preventDefault(); d.addEventListener('close', () => net.send('hold', { v: id, on: false })); } });

  // ---------------------------------------------------------------- buttons
  async function mapPop() {
    const mine = new Set(v.me.tasks.filter((x) => !x.done).map((x) => x.id)), list = v.stations.filter((s) => mine.has(s.id) || SPECIAL[s.id]);
    if (v.map.kind === 'none') { await pop(`<header><h2>${t('mytasks')}</h2><button class="x" data-v="" aria-label="${t('close')}">✕</button></header><ul class="places">${list.map((s) => `<li class="${mine.has(s.id) ? 'mine' : ''}">${STATIONS[s.id].icon}<span>${station(s.id)}<small>${esc(s.desc || '')}</small></span></li>`).join('')}</ul>`); return; }
    let mv; await pop(`<header><h2>${t('map')}</h2><button class="x" data-v="" aria-label="${t('close')}">✕</button></header><div class="mapbox"></div>`, { cls: 'mapp', on: async (d) => { try { mv = await makeMap($('.mapbox', d), { map: v.map, pic: `/api/rooms/${code}/map?v=${v.map.v}`, controls: true, solid: true }); mv.points(v.stations, (id) => (mine.has(id) ? { cls: 'mine' } : SPECIAL[id] ? { cls: 'special' } : null)); mv.frame(); } catch { toast(t('e_offline'), 'bad'); } } }); mv?.remove();
  }
  async function act(a, id, b) {
    if (a === 'color') net.send('color', { v: +id }); if (a === 'cam') await startCam(); if (a === 'flip') { b.disabled = true; await startCam(cam.facing === 'environment' ? 'user' : 'environment'); stopScan(); } if (a === 'hide') { seenRole = v.gid; view(v, []); } if (a === 'scan') void startScan(); if (a === 'map') void mapPop(); if (a === 'clips') home.clips();
    if (a === 'num') { const q = await typeNumber(); stopScan(); if (q) void got(q); } if (a === 'pick') { sel = id; sfx('tap'); draw(); } if (a === 'where') net.send('where', { v: +id }); if (a === 'replay') void openReplay(v, ticket); if (a === 'vote' && sel) net.send('vote', { id: sel }); if (a === 'killer') net.send('killer', { id }); if (a === 'sab') { net.send('sab', { v: id }); closePops(); } if (a === 'vitals') net.send('vitals');
    if (a === 'role') { const p = pop(`<div class="in">${roleHtml()}</div>`, { cls: 'role' }); $('.in', p.dialog).__h = null; p.dialog.addEventListener('click', click); }
    if (a === 'leave' && (v.phase === 'over' || await ask(v.phase === 'lobby' ? `${t('leave')}?` : t('leave_q'), t('leave')))) { net.send('leave'); store.set('last', null); quit(); }
  }
  const click = (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) void act(b.dataset.act, b.dataset.id, b); }; root.addEventListener('click', click);
  root.addEventListener('toggle', (e) => { if (e.target.matches('.tasks')) store.set('tasksShut', e.target.open ? null : 1); }, true);
  /** "I was killed" needs a long press, so a pocket cannot kill anyone. */
  root.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-hold]'); if (!b) return; e.preventDefault(); b.classList.add('holding'); toast(t('hold')); const x = setTimeout(() => { b.classList.remove('holding'); sfx('kill', [300, 100, 500]); net.send(b.dataset.hold); }, 1200), off = () => { clearTimeout(x); b.classList.remove('holding'); }; addEventListener('pointerup', off, { once: true }); addEventListener('pointercancel', off, { once: true }); }); root.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
  if (camOk()) void startCam('environment'); return { quit };
}
