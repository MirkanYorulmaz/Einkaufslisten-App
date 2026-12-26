import test from 'node:test';
import { open, assert } from './helper.js';

test('Selbst Angelegtes ansehen, löschen und zurückholen', async t => {
  const e = await open(t, { demo: false }); const { page } = e; await page.click('[data-do=settings]'); await page.click('[data-do=mine]'); assert.match(await page.innerText('.sheet-body'), /noch nichts Eigenes/); await e.foot();
  await e.add('Zorbfix'); await page.click('[data-do=toast-undo]'); await page.fill('#custom-name', 'Hobbyraum'); await page.click('#custom-add'); await page.click('.pick[data-arg=topf]'); await e.add('Milch');
  await e.tab('Inventar'); await page.click('[data-do=mine]'); assert.match(await page.innerText('.mine >> nth=0'), /Zorbfix\s+Steht auf der Liste/); assert.equal(await page.locator('.mine li').count(), 2, 'Milch ist nicht selbst angelegt');
  await page.click('[aria-label="Zorbfix löschen"]'); let s = await e.state(); assert.deepEqual([s.items.map(i => i.name), Object.keys(s.icons), Object.keys(s.learned)], [['Milch'], [], []]); await page.click('[data-do=toast-undo]'); assert.equal(await page.locator('.mine li').count(), 2); assert.deepEqual(await e.names(), ['Milch', 'Zorbfix']);
  await page.click('[aria-label="Hobbyraum löschen"]'); s = await e.state(); assert.equal(s.custom.length, 0); assert.equal(s.items.find(i => i.name === 'Zorbfix').cat, null); await e.foot(); assert.match(await page.innerText('main'), /Selbst Angelegtes verwalten/);
});
