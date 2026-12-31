import test from 'node:test';
import assert from 'node:assert/strict';
import { exportMarkets, readMarkets, addMarkets, toFile, fileName, exportList, readList, compare, mergeList, addedUp } from '../../www/js/share.js';
import { demo, newStore } from '../../www/js/demo.js';
import { addItems, addStock, fresh, ownCat, saveRecipe, setRecipe, teach } from '../../www/js/list.js';
import { formatAmounts, parseList } from '../../www/js/parse.js';
import { TEMPLATES } from '../../www/js/templates.js';

const plan = m => ({ ...m, id: 0, name: 0, places: Object.entries(m.places).map(([k, v]) => { const [s, c] = v.split('/'); return [k, m.shelves.findIndex(x => x.id === s), c]; }), shelves: m.shelves.map(s => ({ ...s, id: 0 })) });
const full = () => {
  const s = demo(); s.stores.push(newStore('Größter Döner-Markt 🥙', TEMPLATES[1]));
  s.custom.push({ id: 'xasia', name: 'Asia', short: 'Asia', group: 'suess', icon: 'banane' });
  s.stores[1].shelves[2].cats.push('xasia'); s.stores[1].places.kimchi = `${s.stores[1].shelves[2].id}/xasia`;
  return s;
};

test('Märkte kommen auf einem anderen Gerät vollständig an, Liste und Rezepte nicht', () => {
  const a = full(); const text = exportMarkets(a, a.stores); const b = fresh();
  const { found, broken } = readMarkets(b, `Hallo!\n${text}\nViele Grüße`);
  assert.equal(found.length, 2); assert.equal(broken, 0);
  addMarkets(b, found);
  assert.deepEqual(b.stores.map(m => m.name), a.stores.map(m => m.name));
  const asia = b.custom[0].id; const back = JSON.parse(JSON.stringify(plan(b.stores[1])).replaceAll(asia, 'xasia'));
  assert.deepEqual(plan(b.stores[0]), plan(a.stores[0])); assert.deepEqual(back, plan(a.stores[1]));
  assert.deepEqual([b.custom[0].group, b.custom[0].icon], ['suess', 'banane']);
  assert.equal(b.items.length + b.recipes.length, 0); assert.equal(b.storeId, b.stores[0].id);
});

test('Import ersetzt nichts, gleiche Namen und Abteilungen werden erkannt', () => {
  const a = full(); const before = JSON.stringify(a.stores); const { found } = readMarkets(a, exportMarkets(a, a.stores));
  addMarkets(a, found);
  assert.equal(JSON.stringify(a.stores.slice(0, 2)), before); assert.equal(a.stores[2].name, 'Mein Supermarkt (2)');
  assert.equal(a.custom.length, 1); assert.ok(a.stores[3].shelves[2].cats.includes('xasia'));
});

test('Umbrüche stören nicht, Abgeschnittenes und Unsinn wird gemeldet', () => {
  const a = full(); const text = exportMarkets(a, [a.stores[0]]);
  assert.equal(readMarkets(a, text.replace(/(.{60})/g, '$1\n').replace('L\nL1', 'LL1')).found.length, 1);
  assert.deepEqual([readMarkets(a, text.slice(0, -40)).broken, readMarkets(a, 'LL1:abc.').broken, readMarkets(a, 'Milch').broken], [1, 1, 0]);
  const evil = `LL1:${btoa(JSON.stringify(['<b>x', 1e9, 'a', 0, 0, 0, 0, [[0, 0, 99, 99, 'obst __proto__']], [['__proto__', 0, 'obst']], [], 0]))}.`;
  for (const f of readMarkets(a, evil).found) assert.ok(f.store.w <= 96);
});

test('Als Datei: gleicher Inhalt, lesbarer Name, auf Wunsch ersetzt der Import den gleichnamigen Markt', () => {
  const a = full(); const b = full(); const [first, second] = b.stores.map(m => m.id); b.stores[1].name = 'größter döner-markt 🥙'; b.stores[1].shelves.length = 1;
  const { found, broken } = readMarkets(b, toFile(exportMarkets(a, a.stores))); assert.deepEqual([found.length, broken], [2, 0]);
  addMarkets(b, found, new Set([1]));
  assert.deepEqual(b.stores.map(m => m.name), ['Mein Supermarkt', 'Größter Döner-Markt 🥙', 'Mein Supermarkt (2)']); assert.deepEqual([b.stores[0].id, b.stores[1].id, b.storeId], [first, second, first]);
  assert.equal(b.stores[1].shelves.length, a.stores[1].shelves.length);
  const twice = readMarkets(b, exportMarkets(a, [a.stores[0], a.stores[0]])).found; addMarkets(b, twice, new Set([0, 1])); assert.equal(b.stores.length, 4, 'zwei gleichnamige Pläne überschreiben sich nicht');
  assert.deepEqual([fileName('Markt Größter Döner/../x 🥙'), fileName('🥙')], ['Laufliste-Markt-Groesster-Doener-x.json', 'Laufliste-Datei.json']);
});

const list = (text, stock = '') => { const s = fresh(); addItems(s, parseList(text)); addStock(s, parseList(stock)); return s; };
const amounts = s => Object.fromEntries(s.items.map(i => [i.name, formatAmounts(i.parts)]));

test('Einkaufsliste kommt mit Mengen, eigener Abteilung und Bild an, Abgehaktes bleibt weg', () => {
  const a = list('2 Milch\nZorbfix\n500 g Mehl\nBrot'); a.items.find(i => i.name === 'Brot').done = 5; addItems(a, parseList('2 Tüten Mehl'));
  a.custom.push({ id: 'xneu', name: 'Asia', short: 'Asia', group: 'suess', icon: '' }, { id: 'xegal', name: 'Egal', short: 'Egal', group: 'eigen', icon: '' }); teach(a, a.items.find(i => i.name === 'Zorbfix'), 'xneu'); a.icons.zorbfix = 'banane';
  const text = exportList(a, 'liste'); assert.match(text, /^Einkaufsliste aus der App Laufliste\n2 Milch\nZorbfix\n500 g \+ 2 Tüten Mehl\n\nLL2:/);
  const b = fresh(); const gift = readList(b, toFile(text)); assert.equal(gift.kind, 'liste'); assert.ok(compare(b, gift).every(x => x.state === 'neu'));
  assert.equal(mergeList(b, gift).length, 3); assert.deepEqual(amounts(b), { Milch: '2', Zorbfix: '', Mehl: '500 g + 2 Tüten' });
  assert.deepEqual(b.custom.map(c => c.name), ['Asia']); const z = b.items.find(i => i.name === 'Zorbfix'); assert.equal(z.cat, b.custom[0].id); assert.equal(b.learned.zorbfix, z.cat); assert.equal(b.icons.zorbfix, 'banane');
  const c = fresh(); mergeList(c, readList(c, text), { skip: new Set(['zorbfix']) }); assert.deepEqual([c.items.length, c.custom.length], [2, 0], 'Abgewähltes hinterlässt nichts');
});

test('Doppeltes auf der Liste: angezeigte Summe stimmt, sonst bleibt alles gleich', () => {
  for (const [mine, theirs, sum] of [['Milch', 'Milch', '2'], ['3 Milch', 'Milch', '4'], ['Milch', '2 Milch', '3'], ['500 g Milch', '1 kg Milch', '1,5 kg'], ['Milch', '500 g Milch', '500 g'], ['2 Milch', '1 l Milch', '2 + 1 l'], ['500 g Milch', 'Milch', null]]) {
    const b = list(mine); const gift = readList(b, exportList(list(theirs), 'liste')); const [row] = compare(b, gift); const before = JSON.stringify(b);
    mergeList(b, gift); assert.equal(JSON.stringify(b), before, 'ohne Zustimmung keine Änderung');
    if (sum === null) { assert.equal(row.state, 'gleich'); continue; }
    assert.deepEqual([row.state, row.sum], ['doppelt', sum], `${mine} und ${theirs}`); mergeList(b, gift, { take: new Set([row.key]) }); assert.equal(amounts(b).Milch, sum); assert.equal(b.items.length, 1);
  }
  assert.deepEqual(addedUp([{ n: 1, u: 'g' }, { n: 1, u: '' }], []), [{ n: 1, u: 'g' }, { n: 1, u: '' }]);
});

test('Schon im Wagen: auf Wunsch noch einmal kaufen. Rezeptmengen bleiben beim Rezept', () => {
  const b = list('2 Milch'); b.items[0].done = 7; const gift = readList(b, exportList(list('3 Milch'), 'liste')); assert.equal(compare(b, gift)[0].cart, true);
  mergeList(b, gift, { take: new Set(['milch']) }); assert.deepEqual([b.items[0].done, amounts(b).Milch], [0, '3']);
  const c = fresh(); const r = saveRecipe(c, null, { name: 'Teig', portions: 1, text: '200 g Mehl' }); setRecipe(c, r, 1);
  mergeList(c, readList(c, exportList(list('300 g Mehl'), 'liste')), { take: new Set(['mehl']) }); assert.equal(amounts(c).Mehl, '500 g'); setRecipe(c, r, 0); assert.equal(amounts(c).Mehl, '300 g');
});

test('Inventar: Gleiches, Neues und Unterschiede bei Menge oder Abteilung', () => {
  const a = list('', '2 Milch\nReis\n500 g Mehl\nZorbfix\nSalz'); teach(a, a.stock[3], 'drogerie'); teach(a, a.stock[4], 'backen');
  const b = list('', 'Milch\nReis\n1 kg Mehl\nSalz'); const old = JSON.stringify(b.stock); const gift = readList(b, exportList(a, 'inventar'));
  assert.deepEqual(compare(b, gift).map(x => [x.name, x.state, !!x.more, !!x.moved]), [['Milch', 'doppelt', true, false], ['Reis', 'gleich', false, false], ['Mehl', 'doppelt', true, false], ['Zorbfix', 'neu', false, false], ['Salz', 'doppelt', false, true]]);
  mergeList(b, gift); assert.equal(JSON.stringify(b.stock.slice(0, 4)), old); assert.equal(b.stock[4].cat, 'drogerie');
  mergeList(b, gift, { take: new Set(['milch', 'salz']) }); assert.deepEqual(b.stock.map(v => [v.name, v.n, v.u]), [['Milch', 2, ''], ['Reis', null, ''], ['Mehl', 1, 'kg'], ['Salz', null, ''], ['Zorbfix', null, '']]); assert.equal(b.stock[3].cat, 'backen'); assert.equal(b.learned.salz, 'backen');
  assert.ok(compare(b, gift).filter(x => x.state === 'doppelt').every(x => x.name === 'Mehl'));
});

test('Große Listen gehen, Beschädigtes und Untergeschobenes nicht', () => {
  const big = n => { const s = fresh(); s.stock = Array.from({ length: n }, (_, i) => ({ id: `v${i}`, key: `ding ${i}q`, name: `Ding ${i}q`, cat: 'haushalt', n: null, u: '' })); return s; };
  const target = fresh(); const start = Date.now(); assert.equal(mergeList(target, readList(target, exportList(big(2000), 'inventar'))).length, 2000); assert.ok(Date.now() - start < 5000, 'bleibt flüssig'); assert.deepEqual(readList(target, exportList(big(2001), 'inventar')), { broken: true });
  const text = exportList(list('Milch'), 'liste'); assert.equal(readList(fresh(), 'Milch'), null); for (const bad of [text.slice(0, -3), 'LL2:abc.', `LL2:${btoa('["X",[],[]]')}.`, `LL2:${btoa('null')}.`]) assert.deepEqual(readList(fresh(), bad), { broken: true });
  const evil = readList(fresh(), `LL2:${btoa(JSON.stringify(['L', [['obst', 'Neu', 'x" onclick=', '<b>']], [['__proto__', 'constructor', '<i>', 1e99, 'Eimer', -4, 'g'], [7, 'a/b', {}], ['milch', 'obst', '', 1, ''], ['Milch', '', '', 2, '']]]))}.`);
  assert.deepEqual(evil.items.map(x => x.name), ['__proto__', 'milch']); assert.equal(evil.items[0].cat, null); assert.deepEqual(evil.items[0].amounts, [{ n: 99999, u: '' }]); assert.deepEqual(evil.items[1].amounts, [{ n: 3, u: '' }]);
  const s = fresh(); mergeList(s, evil); assert.equal(s.items.length, 2); assert.equal({}.name, undefined);
});

test('Teilen: viele Artikel, viele eigene Abteilungen und Kennzeichen im Namen', () => {
  const many = fresh(); addStock(many, Array.from({ length: 2000 }, (_, i) => ({ name: `Zorb${i}` }))); assert.equal(readList(fresh(), exportList(many, 'inventar')).items.length, 2000);
  const own = fresh(); own.custom = Array.from({ length: 40 }, (_, i) => ownCat({ id: `x${i}`, name: `Eigen${i}` })); addStock(own, own.custom.map((c, i) => ({ name: `Zorb${i}`, cat: c.id })));
  const got = readList(fresh(), exportList(own, 'inventar')); assert.equal(got.custom.length, 40); assert.ok(got.items.every(i => i.cat));
  const odd = fresh(); addItems(odd, [{ name: 'LL2: Milch' }]); assert.deepEqual(readList(fresh(), exportList(odd, 'liste')).items.map(i => i.name), ['LL2: Milch']);
  odd.stores.push(newStore('LL1: Markt', TEMPLATES[0])); const { found, broken } = readMarkets(fresh(), exportMarkets(odd, odd.stores)); assert.deepEqual([found[0].store.name, broken], ['LL1: Markt', 0]);
});
