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
  const { page, tab } = await open(t); await tab('Rezepte'); await page.click('[data-do=recipe-toggle]'); assert.deepEqual(await names(page), ['Rote Linsensuppe', 'Spaghetti Bolognese', 'Pfannkuchen']);
  await page.click('[data-do=recipe-sort]'); await page.click('text=Neueste zuerst'); assert.equal((await names(page))[0], 'Pfannkuchen');
  await page.click('[data-do=recipe-sort]'); await page.click('text=A bis Z'); assert.deepEqual(await names(page), ['Pfannkuchen', 'Rote Linsensuppe', 'Spaghetti Bolognese']);
  await page.reload(); await page.waitForSelector('nav'); await tab('Rezepte'); assert.equal((await names(page))[0], 'Pfannkuchen'); assert.match(await page.innerText('[data-do=recipe-sort]'), /A bis Z/);
  await tab('Kochen'); assert.match(await page.innerText('#app'), /Deine Rezepte[\s\S]*Pfannkuchen[\s\S]*Spaghetti/);
});

test('Ausgewählte Rezepte stehen oben, beim Herausnehmen gehen ihre Zutaten von der Liste', async t => {
  const rec = (id, ings) => ({ id, name: `Gericht ${id}`, portions: 2, ings: ings.map(([n, name]) => ({ name, n, u: '' })), steps: [], url: '' });
  const recipes = [...Array.from({ length: 20 }, (_, i) => rec(`r${i}`, [[1, 'Ei']])), rec('a', [[2, 'Zwiebeln'], [3, 'Möhren'], [1, 'Gurke']]), rec('b', [[1, 'Zwiebel'], [1, 'Lauch']]), rec('c', [[1, 'Kohl']])];
  const { page, tab, add, state, toast } = await open(t, { state: { v: 1, recipes } }); await add('4 Möhren'); await tab('Rezepte');
  const card = n => page.locator('.card', { has: page.locator(`b:text-is("Gericht ${n}")`) }); const flip = n => card(n).locator('[data-do=recipe-toggle]').click();
  const list = async () => Object.fromEntries((await state()).items.map(i => [i.key, i.parts.reduce((n, p) => n + p.n, 0)]));
  const has = (l, start) => Object.entries(l).find(([k]) => k.startsWith(start))?.[1];
  assert.equal(await page.locator('main h3').count(), 0); await card('b').scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2)); await card('b').scrollIntoViewIfNeeded(); const top = async n => (await card(n).boundingBox()).y;
  const before = await top('b'); await flip('a'); assert.ok(Math.abs(await top('b') - before) < 2, 'das nächste Rezept bleibt an seinem Platz'); await flip('b');
  assert.deepEqual((await names(page)).slice(0, 3), ['Gericht a', 'Gericht b', 'Gericht r0']); assert.deepEqual(await page.locator('main h3').allInnerTexts(), ['Auf der Einkaufsliste', 'Weitere Rezepte']);
  const both = await list(); assert.deepEqual([has(both, 'zwiebel'), has(both, 'm'), Object.keys(both).length], [3, 7, 4]);
  await flip('a'); assert.match(await toast(), /von der Liste genommen \|/); const one = await list(); assert.deepEqual([has(one, 'zwiebel'), has(one, 'm'), Object.keys(one).length], [1, 4, 3], 'geteilte Zwiebel und eigene Möhren bleiben, die Gurke ist weg');
  await flip('b'); assert.equal(Object.keys(await list()).length, 1); assert.equal((await names(page))[0], 'Gericht r0');
  // Aus dem Wochenplan zählt auch, seine Zutaten bleiben beim Herunternehmen und gehen mit dem Plan
  await card('c').locator('.open').click(); await page.click('text=In den Wochenplan'); await page.click('[data-do=meal-to] >> nth=0'); assert.equal((await names(page))[0], 'Gericht c');
  await flip('c'); assert.equal(has(await list(), 'k'), 2); await flip('c'); assert.match(await toast(), /Was der Wochenplan braucht, bleibt/); assert.equal(has(await list(), 'k'), 1);
  await page.click('[data-do=week][data-arg="1"]'); await page.click('.meal'); await page.click('text=Aus dem Plan'); assert.equal(Object.keys(await list()).length, 1);
});
