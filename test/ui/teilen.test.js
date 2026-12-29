import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { open, assert, wait } from './helper.js';
import { newStore } from '../../www/js/demo.js';
import { TEMPLATES } from '../../www/js/templates.js';

const button = (page, text) => page.locator(`.choice button:text-is("${text}")`);

test('Markt als Datei senden und speichern', async t => {
  const { page, tab, calls, foot, toast } = await open(t, { native: true });
  await tab('Märkte'); await page.click('[data-do=share-market]'); await foot(); await page.click('text=Andere App wählen');
  const sent = (await calls('send')).map(c => c[1]); assert.deepEqual(sent.map(o => [o.name, o.whatsapp]), [['Laufliste-Markt-Mein-Supermarkt.json', true], ['Laufliste-Markt-Mein-Supermarkt.json', false]]); assert.match(JSON.parse(sent[0].text).inhalt, /LL1:/);
  await page.evaluate(() => { window.saveCancelled = true; }); await page.click('[data-do=save-file]'); assert.equal(await toast(), ''); await page.evaluate(() => { window.saveCancelled = false; }); await page.click('[data-do=save-file]'); assert.match(await toast(), /gespeichert/);
  await page.evaluate(() => { window.sendFails = true; }); await foot(); assert.match(await toast(), /Senden hat nicht geklappt/); await page.click('[data-do=save-file]'); assert.match(await toast(), /Speichern hat nicht/);
});

test('Datei antippen öffnet die App mit dem Markt: beide behalten oder ersetzen', async t => {
  const a = await open(t, { native: true }); await a.tab('Märkte'); await a.page.click('[data-do=share-market]'); await a.foot(); const { text } = (await a.calls('send'))[0][1];
  const { page, foot, state, toast, isOpen, tab } = await open(t, { native: true, demo: false, file: { text } }); await page.waitForSelector('#load-run');
  assert.equal(await page.locator('.twin').count(), 0); await foot(); assert.deepEqual((await state()).stores.map(m => m.name), ['Mein Supermarkt']); assert.match(await toast(), /hinzugefügt/);
  const { id } = (await state()).stores[0]; await page.click('[data-do=edit-market]'); await page.evaluate(x => window.openFile({ text: x }), text); assert.equal(await page.locator('#plan').count(), 0);
  await button(page, 'Meinen ersetzen').click(); await button(page, 'Beide behalten').click(); await button(page, 'Meinen ersetzen').click(); assert.equal(await page.innerText('#load-run'), 'Übernehmen'); await foot();
  assert.deepEqual((await state()).stores.map(m => m.id), [id]); assert.match(await toast(), /ersetzt/);
  await page.evaluate(x => window.openFile({ text: x }), text); await foot(); assert.deepEqual((await state()).stores.map(m => m.name), ['Mein Supermarkt', 'Mein Supermarkt (2)']);
  await tab('Märkte'); await page.click('text=Alle Märkte teilen'); await foot(); const both = (await page.evaluate(() => window.calls.filter(c => c[0] === 'send').at(-1)))[1].text;
  await page.click('[data-do=close]'); await page.evaluate(x => window.openFile({ text: x.replace(/\."$/m, '"') }), both); assert.match(await toast(), /beschädigt und fehlt/); await page.click('#sheet .line[data-do=close]');
  for (const [file, say] of [[{ text: 'Hallo' }, /nichts, was/], [{ text: 'LL1:abc.' }, /beschädigt/], [{ failed: true }, /nicht öffnen/]]) { await page.evaluate(f => window.openFile(f), file); assert.match(await toast(), say); assert.equal(await isOpen(), false); }
});

test('Im Browser: Datei herunterladen und auswählen', async t => {
  const { page, tab, foot, state, toast } = await open(t); await tab('Märkte'); await page.click('[data-do=share-market]'); await foot(); assert.match(await toast(), /installierten App/);
  const [down] = await Promise.all([page.waitForEvent('download'), page.click('[data-do=save-file]')]); assert.equal(down.suggestedFilename(), 'Laufliste-Markt-Mein-Supermarkt.json'); const buffer = await readFile(await down.path());
  await page.evaluate(() => { document.documentElement.dataset.demo = ''; }); await page.click('[data-do=save-file]'); assert.match(await toast(), /Speichern geht erst/);
  await page.click('[data-do=close]'); await page.click('text=Markt importieren');
  const pick = async file => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-do=pick-file]')]); await c.setFiles(file); await wait(80); };
  await pick([]); await pick({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.alloc(2100000, 'a') }); assert.match(await toast(), /nichts, was/);
  await pick({ name: 'x.json', mimeType: 'application/json', buffer }); await foot(); assert.equal((await state()).stores.length, 2);
});

const TWO = { v: 1, items: [{ name: 'Milch', cat: 'milch', parts: [{ src: 'hand', n: 2, u: '' }] }, { name: 'Brot', cat: 'brot', parts: [{ src: 'hand', n: null, u: '' }] }, { name: 'Zorbfix', cat: 'x9', parts: [{ src: 'hand', n: null, u: '' }] }, { name: 'Käse', cat: 'kaese', done: 3, parts: [{ src: 'hand', n: null, u: '' }] }], custom: [{ id: 'x9', name: 'Asia', group: 'suess', icon: '' }],
  stock: [{ name: 'Reis', cat: 'pasta', n: 2, u: '' }, { name: 'Salz', cat: 'gewuerze' }, { name: 'Kaffee', cat: 'haushalt' }, { name: 'Batterien', cat: 'haushalt' }] };
const sendFrom = async (t, kind) => { const a = await open(t, { native: true, state: TWO }); if (kind === 'inventar') await a.tab('Inventar'); await a.page.click('[data-do=transfer]'); await a.foot(); return (await a.calls('send'))[0][1]; };

test('Einkaufsliste teilen: fehlende Sachen kommen an, bei Doppeltem wird gefragt', async t => {
  const { name, text, whatsapp } = await sendFrom(t, 'liste'); assert.match(name, /^Laufliste-Einkaufsliste-\d{4}-\d\d-\d\d\.json$/); assert.equal(whatsapp, true);
  const mine = { v: 1, stores: [newStore('Edeka', TEMPLATES[0])], items: [TWO.items[0], { ...TWO.items[1], done: 4 }] }; const { page, state, toast } = await open(t, { native: true, state: mine, file: { text } }); await page.waitForSelector('.twins'); const sheet = () => page.innerText('#sheet');
  assert.match(await sheet(), /Schon auf deiner Liste \(2\)/); assert.match(await sheet(), /Liegt schon im Wagen/); assert.match(await sheet(), /neu dazu \(1\)/); assert.doesNotMatch(await sheet(), /Käse/);
  await page.click('[data-do=gift-new]'); assert.equal(await page.locator('[data-do=gift-run]').count(), 0); await page.click('[data-do=gift-new]');
  await page.click('text=Alle addieren'); assert.equal(await page.innerText('[data-do=gift-run]'), '3 übernehmen'); await page.click('text=Alle so lassen'); await button(page, 'Addieren: 4').click(); await button(page, 'So lassen: 2').click(); await button(page, 'Addieren: 4').click();
  await page.click('[data-do=gift-run]'); assert.match(await toast(), /^2 Artikel auf deine Liste/);
  const s = await state(); assert.deepEqual(s.items.map(i => [i.name, i.parts.reduce((n, p) => n + p.n, 0), !!i.done]), [['Milch', 4, false], ['Brot', 0, true], ['Zorbfix', 0, false]]); assert.equal(s.custom[0].name, 'Asia');
  await page.click('[data-do=toast-undo]'); assert.equal((await state()).items.length, 2);
  await page.click('text=Fortsetzen'); await page.evaluate(x => window.openFile({ text: x }), text); await button(page, 'Noch einmal kaufen').click(); await page.click('[data-do=gift-run]'); assert.equal(await page.locator('.dock').count(), 1, 'der Einkauf läuft weiter'); assert.equal((await state()).items.filter(i => !i.done).length, 3);
});

test('Inventar teilen: Unterschiede entscheidet die Person', async t => {
  const { name, text } = await sendFrom(t, 'inventar'); assert.match(name, /^Laufliste-Inventar-/);
  const mine = { v: 1, stock: [{ name: 'Reis', cat: 'pasta' }, { name: 'Salz', cat: 'gewuerze' }, { name: 'Kaffee', cat: 'kaffee' }] }; const { page, state, tab, isOpen } = await open(t, { native: true, state: mine, file: { text } }); await page.waitForSelector('.twins');
  assert.match(await page.innerText('#sheet'), /Schon genau so vorhanden: Salz/); assert.ok(await button(page, 'Meins: ohne Menge').count()); assert.equal(await page.locator('.choice button', { hasText: 'Meins: Kaffee' }).count(), 1);
  await button(page, 'Neu: 2').click(); await page.click('[data-do=gift-run]'); assert.equal(await page.innerText('h1'), 'Inventar'); assert.deepEqual((await state()).stock.map(v => [v.name, v.n, v.cat]), [['Reis', 2, 'pasta'], ['Salz', null, 'gewuerze'], ['Kaffee', null, 'kaffee'], ['Batterien', null, 'haushalt']]);
  await page.evaluate(x => window.openFile({ text: x }), text); await page.locator('.choice button', { hasText: 'Neu:' }).click(); await page.click('[data-do=gift-run]'); assert.equal((await state()).stock[2].cat, 'haushalt');
  await page.evaluate(x => window.openFile({ text: x }), text); assert.match(await page.innerText('#sheet'), /Alles davon hast du schon/); await page.click('text=Nichts übernehmen'); assert.equal(await isOpen(), false); await tab('Liste');
});

test('Importieren aus dem Fenster: Datei, Text und falscher Text', async t => {
  const { text } = await sendFrom(t, 'liste'); const { page, tab, toast, isOpen } = await open(t, { demo: false });
  await page.click('[data-do=transfer]'); assert.match(await page.innerText('#sheet'), /fehlt gerade nichts/); await page.click('[data-do=load-list]'); const out = () => page.innerText('#load-out');
  await page.fill('#load-text', 'Milch'); assert.match(await out(), /beim Teilen erstellt/); await page.fill('#load-text', text.slice(0, -30)); assert.match(await out(), /unvollständig/); await page.fill('#load-text', ''); assert.equal(await out(), '');
  await page.fill('#load-text', text); assert.match(await page.innerText('#sheet'), /neu dazu \(3\)/); await page.click('[data-do=gift-run]'); await page.click('[data-do=transfer]'); const none = await page.inputValue('#backup'); assert.match(none, /Zorbfix/); await page.click('#sheet [data-do=close]');
  await tab('Inventar'); await page.click('[data-do=transfer]'); assert.match(await page.innerText('#sheet'), /noch leer/); await page.click('[data-do=load-list]');
  const pick = async body => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-do=pick-file]')]); await c.setFiles({ name: 'x', mimeType: 'text/plain', buffer: Buffer.from(body) }); await wait(80); };
  await pick('LL2:abc.'); assert.match(await toast(), /beschädigt/); await pick(`LL2:${btoa('["L",[],[]]')}.`); assert.match(await toast(), /kein Artikel/); await page.click('#sheet [data-do=close]');
  await tab('Märkte'); await page.click('[data-do=load-market]'); await page.fill('#load-text', text); assert.equal(await page.innerText('#sheet-title'), 'Einkaufsliste importieren'); await page.click('text=Nichts übernehmen'); assert.equal(await isOpen(), false);
});

test('Marktplan im Listen-Fenster, offener Plan und schmaler Bildschirm', async t => {
  const a = await open(t, { width: 320 }); const { page, tab } = a; const wide = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.head .icon')].every(b => b.getBoundingClientRect().right <= innerWidth)); assert.ok(await wide());
  await page.click('[data-do=transfer]'); const text = await page.inputValue('#backup'); await page.click('#sheet [data-do=close]'); await tab('Märkte'); await page.click('[data-do=share-market]'); const plan = await page.inputValue('#backup'); await page.click('#sheet [data-do=close]');
  await tab('Inventar'); assert.ok(await wide()); await page.click('[data-do=transfer]'); await page.click('[data-do=load-list]'); await page.fill('#load-text', plan); assert.equal(await page.innerText('#sheet-title'), 'Markt importieren'); await page.click('text=Abbrechen');
  const b = await open(t, { native: true }); await b.tab('Märkte'); await b.page.click('[data-do=edit-market]'); await b.page.evaluate(x => window.openFile({ text: x }), text); assert.equal(await b.page.locator('#plan').count(), 0); assert.ok(await b.page.locator('.twins li').count() > 5);
});

test('Import später zurücknehmen und wiederholen, auch nach einem Neustart', async t => {
  const { text } = await sendFrom(t, 'liste'); const e = await open(t, { native: true, demo: false }); const { page, toast, add, names, tab } = e; const turn = () => page.locator('[data-do=import-turn]').evaluate(x => x.click());   // die Meldung kann darüber liegen
  await page.evaluate(x => window.openFile({ text: x }), text); await page.click('[data-do=gift-run]');
  await page.click('[data-do=toast-undo]'); assert.deepEqual(await names(), []); assert.match(await toast(), /rückgängig gemacht/); await page.click('[data-do=toast-undo]'); assert.match(await toast(), /wiederholt/); assert.equal((await names()).length, 3);
  await add('Eier'); await page.click('.items [data-do=more-of][aria-label^="Milch"]'); await page.reload(); await page.waitForSelector('h1'); await page.click('[data-do=transfer]'); assert.match(await page.innerText('.last'), /Letzter Import\s+3 Artikel, Heute/);
  await turn(); assert.match(await toast(), /1 Artikel hast du inzwischen geändert/); assert.deepEqual(await names(), ['Eier', 'Milch']); assert.match(await page.innerText('.last'), /zurückgenommen/); await turn(); assert.equal((await names()).length, 4);
  await page.evaluate(() => { const k = 'laufliste.v1.import'; const x = JSON.parse(localStorage.getItem(k)); x.liste.at -= 3 * 864e5; localStorage.setItem(k, JSON.stringify(x)); }); await page.reload(); await page.waitForSelector('h1'); await page.click('[data-do=transfer]'); assert.doesNotMatch(await page.innerText('.last'), /Heute/);
  await page.click('#sheet [data-do=close]'); for (const n of await names()) { await page.click(`.items .name:has-text("${n}")`); await page.click('[data-do=remove]'); }
  await page.click('[data-do=transfer]'); await turn(); assert.match(await toast(), /nichts mehr zu ändern/); await page.click('#sheet [data-do=close]');
  await tab('Märkte'); assert.equal(await page.locator('.last').count(), 0);
});

test('Markt-Import steht unter Märkte zum Zurücknehmen bereit, Zurücksetzen vergisst ihn', async t => {
  const { page, tab, foot, state } = await open(t, { native: true }); await tab('Märkte'); await page.click('[data-do=share-market]'); await foot(); const { text } = await page.evaluate(() => window.calls.find(c => c[0] === 'send')[1]); await page.click('#sheet [data-do=close]');
  await page.evaluate(x => window.openFile({ text: x }), text); await button(page, 'Meinen ersetzen').click(); await foot(); const turn = () => page.locator('[data-do=import-turn]').evaluate(b => b.click()); await turn(); assert.match(await page.innerText('.last'), /zurückgenommen/); await turn(); assert.equal((await state()).stores.length, 1);
  await tab('Liste'); await page.click('[data-do=settings]'); await page.click('[data-do=wipe]'); await page.click('[data-do=confirm-yes]'); await tab('Märkte'); assert.equal(await page.locator('.last').count(), 0);
});
