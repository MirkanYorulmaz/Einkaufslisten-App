// Zustand der App und alles, was ihn verändert. Kein Zugriff auf die Oberfläche.
import { CAT, classify, keyOf, table } from './catalog.js';
import { check } from './spell.js';
import { parseIngredients, stepAmount, sumAmounts, UNIT_NAMES } from './parse.js';
import { segments } from './route.js';

let counter = 0;
export const uid = p => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;

export const fresh = () => ({
  v: 1, items: [], recipes: [], onList: table([]), stores: [], storeId: null, trip: false, cook: null,
  learned: table([]), freq: table([]), custom: [], stock: [], opts: { theme: 'markthalle', frozenLast: false, bigMap: true },
});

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

/** Zählbares (Stück, Dosen, Packungen) geht einzeln hoch und runter, 250 g sind dagegen eine Portion */
export function countable(item) {
  const sums = sumAmounts(item.parts);
  return sums.length < 2 && !['g', 'ml', 'EL', 'TL', 'Prise', 'Tasse', 'Handvoll'].includes(sums[0]?.u);
}

/** Eins mehr (dir 1) oder weniger (dir -1). Liefert false, wenn danach nichts übrig wäre; geändert wird dann nichts. */
export function stepItem(state, item, dir) {
  const sums = sumAmounts(item.parts);
  if (dir < 0 && !countable(item)) return false;
  const first = sums[0] || { n: 1, u: '' };
  const n = stepAmount(first, dir);
  if (!n) return false;
  setAmounts(state, item, [{ n, u: first.u }, ...sums.slice(1)]);
  return true;
}

export function removeItem(state, id) {
  state.items = state.items.filter(i => i.id !== id);
  tidyRecipes(state);
}

/**
 * Setzt ein Rezept mit dieser Portionszahl auf die Liste; 0 nimmt es samt seinen Mengen wieder herunter.
 * skip: Schlüssel der Zutaten, die nicht gebraucht werden. Die Abwahl gilt nur, solange das Rezept auf der Liste steht.
 */
export function setRecipe(state, recipe, portions, skip = null) {
  if (skip || !portions) for (const i of recipe.ings) i.skip = !!skip && skip.includes(keyOf(i.name));
  const src = `r:${recipe.id}`;
  state.items = state.items.filter(i => {
    const had = i.parts.some(p => p.src === src);
    if (had && !i.done) i.parts = i.parts.filter(p => p.src !== src);
    return !had || i.parts.length;
  });
  delete state.onList[recipe.id];
  if (!portions) return [];
  const f = portions / recipe.portions;
  const added = addItems(state, recipe.ings.filter(i => !i.skip).map(i => ({ ...i, n: i.n && i.n * f })), src);
  if (added.length) state.onList[recipe.id] = portions;
  return added;
}

/** Zubereitung aus dem Textfeld: Absätze sind Schritte, ohne Leerzeilen zählt jede Zeile */
export function parseSteps(text) {
  const blocks = text.trim().split(/\n\s*\n/);
  return (blocks.length > 1 ? blocks : blocks[0].split('\n')).map(s => s.replace(/\s+/g, ' ').replace(/^\d{1,2}[.)]\s+/, '').trim().slice(0, 1500)).filter(Boolean).slice(0, 60);
}

export function saveRecipe(state, id, { name, portions, text, steps = '', url = '' }) {
  const old = state.recipes.find(r => r.id === id);
  const skip = new Set((old?.ings || []).filter(i => i.skip).map(i => keyOf(i.name)));
  const ings = parseIngredients(text).map(i => ({ ...i, skip: skip.has(keyOf(i.name)) }));
  const recipe = { id: id || uid('r'), name: name.trim().slice(0, 80), portions: Math.max(1, Math.round(portions) || 1), ings, steps: parseSteps(steps), url: url || old?.url || '' };
  if (old) Object.assign(old, recipe); else state.recipes.push(recipe);
  if (old && state.onList[id]) setRecipe(state, old, state.onList[id]);
  return old || recipe;
}

export function deleteRecipe(state, id) {
  const r = state.recipes.find(x => x.id === id);
  if (r) setRecipe(state, r, 0);
  state.recipes = state.recipes.filter(x => x.id !== id);
  if (state.cook?.id === id) state.cook = null;
}

/** Ordnet einen Artikel einer Abteilung zu und merkt sich das für die Zukunft. */
export function teach(state, item, cat) {
  item.cat = cat;
  state.learned[item.key] = cat;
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
  return Object.assign(v, { name: name.trim().slice(0, 80), key });
}

export function finish(state) {
  state.trip = false;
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
  .filter(([key]) => !state.items.some(i => i.key === key))
  .sort((a, b) => b[1].c - a[1].c).slice(0, limit).map(([, f]) => f.name);

/** Passt das Regal so in den Markt, ohne etwas zu überdecken? */
export function fits(store, shelf) {
  const { x, y, w, h } = shelf;
  if (x < 0 || y < 0 || w < 1 || h < 1 || x + w > store.w || y + h > store.h) return false;
  if ([store.entry, store.exit].some(p => p.x >= x && p.x < x + w && p.y >= y && p.y < y + h)) return false;
  return !store.shelves.some(s => s.id !== shelf.id && x < s.x + s.w && s.x < x + w && y < s.y + s.h && s.y < y + h);
}
export const freeCell = (store, p) => p.x >= 0 && p.y >= 0 && p.x < store.w && p.y < store.h
  && !store.shelves.some(s => p.x >= s.x && p.x < s.x + s.w && p.y >= s.y && p.y < s.y + s.h);

/**
 * Macht den Markt um ein Feld breiter oder länger (d = 1) oder kleiner (d = -1).
 * Was rechts oder unten an der Wand steht, wandert mit der Wand mit. Liefert null, wenn es nicht passt.
 */
export function resized(store, side, d) {
  const axis = side === 'w' ? 'x' : 'y';
  const size = store[side];
  if (size + d < 8 || size + d > 60) return null;
  const shelves = store.shelves.map(s => {
    if (s[axis] + s[side] !== size) return s;
    return s[axis] === 0 ? { ...s, [side]: s[side] + d } : { ...s, [axis]: s[axis] + d };
  });
  const door = p => (p[axis] === size - 1 ? { ...p, [axis]: p[axis] + d } : p);
  const next = { ...store, [side]: size + d, shelves, entry: door(store.entry), exit: door(store.exit) };
  return shelves.every(s => fits(next, s)) && freeCell(next, next.entry) && freeCell(next, next.exit) ? next : null;
}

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
  s.custom = arr(raw.custom).slice(0, 200).map(c => ({ id: ident(c?.id), name: str(c?.name, 40), short: str(c?.name, 12), group: 'eigen' })).filter(c => c.id && c.name && !CAT[c.id]);
  s.items = arr(raw.items).map(i => ({
    id: item(i?.id), name: str(i?.name), key: keyOf(str(i?.name)), cat: ident(i?.cat) || null,
    parts: arr(i?.parts).map(p => ({ src: str(p?.src) || 'hand', ...amount(obj(p)) })), done: int(i?.done, 0, 1e15, 0),
    at: Number.isInteger(i?.at?.cell) && i.at.cell >= 0 ? { cell: i.at.cell, seg: str(i.at.seg, 200), store: ident(i.at.store) } : null,
  })).filter(i => i.key);
  s.recipes = arr(raw.recipes).map(r => ({
    id: recipe(r?.id), name: str(r?.name), portions: int(r?.portions, 1, 99, 1),
    ings: arr(r?.ings).map(i => ({ name: str(i?.name), ...amount(obj(i)), skip: !!i?.skip })).filter(i => i.name),
    steps: arr(r?.steps).map(x => str(x, 1500)).filter(Boolean).slice(0, 60), url: /^https:\/\/[^\s"'<>]+$/.test(r?.url) ? str(r.url, 500) : '',
  })).filter(r => r.name);
  const place = once('v'); const seen = new Set();
  s.stock = arr(raw.stock).map(v => ({ id: place(v?.id), name: str(v?.name), key: keyOf(str(v?.name)), cat: ident(v?.cat) || null, ...amount(obj(v)) })).filter(v => v.key && !seen.has(v.key) && seen.add(v.key));
  s.onList = dict(raw.onList, v => int(v, 1, 99, 0));
  for (const id of Object.keys(s.onList)) if (!s.recipes.some(r => r.id === id)) delete s.onList[id];
  if (s.recipes.some(x => x.id === raw.cook?.id)) s.cook = { id: raw.cook.id, n: int(raw.cook.n, 1, 99, 0) || null, done: arr(raw.cook.done).filter(Number.isInteger).slice(0, 60) };
  s.stores = arr(raw.stores).map(t => {
    const w = int(t?.w, 8, 60, 24); const h = int(t?.h, 8, 60, 30);
    const at = p => ({ x: int(p?.x, 0, w - 1, 0), y: int(p?.y, 0, h - 1, h - 1) });
    const shelfId = once('s'); const store = { id: market(t?.id), name: str(t?.name) || 'Markt', sample: !!t?.sample, w, h, entry: at(t?.entry), exit: at(t?.exit), shelves: [], places: dict(t?.places, v => str(v, 200)) };
    for (const r of arr(t?.shelves)) {
      const shelf = { id: shelfId(r?.id), x: int(r?.x, 0, w, 0), y: int(r?.y, 0, h, 0), w: int(r?.w, 1, w, 1), h: int(r?.h, 1, h, 1), cats: [...new Set(arr(r?.cats).map(ident).filter(Boolean))].slice(0, 8) };
      if (fits(store, shelf)) store.shelves.push(shelf);
    }
    return store;
  });
  s.storeId = s.stores.find(t => t.id === raw.storeId)?.id || s.stores[0]?.id || null;
  s.trip = !!raw.trip && !!s.storeId;
  s.learned = dict(raw.learned, ident);
  s.freq = dict(raw.freq, v => (str(v?.name) ? { name: str(v.name), c: int(v.c, 1, 1e6, 1) } : null));
  const o = obj(raw.opts);
  s.opts = { theme: str(o.theme) || 'markthalle', frozenLast: !!o.frozenLast, bigMap: o.bigMap !== false };
  return s;
}
