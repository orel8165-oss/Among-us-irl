// The TV: the open map with the task bar, or the feed of the dead room. The manager's screen shows the same feed.
import { SPECIAL } from './catalog.js';
import { t, station } from './i18n.js';
import { $, esc, put, crew, icon, pop, until, awake, fullscreen, toast, store } from './ui.js';
import { connect } from './net.js';
import { makeMap, placeOf } from './mapview.js';
import { meetingHtml, overHtml, barHtml, sabHtml, replayBtn } from './meeting.js';
import { infoHtml, agoText, aged, lastPlace } from './ghost.js';
import { play as sfx } from './sound.js';
import { qrSvg } from './qr.js';
import { watchLive } from './live.js';
import { openReplay } from './replay.js';
import { OUT_FOR } from './zone.js';

export const joinQr = (code) => qrSvg(`${location.origin}/#j=${code}`);
export const logLine = (v, e) => { const n = (id) => esc(v.players.find((p) => p.id === id)?.name ?? ''); if (e.k === 'voted' && !e.p) return t('l_voted0'); if (e.k === 'meeting') return t('l_meeting', { p: e.why === 'host' ? t('manager') : n(e.p) }); return t(`l_${e.k}`, { p: n(e.p), t: e.t ? station(e.t) : '', v: e.v ? t(`s_${e.v}`) : '', by: e.by ? t('l_by', { by: n(e.by) }) : '' }); };

/** Sounds and messages about a player who left the play area, for those who watch everyone. */
export function outEvent(v, e) { if (e.k !== 'out' && e.k !== 'late') return; sfx(e.k === 'late' ? 'noise' : 'warn', e.k === 'late' ? [300, 100, 300] : 120); toast(t(e.k === 'late' ? 'out_late' : e.v === 'bad' ? 'out_bad' : 'out_zone', { p: v.players.find((x) => x.id === e.p)?.name ?? '' }), 'bad'); }
/** Keeps one map up to date inside `box`. */
export function liveMap(box, net, { everyone, pick } = {}) {
  let mv, key = '', v, busy = false, dead = false; const stations = () => mv.points(v.stations, (id) => ({ cls: SPECIAL[id] ? `special ${v.sab && (v.sab.type === id || (v.sab.type === 'reactor' && id.startsWith('reactor'))) ? 'alert' : ''}` : '' }));
  const people = () => { if (!mv || !everyone) return; const ids = new Set(); for (const p of v.players) { if (p.left || p.death?.found || !p.role) continue; const w = placeOf(mv, p, net.locs); if (!w) continue; ids.add(p.id); const [q, old] = aged(mv, p, w); mv.person(q, w.at, `${old} ${p.role === 'impostor' ? 'imp' : ''} ${p.dead ? 'dead' : ''} ${w.live ? 'live' : ''} ${p.out ? 'out' : ''}`); } mv.keepPeople(ids); };
  const api = { async view(n) { v = n; const k = JSON.stringify(v.map); if (k === key) { if (mv) { stations(); people(); } return; } if (busy) return; busy = true; key = k; mv?.remove(); mv = null; box.replaceChildren(); try { const x = await makeMap(box, { map: v.map, pic: `/api/rooms/${v.code}/map?v=${v.map.v}`, controls: true, solid: true }); if (dead) { x.remove(); return; } mv = x; mv.pick = pick; stations(); mv.frame(); people(); } catch { key = ''; } busy = false; if (JSON.stringify(v.map) !== key && key) void api.view(v); }, loc: people, stop() { dead = true; mv?.remove(); mv = null; } }; return api;
}
/** Players with their roles, the map with everyone on it, and what happened. tools: the manager's buttons. */
export function feed(root, net, tools = () => '') {
  root.innerHTML = '<section class="feed"><div class="ftop"></div><div class="fmap"></div><aside><div class="fplayers"></div><div class="flog"></div></aside></section>'; let v; const info = async (id) => { const p = v.players.find((x) => x.id === id); if (p?.role && await pop(infoHtml(v, p, net.locs)) === 'live') void watchLive(net, p); }, map = liveMap($('.fmap', root), net, { everyone: true, pick: info }), tick = setInterval(() => { if (v) { lists(); map.loc(); } }, 5000);
  const lists = () => { put($('.fplayers', root), `<ul class="roles">${[...v.players].sort((a, b) => a.dead - b.dead).map((p) => `<li class="${p.dead || p.left ? 'gone' : ''}"><button data-info="${p.id}">${crew(p.color, 36, p.dead ? 'dead' : '')}<span>${esc(p.name)}${p.on ? '' : ' ⚠️'}${p.out ? `<small class="out">⚠️ ${t(p.out.v === 'bad' ? 'out_in_bad' : 'out_gone')} ${p.out.late ? '' : until(p.out.at + OUT_FOR * 1e3)}</small>` : ''}<small>${p.last ? `${esc(lastPlace(v, p))} · ${agoText(p.last.at)}` : ''}</small></span><span class="rside"><b class="r-${p.role}">${p.role ? t(`r_${p.role}`) : ''}</b><small dir="ltr">${(p.tasks ?? []).filter((x) => x.done).length}/${(p.tasks ?? []).length}</small></span></button></li>`).join('')}</ul>`); put($('.flog', root), `<h3>${t('log')}</h3><ol>${[...(v.log ?? [])].reverse().slice(0, 25).map((e) => `<li class="k-${e.k}"><time>${agoText(e.at)}</time>${logLine(v, e)}</li>`).join('')}</ol>`); };
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-info]'); if (b) void info(b.dataset.info); });
  return { view(n) { v = n; put($('.ftop', root), `${barHtml(v)}${sabHtml(v)}${tools(v)}`); lists(); void map.view(v); }, loc: () => map.loc(), stop() { clearInterval(tick); map.stop(); } };
}

export function displayScreen(app, { code, ticket }, home) {
  app.innerHTML = '<main class="tv"><div class="tvbody"></div><button class="round tvfull"></button></main>'; const root = $('.tv', app), body = $('.tvbody', app); let mode = '', part = null, stopped = false; $('.tvfull', app).innerHTML = icon('full'); $('.tvfull', app).setAttribute('aria-label', t('full')); $('.tvfull', app).onclick = fullscreen; void awake(true); const again = () => { if (!document.hidden) void awake(true); }; document.addEventListener('visibilitychange', again); store.set('tv', { code, ticket });
  const quit = () => { if (stopped) return; stopped = true; part?.stop(); net.close(); store.set('tv', null); document.removeEventListener('visibilitychange', again); void awake(false); home(); };
  body.addEventListener('click', (e) => { if (e.target.closest('[data-act=replay]')) void openReplay(net.v, ticket); });
  const net = connect(code, ticket, { loc: () => part?.loc?.(), gone: (why) => { quit(); toast(t(why), 'bad'); }, view(v, events) {
    for (const e of events) if (['meeting', 'sab', 'noise', 'start'].includes(e.k)) sfx(e.k); else if (e.k === 'over') sfx(v.over.winner === 'impostor' ? 'lose' : 'win'); else if (e.k === 'fixed') sfx('done'); else outEvent(v, e);
    const now = v.phase; if (now !== mode) { mode = now; part?.stop(); part = null; body.replaceChildren(); body.__h = null; root.dataset.mode = mode; }
    if (mode === 'lobby') put(body, lobbyHtml(v)); if (mode === 'meeting') put(body, meetingHtml(v)); if (mode === 'over') put(body, overHtml(v, null, v.kind === 'feed' ? replayBtn() : '')); if (mode !== 'play') return;
    if (!part) { if (v.kind === 'feed') part = feed(body, net); else { body.innerHTML = '<section class="tvmap"><div class="ttop"></div><div class="fmap"></div></section>'; const m = liveMap($('.fmap', body), net); part = { view(n) { put($('.ttop', body), `${barHtml(n) || `<span></span>`}${sabHtml(n)}`); void m.view(n); }, stop: m.stop }; } } part.view(v);
  } }); return { quit };
}
export const lobbyHtml = (v) => `<section class="tvlobby"><div class="howjoin"><p class="big">${t('h_joinat')}</p><p class="site" dir="ltr">${location.host}</p><b class="code" dir="ltr">${v.code}</b><div class="jqr">${joinQr(v.code)}</div></div><div class="wholobby"><h1>${t('players')} ${v.players.length}</h1><div class="crewgrid">${v.players.map((p) => `<span class="${p.on ? '' : 'off'}">${crew(p.color, 76)}<b>${esc(p.name)}</b></span>`).join('')}</div>${v.players.length ? '' : `<p>${t('h_empty')}</p>`}</div></section>`;
