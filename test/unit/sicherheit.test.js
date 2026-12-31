import test from 'node:test';
import assert from 'node:assert/strict';
import { readRecipe, findUrl } from '../../www/js/webrecipe.js';
import { recognise, parseIngredients, parseItem, parseList, sumAmounts } from '../../www/js/parse.js';
import { addMeal, listMeal, dropMeal, fresh, clean, addItems, setRecipe, saveRecipe, setAmounts, stepItem, finish, resized, fits, dropStalePlaces, renameItem } from '../../www/js/list.js';
import { contains } from '../../www/js/shape.js';
import { plan, segments } from '../../www/js/route.js';
import { exportMarkets, readMarkets, addMarkets } from '../../www/js/share.js';
import { TEMPLATES } from '../../www/js/templates.js';
import { demo, newStore } from '../../www/js/demo.js';
import { CATS, classify } from '../../www/js/catalog.js';
import { catIcon } from '../../www/js/icons.js';

let seed = 42; const rand = m => { seed = (seed * 48271) % 2147483647; return seed % m; }; const pick = a => a[rand(a.length)];
const fast = (what, ms, f) => { const t = Date.now(); f(); assert.ok(Date.now() - t < ms, `${what} dauerte ${Date.now() - t} ms`); };
const big = s => s.repeat(Math.ceil(4e6 / s.length)).slice(0, 4e6);

test('Bösartige Webseiten frieren die App nicht ein', () => {
  for (const s of ['<', '<script type="application/ld+json">', '<script ld+json', '<li itemprop="recipeIngredient">', '<div itemprop="recipeInstructions" ', '<h1', '<h1>a', '<meta og:title" content="', '<meta "og:image"', '<meta "og:image" content="a">', '<a <b ', '&#', '<title>']) fast(s, 3000, () => readRecipe(big(s)));
  fast('tiefes JSON', 1000, () => readRecipe(`<script type="application/ld+json">${'['.repeat(5000)}${']'.repeat(5000)}</script>`));
  const sent = text => `<script>self.__next_f.push(${JSON.stringify([1, text])})</script>`;
  for (const s of ['__next_f.push(', '__next_f.push([1,"a"])</script>']) fast(s, 3000, () => readRecipe(big(s)));
  for (const s of ['1:Tfffff,{', '"__html":"{', '"__html":"{\\\\', '1:T']) fast(s, 3000, () => readRecipe(sent(big(s).slice(0, 1.5e6))));
  fast('Adresse', 500, () => findUrl(`https://${big('a.')}`));
});
test('Riesige Eingaben bleiben schnell und begrenzt', () => {
  for (const s of ['1 ', 'a ', '½', ', ', '(', '1/', '- ', 'und ', 'große ', 'ABC ', '1-', 'x 1 ']) fast(s, 1500, () => { parseItem(big(s)); parseList(big(s)); parseIngredients(`${big(s)}\nx`); });
  assert.equal(parseList('a\n'.repeat(9000)).length, 500); assert.equal(parseItem('999999999999 Milch').n, 99999);
});
test('Sehr viele Halte: Weg bleibt schnell und vollständig, Tiefkühl am Ende', () => {
  const shelves = []; for (let y = 1; y < 58; y += 2) for (let x = 1; x < 58; x += 2) shelves.push({ id: `s${shelves.length}`, x, y, w: 1, h: 1, cats: ['obst'] });
  const store = { w: 60, h: 60, entry: { x: 0, y: 59 }, exit: { x: 59, y: 59 }, shelves, places: {} };
  for (const n of [40, 120]) { const items = shelves.slice(0, n).map((s, i) => { store.places[`k${i}`] = `${s.id}/obst`; return { key: `k${i}`, cat: null, last: i === 0 }; }); fast(`${n} Halte`, 4000, () => { const p = plan(store, items); assert.equal(p.stops.length, n); assert.equal(p.stops.at(-1).items[0].key, 'k0'); }); }
});
test('Namen eingebauter Funktionen sind ganz normale Wörter', () => {
  for (const w of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'prototype']) {
    const s = fresh(); addItems(s, recognise(w, s)); addItems(s, recognise(w, s));
    assert.equal(s.items[0].cat, null, w); assert.equal(Object.values(s.freq)[0].c, 2); assert.equal(classify(w), null); assert.match(catIcon(w), /^<svg/); assert.doesNotMatch(catIcon(w), /native code/);
    assert.equal(({}).polluted, undefined);
  }
  assert.equal(readRecipe(`<script type="application/ld+json">{"@type":"Recipe","name":"&toString;","recipeIngredient":["Mehl"]}</script>`).name, '&toString;');
  clean(JSON.parse('{"v":1,"learned":{"__proto__":"obst"},"freq":{"__proto__":{"name":"x","c":1}},"onList":{"__proto__":3}}')); assert.equal(({}).c, undefined);
});
test('Sicherung: nur bekannte Felder, saubere Kennungen, keine Doppelten', () => {
  const s = clean({ v: 1, extra: 'weg', items: [{ id: 'a"><', name: 'A', cat: '<i>', parts: [{ n: 1e99, u: 'constructor' }], done: 1e300, at: { cell: -4 } }, { id: 'a', name: 'B' }, { id: 'a', name: 'C' }], stores: [{ id: 'm/1', shelves: [{ id: 's', x: 3, y: 3, w: 1, h: 1, cats: ['a/b'] }, { id: 's', x: 6, y: 3, w: 1, h: 1 }] }], recipes: [{ name: 'R', url: 'http://unsicher.de', ings: [{ name: 'x', u: 'g', n: -1 }] }] });
  assert.equal(s.extra, undefined); assert.equal(new Set(s.items.map(i => i.id)).size, 3); assert.ok(s.items.every(i => /^[\w-]+$/.test(i.id)));
  assert.deepEqual([s.items[0].cat, s.items[0].parts[0].u, s.items[0].parts[0].n, s.items[0].done, s.items[0].at], ['i', '', 99999, 1e15, null]);
  assert.equal(new Set(s.stores[0].shelves.map(x => x.id)).size, 2); assert.equal(s.stores[0].shelves[0].cats[0], 'ab'); assert.equal(s.recipes[0].url, '');
});
test('Zufällige Daten bringen Sicherung und Marktcode nie zum Absturz', () => {
  const junk = d => (d > 3 ? pick([null, 1, -1, 'x', '', true, 1e308, NaN]) : pick([() => null, () => rand(100) - 20, () => 'abc'.repeat(rand(40)), () => Array.from({ length: rand(5) }, () => junk(d + 1)), () => Object.fromEntries(['id', 'name', 'items', 'stores', 'shelves', 'x', 'y', 'w', 'h', 'cats', 'parts', 'ings', 'at', 'cell', 'entry'].filter(() => rand(2)).map(k => [k, junk(d + 1)]))])());
  for (let i = 0; i < 400; i++) {
    const raw = { v: 1 }; for (const k of ['plan', 'stock', 'items', 'recipes', 'stores', 'custom', 'learned', 'freq', 'onList', 'opts', 'cook', 'storeId', 'trips', 'icons', 'drafts', 'standard']) raw[k] = junk(0);
    const s = clean(raw); assert.deepEqual(JSON.parse(JSON.stringify(clean(JSON.parse(JSON.stringify(s))))), JSON.parse(JSON.stringify(s)), 'zweites Einlesen ändert nichts');
    for (const m of s.stores) { assert.ok(m.shelves.every(x => fits(m, x))); plan(m, [{ key: 'x', cat: 'obst' }]); }
    readMarkets(fresh(), `LL1:${Buffer.from(JSON.stringify(junk(0)) ?? 'null').toString('base64')}.`);
  }
});
test('Zufälliger Alltag: Mengen, Rezepte und Liste bleiben stimmig', () => {
  const foods = ['Milch', 'Mehl', 'Eier', 'Zorbfix', 'Tomaten', 'Käse', 'Salz']; const units = ['', 'g', 'kg', 'ml', 'Dose', 'EL'];
  for (let run = 0; run < 60; run++) {
    const s = fresh(); const recipes = [0, 1].map(i => saveRecipe(s, null, { name: `R${i}`, portions: 1 + rand(4), text: Array.from({ length: 1 + rand(4) }, () => `${1 + rand(9)} ${pick(units)} ${pick(foods)}`).join('\n') }));
    for (let i = 0; i < 40; i++) {
      const item = s.items.length ? pick(s.items) : null;
      pick([() => addItems(s, parseList(`${1 + rand(5)} ${pick(units)} ${pick(foods)}`)), () => setRecipe(s, pick(recipes), rand(4), rand(2) ? [] : null), () => item && stepItem(s, item, rand(2) ? 1 : -1), () => item && setAmounts(s, item, rand(3) ? [{ n: 1 + rand(900), u: pick(['', 'g', 'ml', 'Dose']) }] : []), () => { if (item) item.done = item.done ? 0 : 1 + i; }, () => item && renameItem(s, item.id, pick(foods)), () => !rand(6) && finish(s), () => addMeal(s, '2026-12-28', { recipe: pick(recipes) }), () => s.plan.length && listMeal(s, pick(s.plan), 1 + rand(4), rand(2) ? [] : undefined), () => s.plan.length && dropMeal(s, pick(s.plan).id)])();
      for (const x of s.items) { assert.ok(x.parts.length, 'jeder Artikel hat eine Herkunft'); assert.ok(sumAmounts(x.parts).every(a => a.n > 0 && Number.isFinite(a.n))); }
      assert.equal(new Set(s.items.map(x => x.key)).size, s.items.length, 'kein Artikel doppelt');
      for (const id of Object.keys(s.onList)) assert.ok(s.items.some(x => x.parts.some(p => p.src === `r:${id}`)), 'Rezept auf der Liste ohne Zutaten');
    }
    for (const m of [...s.plan]) dropMeal(s, m.id); for (const r of recipes) setRecipe(s, r, 0); assert.ok(!s.items.some(x => !x.done && x.parts.some(p => /^[rw]:/.test(p.src))), 'nichts vom Rezept bleibt offen zurück');
  }
});
test('Zufällige Umbauten: Plan bleibt gültig, Teilen verlustfrei, Weg läuft nie durch Regale', () => {
  for (let run = 0; run < 30; run++) {
    let m = newStore('Test', TEMPLATES[rand(3)]);
    for (let i = 0; i < 25; i++) {
      const s = pick(m.shelves); const to = { ...s, x: s.x + rand(7) - 3, y: s.y + rand(7) - 3, w: Math.max(1, s.w + rand(3) - 1), h: Math.max(1, s.h + rand(3) - 1) };
      if (!rand(3)) to.a = pick([-45, -30, -15, 15, 30, 45]);
      if (fits(m, to)) Object.assign(s, to); if (!rand(4)) m = resized(m, pick(['w', 'h']), rand(2) ? 1 : -1) || m; if (!rand(5)) s.cats = CATS.filter(() => !rand(9)).slice(0, 8).map(c => c.id);
      if (!rand(4)) m.places[`k${i}`] = pick(segments(s)).id; dropStalePlaces(m);
    }
    assert.ok(m.shelves.every(s => fits(m, s))); const state = fresh(); state.stores.push(m);
    const other = fresh(); const { found, broken } = readMarkets(other, exportMarkets(state, [m])); assert.deepEqual([found.length, broken], [1, 0]); addMarkets(other, found);
    const flat = x => x.shelves.map(({ id, ...r }) => r); assert.deepEqual(flat(other.stores[0]), flat(m)); assert.equal(Object.keys(other.stores[0].places).length, Object.keys(m.places).length);
    const mid = c => [c % m.w + 0.5, Math.floor(c / m.w) + 0.5]; const slim = m.shelves.map(s => ({ ...s, x: s.x + 0.25, y: s.y + 0.25, w: s.w - 0.5, h: s.h - 0.5 }));
    const p = plan(m, CATS.filter(() => rand(2)).map(c => ({ key: c.id, cat: c.id }))); assert.ok(p.path.every((c, n) => { const [x, y] = mid(c); const [u, v] = mid(p.path[n + 1] ?? c); return [0, 0.25, 0.5, 0.75].every(t => !slim.some(s => contains(s, x + (u - x) * t, y + (v - y) * t))); }), 'Weg schneidet ein Regal');
  }
});
test('Beispiel enthält nur erkennbare Artikel und gültige Pläne', () => {
  const s = demo(); assert.ok(s.items.every(i => i.cat)); assert.ok(s.recipes.every(r => r.steps.length > 2 && r.ings.length)); assert.equal(plan(s.stores[0], s.items).missing.length, 0);
});

test('Abgehakter Artikel: Umbenennen und erneutes Aufnehmen erzeugen nichts Doppeltes', () => {
  const s = fresh(); addItems(s, parseList('Milch')); addItems(s, parseList('Zorbfix')); s.items[0].done = 5;
  renameItem(s, s.items[1].id, 'Milch'); assert.deepEqual(s.items.map(i => [i.name, i.done]), [['Milch', 0]]);
  const r = saveRecipe(s, null, { name: 'Teig', portions: 1, text: '200 g Mehl' }); setRecipe(s, r, 1);
  s.items.find(i => i.name === 'Mehl').done = 9; addItems(s, parseList('Mehl')); assert.equal(s.onList[r.id], undefined);
});

test('Größe: Unsinn und Werte außerhalb der Grenzen kommen nicht durch', () => {
  const size = v => clean({ v: 1, opts: { size: v } }).opts.size;
  assert.equal(size(110), 110); assert.equal(size(undefined), 100); assert.equal(size('groß'), 100);
  for (const v of [5000, -3, 0, Infinity, 1e9]) assert.ok(size(v) >= 80 && size(v) <= 130, String(v));
});
