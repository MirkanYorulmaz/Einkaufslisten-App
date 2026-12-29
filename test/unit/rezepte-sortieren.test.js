import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRecipes, exportRecipes, mergeRecipes, readRecipes } from '../../www/js/share.js';
import { changes, replay } from '../../www/js/history.js';
import { clean, fresh, saveRecipe, sortRecipes, toggleTime } from '../../www/js/list.js';

const copy = s => clean(JSON.parse(JSON.stringify(s)));
const add = (s, name, times, text = '1 Ei') => saveRecipe(s, null, { name, portions: 2, text, times });

test('Sortieren ändert nur die Anzeige und bleibt gespeichert', () => {
  const s = fresh(); for (const n of ['Suppe', 'Äpfel im Teig', 'brot']) add(s, n); const names = () => sortRecipes(s).map(r => r.name);
  assert.deepEqual(names(), ['Suppe', 'Äpfel im Teig', 'brot']); s.opts.sort = 'neu'; assert.deepEqual(names(), ['brot', 'Äpfel im Teig', 'Suppe']);
  s.opts.sort = 'name'; assert.deepEqual(names(), ['Äpfel im Teig', 'brot', 'Suppe']); assert.equal(s.recipes[0].name, 'Suppe'); assert.equal(copy(s).opts.sort, 'name');
  assert.equal(clean({ v: 1, opts: { sort: 'x' } }).opts.sort, 'alt');
});

test('Tageszeiten: mehrere möglich, feste Reihenfolge, alte Stände haben keine', () => {
  const s = fresh(); const r = add(s, 'Pfannkuchen', ['abends', 'quatsch', 'morgens']); assert.deepEqual(r.times, ['morgens', 'abends']);
  toggleTime(r, 'mittags'); toggleTime(r, 'abends'); assert.deepEqual(copy(s).recipes[0].times, ['morgens', 'mittags']);
  saveRecipe(s, r.id, { name: 'Pfannkuchen', portions: 2, text: '2 Eier' }); assert.deepEqual(r.times, ['morgens', 'mittags']); saveRecipe(s, r.id, { name: 'Pfannkuchen', portions: 2, text: '2 Eier', times: [] }); assert.deepEqual(r.times, []);
  assert.deepEqual(clean({ v: 1, recipes: [{ name: 'Alt' }] }).recipes[0].times, []);
});

test('Teilen behält die Tageszeiten, ohne eigene zu löschen', () => {
  const a = fresh(); add(a, 'Suppe', ['mittags', 'abends']); const { items } = readRecipes(exportRecipes(a.recipes));
  const b = fresh(); mergeRecipes(b, items); assert.deepEqual(b.recipes[0].times, ['mittags', 'abends']); assert.equal(compareRecipes(b, items)[0].state, 'gleich');
  const c = fresh(); const mine = add(c, 'Suppe', ['morgens']); assert.deepEqual(compareRecipes(c, items).map(x => [x.state, x.differs]), [['doppelt', ['Tageszeit']]]);
  mergeRecipes(c, items, { how: new Map([[0, 'ersetzen']]) }); assert.deepEqual([mine.id, mine.times], [c.recipes[0].id, ['mittags', 'abends']]);
  const old = fresh(); add(old, 'Suppe', []); const plain = readRecipes(exportRecipes(old.recipes)).items; assert.equal(compareRecipes(c, plain)[0].state, 'gleich');
  const other = fresh(); add(other, 'Suppe', [], '3 Eier'); mergeRecipes(c, readRecipes(exportRecipes(other.recipes)).items, { how: new Map([[0, 'ersetzen']]) }); assert.deepEqual([mine.ings[0].n, mine.times], [3, ['mittags', 'abends']]);
});

test('Ein vor dieser Version gemerkter Import lässt sich noch zurücknehmen und wiederholen', () => {
  const s = fresh(); const before = copy(s); add(s, 'Suppe'); const list = changes(before, s, ['recipes']); delete list[0][3].times;
  assert.deepEqual(replay(s, list, true), { done: 1, kept: 0 }); assert.deepEqual(replay(s, list, false), { done: 1, kept: 0 }); assert.deepEqual(s.recipes[0].times, []);
});
