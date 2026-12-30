import test from 'node:test';
import { open, assert } from './helper.js';

test('Selbst Angelegtes ansehen, löschen und zurückholen', async t => {
  const e = await open(t, { demo: false }); const { page } = e; await page.click('[data-do=settings]'); assert.ok(await page.isDisabled('dialog [data-do=mine]')); await page.click('[data-do=close]'); await e.tab('Inventar'); assert.ok(await page.isDisabled('#stock-mine')); assert.match(await page.innerText('#stock-mine'), /Noch nichts selbst angelegt/); await e.tab('Liste');
  await e.add('Zorbfix'); await page.click('[data-do=toast-undo]'); await page.fill('#custom-name', 'Hobbyraum'); await page.click('#custom-add'); await page.click('.face[data-arg=topf]'); await page.click('#pic-ok'); await e.add('Milch');
  await e.tab('Inventar'); await page.click('[data-do=mine]'); assert.match(await page.innerText('.mine >> nth=0'), /Zorbfix\s+Steht auf der Liste/); assert.equal(await page.locator('.mine li').count(), 2, 'Milch ist nicht selbst angelegt');
  await page.click('[aria-label="Zorbfix löschen"]'); let s = await e.state(); assert.deepEqual([s.items.map(i => i.name), Object.keys(s.icons), Object.keys(s.learned)], [['Milch'], [], []]); await page.click('[data-do=toast-undo]'); assert.equal(await page.locator('.mine li').count(), 2); assert.deepEqual(await e.names(), ['Milch', 'Zorbfix']);
  await page.click('[aria-label="Hobbyraum löschen"]'); s = await e.state(); assert.equal(s.custom.length, 0); assert.equal(s.items.find(i => i.name === 'Zorbfix').cat, null); await e.foot(); assert.match(await page.innerText('main'), /^Selbst Angelegtes verwalten/, 'steht ganz oben'); await page.fill('#stock-entry', 'Milch'); assert.ok(!(await page.isVisible('#stock-mine'))); await page.fill('#stock-entry', ''); assert.ok(await page.isVisible('#stock-mine'));
});
test('Aus dem Inventar Entferntes lässt sich noch ganz vergessen', async t => {
  const e = await open(t, { demo: false }); const { page } = e; await e.tab('Inventar'); await page.fill('#stock-entry', 'Hallo'); await page.press('#stock-entry', 'Enter'); await page.click('.cat[data-arg=brot]'); await page.click('[data-do=close]');
  await page.click('[aria-label="Hallo bearbeiten"]'); await page.click('[data-do=stock-remove]'); await page.click('[data-do=mine]'); assert.match(await page.innerText('.mine'), /Hallo\s+Steht nirgends mehr/); await page.click('[aria-label="Hallo löschen"]'); assert.match(await page.innerText('.sheet-body'), /noch nichts Eigenes/); await e.foot(); assert.ok(await page.isDisabled('#stock-mine'));
  await page.fill('#stock-entry', 'Hallo'); assert.match(await page.innerText('#stock-new'), /Abteilung wählen/);
});
test('Eigene Abteilung in der Verwaltung bearbeiten', async t => {
  const e = await open(t, { state: { v: 1, opts: { free: true }, custom: [{ id: 'x1', name: 'Hobby', group: 'quatsch', icon: '"><b>' }], items: [{ name: 'Zorbfix', cat: 'x1' }] } }); const { page } = e;
  await page.click('[data-do=settings]'); await page.click('dialog [data-do=mine]'); await page.click('[aria-label="Hobby bearbeiten"]'); await page.fill('#cat-name', 'Werkstatt'); await page.click('[aria-label=Orange]'); await e.foot();
  assert.equal(await page.innerText('#sheet-title'), 'Selbst Angelegtes'); assert.match(await page.innerText('.sheet-body'), /Werkstatt/); const [c] = (await e.state()).custom; assert.deepEqual([c.id, c.name, c.group, c.icon], ['x1', 'Werkstatt', 'brot', 'b'], 'Unbekanntes wird entschärft und zeigt das allgemeine Zeichen');
  await e.foot(); assert.match(await page.innerText('#items'), /Werkstatt\s+Zorbfix/);
});
