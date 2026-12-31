// What the Android app (app/) does for the page, because a page inside an app cannot save files, share them or keep the screen on.
const cap = () => window.Capacitor, PIECE = 384 * 1024; // divides by 3, so the pieces join into one valid file
export const inApp = () => !!cap()?.isNativePlatform?.();
const phone = (method, data = {}) => cap().nativePromise('Phone', method, data);
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
async function pass(blob, name) { for (let i = 0; i < blob.size; i += PIECE) await phone('write', { name, data: await base64(blob.slice(i, i + PIECE)) }); }

/** To the phone's Downloads folder. */
export async function saveFile(blob, name) { await phone('clear'); await pass(blob, name); await phone('save', { name, type: blob.type || 'application/octet-stream' }); }
/** Opens the phone's share window with these files. */
export async function shareFiles(files) { await phone('clear'); for (const f of files) await pass(f, f.name); await phone('share', { names: files.map((f) => f.name), type: files.every((f) => f.type.startsWith('video/')) ? 'video/*' : '*/*' }); }
export const screenOn = (on) => phone('awake', { on });
