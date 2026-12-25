import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../www/js/list.js';
import { parseList, recognise } from '../../www/js/parse.js';
import { classify, keyOf } from '../../www/js/catalog.js';
import { HOUSEHOLD } from '../../www/js/household.js';
import { check } from '../../www/js/spell.js';

const setup = text => { const s = L.fresh(); L.addStock(s, parseList(text)); return s; };
const names = s => s.items.map(i => i.name);

test('Aufnehmen: Abteilung und Kaufmenge stimmen, nichts doppelt, Liste bleibt leer', () => {
  const s = setup('2 Milch\nToilettenpapier\nZorbfix'); assert.deepEqual(s.stock.map(v => [v.name, v.cat, v.n]), [['Milch', 'milch', 2], ['Toilettenpapier', 'haushalt', null], ['Zorbfix', null, null]]);
  const again = L.addStock(s, parseList('Milch\nTomaten\nTomate\n???')); assert.deepEqual([again.added.length, again.had.length, s.stock.length], [1, 1, 4]);
  assert.deepEqual([s.items.length, L.addStock(s, [{ name: '!' }]).added.length], [0, 0]);
});
test('Fehlt: kommt mit Kaufmenge auf die Liste und gilt nach dem Einkauf wieder als vorhanden', () => {
  const s = setup('2 Milch'); const [v] = s.stock; assert.equal(L.needed(s, v.key), null);
  const i = L.putNeeded(s, v); assert.equal(L.putNeeded(s, v), i, 'zweimal antippen verdoppelt nichts'); assert.deepEqual(i.parts, [{ src: 'hand', n: 2, u: '' }]);
  i.done = 1; assert.equal(L.needed(s, v.key), null); L.finish(s); assert.equal(s.items.length, 0); assert.equal(s.stock.length, 1);
});
test('Zurücknehmen lässt stehen, was ein Rezept braucht', () => {
  const s = setup('Mehl'); const [v] = s.stock; L.putNeeded(s, v); assert.equal(L.dropNeeded(s, v.key), true); assert.equal(s.items.length, 0); assert.equal(L.dropNeeded(s, v.key), true);
  const r = L.saveRecipe(s, null, { name: 'Teig', portions: 1, text: '200 g Mehl' }); L.setRecipe(s, r, 1); L.addItems(s, parseList('100 g Mehl'));
  assert.equal(L.dropNeeded(s, v.key), false); assert.deepEqual(s.items[0].parts.map(p => p.n), [200]); assert.equal(s.onList[r.id], 1);
});
test('Umbenennen zieht die Liste mit und legt Gleiches zusammen', () => {
  const s = setup('Zorbfix\nMilch'); const [z, m] = s.stock; L.putNeeded(s, z);
  assert.equal(L.renameStock(s, z, 'Butter'), z); assert.deepEqual([z.cat, names(s)], ['milch', ['Butter']]);
  assert.equal(L.renameStock(s, z, '??'), z); assert.equal(L.renameStock(s, z, 'Milch'), m); assert.deepEqual([s.stock.length, names(s)], [1, ['Milch']]);
});
test('Gewählte Abteilung gilt in Inventar und Liste', () => {
  const s = setup('Zorbfix'); const [v] = s.stock; L.putNeeded(s, v); L.teach(s, v, 'haushalt'); assert.deepEqual([v.cat, s.items[0].cat], ['haushalt', 'haushalt']);
  L.teach(s, s.items[0], 'baby'); assert.equal(v.cat, 'baby'); s.learned = {}; s.items = []; assert.equal(L.addItems(s, parseList('Zorbfix'))[0].cat, 'baby');
});
test('Namen aus dem Inventar gelten als bekannt', () => {
  const s = L.fresh(); assert.ok(check('Kafee', s).fix); L.addStock(s, [{ name: 'Kafee' }]); assert.equal(check('Kafee', s).fix, null); assert.equal(recognise('Kafee', s)[0].name, 'Kafee');
});
test('Sicherung enthält das Inventar bereinigt, alte Sicherungen gehen weiter', () => {
  const s = setup('2 Milch\nZorbfix'); assert.deepEqual(JSON.parse(JSON.stringify(L.clean(JSON.parse(JSON.stringify(s))).stock)), s.stock);
  assert.deepEqual(L.clean({ v: 1 }).stock, []);
  const bad = L.clean({ v: 1, stock: [{ id: 'a"', name: 'Milch', key: 'x', n: -4, u: '<b>' }, { name: 'milch' }, null, { name: '' }, { id: 'a', name: 'Brot', cat: '<x>' }] }).stock;
  assert.deepEqual(bad.map(v => [v.name, v.key, v.n, v.u, v.cat]), [['Milch', 'milch', null, '', null], ['Brot', 'brot', null, '', 'x']]); assert.notEqual(bad[0].id, bad[1].id);
});
test('Vorschläge haben alle eine Abteilung und kommen nur einmal vor', () => {
  const all = HOUSEHOLD.flatMap(([, l]) => l); assert.deepEqual(all.filter(n => !classify(n)), []); assert.equal(new Set(all.map(keyOf)).size, all.length);
});
