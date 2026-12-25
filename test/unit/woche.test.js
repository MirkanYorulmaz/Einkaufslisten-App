import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../www/js/list.js';
import * as W from '../../www/js/week.js';
import { parseList, sumAmounts } from '../../www/js/parse.js';

const setup = () => { const s = L.fresh(); const r = L.saveRecipe(s, null, { name: 'Suppe', portions: 2, text: '200 g Linsen\n1 Zwiebel\nSalz' }); return { s, r }; };
const list = s => s.items.map(i => [i.name, sumAmounts(i.parts)[0]?.n ?? null, !!i.done]);
const find = (s, name) => s.items.find(i => i.name === name);

test('Tage: Monats- und Jahreswechsel, Schaltjahr, Zeitumstellung', () => {
  assert.equal(W.plusDays('2026-12-31', 1), '2027-01-01'); assert.equal(W.plusDays('2028-02-28', 1), '2028-02-29'); assert.equal(W.plusDays('2026-03-28', 2), '2026-03-30'); assert.equal(W.plusDays('2026-10-26', -2), '2026-10-24');
  assert.deepEqual(W.nextDays('2026-12-30', 3), ['2026-12-30', '2026-12-31', '2027-01-01']); assert.equal(W.toDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.deepEqual([W.weekday('2026-12-25'), W.shortDay('2026-12-29'), W.dayMonth('2026-12-05')], ['Freitag', 'Di', '5.12.']);
  for (const bad of ['2026-02-30', '2026-13-01', '26-1-1', '', null, 5, '2026-12-25x']) assert.equal(W.isDay(bad), false, String(bad)); assert.ok(W.isDay('2028-02-29'));
});
test('Tagesnamen im Verhältnis zu heute', () => {
  const n = d => W.dayName(d, '2026-12-25'); assert.deepEqual(['2026-12-25', '2026-12-26', '2026-12-31', '2027-01-01', '2026-12-24'].map(n), ['Heute', 'Morgen', 'Donnerstag', 'Freitag, 1.1.', 'Donnerstag, 24.12.']);
});
test('Planen setzt Zutaten auf die Liste, auch zweimal dasselbe Gericht', () => {
  const { s, r } = setup(); const a = L.addMeal(s, '2026-12-28', { recipe: r }); assert.deepEqual(list(s), [['Linsen', 200, false], ['Zwiebel', 1, false], ['Salz', null, false]]); assert.equal(L.mealState(s, a), 'liste');
  L.listMeal(s, a, 4); const b = L.addMeal(s, '2026-12-30', { recipe: r }); assert.equal(b.n, 4, 'übernimmt die letzte Portionszahl'); assert.equal(list(s)[0][1], 800);
  L.dropMeal(s, a.id); L.dropMeal(s, 'gibtsnicht'); assert.equal(list(s)[0][1], 400); assert.equal(s.plan.length, 1); L.unlistMeal(s, b); assert.deepEqual([s.items.length, L.mealState(s, b)], [0, 'aus']);
});
test('Eigene Einkäufe und das Rezept ohne Plan bleiben getrennt', () => {
  const { s, r } = setup(); L.addItems(s, parseList('100 g Linsen')); L.setRecipe(s, r, 2); const m = L.addMeal(s, '2026-12-28', { recipe: r }); assert.equal(list(s)[0][1], 500);
  L.setRecipe(s, r, 0); assert.equal(list(s)[0][1], 300); L.dropMeal(s, m.id); assert.deepEqual(list(s), [['Linsen', 100, false]]);
});
test('Freie Einträge haben keine Zutaten, leere gibt es nicht', () => {
  const { s } = setup(); const m = L.addMeal(s, '2026-12-28', { name: ' Essen gehen ' }); assert.deepEqual([m.name, L.mealState(s, m), s.items.length, L.listMeal(s, m).length], ['Essen gehen', '', 0, 0]); assert.equal(L.addMeal(s, '2026-12-28', { name: '  ' }), null); assert.equal(s.plan.length, 1);
});
test('Gekauftes kommt beim Ändern nicht noch einmal auf die Liste', () => {
  const { s, r } = setup(); const m = L.addMeal(s, '2026-12-28', { recipe: r });
  find(s, 'Linsen').done = 1; L.listMeal(s, m, 4); assert.deepEqual(list(s).find(x => x[0] === 'Linsen'), ['Linsen', 200, true], 'im Wagen bleibt im Wagen'); assert.equal(find(s, 'Zwiebel').parts[0].n, 2);
  L.finish(s); assert.equal(m.skip.length, 1); assert.equal(L.mealState(s, m), 'liste'); L.listMeal(s, m); assert.ok(!find(s, 'Linsen'));
  for (const i of s.items) i.done = 2; L.finish(s); assert.equal(L.mealState(s, m), 'da'); assert.equal(m.skip.length, 3);
});
test('Rezept ändern oder löschen wirkt auf geplante Gerichte', () => {
  const { s, r } = setup(); const m = L.addMeal(s, '2026-12-28', { recipe: r }); const off = L.addMeal(s, '2026-12-29', { recipe: r }); L.unlistMeal(s, off);
  L.saveRecipe(s, r.id, { name: 'Suppe', portions: 2, text: '300 g Linsen' }); assert.deepEqual(list(s), [['Linsen', 300, false]]); assert.equal(L.mealState(s, m), 'liste');
  L.deleteRecipe(s, r.id); assert.deepEqual([s.items.length, s.plan.length], [0, 0]);
});
test('Sicherung: Plan bleibt erhalten, Kaputtes fliegt raus', () => {
  const { s, r } = setup(); L.addMeal(s, '2026-12-28', { recipe: r }); L.addMeal(s, '2026-12-29', { name: 'Reste' }); const back = L.clean(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.plan, s.plan); assert.equal(L.mealState(back, back.plan[0]), 'liste'); assert.deepEqual(L.clean({ v: 1 }).plan, []);
  const bad = L.clean({ v: 1, plan: [null, { day: '2026-02-31', name: 'x' }, { day: '2026-02-01', r: 'weg' }, { id: 'a"', day: '2026-02-01', name: 'ok', n: 1e9, skip: [1, '', 'a'] }, { id: 'a', day: '2026-02-01', name: 'zwei' }] }).plan;
  assert.deepEqual(bad.map(m => [m.name, m.n, m.skip]), [['ok', 99, ['a']], ['zwei', 1, []]]); assert.notEqual(bad[0].id, bad[1].id);
});
test('Aus dem Plan genommen, während schon etwas im Wagen liegt', () => {
  const { s, r } = setup(); const m = L.addMeal(s, '2026-12-28', { recipe: r }); find(s, 'Linsen').done = 1; L.dropMeal(s, m.id); assert.deepEqual(list(s), [['Linsen', 200, true]]); assert.equal(s.items[0].parts[0].src, 'hand');
  L.setRecipe(s, r, 2); find(s, 'Zwiebel').done = 1; L.deleteRecipe(s, r.id); assert.ok(s.items.every(i => i.done && i.parts.every(p => p.src === 'hand')));
});
