// Small helpers for drawing screens.
import { t } from './i18n.js';
import { COLORS } from './catalog.js';
import { inApp, screenOn } from './phone.js';
import { testing } from './testing.js';

export const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const el = (html) => { const n = document.createElement('template'); n.innerHTML = html.trim(); return n.content.firstElementChild; };
/** Changes the page only when something is different, so animations and scrolling survive an update. */
export const put = (n, html) => { if (n && n.__h !== html) { n.__h = html; n.innerHTML = html; return true; } return false; };
// In test mode the open game belongs to the tab, so several tabs can be several people.
const shelf = (k) => (testing && ['last', 'host', 'tv', 'joining', 'house'].includes(k) ? sessionStorage : localStorage);
export const store = { get: (k) => { try { return JSON.parse(shelf(k).getItem(`irl:${k}`)); } catch { return null; } }, set: (k, v) => { try { if (v === null) shelf(k).removeItem(`irl:${k}`); else shelf(k).setItem(`irl:${k}`, JSON.stringify(v)); } catch { /* storage unavailable */ } } };

const shade = (hex, k) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('')}`;
/** A player: a house robot with a screen for a face. mood: '' or 'dead' (its switched-off ghost). */
export function crew(color, size = 48, mood = '') {
  const c = COLORS[color] ?? COLORS[0], d = shade(c, .66), ink = '#0a1719', dead = mood === 'dead', face = dead ? '<path d="m22 21 6 6m0-6-6 6M36 21l6 6m0-6-6 6" stroke="#b9cdcb" stroke-width="3" stroke-linecap="round"/>' : '<circle cx="25" cy="23" r="3.2" fill="#8ef0c4"/><circle cx="39" cy="23" r="3.2" fill="#8ef0c4"/><path d="M27 29q5 4 10 0" stroke="#8ef0c4" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
  return `<svg class="crew ${mood}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"${dead ? ' opacity=".8"' : ''}><g stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"><rect x="5" y="18" width="8" height="13" rx="3" fill="${d}"/><rect x="51" y="18" width="8" height="13" rx="3" fill="${d}"/><rect x="11" y="9" width="42" height="29" rx="7" fill="${c}"/><rect x="17" y="15" width="30" height="18" rx="4" fill="#12282c" stroke-width="2.5"/><path d="M18 42h28l5 13H13Z" fill="${c}"/><rect x="27" y="46" width="10" height="5" rx="2" fill="${d}" stroke-width="2"/>${dead ? '' : `<circle cx="20" cy="58" r="4.5" fill="${d}"/><circle cx="44" cy="58" r="4.5" fill="${d}"/>`}</g>${face}</svg>`;
}
export const icon = (id, s = 24) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${{
  down: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>', help: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="m5.7 5.7 3.800 3.800M14.5 14.5l3.800 3.800M18.3 5.7l-3.800 3.800M9.5 14.5l-3.800 3.800"/>', share: '<path d="M12 15V3.5M8 7l4-4 4 4M8 10.5H6v10h12v-10h-2"/>', addbox: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>', android: '<path d="M3 18a9 9 0 0 1 18 0Z" fill="currentColor"/><path d="m7.2 10.6-2-3.5M16.8 10.6l2-3.5"/>', ios: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.8"/><path d="M10.5 5.3h3"/>', windows: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20.5h6M12 16.5v4"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>', map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2ZM9 4v14M15 6v14"/>', flip: '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>', skull: '<path d="M5 12a7 7 0 1 1 14 0c0 2.4-1 3.6-2 4.5V20H7v-3.500C6 15.6 5 14.4 5 12ZM9.5 12h.01M14.5 12h.01M11 20v-2.500M13 20v-2.5"/>', bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z"/>', heart: '<path d="M3 12h4l2-5 4 10 2-5h6"/>', num: '<path d="M9 4 7 20M17 4l-2 16M4 9h17M3 15h17"/>', film: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 11 6-3v8l-6-3"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', back: '<path d="M15 5l-7 7 7 7"/>', out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.600l2.2 2.200M16.2 16.200l2.2 2.200M5.6 18.400l2.2-2.200M16.2 7.800l2.2-2.2"/>', tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', pc: '<rect x="4" y="4" width="16" height="11" rx="2"/><path d="M2 20h20"/>',
}[id] ?? ''}</svg>`;

/** A window over the screen. Resolves with the data-v of the button that closed it. */
export function pop(html, { cls = '', closable = true, on } = {}) {
  const d = el(`<dialog class="pop ${cls}">${html}</dialog>`); let val; document.body.append(d);
  const p = new Promise((res) => { d.addEventListener('close', () => { d.remove(); res(val); }); }); d.addEventListener('cancel', (e) => { if (!closable) e.preventDefault(); });
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { val = b.dataset.v; d.close(); } }); d.showModal(); on?.(d); p.dialog = d; return p;
}
export const ask = async (text, yes = t('yes')) => (await pop(`<p class="big">${esc(text)}</p><div class="row"><button class="btn red" data-v="1">${esc(yes)}</button><button class="btn" data-v="">${t('cancel')}</button></div>`)) === '1';
export const tellPop = (title, text = '', head = '') => pop(`${head}<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<button class="btn go" data-v="1">${t('ok')}</button>`);
export const closePops = () => $$('dialog.pop').forEach((d) => d.close());
export function toast(text, cls = '') { $('.toast')?.remove(); const n = el(`<div class="toast ${cls}" role="status" popover="manual">${esc(text)}</div>`); document.body.append(n); try { n.showPopover(); } catch { /* older browser */ } setTimeout(() => n.remove(), 3600); }

/** Countdown texts: <b data-until="server time"></b>. */
export const clock = { off: 0, now: () => Date.now() + clock.off };
export const left = (until) => Math.max(0, Math.ceil((until - clock.now()) / 1000));
export const mmss = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s));
export const until = (ms, cls = '') => `<b class="num ${cls}" data-until="${ms}">${mmss(left(ms))}</b>`;
setInterval(() => { for (const n of $$('[data-until]')) { const s = mmss(left(+n.dataset.until)); if (n.textContent !== s) n.textContent = s; } for (const n of $$('[data-ready]')) { const ok = left(+n.dataset.ready) === 0; if (n.classList.contains('ready') !== ok) { n.classList.toggle('ready', ok); if (n.tagName === 'BUTTON') n.disabled = !ok; } } }, 200);
export const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()?.catch(() => {}));
let lock; export async function awake(on) { try { if (inApp()) { await screenOn(on); return; } if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } else if (!on) { await lock?.release(); lock = null; } } catch { lock = null; } }
