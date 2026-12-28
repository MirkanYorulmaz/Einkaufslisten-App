import test from 'node:test';
import assert from 'node:assert/strict';
import { addItems, clean, fresh, ownCat, teach } from '../../www/js/list.js';
import { parseList } from '../../www/js/parse.js';
import { plan } from '../../www/js/route.js';
import { addMarkets, exportMarket, readMarkets } from '../../www/js/share.js';
import { allArticles, chosenAt, forRoute, offer, putAt, takeFrom } from '../../www/js/shelf.js';

const shelf = (id, x, ...cats) => ({ id, x, y: 2, w: 2, h: 4, cats });
const store = (id, ...shelves) => ({ id, name: id, sample: false, w: 24, h: 12, entry: { x: 0, y: 11 }, exit: { x: 23, y: 11 }, shelves, places: {} });
const setup = (...stores) => { const s = fresh(); s.custom.push(ownCat({ id: 'knolle', name: 'Kartoffeln & Zwiebeln', group: 'frisch' })); s.stores = stores; s.storeId = stores[0].id; addItems(s, parseList('Tomaten\nKartoffeln\nZorbfix')); return s; };
const art = (s, m, name) => allArticles(s, m).find(x => x.name === name);
const where = (s, m, name) => { const p = plan(m, [forRoute(s, art(s, m, name))]); return p.stops[0]?.seg.id ?? null; };
const names = l => l.map(x => x.name);

test('Eigene Abteilung: Artikel ziehen in jedem Markt um, ohne Regal dafür gilt die übliche', () => {
  const a = store('a', shelf('g', 2, 'gemuese'), shelf('k', 12, 'knolle')); const b = store('b', shelf('g2', 5, 'gemuese')); const s = setup(a, b);
  const o = offer(s, a, 'k/knolle'); assert.deepEqual(o.here, []); assert.ok(names(o.more).includes('Süßkartoffeln')); assert.ok(!names(o.more).includes('Bananen'), 'nur Naheliegendes');
  putAt(s, a, 'k/knolle', art(s, a, 'Kartoffeln')); putAt(s, a, 'k/knolle', art(s, a, 'Zwiebeln'));
  assert.deepEqual(names(offer(s, a, 'k/knolle').here), ['Kartoffeln', 'Zwiebeln']); assert.deepEqual(a.places, {}); assert.equal(s.items[1].cat, 'knolle');
  assert.deepEqual(['Kartoffeln', 'Zwiebeln', 'Tomaten'].map(n => where(s, a, n)), ['k/knolle', 'k/knolle', 'g/gemuese']); assert.equal(where(s, b, 'Kartoffeln'), 'g2/gemuese');
  takeFrom(s, a, 'k/knolle', art(s, a, 'Kartoffeln')); assert.equal(s.items[1].cat, 'gemuese'); assert.equal(where(s, a, 'Kartoffeln'), 'g/gemuese'); assert.ok(!Object.hasOwn(s.learned, 'kartoffel'));
});

test('Zwei Regale mit derselben Abteilung: die Wahl gilt nur in diesem Markt', () => {
  const a = store('a', shelf('g', 2, 'gemuese'), shelf('h', 12, 'gemuese')); const b = store('b', shelf('x', 2, 'gemuese'), shelf('y', 12, 'gemuese')); const s = setup(a, b);
  putAt(s, a, 'h/gemuese', art(s, a, 'Kartoffeln')); putAt(s, a, 'g/gemuese', art(s, a, 'Tomaten'));
  assert.deepEqual([where(s, a, 'Kartoffeln'), where(s, a, 'Tomaten')], ['h/gemuese', 'g/gemuese']); assert.deepEqual(b.places, {}); assert.deepEqual({ ...s.learned }, {});
  assert.ok(!chosenAt(s, a, 'g/gemuese', art(s, a, 'Kartoffeln'))); putAt(s, a, 'g/gemuese', art(s, a, 'Kartoffeln')); assert.equal(where(s, a, 'Kartoffeln'), 'g/gemuese', 'zieht um');
  takeFrom(s, a, 'g/gemuese', art(s, a, 'Kartoffeln')); assert.equal(s.items[1].cat, 'gemuese'); assert.ok(!('kartoffel' in a.places));
});

test('Einzelnes Regal: Fremdes dazustellen, Übliches steht schon da, Unbekanntes bekommt die Abteilung', () => {
  const a = store('a', shelf('g', 2, 'gemuese'), shelf('o', 12, 'obst')); const s = setup(a);
  putAt(s, a, 'o/obst', art(s, a, 'Tomaten')); assert.deepEqual([where(s, a, 'Tomaten'), s.items[0].cat], ['o/obst', 'gemuese']);
  addItems(s, parseList('Tiefkühlpizza')); const g = offer(s, a, 'g/gemuese'); assert.deepEqual(names(g.more), ['Tomaten'], 'nur Gemüse, das woanders steht, keine Pizza'); assert.equal(g.usual[0].name, 'Kartoffeln'); assert.ok(g.usual.every(x => x.cat === 'gemuese')); assert.ok(names(offer(s, a, 'g/gemuese', 'pizza').more).includes('Tiefkühlpizza'));
  assert.deepEqual(names(offer(s, a, 'o/obst', 'banan').usual), ['Bananen']); assert.equal(offer(s, a, 'o/obst', 'Drachenei').fresh, 'Drachenei');
  putAt(s, a, 'o/obst', art(s, a, 'Zorbfix')); assert.equal(s.items[2].cat, 'obst'); assert.ok(chosenAt(s, a, 'o/obst', art(s, a, 'Zorbfix')));
  takeFrom(s, a, 'o/obst', art(s, a, 'Zorbfix')); assert.equal(s.items[2].cat, null);
  putAt(s, a, 'g/gemuese', art(s, a, 'Tomaten')); assert.deepEqual(a.places, {}, 'wieder am üblichen Platz');
  putAt(s, a, 'o/obst', { key: 'festkochend kartoffel', name: 'Festkochende Kartoffeln', cat: 'gemuese' }); assert.ok(names(offer(s, a, 'o/obst').here).includes('Festkochende Kartoffeln'));
});

test('Markt teilen: eigene Abteilung bringt ihre Artikel mit, eigene Zuordnungen des Empfängers bleiben', () => {
  const a = store('a', shelf('g', 2, 'gemuese'), shelf('k', 12, 'knolle')); const s = setup(a);
  for (const n of ['Kartoffeln', 'Zwiebeln']) putAt(s, a, 'k/knolle', art(s, a, n));
  teach(s, art(s, a, 'Reis'), 'backen'); const text = exportMarket(s, a);
  const t = fresh(); addItems(t, parseList('Kartoffeln\nZwiebeln')); teach(t, t.items[1], 'obst');
  const { found, broken } = readMarkets(t, text); assert.equal(broken, 0); addMarkets(t, found); const u = clean(JSON.parse(JSON.stringify(t))); const [m] = u.stores;
  assert.equal(u.custom[0].name, 'Kartoffeln & Zwiebeln'); assert.equal(u.items[0].cat, u.custom[0].id); assert.equal(u.items[1].cat, 'obst'); assert.ok(!Object.hasOwn(u.learned, 'reis'), 'nur, was zum Plan gehört');
  for (const n of ['Kartoffeln', 'Zwiebeln']) assert.equal(where(u, m, n), `${m.shelves[1].id}/${u.custom[0].id}`);
  assert.deepEqual(names(offer(u, m, `${m.shelves[1].id}/${u.custom[0].id}`).here).sort(), ['Kartoffeln', 'Zwiebeln']);
});

test('Ältere geteilte Pläne ohne Artikel lassen sich weiter lesen, Untergeschobenes nicht', () => {
  const s = setup(store('a', shelf('k', 12, 'knolle'))); const code = exportMarket(s, s.stores[0]).match(/LL1:(.*)\.$/)[1];
  const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code), c => c.charCodeAt(0)))); const pack = d => `LL1:${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(d))))}.`;
  assert.equal(readMarkets(fresh(), pack(data.slice(0, 11))).found.length, 1);
  data[11] = [['Milch', 'tk'], ['__proto__', 'knolle'], [5, 'knolle'], ['Reis', 'gibtsnicht']]; const t = fresh(); const { found } = readMarkets(t, pack(data)); addMarkets(t, found); assert.equal(t.learned.milch, undefined); assert.equal({}.name, undefined); assert.equal(t.learned.reis, undefined);
});
