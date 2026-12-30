// Artikel direkt am Regal zuordnen. Ein Fach heißt „Regal/Abteilung“, siehe segments in route.js.
import { classify, keyOf, PRODUCTS, words } from './catalog.js';
import { guess, remember, teach } from './list.js';
import { isChain, segments } from './route.js';

const catOf = seg => seg.slice(seg.indexOf('/') + 1);
const placeOf = (store, key) => (Object.hasOwn(store.places, key) ? store.places[key] : null);
const isOwn = (state, cat) => state.custom.some(c => c.id === cat);
/** Steht die Abteilung in mehreren Regalen dieses Marktes? */
export const split = (store, cat) => store.shelves.flatMap(segments).filter(s => s.cat === cat).length > 1;

/** Muss hier einzeln ausgewählt werden, was da steht? In der Zeichenkette sammelt das erste Glied einer Abteilung alles, was keinem anderen zugeordnet ist. */
export const picky = (store, seg) => split(store, catOf(seg)) && !(isChain(store) && store.shelves.flatMap(segments).find(s => s.cat === catOf(seg)).id === seg);

/** So wird ein Artikel für die Wegplanung gebraucht. alt: Wo eine eigene Abteilung kein Regal hat, gilt die übliche. */
export const forRoute = (state, { key, name, cat }) => ({ key, cat, alt: isOwn(state, cat) ? classify(name) : null });

/** Alle Artikel, die die App kennt, die eigenen zuerst. Ein geteilter Plan kann weitere mitbringen. */
export function allArticles(state, store) {
  const all = new Map();
  for (const x of [...state.items, ...state.stock]) if (!all.has(x.key)) all.set(x.key, { key: x.key, name: x.name, cat: x.cat, mine: true });
  for (const [key, f] of Object.entries(state.freq)) if (!all.has(key)) all.set(key, { key, name: f.name, cat: guess(state, f.name), mine: true });
  for (const p of PRODUCTS) if (!all.has(p.key)) all.set(p.key, { key: p.key, name: p.name, cat: Object.hasOwn(state.learned, p.key) ? state.learned[p.key] : p.cat, mine: false });
  for (const key of Object.keys(store.places)) if (!all.has(key)) { const name = key[0].toUpperCase() + key.slice(1); all.set(key, { key, name, cat: guess(state, name), mine: true }); }
  return [...all.values()];
}

/** Hat die Person den Artikel genau diesem Fach zugeordnet? Was nur über seine übliche Abteilung hier steht, zählt nicht. */
export function chosenAt(state, store, seg, x) {
  const place = placeOf(store, x.key); const cat = catOf(seg);
  if (place) return place === seg;
  return x.cat === cat && !picky(store, seg) && (isOwn(state, cat) || state.learned[x.key] === cat);
}

/**
 * Stellt einen Artikel in ein Fach. Eigene Abteilungen gelten in jedem Markt, alles andere nur in diesem.
 * Was noch gar keine Abteilung hat, bekommt die des Fachs.
 */
export function putAt(state, store, seg, x) {
  const cat = catOf(seg); remember(state, x);
  if (x.cat !== cat && (isOwn(state, cat) || !x.cat)) teach(state, x, cat);
  if (x.cat === cat && !picky(store, seg)) delete store.places[x.key]; else store.places[x.key] = seg;
}

/** Nimmt ihn wieder heraus. Aus einer eigenen Abteilung geht er dorthin zurück, wo die App ihn sonst einsortiert. */
export function takeFrom(state, store, seg, x) {
  const cat = catOf(seg); const placed = placeOf(store, x.key) === seg;
  if (placed) delete store.places[x.key];
  if (x.cat !== cat || (placed && (!isOwn(state, cat) || (isChain(store) && picky(store, seg))))) return;   // in der Kette geht er zurück zum ersten Glied
  delete state.learned[x.key]; x.cat = guess(state, x.name);
  for (const y of [...state.items, ...state.stock]) if (y.key === x.key) y.cat = x.cat;
}

/** Was im Fenster steht: here gewählt, more passende Vorschläge oder Suchtreffer, usual: was über seine Abteilung schon hier steht, fresh: Name, den die App noch nicht kennt */
export function offer(state, store, seg, query = '', limit = 60) {
  const cat = catOf(seg); const all = allArticles(state, store); const here = all.filter(x => chosenAt(state, store, seg, x));
  const own = isOwn(state, cat); const many = picky(store, seg); const got = new Set(here);
  const isUsual = x => x.cat === cat && !own && !many && !placeOf(store, x.key);
  const rest = all.filter(x => !got.has(x) && !isUsual(x)); const q = words(query).join(' ');
  if (q) {
    const plain = x => words(x.name).join(' '); const hit = x => plain(x).includes(q) || x.key.includes(keyOf(query));
    const more = rest.filter(hit).sort((a, b) => plain(b).startsWith(q) - plain(a).startsWith(q) || a.name.length - b.name.length).slice(0, limit);
    return { here: here.filter(hit), more, usual: all.filter(x => !got.has(x) && isUsual(x) && hit(x)), fresh: all.some(x => x.key === keyOf(query)) ? '' : query.trim() };
  }
  // „Kartoffeln & Zwiebeln“: Der Name der Abteilung verrät, woher ihre Artikel kommen
  const from = new Set(own ? words(state.custom.find(c => c.id === cat).name).map(w => classify(w, {}, '', true)).filter(Boolean) : []);
  // Aus anderen Abteilungen kommt nichts von selbst, das findet nur die Suche
  return { here, more: rest.filter(x => x.cat === cat || from.has(x.cat)), usual: all.filter(x => !got.has(x) && isUsual(x)), fresh: '' };
}
