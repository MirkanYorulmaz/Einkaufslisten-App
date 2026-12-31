import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../www/js/list.js';
import { parseList, formatAmounts } from '../../www/js/parse.js';
import { stepAmount, parseAmounts } from '../../www/js/parse.js';
import { demo } from '../../www/js/demo.js';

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
  assert.deepEqual(names(s), ['Brot', 'Mehl']); assert.equal(amount(s, 'Mehl'), '100 g'); assert.deepEqual(Object.keys(s.onList), []);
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
  assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(s)));
  assert.throws(() => L.clean({ hallo: 1 })); assert.throws(() => L.clean(null));
  const odd = L.clean({ v: 1, items: [{ name: 5 }, null, { name: 'Ok', parts: 'x' }], stores: [{ name: 'M', w: 1e9, shelves: [{ x: -5, w: 'a' }, null] }], onList: { nix: 3 }, recipes: 7 });
  assert.equal(odd.items.length, 1); assert.equal(odd.stores[0].w, 96); assert.deepEqual(Object.keys(odd.onList), []);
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
  m = start; for (let i = 0; i < 80 && m; i++) { last = m; m = L.resized(m, 'w', 1); } assert.equal(last.w, 96);
});

test('Menge hoch und runter', () => {
  const s = L.fresh(); const [m] = L.addItems(s, parseList('2 Milch')); const [k] = L.addItems(s, parseList('Kaffee')); const [d] = L.addItems(s, parseList('1 Dose Mais')); const [l] = L.addItems(s, parseList('250 g Linsen'));
  assert.ok(L.stepItem(s, m, -1)); assert.equal(amount(s, 'Milch'), '1'); assert.equal(L.stepItem(s, m, -1), false); assert.equal(amount(s, 'Milch'), '1');
  L.stepItem(s, k, 1); assert.equal(amount(s, 'Kaffee'), '2'); L.stepItem(s, d, 1); assert.equal(amount(s, 'Mais'), '2 Dosen');
  L.stepItem(s, l, 1); assert.equal(amount(s, 'Linsen'), '300 g'); assert.ok(L.stepItem(s, l, -1)); assert.equal(amount(s, 'Linsen'), '250 g');
  const [b] = L.addItems(s, parseList('3 EL Butter')); L.stepItem(s, b, -1); assert.equal(amount(s, 'Butter'), '2 EL'); L.stepItem(s, b, -1); assert.equal(L.stepItem(s, b, -1), false); assert.equal(amount(s, 'Butter'), '1 EL');
  const [z] = L.addItems(s, parseList('1 TL Minze')); L.addItems(s, parseList('1 EL Minze')); assert.equal(amount(s, 'Minze'), '1 TL + 1 EL'); assert.ok(L.stepItem(s, z, -1)); assert.equal(amount(s, 'Minze'), '1 EL'); assert.equal(L.stepItem(s, z, -1), false);
  assert.deepEqual([stepAmount({ n: 250, u: 'g' }, -1), stepAmount({ n: 500, u: 'g' }, 1), stepAmount({ n: 500, u: 'g' }, -1), stepAmount({ n: 10, u: 'g' }, -1), stepAmount({ n: 100, u: 'ml' }, -1), stepAmount({ n: 1.5, u: '' }, -1)], [200, 600, 450, 0, 90, 0.5]);
  assert.deepEqual(parseAmounts('1 + 2 Dosen'), [{ n: 1, u: '' }, { n: 2, u: 'Dose' }]); assert.deepEqual(parseAmounts('1,5 kg'), [{ n: 1500, u: 'g' }]); assert.equal(parseAmounts('viel'), null); assert.deepEqual(parseAmounts(' '), []);
});

test('Geänderte Mengen bleiben dem Rezept zugeordnet', () => {
  const s = L.fresh(); L.addItems(s, parseList('1 Zwiebel'));
  const r = L.saveRecipe(s, null, { name: 'Suppe', portions: 1, text: '2 Zwiebeln\n1 kg Linsen' }); L.setRecipe(s, r, 1);
  const z = s.items[0]; const li = s.items[1]; assert.equal(amount(s, 'Zwiebel'), '3');
  L.stepItem(s, z, -1); assert.equal(amount(s, 'Zwiebel'), '2'); assert.deepEqual(z.parts.map(p => p.src), [`r:${r.id}`]);
  L.stepItem(s, z, 1); L.setAmounts(s, li, [{ n: 700, u: 'g' }]); assert.equal(amount(s, 'Linsen'), '700 g');
  L.setRecipe(s, r, 0); assert.deepEqual(names(s), ['Zwiebel']); assert.equal(amount(s, 'Zwiebel'), '1');
});

test('Laufender Einkauf übersteht Neustart und endet sauber', () => {
  const s = demo(); s.trip = true; const back = L.clean(JSON.parse(JSON.stringify(s))); assert.equal(back.trip, true);
  L.finish(back); assert.equal(back.trip, false); assert.equal(back.items.length, s.items.length);
  assert.equal(L.clean({ v: 1, trip: true }).trip, true, 'auch ohne Markt');
  s.storeId = null; assert.equal(L.clean(JSON.parse(JSON.stringify(s))).storeId, null, 'bewusst ohne Markt'); delete s.storeId; assert.equal(L.clean(s).storeId, s.stores[0].id);
});

test('Rezept ändern: Gekauftes bleibt im Wagen, solange die Menge reicht', () => {
  const s = L.fresh(); L.addItems(s, parseList('3 Eier')); const text = '200 g Mehl\n2 Eier';
  const r = L.saveRecipe(s, null, { name: 'Teig', portions: 2, text }); L.setRecipe(s, r, 2);
  const eggs = s.items.find(i => i.name === 'Eier'); eggs.done = 5;
  L.saveRecipe(s, r.id, { name: 'Teig neu', portions: 2, text }); assert.equal(eggs.done, 5); assert.equal(formatAmounts(eggs.parts), '5'); assert.equal(s.onList[r.id], 2);
  L.setRecipe(s, r, 4); assert.equal(eggs.done, 0); assert.equal(formatAmounts(eggs.parts), '7');
  for (const i of s.items) i.done = 5;
  L.setRecipe(s, r, 2); assert.ok(s.items.every(i => i.done)); assert.equal(s.onList[r.id], 2, 'alles im Wagen, Rezept bleibt auf der Liste');
});

test('Verweise auf fehlende Abteilungen werden neu einsortiert', () => {
  const s = L.clean({ v: 1, custom: [{ id: 'x1', name: 'Asia' }], learned: { zorbfix: 'weg' }, items: [{ name: 'Milch', cat: 'weg' }, { name: 'Zorbfix', cat: 'weg' }, { name: 'Miso', cat: 'x1' }], stock: [{ name: 'Zorbfix', cat: 'fort' }], stores: [{ shelves: [{ x: 3, y: 3, w: 2, h: 2, cats: ['obst', 'weg'] }] }] });
  L.mend(s); assert.deepEqual(s.items.map(i => i.cat), ['milch', null, 'x1']); assert.equal(s.stock[0].cat, null); assert.deepEqual({ ...s.learned }, {}); assert.deepEqual(s.stores[0].shelves[0].cats, ['obst']);
});

test('Liste leeren: Gerichte bleiben im Plan, stehen aber nicht mehr auf der Liste', () => {
  const s = L.fresh(); const r = { id: 'r1', name: 'Suppe', portions: 2, ings: [{ name: 'Linsen', n: 200, u: 'g', skip: false }], steps: [], times: [] };
  s.recipes.push(r); L.addMeal(s, '2026-12-30', { recipe: r }); L.setRecipe(s, r, 2); L.addItems(s, [{ name: 'Milch', n: 1, u: '' }]); s.items[0].done = 1; s.trip = true;
  L.clearItems(s);
  assert.deepEqual([s.items, { ...s.onList }, s.trip, s.plan.length, L.mealState(s, s.plan[0])], [[], {}, false, 1, 'aus']);
});
test('Märkte löschen: der nächste rückt nach, ohne Markt zählt die Abteilung', () => {
  const s = L.fresh(); s.stores = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]; s.storeId = 'a';
  L.deleteMarkets(s, ['a']); assert.equal(s.storeId, 'b'); L.deleteMarkets(s, ['c']); assert.equal(s.storeId, 'b');
  L.deleteMarkets(s, ['b']); assert.deepEqual([s.stores, s.storeId, s.opts.free], [[], null, true]);
});
