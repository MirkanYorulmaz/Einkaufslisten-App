import test from 'node:test';
import assert from 'node:assert/strict';
import { addItems, clean, dropCat, fresh, LINKS, ownCat } from '../../www/js/list.js';
import { mapSvg } from '../../www/js/map.js';
import { parseList } from '../../www/js/parse.js';
import { plan } from '../../www/js/route.js';
import { addMarkets, exportMarket, readMarkets } from '../../www/js/share.js';
import { allArticles, chosenAt, forRoute, offer, picky, putAt, takeFrom } from '../../www/js/shelf.js';
import { newStore } from '../../www/js/demo.js';
import { CATS } from '../../www/js/catalog.js';
import { CHAINS, DEFAULTS, TEMPLATES } from '../../www/js/templates.js';

const chain = (...cats) => ({ id: 'm', name: 'Eck', kind: 'kette', sample: false, shelves: cats.map((c, i) => ({ id: `k${i}`, cats: [c] })), places: {} });
const setup = (m, list) => { const s = fresh(); s.custom.push(ownCat({ id: 'lose', name: 'Unverpackt', group: 'frisch' })); s.stores = [m]; s.storeId = m.id; addItems(s, parseList(list)); return s; };
const way = (s, m) => { const p = plan(m, s.items.map(i => ({ id: i.id, name: i.name, ...forRoute(s, i), last: i.cat === 'tk' }))); return { stops: p.stops.map(x => [x.seg.id, x.items.map(i => i.name).join()]), missing: p.missing.map(i => i.name) }; };
const art = (s, m, name) => allArticles(s, m).find(x => x.name === name);

test('Die Reihenfolge der Kette gilt, auch wenn Tiefkühl zuletzt kommen soll', () => {
  const m = chain('tk', 'brot', 'obst'); const s = setup(m, 'Bananen\nPizza\nBrot\nShampoo');
  assert.deepEqual(way(s, m), { stops: [['k0/tk', 'Pizza'], ['k1/brot', 'Brot'], ['k2/obst', 'Bananen']], missing: ['Shampoo'] });
  assert.deepEqual(way(s, chain()), { stops: [], missing: ['Bananen', 'Pizza', 'Brot', 'Shampoo'] });
});

test('Doppelte Abteilung: ohne Zuordnung zum ersten Glied, die Wahl zieht um und wieder zurück', () => {
  const m = chain('wasser', 'obst', 'wasser'); const s = setup(m, 'Cola\nMineralwasser'); const cola = art(s, m, 'Cola');
  assert.deepEqual([picky(m, 'k0/wasser'), picky(m, 'k2/wasser')], [false, true]); assert.deepEqual(way(s, m).stops, [['k0/wasser', 'Cola,Mineralwasser']]);
  assert.ok(offer(s, m, 'k0/wasser').usual.some(x => x.name === 'Cola')); assert.deepEqual(offer(s, m, 'k2/wasser').usual, []);
  putAt(s, m, 'k2/wasser', cola); assert.ok(chosenAt(s, m, 'k2/wasser', cola)); assert.deepEqual(way(s, m).stops, [['k0/wasser', 'Mineralwasser'], ['k2/wasser', 'Cola']]);
  putAt(s, m, 'k0/wasser', cola); assert.deepEqual(m.places, {}); putAt(s, m, 'k2/wasser', cola); takeFrom(s, m, 'k2/wasser', cola); assert.deepEqual([m.places, cola.cat], [{}, 'wasser']);
});

test('Eigene Abteilung doppelt: Entfernen am zweiten Glied führt zum ersten, nicht aus der Abteilung', () => {
  const m = chain('lose', 'lose', 'obst'); const s = setup(m, 'Bananen'); const x = art(s, m, 'Bananen');
  putAt(s, m, 'k1/lose', x); assert.deepEqual(way(s, m).stops, [['k1/lose', 'Bananen']]); takeFrom(s, m, 'k1/lose', art(s, m, 'Bananen')); assert.deepEqual(way(s, m).stops, [['k0/lose', 'Bananen']]);
  takeFrom(s, m, 'k0/lose', art(s, m, 'Bananen')); assert.deepEqual(way(s, m).stops, [['k2/obst', 'Bananen']]);
});

test('Laden: Kette bleibt eine Kette, Unsinn fliegt heraus', () => {
  const m = chain('obst', 'brot', 'obst'); m.places = { cola: 'k2/obst' }; const s = setup(m, ''); assert.deepEqual(JSON.parse(JSON.stringify(clean(JSON.parse(JSON.stringify(s))).stores)), [m]);
  const [bad] = clean({ v: 1, stores: [{ kind: 'kette', shelves: [null, { cats: [] }, { id: 'a', cats: ['obst', 'brot'], x: 3 }, { id: 'a', cats: ['<b>tk'] }] }] }).stores;
  assert.deepEqual([bad.name, bad.shelves.map(x => x.cats), bad.w, new Set(bad.shelves.map(x => x.id)).size, bad.shelves[0].x], ['Markt', [['obst'], ['btk']], undefined, 2, undefined]);
  assert.equal(clean({ v: 1, stores: [{ kind: 'kette', shelves: Array(500).fill({ cats: ['obst'] }) }] }).stores[0].shelves.length, LINKS);
});

test('Eigene Abteilung löschen nimmt ihr Glied aus der Kette', () => {
  const m = chain('obst', 'lose', 'brot'); m.places = { cola: 'k1/lose' }; const s = setup(m, ''); dropCat(s, 'lose'); assert.deepEqual([m.shelves.map(x => x.cats[0]), m.places], [['obst', 'brot'], {}]);
});

test('Teilen: Reihenfolge, Plätze und eigene Abteilungen kommen an, Pläne bleiben Pläne', () => {
  const m = chain('wasser', 'lose', 'wasser'); const s = setup(m, 'Cola'); putAt(s, m, 'k2/wasser', art(s, m, 'Cola')); putAt(s, m, 'k1/lose', art(s, m, 'Bananen'));
  const other = fresh(); const { found, broken } = readMarkets(other, exportMarket(s, m)); assert.deepEqual([found.length, broken], [1, 0]); addMarkets(other, found);
  const [got] = other.stores; assert.deepEqual([got.kind, got.name, got.w], ['kette', 'Eck', undefined]); addItems(other, parseList('Cola, Wasser, Bananen'));
  assert.deepEqual(way(other, got).stops.map(x => x[1]), ['Wasser', 'Bananen', 'Cola']);
  const real = newStore('Echt', TEMPLATES[0]); s.stores.push(real); assert.equal(readMarkets(fresh(), exportMarket(s, real)).found[0].store.shelves.length, real.shelves.length);
  assert.equal(readMarkets(fresh(), `LL1:${btoa('["x","kette",5,[],[],0,[]]')}.`).broken, 1);
});

test('Vorlagen und Vorschaubild', () => {
  const typical = CHAINS[0]; const empty = CHAINS.at(-1); for (const c of DEFAULTS) assert.deepEqual(c.shelves.map(s => s.cats[0]).sort(), CATS.map(x => x.id).sort(), `${c.name}: jede Abteilung genau einmal`);
  const m = newStore('Neu', typical); assert.equal(m.kind, 'kette'); assert.notEqual(m.shelves[0].id, typical.shelves[0].id); assert.equal(mapSvg(fresh(), m).match(/class="seg/g).length, CATS.length);
  assert.doesNotMatch(mapSvg(fresh(), newStore('Leer', empty)), /NaN|polyline/); assert.doesNotMatch(mapSvg(fresh(), m), /NaN|undefined/);
});
