import test from 'node:test';
import { open, assert } from './helper.js';

const shelf = (id, x, ...cats) => ({ id, x, y: 2, w: 3, h: 6, cats });
const market = (id, name, ...shelves) => ({ id, name, w: 24, h: 20, entry: { x: 0, y: 19 }, exit: { x: 23, y: 19 }, shelves });
const state = stores => ({ v: 1, stores, storeId: 'm', items: ['Tomaten', 'Kartoffeln'].map((name, i) => ({ id: `i${i}`, name, cat: 'gemuese', parts: [{ src: 'hand' }] })) });
const chip = (page, name) => page.locator(`#article-out .chip:text-is("${name}")`);
const enter = async (t, stores, options) => { const e = await open(t, { state: state(stores), ...options }); await e.tab('Märkte'); await e.page.click('[data-do=edit-market] >> nth=0'); return e; };
const pick = (page, id) => page.click(`#plan [data-shelf=${id}] [data-seg]`);

test('Zwei Gemüseregale: Artikel am Regal wählen, Einkauf hält an beiden', async t => {
  const e = await enter(t, [market('m', 'Lidl', shelf('a', 3, 'gemuese'), shelf('b', 15, 'gemuese'))]); const { page } = e; const places = async () => (await e.state()).stores[0].places;
  await pick(page, 'b'); assert.match(await page.innerText('[data-do=shelf-items]'), /Noch keine ausgewählt/); await page.click('[data-do=shelf-items]'); assert.match(await page.innerText('.sheet-body'), /gilt nur für Lidl/);
  await chip(page, 'Kartoffeln').click(); assert.equal(await chip(page, 'Kartoffeln').getAttribute('aria-pressed'), 'true'); await page.fill('#article-find', 'zwieb'); await chip(page, 'Zwiebeln').click();
  assert.deepEqual(await places(), { kartoffel: 'b/gemuese', zwiebel: 'b/gemuese' }); await e.foot(); assert.match(await page.innerText('[data-do=shelf-items]'), /Kartoffeln, Zwiebeln/);
  await page.click('#undo'); assert.deepEqual(await places(), { kartoffel: 'b/gemuese' }); await page.click('#redo');
  await page.click('[data-do=shelf-done]'); await pick(page, 'a'); await page.click('[data-do=shelf-items]'); assert.match(await page.locator('#article-out [data-arg=kartoffel]').innerText(), /anderes Regal/); await page.click('text=Alle übrigen stehen hier');
  const p = await places(); assert.deepEqual([p.tomat, p.gurk, p.kartoffel], ['a/gemuese', 'a/gemuese', 'b/gemuese']); await e.foot(); await page.click('[data-do=leave] >> nth=0');
  await e.tab('Liste'); await page.click('[data-do=shop]'); assert.equal(await page.locator('.walk li h3', { hasText: 'Gemüse & Salat' }).count(), 2);
});

test('Eigene Abteilung füllen, teilen und auf einem anderen Handy importieren', async t => {
  const e = await enter(t, [market('m', 'Lidl', shelf('a', 3, 'gemuese'), shelf('b', 15)), market('n', 'Aldi', shelf('c', 3, 'gemuese'))], { permissions: ['clipboard-read', 'clipboard-write'] }); const { page } = e;
  await pick(page, 'b'); await page.click('[data-do=shelf-cats]'); await page.fill('#custom-name', 'Kartoffeln & Zwiebeln'); await page.click('#custom-add'); await e.foot(); await e.foot();
  await page.click('[data-do=shelf-items]'); assert.match(await page.innerText('.sheet-body'), /in jedem Markt/); await chip(page, 'Kartoffeln').click(); await page.fill('#article-find', 'Drachenei'); await page.click('text=Drachenei hier eintragen');
  await page.fill('#article-find', 'Süßkartoffeln'); await page.press('#article-find', 'Enter'); await chip(page, 'Drachenei').click(); await e.foot();
  const s = await e.state(); const id = s.custom[0].id; assert.deepEqual([s.learned.kartoffel, s.learned.susskartoffel, s.learned.drachenei, s.items[1].cat], [id, id, undefined, id]);
  await page.click('[data-do=leave] >> nth=0'); await page.click('[data-do=share-market] >> nth=0'); const text = await page.inputValue('#backup'); await page.click('#sheet [data-do=close]');
  await e.tab('Liste'); await page.locator('.items .name', { hasText: 'Kartoffeln' }).click(); const rows = page.locator('[data-do=item-place]'); assert.match(await rows.nth(0).innerText(), /Regal Kartoffeln & Zwiebeln/); assert.match(await rows.nth(1).innerText(), /Regal Gemüse & Salat/);
  const o = await open(t, { demo: false }); await o.add('Kartoffeln'); await o.tab('Märkte'); await o.page.click('text=Markt importieren'); await o.page.fill('#load-text', text); await o.page.click('#load-run');
  const r = await o.state(); assert.equal(r.items[0].cat, r.custom[0].id); await o.page.click('[data-do=edit-market]'); await o.page.click('#plan .seg.g-eigen'); assert.match(await o.page.innerText('[data-do=shelf-items]'), /Kartoffeln/);
});

test('Einzelnes Regal: Übliches steht schon da, Weiteres lässt sich dazustellen', async t => {
  const e = await enter(t, [market('m', 'Lidl', shelf('a', 3, 'gemuese'), shelf('b', 15, 'obst'))]); const { page } = e;
  await pick(page, 'b'); assert.match(await page.innerText('[data-do=shelf-items]'), /Alles aus Obst/); await page.click('[data-do=shelf-items]'); assert.equal(await chip(page, 'Bananen').count(), 1); assert.equal(await page.locator('#article-out [data-do=article-toggle]').count(), 0, 'nichts Fremdes vorgeschlagen'); await page.fill('#article-find', 'banan'); assert.match(await page.innerText('#article-out'), /Schon hier[^]*Bananen/);
  await page.fill('#article-find', 'tomat'); await chip(page, 'Tomaten').click(); await e.foot(); assert.match(await page.innerText('[data-do=shelf-items]'), /Alles aus Obst, dazu Tomaten/); assert.equal((await e.state()).items[0].cat, 'gemuese');
});
