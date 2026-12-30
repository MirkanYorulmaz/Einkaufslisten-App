import test from 'node:test';
import { open, assert } from './helper.js';

const heads = page => page.locator('main h3').allInnerTexts();

test('Kochen: neulich Gekauftes steht oben und lässt sich für heute einplanen', async t => {
  const { page, tab, state, toast } = await open(t, { width: 320 });
  await tab('Kochen'); assert.equal(await page.locator('.bought').count(), 0);
  await tab('Liste'); await page.click('#start [data-do=shop]'); await page.click('[data-do=finish] >> nth=0'); await page.click('[data-do=finish-all]'); await page.click('[data-do=finish-no]');
  await tab('Kochen'); assert.equal((await heads(page))[0], 'Diese Rezepte hast du neulich gekauft'); assert.equal(await page.innerText('.bought .card'), 'Rote Linsensuppe');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('.bought [data-do=cook-today]'); assert.match(await toast(), /Rote Linsensuppe ist für heute geplant/); assert.equal((await heads(page))[0], 'Heute geplant'); assert.equal(await page.locator('.bought').count(), 0);
  assert.equal((await state()).items.length, 0, 'nichts kommt noch einmal auf die Liste');
  await page.click('[data-do=toast-undo]'); await page.click('.bought .open'); while (await page.locator('.step.now').count()) await page.click('.step.now');
  await page.click('text=Zur Rezeptauswahl'); assert.equal(await page.locator('.bought').count(), 0, 'fertig gekocht'); assert.equal((await heads(page))[0], 'Zuletzt verwendet');
});

test('Kochen: zuletzt verwendete oben, der Rest lässt sich sortieren', async t => {
  const { page, tab } = await open(t); await tab('Kochen'); const names = () => page.locator('.dish b').allInnerTexts();
  await page.click('.dish >> nth=1'); await page.click('[data-do=cook-close]'); assert.deepEqual((await heads(page)).slice(0, 2), ['Zuletzt verwendet', 'Weitere Rezepte']); assert.deepEqual(await names(), ['Spaghetti Bolognese', 'Rote Linsensuppe', 'Pfannkuchen']);
  await page.click('[data-do=recipe-sort]'); await page.click('text=A bis Z'); assert.deepEqual(await names(), ['Spaghetti Bolognese', 'Pfannkuchen', 'Rote Linsensuppe']);
  await page.click('[data-do=recipe-sort]'); await page.click('.option:has-text("Zuletzt verwendet")'); assert.equal((await heads(page))[0], 'Deine Rezepte'); assert.deepEqual(await names(), ['Spaghetti Bolognese', 'Rote Linsensuppe', 'Pfannkuchen']);
});
