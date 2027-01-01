// The way in to the game server. Checks the 8165 account, and hands the request to the right Durable Object.
const HUB = 'https://8165-connect.pages.dev', json = (d, status = 200) => Response.json(d, { status, headers: { 'cache-control': 'no-store' } });

/** Someone in test mode, without an account. They only ever reach test games, whose codes begin with 0. */
const guest = (req) => { const m = /^Bearer (test-[0-9a-f]{32})$/.exec(req.headers.get('authorization') ?? ''); return m && { id: m[1] }; };

/** The 8165 account behind a request, or null. No password reaches this server, only the token of this game. */
async function account(req, env) {
  const h = req.headers.get('authorization') ?? ''; if (!/^Bearer [\w-]{20,}$/.test(h)) return null;
  const url = `${env.HUB ?? HUB}/api/game/saves`, r = await fetch(url, { headers: { authorization: h } }); if (r.status === 401) return null; if (!r.ok) throw new Error('hub');
  const { user } = await r.json(); // Slot 0 does not exist, so this writes nothing: 403 means someone who may only look at this account.
  const probe = await fetch(url, { method: 'PUT', headers: { authorization: h, 'content-type': 'application/json' }, body: '{"slot":0}' }); return probe.status === 403 ? null : user;
}
export async function api(req, env) {
  const url = new URL(req.url), [kind, a, b] = url.pathname.split('/').slice(2), room = (code) => env.ROOMS.get(env.ROOMS.idFromName(code));
  try {
    if (kind === 'rooms' && a && !/^\d{5}$/.test(a)) return json({ error: 'e_noroom' }, 404);
    if (kind === 'rooms' && a && ['ws', 'map', 'display', 'replay'].includes(b)) return await room(a).fetch(req);
    if (kind !== 'rooms' && kind !== 'maps') return json({ error: 'e_bad' }, 404);
    if (kind === 'rooms' && req.method !== 'POST') return json({ error: 'e_bad' }, 405);
    const tester = guest(req); if (kind === 'rooms' && a && !!tester !== a.startsWith('0')) return json({ error: tester ? 'e_realgame' : 'e_testgame' }, 403); if (tester && kind === 'maps') return json({ error: 'e_testsave' }, 403);
    const user = tester ?? await account(req, env); if (!user) return json({ error: 'e_signin' }, 401); const headers = { 'x-uid': user.id };
    if (kind === 'maps') return await env.LIBRARY.get(env.LIBRARY.idFromName(user.id)).fetch(new Request(`https://do/${[a, b].filter(Boolean).join('/')}`, { method: req.method, body: ['PUT', 'POST'].includes(req.method) ? await req.arrayBuffer() : undefined }));
    if (b === 'join') return await room(a).fetch(`https://do/join`, { method: 'POST', headers, body: await req.text() });
    if (!a) for (let i = 0; i < 8; i++) { const n = crypto.getRandomValues(new Uint32Array(1))[0], code = tester ? String(n % 10000).padStart(5, '0') : String(10000 + n % 90000), r = await room(code).fetch(`https://do/create?code=${code}`, { method: 'POST', headers }); if (r.status !== 409) return r; }
    return json({ error: 'e_bad' }, 404);
  } catch (e) { console.error(e); return json({ error: 'e_server' }, 502); }
}
