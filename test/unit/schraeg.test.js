import test from 'node:test';
import assert from 'node:assert/strict';
import { ANGLES, contains, corners, overlap, stretched, toLocal, turned, within } from '../../www/js/shape.js';
import { plan, segments, unreachable } from '../../www/js/route.js';
import { clean, fits, fresh, freeCell, resized } from '../../www/js/list.js';
import { exportMarket, readMarkets } from '../../www/js/share.js';
import { TEMPLATES, mirror } from '../../www/js/templates.js';
import { newStore } from '../../www/js/demo.js';
import { mapInner } from '../../www/js/map.js';

const room = (shelves, o = {}) => ({ id: 'm', name: 'T', w: 20, h: 20, entry: { x: 0, y: 19 }, exit: { x: 19, y: 19 }, places: {}, shelves: shelves.map((s, i) => ({ id: `s${i}`, cats: ['obst'], ...s })), ...o });
const near = (a, b) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-9), `${a} statt ${b}`);
const item = cat => ({ key: cat, cat });

test('Geometrie: Ecken, Rückrechnung, Überdeckung', () => {
  const s = { x: 4, y: 6, w: 4, h: 2, a: 45 }; const r = Math.SQRT1_2; near(corners(s)[0], [6 - 2 * r + r, 7 - 2 * r - r]); near(toLocal(s, 6, 7), [2, 1]); near(toLocal(s, ...corners(s)[2]), [4, 2]); near(corners({ ...s, a: 0 })[2], [8, 8]);
  assert.ok(contains(s, 6, 7) && !contains(s, 4.1, 7.9)); assert.ok(overlap(s, { x: 5, y: 7, w: 1, h: 1 })); assert.ok(!overlap(s, { x: 4, y: 7.6, w: 1, h: 1 }), 'liegt im Kasten, aber daneben'); assert.ok(!overlap(s, { ...s, x: 7, y: 3 })); assert.ok(overlap(s, { ...s, x: 5, y: 7 }));
  assert.ok(!within({ x: 0, y: 0, w: 6, h: 2, a: 45 }, 20, 20)); assert.ok(within({ x: 0, y: 2, w: 6, h: 2, a: 45 }, 20, 20));
});
test('Größe ziehen: die Ecke gegenüber bleibt stehen', () => {
  for (const a of ANGLES) { const s = { x: 8, y: 8, w: 4, h: 2, a }; const t = stretched(s, 7, 3); const [p, q] = [corners(s)[0], corners(t)[0]]; assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2, `${a}°`); assert.deepEqual([t.w, t.h], [7, 3]); }
});
test('Schräge Regale sind dicht und lassen trotzdem schmale Gänge offen', () => {
  // Diagonale Sperre quer durch die Ecke: der Artikel dahinter ist nicht erreichbar
  const wall = room([{ x: -0.25, y: 5, w: 14, h: 1, a: -45 }, { x: 1, y: 1, w: 1, h: 1, cats: ['milch'] }]); assert.ok(within(wall.shelves[0], 20, 20)); const p = plan(wall, [item('milch')]); assert.equal(p.stops.length + p.missing.length, 1);
  for (const a of [15, 30, 45, -15, -30, -45]) { const m = room([{ x: 5, y: 6, w: 10, h: 1, a, cats: ['obst'] }, { x: 5, y: 9.5, w: 10, h: 1, a, cats: ['milch'] }]); assert.ok(m.shelves.every(s => fits(m, s)), `${a}`); assert.equal(plan(m, [item('obst'), item('milch')]).missing.length, 0, `${a}°`); assert.equal(unreachable(m).length, 0); }
});
test('Der Weg läuft glatt an der Schräge entlang statt in Treppen', () => {
  const m = room([{ x: 5, y: 8.5, w: 10, h: 1, a: 45 }], { entry: { x: 4, y: 7 }, exit: { x: 12, y: 15 } }); const { cost } = plan(m, []); assert.ok(cost <= 8 * 14 + 12, `Weg kostet ${cost}`);
});
test('Mehrere Fächer: jedes ist von seiner Stelle aus erreichbar', () => {
  const m = room([{ x: 5, y: 9, w: 9, h: 2, a: 45, cats: ['obst', 'milch', 'brot'] }]); const cells = ['obst', 'milch', 'brot'].map(c => plan(m, [item(c)]).stops[0].cell % 20); assert.ok(cells[0] < cells[1] && cells[1] < cells[2], String(cells));
  const tall = room([{ x: 9, y: 5, w: 2, h: 9, a: 30, cats: ['obst', 'brot'] }]); assert.ok(plan(tall, [item('obst')]).stops[0].cell < plan(tall, [item('brot')]).stops[0].cell);
});
test('Türen: nicht unter einem schrägen Regal', () => {
  const m = room([{ x: 5, y: 9, w: 8, h: 2, a: 45 }]); assert.ok(!freeCell(m, { x: 8, y: 9 })); assert.ok(freeCell(m, { x: 5, y: 12 })); assert.ok(!fits({ ...m, shelves: [], entry: { x: 8, y: 9 } }, m.shelves[0]));
});
test('Spiegeln, Größe ändern, Teilen und Sicherung erhalten die Schräge', () => {
  const m = newStore('dm', TEMPLATES.find(t => t.id === 'drogerie')); const twin = mirror(m); assert.ok(twin.shelves.every(s => fits(twin, s))); assert.deepEqual(twin.shelves.map(s => s.a || 0), m.shelves.map(s => (s.a ? -s.a : 0))); assert.equal(unreachable(twin).length, 0);
  assert.equal(resized(m, 'w', 1).shelves.find(s => s.a).x, m.shelves.find(s => s.a).x); const edge = room([{ x: 13, y: 9, w: 6, h: 2, a: 45 }]); edge.shelves[0].x = 14; assert.ok(fits(edge, edge.shelves[0])); assert.equal(resized(edge, 'w', -1).shelves[0].x, 13);
  const s = fresh(); s.stores.push(m); const { found, broken } = readMarkets(fresh(), exportMarket(s, m)); assert.equal(broken, 0); assert.deepEqual(found[0].store.shelves.map(({ id, ...r }) => r), m.shelves.map(({ id, ...r }) => r));
  const back = clean({ v: 1, stores: [{ ...room([]), shelves: [{ x: 5.1, y: 9, w: 8, h: 2, a: 45 }, { x: 2, y: 2, w: 1, h: 1, a: 17 }, { x: NaN, y: 'x', w: 99, h: 2, a: 45 }] }] }).stores[0].shelves; assert.deepEqual(back.map(x => [x.x, x.a]), [[5, 45], [2, undefined]]);
});
test('Zeichnung: gedreht, Schrift nie auf dem Kopf', () => {
  for (const [w, h, a, want] of [[8, 2, 45, 45], [8, 2, -45, -45], [2, 8, 45, -45], [2, 8, -45, 45], [2, 8, 30, -60]]) { const svg = mapInner(fresh(), room([{ x: 9, y: 9, w, h, a }])); assert.ok(svg.includes(`rotate(${a} `)); const inner = Number(svg.match(/<text[^>]*rotate\((-?\d+)/)?.[1] || 0); assert.equal(a + inner, want); assert.ok(Math.abs(a + inner) < 90); }
  assert.ok(!mapInner(fresh(), room([{ x: 9, y: 9, w: 4, h: 2 }])).includes('<g data-shelf="s0" transform'));
});
test('Drehen: 15-Grad-Schritte, über 45 Grad tauschen die Seiten, die Abteilungen drehen sich mit', () => {
  const s = { id: 's', x: 8, y: 9, w: 6, h: 2, cats: ['a', 'b'] }; const get = (deg, from = s) => { const t = turned(from, deg); return [t.w, t.h, t.a || 0, t.cats.join('')]; };
  assert.deepEqual([0, 7, 8, 40, 45, 60, 90, 180, -45, -60, -90, 360].map(d => get(d)), [[6, 2, 0, 'ab'], [6, 2, 0, 'ab'], [6, 2, 15, 'ab'], [6, 2, 45, 'ab'], [6, 2, 45, 'ab'], [2, 6, -30, 'ab'], [2, 6, 0, 'ab'], [6, 2, 0, 'ba'], [6, 2, -45, 'ab'], [2, 6, 30, 'ba'], [2, 6, 0, 'ba'], [6, 2, 0, 'ab']]);
  const tall = { ...s, x: 10, y: 7, w: 2, h: 6 }; assert.deepEqual([90, -90, 45, 120].map(d => get(d, tall)), [[6, 2, 0, 'ba'], [6, 2, 0, 'ab'], [2, 6, 45, 'ab'], [6, 2, 30, 'ba']]); assert.deepEqual(get(30, { ...s, a: 30 }), [2, 6, -30, 'ab']);
  // Erstes Fach liegt nach jeder Drehung dort, wohin es sich wirklich gedreht hat, und die Mitte bleibt stehen
  const first = r => { const g = segments(r)[0]; const [c, i] = [Math.cos((r.a || 0) * Math.PI / 180), Math.sin((r.a || 0) * Math.PI / 180)]; const dx = g.x + g.w / 2 - r.x - r.w / 2; const dy = g.y + g.h / 2 - r.y - r.h / 2; return [dx * c - dy * i, dx * i + dy * c, g.cat]; };
  for (let d = -345; d < 360; d += 15) { const t = turned(s, d); const r = d * Math.PI / 180; const f = first(t); const sign = f[2] === 'a' ? 1 : -1; assert.ok(Math.hypot(f[0] * sign + 1.5 * Math.cos(r), f[1] * sign + 1.5 * Math.sin(r)) < 0.01, `${d}°`); assert.ok(Math.hypot(t.x + t.w / 2 - 11, t.y + t.h / 2 - 10) < 0.8); }
});
test('Griffe liegen auch am Rand auf dem Plan', () => {
  const svg = mapInner(fresh(), room([{ x: 0, y: 0, w: 2, h: 20 }]), { selected: 's0' }); const c = [...svg.matchAll(/data-grip="(\w+)"><circle class="hit" cx="([\d.]+)" cy="([\d.]+)"/g)]; assert.deepEqual(c.map(m => m[1]), ['turn', 'size']); assert.ok(c.every(m => m[2] >= 8 && m[2] <= 192 && m[3] >= 8 && m[3] <= 192));
  assert.ok(!mapInner(fresh(), room([{ x: 5, y: 5, w: 2, h: 2 }])).includes('data-grip')); assert.match(mapInner(fresh(), room([{ x: 5, y: 5, w: 4, h: 2, a: 30 }]), { selected: 's0', tilting: true }), /class="tilt".*30°/);
});
