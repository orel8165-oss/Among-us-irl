// Talking to the game server. A room's connection comes back by itself and always brings the full, current view.
import { token } from './account.js';
import { clock, toast } from './ui.js';
import { t, has } from './i18n.js';

export async function call(path, { method = 'POST', body, raw } = {}) {
  let r; try { r = await fetch(`/api/${path}`, { method, headers: { authorization: `Bearer ${token()}` }, body: raw ?? (body && JSON.stringify(body)) }); } catch { throw new Error('e_offline'); }
  if ((r.headers.get('content-type') ?? '').startsWith('image/')) return r.blob(); const d = await r.json().catch(() => ({ error: 'e_server' })); if (!r.ok) throw new Error(d.error ?? 'e_server'); return d;
}
export const say = (e) => toast(has(e.message) ? t(e.message) : t('e_bad'), 'bad');

/** on: view(v, events), loc(id, place), gone(reason). */
export function connect(code, ticket, on) {
  let ws, stop = false, wait = 500, timer, beat, seen = 0, late; const queue = [], pill = (show) => document.body.classList.toggle('offline', show);
  const open = () => {
    clearTimeout(timer); if (stop) return; const mine = ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/rooms/${code}/ws?t=${encodeURIComponent(ticket)}`); let ok = false; seen = Date.now();
    mine.onmessage = (e) => {
      seen = Date.now(); if (e.data === 'pong') return; ok = true; wait = 500; clearTimeout(late); pill(false); const m = JSON.parse(e.data);
      if (m.t === 'v') { const off = m.now - Date.now(); clock.off = Math.abs(off - clock.off) > 5000 || off > clock.off ? off : clock.off * .8 + off * .2; api.v = m.v; if (m.locs) api.locs = m.locs; for (const q of queue.splice(0)) mine.send(q); on.view(m.v, m.e ?? []); }
      else if (m.t === 'loc') { api.locs[m.id] = m.l; on.loc?.(m.id, m.l); } else if (m.t === 'rtc') { for (const f of [...api.rtc]) f(m); } else if (m.t === 'no') { on.no?.(m); say(new Error(m.m)); }
    };
    mine.onclose = async (e) => {
      if (stop || mine !== ws) return; if ([4001, 4003, 4004].includes(e.code)) { stop = true; pill(false); on.gone({ 4001: 'e_replaced', 4003: 'e_kicked', 4004: 'e_noroom' }[e.code]); return; }
      clearTimeout(late); late = setTimeout(() => pill(true), 1200);
      if (!ok && navigator.onLine) try { const r = await fetch(`/api/rooms/${code}/ws?t=${encodeURIComponent(ticket)}`); if (r.status === 404 || r.status === 403) { stop = true; pill(false); on.gone((await r.json()).error); return; } } catch { /* try again */ }
      timer = setTimeout(open, wait); wait = Math.min(8000, wait * 1.7);
    };
  };
  const wake = () => { if (stop || document.hidden) return; if (ws?.readyState !== 1 || Date.now() - seen > 25e3) { ws?.close(); const old = ws; ws = null; if (old) old.onclose = null; wait = 500; open(); } };
  beat = setInterval(() => { if (stop) return; if (ws?.readyState === 1) { ws.send('ping'); if (Date.now() - seen > 25e3) wake(); } }, 10e3); addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
  const api = {
    code, ticket, v: null, locs: {}, rtc: new Set(),
    /** Actions pressed while the connection is away are sent when it is back. Places are not worth keeping. */
    send: (a, m = {}) => { const s = JSON.stringify({ a, ...m }); if (ws?.readyState === 1) ws.send(s); else if (!['loc', 'hold', 'rtc', 'out'].includes(a) && queue.length < 20) queue.push(s); },
    close: () => { stop = true; clearTimeout(timer); clearTimeout(late); clearInterval(beat); removeEventListener('online', wake); document.removeEventListener('visibilitychange', wake); pill(false); ws?.close(); },
  }; open(); return api;
}
