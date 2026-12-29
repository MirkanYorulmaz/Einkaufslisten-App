import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRecipes, exportRecipes, mergeRecipes, readList, readRecipes, toFile } from '../../www/js/share.js';
import { changes, replay } from '../../www/js/history.js';
import { addMeal, clean, fresh, listMeal, saveRecipe, setRecipe } from '../../www/js/list.js';
import { demo } from '../../www/js/demo.js';

const copy = s => clean(JSON.parse(JSON.stringify(s)));
const pure = r => ({ ...r, id: 0, ings: r.ings.map(({ skip, ...i }) => i) });
const pancake = (s, text = '200 g Mehl\n3 Eier', steps = 'Rühren.\n\nBacken.') => saveRecipe(s, null, { name: 'Pfannkuchen', portions: 2, text, steps });
const run = (s, change) => { const before = copy(s); change(); return changes(before, s, ['recipes']); };
const amount = (s, key) => s.items.find(i => i.key === key)?.parts.reduce((n, p) => n + p.n, 0);

test('Alle Rezepte kommen vollständig an, ein einzelnes ist auch als Text lesbar', () => {
  const a = demo(); a.recipes[0].url = 'https://example.org/suppe'; a.recipes[0].ings[0].skip = true; const b = fresh();
  const all = readRecipes(toFile(exportRecipes(a.recipes))); assert.equal(all.kind, 'rezepte'); assert.ok(compareRecipes(b, all.items).every(x => x.state === 'neu'));
  assert.equal(mergeRecipes(b, all.items).length, 3); assert.deepEqual(b.recipes.map(pure), a.recipes.map(pure)); assert.ok(b.recipes.every(r => r.ings.every(i => i.skip === false))); assert.equal(b.items.length, 0);
  assert.ok(compareRecipes(b, all.items).every(x => x.state === 'gleich')); assert.equal(new Set(b.recipes.map(r => r.id)).size, 3);
  const text = exportRecipes([a.recipes[2]]); assert.match(text, /^Pfannkuchen, Rezept aus der App Laufliste\n\nZutaten für 2 Portionen:\n200 g Mehl\n/); assert.match(text, /Mehl, Milch, Eier und Salz glatt rühren/);
  const c = fresh(); mergeRecipes(c, all.items, { skip: new Set([0, 2]) }); assert.deepEqual(c.recipes.map(r => r.name), ['Spaghetti Bolognese']);
});

test('Gleicher Name, anderer Inhalt: so lassen, ersetzen oder beide behalten', () => {
  const a = fresh(); pancake(a, '250 g Mehl\n3 Eier'); const { items } = readRecipes(exportRecipes(a.recipes));
  const s = fresh(); const mine = pancake(s); mine.name = 'pfannkuchen'; const before = JSON.stringify(s);
  assert.deepEqual(compareRecipes(s, items).map(x => [x.state, x.differs]), [['doppelt', ['Zutaten']]]); mergeRecipes(s, items); assert.equal(JSON.stringify(s), before, 'ohne Entscheidung keine Änderung');
  mergeRecipes(s, items, { how: new Map([[0, 'beide']]) }); assert.deepEqual(s.recipes.map(r => [r.name, r.ings[0].n]), [['pfannkuchen', 200], ['Pfannkuchen (2)', 250]]); assert.equal(compareRecipes(s, items)[0].state, 'gleich', 'beim zweiten Import nicht noch einmal');
  s.recipes.pop(); mergeRecipes(s, items, { how: new Map([[0, 'ersetzen']]) }); assert.deepEqual(s.recipes.map(r => [r.id, r.name, r.ings[0].n]), [[mine.id, 'Pfannkuchen', 250]]);
  const twice = fresh(); pancake(twice, '1 Ei'); pancake(twice, '2 Eier'); pancake(twice, '2 Eier'); const two = readRecipes(exportRecipes(twice.recipes)).items; assert.equal(two.length, 2, 'dasselbe Rezept zählt einmal');
  mergeRecipes(s, two, { how: new Map([[0, 'ersetzen'], [1, 'ersetzen']]) }); assert.deepEqual(s.recipes.map(r => [r.name, r.ings[0].n]), [['Pfannkuchen', 1], ['Pfannkuchen (2)', 2]]);
});

test('Ersetzen und Zurücknehmen ziehen Liste und Wochenplan mit', () => {
  const a = fresh(); pancake(a, '250 g Mehl\n3 Eier', 'Anders.'); const { items } = readRecipes(exportRecipes(a.recipes));
  const s = fresh(); const r = pancake(s); setRecipe(s, r, 2, ['ei']); const skipped = r.ings.map(i => i.skip); listMeal(s, addMeal(s, '2026-12-30', { recipe: r })); s.cook = { id: r.id, n: null, done: [0] };
  assert.equal(amount(s, 'mehl'), 400); const list = run(s, () => mergeRecipes(s, items, { how: new Map([[0, 'ersetzen']]) }));
  assert.equal(amount(s, 'mehl'), 500); assert.deepEqual([s.recipes[0].ings.map(i => i.skip), s.cook.done], [skipped, []]);
  setRecipe(s, s.recipes[0], 0); assert.deepEqual(replay(s, list, true), { done: 1, kept: 0 }, 'die Abwahl zählt nicht als Änderung'); assert.equal(amount(s, 'mehl'), 200);
  replay(s, list, false); assert.equal(amount(s, 'mehl'), 250); saveRecipe(s, r.id, { name: 'Pfannkuchen', portions: 2, text: '1 Ei' }); assert.deepEqual(replay(s, list, true), { done: 0, kept: 1 });
});

test('Neues Rezept zurücknehmen: nur solange es weder auf der Liste noch im Plan steht', () => {
  const a = demo(); const s = fresh(); const list = run(s, () => mergeRecipes(s, readRecipes(exportRecipes(a.recipes)).items)); assert.equal(list.length, 3);
  setRecipe(s, s.recipes[0], 4); const meal = addMeal(s, '2026-12-30', { recipe: s.recipes[1] }); assert.deepEqual(replay(s, list, true), { done: 1, kept: 2 }); assert.equal(s.recipes.length, 2); assert.equal(meal.r, s.recipes[1].id);
  assert.deepEqual(replay(s, list, false), { done: 1, kept: 2 }); assert.equal(s.recipes.length, 3);
});

test('Beschädigtes und Untergeschobenes', () => {
  const text = exportRecipes(demo().recipes); assert.equal(readRecipes('Milch'), null); for (const bad of [text.slice(0, -3), 'LL3:abc.', `LL3:${btoa('null')}.`, `LL3:${btoa('[[1]]')}.`]) assert.deepEqual(readRecipes(bad), { broken: true });
  const evil = `LL3:${btoa(JSON.stringify([['<b>x', 1e9, [['__proto__', -4, '<i>'], [7, 1, 'g']], [{}, 'Gut.'], 'javascript:alert(1)'], ['', 1, [], [], '']]))}.`;
  const [x, ...rest] = readRecipes(evil).items; assert.equal(rest.length, 0); assert.deepEqual([x.portions, x.ings, x.steps, x.url], [99, [{ name: '__proto__', n: null, u: '', skip: false }], ['Gut.'], '']);
  const odd = fresh(); saveRecipe(odd, null, { name: 'LL3: LL2: Suppe', portions: 1, text: '1 Ei' }); const code = exportRecipes(odd.recipes); assert.equal(readRecipes(code).items[0].name, 'LL3: LL2: Suppe'); assert.equal(readList(fresh(), code), null);
});
