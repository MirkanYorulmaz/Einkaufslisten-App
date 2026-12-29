import test from 'node:test';
import { open, assert } from './helper.js';

const names = page => page.locator('.card .open b').allInnerTexts();
const pick = (page, act, name) => page.click(`[data-do=${act}]:text-is("${name}")`);

test('Nach Tageszeit zeigen und Rezepte einteilen', async t => {
  const { page, tab, state } = await open(t, { width: 320 }); await tab('Rezepte');
  await pick(page, 'daytime', 'Abends'); assert.deepEqual(await names(page), ['Rote Linsensuppe', 'Spaghetti Bolognese']); assert.match(await page.innerText('.card'), /mittags und abends/);
  await page.click('.card .open >> nth=1'); await pick(page, 'recipe-time', 'Abends'); await pick(page, 'recipe-time', 'Mittags'); await page.click('#sheet [data-do=close]');
  assert.deepEqual(await names(page), ['Rote Linsensuppe']); assert.deepEqual((await state()).recipes[1].times, ['mittags']);
  await pick(page, 'daytime', 'Morgens'); await page.click('.card .open'); await pick(page, 'recipe-time', 'Morgens'); await page.click('#sheet [data-do=close]'); assert.match(await page.innerText('.empty'), /Noch nichts für morgens/);
  await pick(page, 'daytime', 'Ohne Tageszeit'); assert.deepEqual(await names(page), ['Pfannkuchen']); await page.click('.card .open'); await pick(page, 'recipe-time', 'Abends'); await page.click('#sheet [data-do=close]'); assert.match(await page.innerText('.empty'), /Alles eingeteilt/);
  await pick(page, 'daytime', 'Alle'); assert.equal((await names(page)).length, 3); assert.equal(await page.locator('[data-do=daytime]:text-is("Ohne Tageszeit")').count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 360, height: 740 }); assert.ok(await page.evaluate(() => { const c = document.querySelector('.times'); return c.scrollWidth <= c.clientWidth; }), 'alle Tageszeiten sind ohne Wischen zu sehen');
});

test('Beim Eintragen einteilen, der getippte Text bleibt stehen', async t => {
  const { page, tab, state, foot } = await open(t); await tab('Rezepte'); await pick(page, 'daytime', 'Morgens'); await page.click('text=Rezept selbst eintragen');
  await page.fill('#r-name', 'Rührei'); await page.fill('#r-text', '3 Eier'); assert.equal(await page.getAttribute('[data-do=form-time][data-arg=morgens]', 'aria-pressed'), 'true', 'die gezeigte Tageszeit ist vorausgewählt');
  await pick(page, 'form-time', 'Morgens'); await pick(page, 'form-time', 'Abends'); assert.equal(await page.inputValue('#r-name'), 'Rührei'); await foot(); assert.deepEqual((await state()).recipes[3].times, ['abends']);
  await page.click('#sheet [data-do=close]'); assert.equal((await names(page)).length, 4, 'das neue Rezept ist zu sehen');
});

test('Reihenfolge wählen, sie bleibt nach dem Neustart', async t => {
  const { page, tab } = await open(t); await tab('Rezepte'); assert.deepEqual(await names(page), ['Rote Linsensuppe', 'Spaghetti Bolognese', 'Pfannkuchen']);
  await page.click('[data-do=recipe-sort]'); await page.click('text=Neueste zuerst'); assert.equal((await names(page))[0], 'Pfannkuchen');
  await page.click('[data-do=recipe-sort]'); await page.click('text=A bis Z'); assert.deepEqual(await names(page), ['Pfannkuchen', 'Rote Linsensuppe', 'Spaghetti Bolognese']);
  await page.reload(); await page.waitForSelector('nav'); await tab('Rezepte'); assert.equal((await names(page))[0], 'Pfannkuchen'); assert.match(await page.innerText('[data-do=recipe-sort]'), /A bis Z/);
  await tab('Kochen'); assert.match(await page.innerText('#app'), /Weitere Rezepte[\s\S]*Pfannkuchen[\s\S]*Spaghetti/);
});
