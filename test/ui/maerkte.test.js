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
  await page.click('[data-do=choose-market]'); await page.click('[data-do=new-market]'); await page.fill('#m-name', 'Mein Supermarkt'); await page.click('.choice [data-arg=discounter]'); await page.click('[data-arg=supermarkt]'); assert.equal(await page.inputValue('#m-name'), 'Mein Supermarkt');
  await foot(); assert.equal(await page.innerText('.bar h1'), 'Mein Supermarkt'); const s = await state(); assert.deepEqual([s.stores[0].w, s.storeId === s.stores[0].id, s.stores[0].sample], [30, true, false]);
  await page.click('text=Fertig'); assert.match(await page.innerText('#start'), /Mein Supermarkt/);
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
  await page.fill('#custom-name', 'Asia'); await page.click('#custom-add'); await e.foot(); await e.foot();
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
  await step(async () => { await page.locator('#plan [data-seg$="/saft"] rect:not(.hit)').click(); await page.click('[data-do=shelf-delete]'); });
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
  const free = await page.evaluate(() => { const q = document.querySelector('#plan').getBoundingClientRect(); return [q.x + q.width * 2.9 / 24, q.y + q.height * 9 / 30]; });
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
  await tab('Märkte'); await page.click('[data-do=copy-market]'); await page.fill('#m-name', 'Markt am Eck'); await foot(); const first = JSON.stringify((await state()).stores[0]);
  await page.click('[data-do=market-options]'); await page.click('text=Plan spiegeln'); await page.click('[data-do=leave] >> nth=0');
  const s = await state(); assert.equal(JSON.stringify(s.stores[0]), first); assert.equal(s.storeId, s.stores[1].id); const [shelf, cat] = Object.values(s.stores[1].places)[0].split('/'); assert.ok(s.stores[1].shelves.some(r => r.id === shelf && r.cats.includes(cat)));
  await page.click('text=Auswählen'); assert.equal((await state()).storeId, s.stores[0].id); await tab('Liste'); await page.click('[data-do=choose-market]'); await page.click('.option >> nth=1'); assert.equal((await state()).storeId, s.stores[1].id);
});

test('Markt löschen, auch den letzten', async t => {
  const e = await enter(t); await e.page.click('[data-do=market-options]'); await e.page.click('text=Markt löschen'); await e.page.click('[data-do=confirm-yes]');
  const s = await e.state(); assert.deepEqual([s.stores.length, s.storeId], [0, null]); assert.match(await e.page.innerText('#app'), /Lege deinen Markt an/); await e.tab('Liste'); await e.page.click('[data-do=choose-market]'); await e.page.click('[data-do=new-market]'); assert.equal(await e.page.innerText('#sheet-title'), 'Neuer Markt');
});

test('Teilen und Importieren als Text', async t => {
  const { page, tab, state, toast } = await open(t, { permissions: ['clipboard-read', 'clipboard-write'] });
  await tab('Märkte'); await page.click('[data-do=share-market]'); await page.click('[data-do=copy-backup]'); await wait(100); const text = await page.evaluate(() => navigator.clipboard.readText()); assert.match(text, /LL1:/); await page.click('[data-do=close]');
  await page.click('text=Markt importieren'); await page.fill('#load-text', 'Lidl'); assert.match(await page.innerText('#load-out'), /suchen kann die App/); await page.fill('#load-text', 'Lidl\nBerlin'); assert.match(await page.innerText('#load-out'), /kein Marktplan/);
  await page.fill('#load-text', text.slice(0, -30)); assert.match(await page.innerText('#load-out'), /unvollständig/); assert.ok(await page.isDisabled('#load-run'));
  await page.fill('#load-text', `${text}\n${text}`); assert.equal(await page.innerText('#load-run'), '2 Märkte hinzufügen'); await page.click('#load-run'); assert.deepEqual((await state()).stores.map(m => m.name), ['Mein Supermarkt', 'Mein Supermarkt (2)', 'Mein Supermarkt (3)']);
  await page.click('[data-do=toast-undo]'); assert.equal((await state()).stores.length, 1); await page.click('text=Markt importieren'); await page.fill('#load-text', text); await page.click('#load-run'); assert.match(await toast(), /hinzugefügt/);
  await tab('Märkte'); await page.click('text=Alle Märkte teilen'); assert.equal((await page.inputValue('#backup')).match(/LL1:/g).length, 2); await page.click('[data-do=close]');
  await page.click('text=Markt importieren'); await page.fill('#load-text', 'Aldi Süd'); await page.click('text=Markt anlegen'); assert.equal(await page.inputValue('#m-name'), 'Aldi Süd');
});
test('Zwei Märkte: jeder merkt sich seinen eigenen Platz', async t => {
  const e = await open(t); const { page } = e; const st = async () => (await e.state()).stores.map(m => Object.keys(m.places).length);
  await e.tab('Märkte'); await page.click('[data-do=copy-market]'); await page.fill('#m-name', 'Markt am Eck'); await e.foot(); await page.click('[data-do=leave]');
  await e.tab('Liste'); await e.row('Bananen').locator('.name').click(); assert.equal(await page.locator('[data-do=item-place]').count(), 2); await page.click('[data-do=item-place] >> nth=1'); const before = await st(); await page.click('.pick [data-seg$="/brot"]');
  assert.match(await e.toast(), /^Gemerkt für /); const after = await st(); assert.equal(after.reduce((a, b) => a + b), before.reduce((a, b) => a + b) + 1);
  await e.row('Bananen').locator('.name').click(); const rows = page.locator('[data-do=item-place]'); assert.doesNotMatch(await rows.nth(0).innerText(), /von dir festgelegt/); assert.match(await rows.nth(1).innerText(), /Brot & Backwaren, von dir festgelegt/);
  await rows.nth(1).click(); await page.click('[data-do=place-reset]'); assert.doesNotMatch(await rows.nth(1).innerText(), /festgelegt/); assert.deepEqual(await st(), before);
});
test('Regal schräg stellen, ziehen, drehen, kopieren und wieder gerade', async t => {
  const e = await open(t); const { page } = e; await e.tab('Märkte'); await page.click('text=Neuer Markt'); await page.fill('#m-name', 'Mein Drogeriemarkt'); await page.click('.choice [data-arg=discounter]'); await page.click('text=Leerer Raum'); await e.foot(); await page.waitForSelector('#plan');
  const shelf = async () => (await e.state()).stores.find(m => m.name === 'Mein Drogeriemarkt').shelves[0]; const lean = d => page.click(`[data-do=shelf-lean][data-arg="${d}"]`); const at = async (x, y) => page.evaluate(([a, b]) => { window.scrollTo(0, 0); const r = document.querySelector('#plan').getBoundingClientRect(); return [r.left + a / 24 * r.width, r.top + b / 30 * r.height]; }, [x, y]);
  const drag = async (a, b) => { const [x0, y0] = await at(...a); const [x1, y1] = await at(...b); await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2); await page.mouse.move(x1, y1); await page.mouse.up(); };
  await page.click('.catlist [data-do=place-cat] >> nth=0'); await page.click('[data-do=shelf-turn]'); let s = await shelf(); assert.deepEqual([s.w, s.h, s.a], [4, 2, undefined]);
  for (let i = 0; i < 3; i++) await lean(15); assert.equal((await shelf()).a, 45); assert.ok(await page.isDisabled('[data-do=shelf-lean][data-arg="15"]')); assert.match(await page.innerText('.lean'), /45°/); s = await shelf(); const mid = [s.x + s.w / 2, s.y + s.h / 2];
  const r = Math.SQRT1_2; const corner = [mid[0] + (s.w - s.h) / 2 * r, mid[1] + (s.w + s.h) / 2 * r]; await drag(corner, [corner[0] + 3 * r, corner[1] + 3 * r]); let n = await shelf(); assert.deepEqual([n.w, n.h, n.a], [7, 2, 45], 'länger in Richtung des Regals');
  await drag([n.x + n.w / 2, n.y + n.h / 2], [n.x + n.w / 2 - 3, n.y + n.h / 2 + 2]); const m = await shelf(); assert.deepEqual([m.x, m.y], [n.x - 3, n.y + 2]);
  await page.click('[data-do=shelf-turn]'); n = await shelf(); assert.deepEqual([n.w, n.h, n.a], [2, 7, 45]); await page.click('[data-do=shelf-copy]'); assert.equal((await e.state()).stores.find(x => x.name === 'Mein Drogeriemarkt').shelves[1].a, 45); await page.click('[data-do=shelf-delete]');
  const [x, y] = await at(n.x + n.w / 2, n.y + n.h / 2); await page.mouse.click(x, y); for (let i = 0; i < 6; i++) await lean(-15); assert.equal((await shelf()).a, -45); for (let i = 0; i < 3; i++) await lean(15); n = await shelf(); assert.equal(n.a, undefined); assert.ok(Number.isInteger(n.x) && Number.isInteger(n.y)); await page.click('#undo'); assert.equal((await shelf()).a, -15);
});
test('Drogeriemarkt: Vorlage mit schrägen Regalen, Weg führt hindurch', async t => {
  const e = await open(t, { demo: false }); const { page } = e; await e.add('Shampoo, Windeln, Müsli, Katzenfutter, Spülmittel, Chips'); await e.tab('Märkte'); await page.click('[data-do=new-market]'); await page.fill('#m-name', 'dm'); await page.click('.choice [data-arg=discounter]'); await page.click('text=Drogeriemarkt'); await e.foot(); await page.click('[data-do=leave]');
  await e.tab('Liste'); await page.click('[data-do=shop]'); assert.doesNotMatch(await page.innerText('.walk'), /Platz unbekannt/); await page.click('.mini'); assert.ok(await page.locator('dialog .stop').count() >= 5);
});
test('Kein Platz für die Schräge: Regal bleibt, wie es ist', async t => {
  const wide = { v: 1, stores: [{ id: 'm1', name: 'Eng', w: 24, h: 8, entry: { x: 0, y: 7 }, exit: { x: 23, y: 7 }, shelves: [{ id: 's1', x: 1, y: 2, w: 20, h: 2, cats: ['obst'] }] }] };
  const e = await open(t, { state: wide }); const { page } = e; await e.tab('Märkte'); await page.click('[data-do=edit-market]'); await page.click('#plan [data-seg]'); await page.click('[data-do=shelf-lean][data-arg="15"]'); await page.click('[data-do=shelf-lean][data-arg="15"]'); assert.match(await e.toast(), /Schräg passt das Regal nirgends/);
});
test('Am Regal selbst drehen und vergrößern', async t => {
  const e = await open(t); const { page } = e; await e.tab('Märkte'); await page.click('text=Neuer Markt'); await page.fill('#m-name', 'dm'); await page.click('.choice [data-arg=discounter]'); await page.click('text=Leerer Raum'); await e.foot(); await page.waitForSelector('#plan'); await page.click('.catlist [data-do=place-cat] >> nth=0');
  const shelf = async () => (await e.state()).stores.find(m => m.name === 'dm').shelves[0]; const spot = async kind => { await page.evaluate(() => window.scrollTo(0, 0)); const b = await page.locator(`[data-grip=${kind}] circle >> nth=1`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const cell = await page.evaluate(() => document.querySelector('#plan').getBoundingClientRect().width / 24); const s0 = await shelf(); assert.deepEqual([s0.w, s0.h], [2, 4]);
  let [x, y] = await spot('size'); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 2 * cell); await page.mouse.move(x, y + 4 * cell); await page.mouse.up(); assert.deepEqual([(await shelf()).w, (await shelf()).h], [2, 8]);
  const spin = async deg => { const s = await shelf(); const r = await page.evaluate(() => { const b = document.querySelector('#plan').getBoundingClientRect(); return [b.left, b.top]; }); const c = [r[0] + (s.x + s.w / 2) * cell, r[1] + (s.y + s.h / 2) * cell]; [x, y] = await spot('turn'); const R = Math.hypot(x - c[0], y - c[1]); const a0 = Math.atan2(y - c[1], x - c[0]); await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 6; i++) { const a = a0 + deg * i / 6 * Math.PI / 180; await page.mouse.move(c[0] + R * Math.cos(a), c[1] + R * Math.sin(a)); } const label = await page.locator('.tilt text').textContent({ timeout: 500 }).catch(() => ''); await page.mouse.up(); return label; };
  assert.equal(await spin(30), '30°'); let s = await shelf(); assert.deepEqual([s.w, s.h, s.a], [2, 8, 30]); assert.equal(await page.locator('.tilt').count(), 0, 'Anzeige nur beim Drehen'); assert.match(await page.innerText('.lean'), /30°/);
  await spin(60); s = await shelf(); assert.deepEqual([s.w, s.h, s.a], [8, 2, undefined]); assert.ok(Number.isInteger(s.x) && Number.isInteger(s.y)); await page.click('#undo'); assert.equal((await shelf()).a, 30); await page.click('#undo'); assert.equal((await shelf()).a, undefined);
});

test('Eigene Abteilung: Farbe, Symbol und Name beim Anlegen und danach', async t => {
  const e = await enter(t); const { page } = e; const own = async () => (await e.state()).custom[0];
  await e.drag([10, 26], [11, 27]); await page.fill('#custom-name', 'Haarpflege'); await page.click('#custom-add'); assert.equal(await page.innerText('#sheet-title'), 'Abteilung bearbeiten');
  await page.click('[aria-label=Rosa]'); await page.fill('#pic-find', 'flasche'); await page.click('.face:visible >> nth=0'); const icon = await page.getAttribute('.face[aria-pressed=true]', 'data-arg'); await e.foot();
  assert.deepEqual([(await own()).group, (await own()).icon], ['suess', icon]); assert.equal(await page.innerText('#sheet-title'), 'Was steht hier?'); assert.equal(await page.locator('.cat.g-suess[aria-pressed=true]').count(), 1);
  await page.fill('#custom-name', 'Haarpflege'); await page.click('#custom-add'); assert.equal((await e.market()).shelves.at(-1).cats.length, 1, 'bleibt im Regal'); await e.foot();
  const seg = page.locator('#plan .seg.g-suess[data-seg$="/' + (await own()).id + '"]'); assert.equal(await seg.locator('svg').count(), 1, 'zu klein für Schrift, deshalb das Zeichen');
  await page.click('text=Haarpflege bearbeiten'); await page.fill('#cat-name', 'Obst'); await e.foot(); assert.match(await e.toast(), /gibt es schon/); await page.fill('#cat-name', 'Haar'); await page.click('[aria-label=Blau]'); await e.foot(); assert.equal(await e.isOpen(), false);
  assert.deepEqual([(await own()).name, (await own()).group, (await own()).icon], ['Haar', 'kuehl', icon]); assert.equal(await page.locator('#plan .seg.g-kuehl text:text-is("Haar")').count(), 1);
  await page.click('text=Haar bearbeiten'); await page.click('[aria-label=Gelb]'); await page.click('#sheet [data-do=close]'); assert.equal((await own()).group, 'kuehl', 'X verwirft');
});

test('Gedrückt halten auf einem Regal öffnet das Menü, Ziehen verschiebt weiter', async t => {
  const e = await enter(t); const { page } = e; const count = async () => (await e.market()).shelves.length; const n = await count(); const title = () => page.innerText('#sheet-title');
  const hold = async (cat, [dx, dy] = [0, 0]) => {
    await page.evaluate(() => window.scrollTo(0, 0)); const b = await page.locator(`#plan [data-seg$="/${cat}"] >> nth=0`).boundingBox(); const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 3, y + 2); if (dx || dy) await page.mouse.move(x + dx, y + dy, { steps: 4 }); await wait(1150); await page.mouse.up();
  };
  const before = await e.shelf('fisch'); await hold('fisch'); assert.equal(await title(), 'Fisch'); assert.deepEqual(await e.shelf('fisch'), before, 'Zittern verschiebt nichts'); assert.equal(await page.locator('#sheet [data-do=cat-edit]').count(), 0);
  await page.click('text=Fisch aus dem Regal nehmen'); assert.equal(await e.shelf('fisch'), undefined); await page.click('[data-do=toast-undo]'); assert.deepEqual(await e.shelf('fisch'), before);
  await hold('tk'); await page.click('text=Regal kopieren'); assert.equal(await count(), n + 1); assert.equal(await e.isOpen(), false);
  await hold('brot'); await page.click('text=Regal löschen'); assert.equal(await count(), n); assert.equal(await e.toast(), 'Regal gelöscht | Rückgängig'); await page.click('[data-do=toast-undo]'); assert.equal(await count(), n + 1);
  await hold('brot'); await page.click('text=Abteilungen im Regal auswählen'); await page.fill('#custom-name', 'Asia'); await page.click('#custom-add'); await e.foot(); await e.foot();
  await hold((await e.state()).custom[0].id); assert.equal(await title(), 'Asia'); await page.click('text=Name, Farbe und Symbol'); await page.fill('#cat-name', 'Asien'); await e.foot(); assert.equal(await title(), 'Asien'); await page.click('#sheet [data-do=close]');
  const at = await e.shelf('milch'); await hold('milch', [45, 0]); assert.equal(await e.isOpen(), false, 'wer zieht, will verschieben'); assert.ok((await e.shelf('milch')).x >= at.x);
});

test('Gedrückt halten mit dem Finger: Loslassen tippt im Menü nichts an', async t => {
  const e = await enter(t); const { page } = e; const touch = await page.context().newCDPSession(page); const n = (await e.market()).shelves.length;
  for (const cat of ['brot', 'obst', 'tk', 'wasser']) {
    const b = await page.locator(`#plan [data-seg$="/${cat}"] >> nth=0`).boundingBox();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] }); await wait(1150); await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(100);
    assert.ok(await e.isOpen(), cat); assert.match(await page.innerText('.sheet-body'), /Regal kopieren/); await page.tap('#sheet [data-do=close]'); assert.equal(await e.isOpen(), false); await wait(100);
  }
  assert.equal((await e.market()).shelves.length, n);
});

test('Haltedauer: eine Sekunde, in den Einstellungen änderbar', async t => {
  const e = await open(t); const { page, state } = e; const label = () => page.inputValue('#hold-secs');
  const hold = async ms => { await e.tab('Märkte'); await page.click('text=Einrichten'); const b = await page.locator('#plan [data-seg$="/tk"]').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await wait(ms); await page.mouse.up(); const on = await e.isOpen(); if (on) await page.click('#sheet [data-do=close]'); await page.click('.bar [data-do=leave]'); await e.tab('Liste'); return on; };
  const type = async text => { await page.fill('#hold-secs', text); await page.press('#hold-secs', 'Enter'); return label(); }; const saved = async () => (await state()).opts.hold;
  assert.equal(await hold(750), false, 'eine Sekunde ist noch nicht um'); await page.click('[data-do=settings]'); assert.equal(await label(), '1');
  assert.equal(await type('0,65'), '0,65'); assert.equal(await saved(), 650); await page.click('#sheet [data-do=close]'); assert.equal(await hold(850), true); assert.equal(await hold(450), false);
  await page.click('[data-do=settings]'); assert.equal(await label(), '0,65'); await page.click('[aria-label="Länger halten"]'); assert.equal(await label(), '0,75'); await page.click('[aria-label="Kürzer halten"]'); assert.equal(await label(), '0,5');
  assert.equal(await type('0.8 s'), '0,8'); assert.equal(await type('9'), '3'); assert.match(await e.toast(), /0,3 bis 3 Sekunden/); assert.ok(await page.isDisabled('[aria-label="Länger halten"]')); assert.equal(await type('0'), '0,3'); assert.ok(await page.isDisabled('[aria-label="Kürzer halten"]'));
  assert.equal(await type('kurz'), '0,3'); assert.equal(await type(''), '0,3'); await page.fill('#hold-secs', '1,2'); await page.click('#sheet [data-do=close]'); assert.equal(await e.isOpen(), false); assert.equal(await saved(), 1200);
});
