import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../www/js/aisles.js';
import * as L from '../../www/js/list.js';
import { unreachable } from '../../www/js/route.js';
import { overlap, within } from '../../www/js/shape.js';

const walls = { l: 1, r: 1, b: 1 };
const empty = (W = 20, H = 20) => ({ W, H, bars: [], walls });
const asStore = (g, list) => ({ id: 'm1', name: 'M', sample: false, w: g.W, h: g.H, entry: { x: g.W - 4, y: g.H - 1 }, exit: { x: 3, y: g.H - 1 }, shelves: list.map(({ id, x, y, w, h, a }) => ({ id: id.replaceAll('.', '_'), x, y, w, h, ...(a ? { a } : {}), cats: ['obst', 'brot'] })), places: {} });
/** Nichts überlappt, alles ist erreichbar, jedes Regal liegt an genau einem Gang, und Speichern verändert nichts */
function sound(g, what) {
  const list = G.faces(g, walls); const store = asStore(g, list);
  for (const [i, a] of list.entries()) { assert.ok(within(a, g.W, g.H), `${what}: ragt hinaus`); for (const b of list.slice(0, i)) assert.ok(!overlap(a, b), `${what}: ${a.id} überlappt ${b.id}`); }
  assert.equal(unreachable(store).length, 0, `${what}: nicht erreichbar`);
  for (const dir of ['gegen', 'mit']) { const tour = G.gaenge(g, list, dir, store.entry).flatMap(s => [...s.rechts, ...s.links]); assert.equal(tour.length, list.length, `${what}: Gänge`); assert.equal(new Set(tour).size, list.length); }
  const saved = L.clean({ ...L.fresh(), stores: [store] }).stores[0]; assert.deepEqual(saved.shelves, store.shelves, `${what}: anders gespeichert`);
}

test('Reihen längs, quer und schräg passen in jeder Größe', () => {
  for (const [o, v] of [['l', 0], ['q', 0], ['s', 0], ['s', 1], ['s', 2]]) for (const n of [1, 3, 6]) for (const k of [1, 2, 4]) for (const len of [5, 8]) {
    const what = [o, v, n, k, len].join(' '); const g = G.setzeGruppe(empty(), 'g1', 4, 4, { n, k, o, L: len, v }); assert.ok(g, what);
    sound({ ...g, walls }, what); assert.ok(G.gruppe(g, 'g1', g.p), `${what}: Gruppe zerfallen`);
    for (const to of ['l', 'q', 's'].filter(x => x !== o)) { const r = { ...G.gruppe(g, 'g1', g.p), p: g.p }; const t = G.stelleGruppe({ ...g, walls }, 'g1', g.p, G.richtung(r, to, true)); if (t) sound(t, `${what} nach ${to}`); }
  }
});
test('Einzelne Regale: Platz schaffen, vergrößern, an die Grenze stoßen', () => {
  const g = G.setzeGruppe(empty(), 'g1', 4, 4, { n: 3, k: 2, o: 'l', L: 8 }); const one = G.setze({ ...g, walls }, { x: 6, y: 8, w: 2, h: 9, id: 'z' });
  sound(one, 'Regal dazwischen');
  for (const side of ['l', 'r', 'o', 'b']) { const more = G.rand({ ...g, walls }, side, 2); sound(more, `größer ${side}`); assert.ok(more.W > g.W || more.H > g.H); }
  let x = { ...g, walls }; for (let i = 0; i < 90; i++) { const next = G.rand(x, 'r', 2); if (!next) break; x = { ...next, walls }; }
  assert.ok(x.W <= G.MAX && x.W > G.MAX - 3); assert.equal(G.rand(x, 'r', 2), null);
  let y = { ...g, walls }; for (let i = 0; i < 90; i++) { const next = G.rand(y, 'r', -2); if (!next) break; y = { ...next, walls }; } sound(y, 'so klein wie möglich');
});

const model = () => { const g = G.setzeGruppe(empty(), 'g1', 4, 4, { n: 3, k: 2, o: 's', L: 8, v: 1 }); return { id: 'm1', name: 'Mein Markt', art: 'drogerie', entry: 'l', exit: 'r', dir: 'mit', walls: { r: 1, b: 0, l: 1, rn: 3 }, W: g.W, H: g.H, bars: g.bars, grp: { g1: g.p }, two: 2, shelf: { [`${g.bars[0].id}l`]: { cats: ['obst'], items: { apfel: { name: 'Äpfel', b: 1, c: 2 } }, nur: { obst: { apfel: 1 } }, ohne: { birn: 1 } }, wr0: { cats: [], items: {}, off: 1 } }, none: { salz: 1 }, own: { kraut: 'gemuese' }, names: { kraut: 'Kraut' }, step: 2, max: 3, g: 1, f: 0 }; };
test('Leitfaden übersteht Speichern und Laden unverändert', () => {
  const m = model(); const once = G.readPlan(JSON.parse(JSON.stringify(m))); assert.deepEqual(JSON.parse(JSON.stringify(once.bars)), JSON.parse(JSON.stringify(m.bars))); assert.deepEqual(once.shelf, m.shelf); assert.deepEqual(G.readPlan(once), once);
  assert.ok(G.gruppe(once, 'g1', once.grp.g1)); assert.deepEqual(once.walls, m.walls);
  const s = L.clean({ ...L.fresh(), drafts: [m, m, { ...m, id: undefined }], standard: { drogerie: ['Seife', '', 3], quatsch: ['x'] } });
  assert.deepEqual(s.drafts.map(d => d.id), ['m1', undefined]); assert.deepEqual(s.standard, { drogerie: ['Seife'] }); assert.deepEqual(L.clean(JSON.parse(JSON.stringify(s))), s);
});
test('Kaputter Leitfaden: nur Brauchbares bleibt', () => {
  for (const bad of [null, 3, 'x', [], {}, { W: 'a', H: 3 }]) assert.equal(G.readPlan(bad), null);
  const m = G.readPlan({ W: 999, H: -5, art: '<b>', name: 7, entry: 'x', bars: [null, { id: 'a"b', x: 1, y: 1, w: 2, h: 2 }, { id: 'weit', x: 95, y: 1, w: 20, h: 2 }, { id: 's', a: 45, x: 1, y: 1, w: 4, h: 4 }], shelf: { '"><img>': { cats: ['obst', 'obst', '<x>', 5] }, y: null }, none: [1], own: { a: '"' }, grp: { g: { n: 1e9 } }, step: 77 });
  assert.deepEqual([m.W, m.H, m.art, m.name, m.entry, m.step], [96, 14, 'supermarkt', 'Mein Markt', 'r', 4]);
  assert.deepEqual(m.bars.map(b => b.id), ['ab']); assert.deepEqual(m.shelf, { img: { cats: ['obst', 'x'], items: {} } }); assert.deepEqual([m.none, m.own, m.grp.g.n], [{}, {}, 15]);
});
