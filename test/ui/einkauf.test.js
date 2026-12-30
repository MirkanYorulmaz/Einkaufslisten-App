import test from 'node:test';
import { open, assert, wait } from './helper.js';

const begin = async (t, options) => { const ui = await open(t, options); await ui.page.click('text=Einkauf starten'); return ui; };

test('Abhaken in Laufreihenfolge bis zur Kasse', async t => {
  const { page, state } = await begin(t); const order = [];
  while (await page.locator('.next .tick[aria-checked=false]').count()) { const x = page.locator('.next .tick[aria-checked=false]').first(); order.push(await x.locator('b').innerText()); await x.evaluate(el => el.click()); }
  assert.equal(order.length, 16); assert.ok(order.indexOf('Bananen') < order.indexOf('Fladenbrot') && order.indexOf('Milch') < order.indexOf('Tiefkühlpizza'));
  assert.match(await page.innerText('.hint'), /Zur Kasse/); await page.click('.finish .btn'); await page.click('text=Nein danke'); const s = await state(); assert.deepEqual([s.items.length, s.trip, Object.keys(s.onList).length], [0, false, 0]);
  await page.click('[data-do=toast-undo]'); assert.equal((await state()).items.length, 16);
});

test('Abgehaktes bleibt an seinem Platz und lässt sich zurückholen', async t => {
  const { page, tick, state } = await begin(t); const y = async n => (await tick(n).boundingBox()).y; const before = [await y('Bananen'), await y('Zitrone')];
  for (const n of ['Bananen', 'Zitrone']) await tick(n).evaluate(el => el.click()); assert.deepEqual([await y('Bananen'), await y('Zitrone')], before);
  assert.deepEqual(await page.locator('.num').allInnerTexts().then(a => a.slice(0, 3)), ['', '2', '3'], 'Nummern laufen weiter');
  await tick('Zitrone').evaluate(el => el.click()); assert.equal((await state()).items.filter(i => i.done).length, 1); assert.match(await page.innerText('.hint'), /Obst/);
  await tick('Zitrone').evaluate(el => el.click()); await wait(1100); assert.ok(await page.evaluate(() => window.scrollY) > 0, 'nächster Halt rückt nach');
});

test('Fortsetzen, Beenden, Neustart', async t => {
  const { page, tick, state } = await begin(t); await tick('Bananen').click(); await page.click('[data-do=leave]');
  assert.match(await page.innerText('#start'), /Einkauf läuft, 1 von 16/); await page.click('summary'); assert.match(await page.innerText('details'), /Bananen/);
  await page.reload(); await page.waitForSelector('#start b'); await page.click('text=Fortsetzen'); assert.equal(await page.innerText('.bar p'), '1 von 16 im Wagen');
  await page.click('.end'); await page.click('text=Nein danke'); assert.match(await page.innerText('#toast'), /15 Artikel bleiben/); assert.equal((await state()).items.length, 15); assert.match(await page.innerText('#start'), /Einkauf starten/);
  await page.click('text=Einkauf starten'); await page.click('[data-do=leave]'); await page.click('text=Beenden'); await page.click('text=Nein danke'); assert.equal((await state()).trip, false);
});

test('Unterwegs hinzufügen, umplanen, Platz zeigen', async t => {
  const { page, tick, state, toast } = await begin(t); await tick('Bananen').click();
  await page.click('[data-do=more]'); await page.fill('#more-text', 'Butter, Zorbfix'); await page.click('text=Dazu'); assert.equal(await toast(), 'Butter, Zorbfix eingeplant'); assert.match(await page.innerText('.walk'), /Platz unbekannt/);
  await page.click('[aria-label="Zorbfix bearbeiten"]'); await page.click('[data-do=item-place]'); await page.click('.pick [data-seg$="/haushalt"]'); assert.doesNotMatch(await page.innerText('.walk'), /Platz unbekannt/); assert.ok((await state()).stores[0].places.zorbfix);
});

test('Plan groß, klein und als eigenes Fenster', async t => {
  const { page, state } = await begin(t); assert.equal(await page.locator('.guide.big').count(), 1); assert.match(await page.innerText('.guide'), /Obst/);
  await page.click('.mini'); assert.match(await page.innerText('#sheet-title'), /Weg durch/); assert.equal(await page.locator('#sheet .way.now').count(), 1); await page.click('[data-do=close]');
  await page.click('.sizer'); assert.equal(await page.locator('.guide.big').count(), 0); assert.match(await page.innerText('.guide'), /Danach/); assert.equal((await state()).opts.bigMap, false); await page.click('.sizer');
});

test('Tiefkühl zuletzt wirkt auf die Reihenfolge', async t => {
  const { page } = await open(t); await page.click('[data-do=settings]'); await page.click('[data-do=frozen]'); await page.click('[data-do=close]'); await page.click('text=Einkauf starten');
  const titles = await page.locator('.walk h3').allInnerTexts(); assert.equal(titles.at(-2), 'Tiefkühl & Eis'); assert.equal(titles.at(-1), 'Kasse');
});

test('Nur Unbekanntes auf der Liste, Marktwechsel mitten im Einkauf', async t => {
  const store = (id, w) => ({ id, name: `Markt ${id}`, w, h: w, entry: { x: 0, y: w - 1 }, exit: { x: w - 1, y: w - 1 }, shelves: [{ id: `${id}s`, x: 2, y: 2, w: 2, h: 2, cats: ['obst'] }] });
  const { page } = await begin(t, { state: { v: 1, storeId: 'a', stores: [store('a', 40), store('b', 8)], items: [{ id: '1', name: 'Zorbfix' }, { id: '2', name: 'Apfel', cat: 'obst' }] } });
  await page.click('.next .tick'); assert.match(await page.innerText('.hint'), /Platz unbekannt/); await page.click('[data-do=leave]');
  await page.click('[data-do=choose-market]'); await page.click('.option >> nth=1'); await page.click('text=Fortsetzen'); assert.match(await page.innerText('.past'), /Ohne festen Platz/); await page.click('.next .tick'); assert.match(await page.innerText('.hint'), /Zur Kasse/);
});

test('Einziger Markt mitten im Einkauf gelöscht: Der Einkauf lässt sich trotzdem beenden', async t => {
  const { page, tick, state, toast, tab } = await begin(t); await tick('Bananen').click(); await page.click('[data-do=leave]');
  await tab('Märkte'); await page.click('text=Einrichten'); await page.click('[data-do=market-options]'); await page.click('text=Markt löschen'); await page.click('[data-do=confirm-yes]');
  assert.equal((await state()).stores.length, 0); await tab('Liste'); assert.match(await page.innerText('#start'), /Ohne Markt\s+Einkauf läuft, 1 von 16 im Wagen/);
  await page.click('text=Fortsetzen'); assert.equal(await page.innerText('.bar p'), '1 von 16 im Wagen'); await page.click('[data-do=leave]');
  await page.click('text=Beenden'); await page.click('text=Übernehmen >> nth=-1'); assert.match(await toast(), /In der Historie gespeichert, 15 Artikel bleiben/);
  const s = await state(); assert.equal(s.trip, false); assert.equal(s.items.length, 15); assert.deepEqual([s.trips.at(-1).market, s.trips.at(-1).items.length], ['', 1]); assert.match(await page.innerText('#start'), /Markt wählen\s+Einkauf starten/);
  await tab('Historie'); assert.match(await page.innerText('#app'), /Ohne Markt/);
});

test('Ohne Markt einkaufen: nach Abteilung, ohne Weg und Reihenfolge', async t => {
  const { page, tick, state, add } = await open(t, { demo: false }); await add('Milch, Bananen, Zorbfix'); await page.click('[data-do=choose-market]'); await page.click('.option >> text=Ohne Markt'); await page.reload(); await page.click('text=Einkauf starten');
  assert.equal(await page.innerText('.bar h1'), 'Ohne Markt'); assert.equal(await page.locator('.guide, .num').count(), 0); assert.equal(await page.locator('.walk h3').count(), 3);
  const y = async () => (await tick('Milch').boundingBox()).y; const before = await y(); await tick('Bananen').click(); assert.equal(await y(), before, 'nichts springt');
  await page.reload(); await page.click('text=Fortsetzen'); assert.equal(await page.innerText('.bar p'), '1 von 3 im Wagen');
  await tick('Bananen').click(); assert.equal((await state()).items.filter(i => i.done).length, 0);
  for (const n of ['Bananen', 'Milch', 'Zorbfix']) await tick(n).click();
  await page.click('.finish:not(.calm) .btn'); await page.click('text=Nein danke'); assert.equal((await state()).items.length, 0);
});

test('„Ohne Markt“ lässt sich trotz angelegter Märkte wählen und bleibt gewählt', async t => {
  const { page, tick, state } = await begin(t); await tick('Bananen').click(); await page.click('[data-do=leave]');
  await page.click('[data-do=choose-market]'); await page.click('.option >> text=Ohne Markt'); assert.equal((await state()).storeId, null); await page.reload();
  assert.match(await page.innerText('#start'), /Ohne Markt/); assert.match(await page.innerText('#count'), /nach Abteilung/);
  await page.click('text=Fortsetzen'); assert.equal(await page.locator('.guide').count(), 0); assert.equal(await page.locator('.isdone').count(), 1); await tick('Milch').click(); await page.click('[data-do=leave]');
  await page.click('[data-do=choose-market]'); await page.click('.option >> nth=0'); await page.click('text=Fortsetzen'); assert.equal(await page.locator('.guide').count(), 1); assert.equal(await page.innerText('.bar p'), '2 von 16 im Wagen');
});

test('Typische Reihenfolge direkt wählen, ohne einen Markt einzurichten', async t => {
  const { page, state, add } = await open(t, { demo: false }); await add('Milch, Shampoo, Windeln'); await page.click('[data-do=choose-market]');
  assert.equal(await page.locator('[data-do=use-default]').count(), 4); await page.click('[data-arg=kette-drogerie]');
  const s = await state(); assert.deepEqual([s.stores.length, s.stores[0].name, s.storeId], [1, 'Drogerie', s.stores[0].id]);
  await page.click('[data-do=choose-market]'); assert.equal(await page.locator('[data-do=use-default]').count(), 3, 'Gewähltes steht nur noch oben'); await page.click('[data-do=close]');
  await page.click('text=Einkauf starten'); assert.deepEqual(await page.locator('.walk h3').allInnerTexts(), ['Drogerie', 'Baby', 'Milch & Joghurt', 'Kasse']);
});

test('Voreingestellt ist die Reihenfolge für den Supermarkt', async t => {
  const { page, state, add } = await open(t, { demo: false }); await add('Pizza, Milch, Bananen'); assert.match(await page.innerText('#start'), /Supermarkt/); assert.equal((await state()).stores.length, 0);
  await page.click('[data-do=choose-market]'); assert.equal(await page.getAttribute('[data-arg=typisch]', 'aria-pressed'), 'true'); assert.equal(await page.locator('.option[aria-pressed=true]').count(), 1); await page.click('[data-do=close]');
  await page.click('text=Einkauf starten'); assert.deepEqual(await page.locator('.walk h3').allInnerTexts(), ['Obst', 'Milch & Joghurt', 'Tiefkühl & Eis', 'Kasse']);
  const s = await state(); assert.deepEqual([s.stores.length, s.stores[0].name, s.storeId], [1, 'Supermarkt', s.stores[0].id]);
});
