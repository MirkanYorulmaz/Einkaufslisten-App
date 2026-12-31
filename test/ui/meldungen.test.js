import test from 'node:test';
import { open, assert } from './helper.js';
import { exportRecipes, toFile } from '../../www/js/share.js';
import { fresh, saveRecipe } from '../../www/js/list.js';

test('Rückgängig verschwindet, sobald ein Fenster aufgeht, und entfernt nichts, was darin steht', async t => {
  const { page, add, row, foot, isOpen, names } = await open(t); const undo = page.locator('[data-do=toast-undo]');
  await add('Spagetti'); assert.equal(await undo.innerText(), 'So lassen'); await row('Spaghetti').locator('.name').click(); assert.equal(await undo.count(), 0);
  await foot(); assert.equal(await isOpen(), false); assert.ok((await names()).includes('Spaghetti'));
});

test('Importiertes Rezept öffnen: der Import lässt sich danach noch unter Rezepte zurücknehmen', async t => {
  const s = fresh(); const gift = toFile(exportRecipes([saveRecipe(s, null, { name: 'Geschenkt', portions: 2, text: '1 Zwiebel\n2 Möhren' })]));
  const { page, state } = await open(t, { native: true }); const n = (await state()).recipes.length;
  await page.evaluate(text => window.openFile({ text }), gift); await page.click('[data-do=gift-recipes-run]'); await page.click('.open >> text=Geschenkt');
  assert.equal(await page.locator('[data-do=toast-undo]').count(), 0); await page.click('#sheet [data-do=portion][data-arg="1"]'); await page.click('#sheet [data-do=close]');
  await page.click('[data-do=import-turn]'); assert.equal((await state()).recipes.length, n);
});

test('Angefangene Eingabe bleibt stehen, wenn darunter etwas entfernt wird', async t => {
  const { page, row, names } = await open(t); await page.fill('#entry', 'Toma'); await row('Bananen').locator('[data-do=less]').click();
  assert.ok(!(await names()).includes('Bananen')); assert.equal(await page.inputValue('#entry'), 'Toma'); await page.click('[data-do=toast-undo]'); assert.equal(await page.inputValue('#entry'), 'Toma');
});

test('Antippen schließt eine Meldung sofort, ohne „Rückgängig“ auszulösen', async t => {
  const { page, row, names, add, isOpen, foot, toast } = await open(t); const box = page.locator('#toast div');
  await row('Bananen').locator('[data-do=less]').click(); const said = await box.boundingBox(); const undo = await page.locator('[data-do=toast-undo]').boundingBox();
  assert.ok(undo.height >= said.height - 1 && undo.x + undo.width >= said.x + said.width - 1, 'Knopf reicht bis an den Rand');
  await page.touchscreen.tap(said.x + 4, said.y + 4); assert.equal(await box.count(), 0); assert.ok(!(await names()).includes('Bananen'));
  await add('Spagetti'); const b = await page.locator('[data-do=toast-undo]').boundingBox(); await page.touchscreen.tap(b.x + b.width - 3, b.y + b.height / 2); assert.ok((await names()).includes('Spagetti'));
  await row('Milch').locator('.name').click(); await page.fill('#amount0', 'viel'); await foot(); assert.match(await toast(), /als Zahl/);
  await page.locator('#toast span').tap(); assert.equal(await box.count(), 0); assert.ok(await isOpen(), 'das Fenster bleibt offen');
});

test('Antippen schließt auch den Hinweis unter dem Eingabefeld', async t => {
  const { page } = await open(t); await page.click('form[data-form=add] button[aria-label=Hinzufügen]'); assert.ok(await page.isVisible('#say'));
  await page.tap('#say'); assert.equal(await page.isVisible('#say'), false);
});
