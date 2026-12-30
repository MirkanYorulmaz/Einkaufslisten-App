import test from 'node:test';
import assert from 'node:assert/strict';
import { CATS } from '../../www/js/catalog.js';
import { toFine, toRough } from '../../www/js/convert.js';
import { newStore } from '../../www/js/demo.js';
import { clean, fits, freeCell, fresh, uid } from '../../www/js/list.js';
import { mapSvg } from '../../www/js/map.js';
import { plan, segments, unreachable } from '../../www/js/route.js';
import { exportMarket, readMarkets } from '../../www/js/share.js';
import { BLOCKS, CHAINS, ROUGH, TEMPLATES } from '../../www/js/templates.js';

const sound = (m, note) => {
  for (const s of m.shelves) assert.ok(fits(m, s), `${note}: ${s.cats} passt`);
  assert.ok(freeCell(m, m.entry) && freeCell(m, m.exit), `${note}: Türen frei`); assert.deepEqual(unreachable(m).map(s => s.id), [], `${note}: alles erreichbar`);
};
const chain = cats => ({ id: 'm', name: 'Eck', kind: 'kette', sample: false, shelves: cats.map((c, i) => ({ id: `k${i}`, cats: [c] })), places: {} });
let seed = 5; const rand = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };

test('Grobe Vorlage: wenige Regale, jede Abteilung einmal, alles erreichbar', () => {
  const m = newStore('Grob', ROUGH[0]); sound(m, 'Vorlage'); assert.deepEqual([m.kind, m.shelves.length], ['grob', 6]);
  for (const cats of [m.shelves.flatMap(s => s.cats), BLOCKS.flatMap(b => b[1])]) assert.deepEqual([...cats].sort(), CATS.map(c => c.id).sort());
  assert.match(mapSvg(fresh(), m), />Gewürze</); assert.doesNotMatch(mapSvg(fresh(), m), /NaN|undefined/);
});

test('Supermarkt, Discounter, Drogerie und Getränkemarkt gibt es grob und genau, alles erreichbar', () => {
  for (const list of [ROUGH, TEMPLATES]) {
    for (const type of ['Supermarkt', 'Discounter', 'Drogerie', 'Getränkemarkt']) assert.ok(list.some(t => t.name.includes(type)), type);
    for (const t of list) { const m = newStore(t.name, t); sound(m, t.id); assert.ok(m.shelves.flatMap(s => s.cats).every(c => CATS.some(x => x.id === c)), t.id); assert.deepEqual(clean({ v: 1, stores: [m] }).stores[0].shelves, m.shelves, t.id); }
  }
  assert.deepEqual(ROUGH[1].shelves.flatMap(s => s.cats).sort(), CATS.map(c => c.id).sort());
});

test('Reihenfolge → Grob: jede Länge ergibt einen gültigen Plan, der Weg bleibt gleich', () => {
  const all = CHAINS[0].shelves.map(s => s.cats[0]);
  for (let n = 1; n <= all.length; n++) {
    const { store: m } = toRough(chain(all.slice(0, n)), uid); sound(m, `${n} Abteilungen`); assert.ok(m.shelves.length <= 6);
    for (let i = 0; i < 5; i++) {
      const cats = all.slice(0, n).filter(() => i === 0 && n < 12 || !rand(3)).slice(0, 11);
      // Bei gleich langen Wegen entscheidet prev. Behält plan die Reihenfolge, gibt es keinen kürzeren.
      const prev = cats.map(cat => { const s = m.shelves.find(x => x.cats.includes(cat)); return `${s.id}/${cat}`; });
      assert.deepEqual(plan(m, cats.map(cat => ({ key: cat, cat })), { prev }).stops.map(s => s.seg.cat), cats, `${n} Abteilungen`);
    }
  }
  const { store: long } = toRough(chain(Array.from({ length: 100 }, (_, i) => `x${i}`)), uid); sound(long, '100 Glieder'); assert.deepEqual([long.w <= 60, long.h <= 60, long.shelves.flatMap(s => s.cats).length], [true, true, 100]);
});

test('Reihenfolge → Grob → Genau: Artikel behalten ihren Platz, Doppeltes im selben Regal fällt zusammen', () => {
  const c = chain(['wasser', 'obst', 'wasser', 'brot', 'milch', 'eier', 'tk', 'wasser']); c.places = { cola: 'k2/wasser', sprite: 'k7/wasser', weg: 'k9/tier' };
  const { store: m, seg } = toRough(c, uid); sound(m, 'Grob'); const at = key => segments(m.shelves.find(s => m.places[key].startsWith(`${s.id}/`))).map(s => s.id).includes(m.places[key]);
  assert.deepEqual([Object.keys(m.places), at('cola'), at('sprite'), m.places.cola === m.places.sprite, seg.get('k0/wasser') === seg.get('k2/wasser')], [['cola', 'sprite'], true, true, false, true]);
  const { store: f } = toFine(m); sound(f, 'Genau'); assert.deepEqual([f.kind, f.w, f.h, f.places, f.id], [undefined, m.w * 2, m.h * 2, m.places, 'm']); assert.deepEqual([f.entry.y, f.exit.y], [f.h - 1, f.h - 1]);
  const big = { ...m, w: 40, exit: { x: 39, y: 0 } }; assert.deepEqual([toFine(big).store.w, toFine(big).store.exit], [40, { x: 39, y: 0 }]);
});

test('Laden und Teilen: grob bleibt grob, volle Regale bleiben voll', () => {
  const s = fresh(); const m = newStore('Grob', ROUGH[0]); const real = newStore('Genau', TEMPLATES[0]); const full = toFine(m).store; full.name = 'Voll';
  assert.deepEqual(clean({ v: 1, stores: [m, real] }).stores.map(x => [x.kind, x.shelves.map(r => r.cats)]), [m, real].map(x => [x.kind, x.shelves.map(r => r.cats)]));
  for (const x of [m, real, full]) { const { found: [f], broken } = readMarkets(s, exportMarket(s, x)); assert.equal(broken, 0); assert.deepEqual([f.store.kind, f.store.w, f.store.entry, f.store.shelves.map(r => r.cats)], [x.kind, x.w, x.entry, x.shelves.map(r => r.cats)]); }
});
