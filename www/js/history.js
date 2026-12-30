// Letzten Import zurücknehmen und wiederholen. Gemerkt wird nur, was er verändert hat, spätere Änderungen bleiben erhalten.
import { catInUse, swapRecipe } from './list.js';

const LISTS = ['custom', 'items', 'stock', 'stores', 'recipes'];
const TABLES = ['learned', 'icons', 'freq', 'onList'];
// Reihenfolge der Felder zählt nicht, nach einem Neustart ist sie eine andere
const sorted = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
const same = (a, b) => JSON.stringify(a ?? null, sorted) === JSON.stringify(b ?? null, sorted);
// Abgewählte Zutaten gehören zum laufenden Einkauf, nicht zum Rezept. Bilder kommen nie aus einem Import.
const bare = (part, x) => (part === 'recipes' && x ? { times: [], ...x, photo: undefined, ings: x.ings.map(({ skip, ...i }) => i) } : x);
const recipeInUse = (state, id) => Object.hasOwn(state.onList, id) || state.plan.some(m => m.r === id);
const at = (state, part, id) => (LISTS.includes(part) ? state[part].find(x => x.id === id) : Object.hasOwn(state[part], id) ? state[part][id] : undefined);

/** Unterschied zwischen zwei Ständen: [Bereich, Kennung, vorher, nachher] */
export function changes(before, after, parts = [...LISTS, ...TABLES]) {
  const out = [];
  for (const part of parts) {
    const keys = s => (LISTS.includes(part) ? s[part].map(x => x.id) : Object.keys(s[part]));
    for (const id of new Set([...keys(before), ...keys(after)])) {
      const [a, b] = [at(before, part, id), at(after, part, id)];
      if (!same(bare(part, a), bare(part, b))) out.push([part, id, a ?? null, b ?? null]);
    }
  }
  return JSON.parse(JSON.stringify(out));
}

function put(state, part, id, value) {
  // Vor der Einteilung nach Tageszeit gemerkte Importe kennen das Feld noch nicht
  if (part === 'recipes' && value) value.times ||= [];
  if (!LISTS.includes(part)) { if (value === null) delete state[part][id]; else state[part][id] = value; return; }
  const i = state[part].findIndex(x => x.id === id);
  if (part === 'recipes' && value && i >= 0) { swapRecipe(state, state.recipes[i], { ...value, photo: undefined }); return; }
  if (value === null) state[part].splice(i, 1); else if (i < 0) state[part].push(value); else state[part][i] = value;
}

/**
 * Nimmt die Änderungen zurück (back) oder führt sie noch einmal aus.
 * Liefert, wie viele Artikel, Märkte oder Rezepte angepasst wurden und wie viele bleiben, weil sie inzwischen anders sind.
 */
export function replay(state, list, back) {
  let done = 0; let kept = 0; const free = state.storeId === null && state.stores.length > 0;   // bewusst ohne Markt
  // Beim Zurücknehmen zuletzt die eigenen Abteilungen, denn erst dann steht fest, ob sie noch gebraucht werden
  for (const [part, id, before, after] of back ? [...list].reverse() : list) {
    const [from, to] = back ? [after, before] : [before, after]; const counts = ['items', 'stock', 'stores', 'recipes'].includes(part);
    const twin = from === null && ['items', 'stock'].includes(part) && state[part].some(x => x.key === to.key);
    const used = to === null && ((part === 'custom' && catInUse(state, id)) || (part === 'recipes' && recipeInUse(state, id)));
    if (twin || used || !same(bare(part, at(state, part, id)), bare(part, from))) { if (counts) kept++; continue; }
    put(state, part, id, structuredClone(to)); if (counts) done++;
  }
  if (!free && !state.stores.some(m => m.id === state.storeId)) state.storeId = state.stores[0]?.id || null;
  return { done, kept };
}
