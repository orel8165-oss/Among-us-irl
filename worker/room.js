// Two Durable Objects. Room holds one game and its open connections, Library holds the houses one manager saved.
// They are deployed as the Worker "zayfan-rooms". Only lib/api.js reaches them, and it has already checked who is asking.
import { DurableObject } from 'cloudflare:workers';
import * as E from '../lib/engine.js';

const LIFE = 8 * 3600e3, json = (d, status = 200) => Response.json(d, { status }), MAX_PIC = 1_500_000, FLUSH = 20e3;
const picture = async (req) => { const b = await req.arrayBuffer(), h = new Uint8Array(b.slice(0, 3)); return b.byteLength <= MAX_PIC && h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff ? b : null; };
const jpeg = (b) => (b ? new Response(b, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } }) : json({ error: 'e_noroom' }, 404));

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.tries = []; this.track = []; this.flushed = 0;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { this.s = (await ctx.storage.get('s')) ?? null; });
  }
  async fetch(req) {
    const url = new URL(req.url), what = url.pathname.split('/').pop(), now = Date.now(), uid = req.headers.get('x-uid');
    if (what === 'create') {
      if (this.s && now < this.s.until) return json({ error: 'e_taken' }, 409); await this.ctx.storage.delete('map'); await this.forget('map:'); await this.forget();
      this.s = E.create(url.searchParams.get('code'), { uid, ticket: crypto.randomUUID() }, now); this.s.now = now; await this.keep(); return json({ code: this.s.code, ticket: this.s.host.ticket });
    }
    const s = this.s; if (!s || now > s.until) return json({ error: 'e_noroom' }, 404);
    try {
      if (what === 'join') { s.now = now; if (uid === s.host.uid) return json({ host: true, code: s.code, ticket: s.host.ticket }); const b = await req.json(), p = E.join(s, uid, b.name, b.color); await this.keep(); this.send(); return json({ code: s.code, id: p.id, ticket: p.ticket }); }
      if (what === 'display') {
        const { pin } = await req.json(); if (!pin) return json({ code: s.code, ticket: 'map' });
        this.tries = this.tries.filter((t) => t > now - 60e3); if (this.tries.length >= 10) return json({ error: 'e_tries' }, 429); if (String(pin) !== s.pin) { this.tries.push(now); return json({ error: 'e_pin' }, 403); } return json({ code: s.code, ticket: `feed-${s.pin}` });
      }
      if (what === 'map') { const f = url.searchParams.get('f'), key = f ? `map:${f}` : 'map'; if (f && !/^\d{1,2}$/.test(f)) return json({ error: 'e_bad' }, 400); if (req.method !== 'PUT') return jpeg(await this.ctx.storage.get(key)); // f: a floor of a house
        if (this.who(url.searchParams.get('t'))?.kind !== 'host') return json({ error: 'e_bad' }, 403); const b = await picture(req); if (!b) return json({ error: 'e_picture' }, 400); await this.ctx.storage.put(key, b); return json({ ok: true }); }
      if (what === 'replay') { const who = this.who(url.searchParams.get('t')); if (!who || who.kind === 'map') return json({ error: 'e_gone' }, 403); if (s.phase !== 'over') return json({ error: 'e_notnow' }, 409); await this.flush(now); const places = [...(await this.ctx.storage.list({ prefix: 'r:' })).values()].flat(); return json({ ...E.replay(s), places }); }
      if (what === 'ws') {
        const who = this.who(url.searchParams.get('t')); if (!who) return json({ error: 'e_gone' }, 403); if (req.headers.get('upgrade') !== 'websocket') return json({ ok: true }); if (this.ctx.getWebSockets().length > 80) return json({ error: 'e_full' }, 429);
        const { 0: client, 1: server } = new WebSocketPair(); if (who.kind === 'player') for (const w of this.of(who.id)) w.close(4001, 'replaced');
        this.ctx.acceptWebSocket(server, who.id ? [who.id] : []); server.serializeAttachment(who); s.now = now; this.send(); return new Response(null, { status: 101, webSocket: client });
      }
    } catch (e) { if (e instanceof E.Refuse) return json({ error: e.message }, 409); throw e; }
    return json({ error: 'e_bad' }, 404);
  }
  who(t) { const s = this.s; if (!t) return null; if (t === s.host.ticket) return { kind: 'host' }; if (t === 'map') return { kind: 'map' }; if (t === `feed-${s.pin}`) return { kind: 'feed' }; const p = Object.values(s.players).find((x) => x.ticket === t); return p ? { kind: 'player', id: p.id } : null; }
  of(pid) { return this.ctx.getWebSockets(pid); }

  async webSocketMessage(ws, text) {
    const who = ws.deserializeAttachment(), now = Date.now(); let m; if (!this.s || typeof text !== 'string' || text.length > 40000) return; try { m = JSON.parse(text); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.a === 'loc') { await this.place(ws, who, m, now); return; } if (m.a === 'rtc') { this.link(who, m); return; }
    try { while (E.tick(this.s, now)); E.act(this.s, who, m, now); } catch (e) { if (!(e instanceof E.Refuse)) { console.error(e); ws.send(JSON.stringify({ t: 'no', m: 'e_bad' })); return; } ws.send(JSON.stringify({ t: 'no', a: m.a, m: e.message })); this.send(); return; }
    if (who.kind === 'host' && (m.a === 'start' || m.a === 'again')) await this.forget(); await this.keep(); this.send();
  }
  /** The last place stays on the player's own connection, which outlives a sleeping server, and goes only to those who already see everything. The way each player walked is kept for the replay, until the next game or until the room closes. */
  async place(ws, who, m, now) {
    const s = this.s, p = s.players[who.id]; if (!p || s.phase === 'lobby' || s.phase === 'over' || s.map.kind !== 'geo' || p.death || ![m.lat, m.lng].every(Number.isFinite)) return;
    const loc = [m.lat, m.lng, Math.round(m.acc) || 0, now], msg = JSON.stringify({ t: 'loc', id: p.id, l: loc }); ws.serializeAttachment({ kind: who.kind, id: who.id, gid: s.gid, loc }); for (const w of this.ctx.getWebSockets()) if (E.sees(s, w.deserializeAttachment())) w.send(msg);
    if (loc[2] <= 60 && now >= s.playAt) { this.track.push([p.id, now, +m.lat.toFixed(6), +m.lng.toFixed(6)]); if (now - this.flushed > FLUSH) await this.flush(now); }
  }
  async flush(now) { this.flushed = now; if (!this.track.length) return; const t = this.track; this.track = []; await this.ctx.storage.put(`r:${now}`, t); }
  async forget(prefix = 'r:') { this.track = []; const keys = [...(await this.ctx.storage.list({ prefix })).keys()]; for (let i = 0; i < keys.length; i += 128) await this.ctx.storage.delete(keys.slice(i, i + 128)); }
  /** Two phones agree here how to send a live picture. The picture itself never passes through the server. */
  link(who, m) { const s = this.s, to = m.to === 'host' ? { kind: 'host' } : { kind: 'player', id: m.to }; if (!['host', 'player'].includes(who.kind) || !E.mayLink(s, who, to)) return; const msg = JSON.stringify({ t: 'rtc', from: who.id ?? 'host', sid: String(m.sid).slice(0, 24), k: m.k, d: m.d }); for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a.kind === to.kind && a.id === to.id) try { w.send(msg); } catch { /* closing */ } } }
  async webSocketClose(ws) { const who = ws.deserializeAttachment(); if (this.s && who?.id && !this.of(who.id).some((w) => w !== ws && w.readyState === 1)) { E.hold(this.s, who.id); this.s.now = Date.now(); this.send(ws); } }
  async webSocketError(ws) { await this.webSocketClose(ws); }

  async alarm() { const now = Date.now(); if (!this.s) return; if (now >= this.s.until) { for (const w of this.ctx.getWebSockets()) w.close(4004, 'over'); this.s = null; await this.ctx.storage.deleteAll(); return; } while (E.tick(this.s, now)); await this.keep(); this.send(); }
  async keep() {
    const s = this.s, events = s.events; s.events = []; if (s.phase === 'over') await this.flush(s.now); this.events = [...(this.events ?? []), ...events]; s.until = s.now + LIFE;
    await this.ctx.storage.put('s', s); await this.ctx.storage.setAlarm(E.nextAt(s) || s.until);
  }
  /** Everyone gets their own view after every change, so no screen ever needs a refresh. */
  send(gone) {
    const s = this.s, list = this.ctx.getWebSockets().filter((w) => w !== gone && w.readyState === 1), online = new Set(list.map((w) => w.deserializeAttachment().id).filter(Boolean)), events = this.events ?? [], same = {}, locs = {}; this.events = []; for (const w of list) { const a = w.deserializeAttachment(); if (a.loc && a.gid === s.gid) locs[a.id] = a.loc; }
    for (const w of list) {
      const who = w.deserializeAttachment(); if (who.kind === 'player' && !s.players[who.id]) { w.close(4003, 'kicked'); continue; }
      const full = E.sees(s, who), v = who.id ? E.view(s, who, online) : (same[who.kind] ??= E.view(s, who, online)), mine = events.filter((x) => x.to === 'all' || x.to === who.id || (x.to === 'full' && full)).map((x) => x.e);
      try { w.send(JSON.stringify({ t: 'v', now: s.now, v, e: mine, ...(full && s.map.kind === 'geo' && { locs }) })); } catch { /* closing */ }
    }
  }
}

export class Library extends DurableObject {
  async fetch(req) {
    const [id, pic] = new URL(req.url).pathname.split('/').slice(1), st = this.ctx.storage, list = (await st.get('list')) ?? [];
    if (!id) return json({ maps: list }); if (!/^[a-z0-9]{6,20}$/.test(id)) return json({ error: 'e_bad' }, 400);
    const key = `p:${id}${pic?.slice(3) ? `:${pic.slice(3)}` : ''}`; if (pic && !/^pic\d{0,2}$/.test(pic)) return json({ error: 'e_bad' }, 404); // pic3: the plan of floor 3
    if (pic) { if (req.method !== 'PUT') return jpeg(await st.get(key)); const b = await picture(req); if (!b) return json({ error: 'e_picture' }, 400); if (!list.some((x) => x.id === id)) return json({ error: 'e_bad' }, 404); await st.put(key, b); return json({ ok: true }); }
    const rest = list.filter((x) => x.id !== id);
    if (req.method === 'DELETE') { await st.put('list', rest); await st.delete([...(await st.list({ prefix: `p:${id}` })).keys()]); return json({ maps: rest }); }
    if (req.method === 'PUT') { if (rest.length >= 12) return json({ error: 'e_maps' }, 409); const b = await req.json(); if (JSON.stringify(b).length > 20000) return json({ error: 'e_bad' }, 400); const one = { id, name: String(b.name ?? '').slice(0, 30) || '?', at: Date.now(), settings: b.settings, map: b.map, stations: b.stations }; await st.put('list', [one, ...rest]); return json({ maps: [one, ...rest] }); }
    return json({ error: 'e_bad' }, 405);
  }
}
export default { fetch: () => new Response(null, { status: 404 }) };
