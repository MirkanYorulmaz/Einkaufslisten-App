import test from 'node:test';
import { open, assert } from './helper.js';

const shot = (page, w = 800, h = 1600) => page.evaluate(([x, y]) => { const c = document.createElement('canvas'); c.width = x; c.height = y; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, x, y); return c.toDataURL('image/png'); }, [w, h]);
const file = url => ({ name: 'bon.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') });
const choose = async (page, f, arg = '') => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click(`[data-do=bill-pick]${arg ? `[data-arg=${arg}]` : ':not([data-arg])'}`)]); await c.setFiles(f); };
const line = (text, y, x = 0) => ({ text, p: [[x, y], [x + 200, y], [x + 200, y + 20], [x, y + 20]] });
const reads = (page, lines, wait = 0) => page.evaluate(([l, w]) => { window.bonAnswer = { lines: l, wait: w }; }, [lines, wait]);
const shopTwo = async page => { await page.click('text=Einkauf starten'); await page.click('.tick >> nth=0'); await page.click('.tick >> nth=1'); await page.click('.end'); };
const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const trips = [{ id: 'a', day: day(0), market: 'Eins', sum: 2000, items: [{ name: 'Milch', amount: '2' }, { name: 'Brot' }] }, { id: 'b', day: day(1), market: 'Zwei', sum: 1050, items: [{ name: 'Käse' }] }, { id: 'c', day: day(0), market: 'Zwei', sum: null, items: [{ name: 'Eier' }] }, { id: 'd', day: day(400), market: 'Eins', sum: 700, items: [{ name: 'Reis' }] }];
const cash = s => s.replace(/\s/g, ' ');

test('Beenden fragt nach der Historie, der Betrag kommt vom fotografierten Bon', async t => {
  const { page, state, toast, calls } = await open(t, { native: true }); const before = (await state()).trips.length; await shopTwo(page);
  assert.match(await page.innerText('#sheet'), /Mein Supermarkt, heute, 2 Artikel im Wagen/); assert.equal((await state()).items.length, 16, 'noch nichts beendet');
  await reads(page, [line('SUMME EUR', 100), line('28,94', 102, 300), line('Brot 3,00', 50)], 300);
  await page.evaluate(() => { const f = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { window.capture = this.capture; return f.call(this); }; });
  await choose(page, file(await shot(page, 3000, 6000)), 'kamera'); assert.equal(await page.evaluate(() => window.capture), 'environment');
  await page.waitForSelector('text=wird gelesen'); assert.ok(await page.isDisabled('.sheet-foot .btn:last-child')); await page.waitForSelector('text=Erkannt'); assert.equal(await page.inputValue('#t-sum'), '28,94');
  const [[, { data }]] = await calls('bon'); const [w, h] = await page.evaluate(async d => { const i = new Image(); i.src = d; await i.decode(); return [i.width, i.height]; }, data); assert.deepEqual([w, h], [2000, 4000], 'verkleinert für die Erkennung');
  await page.click('text=Übernehmen >> nth=-1'); assert.match(await toast(), /In der Historie gespeichert, 14 Artikel bleiben/);
  const s = await state(); const last = s.trips.at(-1); assert.deepEqual([s.trips.length, last.sum, last.market, last.items.length, last.day, s.items.length, s.trip], [before + 1, 2894, 'Mein Supermarkt', 2, day(0), 14, false]); assert.ok(last.photo);
  await page.reload(); await page.waitForSelector('nav'); await page.click('nav >> text=Historie'); await page.click('.trip >> nth=0'); await page.waitForFunction(() => document.querySelector('.slip img')?.naturalHeight === 1800, null, { timeout: 3000 });
});

test('Nein beendet nur, Schließen lässt den Einkauf weiterlaufen, Rückgängig holt beides zurück', async t => {
  const { page, state } = await open(t); const n = (await state()).trips.length; await shopTwo(page);
  await page.click('#sheet [data-do=close]'); assert.equal((await state()).trip, true); assert.equal(await page.locator('.dock').count(), 1);
  await page.click('.end'); await page.click('text=Nein danke'); let s = await state(); assert.deepEqual([s.trips.length, s.items.length, s.trip], [n, 14, false]);
  await page.click('[data-do=toast-undo]'); await page.click('text=Beenden'); await page.fill('#t-sum', 'zwölf'); await page.click('text=Übernehmen >> nth=-1'); assert.match(await page.innerText('#toast'), /als Zahl/);
  await page.fill('#t-sum', '12'); await page.press('#t-sum', 'Enter'); s = await state(); assert.deepEqual([s.trips.length, s.trips.at(-1).sum], [n + 1, 1200]);
  await page.click('[data-do=toast-undo]'); s = await state(); assert.deepEqual([s.trips.length, s.items.length], [n, 16]);
});

test('Unlesbarer, unsicherer und ausgetauschter Bon', async t => {
  const { page, state } = await open(t, { native: true }); await shopTwo(page); const pic = file(await shot(page));
  await choose(page, pic); await page.waitForSelector('text=am Bild liegt es nicht'); await reads(page, [line('Danke', 10)]); await choose(page, pic); await page.waitForSelector('text=kein Endbetrag zu erkennen'); assert.equal(await page.inputValue('#t-sum'), '');
  await reads(page, [line('4,20', 10)]); await choose(page, pic); await page.waitForSelector('text=nicht sicher'); assert.equal(await page.inputValue('#t-sum'), '4,20');
  await choose(page, { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('kein Bild') }); await page.waitForSelector('#toast >> text=lässt sich nicht öffnen');
  await reads(page, [line('Summe 9,99', 10)], 400); await choose(page, pic); await page.waitForSelector('text=wird gelesen'); await page.click('[data-do=bill-drop]'); await page.waitForTimeout(500);
  assert.equal(await page.inputValue('#t-sum'), '4,20', 'entferntes Bild trägt nichts mehr ein'); await page.click('text=Übernehmen >> nth=-1'); const last = (await state()).trips.at(-1); assert.deepEqual([last.sum, last.photo], [420, undefined]);
});

test('Eintrag ändern: Betrag, Markt, Datum, Bon. Löschen mit Rückgängig', async t => {
  const { page, tab, foot, state } = await open(t, { native: true, state: { v: 1, trips, stores: [{ id: 'm', name: 'Eigener Markt' }] } }); await tab('Historie');
  const get = async id => (await state()).trips.find(x => x.id === id);
  await page.click('.trip >> nth=0'); assert.match(await page.innerText('#sheet'), /Eier/); assert.equal(await page.inputValue('#t-sum'), ''); await page.fill('#t-sum', '7,5'); await page.click('.catlist >> text=Eigener Markt'); await page.fill('#t-day', day(2)); await foot();
  assert.deepEqual(await get('c').then(x => [x.sum, x.market, x.store, x.day]), [750, 'Eigener Markt', 'm', day(2)]); assert.match(await page.innerText('.trip >> nth=0'), /Eins/);
  await page.click('.trip >> nth=0'); await reads(page, [line('zu zahlen 33,10', 10)]); await choose(page, file(await shot(page))); await page.waitForSelector('text=Erkannt'); await foot(); const a = await get('a'); assert.equal(a.sum, 3310); assert.ok(a.photo);
  await page.click('.trip >> nth=0'); assert.equal(await page.locator('.slip img').count(), 1); await page.click('[data-do=bill-drop]'); await page.fill('#t-market', 'Anderswo'); await foot(); assert.deepEqual(await get('a').then(x => [x.photo, x.sum, x.market]), [undefined, 3310, 'Anderswo']);
  await page.click('.trip >> nth=0'); await page.fill('#t-sum', 'x'); await foot(); assert.match(await page.innerText('#toast'), /als Zahl/); await page.click('text=Löschen'); assert.equal((await state()).trips.length, 3); await page.click('[data-do=toast-undo]'); assert.equal((await state()).trips.length, 4);
});

test('Diagramm: Einheiten, Markt, Balken, Blättern', async t => {
  const { page, tab } = await open(t, { state: { v: 1, trips } }); await tab('Historie'); const sum = async () => cash(await page.innerText('.sum')); const cards = () => page.locator('.trip').count();
  assert.equal(await page.locator('.bars button').count(), 12); await page.click('text=Tage'); assert.equal(await sum(), '30,50 €'); assert.equal(await cards(), 3); assert.match(await page.innerText('.spend'), /1 Einkauf hat noch keinen Betrag/);
  assert.match(cash(await page.locator('.bars button >> nth=6').getAttribute('aria-label')), /: 20,00 €, Eins 20,00 €$/); assert.match(await page.locator('.bars button >> nth=0').getAttribute('aria-label'), /keine Ausgaben/);
  await page.click('.bars button >> nth=5'); assert.equal(await sum(), '10,50 €'); assert.equal(await cards(), 1); await page.click('.bars button >> nth=5'); assert.equal(await cards(), 3);
  const color = () => page.locator('.shares li', { hasText: 'Zwei' }).locator('i').getAttribute('style'); const c = await color();
  await page.click('.spend .chips >> text=Zwei'); assert.equal(await sum(), '10,50 €'); assert.equal(await color(), c, 'Farbe bleibt beim Markt'); assert.ok(await page.isDisabled('[aria-label="Früher"]')); await page.click('text=Alle Märkte');
  await page.click('text=Wochen'); assert.equal(await page.locator('.bars button').count(), 8); assert.match(await page.innerText('.spend'), /Kalenderwochen/);
  await page.click('text=Jahre'); assert.equal(await sum(), '37,50 €'); await page.click('text=Monate'); await page.click('[aria-label="Früher"]'); assert.equal(await sum(), '7,00 €'); assert.match(await page.innerText('.trip'), /Reis/); await page.click('[aria-label="Später"]'); assert.ok(await page.isDisabled('[aria-label="Später"]'));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});

test('Leere Historie, Vorschau mit Beispielbon, Zurücksetzen und Sicherung', async t => {
  const { page, tab, add, state } = await open(t, { state: { v: 1, stores: [{ id: 'm', name: 'Laden' }], items: [{ name: 'Milch', cat: 'milch' }] } });
  await tab('Historie'); assert.match(await page.innerText('main'), /Noch kein Einkauf/); await tab('Liste'); await add('Brot'); await page.click('text=Einkauf starten'); await page.click('.end'); assert.match(await page.innerText('#sheet'), /nichts abgehakt/); await page.click('text=Nein danke'); assert.equal((await state()).items.length, 2);
  await page.click('text=Einkauf starten'); for (const n of [0, 1]) await page.locator('.tick').nth(n).click(); await page.click('.finish .btn');
  await choose(page, file(await shot(page))); await page.waitForSelector('text=erst die installierte App'); await page.click('[data-do=bill-drop]');
  await page.click('text=Beispielbon'); await page.waitForSelector('text=Erkannt'); assert.equal(await page.inputValue('#t-sum'), '15,02'); await page.click('text=Übernehmen >> nth=-1'); assert.equal((await state()).trips[0].sum, 1502);
  await page.click('[data-do=settings]'); await page.click('text=Sicherung kopieren'); assert.match(await page.innerText('#sheet'), /Kassenbons passen nicht hinein/); assert.match(await page.inputValue('#backup'), /1502/);
});

test('Unten beenden geht jederzeit, offene Artikel lassen sich als gekauft übernehmen', async t => {
  const { page, state, toast } = await open(t); const n = (await state()).trips.length; await page.click('text=Einkauf starten'); await page.click('.tick >> nth=0');
  const button = page.locator('.finish .btn'); assert.equal(await button.innerText(), 'Einkauf beenden'); assert.equal(await button.evaluate(b => b.getBoundingClientRect().top > innerHeight), true, 'steht unten, verdeckt nichts');
  await button.scrollIntoViewIfNeeded(); await button.click(); const all = page.locator('[data-do=finish-all]'); assert.match(await all.innerText(), /Auch die 15 offenen Artikel gekauft/); await all.click(); await all.click(); assert.equal(await all.getAttribute('aria-checked'), 'false'); await all.click();
  await page.fill('#t-sum', '20'); await page.click('text=Übernehmen >> nth=-1'); assert.match(await toast(), /^In der Historie gespeichert \|/); let s = await state(); assert.deepEqual([s.trips.at(-1).items.length, s.items.length, s.trips.length], [16, 0, n + 1]);
  await page.click('[data-do=toast-undo]'); s = await state(); assert.deepEqual([s.items.length, s.items.filter(i => i.done).length, s.trips.length], [16, 1, n]);
});

test('Fenster schließen, während der Bon gelesen wird: keine Fehlermeldung, Rückgängig bleibt', async t => {
  const { page, toast, state } = await open(t, { native: true }); await shopTwo(page); const pic = file(await shot(page)); await reads(page, [line('SUMME 9,99', 10)], 500);
  await choose(page, pic); await page.waitForSelector('text=wird gelesen'); await page.click('#sheet [data-do=close]'); await page.waitForTimeout(700); assert.equal(await toast(), '');
  await page.click('.end'); await choose(page, pic); await page.waitForSelector('text=wird gelesen'); await page.click('text=Nein danke'); await page.waitForTimeout(700);
  assert.match(await toast(), /Rückgängig/); await page.click('[data-do=toast-undo]'); assert.equal((await state()).items.length, 16);
});

test('Vertipptes Jahr wird nicht angenommen, sonst fehlte der Einkauf nach dem Neustart', async t => {
  const { page, tab, foot, state, isOpen } = await open(t, { state: { v: 1, trips } }); await tab('Historie'); await page.click('.trip >> nth=0');
  await page.fill('#t-day', '0026-12-01'); await foot(); assert.equal(await isOpen(), true); assert.ok((await state()).trips.every(x => x.day >= '2000'));
  await page.fill('#t-day', '2000-01-01'); await foot(); assert.equal(await isOpen(), false); await page.reload(); await page.waitForSelector('nav'); await tab('Historie'); await page.click('text=Jahre'); assert.equal((await state()).trips.length, trips.length);
});
