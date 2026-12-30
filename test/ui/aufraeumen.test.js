import test from 'node:test';
import { open, assert } from './helper.js';

const yes = page => page.click('[data-do=confirm-yes]');
const all = async (page, kind) => { await page.click(`[data-do=remove-all][data-arg=${kind}]`); };
const back = page => page.click('[data-do=step-back]');

for (const [name, kind, list, empty] of [['Liste', 'liste', 'items', /Was brauchst du/], ['Inventar', 'inventar', 'stock', /Was soll nie ausgehen/], ['Rezepte', 'rezepte', 'recipes', /Rezepte/], ['Märkte', 'maerkte', 'stores', /Lege deinen Markt an/]]) {
  test(`${name}: alles entfernen und mit dem Knopf zurückholen`, async t => {
    const e = await open(t); const { page } = e; await e.tab(name); const before = await e.state(); assert.ok(before[list].length);
    await all(page, kind); await page.click('#sheet .btn.line'); assert.equal((await e.state())[list].length, before[list].length, 'Abbrechen ändert nichts');
    await all(page, kind); await yes(page); assert.equal((await e.state())[list].length, 0); assert.match(await page.innerText('#app'), empty); assert.equal(await page.locator('[data-do=remove-all]').count(), 0);
    await e.tab('Historie'); await e.tab(name); await back(page);   // die Meldung ist da längst weg
    const s = await e.state(); for (const k of ['items', 'stock', 'recipes', 'stores', 'storeId', 'plan', 'onList']) assert.deepEqual(s[k], before[k], k);
    assert.match(await e.toast(), new RegExp(`^Rückgängig gemacht: .*${name}.* \\| Wiederholen$`.replace('Liste', 'Einkaufsliste')));
    await page.click('[data-do=toast-undo]'); assert.equal((await e.state())[list].length, 0); await back(page); assert.deepEqual((await e.state())[list], before[list]);
  });
}
test('Einzelnen Markt direkt auf der Karte löschen', async t => {
  const e = await open(t); const { page } = e; await e.tab('Märkte'); await page.click('[data-do=copy-market]'); await page.fill('#m-name', 'Zweitmarkt'); await page.press('#m-name', 'Enter'); await page.click('.bar [data-do=leave]'); const two = await e.state(); assert.equal(two.stores.length, 2);
  const gone = two.stores[1]; await page.click(`[data-do=market-delete][data-arg="${gone.id}"]`); assert.match(await page.innerText('.sheet-body'), /Zweitmarkt/); await yes(page);
  assert.deepEqual((await e.state()).stores.map(m => m.id), [two.stores[0].id]); assert.match(await e.toast(), /gelöscht \| Rückgängig/);
  await page.click('[data-do=toast-undo]'); assert.equal((await e.state()).stores.length, 2);
});
test('Mehrere Schritte zurück, die Meldung zählt nicht doppelt, Aussehen bleibt', async t => {
  const e = await open(t, { demo: false }); const { page } = e; assert.ok(await page.isHidden('#tools'));
  await e.add('Milch'); await e.add('Brot'); await e.add('Butter');
  await page.click('[aria-label="Butter entfernen"]'); if (/Rückgängig/.test(await e.toast())) await page.click('[data-do=toast-undo]'); else await back(page);
  await page.click('[data-do=step-forward]'); assert.deepEqual(await e.names(), ['Brot', 'Milch'], 'auch nach Rückgängig in der Meldung'); await back(page);
  assert.deepEqual(await e.names(), ['Brot', 'Butter', 'Milch']);
  await page.click('[data-do=looks]'); await page.click('.look >> nth=1'); if (await e.isOpen()) await page.click('#sheet [data-do=close]'); const { theme } = (await e.state()).opts;
  await back(page); assert.deepEqual(await e.names(), ['Brot', 'Milch']); await back(page); assert.deepEqual(await e.names(), ['Milch']); await back(page); assert.deepEqual(await e.names(), []);
  assert.equal((await e.state()).opts.theme, theme); assert.ok(await page.isDisabled('[data-do=step-back]'));
  const on = () => page.click('[data-do=step-forward]');
  await on(); await on(); assert.deepEqual(await e.names(), ['Brot', 'Milch']); assert.match(await e.toast(), /^Wiederholt: Einkaufsliste \| Rückgängig$/);
  await on(); assert.deepEqual(await e.names(), ['Brot', 'Butter', 'Milch']);
  await back(page); await e.add('Salz'); assert.ok(await page.isDisabled('[data-do=step-forward]'), 'nach einer neuen Änderung gibt es nichts zu wiederholen');
});
test('Markt einrichten zählt als ein Schritt', async t => {
  const e = await open(t); const { page } = e; await e.tab('Märkte'); const before = (await e.state()).stores; await page.click('text=Einrichten'); await page.click('[data-do=market-options]');
  await page.click('[data-do=mirror]'); await page.click('[data-do=market-options]'); await page.fill('#m-rename', 'Neu'); await page.press('#m-rename', 'Enter'); if (await e.isOpen()) await page.click('#sheet [data-do=close]');
  await page.click('.bar [data-do=leave]'); assert.equal((await e.state()).stores[0].name, 'Neu'); await back(page); assert.deepEqual((await e.state()).stores, before);
});
test('Nach dem Zurücksetzen gibt es nichts zurückzuholen', async t => {
  const e = await open(t); const { page } = e; await page.click('[data-do=settings]'); await page.click('[data-do=wipe]'); await yes(page); assert.ok(await page.isHidden('#tools'));
});
for (const [width, size] of [[320, 100], [360, 100], [360, 115], [384, 120], [412, 130]]) test(`Titel bleibt bei ${width} Punkten und ${size} % in einer Zeile`, async t => {
  const { page } = await open(t, { width, state: { v: 1, opts: { size } } }); await page.evaluate(() => document.fonts.ready);
  // Handy mit großer Systemschrift
  for (const css of ['', 'h1.fit{font-size:44px}']) {
    await page.evaluate(c => { const s = new CSSStyleSheet(); s.replaceSync(c); document.adoptedStyleSheets = [s]; window.dispatchEvent(new Event('resize')); }, css);
    const [lines, over] = await page.evaluate(() => { const h = document.querySelector('h1'); const r = document.createRange(); r.selectNodeContents(h); return [r.getClientRects().length, h.scrollWidth - h.clientWidth]; });
    assert.equal(lines, 1); assert.ok(over <= 0, `${over} Punkte zu breit`);
  }
});
