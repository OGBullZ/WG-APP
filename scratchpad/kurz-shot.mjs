/* Screenshots der Kurzansicht: Handy hell/dunkel, Sehr groß, 320 px, Tablet — nur zum Ansehen */
import { chromium } from 'playwright';
import { STUB } from '../test/_fbstub.mjs';
const z = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const U = [{ id: 'u1', name: 'Torben', color: '#38bdf8' }, { id: 'u2', name: 'Tom', color: '#fbbf24' }];
const seed = { users: U, hs: [{ id: 'h1', name: 'Rewe', price: 20, paidBy: 'u1', date: ago(0), settled: false }],
  pt: [{ id: 't1', name: 'Bad putzen', interval: 7, assignee: 'u1', lastDone: ago(9) }, { id: 't2', name: 'Küche', interval: 7, assignee: 'u2', lastDone: ago(7) }],
  sl: [{ id: 's1', name: 'Milch' }, { id: 's2', name: 'Brot' }, { id: 's3', name: 'Haferflocken' }, { id: 's4', name: 'Eier' }], mk: [{ id: 'm1', kind: 'rest', start: ago(-1), every: 2 }] };
const b = await chromium.launch();
for (const [n, w, h, th, zm, lang] of [['dunkel', 390, 844, 'dark', 'n', 'de'], ['hell', 390, 844, 'light', 'n', 'de'], ['xg', 390, 844, 'dark', 'xg', 'de'], ['320', 320, 640, 'dark', 'n', 'en'], ['tablet', 768, 1024, 'dark', 'n', 'de']]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  await c.routeWebSocket(/./, () => {});
  const p = await c.newPage();
  await p.route('**/*', r => /firebasedatabase|firebaseio|vercel/.test(r.request().url()) ? r.abort() : r.continue());
  await p.route(/firebase-(app|database)-compat[-\d.]*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: /firebase-app-compat/.test(r.request().url()) ? STUB : '' }));
  await p.addInitScript(([s, t, zz, l]) => { localStorage.setItem('wg_data', JSON.stringify(s)); localStorage.setItem('wg_code', '"TEST-KURZ"'); localStorage.setItem('wg_me', '"u1"');
    localStorage.setItem('wg_theme', JSON.stringify(t)); localStorage.setItem('wg_zoom', JSON.stringify(zz)); localStorage.setItem('wg_lang', JSON.stringify(l)); localStorage.setItem('wg_start_shown', JSON.stringify(new Date().toISOString().slice(0, 10))); }, [seed, th, zm, lang]);
  await p.goto('http://127.0.0.1:8101/wgapp.html?kurz');
  await p.locator('[data-testid="kurz"]').waitFor({ timeout: 30000 });
  await p.waitForTimeout(800);
  await p.screenshot({ path: `scratchpad/kurz-${n}.png` });
  await c.close();
}
await b.close();
