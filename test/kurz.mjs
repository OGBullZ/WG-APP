/* Kurzansicht /kurz (wg-v138): vier Kacheln statt der ganzen App.
   Geprüft: Inhalt der vier Kacheln aus echten Daten (Saldo, eigener Putzdienst, Einkaufsliste, offene Aufgaben der WG) + Müll-Zeile;
   Kachel-Tipp öffnet den passenden Bereich (Tabs erscheinen, „‹ Kurzansicht" bringt zurück); eigenes Manifest/Name/Symbol;
   Englisch; Hell + „Sehr groß" + 320 px ohne Seitwärts-Überlauf; offline = letzter Stand + Hinweiszeile;
   ohne eingerichtetes Gerät (kein „Wer bist du") bleibt die normale App; ohne ?kurz ist alles wie gehabt. Keine Seitenfehler.
   Gegenprobe steckt in G (ohne ?kurz darf keine Kachel erscheinen). */
import { chromium } from 'playwright';
import { STUB } from './_fbstub.mjs';

const basis = process.env.WG_BASIS || 'http://127.0.0.1:8099';
const browser = await chromium.launch();
const pass = [], fail = [];
const check = (n, c, extra = '') => (c ? pass : fail).push(n + (extra ? ` — ${extra}` : ''));
const z = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
const dayAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const T = dayAgo(0);
const USERS = [{ id: 'u1', name: 'Torben', color: '#38bdf8' }, { id: 'u2', name: 'Tom', color: '#fbbf24' }];
const map = arr => Object.fromEntries(arr.map((x, i) => [x.id, { seq: 100 - i, ...x }]));
const SEED = {
  users: USERS,
  hs: map([{ id: 'h1', name: 'Rewe', price: 20, paidBy: 'u1', date: T, settled: false, cat: 'food' }]),   // Torben zahlt 20 für beide → +10
  pt: map([
    { id: 't1', name: 'Bad putzen', em: '🚿', interval: 7, pts: 3, assignee: 'u1', lastDone: dayAgo(9) },     // überfällig, meins
    { id: 't2', name: 'Küche', em: '🍳', interval: 7, pts: 3, assignee: 'u2', lastDone: dayAgo(7) },          // heute fällig, Toms
    { id: 't3', name: 'Boden', em: '🧽', interval: 7, pts: 3, assignee: 'u1', lastDone: dayAgo(1) },         // erst in 6 Tagen
  ]),
  sl: map([{ id: 's1', name: 'Milch', done: false }, { id: 's2', name: 'Brot', done: false }, { id: 's3', name: 'Eier', done: true }]),
  mk: map([{ id: 'm1', kind: 'rest', start: dayAgo(-1), every: 2 }]),   // Restmüll morgen
};

// lokal: Daten stehen schon im Gerätespeicher wie bei einer genutzten App (sonst kämen sie erst per Server)
async function open(seed, { pfad = '/wgapp.html?kurz', w = 390, h = 844, lang = 'de', theme = 'dark', zoom = 'n', me = 'u1', warten = '[data-testid="kurz"]' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  await ctx.routeWebSocket(/./, () => {});
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => { const u = r.request().url(); if (u.includes('/api/notify')) return r.fulfill({ status: 200, body: '{}' }); return /firebasedatabase|firebaseio|vercel/.test(u) ? r.abort() : r.continue(); });
  await page.route(/firebase-(app|database)-compat[-\d.]*\.js/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: /firebase-app-compat/.test(r.request().url()) ? STUB : '' }));
  await page.addInitScript(([s, d, l, th, zm, ich]) => {
    window.__wgSeed = s;
    if (!localStorage.getItem('wg_data')) localStorage.setItem('wg_data', JSON.stringify(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Array.isArray(v) || k === 'users' ? v : Object.values(v)]))));
    if (localStorage.getItem('wg_code')) return;
    localStorage.setItem('wg_code', JSON.stringify('TEST-LOKAL-KURZ'));
    if (ich) localStorage.setItem('wg_me', JSON.stringify(ich));
    localStorage.setItem('wg_start_shown', JSON.stringify(d));
    localStorage.setItem('wg_lang', JSON.stringify(l));
    localStorage.setItem('wg_theme', JSON.stringify(th));
    localStorage.setItem('wg_zoom', JSON.stringify(zm));
    localStorage.setItem('wg_push_nudge', JSON.stringify({ until: Date.now() + 864e5 * 30 }));
  }, [seed, T, lang, theme, zoom, me]);
  await page.goto(basis + pfad, { waitUntil: 'domcontentloaded' });
  await page.locator(warten).first().waitFor({ timeout: 30000 });
  await page.evaluate(() => window.__wg && window.__wg.fire && window.__wg.fire());
  await page.waitForTimeout(900);
  return { ctx, page, errs };
}
const txt = (page, id) => page.locator(`[data-testid="kurz-${id}"]`).innerText();

// ── A: Inhalt der Kacheln (Deutsch, dunkel, 390 px) ──
{
  const { ctx, page, errs } = await open(SEED);
  check('A1 vier Kacheln, keine Tableiste', await page.locator('.kurz-tile').count() === 4 && await page.locator('.tabbar').count() === 0);
  const saldo = await txt(page, 'saldo'), putz = await txt(page, 'putz'), liste = await txt(page, 'liste'), aufg = await txt(page, 'aufg');
  check('A2 Saldo: +€10,00 und „Tom schuldet dir"', /€10,00/.test(saldo) && /Tom schuldet dir/.test(saldo), saldo.replace(/\n/g, ' | '));
  check('A3 Putzdienst: eigene überfällige Aufgabe', /Bad putzen/.test(putz) && /überfällig/.test(putz), putz.replace(/\n/g, ' | '));
  check('A4 Einkaufsliste: 2 offen (erledigter Eintrag zählt nicht), Namen', /\b2\b/.test(liste) && /Milch/.test(liste) && /Brot/.test(liste) && !/Eier/.test(liste), liste.replace(/\n/g, ' | '));
  check('A5 Offene Aufgaben: 2 fällig, mit Person', /\b2\b/.test(aufg) && /Küche · Tom/.test(aufg), aufg.replace(/\n/g, ' | '));
  check('A6 Müll-Zeile: Restmüll morgen', /morgen: Restmüll/.test(await page.locator('[data-testid="kurz-muell"]').innerText()));
  check('A7 Kopf: „Hallo, Torben" + Knopf „Alles"', /Torben/.test(await page.locator('.kurz-hallo').innerText()) && await page.locator('[data-testid="kurz-alles"]').count() === 1);
  // eigenes Manifest, Name und Symbol (iOS liest das beim Hinzufügen zum Home-Bildschirm)
  const kopf = await page.evaluate(() => ({ m: document.querySelector('link[rel="manifest"]').getAttribute('href'), t: document.querySelector('meta[name="apple-mobile-web-app-title"]').getAttribute('content'), i: document.querySelector('link[rel="apple-touch-icon"]').getAttribute('href') }));
  check('A8 eigenes Manifest + Titel + Symbol', kopf.m === 'manifest-kurz.json' && kopf.t === 'WG Kurz' && kopf.i === 'apple-touch-icon-kurz.png', JSON.stringify(kopf));
  const mf = await (await ctx.request.get(basis + '/manifest-kurz.json')).json();
  check('A9 Manifest: start_url /kurz, Symbole', mf.start_url === '/kurz' && mf.icons.length >= 2);
  const ic = await ctx.request.get(basis + '/apple-touch-icon-kurz.png');
  check('A10 Symbol-Datei wird ausgeliefert', ic.ok());
  check('A11 keine Seitenfehler', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ── B: Kachel-Tipp öffnet den passenden Bereich, Zurück-Pille ──
{
  for (const [id, erwartet] of [['saldo', 'haus'], ['putz', 'putz'], ['liste', 'haus'], ['aufg', 'putz']]) {
    const { ctx, page } = await open(SEED);
    await page.locator(`[data-testid="kurz-${id}"]`).click();
    await page.locator('.tabbar').waitFor({ timeout: 10000 });
    const aktiv = await page.locator('.tabitem.on').first().innerText();
    const soll = erwartet === 'haus' ? /Haushalt/ : /Putzplan/;
    check(`B ${id} → ${erwartet}`, soll.test(aktiv), aktiv);
    if (id === 'liste') { await page.waitForTimeout(500); check('B liste: Unter-Reiter Einkaufsliste offen', /Milch/.test(await page.locator('main').innerText())); }
    check(`B ${id}: Zurück-Pille da`, await page.locator('[data-testid="kurz-zurueck"]').count() === 1);
    await page.locator('[data-testid="kurz-zurueck"]').click();
    await page.locator('[data-testid="kurz"]').waitFor({ timeout: 5000 });
    check(`B ${id}: zurück in der Kurzansicht, Tableiste weg`, await page.locator('.tabbar').count() === 0);
    await ctx.close();
  }
  const { ctx, page } = await open(SEED);
  await page.locator('[data-testid="kurz-alles"]').click();
  await page.locator('.tabbar').waitFor({ timeout: 10000 });
  check('B alles → Heute', /Heute/.test(await page.locator('.tabitem.on').first().innerText()));
  await ctx.close();
}

// ── C: Englisch ──
{
  const { ctx, page, errs } = await open(SEED, { lang: 'en' });
  const all = await page.locator('[data-testid="kurz"]').innerText();
  check('C1 Englisch: Kachel-Texte', /My balance/.test(all) && /My chore/.test(all) && /Shopping list/.test(all) && /Open tasks/.test(all) && /Tom owes you/.test(all) && /overdue/.test(all), all.replace(/\n/g, ' | '));
  check('C2 Englisch: kein deutscher Rest', !/Mein Saldo|Putzdienst|schuldet|überfällig|Einkaufsliste|Offene/.test(all));
  check('C3 Englisch: Müll-Zeile', /tomorrow/.test(await page.locator('[data-testid="kurz-muell"]').innerText()));
  check('C4 keine Seitenfehler', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ── D: Hell, „Sehr groß", schmal — kein Seitwärts-Überlauf, jede Kachel sichtbar und groß genug zum Tippen ──
for (const [name, opt] of [['hell 390', { theme: 'light' }], ['sehr groß 390', { zoom: 'xg' }], ['sehr groß 320', { zoom: 'xg', w: 320, h: 640 }], ['tablet 768', { w: 768, h: 1024 }]]) {
  const { ctx, page } = await open(SEED, opt);
  const m = await page.evaluate(() => {
    const r = [...document.querySelectorAll('.kurz-tile')].map(e => { const b = e.getBoundingClientRect(); return { w: b.width, h: b.height, l: b.left, rr: b.right }; });
    const de = document.documentElement;
    return { r, ueberlauf: de.scrollWidth - de.clientWidth, iw: innerWidth, farbe: getComputedStyle(document.querySelector('.kurz-big')).color, hg: getComputedStyle(document.body).backgroundColor };
  });
  check(`D ${name}: kein Seitwärts-Überlauf`, m.ueberlauf <= 1, `Überlauf ${m.ueberlauf}`);
  check(`D ${name}: Kacheln liegen im Fenster, ≥ 44 px`, m.r.length === 4 && m.r.every(k => k.l >= -1 && k.rr <= m.iw + 1 && k.w >= 44 && k.h >= 44), JSON.stringify(m.r.map(k => [Math.round(k.l), Math.round(k.rr), Math.round(k.h)])));
  // Kachelinhalt nicht aus der Kachel gelaufen (Text-Überlauf)
  const raus = await page.evaluate(() => [...document.querySelectorAll('.kurz-tile')].filter(t => t.scrollWidth > t.clientWidth + 1).length);
  check(`D ${name}: kein Text aus der Kachel`, raus === 0, `${raus} Kacheln`);
  if (name === 'hell 390') check('D hell: Hintergrund hell', /^rgb\((2[0-5]\d)/.test(m.hg), m.hg);
  await ctx.close();
}

// ── E: offline = letzter Stand + Hinweiszeile ──
{
  const { ctx, page } = await open(SEED);
  check('E1 online: kein Offline-Hinweis', await page.locator('[data-testid="kurz-offline"]').count() === 0);
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.waitForTimeout(300);
  check('E2 offline: Hinweis „Offline – letzter Stand"', await page.locator('[data-testid="kurz-offline"]').count() === 1);
  check('E3 offline: Kacheln zeigen weiter den Stand', /€10,00/.test(await txt(page, 'saldo')));
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(300);
  check('E4 wieder online: Hinweis weg', await page.locator('[data-testid="kurz-offline"]').count() === 0);
  await ctx.close();
}

// ── F: Gerät ohne „Wer bist du" → normale App (Einrichtung), keine Kacheln ──
{
  const { ctx, page } = await open(SEED, { me: null, warten: '#root > *' });
  await page.waitForTimeout(1500);
  check('F1 ohne „Wer bist du": keine Kurzansicht', await page.locator('[data-testid="kurz"]').count() === 0);
  await ctx.close();
}

// ── G: Gegenprobe — ohne ?kurz ist alles wie gehabt ──
{
  const { ctx, page } = await open(SEED, { pfad: '/wgapp.html', warten: '.tabbar' });
  check('G1 ohne ?kurz: normale App mit Tableiste, keine Kacheln', await page.locator('.tabbar').count() === 1 && await page.locator('[data-testid="kurz"]').count() === 0);
  check('G2 ohne ?kurz: normales Manifest', await page.evaluate(() => document.querySelector('link[rel="manifest"]').getAttribute('href')) === 'manifest.json');
  check('G3 Mehr: Karte „Kurzansicht" mit Öffnen + Link teilen', await (async () => {
    await page.locator('.tabitem', { hasText: /Mehr/ }).click();
    await page.waitForTimeout(700);
    return await page.locator('[data-testid="kurz-karte"]').count() === 1 && await page.locator('[data-testid="kurz-teilen"]').count() === 1;
  })());
  await ctx.close();
}

await browser.close();
console.log(`✓ ${pass.length} bestanden`);
fail.forEach(f => console.log('✗ ' + f));
process.exit(fail.length ? 1 : 0);
