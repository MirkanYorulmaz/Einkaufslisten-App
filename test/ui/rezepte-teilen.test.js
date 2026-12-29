import test from 'node:test';
import { open, assert } from './helper.js';

const rec = (id, name, ings, steps = ['Kochen.'], portions = 2) => ({ id, name, portions, ings: ings.map(([n, u, x]) => ({ name: x, n, u, skip: false })), steps, url: '' });
const THEIRS = { v: 1, recipes: [rec('r1', 'Suppe', [[2, '', 'Möhren']]), rec('r2', 'Salat', [[1, '', 'Gurke']], []), rec('r3', 'Brot', [[500, 'g', 'Mehl']]), rec('r4', 'Reis', [[200, 'g', 'Reis']])] };
const MINE = { v: 1, recipes: [rec('m1', 'Suppe', [[5, '', 'Möhren']]), rec('m2', 'Reis', [[200, 'g', 'Reis']]), rec('m3', 'Salat', [[3, '', 'Gurken']])] };
const sent = page => page.evaluate(() => window.calls.filter(c => c[0] === 'send').at(-1)[1]);

test('Ein Rezept oder alle als Datei senden', async t => {
  const { page, tab, foot, calls, toast } = await open(t, { native: true, state: THEIRS }); await tab('Rezepte');
  await page.click('.card .open >> nth=0'); await page.click('text=Rezept teilen'); assert.match(await page.innerText('#sheet'), /übernimmt „Suppe“/); await foot(); const one = await sent(page); assert.equal(one.name, 'Laufliste-Rezept-Suppe.json'); assert.match(JSON.parse(one.text).inhalt, /2 Möhren[\s\S]*Kochen\.[\s\S]*LL3:/);
  await page.click('[data-do=save-file]'); assert.equal((await calls('save')).length, 1); assert.match(await toast(), /gespeichert/); await page.click('#sheet [data-do=close]');
  await page.click('text=Alle Rezepte teilen'); assert.match(await page.innerText('#sheet'), /die 4 Rezepte oder einzelne/); await foot(); assert.match((await sent(page)).name, /^Laufliste-Rezepte-/);
});

test('Datei antippen: auswählen, Doppeltes entscheiden, zurücknehmen und wiederholen', async t => {
  const a = await open(t, { native: true, state: THEIRS }); await a.tab('Rezepte'); await a.page.click('text=Alle Rezepte teilen'); await a.foot(); const { text } = await sent(a.page);
  const { page, state, toast, isOpen } = await open(t, { native: true, state: MINE, width: 320 }); await page.evaluate(x => window.openFile({ text: x }), text); await page.waitForSelector('.twins'); const names = async () => (await state()).recipes.map(r => `${r.name}:${r.ings[0].n}`); const how = (i, k) => page.click(`[data-do=gift-how][data-arg="${i}:${k}"]`);
  assert.match(await page.innerText('#sheet'), /Schon genau so vorhanden: Reis/); assert.equal(await page.innerText('.sheet-foot .btn:last-child'), '1 übernehmen'); assert.equal(await page.locator('[data-do=gift-how][aria-pressed=true]:has-text("Meins behalten")').count(), 2); assert.ok(await page.evaluate(() => { const s = document.querySelector('#sheet'); return s.scrollWidth <= s.clientWidth; }));
  await page.click('[data-do=gift-recipe]'); await page.click('text=Nichts übernehmen'); assert.equal(await isOpen(), false);
  await page.evaluate(x => window.openFile({ text: x }), text); await page.click('text=Alle ersetzen'); await page.click('text=Alle meine behalten'); await how(0, 'ersetzen'); await how(1, 'ersetzen'); await how(1, ''); await how(1, 'beide'); await page.click('[data-do=gift-recipes-run]');
  assert.match(await toast(), /^3 Rezepte übernommen/); assert.deepEqual(await names(), ['Suppe:2', 'Reis:200', 'Salat:3', 'Salat (2):1', 'Brot:500']); assert.equal((await state()).recipes[0].id, 'm1'); assert.equal(await page.innerText('h1'), 'Rezepte'); assert.match(await page.innerText('.last'), /Letzter Import\s+3 Rezepte, Heute/);
  await page.locator('.card', { has: page.locator('b:text-is("Brot")') }).locator('[data-do=recipe-toggle]').click(); await page.reload(); await page.waitForSelector('h1'); await page.click('nav >> text=Rezepte'); const turn = () => page.locator('[data-do=import-turn]').evaluate(b => b.click());
  await turn(); assert.match(await toast(), /1 Rezept hast du inzwischen geändert oder eingeplant/); assert.deepEqual(await names(), ['Suppe:5', 'Reis:200', 'Salat:3', 'Brot:500']); await turn(); assert.match(await toast(), /wiederholt/); assert.equal((await names()).length, 5);
});

test('Import als Text, falscher Text, ein einzelnes Rezept und alle abwählen', async t => {
  const a = await open(t, { state: THEIRS }); await a.tab('Rezepte'); await a.page.click('text=Alle Rezepte teilen'); const all = await a.page.inputValue('#backup'); await a.page.click('#sheet [data-do=close]'); await a.page.click('.card .open >> nth=2'); await a.page.click('text=Rezept teilen'); const one = await a.page.inputValue('#backup');
  const { page, tab, toast, state } = await open(t, { demo: false }); await tab('Rezepte'); const start = () => page.click('text=Rezepte importieren'); await start();
  await page.fill('#load-text', 'Suppe'); assert.match(await page.innerText('#load-out'), /Rezept von Webseite laden/); await page.fill('#load-text', all.slice(0, -9)); assert.match(await page.innerText('#load-out'), /unvollständig/);
  await page.fill('#load-text', one); assert.equal(await page.innerText('#sheet-title'), 'Rezept importieren'); await page.click('[data-do=gift-recipes-run]'); assert.match(await toast(), /^Brot übernommen/); await page.click('[data-do=toast-undo]'); assert.equal((await state()).recipes.length, 0);
  await start(); await page.fill('#load-text', all); await page.click('text=Alle abwählen'); assert.ok(await page.isVisible('text=Nichts übernehmen')); await page.click('text=Alle auswählen'); await page.click('[data-do=gift-recipe] >> nth=0'); await page.click('[data-do=gift-recipes-run]'); assert.equal((await state()).recipes.length, 3);
  await page.click('#toast button'); await tab('Liste'); await page.click('[data-do=transfer]'); await page.click('[data-do=load-list]'); await page.fill('#load-text', one); assert.equal(await page.innerText('#sheet-title'), 'Rezept importieren');
});

test('Sehr viele Rezepte passen nicht in eine Datei', async t => {
  const big = { v: 1, recipes: Array.from({ length: 300 }, (_, i) => rec(`r${i}`, `Gericht ${i}`, [[1, '', 'Ei']], Array(4).fill('x'.repeat(1500)))) };
  const { page, tab } = await open(t, { native: true, state: big }); await tab('Rezepte'); await page.click('text=Alle Rezepte teilen'); assert.match(await page.innerText('#sheet'), /zu viele Rezepte/); assert.equal(await page.locator('[data-do=send-file]').count(), 0);
});
