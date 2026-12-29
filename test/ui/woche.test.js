import test from 'node:test';
import { open, assert } from './helper.js';

const enter = async (t, o) => { const e = await open(t, o); const { page } = e; const go = async () => { await e.tab('Rezepte'); await page.click('.seg2 >> text=Wochenplan'); }; await go();
  return { ...e, go, day: n => page.locator('.week li').nth(n), plus: n => page.click(`.week li >> nth=${n} >> [data-do=meal-add]`), plan: async () => (await e.state()).plan }; };

test('Gericht planen: Zutaten landen auf der Liste, einzelne abwählbar', async t => {
  const e = await enter(t); const { page } = e; assert.equal(await page.locator('.week li').count(), 7); assert.match(await e.day(0).innerText(), /Heute/); assert.match(await e.day(0).innerText(), /Noch nichts geplant/);
  await e.plus(2); await page.fill('#meal-text', 'pfann'); assert.equal(await page.locator('#meal-list .option:visible').count(), 1); await page.click('#meal-list .option:visible');
  assert.equal(await e.toast(), 'Pfannkuchen geplant | Zutaten abwählen'); assert.match(await e.day(2).innerText(), /Pfannkuchen\s+2 Portionen, auf der Liste/); assert.ok((await e.names()).includes('Mehl'));
  await page.click('[data-do=toast-undo]'); await page.click('[data-do=ing-home]'); await page.click('[aria-label="Mehr Portionen"]'); await page.click('[data-do=meal-put]'); assert.match(await e.toast(), /Zutaten für Pfannkuchen stehen/); assert.ok(!(await e.names()).includes('Mehl')); assert.equal((await e.plan())[0].n, 3);
  await page.click('.meal'); await page.click('[data-do=ing-all]'); if (await page.locator('.tick[aria-checked=true]').count()) await page.click('[data-do=ing-all]'); await page.click('[data-do=meal-put]'); assert.match(await e.toast(), /ist alles da/); assert.match(await e.day(2).innerText(), /alles da/);
});
test('Von der Liste nehmen, wieder aufsetzen, aus dem Plan nehmen', async t => {
  const e = await enter(t); const { page } = e; await e.plus(1); await page.click('#meal-list >> text=Pfannkuchen'); await e.tab('Liste'); assert.match(await page.innerText('[data-do=meal-off]'), /^\w\w: Pfannkuchen$/);
  await page.click('[data-do=meal-off]'); assert.ok(!(await e.names()).includes('Mehl')); await e.go(); assert.match(await e.day(1).innerText(), /nicht auf der Liste/);
  await page.click('.meal'); assert.equal(await page.innerText('.sheet-foot [data-do=meal-put]'), '5 Zutaten auf die Liste'); await page.click('[data-do=meal-put]'); assert.ok((await e.names()).includes('Mehl'));
  await page.click('.meal'); await page.click('[data-do=meal-drop]'); assert.equal((await e.plan()).length, 0); assert.ok(!(await e.names()).includes('Mehl')); await page.click('[data-do=toast-undo]'); assert.equal((await e.plan()).length, 1); assert.ok((await e.names()).includes('Mehl'));
});
test('Freie Einträge, Tag ändern, blättern', async t => {
  const e = await enter(t); const { page } = e; await e.plus(0); assert.ok(await page.isDisabled('#meal-go')); await page.fill('#meal-text', 'Essen gehen'); await page.press('#meal-text', 'Enter'); assert.equal(await e.toast(), 'Essen gehen heute geplant');
  await page.click('.meal'); await page.click('[data-do=meal-move]'); assert.equal(await page.locator('.option[aria-pressed=true]').count(), 1); await page.click('[data-do=meal-to] >> nth=1'); assert.match(await e.toast(), /Essen gehen gibt es morgen/); assert.match(await e.day(1).innerText(), /Essen gehen/);
  await page.click('[data-do=week-move][data-arg="7"]'); assert.equal(await page.locator('.meal').count(), 0); assert.match(await page.innerText('.weeknav'), /\d+\.\d+\. bis \d+\.\d+\./); await page.click('[data-do=week-move][data-arg="0"]'); assert.equal(await page.locator('.meal').count(), 1);
  await page.click('[data-do=week-move][data-arg="-7"]'); assert.equal(await page.locator('.week .gone').count(), 7); await e.tab('Rezepte'); assert.equal(await page.innerText('h1'), 'Rezepte'); await e.go();
  await page.click('.meal'); await e.foot(); await page.click('.meal'); await page.click('[data-do=meal-drop]'); assert.equal((await e.plan()).length, 0);
  await e.plus(3); await page.fill('#meal-text', 'pfannkuchen'); await page.press('#meal-text', 'Enter'); assert.ok((await e.plan())[0].r, 'getippter Rezeptname nimmt das Rezept');
});
test('Vom Rezept aus planen und den Hinweis sehen', async t => {
  const e = await open(t); const { page } = e; await e.tab('Rezepte'); await page.click('.card .open >> text=Pfannkuchen'); await page.click('[data-do=meal-plan]'); assert.equal(await page.locator('[data-do=meal-to]').count(), 14); await page.click('[data-do=meal-to] >> nth=0');
  assert.match(await page.innerText('main'), /Geplant: Heute/); await e.tab('Kochen'); assert.match(await page.innerText('main'), /^Heute geplant\s+Pfannkuchen/);
  await e.go?.(); await e.tab('Rezepte'); await page.click('.seg2 >> text=Wochenplan'); await page.click('.meal'); await page.click('[aria-label="Mehr Portionen"]'); await page.click('[data-do=meal-put]'); await page.click('.meal'); await page.click('.sheet-body [data-do=cook]'); assert.match(await page.innerText('.needbox summary'), /3 Portionen/);
});
test('Nach dem Einkauf ist alles da und wird nicht doppelt gekauft', async t => {
  const e = await enter(t, { demo: true }); const { page } = e; await e.plus(1); await page.click('#meal-list >> text=Pfannkuchen'); await e.tab('Liste'); await page.click('[data-do=shop]');
  for (const n of ['Mehl', 'Eier', 'Salz', 'Butter', 'Milch']) await e.tick(n).click(); await page.click('.bar [data-do=finish]'); await page.click('text=Nein danke'); await e.go(); assert.match(await e.day(1).innerText(), /alles da/);
  await page.click('.meal'); assert.match(await page.innerText('.sheet-body'), /0 von 5/); await page.click('[data-do=meal-put]'); assert.ok(!(await e.names()).includes('Mehl'));
});
test('Ohne Rezepte und auf schmalem Bildschirm', async t => {
  const e = await enter(t, { demo: false, width: 320 }); const { page } = e; await e.plus(4); assert.match(await page.innerText('.sheet-body'), /noch keine Rezepte/); await page.fill('#meal-text', 'Donaudampfschifffahrtsgesellschaftsessen mit Beilage'); await page.click('#meal-go');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await e.plus(4); await page.click('[data-do=recipe-link]'); assert.match(await page.innerText('.sheet-head'), /Rezept von Webseite/);
});
