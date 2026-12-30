import test from 'node:test';
import assert from 'node:assert/strict';
import { findsRecipe, fresh, recipeIngs, saveRecipe, usesAll } from '../../www/js/list.js';

const make = (name, text) => saveRecipe(fresh(), null, { name, portions: 2, text });

test('Suche nach Name und Zutat, ohne Rücksicht auf Umlaute, Groß- und Kleinschreibung und Mehrzahl', () => {
  const r = make('Rote Linsensuppe', '250 g rote Linsen\n1 Zwiebel\n2 Möhren\n100 g Reis');
  for (const q of ['', '  ', 'suppe', 'LINSEN', 'zwiebeln', 'Möhre', 'mohren', 'suppe zwiebel', 'zwi']) assert.ok(findsRecipe(r, q), q);
  for (const q of ['ei', 'eier', 'suppe lauch', 'kuchen']) assert.ok(!findsRecipe(r, q), q);
  assert.ok(findsRecipe(make('Rührei', '1 Ei'), 'Eier')); assert.ok(findsRecipe(make('Omelett', '3 Eier'), 'ei'));
});

test('Zutaten sammeln, je Rezept einmal gezählt, und alle gewählten verlangen', () => {
  const a = make('A', '1 Zwiebel\n2 Zwiebeln\n1 Ei'); const b = make('B', '2 Zwiebeln\n1 Lauch'); const all = recipeIngs([a, b]);
  assert.deepEqual(all.map(x => x.n), [2, 1, 1]); assert.match(all[0].name, /Zwiebel/); assert.deepEqual(all.slice(1).map(x => x.name), ['Ei', 'Lauch']);
  const [onion, egg] = all.map(x => x.key); assert.ok(usesAll(a, [onion, egg])); assert.ok(!usesAll(b, [onion, egg])); assert.ok(usesAll(b, []));
});
