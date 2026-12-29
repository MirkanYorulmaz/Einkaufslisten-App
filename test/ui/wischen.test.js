import test from 'node:test';
import { open, assert } from './helper.js';

/** Wischt in echtem Tempo über den Artikel. Nach einem sehr schnellen Schwung ignoriert Chrome kurz jeden Tipp. */
async function drag(page, row, dx, dy = 0, up = true) {
  await row.scrollIntoViewIfNeeded(); const b = await row.boundingBox(); const c = await page.context().newCDPSession(page); const x = b.x + b.width / 2 - 30; const y = b.y + b.height / 2;
  const send = (type, i) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * i / 8, y: y + dy * i / 8 }] });
  await send('touchStart', 0); for (let i = 1; i <= 8; i++) { await page.waitForTimeout(25); await send('touchMove', i); } if (up) { await send('touchEnd'); await page.waitForTimeout(50); }
  return () => send('touchEnd');
}

test('Zur Seite wischen entfernt einen Artikel samt Menge, in beide Richtungen und mit Rückgängig', async t => {
  const { page, row, names, toast, isOpen, state } = await open(t); assert.match(await page.innerText('.tip'), /zur Seite wischen/); const n = (await names()).length;
  await drag(page, row('Mineralwasser'), -170); assert.ok(!(await names()).includes('Mineralwasser')); assert.match(await toast(), /Mineralwasser entfernt/); assert.equal(await isOpen(), false); assert.equal(await page.locator('.tip').count(), 0, 'Tipp hat sich erledigt');
  await page.click('[data-do=toast-undo]'); assert.equal((await names()).length, n); assert.equal((await state()).items.find(i => i.name === 'Mineralwasser').parts[0].n, 6);
  await drag(page, row('Mineralwasser'), 170); assert.equal((await names()).length, n - 1);
});

test('Zu kurz, senkrecht oder nur angetippt entfernt nichts', async t => {
  const { page, row, names, isOpen } = await open(t); const n = (await names()).length;
  await drag(page, row('Bananen'), -60); assert.equal((await names()).length, n); assert.equal(await isOpen(), false); assert.equal(await row('Bananen').evaluate(e => e.style.transform), '');
  const y = await page.evaluate(() => scrollY); await drag(page, row('Bananen'), -20, -200); assert.equal((await names()).length, n); assert.ok(await page.evaluate(() => scrollY) > y, 'Seite scrollt');
  const end = await drag(page, row('Kaffee'), -170, 0, false); assert.equal(await page.locator('.items .far').count(), 1); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await end(); await page.waitForTimeout(400);
  await row('Bananen').locator('.name').tap(); assert.equal(await isOpen(), true);
});

test('Wischen klappt auch bei großer Darstellung', async t => {
  const { page, row, names } = await open(t); await page.click('[data-do=settings]'); for (let i = 0; i < 3; i++) await page.click('[aria-label="Größer"]'); await page.click('#sheet [data-do=close]'); const n = (await names()).length;
  await drag(page, row('Kaffee'), -170); assert.equal((await names()).length, n - 1);
});

test('Ein zweiter Finger bricht das Wischen ab, die Zeile rutscht zurück', async t => {
  const { page, row, names } = await open(t); const n = (await names()).length; await row('Bananen').scrollIntoViewIfNeeded(); const b = await row('Bananen').boundingBox(); const c = await page.context().newCDPSession(page);
  const x = b.x + b.width / 2; const y = b.y + b.height / 2; const send = (type, ...at) => c.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([px, py], id) => ({ x: px, y: py, id })) });
  await send('touchStart', [x, y]); for (let i = 1; i <= 6; i++) { await page.waitForTimeout(25); await send('touchMove', [x - i * 10, y]); } assert.equal(await page.locator('.items .swipe').count(), 1);
  await send('touchStart', [x - 60, y], [x - 90, y + 60]); await page.waitForTimeout(40); await send('touchEnd'); await page.waitForTimeout(400);
  assert.deepEqual(await row('Bananen').evaluate(e => [e.className, e.style.transform]), ['', '']); assert.equal((await names()).length, n);
});
