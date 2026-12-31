// Getting the game as an app. Same steps and wording as in 8165 Connect, GreatNotes and Studify.
import { t } from './i18n.js';
import { $, icon, pop } from './ui.js';
import { inApp } from './phone.js';

const APK = 'download/zayfan.apk', SITE = 'zayfan.pages.dev';
/** Already running as an app: the APK, or a copy saved to the home screen. */
export const installed = () => inApp() || navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
const mine = () => { const u = navigator.userAgent; return /Android/.test(u) ? 'android' : /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'ios' : /Windows/.test(u) ? 'windows' : ''; };
const steps = (...l) => `<ol class="steps">${l.map(([k, i]) => `<li><span>${t(k).replace('{site}', `<bdi>${SITE}</bdi>`)}</span>${i ? icon(i, 28) : ''}</li>`).join('')}</ol>`;
const foot = (back) => `<div class="row">${back ? `<button class="btn" data-to="pick">${t('back')}</button>` : ''}<button class="btn" data-v="">${t('close')}</button></div>`;
const VIEWS = {
  pick: () => `<img src="icons/icon-192.png" alt="" width="72" height="72" class="appic"><h2>${t('app_q')}</h2><p>${t('app_pick')}</p><div class="plats">${[['android', 'Android', 'app_android_d'], ['ios', 'iPhone / iPad', 'app_ios_d'], ['windows', 'Windows', 'app_win_d']].map(([k, n, s]) => `<button class="plat" data-to="${k}">${icon(k, 30)}<span><b dir="ltr">${n}</b><small>${t(s)}</small></span>${k === mine() ? `<em>${t('app_mine')}</em>` : ''}</button>`).join('')}</div>${foot()}`,
  android: () => `<h2>${t('app_android')}</h2><a class="btn go bigbtn" href="${APK}" download>${icon('down')} ${t('app_get')}</a>${steps(['app_a1'], ['app_a2'], ['app_a3'], ['app_a4'])}<p>${t('app_a_need')}</p>${foot(true)}`,
  ios: () => `<h2>${t('app_ios')}</h2><p>${t('app_ios_p')}</p>${steps(['app_i1'], ['app_i2', 'share'], ['app_i3', 'addbox'], ['app_i4'])}${foot(true)}`,
  windows: () => `<h2>${t('app_win')}</h2><p>${t('app_win_p')}</p>${steps(['app_w1'], ['app_w2', 'down'], ['app_w3'])}${foot(true)}`,
};
export function install() {
  return pop(`<div class="getapp">${VIEWS.pick()}</div>`, { on: (d) => d.addEventListener('click', (e) => { const b = e.target.closest('[data-to]'); if (b) { $('.getapp', d).innerHTML = VIEWS[b.dataset.to](); d.scrollTop = 0; } }) });
}
