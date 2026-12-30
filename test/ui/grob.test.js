import test from 'node:test';
import { open, assert } from './helper.js';

const marketOf = async ui => { const s = await ui.state(); return s.stores.find(m => m.id === s.storeId); };
const create = async (t, pick, options) => {
  const ui = await open(t, options); const { page } = ui; await ui.tab('Märkte'); await page.click('[data-do=new-market]'); await page.fill('#m-name', 'Eck');
  await page.click('.choice >> text=Grob'); await page.click(`.option[data-arg=${pick}]`); await ui.foot(); await page.waitForSelector('#plan'); return ui;
};

test('Grober Plan aus Vorlage: ohne Lupe und Schräge, verschieben, Artikel zuordnen, einkaufen', async t => {
  const ui = await create(t, 'grob', { demo: false }); const { page } = ui; assert.equal((await marketOf(ui)).kind, 'grob'); assert.equal(await page.locator('.lens').count(), 0);
  const b = await page.locator('#plan').boundingBox(); const at = (x, y) => [b.x + (x + 0.5) * b.width / 14, b.y + (y + 0.5) * b.height / 16];
  await page.mouse.click(b.x + 7 * b.width / 14, b.y + 8 * b.height / 16); assert.equal(await page.locator('[data-do=shelf-done]').count(), 1, 'auch genau zwischen zwei Fächern'); await page.click('[data-do=shelf-done]'); await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(...at(6, 6)); await page.mouse.down(); await page.mouse.move(...at(6, 7), { steps: 3 }); await page.mouse.up(); assert.equal((await marketOf(ui)).shelves.find(s => s.cats.includes('pasta')).y, 5);
  assert.equal(await page.locator('.lean, [data-grip=turn]').count(), 0); assert.equal(await page.locator('[data-grip=size]').count(), 1);
  await page.click('[data-do=shelf-items][data-arg=pasta]'); await page.fill('#article-find', 'Eier'); await page.click('[data-do=article-toggle][data-arg=ei]'); await page.click('.sheet-foot .btn'); assert.match((await marketOf(ui)).places.ei, /\/pasta$/);
  await page.click('[data-do=shelf-done]'); await page.click('.panel [data-do=leave]'); assert.match(await page.innerText('.shop'), /Grob, 6 Regale/);
  await ui.tab('Liste'); await ui.add('Bananen, Eier, Cola, Käse, Shampoo'); await page.click('[data-do=shop]'); assert.equal(await page.locator('.mini .map').count(), 1); assert.doesNotMatch(await page.innerText('.walk'), /Platz unbekannt/); assert.match(await page.innerText('.walk'), /Nudeln[^]*Eier/);
});

test('Drogerie als Vorlage für einen neuen Markt, auf allen drei Wegen', async t => {
  const { page, tab } = await open(t, { demo: false }); await tab('Märkte'); await page.click('[data-do=new-market]');
  for (const [level, id] of [['Reihenfolge', 'kette-drogerie'], ['Grob', 'grob-drogerie'], ['Genau', 'drogerie']]) { await page.click(`.choice >> text=${level}`); await page.click(`.option[data-arg=${id}]`); assert.equal(await page.getAttribute(`.option[data-arg=${id}]`, 'aria-pressed'), 'true'); }
});

test('Leerer Raum: fertige Regale einsetzen, einzelne Abteilung dazu, mehr als acht in einem Regal', async t => {
  const ui = await create(t, 'grob-leer', { demo: false }); const { page } = ui; const block = name => page.click(`[data-do=place-block][data-arg=${name}]`);
  assert.equal(await page.locator('[data-do=place-block]').count(), 6); await block('Vorrat'); await page.click('[data-do=shelf-done]'); await block('Frische'); await page.click('[data-do=shelf-done]'); await page.click('[data-do=place-cat][data-arg=tk]'); await page.click('[data-do=shelf-done]');
  assert.deepEqual((await marketOf(ui)).shelves.map(s => s.cats.length), [9, 3, 1]); assert.deepEqual(await page.locator('[data-do=place-block]').evaluateAll(l => l.map(b => b.dataset.arg)), ['Haushalt', 'Theke', 'Getränke']); assert.deepEqual((await marketOf(ui)).shelves.slice(0, 2).map(s => [s.x, s.y]), [[5, 4], [11, 9]], 'wie in der Vorlage'); assert.equal(await page.locator('.notice').count(), 0, 'nichts zugebaut');
  for (const n of ['Haushalt', 'Theke', 'Getränke']) { if (await page.locator('[data-do=shelf-done]').count()) await page.click('[data-do=shelf-done]'); await block(n); }
  if (await page.locator('[data-do=shelf-done]').count()) await page.click('[data-do=shelf-done]'); assert.equal(await page.locator('.notice').count(), 0, 'nichts zugebaut');
  for (let i = 0; i < 8; i++) await page.click('[data-do=resize][data-arg="h-"]').catch(() => {}); assert.ok((await marketOf(ui)).h >= 8);
});

test('Reihenfolge → Grob → Genau im selben Markt, rückgängig führt zurück', async t => {
  const ui = await open(t); const { page } = ui; await ui.tab('Märkte'); await page.click('[data-do=new-market]'); await page.fill('#m-name', 'Eck'); await ui.foot(); const { id } = await marketOf(ui); await page.click('.bar [data-do=leave]');
  await ui.tab('Liste'); const heads = async () => (await page.locator('.dept h3').allInnerTexts()); const before = await heads();
  await page.click('[data-do=shop]'); await page.click('.tick >> nth=0'); await page.click('.bar [data-do=leave]');
  await ui.tab('Märkte'); await page.click('.shop.active [data-do=edit-market]'); const convert = async () => { await page.click('[data-do=market-options]'); await page.click('[data-do=convert]'); };
  await convert(); assert.match(await ui.toast(), /In „Grob“ umgewandelt/); assert.equal(await page.locator('#plan').count(), 1); let m = await marketOf(ui); assert.deepEqual([m.kind, m.id, m.name, m.shelves.length], ['grob', id, 'Eck', 6]); assert.equal(await page.locator('.notice').count(), 0);
  await page.click('[data-do=toast-undo]'); assert.equal(await page.locator('.links [data-link]').count(), 28); await page.click('#redo'); assert.equal(await page.locator('#plan').count(), 1);
  await convert(); m = await marketOf(ui); assert.deepEqual([m.kind, m.shelves.length], [undefined, 6]); assert.equal(await page.locator('.lens').count(), 1); await page.click('[data-do=market-options]'); assert.equal(await page.locator('[data-do=convert]').count(), 0); await page.click('[data-do=close]');
  await page.click('#undo'); assert.equal((await marketOf(ui)).kind, 'grob'); await page.click('.bar [data-do=leave]'); await ui.tab('Liste'); await page.click('[data-do=shop]'); await page.locator('.tick[aria-checked=true]').click(); await page.click('.bar [data-do=leave]'); assert.deepEqual(await heads(), before, 'gleiche Reihenfolge wie vorher');
});
