import test from 'node:test';
import { open, assert, wait } from './helper.js';

const recipe = { '@type': 'Recipe', name: 'Tomatensuppe', recipeYield: '3 Portionen', recipeIngredient: ['1 kg Tomaten', '2 kleine Zwiebel(n)', 'Salz und Pfeffer'], recipeInstructions: [{ '@type': 'HowToStep', text: 'Schneiden.' }, { '@type': 'HowToStep', text: 'Kochen.' }] };
const html = data => `<html><head><script type="application/ld+json">${JSON.stringify(data)}</script></head></html>`;

test('Rezept eintragen, auf die Liste setzen und wieder herunternehmen', async t => {
  const { page, tab, foot, state, names, toast } = await open(t, { demo: false });
  await tab('Rezepte'); await page.click('text=Rezept selbst eintragen');
  await page.fill('#r-name', 'Teig'); await page.fill('#r-portions', '2'); await page.fill('#r-text', '()'); await foot(); assert.match(await toast(), /mindestens eine Zutat/);
  await page.fill('#r-text', '200 g Mehl\n3 Eier\n1 Prise Salz'); await page.fill('#r-steps', '1. Rühren.\n2. Backen.'); await foot();
  assert.equal(await page.innerText('.sheet-foot'), '3 Zutaten auf die Liste');
  await page.click('.tick >> text=Salz'); await page.click('[aria-label="Mehr Portionen"]'); await page.click('[aria-label="Mehr Portionen"]'); await page.click('[aria-label="Weniger Portionen"]'); await page.click('[aria-label="Mehr Portionen"]');
  await page.click('[data-do=recipe-put]');
  let s = await state(); assert.deepEqual(s.items.map(i => [i.name, i.parts[0].n]), [['Mehl', 400], ['Eier', 6]]); assert.deepEqual(s.recipes[0].steps, ['Rühren.', 'Backen.']);
  await page.click('.card .open'); assert.equal(await page.locator('.tick[aria-checked=false]').count(), 1, 'Abwahl bleibt, solange es auf der Liste steht');
  await page.click('[data-do=ing-all]'); assert.ok(await page.isDisabled('[data-do=recipe-put]')); await page.click('[data-do=ing-all]'); await page.click('text=Übernehmen'); assert.equal((await names()).length, 3);
  await page.click('.card .open'); await page.click('text=Von der Liste'); assert.deepEqual(await names(), []);
  await page.click('[data-do=toast-undo]'); assert.equal((await names()).length, 3);
  await page.click('.card .icon'); assert.deepEqual(await names(), []);
  await page.click('.card .icon'); assert.equal(await toast(), 'Teig steht auf der Liste | Zutaten abwählen'); await page.click('[data-do=toast-undo]'); assert.equal(await page.locator('.tick').count(), 3); await page.click('[data-do=close]');
  await tab('Liste'); await page.click('[data-do=recipe-off]'); s = await state(); assert.deepEqual([s.items.length, Object.keys(s.onList).length], [0, 0]);
});

test('Rezept bearbeiten und löschen', async t => {
  const { page, tab, foot, state } = await open(t);
  await tab('Rezepte'); await page.click('.card .open >> nth=2'); await page.click('text=Rezept bearbeiten');
  await page.fill('#r-name', 'Pancakes'); await foot(); assert.ok((await state()).recipes.some(r => r.name === 'Pancakes' && r.steps.length === 3));
  await page.click('text=Rezept bearbeiten'); await page.click('text=Rezept löschen'); assert.equal((await state()).recipes.length, 2);
  await page.click('[data-do=toast-undo]'); assert.equal((await state()).recipes.length, 3);
});

test('Kochen: Auswahl, Schritte, Portionen, Fertig', async t => {
  const { page, tab, state } = await open(t);
  await tab('Kochen'); assert.equal(await page.locator('.dish').count(), 3); assert.match(await page.innerText('#app'), /Dafür kaufst du gerade ein[\s\S]*Rote Linsensuppe[\s\S]*Weitere Rezepte/);
  await page.click('.dish >> nth=0'); assert.equal(await page.innerText('.bar p'), 'Schritt 1 von 4');
  await page.click('.step >> nth=0'); await page.click('.step >> nth=1'); await page.click('.step >> nth=0'); assert.equal(await page.innerText('.bar p'), 'Schritt 1 von 4'); await page.click('.step >> nth=0'); assert.equal(await page.innerText('.bar p'), 'Schritt 3 von 4');
  await page.click('.needbox summary'); await page.click('[aria-label="Mehr Portionen"]'); assert.match(await page.innerText('.needs'), /315 g\s+Rote Linsen/); assert.match(await page.innerText('.notice'), /gelten für 4 Portionen/);
  await page.click('[aria-label="Weniger Portionen"]'); assert.equal(await page.locator('.notice').count(), 0);
  await tab('Liste'); await tab('Kochen'); assert.equal(await page.locator('.step.isdone').count(), 2);
  await page.reload(); await page.waitForSelector('nav'); await tab('Kochen'); assert.equal(await page.locator('.step.isdone').count(), 2);
  while (await page.locator('.step.now').count()) await page.click('.step.now');
  assert.match(await page.innerText('.cheer'), /Guten Appetit/); await page.click('text=Zur Rezeptauswahl'); assert.equal((await state()).cook, null);
  await page.click('.dish >> nth=1'); await tab('Kochen'); assert.equal(await page.locator('.dish').count(), 3);
});

test('Kochen: Rezept von dort aus hinzufügen und bearbeiten', async t => {
  const { page, tab, state, foot, isOpen } = await open(t); await tab('Kochen');
  await page.click('main [data-do=recipe-link]'); assert.ok(await page.isVisible('#link-text')); await page.click('#sheet [data-do=close]');
  await page.click('main [data-do=recipe-edit]'); await page.fill('#r-name', 'Rührei'); await page.fill('#r-text', '3 Eier'); await page.fill('#r-steps', 'Verrühren.\n\nBraten.'); await foot(); await page.click('text=Zubereitung ansehen');
  await page.click('.step >> nth=0');
  await page.click('main >> text=Rezept bearbeiten'); await page.fill('#r-name', 'Rührei mit Speck'); await foot();
  assert.equal(await isOpen(), false); assert.equal(await page.innerText('.bar h1'), 'Rührei mit Speck'); assert.equal(await page.locator('.step.isdone').count(), 1);
  await page.click('main >> text=Rezept bearbeiten'); await page.fill('#r-steps', 'Alles braten.'); await foot(); assert.equal(await page.locator('.step.isdone').count(), 0); assert.equal((await state()).recipes.length, 4);
});

test('Kochen ohne Rezepte und ohne Zubereitung', async t => {
  const { page, tab, foot } = await open(t, { state: { v: 1, recipes: [{ id: 'a', name: 'Leer', portions: 1, ings: [{ name: 'Mehl' }] }, { id: 'b', name: 'Mit Teilen', portions: 2, ings: [{ name: 'Mehl' }], steps: ['Teig:', 'Kneten.', 'Belag:', 'Streuen.'] }] } });
  await tab('Kochen'); await page.click('.dish >> nth=0'); assert.match(await page.innerText('.bar p'), /Noch ohne/); await page.click('text=Zubereitung ergänzen'); await page.fill('#r-steps', 'Essen.'); await foot(); assert.equal(await page.locator('.step').count(), 1);
  await page.click('[data-do=cook-close]'); await page.click('.dish >> nth=1'); assert.equal(await page.locator('.part').count(), 2); assert.equal(await page.innerText('.bar p'), 'Schritt 1 von 2');
  const empty = await open(t, { demo: false }); await empty.tab('Kochen'); assert.match(await empty.page.innerText('.empty'), /Noch kein Rezept/);
});

test('Link laden wie auf Android, samt Speichern und Quelle', async t => {
  const { page, tab, foot, state, calls } = await open(t, { native: true, clip: 'Lecker: http://www.beispiel.de/suppe?x=1', page: { status: 200, data: html(recipe) } });
  await tab('Rezepte'); await page.click('text=Rezept von Webseite laden'); await page.click('[data-do=clip]'); await page.waitForSelector('#r-name');
  const [[, o]] = await calls('http'); assert.equal(o.url, 'https://www.beispiel.de/suppe?x=1');
  assert.deepEqual([await page.inputValue('#r-name'), await page.inputValue('#r-portions'), await page.inputValue('#r-text'), await page.inputValue('#r-steps')], ['Tomatensuppe', '3', '1 kg Tomaten\n2 Zwiebeln\nSalz\nPfeffer', 'Schneiden.\n\nKochen.']);
  assert.match(await page.innerText('.notice'), /Geladen von beispiel\.de/); await foot();
  const r = (await state()).recipes.at(-1); assert.deepEqual([r.name, r.portions, r.ings.length, r.steps.length, r.url], ['Tomatensuppe', 3, 4, 2, 'https://www.beispiel.de/suppe?x=1']);
  const a = page.locator('#sheet a'); assert.deepEqual([await a.getAttribute('href'), await a.getAttribute('rel')], [r.url, 'noopener noreferrer']);
});

test('Link laden: jede Störung bekommt eine klare Meldung', async t => {
  const { page, tab } = await open(t, { native: true, page: { fail: true } });
  await tab('Rezepte'); await page.click('text=Rezept von Webseite laden');
  const go = async (link, answer) => { await page.evaluate(a => { window.pageAnswer = a; }, answer); await page.fill('#link-text', link); await page.click('#link-go'); await page.waitForSelector('#link-out .notice'); const text = await page.innerText('#link-out'); await page.evaluate(() => { document.querySelector('#link-out').innerHTML = ''; }); return text; };
  assert.match(await go('Suppe', null), /kein Link/);
  assert.match(await go('a.de/x', { fail: true }), /nicht erreichbar/);
  assert.match(await go('a.de/x', { status: 404, data: '' }), /kennt diese Adresse nicht/);
  assert.match(await go('a.de/x', { status: 403, data: '' }), /lässt sich von der App nicht laden/);
  assert.match(await go('a.de/x', { status: 200, data: { json: 1 } }), /kein Rezept/);
  await page.evaluate(() => { window.pageAnswer = { status: 200, data: '<p>nix' }; }); await page.click('#link-go'); await page.click('#link-out >> text=Selbst eintragen'); assert.equal(await page.innerText('#sheet-title'), 'Neues Rezept');
});

test('Langsame Antwort öffnet nichts mehr, wenn das Fenster zu ist', async t => {
  const { page, tab, isOpen } = await open(t, { native: true, page: { status: 200, data: html(recipe), wait: 400 } });
  await tab('Rezepte'); await page.click('text=Rezept von Webseite laden'); await page.fill('#link-text', 'a.de/x'); await page.click('#link-go'); assert.equal(await page.innerText('#link-go'), 'Lädt …');
  await page.click('[data-do=close]'); await wait(600); assert.equal(await isOpen(), false);
  await page.click('text=Rezept von Webseite laden'); await page.fill('#link-text', 'a.de/x'); await page.click('#link-go'); await page.click('[data-do=close]'); await page.click('text=Rezept von Webseite laden'); await wait(600); assert.equal(await page.innerText('#sheet-title'), 'Rezept von Webseite');
});

test('Vorschau im Browser bietet eine Beispielseite', async t => {
  const { page, tab, foot, state } = await open(t);
  await tab('Rezepte'); await page.click('text=Rezept von Webseite laden'); await page.fill('#link-text', 'chefkoch.de/rezepte/1'); await page.keyboard.press('Enter'); assert.match(await page.innerText('#link-out'), /chefkoch\.de/);
  await page.click('text=Mit einer Beispielseite'); await foot(); assert.equal((await state()).recipes.at(-1).ings.length, 9);
});

test('Unbekannte Zutat im Rezept einer Abteilung zuordnen', async t => {
  const ings = [{ name: 'Mehl', n: 200, u: 'g' }, { name: 'Zorbfix', n: 2, u: 'EL' }, { name: 'Quibbel' }];
  const { page, tab, state, toast, isOpen } = await open(t, { state: { v: 1, recipes: [{ id: 'a', name: 'Teig', portions: 2, ings }, { id: 'b', name: 'Brei', portions: 1, ings: [{ name: 'Zorbfix' }] }] } });
  const chips = page.locator('[data-do=ing-cat]'); const title = () => page.innerText('#sheet-title');
  await tab('Rezepte'); await page.click('.card .open >> nth=0'); assert.equal(await chips.count(), 2, 'Mehl kennt die App');
  await page.click('[aria-label="Mehr Portionen"]'); await page.click('.tick >> text=Mehl');
  await chips.first().click(); assert.equal(await title(), 'Wo gehört Zorbfix hin?'); await page.keyboard.press('Escape'); assert.equal(await title(), 'Teig');
  await chips.first().click(); await page.click('[data-do=close]'); assert.equal(await title(), 'Teig', 'Schließen führt zurück zum Rezept');
  await chips.first().click(); await page.click('.cat[data-arg=backen]'); assert.match(await title(), /Welches Bild passt zu Zorbfix/); await page.click('[data-do=close]');
  assert.equal(await title(), 'Teig'); assert.equal(await toast(), 'Zorbfix gehört jetzt zu Backzutaten | Rückgängig'); assert.equal(await chips.count(), 1);
  assert.equal(await page.innerText('.stepper b'), '3'); assert.equal(await page.locator('.tick[aria-checked=false]').count(), 1, 'Portionen und Häkchen bleiben');
  await page.click('[data-do=toast-undo]'); assert.equal(await chips.count(), 2); assert.deepEqual((await state()).learned, {});
  await chips.first().click(); await page.click('.cat[data-arg=backen]'); await page.click('.face[data-arg=topf]'); await page.click('#pic-ok');
  await chips.first().click(); await page.fill('#custom-name', 'Hobbyraum'); await page.click('#custom-add'); await page.click('[data-do=close]'); assert.equal(await chips.count(), 0);
  await page.click('[data-do=recipe-put]'); assert.equal(await isOpen(), false); const s = await state();
  assert.deepEqual(s.items.map(i => [i.name, i.cat]), [['Zorbfix', 'backen'], ['Quibbel', s.custom[0].id]]);
  await page.click('.card .open >> nth=1'); assert.equal(await chips.count(), 0, 'gilt auch im anderen Rezept');
});
