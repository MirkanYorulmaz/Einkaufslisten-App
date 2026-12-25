import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../../www/js/spell.js';
import { PRODUCTS } from '../../www/js/catalog.js';
import { fresh, addItems, renameItem } from '../../www/js/list.js';
import { recognise, formatAmounts } from '../../www/js/parse.js';

const S = fresh();
test('Leerzeichen und Tippfehler werden berichtigt', () => {
  const want = { 'Mil h': 'Milch', 'Toma ten': 'Tomaten', 'M i l c h': 'Milch', Tomatn: 'Tomaten', Karrotten: 'Karotten', Brokoli: 'Brokkoli', Jogurt: 'Joghurt', Spagetti: 'Spaghetti', Mozarella: 'Mozzarella', 'Hänchenbrust': 'Hähnchenbrust', 'Majonäse': 'Mayonnaise', 'Hack fleich': 'Hackfleisch', Rotebete: 'Rote Bete', gehacktetomaten: 'Gehackte Tomaten', 'Bio Mlich 3,5%': 'Bio Milch 3,5%', 'Gemüsebrüe': 'Gemüsebrühe', Olivenoel: 'Olivenöl', Kichererbesn: 'Kichererbsen', Bananne: 'Bananen', Wasserr: 'Wasser' };
  for (const [a, b] of Object.entries(want)) assert.equal(check(a, S).fix, b, a);
});
test('Bekanntes und bewusst Anderes bleibt stehen', () => {
  for (const p of PRODUCTS) assert.equal(check(p.name, S).fix, null, p.name);
  for (const n of ['Tomate', 'Apfel', 'Mars', 'Zorbfix', 'Kinder Schokolade', 'Zitronen Tee', 'Vegane Mayo', 'Feta Würfel', 'Kartoffelecken']) assert.equal(check(n, S).fix, null, n);
  assert.ok(check('Broz', S).hints.includes('Brot'));
  assert.equal(check('Mil h', { ...S, freq: { 'mil h': { name: 'Mil h', c: 2 } } }).fix, null);
});
test('Entscheidungen aus dem Einfügen-Fenster', () => {
  const one = c => recognise('2 Mil h', S, c)[0];
  assert.deepEqual([one({}).name, one({}).was, one({}).cat, one({}).n], ['Milch', 'Mil h', 'milch', 2]);
  assert.equal(one({ 'Mil h': { keep: true } }).name, 'Mil h');
  assert.equal(one({ 'Mil h': { keep: true, cat: 'tk' } }).cat, 'tk');
});
test('Umbenennen führt gleiche Artikel zusammen', () => {
  const s = fresh(); addItems(s, [{ name: 'Milch', n: 1 }, { name: 'Zorbfix', n: 2 }]);
  renameItem(s, s.items[1].id, 'Milch'); assert.equal(s.items.length, 1); assert.equal(formatAmounts(s.items[0].parts), '3');
});
