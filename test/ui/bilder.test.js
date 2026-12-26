import test from 'node:test';
import { open, assert } from './helper.js';

test('Bilder in Liste, Inventar und Einkauf; Auswahl suchen, setzen, zurücksetzen', async t => {
  const e = await open(t); const { page } = e; const html = sel => page.innerHTML(sel); const icons = async () => ({ ...(await e.state()).icons });
  assert.equal(await page.locator('.items li .name .pic-of svg').count(), await page.locator('.items li').count()); const banana = await html('.items li:has(b:text-is("Bananen")) .pic-of');
  await page.click('.name >> text=Bananen'); await page.fill('#item-name', 'Kochbananen'); await page.click('[data-do=item-pic]'); assert.match(await page.innerText('.sheet-head'), /Kochbananen/); assert.equal(await page.getAttribute('.face[data-arg=banane]', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => document.querySelector('.sheet-body').scrollTop), 0); await page.fill('#pic-find', 'flasche'); assert.ok(await page.locator('.face:visible').count() > 10); assert.ok(!(await page.isVisible('.face[data-arg=banane]')));
  await page.fill('#pic-find', 'qqq'); assert.ok(await page.isVisible('#pic-none')); await page.fill('#pic-find', ''); await page.click('.face[data-arg=ananas]'); await page.click('#pic-ok'); assert.deepEqual(Object.values(await icons()), ['ananas']); assert.ok(await page.isVisible('#item-name'), 'zurück im Artikel'); assert.notEqual(await html('.pic-edit .pic-of'), banana);
  await page.click('[data-do=item-pic]'); await page.click('.face[data-arg=banane]'); await page.click('#pic-ok'); assert.deepEqual(await icons(), {}); await page.click('[data-do=item-pic]'); await page.click('.option[data-do=pic-choose]'); await page.click('#pic-ok'); assert.deepEqual(Object.values(await icons()), ['ohne']); await page.fill('#amount0', 'viele'); await page.click('[data-do=item-pic]'); assert.match(await e.toast(), /Menge als Zahl/);
  await page.click('[data-do=close]'); await e.tab('Inventar'); await page.click('[aria-label="Batterien bearbeiten"]'); await page.click('[data-do=stock-pic]'); await page.click('.face[data-arg=kabel]'); await page.click('#pic-ok'); assert.ok(await page.isVisible('#stock-name')); await page.fill('#amount0', 'viele'); await page.click('[data-do=stock-pic]'); assert.ok(await page.isVisible('#stock-name')); await page.fill('#amount0', '1'); await e.foot();
  assert.equal((await icons()).batteri, 'kabel'); await e.tab('Liste'); await page.click('[data-do=shop]'); assert.ok(await page.locator('.walk .tick .pic-of svg').count() > 10);
});
test('Bild wird erst mit dem Knopf übernommen, X lässt alles beim Alten', async t => {
  const e = await open(t); const { page } = e; const open1 = async () => { await e.row('Bananen').locator('.name').click(); await page.click('[data-do=item-pic]'); };
  await open1(); assert.match(await page.innerText('#pic-ok'), /Dieses Bild nehmen/); await page.click('.face[data-arg=ananas]'); assert.equal(await page.getAttribute('.face[data-arg=ananas]', 'aria-pressed'), 'true'); assert.equal(await page.getAttribute('.face[data-arg=banane]', 'aria-pressed'), 'false'); await page.click('[data-do=close]'); assert.deepEqual({ ...(await e.state()).icons }, {}); assert.ok(await page.isVisible('#item-name'));
  await page.click('[data-do=item-pic]'); await page.click('.option[data-do=pic-choose]'); assert.match(await page.innerText('#pic-ok'), /Ohne eigenes Bild weiter/);
});
