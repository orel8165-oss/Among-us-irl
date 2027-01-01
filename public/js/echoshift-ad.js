// The announcement of Echoshift, the 8165 puzzle game. The same file is in every 8165 project, with its pictures beside it or in the site's public folder.
// It opens once per device and its button leads to the download page in 8165 Connect.
const HUB = 'https://8165-connect.pages.dev', PAGE = `${HUB}/get/echoshift`, KEY = 'echoshift-ad';
/**
 * On Android the 8165 Connect app opens /connect links, and without the app the site shows the same page. Browsers get an address that names the app,
 * because some of them (Samsung Internet) keep a plain link to themselves. Our own Android apps hand the plain link to the phone.
 */
function link() {
  const u = navigator.userAgent, to = '/connect?get=echoshift'; if (!/Android/.test(u)) return { href: PAGE, out: 'target="_blank" rel="noopener"' };
  const browser = /Chrome\//.test(u) && !/; wv\)/.test(u) && !window.Capacitor?.isNativePlatform?.();
  return { href: browser ? `intent://${HUB.slice(8)}${to}#Intent;scheme=https;package=app.connect8165;S.browser_fallback_url=${encodeURIComponent(PAGE)};end` : HUB + to, out: '' };
}
const TEXT = {
  he: { dir: 'rtl', art: 'שני הדים, כחול וכתום, עומדים בחדר חידה', h: 'המשחק החדש של 8165', p: 'מקליטים את עצמכם, והשכפול שלכם חוזר על כל צעד. יחד איתו פותרים 50 חדרי חידות בתלת ממד.', go: 'להורדה ב-\u20668165 Connect\u2069', no: 'לא עכשיו' },
  en: { dir: 'ltr', art: 'Two echoes, one blue and one orange, standing in a puzzle room', h: 'The new game from 8165', p: 'Record yourself, and your copy repeats every step. Solve 50 3D puzzle rooms together.', go: 'Get it on 8165 Connect', no: 'Not now' },
};
const CSS = `:host{display:block;color:#fff;background:#0a1118;text-align:start}*{box-sizing:border-box}
.pic{position:relative;height:min(46dvh,340px);min-height:150px;background:#0a1118}.art{width:100%;height:100%;object-fit:cover;object-position:86% 50%;display:block}
.pic::after{content:"";position:absolute;inset:45% 0 0;background:linear-gradient(#0a111800,#0a1118)}.logo{position:absolute;z-index:1;left:0;right:0;bottom:2px;margin:auto;width:min(78%,360px);height:auto}
.txt{padding:14px 24px calc(22px + env(safe-area-inset-bottom));display:grid;gap:10px}h2{margin:0;font-size:25px;line-height:1.2;font-weight:800;text-align:center}p{margin:0 auto;font-size:17px;line-height:1.5;color:#c9d6e0;text-align:center;max-width:34ch;text-wrap:pretty}
.go,.no{display:block;width:100%;min-height:52px;border:0;border-radius:14px;font:inherit;font-weight:700;font-size:18px;text-align:center;text-decoration:none;cursor:pointer}.go{margin-top:8px;padding:13px 16px;line-height:26px;background:#ff9a3c;color:#1d0f02}.go:hover{background:#ffad5f}.no{min-height:46px;background:none;color:#c9d6e0;font-weight:500}.no:hover{color:#fff}
:focus-visible{outline:3px solid #4fc8ff;outline-offset:2px}
@media(min-width:700px) and (min-height:441px){.pic{height:380px}.art{object-position:50% 50%}.logo{inset:0 auto 0 40px;margin:auto 0;width:46%}.txt{padding:12px 40px 26px}p{max-width:52ch}}
@media(max-height:440px) and (orientation:landscape){.box{display:grid;grid-template-columns:1.1fr 1fr}.pic{height:auto;min-height:100%}.pic::after{inset:45% 0 0}.txt{align-content:center;padding:16px 22px}h2{font-size:22px}p{font-size:16px;line-height:1.4}.go{min-height:46px;padding-block:10px;margin-top:4px}.no{min-height:40px}}`;
let shown = false;
/** True until the announcement was shown on this device. */
export const adWaiting = () => { if (shown) return false; try { return !localStorage.getItem(KEY); } catch { return true; } };
/**
 * Opens the announcement. Resolves when it closes.
 * base: the folder of the two pictures. lang: 'he' or 'en'. get: runs instead of opening the download page.
 */
export function echoshiftAd({ base = '', lang = 'he', get } = {}) {
  const t = TEXT[lang] ?? TEXT.he, to = link(), d = document.createElement('dialog'), box = document.createElement('div'), root = box.attachShadow({ mode: 'open' });
  shown = true; try { localStorage.setItem(KEY, '1'); } catch { /* storage unavailable: once per visit */ }
  d.className = 'echoshift-ad'; d.dir = t.dir; d.setAttribute('aria-label', `Echoshift. ${t.h}`);
  for (const [k, v] of Object.entries({ padding: '0', border: '0', margin: 'auto', width: 'min(720px,calc(100vw - 24px))', 'max-width': 'none', 'max-height': 'calc(100dvh - 24px)', overflow: 'auto', background: '#0a1118', 'border-radius': '22px', 'box-shadow': '0 24px 80px #000a', transform: 'none', rotate: 'none', outline: 'none' })) d.style.setProperty(k, v, 'important');
  root.innerHTML = `<style>${CSS}</style><div class="box"><div class="pic"><img class="art" src="${base}echoshift-art.webp" alt="${t.art}"><img class="logo" src="${base}echoshift-logo.webp" alt="Echoshift" width="760" height="138"></div><div class="txt"><h2>${t.h}</h2><p>${t.p}</p><a class="go" href="${to.href}" ${to.out}>${t.go}</a><button class="no" type="button">${t.no}</button></div></div>`;
  const dim = document.createElement('style'); dim.textContent = 'dialog.echoshift-ad::backdrop{background:#03070cd9}'; d.append(dim, box); document.body.append(d);
  for (const k of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'click', 'touchstart', 'touchend']) d.addEventListener(k, (e) => e.stopPropagation()); // the page under it may be a game that listens to everything
  root.querySelector('.no').onclick = () => d.close();
  root.querySelector('.go').onclick = (e) => { if (get) { e.preventDefault(); d.close(); get(); } else setTimeout(() => d.close(), 0); };
  return new Promise((done) => { d.addEventListener('close', () => { d.remove(); done(); }); d.showModal(); d.tabIndex = -1; d.focus({ preventScroll: true }); });
}
/** Opens it once the screen is calm: `ok()` is true and no other window is open, for about a second. */
export async function echoshiftSoon(ok, options) {
  for (let calm = 0; adWaiting() && calm < 4;) { await new Promise((r) => setTimeout(r, 300)); calm = ok() && !document.hidden && !document.querySelector('dialog[open]') ? calm + 1 : 0; }
  if (adWaiting()) await echoshiftAd(options);
}
