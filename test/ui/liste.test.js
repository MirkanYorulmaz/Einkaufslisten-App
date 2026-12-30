import test from 'node:test';
import { open, assert, wait, KEY } from './helper.js';

test('Erster Start: leer, Beispiel lässt sich laden', async t => {
  const { page, names } = await open(t, { demo: false });
  assert.match(await page.innerText('#items'), /Was brauchst du/);
  assert.ok(await page.isDisabled('[data-do=shop]'));
  await page.click('text=Beispiel ansehen'); assert.equal((await names()).length, 16);
});

test('Eintippen, Vorschläge und Zusammenzählen', async t => {
  const { page, add, state, row } = await open(t, { demo: false });
  await add('2 Milch, 500 g Mehl'); await add('Milch 3x'); await add('   ');
  const s = await state(); assert.deepEqual(s.items.map(i => i.name), ['Milch', 'Mehl']);
  assert.equal(await row('Milch').locator('.qty span').innerText(), '5');
  await page.fill('#entry', 'Brot, 2 zwie'); await page.click('.chip >> text=Zwiebeln');
  assert.deepEqual((await state()).items.slice(2).map(i => [i.name, i.parts[0].n]), [['Brot', null], ['Zwiebeln', 2]]);
  assert.match(await page.innerText('#count'), /4 Artikel, sortiert für Supermarkt/);
});

test('Mengen in der Liste: Plus, Minus, X und Rückgängig', async t => {
  const { page, row, toast, names, add } = await open(t);
  const q = n => row(n).locator('.qty span').innerText();
  await row('Milch').locator('[data-do=more-of]').click(); assert.equal(await q('Milch'), '3');
  await row('Milch').locator('[data-do=less]').click(); await row('Milch').locator('[data-do=less]').click(); assert.equal(await q('Milch'), '1');
  const before = (await names()).length;
  const box = await row('Milch').locator('[data-do=less]').boundingBox();
  for (let i = 0; i < 3; i++) await page.mouse.click(box.x + 20, box.y + 20);
  assert.equal((await names()).length, before - 1, 'schnelles Tippen entfernt nur einen Artikel');
  assert.equal(await toast(), 'Milch entfernt | Rückgängig');
  await page.click('[data-do=toast-undo]'); assert.equal(await q('Milch'), '1');
  await wait(650); await add('2 EL Butterschmalz'); const less = row('Butterschmalz').locator('[data-do=less]');
  assert.equal(await less.getAttribute('aria-label'), 'Butterschmalz weniger'); await less.click(); assert.equal(await q('Butterschmalz'), '1 EL');
  assert.equal(await less.getAttribute('aria-label'), 'Butterschmalz entfernen'); await less.click(); assert.ok(!(await names()).includes('Butterschmalz'), 'erst bei der kleinsten Menge weg');
});

test('Gedrückt halten zählt weiter und stoppt beim Entfernen', async t => {
  const { page, row, names } = await open(t);
  await row('Mineralwasser').scrollIntoViewIfNeeded(); const n = (await names()).length;
  const box = await row('Mineralwasser').locator('[data-do=less]').boundingBox();
  await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await wait(1800); await page.mouse.up();
  const now = await names(); assert.equal(now.length, n - 1); assert.ok(!now.includes('Mineralwasser'));
});

test('Rückgängig nimmt keine späteren Änderungen zurück', async t => {
  const { page, row, add, names } = await open(t);
  await row('Bananen').locator('[data-do=less]').click(); await wait(50);
  await add('Kiwis'); assert.equal(await page.locator('[data-do=toast-undo]').count(), 0);
  const now = await names(); assert.ok(now.includes('Kiwis') && !now.includes('Bananen'));
});

test('Artikel bearbeiten: Name, Menge, Abteilung, Platz', async t => {
  const { page, row, state, toast, foot, isOpen } = await open(t);
  await row('Kaffee').locator('.name').click();
  await page.fill('#amount0', 'viel'); await foot(); assert.match(await toast(), /als Zahl/); assert.ok(await isOpen());
  await page.click('[aria-label=Mehr]'); assert.equal(await page.inputValue('#amount0'), 'viel');
  await page.fill('#amount0', '2 Pck.'); await page.click('[aria-label=Mehr]'); assert.equal(await page.inputValue('#amount0'), '3 Pck.');
  await page.click('[aria-label=Weniger]'); await page.fill('#item-name', 'Espresso mild');
  await page.click('[data-do=item-cat]'); await page.click('.cat[data-arg=aktion]');
  await page.click('[data-do=item-place]'); await page.click('.pick [data-seg$="/brot"]');
  assert.match(await toast(), /Gemerkt für Mein Supermarkt: Espresso mild/);
  const s = await state(); const i = s.items.find(x => x.name === 'Espresso mild');
  assert.deepEqual([i.cat, i.parts[0].n, i.parts[0].u, s.learned[i.key]], ['aktion', 2, 'Pck.', 'aktion']); assert.match(s.stores[0].places[i.key], /\/brot$/);
  await row('Espresso mild').locator('.name').click(); assert.match(await page.innerText('.sheet-body'), /von dir festgelegt/);
  await page.click('[data-do=item-place]'); await page.click('[data-do=place-reset]'); assert.ok(!(await state()).stores[0].places[i.key]);
  await page.fill('#amount0', ''); await foot(); assert.equal((await state()).items.find(x => x.id === i.id).parts[0].n, null);
});

test('Kleinste Menge bleibt stehen, Entfernen aus dem Fenster', async t => {
  const { page, row, names } = await open(t);
  await row('Bananen').locator('.name').click(); await page.click('[aria-label=Weniger]'); assert.equal(await page.inputValue('#amount0'), '');
  await page.click('.sheet-foot .danger'); assert.ok(!(await names()).includes('Bananen'));
});

test('Umbenennen auf einen vorhandenen Namen legt zusammen', async t => {
  const { page, row, foot, names } = await open(t);
  const n = (await names()).length; await row('Naturjoghurt').locator('.name').click(); await page.fill('#item-name', 'Milch'); await foot();
  assert.equal((await names()).length, n - 1); assert.equal(await row('Milch').locator('.qty span').innerText(), '3');
});

test('Unbekanntes und Tippfehler bei der Schnelleingabe', async t => {
  const { page, add, toast, names, state, row } = await open(t);
  await add('Toma ten'); assert.equal(await toast(), '„Toma ten“ als Tomaten eingetragen | So lassen');
  await page.click('[data-do=toast-undo]'); assert.ok((await names()).includes('Toma ten'));
  await add('Spagetti, Brokoli'); assert.match(await toast(), /2 Schreibweisen/);
  await add('Quarzuhr'); assert.equal(await toast(), 'Quarzuhr kennt die App noch nicht | Zuordnen');
  await page.click('[data-do=toast-undo]'); assert.ok(await page.isDisabled('#custom-add'));
  await page.fill('#custom-name', 'getränkexyz'); assert.equal(await page.locator('.cat:visible').count(), 0);
  await page.fill('#custom-name', 'käse'); assert.equal(await page.innerText('#custom-add'), 'Auswählen');
  await page.fill('#custom-name', 'Bastelbedarf'); await page.click('#custom-add'); await page.click('[data-do=close]'); assert.match(await toast(), /gehört jetzt zu Bastelbedarf/);
  const s = await state(); assert.equal(s.custom[0].name, 'Bastelbedarf'); assert.equal(s.learned.quarzuhr, s.custom[0].id);
  await add('Zorbfix, Glitzerkram'); assert.match(await toast(), /2 Artikel kennt/);
  await add('Sahme'); await page.locator('#toast:empty').waitFor({ state: 'attached', timeout: 8000 });
  await row('Sahme').locator('[data-do=assign]').click(); await page.click('.catlist .chip >> text=Sahne'); assert.ok((await names()).includes('Sahne'));
  await page.locator('#toast:empty').waitFor({ state: 'attached', timeout: 8000 });
  await row('Zorbfix').locator('[data-do=assign]').click(); await page.click('.cat[data-arg=haushalt]'); assert.match(await page.innerText('.sheet-head'), /Welches Bild\s+passt zu Zorbfix/); await page.click('.face[data-arg=schwamm]'); await page.click('#pic-ok'); assert.match(await toast(), /gehört jetzt zu Haushalt/); assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('laufliste.v1')))).icons.zorbfix, 'schwamm');
});

test('Einfügen-Fenster: prüfen, zuordnen, neue Abteilung', async t => {
  const { page, state, toast, isOpen } = await open(t);
  await page.click('[data-do=paste]'); assert.ok(await page.isDisabled('#paste-add'));
  await page.fill('#paste-text', 'Obst:\nMil h\n2 Spagetti\nBroz\nZorbfix\nGlitzerkram\nButter');
  assert.equal(await page.innerText('#paste-add'), '6 Artikel hinzufügen');
  await page.click('[data-do=fix-name]'); await page.click('[data-do=fix-keep][data-arg="Spagetti"]');
  await page.click('[data-do=paste-pick][data-arg=Zorbfix]'); await page.click('.cat[data-arg=haushalt]');
  await page.click('[data-do=paste-pick][data-arg=Glitzerkram]'); await page.keyboard.press('Escape'); assert.ok(await isOpen()); assert.match(await page.inputValue('#paste-text'), /Glitzerkram/);
  await page.click('[data-do=paste-pick][data-arg=Glitzerkram]'); await page.fill('#custom-name', 'Basteln'); await page.click('#custom-add');
  await page.click('#paste-add'); assert.equal(await toast(), '6 Artikel einsortiert');
  const s = await state(); const by = Object.fromEntries(s.items.map(i => [i.name, i.cat]));
  assert.deepEqual([by.Milch, by.Brot, by.Spagetti, by.Zorbfix, by.Glitzerkram === s.custom[0].id], ['milch', 'brot', 'pasta', 'haushalt', true]);
  assert.equal(s.learned.zorbfix, 'haushalt');
});

test('Mehrzeiliges Einfügen im Eingabefeld öffnet das Fenster', async t => {
  const { page, isOpen } = await open(t, { permissions: ['clipboard-read', 'clipboard-write'] });
  await page.evaluate(() => navigator.clipboard.writeText('Apfel\nBirne')); await page.click('#entry'); await page.keyboard.press('Control+V');
  await page.waitForSelector('#paste-text'); assert.ok(await isOpen()); assert.equal(await page.inputValue('#paste-text'), 'Apfel\nBirne');
  await page.evaluate(() => navigator.clipboard.writeText('Käse')); await page.click('[data-do=clip]'); await wait(100); assert.equal(await page.inputValue('#paste-text'), 'Apfel\nBirne\nKäse');
  await page.evaluate(() => navigator.clipboard.writeText('  ')); await page.click('[data-do=clip]'); await wait(100); assert.match(await page.innerText('#toast'), /kein Text/);
});

test('Themes werden gewechselt und gemerkt', async t => {
  const { page, state } = await open(t);
  for (const look of ['garten', 'konditorei', 'fischmarkt', 'eisdiele', 'orangenhain', 'nachthafen', 'abendmarkt']) { await page.click('[data-do=looks]'); await page.click(`[data-arg=${look}]`); await page.click('.sheet-foot .btn'); assert.equal(await page.evaluate(() => document.documentElement.dataset.look), look); }
  await page.reload(); await page.waitForSelector('nav'); assert.equal((await state()).opts.theme, 'abendmarkt'); assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'abendmarkt');
});

test('Sicherung: kopieren, löschen, einspielen, rückgängig', async t => {
  const { page, state, toast, foot } = await open(t, { permissions: ['clipboard-read', 'clipboard-write'] });
  const before = await state();
  await page.click('[data-do=settings]'); await page.click('[data-do=frozen]'); await page.click('[data-do=frozen]'); await page.click('text=Sicherung kopieren'); await foot(); await wait(150); assert.equal(await toast(), 'Sicherung kopiert');
  const text = await page.evaluate(() => navigator.clipboard.readText()); await page.click('[data-do=close]');
  await page.click('[data-do=settings]'); await page.click('text=App zurücksetzen');
  assert.match(await page.innerText('.sheet-body'), /wie beim ersten Start[\s\S]*Das wird gelöscht[\s\S]*Rezepte und Wochenplan[\s\S]*Das bleibt[\s\S]*nicht rückgängig/); assert.equal((await state()).items.length, before.items.length);
  await page.click('text=Erst Sicherung kopieren'); assert.ok((await page.inputValue('#backup')).length > 100); await page.click('#sheet [data-do=close]');
  await page.click('[data-do=settings]'); await page.click('[data-do=wipe]'); await page.click('text=Abbrechen'); assert.equal((await state()).items.length, before.items.length);
  await page.click('[data-do=settings]'); await page.click('[data-do=wipe]'); await page.click('[data-do=confirm-yes]'); assert.equal((await state()).items.length, 0);
  await page.click('[data-do=settings]'); await page.click('text=Sicherung einspielen'); await page.fill('#backup', '{"v":2}'); await foot(); assert.match(await toast(), /keine vollständige/);
  await page.fill('#backup', text); await foot(); assert.deepEqual(await state(), before);
  await page.click('[data-do=toast-undo]'); assert.equal((await state()).items.length, 0);
});

test('Beschädigte Daten gehen nicht verloren', async t => {
  const { page } = await open(t, { state: '{"v":1,"items":[' });
  assert.match(await page.innerText('#sheet'), /Daten nicht lesbar/); assert.equal(await page.inputValue('#backup'), '{"v":1,"items":[');
  await page.click('text=Leer beginnen'); await page.fill('#entry', 'Milch'); await page.press('#entry', 'Enter');
  assert.equal(await page.evaluate(k => localStorage.getItem(`${k}.beschaedigt`), KEY), '{"v":1,"items":[');
});

test('Eingaben werden nie als HTML ausgeführt', async t => {
  const evil = '<img src=x onerror=window.pwned=1>"\'><script>window.pwned=1</script>';
  const state = { v: 1, items: [{ id: '"><b>', name: evil, cat: '"onclick="x', parts: [{ n: 1, u: '<b>' }] }], recipes: [{ name: evil, ings: [{ name: evil }], steps: [evil], url: 'javascript:alert(1)' }], custom: [{ id: 'x"1', name: evil }],
    stores: [{ name: evil, w: 20, h: 20, entry: { x: 0, y: 19 }, exit: { x: 5, y: 19 }, shelves: [{ id: '"><i>', x: 3, y: 3, w: 2, h: 4, cats: ['x"1', 'obst'] }] }], freq: { a: { name: evil, c: 3 } } };
  const { page, tab, add } = await open(t, { state });
  await add(evil); for (const name of ['Rezepte', 'Märkte', 'Kochen', 'Liste']) { await tab(name); assert.equal(await page.locator('#app img, #app script, #app b b, #app i i').count(), 0); }
  await page.click('.items .name >> nth=0'); await page.click('[data-do=item-cat]'); assert.equal(await page.locator('#sheet img').count(), 0); await page.click('[data-do=close]');
  await tab('Rezepte'); await page.click('.card .open'); assert.equal(await page.locator('#sheet a').count(), 0, 'nur https-Quellen werden verlinkt');
  assert.equal(await page.evaluate(() => window.pwned), undefined);
});

test('Passt auf schmale Handys, Fokus bleibt nach dem Neuzeichnen', async t => {
  const { page, tab } = await open(t, { width: 320, height: 600 });
  for (const name of ['Rezepte', 'Märkte', 'Kochen', 'Liste']) { await tab(name); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 320, name); }
  assert.equal(await page.evaluate(() => document.activeElement.dataset.arg), 'liste');
});

test('Reihenfolge der Leiste unten', async t => {
  const { page } = await open(t);
  assert.deepEqual((await page.locator('nav button').allInnerTexts()).map(s => s.trim()), ['Liste', 'Inventar', 'Märkte', 'Rezepte', 'Kochen', 'Historie']);
});

test('Einstellungen: nichts überlappt auf schmalen Handys', async t => {
  const { page } = await open(t); await page.click('[data-do=settings]');
  const { over, text } = await page.evaluate(() => { const all = [...document.querySelectorAll('.sheet-body > *')].map(e => e.getBoundingClientRect()); const s = document.querySelector('.switch'); return { over: all.slice(1).some((r, i) => r.top < all[i].bottom), text: s.scrollHeight <= s.clientHeight }; });
  assert.deepEqual([over, text], [false, true]);
});

test('Das Beispiel überschreibt nichts Eigenes und lässt sich zurücknehmen', async t => {
  const { page, tab, state, toast } = await open(t, { demo: false });
  await tab('Inventar'); await page.fill('#stock-entry', 'Milch'); await page.press('#stock-entry', 'Enter'); await tab('Liste');
  assert.equal(await page.locator('[data-do=demo]').count(), 0); assert.equal((await state()).stock.length, 1);
  const other = await open(t, { demo: false, state: { v: 1, opts: { frozenLast: true }, freq: { milch: { name: 'Milch', c: 3 } } } });
  await other.page.click('[data-do=demo]'); assert.match(await other.toast(), /Beispiel geladen/); assert.equal((await other.state()).opts.frozenLast, true);
  await other.page.click('[data-do=toast-undo]'); const back = await other.state(); assert.equal(back.items.length, 0); assert.equal(back.freq.milch.c, 3);
});

test('Zurücksetzen löscht auch die Kopie beschädigter Daten', async t => {
  for (const native of [false, true]) {
    const { page } = await open(t, { state: '{"v":1,"items":[', native }); await page.click('text=Leer beginnen');
    await page.click('[data-do=settings]'); await page.click('[data-do=wipe]'); await page.click('[data-do=confirm-yes]');
    assert.equal(await page.evaluate(k => localStorage.getItem(`${k}.beschaedigt`), KEY), null);
  }
});

test('Artikel mit fehlender Abteilung bleiben sichtbar', async t => {
  const { page, tab } = await open(t, { state: { v: 1, items: [{ name: 'Zorbfix', cat: 'weg' }], stock: [{ name: 'Zorbfix', cat: 'weg' }] } });
  assert.equal(await page.locator('.items li').count(), 1); await tab('Inventar'); assert.equal(await page.locator('.stock li').count(), 1);
});
