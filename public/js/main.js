// The first screens: who are you, joining, practice and recordings.
import { TASKS, LENS, STATIONS } from './catalog.js';
import { t, station, toggleLang, applyLang, getLang } from './i18n.js';
import { $, esc, crew, icon, pop, ask, tellPop, toast, store } from './ui.js';
import { account, me, levelOf, onChange, signedIn, keep } from './account.js';
import { call, say } from './net.js';
import { playerScreen, doTask, typeNumber } from './player.js';
import { hostScreen } from './host.js';
import { displayScreen } from './display.js';
import { cam, watch, readQr, clips, clipFile, dropClip } from './camera.js';
import { download } from './qr.js';
import { testing, setTesting } from './testing.js';
import { install, installed } from './install.js';
import { inApp, shareFiles } from './phone.js';
import { echoshiftSoon } from './echoshift-ad.js';

applyLang(); $('.netpill').dataset.t = t('reconnect'); const app = $('#app'); let here = 'home';
const joinCode = () => { const m = /#j=(\d{5})/.exec(location.hash); if (m) { store.set('joining', { code: m[1], at: Date.now() }); history.replaceState(null, '', location.pathname); } const j = store.get('joining'); return j && Date.now() - j.at < 15 * 60e3 ? j.code : null; }; // kept while the player goes to 8165 Connect and back
const page = (name, html, on) => { here = name; app.innerHTML = `<main class="menu ${name}">${html}</main>`; scrollTo(0, 0); $('.menu', app).addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b && !b.disabled) void on(b.dataset.go, b); }); };
const backBtn = `<button class="round back" data-go="back" aria-label="${t('back')}">${icon('back')}</button>`;
const homeFn = Object.assign(() => home(), { clips: () => clipsPage(true) });

function home() {
  const u = account.user, l = levelOf(me.xp); page('home', `<header class="bar2"><button class="btn small" data-go="lang" aria-label="${t('lang')}"><span class="full">${t('lang')}</span><span class="abbr">${t('lang_s')}</span></button>${account.viewing ? '' : `<button class="btn small testbtn" data-go="test" aria-pressed="${testing}">${t(testing ? 'test_off' : 'test_on')}</button>`}${testing ? '' : `<button class="acct" data-go="account">${u ? `<span><b>${esc(u.displayName)}</b><small>${t('level')} ${l.n} · ${me.xp} XP</small><i><u style="width:${l.at / l.need * 100}%"></u></i></span>` : `<span><b>${t('account')}</b></span>`}<img src="icons/8165.webp" alt="" width="40" height="40"></button>`}</header>${testing ? `<p class="testnote">${t('test_note')}</p>` : ''}
    <div class="logo"><div class="crewline">${[4, 0, 10].map((c, i) => crew(c, i === 1 ? 118 : 84)).join('')}</div><h1>${t('title')}</h1><p>${t('tagline')}</p>${installed() || account.viewing ? '' : `<button class="btn small getbtn" data-go="app">${icon('down', 20)} ${t('app_btn')}</button>`}${testing || !account.canHelp ? '' : `<button class="btn small getbtn" data-go="help">${icon('help', 20)} ${t('help_btn')}</button>`}</div>
    <div class="roles3"><button data-go="player" class="who p">${icon('phone', 40)}<b>${t('player')}</b><small>${t('player_d')}</small></button><button data-go="host" class="who h">${icon('pc', 40)}<b>${t('manager')}</b><small>${t('manager_d')}</small></button><button data-go="display" class="who d">${icon('tv', 40)}<b>${t('display')}</b><small>${t('display_d')}</small></button></div>`,
  async (g) => { if (g === 'lang') { if (account.user && !account.viewing && !testing) account.save(me); toggleLang(); } if (g === 'account') { if (account.user) await account.openAccount(); else await signedIn(); if (here === 'home') home(); } if (g === 'app') void install(); if (g === 'help') { if (await signedIn()) await account.requestHelp(); if (here === 'home') home(); } if (g === 'test') setTesting(!testing); if (g === 'player') player(); if (g === 'host') void hostPage(); if (g === 'display') display(); });
}
function player() {
  const last = store.get('last'); page('player', `${backBtn}<h1>${t('player')}</h1><div class="list">${last ? `<button class="card go" data-go="resume"><b>${t('resume')}</b><small dir="ltr">${last.code}</small></button>` : ''}<button class="card main" data-go="join">${icon('phone', 34)}<b>${t('join')}</b><small>${t('join_d')}</small></button><button class="card" data-go="demo">${icon('scan', 34)}<b>${t('demo')}</b><small>${t('demo_d')}</small></button><button class="card" data-go="clips">${icon('film', 34)}<b>${t('clips')}</b></button></div>${me.games ? `<div class="stats">${[['games', me.games], ['wins', me.wins], ['tasksdone', me.tasks], ['kills', me.kills]].map(([k, n]) => `<span><b>${n}</b>${t(k)}</span>`).join('')}</div>` : ''}`,
  async (g) => { if (g === 'back') home(); if (g === 'join') void joinPage(); if (g === 'demo') demo(); if (g === 'clips') void clipsPage(); if (g === 'resume' && await signedIn()) { here = 'game'; playerScreen(app, last, homeFn); } });
}
async function joinPage() {
  if (!await signedIn()) return; page('join', `${backBtn}<h1>${t('join')}</h1><form class="form"><label>${t('name')}<input name="name" maxlength="16" required autocomplete="nickname" value="${esc(me.name || account.user?.displayName || '')}"></label><label>${t('code')}<input name="code" class="codein" dir="ltr" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" required autocomplete="off" value="${joinCode() ?? ''}"></label><button class="btn go bigbtn">${t('enter')}</button></form>`, (g) => { if (g === 'back') player(); });
  $('form', app).onsubmit = async (e) => { e.preventDefault(); const f = e.target.elements, b = $('button', e.target), name = f.name.value.trim(), code = f.code.value.trim(); b.disabled = true; try { const r = await call(`rooms/${code}/join`, { body: { name, color: me.color } }); store.set('joining', null); if (r.host) { here = 'game'; hostScreen(app, r, homeFn); return; } keep({ name }); here = 'game'; playerScreen(app, r, homeFn); } catch (x) { say(x); b.disabled = false; } };
}
async function hostPage() {
  if (!await signedIn()) return; const old = store.get('host'), open = async () => { try { const r = await call('rooms'); here = 'game'; hostScreen(app, { ...r, fresh: true }, homeFn); } catch (e) { say(e); } }; if (!old) { await open(); return; }
  page('hostp', `${backBtn}<h1>${t('manager')}</h1><div class="list"><button class="card main" data-go="old"><b>${t('h_continue')}</b><small dir="ltr">${old.code}</small></button><button class="card" data-go="new"><b>${t('h_new')}</b></button></div>`, (g) => { if (g === 'back') home(); if (g === 'old') { here = 'game'; hostScreen(app, old, homeFn); } if (g === 'new') void open(); });
}
function display() {
  page('disp', `${backBtn}<h1>${t('display')}</h1><form class="form"><label>${t('code')}<input name="code" class="codein" dir="ltr" inputmode="numeric" pattern="[0-9]{5}" maxlength="5" required autocomplete="off" value="${store.get('tv')?.code ?? store.get('host')?.code ?? ''}"></label></form><div class="list"><button class="card main" data-go="map">${icon('map', 34)}<b>${t('d_map')}</b></button><button class="card" data-go="feed">${icon('tv', 34)}<b>${t('d_feed')}</b><small>${t('d_feed_d')}</small></button></div>`,
  async (g) => { if (g === 'back') { home(); return; } const f = $('form', app); if (!f.reportValidity()) return; let pin; if (g === 'feed') { await pop(`<h2>${t('d_pin')}</h2><form method="dialog"><input class="codein" dir="ltr" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="${t('d_pin')}"><button class="btn go">${t('ok')}</button></form><button class="link" data-v="">${t('cancel')}</button>`, { on: (d) => { $('form', d).onsubmit = () => { pin = $('input', d).value.trim(); }; } }); if (!pin) return; } try { const r = await call(`rooms/${f.elements.code.value}/display`, { body: { pin } }); here = 'game'; displayScreen(app, r, homeFn); } catch (e) { say(e); } });
}
function demo() {
  page('demo', `${backBtn}<h1>${t('demo')}</h1><button class="btn go bigbtn" data-go="qrtest">${icon('scan')} ${t('demo_scan')}</button>${[...LENS.map((l) => [t(`len_${l}`), Object.keys(TASKS).filter((k) => TASKS[k].len === l)]), [t('len_x'), ['lights', 'comms']]].map(([n, ids]) => `<h2>${n}</h2><div class="tgrid">${ids.map((id) => `<button class="card" data-go="${id}"><i>${STATIONS[id].icon}</i><b>${station(id)}</b></button>`).join('')}</div>`).join('')}`,
  async (g) => { if (g === 'back') player(); else if (g === 'qrtest') await scanTest(); else await doTask(g); });
}
async function scanTest() {
  let off, got; await pop(`<h2>${t('demo_scan')}</h2><video class="scanv" muted playsinline></video><p>${t('scan_hint')}</p><button class="btn" data-v="num">${t('typenum')}</button><button class="link" data-v="">${t('cancel')}</button>`, { on: async (d) => { try { cam.video = null; await cam.start('environment', false); if (!d.open) { cam.stop(); return; } const v = $('video', d); cam.attach(v); off = watch(v, (s) => { got = readQr(s) ?? {}; d.close(); return true; }); } catch { $('p', d).textContent = t('perm_no'); } } }).then(async (r) => { off?.(); cam.stop(); cam.video = null; if (r === 'num') got = await typeNumber(); });
  if (!got) return; if (/^room\d+$/.test(got.id ?? '')) { await tellPop(`🚪 ${t('room_code')}`, `✓ ${t('demo_ok')}`); return; } if (got.kind !== 'q' || !STATIONS[got.id]) { await tellPop(t('badqr')); return; } const S = STATIONS[got.id]; if (TASKS[got.id] || ['lights', 'comms'].includes(got.id)) { if (await pop(`<div class="huge">${S.icon}</div><h2>${station(got.id)}</h2><p>✓ ${t('demo_ok')}</p><button class="btn go" data-v="1">${t('ghost_do')}</button><button class="link" data-v="">${t('close')}</button>`)) await doTask(got.id); } else await tellPop(`${S.icon} ${station(got.id)}`, `✓ ${t('demo_ok')}`);
}
async function clipsPage(over = false) {
  if (over) { const d = pop(`<div class="clipbox"></div><button class="btn" data-v="">${t('close')}</button>`, { cls: 'wide' }); await fill($('.clipbox', d.dialog)); return; } page('clips', `${backBtn}<h1>${t('clips')}</h1><div class="clipbox"></div>`, (g) => { if (g === 'back') player(); }); await fill($('.clipbox', app));
}
async function fill(box) {
  const list = await clips(), size = (n) => `${(n / 1048576).toFixed(1)} MB`, time = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`, can = inApp() || !!navigator.canShare; box.innerHTML = `<p>${t('clips_p')}</p>${list.length ? `${can && list.length > 1 ? `<button class="btn go" data-all>${t('share_all')}</button>` : ''}<ul class="places">${list.map((c, i) => `<li>${icon('film')}<span>${esc(c.name ?? '')} ${new Date(c.at).toLocaleString(document.documentElement.lang === 'he' ? 'he-IL' : 'en', { dateStyle: 'short', timeStyle: 'short' })}<small>${t(c.facing === 'user' ? 'clip_front' : 'clip_back')} · ${time(c.ms)} · ${size(c.size)}</small></span>${can ? `<button class="btn go" data-share="${i}">${t('share')}</button>` : ''}<button class="btn" data-dl="${i}">${t('dl')}</button><button class="btn red" data-rm="${i}" aria-label="${t('del')}">✕</button></li>`).join('')}</ul>` : `<p class="big">${t('clips_none')}</p>`}`;
  const share = async (items) => { const files = []; for (const c of items) files.push(await clipFile(c)); if (inApp()) { await shareFiles(files); return; } if (!navigator.canShare({ files })) { files.forEach((f) => download(f, f.name)); return; } try { await navigator.share({ files }); } catch (e) { if (e.name !== 'AbortError') files.forEach((f) => download(f, f.name)); } };
  box.onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset; b.disabled = true; try { if ('all' in d) await share(list); if (d.share) await share([list[d.share]]); if (d.dl) { const f = await clipFile(list[d.dl]); await download(f, f.name); } if (d.rm && await ask(t('del_clip'), t('del'))) { await dropClip(list[d.rm]); await fill(box); } } catch (x) { console.error(x); toast(t('e_bad'), 'bad'); } b.disabled = false; };
}

// ---------------------------------------------------------------- opening
home(); const joining = joinCode(), printed = /#(q|b)=/.test(location.hash); if (printed) { history.replaceState(null, '', location.pathname); toast(t('qr_sheet')); }
account.ready.then(() => { if (here !== 'home') return; if (joining && !account.viewing) void joinPage(); else home(); if (!account.viewing && !testing && !joining && !printed) void echoshiftSoon(() => here === 'home' && !account.open_, { base: 'icons/', lang: getLang() }); }); onChange(() => { if (here === 'home') home(); });
addEventListener('hashchange', () => { if (/#j=/.test(location.hash) && here !== 'game') { joinCode(); void joinPage(); } });
addEventListener('error', (e) => console.error(e.message));
