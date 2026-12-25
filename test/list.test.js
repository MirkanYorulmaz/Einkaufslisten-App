import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../www/js/list.js';
import { parseList, formatAmounts } from '../www/js/parse.js';
import { demo } from '../www/js/demo.js';

const names = s => s.items.map(i => i.name).sort();
const amount = (s, name) => formatAmounts(s.items.find(i => i.name === name).parts);

test('Rezept kommt mit Mengen dazu und geht rückstandsfrei wieder weg', () => {
  const s = L.fresh();
  L.addItems(s, parseList('100 g Mehl, Brot'));
  const r = L.saveRecipe(s, null, { name: 'Teig', portions: 2, text: '200 g Mehl\n3 Eier' });
  L.setRecipe(s, r, 4);
  assert.equal(amount(s, 'Mehl'), '500 g'); assert.equal(amount(s, 'Eier'), '6');
  L.setRecipe(s, r, 2); assert.equal(amount(s, 'Mehl'), '300 g');
  L.setRecipe(s, r, 0);
  assert.deepEqual(names(s), ['Brot', 'Mehl']); assert.equal(amount(s, 'Mehl'), '100 g'); assert.deepEqual(s.onList, {});
});

test('Abgewählte Zutaten bleiben weg, auch nach dem Bearbeiten', () => {
  const s = L.fresh();
  const r = L.saveRecipe(s, null, { name: 'Teig', portions: 1, text: 'Mehl\nSalz' });
  r.ings[1].skip = true;
  L.setRecipe(s, r, 1); assert.deepEqual(names(s), ['Mehl']);
  L.saveRecipe(s, r.id, { name: 'Teig', portions: 1, text: 'Mehl\nSalz\nHefe' });
  assert.deepEqual(names(s), ['Hefe', 'Mehl']);
});

test('Gleiche Artikel werden eins, Abgehaktes beginnt neu', () => {
  const s = L.fresh();
  L.addItems(s, parseList('Tomaten\n2 Tomate')); assert.equal(s.items.length, 1); assert.equal(amount(s, 'Tomaten'), '2');
  s.items[0].done = 5; L.addItems(s, parseList('3 Tomaten'));
  assert.equal(amount(s, 'Tomaten'), '3'); assert.equal(s.items[0].done, 0);
});

test('Gelernte Abteilung gilt beim nächsten Mal', () => {
  const s = L.fresh(); const [i] = L.addItems(s, parseList('Zorbfix')); assert.equal(i.cat, null);
  L.teach(s, i, 'haushalt'); L.removeItem(s, i.id);
  assert.equal(L.addItems(s, parseList('zorbfix'))[0].cat, 'haushalt');
});

test('Nach dem Einkauf bleibt nur Offenes', () => {
  const s = L.fresh(); L.addItems(s, parseList('Milch, Brot')); s.items[0].done = 1; L.finish(s); assert.deepEqual(names(s), ['Brot']);
});

test('Sicherung: vollständig hin und zurück, Unsinn wird abgewiesen', () => {
  const s = demo(); const back = L.clean(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back, JSON.parse(JSON.stringify(s)));
  assert.throws(() => L.clean({ hallo: 1 })); assert.throws(() => L.clean(null));
  const odd = L.clean({ v: 1, items: [{ name: 5 }, null, { name: 'Ok', parts: 'x' }], stores: [{ name: 'M', w: 1e9, shelves: [{ x: -5, w: 'a' }, null] }], onList: { nix: 3 }, recipes: 7 });
  assert.equal(odd.items.length, 1); assert.equal(odd.stores[0].w, 60); assert.deepEqual(odd.onList, {});
});

test('Regale dürfen sich, Eingang und Rand nicht überdecken', () => {
  const m = demo().stores[0]; const a = m.shelves[0];
  assert.ok(L.fits(m, a)); assert.ok(!L.fits(m, { ...a, id: 'neu' })); assert.ok(!L.fits(m, { id: 'n', x: m.entry.x, y: m.entry.y, w: 1, h: 1 })); assert.ok(!L.fits(m, { id: 'n', x: -1, y: 14, w: 1, h: 1 }));
});

test('Größe ändern: Wände wandern mit, nichts überlappt', () => {
  let m = demo().stores[0]; const start = m; const wall = s => m.shelves.filter(x => x[s === 'w' ? 'x' : 'y'] + x[s] === m[s]).length;
  const right = wall('w'); assert.ok(right > 0);
  for (let i = 0; i < 6; i++) m = L.resized(m, 'w', 1);
  for (let i = 0; i < 5; i++) m = L.resized(m, 'h', 1);
  assert.deepEqual([m.w, m.h, m.entry.y, m.exit.y, wall('w')], [30, 35, 34, 34, right]);
  for (let i = 0; i < 6; i++) m = L.resized(m, 'w', -1);
  for (let i = 0; i < 5; i++) m = L.resized(m, 'h', -1);
  assert.deepEqual(m, start);
  let last = m; while (m) { last = m; assert.ok(m.shelves.every(s => L.fits(m, s))); m = L.resized(m, 'w', -1); }
  assert.ok(last.w >= 8);
  m = start; for (let i = 0; i < 80 && m; i++) { last = m; m = L.resized(m, 'w', 1); } assert.equal(last.w, 60);
});
