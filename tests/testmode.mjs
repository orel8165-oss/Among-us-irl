// Test mode: a whole game with no account, from four tabs of one browser. Needs only `npm run dev`.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright'), SITE = 'http://localhost:8790', SHOTS = process.env.SHOTS, errors = [];
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }), c = await b.newContext({ viewport: { width: 360, height: 740 }, locale: 'he-IL', permissions: ['camera', 'microphone'] });
const tab = async (url = SITE) => { const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(url); return p; };
const fits = async (p) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits the phone');
try {
  const host = await tab(); await fits(host); if (SHOTS) await host.screenshot({ path: `${SHOTS}/t-off.png` });
  await host.click('[data-go=test]'); await host.locator('.testnote').waitFor(); await fits(host); if (SHOTS) await host.screenshot({ path: `${SHOTS}/t-on.png` });
  await host.click('[data-go=host]'); await host.locator('.panels').waitFor(); await host.click('[data-tab=start]'); const code = (await host.locator('.howjoin .code').textContent()).trim(); assert.match(code, /^0\d{4}$/);
  const players = []; for (const n of ['א', 'ב', 'ג']) { // the first one scans the join code, which turns test mode on by itself
    const p = await tab(n === 'א' ? `${SITE}/#j=${code}` : SITE); if (n !== 'א') { await p.click('[data-go=test]'); await p.locator('.testnote').waitFor(); await p.click('[data-go=player]'); await p.click('[data-go=join]'); await p.fill('[name=code]', code); }
    await p.locator('.form').waitFor(); await p.fill('[name=name]', n); await p.click('.form .go'); await p.locator('.lobby').waitFor(); players.push(p);
  }
  await host.click('[data-act=start]'); await Promise.all(players.map((p) => p.locator('.reveal').waitFor({ state: 'attached' })));
  const real = await tab(), status = (code, auth) => real.evaluate(async ([code, auth]) => { const r = await fetch(`/api/rooms${code}`, { method: 'POST', headers: { authorization: `Bearer ${auth}` }, body: '{}' }); return [r.status, (await r.json()).error]; }, [code, auth]), guest = `test-${'a'.repeat(32)}`;
  assert.deepEqual(await status('/12345/join', guest), [403, 'e_realgame'], 'a tester cannot enter a real game'); assert.deepEqual(await status(`/${code}/join`, 'x'.repeat(40)), [403, 'e_testgame']); assert.equal((await status('', 'x'))[0], 401, 'a real game still needs an account');
  await players[0].reload(); await players[0].locator('.testnote').waitFor(); await players[0].click('[data-go=player]'); await players[0].click('[data-go=resume]'); await players[0].locator('.game').waitFor();
  await host.evaluate(() => 0); await host.locator('[data-act=end]').first().click(); await host.locator('.pop [data-v="1"]').click(); await players[1].locator('.over').waitFor();
  await host.goto(SITE); await host.locator('.testnote').waitFor(); await host.click('[data-go=test]'); await host.locator('.acct').waitFor(); assert.equal(await host.locator('.testnote').count(), 0);
  assert.equal(await host.evaluate(() => Object.keys(localStorage).filter((k) => /last|host|joining/.test(k)).length), 0, 'nothing of the test stays');
  assert.deepEqual(errors, []); console.log('test mode passed');
} finally { await b.close(); }
