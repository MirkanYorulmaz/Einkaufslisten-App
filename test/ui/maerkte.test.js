import test from 'node:test';
import { open, assert, wait } from './helper.js';

const editorOf = ({ page, state }) => {
  const at = async (x, y) => { await page.evaluate(() => window.scrollTo(0, 0)); const q = await page.locator('#plan').boundingBox(); const s = await state(); const m = s.stores.find(z => z.id === s.storeId); return [q.x + (x + 0.5) * q.width / m.w, q.y + (y + 0.5) * q.height / m.h]; };
  return {
    drag: async (a, b, steps = 3) => { await page.mouse.move(...await at(...a)); await page.mouse.down(); await page.mouse.move(...await at(...b), { steps }); await page.mouse.up(); },
    tap: async (x, y) => page.mouse.click(...await at(x, y)),
    shelf: async cat => { const s = await state(); return s.stores.find(z => z.id === s.storeId).shelves.find(r => r.cats.includes(cat)); },
    market: async () => { const s = await state(); return s.stores.find(z => z.id === s.storeId); },
  };
};
const enter = async (t, options) => { const ui = await open(t, options); await ui.tab('Märkte'); await ui.page.click('text=Einrichten'); return { ...ui, ...editorOf(ui) }; };

test('Neuer Markt aus Vorlage, Name bleibt beim Wechseln der Vorlage', async t => {
  const { page, foot, state } = await open(t, { demo: false });
  await page.click('[data-do=choose-market]'); await page.fill('#m-name', 'Lidl Berlin Neukölln'); await page.click('[data-arg=supermarkt]'); assert.equal(await page.inputValue('#m-name'), 'Lidl Berlin Neukölln');
  await foot(); assert.equal(await page.innerText('.bar h1'), 'Lidl Berlin Neukölln'); const s = await state(); assert.deepEqual([s.stores[0].w, s.storeId === s.stores[0].id, s.stores[0].sample], [30, true, false]);
  await page.click('text=Fertig'); assert.match(await page.innerText('#start'), /Lidl Berlin/);
});

test('Regal verschieben, stößt an Nachbarn, Größe ziehen', async t => {
  const e = await enter(t); const a = await e.shelf('tk');
  await e.drag([1, 22], [3, 22]); let b = await e.shelf('tk'); assert.equal(b.x, a.x + 2);
  await e.drag([3, 22], [6, 22]); b = await e.shelf('tk'); assert.equal(b.x, 2, 'nicht in das Wasserregal hinein');
  await e.drag([b.x + b.w - 0.5, b.y + b.h - 0.5], [b.x + b.w - 0.5, b.y + b.h + 1.5]); assert.equal((await e.shelf('tk')).h, b.h + 2);
  await e.drag([20, 29], [22, 29]); assert.equal((await e.market()).entry.x, 22); await e.drag([4, 29], [6, 29]); assert.equal((await e.market()).exit.x, 6);
});

test('Regal aufziehen, füllen, drehen, kopieren, löschen', async t => {
  const e = await enter(t); const { page } = e; const n = (await e.market()).shelves.length;
  await e.drag([10, 26], [13, 27]); await page.click('.cat[data-arg=fisch]'); await page.click('.cat[data-arg=obst]'); await page.click('.cat[data-arg=obst]'); await page.click('.cat[data-arg=tier]');
  await page.fill('#custom-name', 'Asia'); await page.click('#custom-add'); await e.foot();
  let s = (await e.market()).shelves.at(-1); assert.deepEqual([s.x, s.y, s.w, s.h, s.cats.length], [10, 26, 4, 2, 3]);
  await page.click('text=Reihenfolge umdrehen'); assert.equal((await e.market()).shelves.at(-1).cats[2], 'fisch');
  await page.click('[data-do=shelf-remove-cat] >> nth=0'); assert.equal((await e.market()).shelves.at(-1).cats.length, 2);
  await page.click('[data-do=shelf-cats]'); await page.click('[data-do=close] >> nth=0');
  await page.click('[data-do=shelf-turn]'); s = (await e.market()).shelves.at(-1); assert.deepEqual([s.w, s.h], [2, 4]);
  await page.click('text=Kopieren'); assert.equal((await e.market()).shelves.length, n + 2);
  await page.click('[data-do=shelf-delete]'); assert.equal((await e.market()).shelves.length, n + 1);
  await e.drag([8, 13], [18, 20]); assert.match(await e.toast(), /kein Platz/);
  await e.tap(12, 2); assert.match(await page.innerText('#panel'), /Passt der Aufbau/);
});

test('Rückgängig und Wiederholen Schritt für Schritt', async t => {
  const e = await enter(t); const { page } = e; const snap = async () => JSON.stringify(await e.market()); const states = [await snap()];
  const step = async f => { await f(); states.push(await snap()); };
  await step(() => page.click('[data-arg="w+"]'));
  await step(async () => { await page.click('[data-do=market-options]'); await page.fill('#m-rename', 'Anders'); await page.click('[data-form=rename] .btn'); });
  await step(async () => { await page.click('[data-do=market-options]'); await page.click('text=Plan spiegeln'); });
  await step(async () => { await page.locator('#plan [data-seg$="/saft"] rect').click(); await page.click('[data-do=shelf-delete]'); });
  assert.equal(new Set(states).size, 5); assert.ok(await page.isDisabled('#redo'));
  for (let i = 3; i >= 0; i--) { await page.click('#undo'); assert.equal(await snap(), states[i]); } assert.ok(await page.isDisabled('#undo'));
  for (let i = 1; i < 5; i++) { await page.click('#redo'); assert.equal(await snap(), states[i]); }
  await page.click('#undo'); await page.click('[data-arg="h+"]'); assert.ok(await page.isDisabled('#redo'), 'eine neue Änderung verwirft das Wiederholen');
});

test('Größe ändern, Grenzen, gedrückt halten', async t => {
  const e = await enter(t); const { page } = e;
  const hold = async (arg, ms) => { const b = await page.locator(`[data-arg="${arg}"]`).boundingBox(); await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await wait(ms); await page.mouse.up(); };
  await hold('h+', 1300); const h = (await e.market()).h; assert.ok(h >= 35, `nur ${h}`); await page.click('#undo'); assert.equal((await e.market()).h, 30, 'Halten zählt als ein Schritt');
  await hold('w-', 1300); assert.match(await e.toast(), /Kleiner geht es nicht/);
  const big = await enter(t, { state: { v: 1, stores: [{ id: 'm', name: 'Groß', w: 60, h: 60, entry: { x: 0, y: 59 }, exit: { x: 9, y: 59 } }], storeId: 'm' } }); await big.page.click('[data-arg="w+"]'); assert.match(await big.toast(), /Größer geht es nicht/);
});

test('Lupe: Ausschnitt schieben, Regal verschieben, Neues sichtbar', async t => {
  const e = await enter(t); const { page } = e; await e.tap(4, 6); await page.click('[data-do=zoom]'); await wait(50);
  await page.evaluate(() => { document.querySelector('.editbox').scrollTo(0, 0); }); const before = JSON.stringify(await e.market());
  const free = await page.evaluate(() => { const q = document.querySelector('#plan').getBoundingClientRect(); return [q.x + q.width * 2.9 / 24, q.y + q.height * 3 / 30]; });
  await page.mouse.move(...free); await page.mouse.down(); await page.mouse.move(free[0] - 50, free[1] - 20, { steps: 3 }); await page.mouse.up();
  assert.deepEqual(await page.evaluate(() => { const b = document.querySelector('.editbox'); return [b.scrollLeft, b.scrollTop]; }), [50, 20]); assert.equal(JSON.stringify(await e.market()), before);
  await page.mouse.click(free[0] - 50, free[1] - 20); assert.match(await page.innerText('#panel'), /Mit der Lupe/); await page.click('[data-do=zoom]');
});

test('Fehlende Abteilung bekommt ein Regal, Zugebautes wird gemeldet', async t => {
  const wall = (id, x, y, w, h, ...cats) => ({ id, x, y, w, h, cats });
  const e = await enter(t, { state: { v: 1, storeId: 'm', stores: [{ id: 'm', name: 'Eng', w: 12, h: 12, entry: { x: 0, y: 11 }, exit: { x: 11, y: 11 }, shelves: [wall('a', 5, 5, 1, 1, 'obst'), wall('b', 4, 4, 3, 1), wall('c', 4, 6, 3, 1), wall('d', 4, 5, 1, 1), wall('e', 6, 5, 1, 1)] }] } });
  assert.match(await e.page.innerText('#panel'), /zugebaut/); await e.page.click('[data-do=place-cat][data-arg=milch]'); assert.ok(await e.shelf('milch'));
  await e.page.click('[data-do=shelf-done]'); await e.page.click('[data-do=place-cat][data-arg=brot]'); assert.ok(await e.shelf('brot'));
});

test('Kein Platz mehr: Drehen, Kopieren und Hinzufügen melden sich', async t => {
  const rows = [0, 2, 4, 6].map((y, i) => ({ id: `s${i}`, x: 0, y, w: 8, h: 2, cats: i ? ['tk'] : ['obst'] })); rows[3].h = 1;
  const e = await enter(t, { state: { v: 1, storeId: 'm', stores: [{ id: 'm', name: 'Voll', w: 8, h: 8, entry: { x: 0, y: 7 }, exit: { x: 7, y: 7 }, shelves: [...rows, { id: 'z', x: 1, y: 7, w: 6, h: 1, cats: ['brot'] }] }] } });
  await e.page.click('[data-do=place-cat] >> nth=0'); assert.match(await e.toast(), /Kein Platz mehr/); await e.tap(3, 1); await e.page.click('text=Drehen'); assert.match(await e.toast(), /Zum Drehen/); await e.page.click('text=Kopieren'); assert.match(await e.toast(), /Kopie/);
});

test('Duplizieren ist unabhängig und nimmt festgelegte Plätze mit', async t => {
  const { page, tab, row, foot, state } = await open(t);
  await row('Bananen').locator('.name').click(); await page.click('[data-do=item-place]'); await page.click('.pick [data-seg$="/brot"]');
  await tab('Märkte'); await page.click('[data-do=copy-market]'); await page.fill('#m-name', 'Lidl Kreuzberg'); await foot(); const first = JSON.stringify((await state()).stores[0]);
  await page.click('[data-do=market-options]'); await page.click('text=Plan spiegeln'); await page.click('[data-do=leave] >> nth=0');
  const s = await state(); assert.equal(JSON.stringify(s.stores[0]), first); assert.equal(s.storeId, s.stores[1].id); const [shelf, cat] = Object.values(s.stores[1].places)[0].split('/'); assert.ok(s.stores[1].shelves.some(r => r.id === shelf && r.cats.includes(cat)));
  await page.click('text=Auswählen'); assert.equal((await state()).storeId, s.stores[0].id); await tab('Liste'); await page.click('[data-do=choose-market]'); await page.click('.option >> nth=1'); assert.equal((await state()).storeId, s.stores[1].id);
});

test('Markt löschen, auch den letzten', async t => {
  const e = await enter(t); await e.page.click('[data-do=market-options]'); await e.page.click('text=Markt löschen'); await e.page.click('[data-do=confirm-yes]');
  const s = await e.state(); assert.deepEqual([s.stores.length, s.storeId], [0, null]); assert.match(await e.page.innerText('#app'), /Lege deinen Markt an/); await e.tab('Liste'); await e.page.click('[data-do=shop]'); assert.equal(await e.page.innerText('#sheet-title'), 'Neuer Markt');
});

test('Teilen und Importieren als Text', async t => {
  const { page, tab, foot, state, toast } = await open(t, { permissions: ['clipboard-read', 'clipboard-write'] });
  await tab('Märkte'); await page.click('[data-do=share-market]'); await foot(); await wait(100); const text = await page.evaluate(() => navigator.clipboard.readText()); assert.match(text, /LL1:/); await page.click('[data-do=close]');
  await page.click('text=Markt importieren'); await page.fill('#load-text', 'Lidl'); assert.match(await page.innerText('#load-out'), /suchen kann die App/); await page.fill('#load-text', 'Lidl\nBerlin'); assert.match(await page.innerText('#load-out'), /kein Marktplan/);
  await page.fill('#load-text', text.slice(0, -30)); assert.match(await page.innerText('#load-out'), /unvollständig/); assert.ok(await page.isDisabled('#load-run'));
  await page.fill('#load-text', `${text}\n${text}`); assert.equal(await page.innerText('#load-run'), '2 Märkte hinzufügen'); await page.click('#load-run'); assert.deepEqual((await state()).stores.map(m => m.name), ['Lidl Neukölln', 'Lidl Neukölln (2)', 'Lidl Neukölln (3)']);
  await page.click('[data-do=toast-undo]'); assert.equal((await state()).stores.length, 1); await page.click('text=Markt importieren'); await page.fill('#load-text', text); await page.click('#load-run'); assert.match(await toast(), /hinzugefügt/);
  await tab('Märkte'); await page.click('text=Alle Märkte teilen'); assert.equal((await page.inputValue('#backup')).match(/LL1:/g).length, 2); await page.click('[data-do=close]');
  await page.click('text=Markt importieren'); await page.fill('#load-text', 'Aldi Süd'); await page.click('text=Markt anlegen'); assert.equal(await page.inputValue('#m-name'), 'Aldi Süd');
});
test('Zwei Märkte: jeder merkt sich seinen eigenen Platz', async t => {
  const e = await open(t); const { page } = e; const st = async () => (await e.state()).stores.map(m => Object.keys(m.places).length);
  await e.tab('Märkte'); await page.click('[data-do=copy-market]'); await page.fill('#m-name', 'Lidl Kreuzberg'); await e.foot(); await page.click('[data-do=leave]');
  await e.tab('Liste'); await e.row('Bananen').locator('.name').click(); assert.equal(await page.locator('[data-do=item-place]').count(), 2); await page.click('[data-do=item-place] >> nth=1'); const before = await st(); await page.click('.pick [data-seg$="/brot"]');
  assert.match(await e.toast(), /^Gemerkt für /); const after = await st(); assert.equal(after.reduce((a, b) => a + b), before.reduce((a, b) => a + b) + 1);
  await e.row('Bananen').locator('.name').click(); const rows = page.locator('[data-do=item-place]'); assert.doesNotMatch(await rows.nth(0).innerText(), /von dir festgelegt/); assert.match(await rows.nth(1).innerText(), /Brot & Backwaren, von dir festgelegt/);
  await rows.nth(1).click(); await page.click('[data-do=place-reset]'); assert.doesNotMatch(await rows.nth(1).innerText(), /festgelegt/); assert.deepEqual(await st(), before);
});
