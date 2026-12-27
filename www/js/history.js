// Letzten Import zurücknehmen und wiederholen. Gemerkt wird nur, was er verändert hat, spätere Änderungen bleiben erhalten.
import { catInUse } from './list.js';

const LISTS = ['custom', 'items', 'stock', 'stores'];
const TABLES = ['learned', 'icons', 'freq', 'onList'];
// Reihenfolge der Felder zählt nicht, nach einem Neustart ist sie eine andere
const sorted = (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
const same = (a, b) => JSON.stringify(a ?? null, sorted) === JSON.stringify(b ?? null, sorted);
const at = (state, part, id) => (LISTS.includes(part) ? state[part].find(x => x.id === id) : Object.hasOwn(state[part], id) ? state[part][id] : undefined);

/** Unterschied zwischen zwei Ständen: [Bereich, Kennung, vorher, nachher] */
export function changes(before, after) {
  const out = [];
  for (const part of [...LISTS, ...TABLES]) {
    const keys = s => (LISTS.includes(part) ? s[part].map(x => x.id) : Object.keys(s[part]));
    for (const id of new Set([...keys(before), ...keys(after)])) {
      const [a, b] = [at(before, part, id), at(after, part, id)];
      if (!same(a, b)) out.push([part, id, a ?? null, b ?? null]);
    }
  }
  return JSON.parse(JSON.stringify(out));
}

function put(state, part, id, value) {
  if (!LISTS.includes(part)) { if (value === null) delete state[part][id]; else state[part][id] = value; return; }
  const i = state[part].findIndex(x => x.id === id);
  if (value === null) state[part].splice(i, 1); else if (i < 0) state[part].push(value); else state[part][i] = value;
}

/**
 * Nimmt die Änderungen zurück (back) oder führt sie noch einmal aus.
 * Liefert, wie viele Artikel oder Märkte angepasst wurden und wie viele bleiben, weil sie inzwischen anders sind.
 */
export function replay(state, list, back) {
  let done = 0; let kept = 0;
  // Beim Zurücknehmen zuletzt die eigenen Abteilungen, denn erst dann steht fest, ob sie noch gebraucht werden
  for (const [part, id, before, after] of back ? [...list].reverse() : list) {
    const [from, to] = back ? [after, before] : [before, after]; const counts = ['items', 'stock', 'stores'].includes(part);
    const twin = from === null && ['items', 'stock'].includes(part) && state[part].some(x => x.key === to.key);
    if (twin || !same(at(state, part, id), from) || (part === 'custom' && to === null && catInUse(state, id))) { if (counts) kept++; continue; }
    put(state, part, id, structuredClone(to)); if (counts) done++;
  }
  if (!state.stores.some(m => m.id === state.storeId)) state.storeId = state.stores[0]?.id || null;
  return { done, kept };
}
