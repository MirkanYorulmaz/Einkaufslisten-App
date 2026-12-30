import test from 'node:test';
import { open, assert, wait } from './helper.js';

const tile = id => `[data-do=link-put][data-arg=${id}]`;
const chainOf = async ui => { const s = await ui.state(); return s.stores.find(m => m.id === s.storeId); };
const cats = async ui => (await chainOf(ui)).shelves.map(s => s.cats[0]);
/** Legt eine leere Kette an und tippt die Abteilungen der Reihe nach an */
const build = async (t, ids, options) => {
  const ui = await open(t, options); const { page } = ui;
  await ui.tab('Märkte'); await page.click('[data-do=new-market]'); await page.fill('#m-name', 'Markt am Eck'); await page.click('[data-arg=selbst]'); await ui.foot();
  for (const id of ids) await page.click(tile(id));
  return ui;
};
const grab = async (page, from, to, { drop = true } = {}) => {
  const [a, b] = await page.evaluate(ids => ids.map(i => { const r = document.querySelectorAll('.links [data-link]')[i].querySelector('.grab').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), [from, to]);
  await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(a[0], (a[1] + b[1]) / 2, { steps: 4 }); await page.mouse.move(b[0], b[1] + (to > from ? 4 : -4), { steps: 4 }); if (drop) await page.mouse.up();
};

test('Reihenfolge leer anlegen: antippen reicht, doppelt geht, Zurück nimmt den letzten Tipp weg', async t => {
  const ui = await build(t, ['obst', 'brot', 'wasser', 'milch', 'wasser'], { demo: false }); const { page } = ui;
  assert.deepEqual(await cats(ui), ['obst', 'brot', 'wasser', 'milch', 'wasser']); assert.match(await page.innerText(tile('wasser')), /Stelle 3 und 5/);
  await page.click(tile('tk')); await page.click('[data-do=link-back]'); assert.equal((await cats(ui)).length, 5);
  await page.fill('#custom-name', 'Unverpackt'); await page.click('#custom-add'); assert.equal(await page.innerText('#sheet-title'), 'Abteilung bearbeiten'); await page.click('[data-do=close]');
  assert.equal(await page.innerText('#sheet-title'), 'Was kommt als Nächstes?'); await page.click('.sheet-foot >> text=Fertig'); assert.match(await page.innerText('.links'), /Unverpackt/);
  const s = await ui.state(); assert.deepEqual([s.stores[0].kind, s.stores[0].name, s.stores[0].w], ['kette', 'Markt am Eck', undefined]);
  await page.reload(); await ui.tab('Märkte'); assert.match(await page.innerText('.shop'), /Reihenfolge, 6 Abteilungen/); assert.equal(await page.locator('.shop .map .seg').count(), 6);
});

test('Typische Reihenfolge, Wechsel zu Genau und zurück behält den Namen', async t => {
  const ui = await open(t); const { page } = ui; await ui.tab('Märkte'); await page.click('[data-do=new-market]'); await page.fill('#m-name', 'Edeka');
  assert.equal(await page.locator('[data-arg="typisch"].option').getAttribute('aria-pressed'), 'true'); assert.doesNotMatch(await page.innerText('.sheet-body'), /Großer Supermarkt|Wie Mein Supermarkt/);
  await page.click('.choice >> text=Genau'); assert.match(await page.innerText('.sheet-body'), /Discounter[^]*Wie Mein Supermarkt/); await page.click('.choice >> text=Reihenfolge'); assert.equal(await page.inputValue('#m-name'), 'Edeka');
  await ui.foot(); assert.equal(await page.locator('.links [data-link]').count(), 28); assert.equal(await page.locator('dialog[open]').count(), 0);
  await page.click('[data-do=market-options]'); assert.equal(await page.locator('[data-do=mirror]').count(), 0); await page.fill('#m-rename', 'Edeka Nord'); await page.click('[data-form=rename] .btn'); assert.equal(await page.innerText('.bar h1'), 'Edeka Nord');
  await page.click('[data-do=leave]'); await page.click('.shop.active [data-do=copy-market]'); assert.doesNotMatch(await page.innerText('.sheet-body'), /Regale/); await page.fill('#m-name', 'Edeka Süd'); await ui.foot(); assert.equal((await cats(ui)).length, 28);
  await page.click('[data-do=market-options]'); await page.click('[data-do=market-delete]'); assert.match(await page.innerText('dialog'), /Reihenfolge werden gelöscht/); await page.click('[data-do=confirm-yes]'); assert.equal((await ui.state()).stores.length, 2);
});

test('Am Griff ziehen, rückgängig und abbrechen', async t => {
  const ui = await build(t, ['obst', 'brot', 'milch', 'tk'], { demo: false }); const { page } = ui; await page.click('.sheet-foot >> text=Fertig');
  await grab(page, 0, 2); assert.deepEqual(await cats(ui), ['brot', 'milch', 'obst', 'tk']); await grab(page, 3, 0); assert.deepEqual(await cats(ui), ['tk', 'brot', 'milch', 'obst']);
  assert.deepEqual(await page.locator('.links .num').allInnerTexts(), ['1', '2', '3', '4']);
  await page.click('#undo'); assert.deepEqual(await cats(ui), ['brot', 'milch', 'obst', 'tk']); await page.click('#redo'); assert.deepEqual(await cats(ui), ['tk', 'brot', 'milch', 'obst']);
  await grab(page, 0, 2, { drop: false }); await page.evaluate(() => document.querySelector('.held').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true }))); await page.mouse.up();
  assert.deepEqual(await cats(ui), ['tk', 'brot', 'milch', 'obst']); assert.equal(await page.locator('.held').count(), 0); assert.match(await page.innerText('.links [data-link] >> nth=0'), /Tiefkühl/);
});

test('Beim Ziehen an den Rand rollt die lange Kette mit, auch bei großer Darstellung', async t => {
  const links = ['obst', 'gemuese', 'brot', 'milch', 'kaese', 'wurst', 'fleisch', 'fisch', 'eier', 'kuehl', 'tk', 'pasta', 'konserven', 'saucen', 'gewuerze', 'backen']; const state = { v: 1, opts: { size: 120 }, stores: [{ id: 'm1', kind: 'kette', name: 'Lang', shelves: links.map((c, i) => ({ id: `s${i}`, cats: [c] })) }], storeId: 'm1' };
  const ui = await open(t, { state }); const { page } = ui; await ui.tab('Märkte'); await page.click('[data-do=edit-market]');
  const b = await page.locator('.grab >> nth=1').boundingBox(); await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 20, 735, { steps: 5 });
  const off = await page.evaluate(() => { const r = document.querySelector('.held').getBoundingClientRect(); return Math.abs(r.top + r.height / 2 - 735); }); assert.ok(off < 40, `bleibt unter dem Finger, ${off}`);
  await page.waitForFunction(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2); const high = await page.evaluate(() => document.documentElement.scrollHeight); await wait(200); assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), high, 'die Seite wächst nicht weiter');
  await page.mouse.up(); assert.deepEqual(await cats(ui), [...links.filter(c => c !== 'gemuese'), 'gemuese']);
});

test('Glied antippen: verschieben, danach einfügen, entfernen', async t => {
  const ui = await build(t, ['obst', 'brot', 'milch'], { demo: false }); const { page } = ui; await page.click('.sheet-foot >> text=Fertig');
  await page.click('.link >> nth=0'); assert.ok(await page.isDisabled('[data-do=link-move][data-arg="-1"]')); await page.click('[data-do=link-move][data-arg="1"]'); assert.match(await page.innerText('.sheet-body [role=status]'), /Stelle 2 von 3/); assert.deepEqual(await cats(ui), ['brot', 'obst', 'milch']);
  await page.click('[data-do=link-after]'); assert.equal(await page.innerText('#sheet-title'), 'Was kommt nach Obst?'); assert.ok(await page.isDisabled('[data-do=link-back]')); await page.click(tile('eier')); await page.click(tile('tk')); assert.deepEqual(await cats(ui), ['brot', 'obst', 'eier', 'tk', 'milch']); await page.click('.sheet-foot >> text=Fertig');
  await page.click('.link >> nth=2'); await page.click('[data-do=link-drop]'); assert.deepEqual(await cats(ui), ['brot', 'obst', 'tk', 'milch']); assert.match(await ui.toast(), /Eier aus der Reihenfolge entfernt/); await page.click('[data-do=toast-undo]'); assert.equal((await cats(ui)).length, 5);
});

test('Doppelte Abteilung: kleiner Hinweis, Lebensmittel je Stelle, Einkauf in Kettenreihenfolge', async t => {
  const ui = await build(t, ['wasser', 'tk', 'obst', 'wasser', 'brot'], { demo: false }); const { page } = ui; await page.click('.sheet-foot >> text=Fertig');
  assert.match(await page.innerText('.link >> nth=0'), /1 von 2\s+Hier landet alles ohne feste Stelle/); assert.match(await page.innerText('.link >> nth=3'), /2 von 2\s+Noch nichts ausgewählt/);
  await page.click('.link >> nth=0'); assert.match(await page.innerText('.sheet-body'), /landet hier/); await page.click('[data-do=close]');
  await page.click('.link >> nth=3'); await page.fill('#article-find', 'Cola'); await page.click('[data-do=article-toggle][data-arg=cola]'); await page.click('.sheet-foot .btn'); assert.match(await page.innerText('.link >> nth=3'), /Cola/);
  await page.click('.link >> nth=0'); await page.fill('#article-find', 'Cola'); assert.match(await page.innerText('[data-do=article-toggle][data-arg=cola]'), /Stelle 4/); await page.click('[data-do=close]');
  await page.click('.panel [data-do=leave]'); await ui.tab('Liste'); await ui.add('Brot, Cola, Mineralwasser, Pizza, Bananen, Shampoo');
  assert.deepEqual((await page.locator('.dept h3').allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim()), ['Wasser & Softdrinks 1 von 2', 'Tiefkühl & Eis', 'Obst', 'Wasser & Softdrinks 2 von 2', 'Brot & Backwaren', 'Drogerie nicht in der Reihenfolge']);
  await page.click('[data-do=shop]'); assert.equal(await page.locator('.mini, .sizer').count(), 0); assert.match(await page.innerText('.hint'), /Wasser[^]*Mineralwasser[^]*Danach Tiefkühl/);
  await ui.tick('Bananen').click(); assert.match(await page.innerText('.hint'), /Wasser/, 'Übersprungenes bleibt vorn'); await ui.tick('Mineralwasser').click(); assert.match(await page.innerText('.hint'), /Tiefkühl/); await ui.tick('Bananen').click(); assert.match(await page.innerText('.walk'), /Obst/);
});

test('Platz eines Artikels aus der Liste heraus wählen', async t => {
  const ui = await build(t, ['obst', 'brot'], { demo: false }); const { page } = ui; await page.click('.sheet-foot >> text=Fertig'); await page.click('.panel [data-do=leave]'); await ui.tab('Liste'); await ui.add('Bananen, Shampoo');
  await ui.row('Shampoo').locator('.name').click(); assert.match(await page.innerText('[data-do=item-place]'), /Noch unbekannt/); await page.click('[data-do=item-place]'); await page.click('dialog [data-seg$="/brot"]'); assert.match(await ui.toast(), /Gemerkt für Markt am Eck/);
  await ui.row('Shampoo').locator('.name').click(); assert.match(await page.innerText('[data-do=item-place]'), /Stelle 2, Brot & Backwaren, von dir festgelegt/); await page.click('[data-do=item-place]'); assert.equal(await page.locator('dialog [data-seg][aria-pressed=true]').innerText(), '2. Brot & Backwaren'); await page.click('[data-do=place-reset]'); assert.deepEqual((await chainOf(ui)).places, {});
});

test('Reihenfolge teilen und wieder importieren', async t => {
  const ui = await build(t, ['wasser', 'obst', 'wasser'], { demo: false }); const { page } = ui; await page.click('.sheet-foot >> text=Fertig'); await page.click('.panel [data-do=leave]');
  await page.click('[data-do=share-market]'); const text = await page.inputValue('#backup'); await page.click('[data-do=close]'); await page.click('text=Markt importieren'); await page.fill('#load-text', text); assert.match(await page.innerText('#load-out'), /Reihenfolge, 3 Abteilungen/); await page.click('#load-run');
  const s = await ui.state(); assert.deepEqual(s.stores.map(m => [m.name, m.kind, m.shelves.length]), [['Markt am Eck', 'kette', 3], ['Markt am Eck (2)', 'kette', 3]]);
});

test('Abteilung über einen Artikel finden', async t => {
  const ui = await build(t, [], { demo: false }); const { page } = ui; const shown = () => page.locator('.cat:visible').evaluateAll(l => l.map(b => b.dataset.arg));
  for (const name of ['Mehl', 'zucker']) { await page.fill('#custom-name', name); assert.deepEqual(await shown(), ['backen']); }
  assert.equal(await page.innerText(`${tile('backen')} .why`), 'Zucker'); await page.click(tile('backen')); assert.deepEqual(await cats(ui), ['backen']);
  await page.fill('#custom-name', 'Backz'); assert.deepEqual(await shown(), ['backen']); assert.equal(await page.locator('.why').count(), 0);
  await page.fill('#custom-name', ''); assert.ok((await shown()).length > 20);
});
