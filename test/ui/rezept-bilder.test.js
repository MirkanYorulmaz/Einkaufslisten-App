import test from 'node:test';
import { open, assert } from './helper.js';

const data = { '@type': 'Recipe', name: 'Tomatensuppe', recipeYield: '3 Portionen', recipeIngredient: ['1 kg Tomaten'], recipeInstructions: 'Kochen.', image: ['/suppe.jpg'] };
const html = d => `<html><head><script type="application/ld+json">${JSON.stringify(d)}</script></head></html>`;
const paint = (page, color, w = 1600, h = 1200) => page.evaluate(([c, x, y]) => { const a = document.createElement('canvas'); a.width = x; a.height = y; const g = a.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, x, y); return a.toDataURL('image/png'); }, [color, w, h]);
const file = url => ({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') });
const choose = async (page, f) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-do=photo-pick]')]); await c.setFiles(f); };
const size = (page, sel) => page.locator(sel).evaluate(async i => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
const stored = page => page.evaluate(() => new Promise(ok => { const q = indexedDB.open('laufliste-fotos'); q.onsuccess = () => { const r = q.result.transaction('gross').objectStore('gross').getAllKeys(); r.onsuccess = () => { q.result.close(); ok(r.result); }; }; }));
const load = async ({ page, tab }) => { await tab('Rezepte'); await page.click('text=Rezept von Webseite laden'); await page.fill('#link-text', 'beispiel.de/r/1'); await page.click('#link-go'); await page.waitForSelector('#r-name'); };

test('Link bringt das Bild mit, es bleibt nach dem Neustart und erscheint überall', async t => {
  const ui = await open(t, { native: true, page: { status: 200, data: html(data) } }); const { page, tab, foot, state, calls } = ui;
  const pic = await paint(page, 'red'); await page.evaluate(d => { window.imageAnswer = { data: d }; }, pic);
  await load(ui); await page.waitForSelector('#r-photo img'); assert.equal((await calls('image'))[0][1].url, 'https://beispiel.de/suppe.jpg');
  await foot(); await page.waitForSelector('#sheet .photo img'); assert.deepEqual(await size(page, '#sheet .photo img'), [1000, 750]);
  const r = (await state()).recipes.at(-1); assert.ok(r.photo); assert.ok(JSON.stringify(await state()).length < 20000, 'Bilddaten stehen nicht bei den übrigen Daten');
  await page.reload(); await page.waitForSelector('nav'); await tab('Rezepte'); assert.equal(await page.locator('.mini').count(), 1); assert.deepEqual(await size(page, '.mini'), [168, 168]);
  await page.click('.card .open.has-photo'); await page.waitForFunction(() => document.querySelector('#sheet .photo img').naturalWidth === 1000);
  await page.click('text=Zubereitung ansehen'); await page.waitForFunction(() => document.querySelector('main .photo img').naturalWidth === 1000);
  await page.click('[data-do=cook-close]'); assert.equal(await page.locator('.dish .mini').count(), 1);
});

test('Ohne Bild auf der Seite geht alles wie bisher, später lässt es sich nachholen', async t => {
  const ui = await open(t, { native: true, page: { status: 200, data: html(data) } }); const { page, foot, state } = ui;
  await load(ui); await page.waitForSelector('text=Ein Bild war nicht dabei'); await foot(); assert.equal((await state()).recipes.at(-1).photo, undefined); assert.equal(await page.locator('#sheet .photo').count(), 0);
  await page.click('text=Rezept bearbeiten'); await page.click('text=Bild von beispiel.de holen'); await page.waitForSelector('text=Ein Bild war nicht dabei');
  const tiny = await paint(page, 'red', 40, 40); await page.evaluate(d => { window.imageAnswer = { data: d }; }, tiny); await page.click('text=Bild von beispiel.de holen'); await page.waitForSelector('text=Ein Bild war nicht dabei');
  const pic = await paint(page, 'red'); await page.evaluate(d => { window.imageAnswer = { data: d }; }, pic); await page.click('text=Bild von beispiel.de holen'); await page.waitForSelector('#r-photo img'); await foot(); assert.ok((await state()).recipes.at(-1).photo);
  await page.click('[data-do=close]');
  await page.evaluate(d => { window.pageAnswer.data = d; }, html({ ...data, image: undefined })); await load(ui); await page.waitForSelector('text=Ein Bild war nicht dabei');
});

test('Wer vor dem Bild speichert, bekommt es nachgereicht', async t => {
  const ui = await open(t, { native: true, page: { status: 200, data: html(data) } }); const { page, foot, state } = ui;
  const pic = await paint(page, 'red'); await page.evaluate(d => { window.imageAnswer = { data: d, wait: 700 }; }, pic);
  await load(ui); assert.match(await page.innerText('#r-photo'), /wird geladen/); await foot(); assert.equal((await state()).recipes.at(-1).photo, undefined);
  await page.waitForSelector('#sheet .photo img'); assert.ok((await state()).recipes.at(-1).photo); assert.equal(await page.locator('.mini').count(), 1);
});

test('Eigenes Bild wählen, tauschen, entfernen. Eingetipptes bleibt stehen', async t => {
  const { page, tab, foot, state, toast } = await open(t); await tab('Rezepte');
  await page.click('.card .open >> nth=0'); await page.click('text=Rezept bearbeiten'); await page.fill('#r-name', 'Suppe neu');
  await choose(page, { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('kein Bild') }); await page.waitForSelector('#toast >> text=lässt sich nicht öffnen');
  await choose(page, file(await paint(page, 'red', 600, 1800))); await page.waitForSelector('#r-photo img'); assert.equal(await page.inputValue('#r-name'), 'Suppe neu'); assert.deepEqual(await size(page, '#r-photo img'), [333, 1000]);
  await foot(); const first = (await state()).recipes[0]; assert.equal(first.name, 'Suppe neu'); assert.ok(first.photo); assert.match(await toast(), /gespeichert/);
  await page.click('[aria-label="Bild ändern"]'); await choose(page, file(await paint(page, 'blue'))); await page.waitForFunction(() => document.querySelector('#r-photo img').naturalWidth === 1000); await foot();
  const second = (await state()).recipes[0].photo; assert.notEqual(second, first.photo);
  await page.click('#sheet [data-do=close]'); await page.reload(); await page.waitForSelector('nav'); await page.waitForTimeout(200); assert.deepEqual(await stored(page), [second], 'das ersetzte Bild ist aufgeräumt');
  await tab('Rezepte'); await page.click('.card .open >> nth=0'); await page.click('[aria-label="Bild ändern"]'); await page.click('[data-do=photo-drop]'); assert.equal(await page.locator('#r-photo img').count(), 0); await foot();
  assert.equal((await state()).recipes[0].photo, undefined); assert.equal(await page.locator('.mini').count(), 0);
});

test('Gelöschtes Rezept bekommt mit Rückgängig auch sein Bild zurück, Zurücksetzen löscht alle', async t => {
  const { page, tab, foot } = await open(t); await tab('Rezepte');
  await page.click('.card .open >> nth=0'); await page.click('text=Rezept bearbeiten'); await choose(page, file(await paint(page, 'red'))); await page.waitForSelector('#r-photo img'); await foot();
  await page.click('text=Rezept teilen'); assert.match(await page.innerText('#sheet'), /nicht deine Bilder/); await page.click('#sheet [data-do=close]');
  await page.click('.card .open >> nth=0'); await page.click('text=Rezept bearbeiten'); await page.click('text=Rezept löschen'); assert.equal(await page.locator('.mini').count(), 0);
  await page.click('[data-do=toast-undo]'); assert.equal(await page.locator('.mini').count(), 1);
  await tab('Liste'); await page.click('[data-do=settings]'); await page.click('text=Sicherung kopieren'); assert.match(await page.innerText('#sheet'), /Bilder deiner Rezepte passen nicht hinein/); await page.click('#sheet [data-do=close]');
  assert.equal((await stored(page)).length, 1); await page.click('[data-do=settings]'); await page.click('[data-do=wipe]'); await page.click('[data-do=confirm-yes]'); await page.waitForTimeout(300); assert.deepEqual(await stored(page), []);
});

test('Ohne Datenbank bleibt das Bild bis zum Schließen und die App sagt das', async t => {
  const { page, tab, foot } = await open(t); await page.addInitScript(() => { indexedDB.open = () => { throw new Error('gesperrt'); }; }); await page.reload(); await tab('Rezepte');
  await page.click('.card .open >> nth=0'); await page.click('text=Rezept bearbeiten'); await choose(page, file(await paint(page, 'red'))); await page.waitForSelector('#r-photo img'); await foot();
  await page.waitForSelector('#toast >> text=ließ sich nicht speichern'); assert.equal(await page.locator('.mini').count(), 1);
});

test('Vorschau: die Beispielseite bringt ein gezeichnetes Bild mit', async t => {
  const { page, tab } = await open(t); await tab('Rezepte'); await page.click('text=Rezept von Webseite laden'); await page.fill('#link-text', 'a.de/x'); await page.click('#link-go');
  await page.click('text=Mit einer Beispielseite'); await page.waitForSelector('#r-photo img'); assert.deepEqual(await size(page, '#r-photo img'), [900, 600]);
});
