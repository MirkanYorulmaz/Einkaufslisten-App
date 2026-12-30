import test from 'node:test';
import assert from 'node:assert/strict';
import { changes, replay } from '../../www/js/history.js';
import { addItems, addStock, clean, fresh, removeItem, stepItem, teach } from '../../www/js/list.js';
import { parseList } from '../../www/js/parse.js';
import { exportList, exportMarkets, mergeList, readList, readMarkets, addMarkets } from '../../www/js/share.js';
import { demo } from '../../www/js/demo.js';

const copy = s => clean(JSON.parse(JSON.stringify(s)));
const items = text => { const s = fresh(); addItems(s, parseList(text)); return s; };
const run = (s, change) => { const before = copy(s); change(); return changes(before, s); };
const same = (a, b, why) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), why);

test('Zurücknehmen stellt alles wieder her, Wiederholen ebenso', () => {
  const other = items('3 Milch\nZorbfix\nBrot'); other.custom.push({ id: 'x1', name: 'Asia', short: 'Asia', group: 'suess', icon: '' }); teach(other, other.items[1], 'x1');
  const s = copy(items('2 Milch\nKäse')); const before = copy(s); const list = run(s, () => { const g = readList(s, exportList(other, 'liste')); mergeList(s, g, { take: new Set(['milch']) }); }); const after = copy(s);
  for (let i = 0; i < 2; i++) { same(replay(s, list, true), { done: 3, kept: 0 }); same(s, before); same(replay(s, list, false), { done: 3, kept: 0 }); same(copy(s), after); }
});

test('Was inzwischen geändert wurde, bleibt', () => {
  const s = copy(items('Käse')); const other = items('Zorbfix\nBrot\nMilch'); other.custom.push({ id: 'x1', name: 'Asia', short: 'Asia', group: 'suess', icon: '' }); teach(other, other.items[0], 'x1');
  const list = run(s, () => mergeList(s, readList(s, exportList(other, 'liste')))); addItems(s, parseList('Eier')); stepItem(s, s.items.find(i => i.name === 'Zorbfix'), 1); removeItem(s, s.items.find(i => i.name === 'Milch').id);
  same(replay(s, list, true), { done: 1, kept: 2 }); assert.deepEqual(s.items.map(i => i.name), ['Käse', 'Zorbfix', 'Eier']); assert.equal(s.custom.length, 1, 'noch gebraucht');
  addItems(s, parseList('Brot')); replay(s, list, false); assert.equal(s.items.filter(i => i.name === 'Brot').length, 1, 'nichts doppelt');
});

test('Nach einem Neustart gilt nichts als geändert', () => {
  let s = fresh(); const list = run(s, () => mergeList(s, readList(s, exportList(items('2 Milch\nBrot'), 'liste')))); s = copy(s); same(replay(s, list, true), { done: 2, kept: 0 });
});

test('Märkte und Inventar', () => {
  const a = demo(); const s = fresh(); const list = run(s, () => addMarkets(s, readMarkets(s, exportMarkets(a, a.stores)).found)); assert.ok(s.storeId);
  same(replay(s, list, true), { done: 1, kept: 0 }); assert.deepEqual([s.stores.length, s.storeId], [0, null]); replay(s, list, false); assert.equal(s.storeId, s.stores[0].id);
  const mine = fresh(); addStock(mine, parseList('Reis')); const other = fresh(); addStock(other, parseList('2 Reis\nSalz')); const l = run(mine, () => mergeList(mine, readList(mine, exportList(other, 'inventar')), { take: new Set(['reis']) }));
  replay(mine, l, true); assert.deepEqual(mine.stock.map(v => [v.name, v.n]), [['Reis', null]]);
});

test('„Ohne Markt“ bleibt beim Importieren, Zurücknehmen und Wiederholen gewählt', () => {
  const a = demo(); const s = demo(); s.storeId = null; const list = run(s, () => addMarkets(s, readMarkets(s, exportMarkets(a, a.stores)).found));
  assert.equal(s.storeId, null); replay(s, list, true); assert.equal(s.storeId, null); replay(s, list, false); assert.equal(s.storeId, null);
});
