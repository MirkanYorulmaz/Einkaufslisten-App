import test from 'node:test';
import { open, assert } from './helper.js';

const names = page => page.locator('.card .open b').allInnerTexts();
const ing = (page, name) => page.click(`[data-do=ing-pick]:has-text("${name}")`);

test('Rezepte nach Name und Zutat suchen', async t => {
  const { page, tab } = await open(t, { width: 320 }); await tab('Rezepte'); assert.ok(await page.isHidden('#recipe-clear'));
  await page.click('#recipe-find'); await page.keyboard.type('möhre'); assert.deepEqual(await names(page), ['Rote Linsensuppe', 'Spaghetti Bolognese']); assert.equal(await page.innerText('#recipe-count'), '2 Rezepte');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'recipe-find', 'das Feld behält die Tastatur');
  await page.keyboard.type(' bolo'); assert.deepEqual(await names(page), ['Spaghetti Bolognese']);
  await page.click('[data-do=recipe-toggle]'); assert.equal(await page.inputValue('#recipe-find'), 'möhre bolo'); assert.deepEqual(await names(page), ['Spaghetti Bolognese']);
  await page.click('#recipe-clear'); assert.equal((await names(page)).length, 3);
  await page.fill('#recipe-find', 'Sushi'); assert.match(await page.innerText('.empty'), /Kein Rezept gefunden/); await page.click('text=Alle Rezepte zeigen'); assert.equal((await names(page)).length, 3); assert.equal(await page.inputValue('#recipe-find'), '');
  await page.fill('#recipe-find', 'suppe'); await page.press('#recipe-find', 'Enter'); await tab('Liste'); await tab('Rezepte'); assert.equal((await names(page)).length, 3, 'nach dem Wechsel ist die Suche leer');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('Nach Zutaten filtern, zusammen mit Tageszeit und Suche', async t => {
  const { page, tab, foot } = await open(t); await tab('Rezepte'); await page.click('[data-do=recipe-filter]');
  await page.fill('#ing-find', 'xyz'); assert.ok(await page.isVisible('#ing-none')); await page.fill('#ing-find', 'möhr'); assert.equal(await page.locator('#ing-list .chip:visible').count(), 1);
  await ing(page, 'Möhren'); assert.equal(await page.inputValue('#ing-find'), 'möhr'); assert.match(await page.innerText('.sheet-foot'), /2 Rezepte zeigen/);
  await page.fill('#ing-find', ''); await ing(page, 'Parmesan'); assert.match(await page.innerText('.sheet-foot'), /1 Rezept zeigen/); await foot();
  assert.deepEqual(await names(page), ['Spaghetti Bolognese']);
  await page.click('[data-do=ing-filter]:has-text("Parmesan")'); assert.deepEqual(await names(page), ['Rote Linsensuppe', 'Spaghetti Bolognese']);
  await page.click('[data-do=daytime]:text-is("Mittags")'); assert.deepEqual(await names(page), ['Rote Linsensuppe']);
  await page.fill('#recipe-find', 'bolognese'); assert.match(await page.innerText('.empty'), /Kein Rezept gefunden/); await page.click('[data-do=find-clear]');
  await page.click('[data-do=recipe-filter]'); await page.click('[data-do=ing-reset]'); await foot(); assert.equal(await page.locator('[data-do=ing-filter]').count(), 0);
});

test('Ein neues Rezept ist trotz Suche und Filter zu sehen', async t => {
  const { page, tab, foot } = await open(t); await tab('Rezepte'); await page.click('[data-do=recipe-filter]'); await ing(page, 'Parmesan'); await page.click('#sheet .sheet-head [data-do=close]'); await page.fill('#recipe-find', 'spag');
  await page.click('text=Rezept selbst eintragen'); await page.fill('#r-name', 'Rührei'); await page.fill('#r-text', '3 Eier'); await foot(); await page.click('#sheet .sheet-head [data-do=close]');
  assert.equal((await names(page)).length, 4);
});
