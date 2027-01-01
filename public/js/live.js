// The live camera. The picture goes straight from the player's phone to whoever watches, and the game server only introduces them (see mayLink in lib/engine.js).
import { t } from './i18n.js';
import { $, esc, pop, crew } from './ui.js';

const ICE = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] }, MAX_WATCHERS = 4, PATIENCE = 15e3;
/** One connection. Messages are handled one after the other, because a candidate means nothing before the description. */
function peer(send) { const pc = new RTCPeerConnection(ICE); let line = Promise.resolve(); pc.onicecandidate = (e) => { if (e.candidate) send('ice', e.candidate.toJSON()); }; return { pc, run: (f) => (line = line.then(f).catch((e) => { if (pc.signalingState !== 'closed') console.warn(e); })) }; }

/** On a player's phone. stream() is the camera's stream or null, count(n) runs when the number of watchers changes. */
export function liveSource(net, stream, count) {
  const all = new Map(), video = () => stream()?.getVideoTracks()[0], drop = (key) => { const x = all.get(key); if (!x) return; all.delete(key); x.pc.close(); count(all.size); };
  const on = (m) => {
    const key = `${m.from}:${m.sid}`, send = (k, d) => net.send('rtc', { to: m.from, sid: m.sid, k, d }), x = all.get(key);
    if (m.k === 'bye') drop(key); if (m.k === 'answer') x?.run(() => x.pc.setRemoteDescription(m.d)); if (m.k === 'ice') x?.run(() => x.pc.addIceCandidate(m.d)); if (m.k !== 'ask' || x) return;
    const track = video(); if (!track) { send('no', 'cam'); return; } if (all.size >= MAX_WATCHERS) { send('no', 'busy'); return; }
    const p = peer(send), { pc } = p; p.sender = pc.addTrack(track, stream()); p.bye = () => send('bye'); all.set(key, p); count(all.size); pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) drop(key); };
    p.run(async () => { await pc.setLocalDescription(await pc.createOffer()); send('offer', pc.localDescription.toJSON()); try { const s = p.sender.getParameters(); s.encodings.forEach((e) => Object.assign(e, { maxBitrate: 600_000, maxFramerate: 15, scaleResolutionDownBy: 2 })); await p.sender.setParameters(s); } catch { /* the browser decides */ } }); // a small picture, to spare the battery
    setTimeout(() => { if (all.get(key) === p && pc.connectionState !== 'connected') drop(key); }, PATIENCE * 2);
  }; net.rtc.add(on);
  return { /** The camera was switched or came back. */ swap() { const x = video(); if (x) for (const p of all.values()) void p.sender.replaceTrack(x).catch(() => {}); }, stop() { for (const [key, p] of all) { p.bye(); drop(key); } } };
}

/** A window with one player's camera. */
export async function watchLive(net, p) {
  const sid = Math.random().toString(36).slice(2, 12), send = (k, d) => net.send('rtc', { to: p.id, sid, k, d }); let x, timer, box;
  const note = (k, again) => { if (!box) return; $('.lnote', box).textContent = k ? t(k) : ''; $('.lagain', box).hidden = !again; }, over = (k) => { clearTimeout(timer); x?.pc.close(); x = null; note(k, true); };
  const ask = () => { note('live_wait'); send('ask'); clearTimeout(timer); timer = setTimeout(() => over('live_fail'), PATIENCE); };
  const on = (m) => {
    if (m.sid !== sid || m.from !== p.id) return; if (m.k === 'no') over(m.d === 'busy' ? 'live_busy' : 'live_nocam'); if (m.k === 'bye') over('live_end'); if (m.k === 'ice') x?.run(() => x.pc.addIceCandidate(m.d));
    if (m.k === 'offer') { x?.pc.close(); const mine = x = peer(send), { pc } = mine, v = $('video', box); pc.ontrack = (e) => { v.srcObject = e.streams[0] ?? new MediaStream([e.track]); void v.play().catch(() => {}); }; pc.onconnectionstatechange = () => { if (mine !== x) return; if (pc.connectionState === 'connected') { clearTimeout(timer); note(''); } if (pc.connectionState === 'disconnected') note('live_wait'); if (pc.connectionState === 'failed') over('live_fail'); }; mine.run(async () => { await pc.setRemoteDescription(m.d); await pc.setLocalDescription(await pc.createAnswer()); send('answer', pc.localDescription.toJSON()); }); }
  };
  net.rtc.add(on); await pop(`<header>${crew(p.color, 40)}<h2>${esc(p.name)}</h2><button class="x" data-v="" aria-label="${t('close')}">✕</button></header><div class="lbox"><video muted playsinline autoplay></video><p class="lnote" role="status"></p></div><button class="btn lagain" hidden>${t('live_again')}</button>`, { cls: 'wide live', on: (d) => { box = d; $('.lagain', d).onclick = (e) => { e.preventDefault(); send('bye'); ask(); }; ask(); } });
  net.rtc.delete(on); clearTimeout(timer); send('bye'); x?.pc.close();
}
/** May this screen open this player's camera now? */
export const canWatch = (v, p) => v.settings.live !== false && ['play', 'meeting'].includes(v.phase) && (v.kind === 'host' || (v.kind === 'player' && v.me.found)) && !p.dead && !p.left && p.id !== v.me?.id && !!window.RTCPeerConnection;
