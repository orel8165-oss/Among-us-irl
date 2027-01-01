// Test mode: whole games without an account. It lasts as long as this tab, and every tab is another person.
// Its games have codes that begin with 0. The server never mixes them with real ones, and they give no XP.
const KEY = 'irl:test', get = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
const write = (v) => { try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); return true; } catch { return false; } };
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
if (!get() && /#j=0\d{4}$/.test(location.hash)) write(newId()); // the join code of a test game was scanned
else if (/#j=[1-9]\d{4}$/.test(location.hash)) write(null); // and here of a real one
const id = get();
export const testing = !!id, guestToken = id && `test-${id}`;
/** Starts the page again, so nothing of the account is left in a test and nothing of a test reaches the account. */
export const setTesting = (on) => { if (write(on ? newId() : null)) location.replace(location.pathname); };
