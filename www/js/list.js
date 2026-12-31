// Zustand der App und alles, was ihn verändert. Kein Zugriff auf die Oberfläche.
import { CAT, classify, isKnown, keyOf, table, words } from './catalog.js';
import { check } from './spell.js';
import { parseIngredients, stepAmount, sumAmounts, UNIT_NAMES } from './parse.js';
import { isChain, segments } from './route.js';
import { ANGLES, contains, overlap, within } from './shape.js';
import { MAX, readPlan } from './aisles.js';
import { ARTEN } from './standard.js';
import { isDay } from './week.js';

let counter = 0;
export const uid = p => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Haltedauer für das Menü im Marktplan in Millisekunden: kürzeste, längste, Schritt der Knöpfe */
export const HOLD = [300, 3000, 250];
/** Größe der App in Prozent: kleinste, größte und Schritt */
export const SIZE = [80, 130, 10];

/** Tageszeiten für Rezepte */
export const TIMES = [['morgens', 'Morgens'], ['mittags', 'Mittags'], ['abends', 'Abends']];
const timesOf = v => TIMES.map(([t]) => t).filter(t => arr(v).includes(t));
/** Reihenfolge der Rezepte. S.recipes selbst bleibt so, wie eingetragen wurde. */
export const SORTS = [['alt', 'Älteste zuerst'], ['neu', 'Neueste zuerst'], ['name', 'A bis Z'], ['benutzt', 'Zuletzt verwendet']];
export function sortRecipes(state, list = state.recipes) {
  const { sort } = state.opts;
  return sort === 'name' ? [...list].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })) : sort === 'neu' ? [...list].reverse() : sort === 'benutzt' ? [...list].sort((a, b) => lastUsed(state, b.id) - lastUsed(state, a.id)) : list;
}

// ---------- Verwendet: gekocht (cooked: Zeitpunkt) oder eingekauft (bought: Zeitpunkt t und Portionen n) ----------
const LATELY = 14 * 864e5;
export const lastUsed = (state, id) => Math.max(state.cooked[id] || 0, state.bought[id]?.t || 0);
/** Neulich gekauft und noch nicht fertig gekocht, das Neueste zuerst */
export const boughtLately = (state, now = Date.now()) => state.recipes.filter(r => state.bought[r.id]?.t > now - LATELY).sort((a, b) => state.bought[b.id].t - state.bought[a.id].t);
/** Legt ein gekauftes Rezept auf heute. Seine Zutaten sind da und kommen nicht noch einmal auf die Liste. War es für später geplant, wird es vorgezogen. */
export function cookToday(state, recipe, day) {
  const later = state.plan.filter(m => m.r === recipe.id && m.day > day && mealState(state, m) === 'da').sort((a, b) => (a.day < b.day ? -1 : 1))[0];
  if (later) { later.day = day; return later; }
  const meal = { id: uid('w'), day, r: recipe.id, name: '', n: state.bought[recipe.id]?.n || recipe.portions, on: true, skip: [...new Set(recipe.ings.map(i => keyOf(i.name)))] };
  state.plan.push(meal);
  return meal;
}
/** Als gekauft gilt ein Rezept erst, wenn nichts mehr dafür offen ist */
function noteBought(state, now) {
  const mark = (src, id, n) => { const mine = state.items.filter(i => i.parts.some(p => p.src === src)); if (mine.length && mine.every(i => i.done)) state.bought[id] = { t: now, n }; };
  for (const m of state.plan) if (m.r) mark(mealSrc(m), m.r, m.n);
  for (const [id, n] of Object.entries(state.onList)) mark(`r:${id}`, id, n);
}

/** Passt ein Rezept zur Suche? Jedes Wort muss im Namen oder in einer Zutat vorkommen, Ein- und Mehrzahl zählen gleich. */
export function findsRecipe(recipe, query) {
  const all = [recipe.name, ...recipe.ings.map(i => i.name)].flatMap(words); const keys = all.map(keyOf);
  // Kurze Wörter zählen nur am Wortanfang, sonst fände „Ei“ auch Reis
  const has = q => all.some(w => (q.length < 3 ? w.startsWith(q) : w.includes(q)));
  return words(query).every(q => { const key = keyOf(q); return has(q) || keys.includes(key) || (key.length > 3 && has(key)); });
}
/** Alle Zutaten der Rezepte als { key, name, n }, die häufigsten zuerst. n: in wie vielen Rezepten */
export function recipeIngs(recipes) {
  const found = new Map();
  for (const r of recipes) for (const [key, name] of new Map(r.ings.map(i => [keyOf(i.name), i.name]))) { const x = found.get(key); if (x) x.n++; else if (key) found.set(key, { key, name, n: 1 }); }
  return [...found.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'de'));
}
/** Enthält das Rezept alle diese Zutaten? */
export const usesAll = (recipe, keys) => { const have = new Set(recipe.ings.map(i => keyOf(i.name))); return keys.every(k => have.has(k)); };
/** Setzt eine Tageszeit bei einem Rezept oder nimmt sie wieder weg */
export function toggleTime(recipe, time) { recipe.times = timesOf(recipe.times.includes(time) ? recipe.times.filter(t => t !== time) : [...recipe.times, time]); }

export const fresh = () => ({
  v: 1, items: [], recipes: [], onList: table([]), stores: [], storeId: null, trip: false, cook: null, cooked: table([]), bought: table([]),
  learned: table([]), freq: table([]), custom: [], stock: [], plan: [], trips: [], icons: table([]), drafts: [], standard: {}, opts: { theme: 'markthalle', frozenLast: false, bigMap: true, hold: 1000, size: 100, sort: 'alt', swiped: false, free: false },
});

/** Farben für eigene Abteilungen. Es sind die der vorhandenen, damit sie in jedem Aussehen passen. */
export const COLORS = [['eigen', 'Grau'], ['frisch', 'Grün'], ['getraenk', 'Türkis'], ['eis', 'Hellblau'], ['kuehl', 'Blau'], ['haushalt', 'Lila'], ['suess', 'Rosa'], ['fleisch', 'Rot'], ['brot', 'Orange'], ['trocken', 'Gelb']];
/** Eigene Abteilung. icon: Kennung eines Bildes, leer für das allgemeine Zeichen */
export const ownCat = ({ id, name, group, icon }) => ({ id, name, short: name.slice(0, 12), group: COLORS.some(([g]) => g === group) ? group : 'eigen', icon: icon || '' });

export const catInfo = (state, id) => CAT[id] || state.custom.find(c => c.id === id) || { id: '', name: 'Noch ohne Abteilung', short: '?', group: 'eigen' };

/** Abteilung eines Namens; Tippfehler werden dafür berichtigt, der Name bleibt aber stehen */
export function guess(state, name, unit = '') {
  const cat = classify(name, state.learned, unit);
  if (cat) return cat;
  const { fix } = check(name, state);
  return fix ? classify(fix, state.learned, unit) : null;
}

/** Fügt Artikel hinzu; gleiche Artikel werden zusammengelegt. Liefert die betroffenen Einträge. */
export function addItems(state, entries, src = 'hand') {
  const touched = [];
  for (const { name, n = null, u = '' } of entries) {
    const key = keyOf(name);
    if (!key) continue;
    let item = state.items.find(i => i.key === key);
    if (item?.done) { item.done = 0; item.at = null; item.parts = []; }
    if (!item) {
      item = { id: uid('i'), key, name, cat: stockBy(state, key)?.cat || guess(state, name, u), parts: [], done: 0, at: null };
      state.items.push(item);
    }
    item.parts.push({ src, n, u });
    if (src === 'hand') {
      const f = state.freq[key] || { name, c: 0 };
      state.freq[key] = { name: f.name, c: f.c + 1 };
    }
    if (!touched.includes(item)) touched.push(item);
  }
  tidyRecipes(state); // Abgehaktes neu aufgenommen: ein Rezept kann damit ganz erledigt sein
  return touched;
}

/** Benennt einen Artikel um. Gibt es den neuen Namen schon, werden beide zu einem. */
// Ein selbst gewähltes Bild zieht beim Umbenennen mit
function keepPicture(state, from, to) { if (state.icons[from] && !state.icons[to]) state.icons[to] = state.icons[from]; }

export function renameItem(state, id, name) {
  const item = state.items.find(i => i.id === id); const key = keyOf(name);
  if (!key) return item;
  const twin = state.items.find(i => i.key === key && i !== item);
  if (twin && !twin.done) {
    twin.parts.push(...item.parts); state.items = state.items.filter(i => i !== item);
    return twin;
  }
  if (twin) state.items = state.items.filter(i => i !== twin); // schon abgehakt: der offene Artikel ersetzt ihn
  if (key !== item.key) item.cat = guess(state, name) || item.cat;
  keepPicture(state, item.key, key);
  Object.assign(item, { name: name.trim().slice(0, 80), key });
  tidyRecipes(state);
  return item;
}

/** Setzt die Gesamtmenge. Was aus einem Rezept stammt, bleibt ihm zugeordnet, geändert wird zuerst der eigene Anteil. */
export function setAmounts(state, item, targets) {
  let parts = item.parts.map(p => (p.u === 'kg' ? { ...p, n: p.n && p.n * 1000, u: 'g' } : p.u === 'l' ? { ...p, n: p.n && p.n * 1000, u: 'ml' } : { ...p }));
  if (!targets.length) parts = [...new Set(parts.map(p => p.src))].map(src => ({ src, n: null, u: '' }));
  else parts = parts.filter(p => !p.n || targets.some(t => t.u === p.u));
  for (const { n, u } of targets) {
    const own = parts.filter(p => p.n && p.u === u).sort((a, b) => (b.src === 'hand') - (a.src === 'hand'));
    let diff = n - own.reduce((sum, p) => sum + p.n, 0);
    if (diff > 0) {
      const open = !own.length && parts.find(p => !p.n);
      if (open) Object.assign(open, { n, u });
      else if (own[0]?.src === 'hand') own[0].n += diff;
      else parts.push({ src: 'hand', n: diff, u });
    } else for (const p of own) { const take = Math.min(p.n, -diff); p.n -= take; diff += take; }
    parts = parts.filter(p => p.n === null || p.n > 1e-6);
  }
  item.parts = parts.map(p => ({ ...p, n: p.n && Math.round(p.n * 1000) / 1000 }));
  tidyRecipes(state);
}

/** Mengen nach einem Schritt nach unten; null, wenn danach nichts übrig wäre. Bei „1 TL + 1 EL“ fällt erst der eine Teil weg, dann der andere. */
export function lessOf(item) {
  const [first = { n: 1, u: '' }, ...rest] = sumAmounts(item.parts);
  const n = stepAmount(first, -1);
  return n ? [{ n, u: first.u }, ...rest] : rest.length ? rest : null;
}

/** Eine Stufe mehr (dir 1) oder weniger (dir -1). Liefert false, wenn danach nichts übrig wäre; geändert wird dann nichts. */
export function stepItem(state, item, dir) {
  const [first = { n: 1, u: '' }, ...rest] = sumAmounts(item.parts);
  const targets = dir < 0 ? lessOf(item) : [{ n: stepAmount(first, 1), u: first.u }, ...rest];
  if (!targets) return false;
  setAmounts(state, item, targets);
  return true;
}

export function removeItem(state, id) {
  const gone = state.items.find(i => i.id === id);
  state.items = state.items.filter(i => i !== gone);
  tidyRecipes(state);
  // Einmal vertippt und gleich wieder entfernt: nicht mehr vorschlagen
  if (gone && !gone.done && state.freq[gone.key]?.c <= 1 && !isKnown(gone.name) && !stockBy(state, gone.key)) {
    if (state.learned[gone.key] || state.icons[gone.key]) state.freq[gone.key].c = 0; else delete state.freq[gone.key];
  }
}

// ---------- Selbst Angelegtes ----------
/** Namen, die nicht aus dem Katalog stammen, alphabetisch */
export function ownNames(state) {
  // Früher Gelöschtes kann eine gemerkte Abteilung ohne Namen hinterlassen haben, dann hilft der Schlüssel
  const bare = [...Object.keys(state.learned), ...Object.keys(state.icons)].map(key => [key, key[0].toUpperCase() + key.slice(1)]);
  const all = new Map([...bare, ...Object.entries(state.freq).map(([key, f]) => [key, f.name]), ...[...state.stock, ...state.items].map(x => [x.key, x.name])]);
  return [...all].filter(([, name]) => !isKnown(name)).map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
/** Vergisst einen Artikel ganz: Liste, Inventar, Vorschläge, Abteilung, Bild und Platz im Markt */
export function forget(state, key) {
  state.items = state.items.filter(i => i.key !== key); state.stock = state.stock.filter(v => v.key !== key);
  for (const t of [state.freq, state.learned, state.icons, ...state.stores.map(m => m.places)]) delete t[key];
  tidyRecipes(state);
}
/** Ändert Name, Farbe und Bild einer eigenen Abteilung. Die Kennung bleibt, damit Regale und Artikel zugeordnet bleiben. */
export function editCat(state, id, change) { state.custom = state.custom.map(c => (c.id === id ? ownCat({ ...c, ...change }) : c)); }

/** Steckt in dieser Abteilung noch ein Artikel, oder steht sie in einem Regal? */
export const catInUse = (state, id) => [...state.items, ...state.stock].some(x => x.cat === id) || Object.values(state.learned).includes(id) || state.stores.some(m => m.shelves.some(s => s.cats.includes(id)));

/** Löscht eine eigene Abteilung. Was darin war, sortiert die App wieder selbst ein. */
export function dropCat(state, id) {
  state.custom = state.custom.filter(c => c.id !== id);
  for (const [k, v] of Object.entries(state.learned)) if (v === id) delete state.learned[k];
  for (const x of [...state.items, ...state.stock]) if (x.cat === id) x.cat = guess(state, x.name);
  for (const m of state.stores) { for (const s of m.shelves) s.cats = s.cats.filter(c => c !== id); if (isChain(m)) m.shelves = m.shelves.filter(s => s.cats.length); dropStalePlaces(m); }
}

/** Sortiert neu ein, was auf eine nicht mehr vorhandene Abteilung verweist. Sonst wäre es in keiner Ansicht zu finden. */
export function mend(state) {
  const used = [...state.items, ...state.stock].map(x => x.cat).concat(Object.values(state.learned), state.stores.flatMap(m => m.shelves.flatMap(s => s.cats)));
  for (const id of new Set(used)) if (id && !catInfo(state, id).id) dropCat(state, id);
  return state;
}

/** Nimmt alles herunter, was aus dieser Quelle stammt. Was schon im Wagen liegt, bleibt. */
function unlist(state, src) {
  state.items = state.items.filter(i => {
    const had = i.parts.some(p => p.src === src);
    if (had && !i.done) i.parts = i.parts.filter(p => p.src !== src);
    return !had || i.parts.length;
  });
}

// Was davon schon im Wagen liegt, zählt ab jetzt als eigener Einkauf, weil es die Quelle nicht mehr gibt
function own(state, src) { for (const i of state.items) for (const p of i.parts) if (p.src === src) p.src = 'hand'; }

/**
 * Setzt ein Rezept mit dieser Portionszahl auf die Liste; 0 nimmt es samt seinen Mengen wieder herunter.
 * skip: Schlüssel der Zutaten, die nicht gebraucht werden. Die Abwahl gilt nur, solange das Rezept auf der Liste steht.
 */
export function setRecipe(state, recipe, portions, skip = null) {
  if (skip || !portions) for (const i of recipe.ings) i.skip = !!skip && skip.includes(keyOf(i.name));
  const src = `r:${recipe.id}`;
  unlist(state, src);
  delete state.onList[recipe.id];
  if (!portions) return [];
  const f = portions / recipe.portions;
  const wanted = recipe.ings.filter(i => !i.skip).map(i => ({ ...i, n: i.n && i.n * f }));
  const got = new Set();
  // Was dafür schon im Wagen liegt, bleibt dort. Reicht die Menge nicht mehr, wird der Artikel wieder offen.
  for (const item of state.items.filter(i => i.done && i.parts.some(p => p.src === src))) {
    const need = sumAmounts(wanted.filter(i => keyOf(i.name) === item.key)); const have = sumAmounts(item.parts.filter(p => p.src === src));
    if (need.every(a => have.some(h => h.u === a.u && h.n >= a.n - 1e-6))) { got.add(item.key); continue; }
    Object.assign(item, { done: 0, at: null, parts: item.parts.filter(p => p.src !== src) });
  }
  const added = addItems(state, wanted.filter(i => !got.has(keyOf(i.name))), src);
  if (added.length || got.size) state.onList[recipe.id] = portions;
  return added;
}

/** Zubereitung aus dem Textfeld: Absätze sind Schritte, ohne Leerzeilen zählt jede Zeile */
export function parseSteps(text) {
  const blocks = text.trim().split(/\n\s*\n/);
  return (blocks.length > 1 ? blocks : blocks[0].split('\n')).map(s => s.replace(/\s+/g, ' ').replace(/^\d{1,2}[.)]\s+/, '').trim().slice(0, 1500)).filter(Boolean).slice(0, 60);
}

export function saveRecipe(state, id, { name, portions, text, steps = '', url = '', times, photo }) {
  const old = state.recipes.find(r => r.id === id);
  const recipe = { name: name.trim().slice(0, 80), portions: Math.max(1, Math.round(portions) || 1), ings: parseIngredients(text), steps: parseSteps(steps), url: url || old?.url || '', times, photo };
  return old ? swapRecipe(state, old, recipe) : addRecipe(state, recipe);
}
export function addRecipe(state, { name, portions, ings, steps, url, times, photo }) {
  const recipe = { id: uid('r'), name, portions, ings: ings.map(i => ({ ...i, skip: false })), steps, url, times: timesOf(times), ...(photo && { photo }) };
  state.recipes.push(recipe);
  return recipe;
}
/** Tauscht den Inhalt eines Rezepts aus. Abgewählte Zutaten bleiben abgewählt, Einkaufsliste und Wochenplan ziehen mit. photo: leer nimmt das Bild weg, ohne Angabe bleibt es, ebenso die Tageszeiten. */
export function swapRecipe(state, old, { name, portions, ings, steps, url, times = old.times, photo }) {
  const skip = new Set(old.ings.filter(i => i.skip).map(i => keyOf(i.name)));
  // Abgehakte Schritte gelten nur für dieselbe Zubereitung
  if (state.cook?.id === old.id && steps.join('\n') !== old.steps.join('\n')) state.cook.done = [];
  Object.assign(old, { name, portions, ings: ings.map(i => ({ ...i, skip: skip.has(keyOf(i.name)) })), steps, url, times: timesOf(times) });
  if (photo) old.photo = photo; else if (photo === '') delete old.photo;
  if (state.onList[old.id]) setRecipe(state, old, state.onList[old.id]);
  for (const m of state.plan) if (m.r === old.id && mealState(state, m) === 'liste') listMeal(state, m);
  return old;
}

export function deleteRecipe(state, id) {
  const r = state.recipes.find(x => x.id === id);
  if (r) { setRecipe(state, r, 0); own(state, `r:${id}`); }
  for (const m of state.plan.filter(x => x.r === id)) dropMeal(state, m.id);
  state.recipes = state.recipes.filter(x => x.id !== id);
  if (state.cook?.id === id) state.cook = null;
  delete state.cooked[id]; delete state.bought[id];
}

/** Leert die Liste ganz, auch was schon im Wagen liegt. Gerichte bleiben im Plan, stehen aber nicht mehr auf der Liste. */
export function clearItems(state) {
  for (const m of state.plan) if (state.items.some(i => i.parts.some(p => p.src === mealSrc(m)))) m.on = false;
  for (const i of [...state.items]) removeItem(state, i.id);
  state.onList = {}; state.trip = false;
}

/** Löscht Märkte. War der gewählte dabei, rückt der nächste nach. Ohne Märkte ordnet nur noch die Abteilung. */
export function deleteMarkets(state, ids) {
  state.stores = state.stores.filter(m => !ids.includes(m.id));
  if (ids.includes(state.storeId)) state.storeId = state.stores[0]?.id || null;
  if (!state.stores.length) state.opts.free = true;
}

// ---------- Wochenplan: jedes Gericht ist eine eigene Quelle auf der Liste, auch wenn es ein Rezept zweimal gibt ----------
const mealSrc = m => `w:${m.id}`;

/** Legt ein Rezept oder einen freien Eintrag wie „Essen gehen“ auf einen Tag. Rezeptzutaten kommen gleich auf die Liste. */
export function addMeal(state, day, { recipe = null, name = '' }) {
  const before = recipe && state.plan.findLast(m => m.r === recipe.id);
  const meal = { id: uid('w'), day, r: recipe?.id || '', name: recipe ? '' : name.trim().slice(0, 80), n: before?.n || recipe?.portions || 1, on: false, skip: [] };
  if (!recipe && !meal.name) return null;
  state.plan.push(meal);
  if (recipe) listMeal(state, meal);
  return meal;
}

/** Setzt die Zutaten auf die Liste, bis auf skip (Schlüssel) und alles, was für dieses Gericht schon im Wagen liegt */
export function listMeal(state, meal, n = meal.n, skip = meal.skip) {
  const recipe = state.recipes.find(r => r.id === meal.r); if (!recipe) return [];
  Object.assign(meal, { n, skip: [...skip], on: true });
  const src = mealSrc(meal); unlist(state, src);
  const got = new Set(state.items.filter(i => i.parts.some(p => p.src === src)).map(i => i.key));
  return addItems(state, recipe.ings.filter(i => !skip.includes(keyOf(i.name)) && !got.has(keyOf(i.name))).map(i => ({ ...i, n: i.n && i.n * n / recipe.portions })), src);
}
export function unlistMeal(state, meal) { unlist(state, mealSrc(meal)); meal.on = false; }
export function dropMeal(state, id) {
  const meal = state.plan.find(m => m.id === id); if (!meal) return;
  unlist(state, mealSrc(meal)); own(state, mealSrc(meal)); state.plan = state.plan.filter(m => m !== meal);
}
/** liste: es fehlt noch etwas. da: alles gekauft oder zu Hause. aus: bewusst nicht auf der Liste. */
export function mealState(state, meal) {
  if (!meal.r) return '';
  if (!meal.on) return 'aus';
  return state.items.some(i => !i.done && i.parts.some(p => p.src === mealSrc(meal))) ? 'liste' : 'da';
}

/** Merkt sich den Namen, damit sich Abteilung und Bild auch später noch zeigen und löschen lassen. c 0: noch nie eingekauft */
export function remember(state, { key, name }) { state.freq[key] ||= { name, c: 0 }; }

/** Ordnet einen Artikel einer Abteilung zu und merkt sich das für die Zukunft. */
export function teach(state, item, cat) {
  item.cat = cat;
  state.learned[item.key] = cat; remember(state, item);
  for (const x of [...state.items, ...state.stock]) if (x.key === item.key) x.cat = cat;
}

// ---------- Inventar: was im Haushalt gebraucht wird. Ob etwas fehlt, steht nirgends doppelt, es ergibt sich aus der Liste. ----------
export const stockBy = (state, key) => state.stock.find(v => v.key === key) || null;
export const needed = (state, key) => state.items.find(i => i.key === key && !i.done) || null;

export function addStock(state, entries) {
  const added = []; const had = [];
  for (const { name, n = null, u = '', cat = null } of entries) {
    const key = keyOf(name); if (!key) continue;
    const old = stockBy(state, key); if (old) { if (!added.includes(old)) had.push(old); continue; }
    const v = { id: uid('v'), key, name, cat: cat || guess(state, name, u), n, u };
    state.stock.push(v); added.push(v);
  }
  return { added, had };
}

/** Setzt etwas auf die Liste, das zu Hause fehlt, mit der im Inventar hinterlegten Menge */
export function putNeeded(state, { key, name }) {
  const v = stockBy(state, key);
  return needed(state, key) || addItems(state, [{ name: v?.name || name, n: v?.n ?? null, u: v?.u || '' }])[0];
}

/** Nimmt es wieder herunter. Was ein Rezept davon braucht, bleibt stehen; dann ist das Ergebnis false. */
export function dropNeeded(state, key) {
  const i = needed(state, key); if (!i) return true;
  i.parts = i.parts.filter(p => p.src !== 'hand');
  if (i.parts.length) return false;
  removeItem(state, i.id);
  return true;
}

/** Benennt einen Eintrag um, was davon gerade auf der Liste steht, zieht mit. Gibt es den Namen schon, werden beide zu einem. */
export function renameStock(state, v, name) {
  const key = keyOf(name); if (!key) return v;
  const item = needed(state, v.key); if (item) renameItem(state, item.id, name);
  const twin = state.stock.find(x => x !== v && x.key === key);
  if (twin) { state.stock = state.stock.filter(x => x !== v); return twin; }
  if (key !== v.key) v.cat = guess(state, name) || v.cat;
  keepPicture(state, v.key, key);
  return Object.assign(v, { name: name.trim().slice(0, 80), key });
}

export function finish(state, now = Date.now()) {
  state.trip = false; noteBought(state, now);
  // Gekauftes gilt für das geplante Gericht als vorhanden und kommt nicht noch einmal auf die Liste
  for (const m of state.plan) for (const i of state.items) if (i.done && i.parts.some(p => p.src === mealSrc(m)) && !m.skip.includes(i.key)) m.skip.push(i.key);
  state.items = state.items.filter(i => !i.done);
  tidyRecipes(state);
}
function tidyRecipes(state) {
  for (const id of Object.keys(state.onList)) {
    if (state.items.some(i => i.parts.some(p => p.src === `r:${id}`))) continue;
    delete state.onList[id];
    for (const i of state.recipes.find(r => r.id === id)?.ings || []) i.skip = false;
  }
}

export const favourites = (state, limit = 8) => Object.entries(state.freq)
  .filter(([key, f]) => f.c && !state.items.some(i => i.key === key))
  .sort((a, b) => b[1].c - a[1].c).slice(0, limit).map(([, f]) => f.name);

/** Passt das Regal so in den Markt, ohne etwas zu überdecken? */
export function fits(store, shelf) {
  const { x, y, w, h } = shelf;
  if (w < 1 || h < 1 || (shelf.a ? !within(shelf, store.w, store.h) : x < 0 || y < 0 || x + w > store.w || y + h > store.h)) return false;
  if ([store.entry, store.exit].some(p => contains(shelf, p.x + 0.5, p.y + 0.5))) return false;
  return !store.shelves.some(s => s.id !== shelf.id && overlap(shelf, s));
}
export const freeCell = (store, p) => p.x >= 0 && p.y >= 0 && p.x < store.w && p.y < store.h
  && !store.shelves.some(s => contains(s, p.x + 0.5, p.y + 0.5));

/**
 * Macht den Markt um ein Feld breiter oder länger (d = 1) oder kleiner (d = -1).
 * Was rechts oder unten an der Wand steht, wandert mit der Wand mit. Liefert null, wenn es nicht passt.
 */
export function resized(store, side, d) {
  const axis = side === 'w' ? 'x' : 'y';
  const size = store[side];
  if (size + d < 8 || size + d > MAX) return null;
  const shelves = store.shelves.map(s => {
    // Schräge Regale bleiben stehen und rücken nur nach, wenn die Wand sie sonst träfe
    if (s.a) return d < 0 && !within(s, side === 'w' ? size + d : store.w, side === 'h' ? size + d : store.h) ? { ...s, [axis]: s[axis] + d } : s;
    if (s[axis] + s[side] !== size) return s;
    return s[axis] === 0 ? { ...s, [side]: s[side] + d } : { ...s, [axis]: s[axis] + d };
  });
  const door = p => (p[axis] === size - 1 ? { ...p, [axis]: p[axis] + d } : p);
  const next = { ...store, [side]: size + d, shelves, entry: door(store.entry), exit: door(store.exit) };
  return shelves.every(s => fits(next, s)) && freeCell(next, next.entry) && freeCell(next, next.exit) ? next : null;
}

/** So viele Abteilungen passen höchstens in ein Regal */
export const SHELF_CATS = 20;
/** So viele Glieder fasst eine Reihenfolge höchstens */
export const LINKS = 100;

/** Feste Plätze entfernen, deren Regalfach es nicht mehr gibt */
export function dropStalePlaces(store) {
  const ids = new Set(store.shelves.flatMap(segments).map(s => s.id));
  for (const [k, v] of Object.entries(store.places)) if (!ids.has(v)) delete store.places[k];
}

// ---------- Sicherung: fremder Text wird nur Feld für Feld übernommen ----------
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = v => (Array.isArray(v) ? v.slice(0, 2000) : []);
const str = (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
const dict = (v, f) => table(Object.entries(obj(v)).slice(0, 5000).map(([k, x]) => [k.slice(0, 80), f(x)]).filter(([k, x]) => x && k !== '__proto__'));
// Kennungen landen in Regalfächern der Form „Regal/Abteilung“ und dürfen nichts anderes enthalten
const ident = v => str(v).replace(/[^\w-]/g, '');
const once = p => { const seen = new Set(); return v => { const id = ident(v); const ok = id && !seen.has(id) ? id : uid(p); seen.add(ok); return ok; }; };
const amount = p => ({ n: Number.isFinite(p.n) && p.n > 0 ? Math.min(p.n, 99999) : null, u: UNIT_NAMES.has(p.u) ? p.u : '' });

export function clean(raw) {
  raw = obj(raw);
  if (raw.v !== 1) throw new Error('Das ist keine Laufliste-Sicherung.');
  const s = fresh(); const [item, recipe, market] = [once('i'), once('r'), once('m')];
  s.custom = arr(raw.custom).slice(0, 200).map(c => ownCat({ id: ident(c?.id), name: str(c?.name, 40), group: c?.group, icon: ident(c?.icon) })).filter(c => c.id && c.name && !CAT[c.id]);
  s.items = arr(raw.items).map(i => ({
    id: item(i?.id), name: str(i?.name), key: keyOf(str(i?.name)), cat: ident(i?.cat) || null,
    parts: arr(i?.parts).map(p => ({ src: str(p?.src) || 'hand', ...amount(obj(p)) })), done: int(i?.done, 0, 1e15, 0),
    at: Number.isInteger(i?.at?.cell) && i.at.cell >= 0 ? { cell: i.at.cell, seg: str(i.at.seg, 200), store: ident(i.at.store) } : null,
  })).filter(i => i.key);
  s.recipes = arr(raw.recipes).map(r => ({
    id: recipe(r?.id), name: str(r?.name), portions: int(r?.portions, 1, 99, 1),
    ings: arr(r?.ings).map(i => ({ name: str(i?.name), ...amount(obj(i)), skip: !!i?.skip })).filter(i => i.name),
    steps: arr(r?.steps).map(x => str(x, 1500)).filter(Boolean).slice(0, 60), url: /^https:\/\/[^\s"'<>]+$/.test(r?.url) ? str(r.url, 500) : '', times: timesOf(r?.times), ...(ident(r?.photo) && { photo: ident(r.photo) }),
  })).filter(r => r.name);
  const place = once('v'); const seen = new Set();
  s.stock = arr(raw.stock).map(v => ({ id: place(v?.id), name: str(v?.name), key: keyOf(str(v?.name)), cat: ident(v?.cat) || null, ...amount(obj(v)) })).filter(v => v.key && !seen.has(v.key) && seen.add(v.key));
  s.icons = dict(raw.icons, v => (typeof v === 'string' ? ident(v) || undefined : undefined));
  const dish = once('w');
  s.plan = arr(raw.plan).filter(m => isDay(m?.day)).slice(-600).map(m => ({ id: dish(m.id), day: m.day, r: s.recipes.find(r => r.id === m.r)?.id || '', name: str(m.name), n: int(m.n, 1, 99, 1), on: !!m.on, skip: arr(m.skip).map(k => str(k)).filter(Boolean) })).filter(m => m.r || m.name);
  const tour = once('t');
  s.trips = (Array.isArray(raw.trips) ? raw.trips.slice(-3000) : []).filter(t => isDay(t?.day)).map(t => ({
    id: tour(t.id), day: t.day, store: ident(t.store), market: str(t.market), sum: Number.isFinite(t.sum) && t.sum >= 0 ? int(t.sum, 0, 9999999, 0) : null,
    items: arr(t.items).map(i => ({ name: str(i?.name), cat: ident(i?.cat) || null, amount: str(i?.amount, 60) })).filter(i => i.name), ...(ident(t.photo) && { photo: ident(t.photo) }),
  }));
  s.onList = dict(raw.onList, v => int(v, 1, 99, 0));
  for (const id of Object.keys(s.onList)) if (!s.recipes.some(r => r.id === id)) delete s.onList[id];
  s.cooked = dict(raw.cooked, v => int(v, 1, 1e15, 0)); s.bought = dict(raw.bought, v => (int(v?.t, 1, 1e15, 0) ? { t: int(v.t, 1, 1e15, 0), n: int(v.n, 1, 99, 1) } : null));
  for (const t of [s.cooked, s.bought]) for (const id of Object.keys(t)) if (!s.recipes.some(r => r.id === id)) delete t[id];
  if (s.recipes.some(x => x.id === raw.cook?.id)) s.cook = { id: raw.cook.id, n: int(raw.cook.n, 1, 99, 0) || null, done: arr(raw.cook.done).filter(Number.isInteger).slice(0, 60) };
  s.stores = arr(raw.stores).map(t => {
    if (t?.kind === 'kette') {
      const link = once('s'); const shelves = arr(t.shelves).map(r => ({ id: link(r?.id), cats: arr(r?.cats).map(ident).filter(Boolean).slice(0, 1) })).filter(r => r.cats.length).slice(0, LINKS);
      return { id: market(t.id), name: str(t.name) || 'Markt', kind: 'kette', sample: !!t.sample, shelves, places: dict(t.places, v => str(v, 200)) };
    }
    const w = int(t?.w, 8, MAX, 24); const h = int(t?.h, 8, MAX, 30);
    const at = p => ({ x: int(p?.x, 0, w - 1, 0), y: int(p?.y, 0, h - 1, h - 1) });
    const shelfId = once('s'); const store = { id: market(t?.id), name: str(t?.name) || 'Markt', ...(t?.kind === 'grob' && { kind: 'grob' }), sample: !!t?.sample, w, h, entry: at(t?.entry), exit: at(t?.exit), shelves: [], places: dict(t?.places, v => str(v, 200)) };
    for (const r of arr(t?.shelves)) {
      const shelf = { id: shelfId(r?.id), x: int(r?.x, 0, w, 0), y: int(r?.y, 0, h, 0), w: int(r?.w, 1, w, 1), h: int(r?.h, 1, h, 1), cats: [...new Set(arr(r?.cats).map(ident).filter(Boolean))].slice(0, SHELF_CATS) };
      if (r?.a && ANGLES.includes(r.a)) {
        const at4 = v => (Number.isFinite(v) ? Math.round(Math.max(-MAX, Math.min(MAX, v)) * 4) / 4 : 0);
        Object.assign(shelf, { a: r.a, x: at4(r.x), y: at4(r.y), w: int(r.w, 1, MAX, 1), h: int(r.h, 1, MAX, 1) });
      }
      if (fits(store, shelf)) store.shelves.push(shelf);
    }
    const guide = readPlan(t?.guide); if (guide) store.guide = guide;
    return store;
  });
  s.storeId = raw.storeId === null ? null : s.stores.find(t => t.id === raw.storeId)?.id || s.stores[0]?.id || null;   // null: bewusst ohne Markt
  // Leitfaden: angefangene Märkte, je Markt einer, und geänderte Standardlisten
  const begun = new Set(); s.drafts = arr(raw.drafts).map(readPlan).filter(m => m && !begun.has(m.id || '') && begun.add(m.id || ''));
  for (const [art] of ARTEN) if (Array.isArray(raw.standard?.[art])) s.standard[art] = arr(raw.standard[art]).map(n => str(n)).filter(keyOf);
  s.trip = !!raw.trip;
  s.learned = dict(raw.learned, ident);
  s.freq = dict(raw.freq, v => (str(v?.name) ? { name: str(v.name), c: int(v.c, 0, 1e6, 1) } : null));
  const o = obj(raw.opts);
  s.opts = { theme: str(o.theme) || 'markthalle', frozenLast: !!o.frozenLast, bigMap: o.bigMap !== false, hold: int(o.hold, HOLD[0], HOLD[1], 1000), size: int(o.size, SIZE[0], SIZE[1], 100), sort: SORTS.some(([k]) => k === o.sort) ? o.sort : 'alt', swiped: !!o.swiped, free: !!o.free };   // free: „Ohne Markt“ gewählt
  return s;
}
