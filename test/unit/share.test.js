import test from 'node:test';
import assert from 'node:assert/strict';
import { exportMarkets, readMarkets, addMarkets, toFile, fileName } from '../../www/js/share.js';
import { demo, newStore } from '../../www/js/demo.js';
import { fresh } from '../../www/js/list.js';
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
  assert.equal(JSON.stringify(a.stores.slice(0, 2)), before); assert.equal(a.stores[2].name, 'Lidl Neukölln (2)');
  assert.equal(a.custom.length, 1); assert.ok(a.stores[3].shelves[2].cats.includes('xasia'));
});

test('Umbrüche stören nicht, Abgeschnittenes und Unsinn wird gemeldet', () => {
  const a = full(); const text = exportMarkets(a, [a.stores[0]]);
  assert.equal(readMarkets(a, text.replace(/(.{60})/g, '$1\n').replace('L\nL1', 'LL1')).found.length, 1);
  assert.deepEqual([readMarkets(a, text.slice(0, -40)).broken, readMarkets(a, 'LL1:abc.').broken, readMarkets(a, 'Milch').broken], [1, 1, 0]);
  const evil = `LL1:${btoa(JSON.stringify(['<b>x', 1e9, 'a', 0, 0, 0, 0, [[0, 0, 99, 99, 'obst __proto__']], [['__proto__', 0, 'obst']], [], 0]))}.`;
  for (const f of readMarkets(a, evil).found) assert.ok(f.store.w <= 60);
});

test('Als Datei: gleicher Inhalt, lesbarer Name, auf Wunsch ersetzt der Import den gleichnamigen Markt', () => {
  const a = full(); const b = full(); const [first, second] = b.stores.map(m => m.id); b.stores[1].name = 'größter döner-markt 🥙'; b.stores[1].shelves.length = 1;
  const { found, broken } = readMarkets(b, toFile(exportMarkets(a, a.stores))); assert.deepEqual([found.length, broken], [2, 0]);
  addMarkets(b, found, new Set([1]));
  assert.deepEqual(b.stores.map(m => m.name), ['Lidl Neukölln', 'Größter Döner-Markt 🥙', 'Lidl Neukölln (2)']); assert.deepEqual([b.stores[0].id, b.stores[1].id, b.storeId], [first, second, first]);
  assert.equal(b.stores[1].shelves.length, a.stores[1].shelves.length);
  const twice = readMarkets(b, exportMarkets(a, [a.stores[0], a.stores[0]])).found; addMarkets(b, twice, new Set([0, 1])); assert.equal(b.stores.length, 4, 'zwei gleichnamige Pläne überschreiben sich nicht');
  assert.deepEqual([fileName('Markt Größter Döner/../x 🥙'), fileName('🥙')], ['Laufliste-Markt-Groesster-Doener-x.json', 'Laufliste-Datei.json']);
});
