import test from 'node:test';
import { open, assert, wait } from './helper.js';

test('Zurück-Taste schließt Schritt für Schritt', async t => {
  const { page, tab, isOpen, calls } = await open(t, { native: true }); const back = () => page.evaluate(() => window.pressBack());
  await page.click('[data-do=paste]'); await page.fill('#paste-text', 'Zorbfix'); await page.click('[data-do=paste-pick]'); await back(); assert.ok(await isOpen()); await back(); assert.equal(await isOpen(), false);
  await page.click('text=Einkauf starten'); await back(); assert.equal(await page.locator('.dock').count(), 0);
  await tab('Kochen'); await page.click('.dish >> nth=0'); await back(); assert.equal(await page.locator('.dish').count(), 3); await back(); assert.equal(await page.locator('#entry').count(), 1);
  assert.equal((await calls('minimiert')).length, 0); await back(); assert.equal((await calls('minimiert')).length, 1);
});

test('Display bleibt beim Einkaufen und Kochen an, sonst nicht', async t => {
  const { page, tab } = await open(t, { native: true }); const last = () => page.evaluate(() => window.calls.filter(c => ['wach', 'schlaf'].includes(c[0])).at(-1)?.[0]);
  await page.click('text=Einkauf starten'); assert.equal(await last(), 'wach'); await page.click('[data-do=leave]'); assert.equal(await last(), 'schlaf');
  await tab('Kochen'); assert.equal(await last(), 'schlaf'); await page.click('.dish >> nth=0'); assert.equal(await last(), 'wach'); await tab('Liste'); assert.equal(await last(), 'schlaf');
  await page.click('text=Fortsetzen'); await page.click('.end'); assert.equal(await last(), 'schlaf');
});

test('Marktplan senden und leere Zwischenablage', async t => {
  const { page, tab, calls, toast } = await open(t, { native: true });
  await tab('Märkte'); await page.click('[data-do=share-market]'); await page.click('text=Senden'); assert.match((await calls('share'))[0][1].text, /LL1:/); await page.click('[data-do=close]');
  await tab('Liste'); await page.click('[data-do=paste]'); await page.click('[data-do=clip]'); await wait(50); assert.match(await toast(), /kein Text/);
  await page.evaluate(() => { window.clipText = 'Milch\nBrot'; }); await page.click('[data-do=clip]'); await wait(50); assert.equal(await page.innerText('#paste-add'), '2 Artikel hinzufügen');
});

test('Lässt sich nichts lesen, wird auch nichts überschrieben', async t => {
  const saved = JSON.stringify({ v: 1, items: [{ name: 'Schatz' }] }); const { page, add, toast } = await open(t, { native: true, demo: false, broken: 'read', state: saved });
  assert.match(await toast(), /ließen sich nicht lesen/); await add('Milch'); assert.equal(await page.evaluate(() => localStorage.getItem('laufliste.v1')), saved);
});

test('Voller Speicher wird einmal gemeldet', async t => {
  const { add, toast } = await open(t, { native: true, demo: false, broken: 'write' }); await add('Milch'); await wait(50); assert.match(await toast(), /Speichern hat nicht geklappt/);
});

test('Schutzregel: keine fremden Skripte, keine Verbindungen nach außen', async t => {
  const { page } = await open(t, { demo: false });
  const csp = await page.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content');
  for (const rule of ["default-src 'none'", "script-src 'self'", "connect-src 'self'", "base-uri 'none'", "form-action 'none'"]) assert.ok(csp.includes(rule), rule);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe|https?:|\*/);
});
