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
