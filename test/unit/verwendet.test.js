import test from 'node:test';
import assert from 'node:assert/strict';
import { addMeal, boughtLately, clean, cookToday, deleteRecipe, finish, fresh, lastUsed, mealState, saveRecipe, setRecipe, sortRecipes } from '../../www/js/list.js';

const DAY = 864e5; const NOW = 1.8e12;
const add = (s, name, text) => saveRecipe(s, null, { name, portions: 2, text });
const buy = s => { for (const i of s.items) i.done = 1; };

test('Gekauft ist ein Rezept, wenn nichts mehr offen ist, und nur zwei Wochen lang neulich', () => {
  const s = fresh(); const a = add(s, 'A', '1 Ei\n1 Gurke'); add(s, 'B', '1 Kohl'); setRecipe(s, a, 4);
  s.items[0].done = 1; finish(s, NOW); assert.deepEqual(boughtLately(s, NOW), [], 'die Gurke fehlt noch');
  buy(s); finish(s, NOW); assert.deepEqual(boughtLately(s, NOW), [a]); assert.deepEqual(s.bought[a.id], { t: NOW, n: 4 });
  assert.deepEqual(boughtLately(s, NOW + 15 * DAY), []); assert.equal(lastUsed(s, a.id), NOW);
  const back = clean(JSON.parse(JSON.stringify(s))); assert.deepEqual({ ...back.bought }, { ...s.bought });
  deleteRecipe(s, a.id); assert.equal(Object.keys(s.bought).length, 0);
  assert.equal(Object.keys(clean({ v: 1, bought: { weg: { t: 5, n: 1 } }, cooked: { weg: 5 } }).bought).length, 0);
});

test('Für heute einplanen: nichts kommt noch einmal auf die Liste, Geplantes wird vorgezogen', () => {
  const s = fresh(); const a = add(s, 'A', '1 Ei'); const b = add(s, 'B', '1 Kohl'); setRecipe(s, a, 4); const later = addMeal(s, '2026-12-31', { recipe: b }); buy(s); finish(s, NOW);
  const m = cookToday(s, a, '2026-12-30'); assert.deepEqual([m.day, m.n, mealState(s, m), s.items.length], ['2026-12-30', 4, 'da', 0]);
  assert.equal(cookToday(s, b, '2026-12-30'), later); assert.deepEqual([later.day, s.plan.length], ['2026-12-30', 2]);
});

test('Sortieren nach zuletzt verwendet, Unbenutztes bleibt dahinter in alter Reihenfolge', () => {
  const s = fresh(); const [a, b, c, d] = ['A', 'B', 'C', 'D'].map(n => add(s, n, '1 Ei')); s.cooked[c.id] = 5; s.bought[d.id] = { t: 9, n: 1 }; s.opts.sort = 'benutzt';
  assert.deepEqual(sortRecipes(s), [d, c, a, b]); assert.equal(clean(JSON.parse(JSON.stringify(s))).opts.sort, 'benutzt');
});
