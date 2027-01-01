// QR codes on the screen, and the pages that are printed.
import qrcode from '../vendor/qrcode.mjs';
import { STATIONS } from './catalog.js';
import { t, station, getLang } from './i18n.js';
import { qrText } from './camera.js';
import { toast } from './ui.js';
import { inApp, saveFile } from './phone.js';

const make = (text) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q; };
export function qrSvg(text, cls = 'qr') { const q = make(text), n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`; return `<svg class="${cls}" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; }

const W = 1240, H = 1754; // A4 at 150 dots per inch
/** One A4 page with up to six cards. */
function page(list) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), w = W / 2 - 60, h = H / 3 - 40; c.width = W; c.height = H; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.direction = getLang() === 'he' ? 'rtl' : 'ltr';
  list.forEach((s, i) => {
    const ox = 50 + (i % 2) * (w + 20), oy = 40 + Math.floor(i / 2) * (h + 20), mid = ox + w / 2, S = STATIONS[s.id] ?? { icon: '🚪', num: s.num }, q = make(qrText('q', s.id)), n = q.getModuleCount(), px = Math.floor(330 / n), qx = mid - px * n / 2, qy = oy + 112;
    x.setLineDash([10, 8]); x.strokeStyle = '#999'; x.lineWidth = 2; x.strokeRect(ox, oy, w, h); x.setLineDash([]); x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 40px Rubik, sans-serif'; x.fillText(`${s.title ?? station(s.id)}  ${S.icon}`, mid, oy + 40, w - 30); x.font = '400 24px Rubik, sans-serif'; x.fillStyle = '#444'; x.fillText(s.title ? t('room_code') : station(s.id, getLang() === 'he' ? 'en' : 'he'), mid, oy + 80, w - 30);
    x.fillStyle = '#000'; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (q.isDark(a, b)) x.fillRect(qx + b * px, qy + a * px, px, px);
    x.font = '700 34px Rubik, sans-serif'; x.fillText(String(S.num), mid, oy + h - 78); x.font = '400 22px Rubik, sans-serif'; x.fillStyle = '#444'; x.fillText(s.desc || t('qr_sheet'), mid, oy + h - 36, w - 30);
  }); return c;
}
/** A PDF whose pages are pictures, so Hebrew looks right everywhere. */
export async function pdf(stations) {
  await Promise.all([document.fonts.load('700 40px Rubik', 'אA'), document.fonts.load('400 24px Rubik', 'אA')]); const enc = new TextEncoder(), parts = [], at = []; let size = 0; const add = (p) => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); size += b.length; }, obj = (n, f) => { at[n] = size; add(`${n} 0 obj\n`); f(); add('\nendobj\n'); };
  const pages = []; for (let i = 0; i < stations.length; i += 6) { const c = page(stations.slice(i, i + 6)); pages.push(new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', .92))).arrayBuffer())); }
  add('%PDF-1.4\n'); obj(1, () => add('<</Type/Catalog/Pages 2 0 R>>')); obj(2, () => add(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`));
  pages.forEach((j, i) => { const n = 3 + i * 3, d = 'q 595 0 0 842 0 0 cm /I Do Q'; obj(n, () => add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`)); obj(n + 1, () => { add(`<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`); add(j); add('\nendstream'); }); obj(n + 2, () => add(`<</Length ${d.length}>>stream\n${d}\nendstream`)); });
  const start = size, count = 3 + pages.length * 3; add(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${count}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`); return new Blob(parts, { type: 'application/pdf' });
}
export async function download(blob, name) { if (inApp()) { await saveFile(blob, name); toast(t('saved')); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); }
