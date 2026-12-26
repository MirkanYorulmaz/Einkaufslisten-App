import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../www/js/list.js';
import { parseList } from '../../www/js/parse.js';
import { newStore } from '../../www/js/demo.js';
import { TEMPLATES } from '../../www/js/templates.js';

test('Vertippt und entfernt: kein Vorschlag bleibt zurück, Bekanntes und Inventar schon', () => {
  const s = L.fresh(); for (const n of ['Zorbfix', 'Milch', 'Quaxi']) L.addItems(s, parseList(n)); L.addStock(s, parseList('Quaxi')); for (const i of [...s.items]) L.removeItem(s, i.id); assert.deepEqual(Object.values(s.freq).map(f => f.name), ['Milch', 'Quaxi']); L.removeItem(s, 'gibtsnicht');
  L.addItems(s, parseList('Zorbfix')); s.items[0].done = 1; L.removeItem(s, s.items[0].id); assert.ok(s.freq.zorbfix, 'schon gekauft');
});
test('Eigene Namen: ohne Katalog, sortiert, ohne Doppelte', () => {
  const s = L.fresh(); L.addItems(s, parseList('Zorbfix\nMilch')); L.addStock(s, parseList('Quaxi\nZorbfix\nReis')); assert.deepEqual(L.ownNames(s).map(n => n.name), ['Quaxi', 'Zorbfix']);
});
test('Vergessen entfernt einen Artikel überall', () => {
  const s = L.fresh(); const m = newStore('T', TEMPLATES[0]); s.stores.push(m); L.addItems(s, parseList('Zorbfix\nMilch')); L.addStock(s, parseList('Zorbfix')); L.teach(s, s.items[0], 'haushalt'); s.icons.zorbfix = 'topf'; m.places.zorbfix = 'x'; L.forget(s, 'zorbfix'); assert.ok(!JSON.stringify(s).toLowerCase().includes('zorbfix')); assert.equal(s.items.length, 1);
});
test('Eigene Abteilung löschen: Artikel und Regale bleiben gültig', () => {
  const s = L.fresh(); const m = newStore('T', TEMPLATES[0]); s.stores.push(m); s.custom.push({ id: 'x1', name: 'Hobby', short: 'Hobby', group: 'eigen' }); m.shelves[0].cats.push('x1'); L.addItems(s, parseList('Zorbfix\nMilch')); L.addStock(s, parseList('Milch')); L.teach(s, s.items[1], 'x1'); L.teach(s, s.items[0], 'x1'); m.places.zorbfix = `${m.shelves[0].id}/x1`;
  L.dropCat(s, 'x1'); assert.deepEqual([s.items.map(i => i.cat), s.stock[0].cat, s.custom.length, Object.keys(s.learned).length, Object.keys(m.places).length], [[null, 'milch'], 'milch', 0, 0, 0]); assert.ok(!m.shelves.some(x => x.cats.includes('x1')));
});
test('Entferntes mit gewählter Abteilung bleibt in der Verwaltung, wird aber nicht vorgeschlagen', () => {
  const s = L.fresh(); L.addStock(s, parseList('Hallo')); L.teach(s, s.stock[0], 'brot'); s.stock = []; assert.deepEqual(L.ownNames(s), [{ key: 'hallo', name: 'Hallo' }]); assert.deepEqual(L.favourites(s), []); assert.equal(L.clean(JSON.parse(JSON.stringify(s))).freq.hallo.c, 0);
  L.addItems(s, parseList('Hallo')); L.removeItem(s, s.items[0].id); assert.deepEqual([L.ownNames(s).length, L.favourites(s).length], [1, 0]); L.forget(s, 'hallo'); assert.deepEqual([L.ownNames(s).length, Object.keys(s.learned).length], [0, 0]);
  const old = L.clean({ v: 1, learned: { hallo: 'brot', milch: 'kuehl' }, icons: { quaxi: 'topf' } }); assert.deepEqual(L.ownNames(old).map(n => n.name), ['Hallo', 'Quaxi']);
});
