// The camera behind the player's screen: showing it, reading QR codes from it, and recording it to this phone.
import { store } from './ui.js';

const SITE = 'https://zayfan.pages.dev';
export const qrText = (kind, id) => `${SITE}/#${kind}=${id}`;
/** { kind: 'q' a station or 'b' a body, id }, or null when it is some other QR code. */
export const readQr = (s) => { const m = /#(q|b)=(\w{2,24})$/.exec(s ?? ''); return m && { kind: m[1], id: m[2] }; };

export const cam = {
  stream: null, facing: 'environment', video: null, error: null, busy: null,
  /** Phones open one camera at a time, so the old one always closes first. */
  start(facing = cam.facing, sound = true) { return (cam.busy = (cam.busy ?? Promise.resolve()).catch(() => {}).then(() => open(facing, sound))); },
  flip: (sound) => cam.start(cam.facing === 'environment' ? 'user' : 'environment', sound),
  attach(v) { cam.video = v; if (!v) return; v.muted = true; v.playsInline = true; v.classList.toggle('mirror', cam.facing === 'user'); if (v.srcObject !== cam.stream) v.srcObject = cam.stream; void v.play?.().catch(() => {}); },
  stop() { rec.stop(); cam.stream?.getTracks().forEach((x) => x.stop()); cam.stream = null; if (cam.video) cam.video.srcObject = null; },
};
async function open(facing, sound) {
  const media = navigator.mediaDevices, was = rec.want; if (!media?.getUserMedia) { cam.error = 'none'; throw new Error('camera'); }
  await rec.stop(); rec.want = was; cam.stream?.getTracks().forEach((x) => x.stop()); cam.stream = null; const video = { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } };
  try { cam.stream = await media.getUserMedia({ video, audio: sound && { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { if (!sound) { cam.error = e.name; throw e; } try { cam.stream = await media.getUserMedia({ video }); } catch (x) { cam.error = x.name; throw x; } } // no microphone is not a reason to have no camera
  cam.error = null; cam.facing = facing; cam.stream.getVideoTracks()[0].addEventListener('ended', () => { cam.lost?.(); }); cam.attach(cam.video); if (rec.want) rec.start(rec.want); return cam.stream;
}

// ---------------------------------------------------------------- reading codes
let native; const lib = () => (window.jsQR ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/jsQR.js'; s.onload = ok; s.onerror = no; document.head.append(s); }));
/** Looks for a QR code until found(text) answers true, or until stopped. */
export function watch(video, found) {
  let on = true; const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  (async () => {
    if (native === undefined) { try { native = 'BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code') ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null; } catch { native = null; } }
    while (on) {
      await new Promise((r) => setTimeout(r, 160)); if (!on || video.readyState < 2 || !video.videoWidth || document.hidden) continue; let text;
      try {
        if (native) text = (await native.detect(video))[0]?.rawValue;
        else { await lib(); const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight)); c.width = video.videoWidth * k; c.height = video.videoHeight * k; x.drawImage(video, 0, 0, c.width, c.height); text = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' })?.data; }
      } catch { if (native) native = null; }
      if (on && text && found(text)) on = false;
    }
  })(); return () => { on = false; };
}

// ---------------------------------------------------------------- recording. Written piece by piece, so a closed browser loses only a few seconds
const db = () => (db.p ??= new Promise((ok, no) => { const r = indexedDB.open('irl-clips', 1); r.onupgradeneeded = () => { r.result.createObjectStore('clips', { keyPath: 'id' }); r.result.createObjectStore('parts', { keyPath: ['clip', 'n'] }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const tx = async (names, mode, f) => { const d = await db(); return new Promise((ok, no) => { const x = d.transaction(names, mode), out = f(x); x.oncomplete = () => ok(out?.result ?? out); x.onerror = x.onabort = () => no(x.error); }); };
const range = (id) => IDBKeyRange.bound([id, 0], [id, Infinity]);
const TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
export const rec = {
  on: false, want: null, m: null, full: false,
  /** game: { code, gid } */
  start(game) {
    rec.want = game; if (rec.on || !cam.stream || !window.MediaRecorder || rec.full) return; const type = TYPES.find((x) => MediaRecorder.isTypeSupported?.(x)); let m; try { m = new MediaRecorder(cam.stream, { ...(type && { mimeType: type }), videoBitsPerSecond: 1_800_000, audioBitsPerSecond: 64_000 }); } catch { return; }
    const id = `${Date.now()}`, clip = { id, ...game, at: Date.now(), facing: cam.facing, type: (m.mimeType || type || 'video/webm').split(';')[0], size: 0, ms: 0 }; let n = 0, line = tx('clips', 'readwrite', (x) => { x.objectStore('clips').put(clip); }).catch(() => {});
    m.ondataavailable = (e) => { if (!e.data.size) return; const k = n++; clip.size += e.data.size; clip.ms = Date.now() - clip.at; line = line.then(() => e.data.arrayBuffer()).then((b) => tx(['clips', 'parts'], 'readwrite', (x) => { x.objectStore('parts').put({ clip: id, n: k, b }); x.objectStore('clips').put(clip); })).catch((x) => { if (rec.full) return; rec.full = true; console.error(x); if (m.state !== 'inactive') m.stop(); rec.failed?.(); }); };
    m.onstop = () => { if (rec.m === m) { rec.on = false; rec.m = null; } void line.then(() => m.done?.()); }; try { m.start(4000); } catch { return; } rec.m = m; rec.on = true; void navigator.storage?.persist?.();
  },
  /** Resolves when the last piece is stored. */
  stop() { rec.want = null; const m = rec.m; if (!m || m.state === 'inactive') return Promise.resolve(); return new Promise((ok) => { m.done = ok; m.stop(); setTimeout(ok, 3000); }); },
};
export const clips = async () => { try { return (await tx('clips', 'readonly', (x) => x.objectStore('clips').getAll())).filter((c) => c.size).sort((a, b) => b.at - a.at); } catch { return []; } };
export async function clipFile(c) { const parts = await tx('parts', 'readonly', (x) => x.objectStore('parts').getAll(range(c.id))), d = new Date(c.at), z = (n) => String(n).padStart(2, '0'); return new File(parts.map((p) => p.b), `zayfan-${c.name ? `${c.name}-` : ''}${z(d.getDate())}-${z(d.getMonth() + 1)}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}-${c.facing === 'user' ? 'front' : 'back'}.${c.type.includes('mp4') ? 'mp4' : 'webm'}`, { type: c.type }); }
export const dropClip = (c) => tx(['clips', 'parts'], 'readwrite', (x) => { x.objectStore('clips').delete(c.id); x.objectStore('parts').delete(range(c.id)); });
export const camOk = () => store.get('cam') === 1;
