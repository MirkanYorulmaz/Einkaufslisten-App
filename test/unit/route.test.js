import test from 'node:test';
import assert from 'node:assert/strict';
import { plan, segments, unreachable, cellOf, planOnce } from '../../www/js/route.js';
import { TEMPLATES, mirror } from '../../www/js/templates.js';
import { CATS } from '../../www/js/catalog.js';

const store = i => { const t = structuredClone(TEMPLATES[i]); t.shelves.forEach((s, n) => { s.id = `r${n}`; }); return { ...t, places: {} }; };
let seed = 1;
const rand = m => { seed = (seed * 48271) % 2147483647; return seed % m; };
const pick = n => { const all = CATS.map(c => c.id); return Array.from({ length: n }, () => all.splice(rand(all.length), 1)[0]).map(c => ({ key: c, cat: c })); };

// Unabhängige Gegenprobe: alle Reihenfolgen durchprobieren, Wege per einfacher Breitensuche nachrechnen
function bruteForce(s, items) {
  const single = its => plan(s, its).cost;
  const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
  const reach = items.map(i => plan(s, [i]));
  assert.ok(reach.every(r => r.stops.length === 1));
  const cells = i => { // alle Greifpunkte über einen Plan von/zu jedem Feld einsammeln
    const set = new Set();
    for (let c = 0; c < s.w * s.h; c += 7) { try { const p = plan({ ...s, exit: { x: c % s.w, y: Math.floor(c / s.w) } }, [i], { from: c }); set.add(p.stops[0].cell); } catch { /* Feld im Regal */ } }
    return [...set];
  };
  const pts = items.map(cells);
  const memo = new Map();
  const d = (a, b) => { const k = `${a}-${b}`; if (!memo.has(k)) memo.set(k, plan({ ...s, exit: { x: b % s.w, y: Math.floor(b / s.w) } }, [], { from: a }).cost); return memo.get(k); };
  const entry = cellOf(s, s.entry); const exit = cellOf(s, s.exit);
  let best = Infinity;
  for (const p of perms(items.map((_, i) => i))) {
    const go = (k, at, sum) => {
      if (sum >= best) return;
      if (k === p.length) { best = Math.min(best, sum + d(at, exit)); return; }
      for (const c of pts[p[k]]) go(k + 1, c, sum + d(at, c));
    };
    go(0, entry, 0);
  }
  return { best, single };
}

test('Vorlagen: jede Abteilung hat einen erreichbaren Platz, nichts überlappt', () => {
  for (const i of [0, 1]) {
    for (const s of [store(i), mirror(store(i))]) {
      assert.deepEqual(unreachable(s), []);
      const have = new Set(s.shelves.flatMap(r => r.cats));
      assert.deepEqual(CATS.filter(c => !have.has(c.id)).map(c => c.id), []);
      const used = new Set([cellOf(s, s.entry), cellOf(s, s.exit)]);
      for (const r of s.shelves) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        assert.ok(x >= 0 && y >= 0 && x < s.w && y < s.h);
        assert.ok(!used.has(y * s.w + x), `${s.id} doppelt belegt ${x},${y}`); used.add(y * s.w + x);
      }
    }
  }
});

test('Route ist die kürzeste (Gegenprobe über alle Reihenfolgen)', () => {
  for (let r = 0; r < 6; r++) {
    const s = store(r % 2); const items = pick(5);
    assert.equal(plan(s, items).cost, bruteForce(s, items).best);
  }
});

test('Näherung für lange Listen trifft fast immer das Optimum', () => {
  let same = 0;
  for (let r = 0; r < 20; r++) {
    const s = store(r % 2); const items = pick(11);
    const a = plan(s, items).cost; const b = plan(s, items, { heuristic: true }).cost;
    assert.ok(b >= a && b <= a * 1.05, `${b} statt ${a}`);
    if (a === b) same++;
  }
  assert.ok(same >= 17, `nur ${same}/20 optimal`);
});

test('Alle Abteilungen auf einmal: schnell und vollständig', () => {
  const s = store(1); const items = CATS.map(c => ({ key: c.id, cat: c.id }));
  const t = Date.now(); const p = plan(s, items);
  assert.ok(Date.now() - t < 2500);
  assert.equal(p.stops.flatMap(x => x.items).length, items.length);
});

test('Pfad läuft nie durch Regale und verbindet Eingang mit Kasse', () => {
  const s = store(0); const p = plan(s, pick(9));
  const blocked = new Set(s.shelves.flatMap(r => { const o = []; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) o.push(y * s.w + x); return o; }));
  assert.equal(p.path[0], cellOf(s, s.entry)); assert.equal(p.path.at(-1), cellOf(s, s.exit));
  p.path.forEach((c, i) => {
    assert.ok(!blocked.has(c));
    if (i) { const a = p.path[i - 1]; assert.ok(Math.abs(a % s.w - c % s.w) <= 1 && Math.abs(Math.floor(a / s.w) - Math.floor(c / s.w)) <= 1); }
  });
});

test('Nach dem Abhaken bleibt die Reihenfolge der restlichen Stopps gleich', () => {
  const s = store(0); let items = pick(10); let p = plan(s, items);
  while (p.stops.length > 1) {
    const order = p.stops.map(x => x.seg.id); const { cell, items: got } = p.stops[0];
    items = items.filter(i => !got.includes(i));
    p = plan(s, items, { from: cell, prev: order });
    assert.deepEqual(p.stops.map(x => x.seg.id), order.slice(1));
  }
});

test('Eigener Platz schlägt Abteilung, Unbekanntes wird gemeldet', () => {
  const s = store(0); const tk = s.shelves.find(r => r.cats[0] === 'tk');
  s.places.hefe = `${tk.id}/tk`;
  const p = plan(s, [{ key: 'hefe', cat: 'backen' }, { key: 'xyz', cat: null }]);
  assert.equal(p.stops[0].seg.cat, 'tk'); assert.equal(p.missing[0].key, 'xyz');
});

test('Tiefkühl zuletzt, exakt und genähert', () => {
  const s = store(0);
  const items = ['tk', 'obst', 'milch', 'pasta', 'wasser'].map(c => ({ key: c, cat: c, last: c === 'tk' }));
  for (const heuristic of [false, true]) assert.equal(plan(s, items, { heuristic }).stops.at(-1).seg.cat, 'tk');
});

test('Eingemauertes Regal gilt als nicht erreichbar', () => {
  const s = { w: 9, h: 9, entry: { x: 0, y: 8 }, exit: { x: 8, y: 8 }, places: {}, shelves: [
    { id: 'a', x: 4, y: 4, w: 1, h: 1, cats: ['obst'] }, { id: 'b', x: 3, y: 3, w: 3, h: 1, cats: [] }, { id: 'c', x: 3, y: 5, w: 3, h: 1, cats: [] },
    { id: 'd', x: 3, y: 4, w: 1, h: 1, cats: [] }, { id: 'e', x: 5, y: 4, w: 1, h: 1, cats: [] }] };
  assert.equal(unreachable(s).length, 1);
  assert.equal(plan(s, [{ key: 'o', cat: 'obst' }]).missing.length, 1);
});

test('Fächer teilen ein Regal der Länge nach', () => {
  const [a, b] = segments({ id: 'q', x: 2, y: 3, w: 2, h: 9, cats: ['x', 'y'] });
  assert.deepEqual([a.y, a.h, b.y, b.h], [3, 4.5, 7.5, 4.5]);
});

test('Der Weg wird nur neu berechnet, wenn sich etwas daran ändert', () => {
  const store = { w: 10, h: 10, entry: { x: 0, y: 9 }, exit: { x: 9, y: 9 }, places: {}, shelves: [{ id: 'a', x: 2, y: 2, w: 2, h: 2, cats: ['obst'] }, { id: 'b', x: 6, y: 2, w: 2, h: 2, cats: ['milch'] }] };
  const items = () => [{ id: '1', key: 'apfel', cat: 'obst' }]; const first = planOnce(store, items()); assert.equal(planOnce(structuredClone(store), items()), first);
  assert.notEqual(planOnce(store, items(), { from: 5 }), first); assert.equal(planOnce(store, [...items(), { id: '2', key: 'milch', cat: 'milch' }]).stops.length, 2);
  store.shelves[0].x = 1; assert.notDeepEqual(planOnce(store, items()).stops[0].seg.x, first.stops[0].seg.x);
});
