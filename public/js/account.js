// The 8165 account: XP, statistics and the manager's last settings.
import { connect8165 } from './connect8165.js';
import { getLang, t } from './i18n.js';
import { pop } from './ui.js';
import { testing, guestToken } from './testing.js';

const fresh = () => ({ v: 1, xp: 0, games: 0, wins: 0, kills: 0, tasks: 0, roles: {}, seen: [], name: '', color: null, rules: null });
export let me = fresh();
export function levelOf(xp) { let n = 1, need = 200, base = 0; while (xp >= base + need) { base += need; need += 100; n++; } return { n, at: xp - base, need }; }
const local = location.hostname === 'localhost';
export const account = connect8165({ gameId: 'zayfan', slots: 1, lang: getLang(), ...(local && { hub: 'http://localhost:8788' }), label: (s) => `רמה ${levelOf(s.xp).n} · ${s.games} משחקים`, progress: (s) => Math.min(100, levelOf(s.xp).n * 2) });
const fns = new Set(); export const onChange = (f) => { fns.add(f); return () => fns.delete(f); }; const changed = () => fns.forEach((f) => f());
account.on('load', (d) => { me = { ...fresh(), ...(d ?? {}) }; changed(); }); account.on('account', changed);
account.on('flush', () => { if (!testing && (me.games || me.name)) account.save(me); });
export function keep(part) { Object.assign(me, part); if (!account.viewing && !testing) account.save(me); changed(); }
/** Adds a finished game once, also when its last screen is opened again. */
export function award(over, role) {
  const m = over?.me; if (!m || testing || account.viewing || me.seen.includes(over.gid)) return null; const was = levelOf(me.xp).n;
  keep({ xp: me.xp + m.sum, games: me.games + 1, wins: me.wins + (m.won ? 1 : 0), kills: me.kills + m.kills, tasks: me.tasks + m.done, roles: { ...me.roles, [role]: (me.roles[role] ?? 0) + 1 }, seen: [...me.seen, over.gid].slice(-30) }); const now = levelOf(me.xp).n; return now > was ? now : null;
}
/** The key that proves to the game server who this is. */
export const token = () => { if (testing) return guestToken; try { return JSON.parse(localStorage.getItem('8165:zayfan:account'))?.token ?? ''; } catch { return ''; } };
/** Everyone needs an account, except in test mode. Resolves true once signed in. */
export async function signedIn() {
  await account.ready; if (testing || account.user && !account.viewing) return true;
  const go = await pop(`<img src="icons/8165.webp" alt="" width="72" height="72"><h2>${t('signin_h')}</h2><p>${t('signin_p')}</p>${account.canConnect ? `<button class="btn go" data-v="go">${t('signin')}</button>` : ''}<button class="btn" data-v="own">${t('signin_other')}</button><button class="link" data-v="">${t('back')}</button>`, { cls: 'sign' });
  if (go === 'go') { try { account.connect(); } catch { /* offline */ } await new Promise((r) => setTimeout(r, 4000)); } else if (go === 'own') await account.openAccount();
  return !!account.user;
}
