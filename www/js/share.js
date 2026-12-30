// Märkte, Inventar, Einkaufsliste und Rezepte weitergeben, als Text oder als Datei. Jeder Code enthält nur, was geteilt werden soll.
import { CAT, classify, isKnown, keyOf } from './catalog.js';
import { addItems, addRecipe, addStock, clean, fits, needed, ownCat, stockBy, swapRecipe, teach, uid } from './list.js';
import { formatAmount, formatAmounts, sumAmounts } from './parse.js';
import { isChain, isRough, segments } from './route.js';

const encode = data => btoa(Array.from(new TextEncoder().encode(JSON.stringify(data)), b => String.fromCharCode(b)).join(''));
const decode = text => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(text), c => c.charCodeAt(0))));

const ownCats = (state, used) => state.custom.filter(c => used.has(c.id)).map(c => [c.id, c.name, c.group, c.icon]);
/** Eigene Abteilungen des anderen: gleichnamige zusammenführen, neue unter neuer Kennung anlegen */
function bringCats(mine, own) {
  const custom = []; const ids = new Map();
  for (const [id, label, group, icon] of own.slice(0, 200)) {
    const known = [...mine, ...custom].find(c => keyOf(c.name) === keyOf(String(label)));
    const c = known || ownCat({ id: uid('x'), name: String(label), group, icon });
    if (!known) custom.push(c);
    ids.set(id, c.id);
  }
  return { custom, cat: id => ids.get(id) || (Object.hasOwn(CAT, id) ? id : null) };
}

// Steht das Kennzeichen des Codes zufällig in einem Namen, fände die App beim Lesen die falsche Stelle
const readable = s => s.replace(/LL(?=[123]:)/g, 'LL ');

/** Eine Zeile für Menschen, eine für die App. Der Punkt am Ende zeigt, dass nichts abgeschnitten wurde. */
export function exportMarket(state, m) {
  const place = Object.entries(m.places).map(([key, id]) => {
    const i = m.shelves.findIndex(s => segments(s).some(g => g.id === id));
    return i < 0 ? null : [key, i, id.slice(m.shelves[i].id.length + 1)];
  }).filter(Boolean);
  const used = new Set(m.shelves.flatMap(s => s.cats));
  const own = ownCats(state, used);
  // Eigene Abteilungen wären beim anderen leer, deshalb gehen ihre Artikel mit
  const taught = Object.entries(state.learned).filter(([, cat]) => own.some(([id]) => id === cat)).map(([key, cat]) => [state.freq[key]?.name || key, cat]);
  const text = data => `Marktplan „${readable(m.name)}“ für die App Laufliste\nLL1:${encode(data)}.`;
  // Das Wort an zweiter Stelle ist sonst die Breite. Ältere Versionen melden damit eine unlesbare Datei, statt einen falschen Plan anzulegen.
  if (isChain(m)) return text([m.name, m.kind, m.shelves.map(s => s.cats[0]), place, own, m.sample ? 1 : 0, taught]);
  const shelves = m.shelves.map(s => [s.x, s.y, s.w, s.h, s.cats.join(' '), ...(s.a ? [s.a] : [])]);
  // Auch hier: Was ältere Versionen nicht kennen oder kürzen würden, sollen sie ablehnen
  const mark = isRough(m) ? ['grob'] : m.shelves.some(s => s.cats.length > 8) ? ['genau'] : [];
  return text([m.name, ...mark, m.w, m.h, m.entry.x, m.entry.y, m.exit.x, m.exit.y, shelves, place, own, m.sample ? 1 : 0, taught]);
}
export const exportMarkets = (state, stores) => stores.map(m => exportMarket(state, m)).join('\n\n');

/** Datei zum Verschicken. Der Text steckt unverändert darin, deshalb liest ihn dieselbe Funktion wie eine kopierte Nachricht. */
export const toFile = text => JSON.stringify({ app: 'Laufliste', hinweis: 'Diese Datei mit der App Laufliste öffnen.', inhalt: text }, null, 1);
// Dateinamen ohne Umlaute, damit sie jede App und jeder Speicherort unverändert übernimmt
const PLAIN = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };
export const fileName = title => `Laufliste-${title.replace(/[äöüÄÖÜß]/g, c => PLAIN[c]).normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 50) || 'Datei'}.json`;

/** Liest alle Marktpläne aus einem Text. broken zählt abgeschnittene oder beschädigte Codes. */
export function readMarkets(state, text) {
  const found = []; let broken = 0;
  for (const part of text.slice(0, 500000).split('LL1:').slice(1, 51)) {
    const code = part.match(/^([A-Za-z0-9+/=\s]+)\./);
    try {
      const data = decode(code[1].replace(/\s/g, '')); const chain = data[1] === 'kette';
      const [kind] = ['grob', 'genau'].includes(data[1]) ? data.splice(1, 1) : [];
      const [name, w, h, ex, ey, kx, ky, shelves, places, own, sample, taught = []] = chain ? [data[0], 0, 0, 0, 0, 0, 0, data[2].map(cat => [0, 0, 0, 0, cat]), ...data.slice(3)] : data;
      const { custom, cat } = bringCats([...state.custom, ...found.flatMap(f => f.custom)], own);
      const list = shelves.map(([x, y, sw, sh, cats, a]) => ({ id: uid('s'), x, y, w: sw, h: sh, ...(a ? { a } : {}), cats: cats.split(' ').map(cat).filter(Boolean) }));
      const spots = Object.fromEntries(places.filter(p => list[p[1]]).map(([key, i, c]) => [key, `${list[i].id}/${cat(c) || ''}`]));
      const safe = clean({ v: 1, custom, stores: [{ id: uid('m'), name, kind: chain ? 'kette' : kind, sample: !!sample, w, h, entry: { x: ex, y: ey }, exit: { x: kx, y: ky }, shelves: list, places: spots }],
        stock: taught.slice(0, MAX_ROWS).map(([n, c]) => ({ name: n, cat: cat(c) })) });
      if (!chain && !safe.stores[0].shelves.every(s => fits(safe.stores[0], s))) throw new Error('Plan passt nicht');
      found.push({ store: safe.stores[0], custom: safe.custom, taught: safe.stock.filter(x => x.cat && !CAT[x.cat]) });
    } catch { broken++; }
  }
  return { found, broken };
}

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Vorhandener Markt mit demselben Namen */
export const twinOf = (state, store) => state.stores.find(m => sameName(m.name, store.name)) || null;

/**
 * Fügt gelesene Märkte hinzu. Gleiche Namen bekommen eine Nummer.
 * replace: Nummern der Märkte, die den gleichnamigen vorhandenen ersetzen sollen
 */
export function addMarkets(state, found, replace = new Set()) {
  const done = new Set();
  found.forEach(({ store, custom, taught }, i) => {
    state.custom.push(...custom);
    for (const { key, name, cat } of taught) {
      if (!Object.hasOwn(state.learned, key)) { teach(state, { key, name }, cat); continue; }
      // Eigene Zuordnungen gehen vor. Im neuen Markt steht der Artikel trotzdem dort, wo der Plan es sagt.
      const seg = store.shelves.flatMap(segments).find(s => s.cat === cat);
      if (state.learned[key] !== cat && seg && !Object.hasOwn(store.places, key)) store.places[key] = seg.id;
    }
    const twin = replace.has(i) && twinOf(state, store);
    if (twin && !done.has(twin.id)) {
      done.add(twin.id); store.id = twin.id; state.stores[state.stores.indexOf(twin)] = store;
      return;
    }
    const base = store.name; let n = 2;
    while (twinOf(state, store)) store.name = `${base} (${n++})`;
    state.stores.push(store);
    if (state.stores.length === 1) state.storeId = store.id;   // sonst bleibt die Wahl, auch „Ohne Markt“
  });
}

// ---------- Inventar und Einkaufsliste ----------
const MAX_ROWS = 2000;   // so viele fasst auch das Inventar
const LISTS = { liste: 'L', inventar: 'I' };
/** Was beim Teilen mitgeht: das ganze Inventar oder alles, was auf der Liste noch fehlt */
export const toShare = (state, kind) => (kind === 'liste' ? state.items.filter(i => !i.done) : state.stock);

/** Vorne steht die Liste zum Lesen, hinten der Code für die App. */
export function exportList(state, kind) {
  const list = toShare(state, kind); const amounts = x => (kind === 'liste' ? sumAmounts(x.parts) : x.n ? [{ n: x.n, u: x.u }] : []);
  const rows = list.map(x => [x.name, x.cat || '', state.icons[x.key] || '', ...amounts(x).flatMap(a => [a.n, a.u])]);
  const lines = list.map(x => `${kind === 'liste' ? formatAmounts(x.parts) : formatAmount(x)} ${x.name}`.trim());
  return `${kind === 'liste' ? 'Einkaufsliste' : 'Inventar'} aus der App Laufliste\n${readable(lines.join('\n'))}\n\nLL2:${encode([LISTS[kind], ownCats(state, new Set(list.map(x => x.cat))), rows])}.`;
}

/** Liest Inventar oder Einkaufsliste. null: nichts davon im Text. broken: abgeschnitten oder beschädigt */
export function readList(state, text) {
  const [, part] = text.slice(0, 2000000).split('LL2:'); if (part === undefined) return null;
  try {
    const [letter, own, rows] = decode(part.match(/^([A-Za-z0-9+/=\s]+)\./)[1].replace(/\s/g, ''));
    const kind = Object.keys(LISTS).find(k => LISTS[k] === letter); if (!kind) throw new Error('unbekannt');
    if (rows.length > MAX_ROWS) throw new Error('zu groß');
    const { custom, cat } = bringCats(state.custom, own);
    // Dieselbe Prüfung wie bei einer Sicherung, Feld für Feld
    const safe = clean({ v: 1, custom, items: rows.map(([name, c, , ...nu]) => ({ name, cat: cat(c), parts: nu.flatMap((n, i) => (i % 2 ? [] : [{ n, u: nu[i + 1] }])) })), icons: Object.fromEntries(rows.map(([name, , icon]) => [keyOf(String(name)), icon])) });
    const items = new Map();
    for (const { key, name, cat: c, parts } of safe.items) {
      const same = items.get(key); const amounts = sumAmounts([...(same?.amounts || []), ...parts]);
      items.set(key, { key, name: same?.name || name, cat: same?.cat || c, icon: safe.icons[key] || '', amounts: kind === 'liste' ? amounts : amounts.slice(0, 1) });
    }
    return { kind, custom: safe.custom, items: [...items.values()] };
  } catch { return { broken: true }; }
}

const show = amounts => amounts.map(formatAmount).join(' + ');
/** Mengen nach dem Addieren. Ohne Angabe zählt ein Artikel als 1, neben „500 g“ fällt er weg. */
export function addedUp(mine, theirs) {
  if (mine.length && theirs.length) return sumAmounts([...mine, ...theirs]);
  const [some, none] = mine.length ? [mine, theirs] : [theirs, mine];
  if (!some.length) return [{ n: 2, u: '' }];
  return some.every(a => !a.u) && !none.length ? sumAmounts([...some, { n: 1, u: '' }]) : some;
}

/**
 * Vergleicht Gelesenes mit dem, was schon da ist. state: neu, gleich oder doppelt.
 * Auf der Liste ist alles doppelt, was schon darauf steht. Im Inventar nur, was sich in Menge oder Abteilung unterscheidet.
 */
export function compare(state, { kind, items }) {
  return items.map(x => {
    if (kind === 'liste') {
      const mine = state.items.find(i => i.key === x.key); if (!mine) return { ...x, state: 'neu' };
      const have = sumAmounts(mine.parts); const sum = show(addedUp(have, x.amounts));
      return { ...x, state: mine.done || sum !== show(have) ? 'doppelt' : 'gleich', cart: !!mine.done, mine: show(have) || '1', sum };
    }
    const mine = stockBy(state, x.key); if (!mine) return { ...x, state: 'neu' };
    const have = mine.n ? [{ n: mine.n, u: mine.u }] : [];
    const moved = !!x.cat && x.cat !== mine.cat; const more = show(have) !== show(x.amounts);
    return { ...x, state: moved || more ? 'doppelt' : 'gleich', moved, more, mine: show(have), theirs: show(x.amounts), mineCat: mine.cat };
  });
}

/** Übernimmt Gelesenes. skip: Schlüssel neuer Artikel, die nicht gebraucht werden. take: doppelte, die addiert (Liste) oder ersetzt (Inventar) werden */
export function mergeList(state, gift, { skip = new Set(), take = new Set() } = {}) {
  const rows = compare(state, gift).filter(x => (x.state === 'neu' ? !skip.has(x.key) : x.state === 'doppelt' && take.has(x.key)));
  const used = new Set(rows.map(x => x.cat)); state.custom.push(...gift.custom.filter(c => used.has(c.id)));
  const touched = [];
  for (const x of rows) {
    // Eigene Zuordnungen und Bilder gehen vor, fremde helfen nur bei Unbekanntem
    if (x.icon && !state.icons[x.key]) state.icons[x.key] = x.icon;
    const mine = gift.kind === 'inventar' ? stockBy(state, x.key) : null; const [{ n, u } = { n: null, u: '' }] = x.amounts;
    if (mine || !classify(x.name, state.learned, u)) learn(state, x);
    if (gift.kind === 'inventar') {
      if (mine) Object.assign(mine, { n, u, cat: x.cat || mine.cat }); else addStock(state, [{ name: x.name, n, u, cat: Object.hasOwn(state.learned, x.key) ? state.learned[x.key] : x.cat }]);
      touched.push(stockBy(state, x.key));
      continue;
    }
    const open = needed(state, x.key); const have = open ? sumAmounts(open.parts) : [];
    // Nur der Zuwachs kommt dazu, damit Mengen aus Rezepten ihrem Rezept zugeordnet bleiben
    if (open && !have.length && x.amounts.every(a => !a.u)) open.parts[0].n = 1;
    const more = x.amounts.length || !open ? x.amounts : have.every(a => !a.u) ? [{ n: 1, u: '' }] : [];
    const [item] = open && !more.length ? [open] : addItems(state, [{ name: x.name, ...more[0] }]);
    item.parts.push(...more.slice(1).map(a => ({ src: 'hand', ...a })));
    item.cat ||= x.cat;
    touched.push(item);
  }
  return touched;
}
// Abteilung merken, wenn die App von selbst nicht darauf käme
function learn(state, { key, name, cat, amounts }) {
  if (!cat || classify(name, state.learned, amounts[0]?.u || '') === cat) return;
  state.learned[key] = cat;
  if (!isKnown(name)) state.freq[key] ||= { name, c: 0 };
  for (const y of [...state.items, ...state.stock]) if (y.key === key) y.cat = cat;
}

// ---------- Rezepte ----------
const amountsOf = r => r.ings.map(i => [i.name, i.n || null, i.u]);
/** Ein einzelnes Rezept steht vorne ganz zum Lesen, bei mehreren stehen dort nur die Namen. */
export function exportRecipes(recipes) {
  const [r] = recipes;
  const text = recipes.length > 1 ? `Rezepte aus der App Laufliste\n${recipes.map(x => x.name).join('\n')}`
    : [`${r.name}, Rezept aus der App Laufliste`, `Zutaten für ${r.portions} ${r.portions === 1 ? 'Portion' : 'Portionen'}:\n${r.ings.map(i => `${formatAmount(i)} ${i.name}`.trim()).join('\n')}`, r.steps.join('\n\n'), r.url].filter(Boolean).join('\n\n');
  return `${readable(text)}\n\nLL3:${encode(recipes.map(x => [x.name, x.portions, amountsOf(x), x.steps, x.url, x.times]))}.`;
}

const content = r => JSON.stringify([r.portions, amountsOf(r), r.steps]);
/** Liest Rezepte. null: keine im Text. broken: abgeschnitten oder beschädigt */
export function readRecipes(text) {
  const [, part] = text.slice(0, 2000000).split('LL3:'); if (part === undefined) return null;
  try {
    const rows = decode(part.match(/^([A-Za-z0-9+/=\s]+)\./)[1].replace(/\s/g, ''));
    if (rows.length > MAX_ROWS) throw new Error('zu groß');
    // Dieselbe Prüfung wie bei einer Sicherung, Feld für Feld
    const { recipes } = clean({ v: 1, recipes: rows.map(([name, portions, ings, steps, url, times]) => ({ name, portions, ings: ings.map(([n, amount, u]) => ({ name: n, n: amount, u })), steps, url, times })) });
    const seen = new Set(); const fresh = r => { const k = `${r.name.trim().toLowerCase()} ${content(r)}`; return !seen.has(k) && seen.add(k); };
    return { kind: 'rezepte', items: recipes.filter(fresh) };
  } catch { return { broken: true }; }
}

/** Vergleicht gelesene Rezepte mit den eigenen. state: neu, gleich oder doppelt (gleicher Name, anderer Inhalt). differs: was anders ist */
export function compareRecipes(state, items) {
  return items.map((r, i) => {
    // „Suppe (2)“ ist die Suppe, die bei einem früheren Import neben der eigenen gelandet ist
    const named = state.recipes.filter(x => sameName(x.name.replace(/ \(\d+\)$/, ''), r.name) || sameName(x.name, r.name));
    // Kommt ein Rezept ohne Tageszeit, gibt es daran nichts zu entscheiden: die eigene bleibt
    const times = x => r.times.length > 0 && x.times.join() !== r.times.join();
    if (named.some(x => content(x) === content(r) && !times(x))) return { r, i, state: 'gleich' };
    const mine = named.find(x => sameName(x.name, r.name)); if (!mine) return { r, i, state: 'neu' };
    const other = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
    return { r, i, state: 'doppelt', mine, differs: [other(mine.portions, r.portions) && 'Portionen', other(amountsOf(mine), amountsOf(r)) && 'Zutaten', other(mine.steps, r.steps) && 'Zubereitung', times(mine) && 'Tageszeit'].filter(Boolean) };
  });
}

/** Übernimmt gelesene Rezepte. skip: Nummern neuer, die nicht gebraucht werden. how: Nummer eines doppelten zu „ersetzen“ oder „beide“, sonst bleibt das eigene */
export function mergeRecipes(state, items, { skip = new Set(), how = new Map() } = {}) {
  const rows = compareRecipes(state, items).filter(x => (x.state === 'neu' ? !skip.has(x.i) : x.state === 'doppelt' && how.has(x.i)));
  const done = new Set();
  return rows.map(({ r, i, mine }) => {
    if (how.get(i) === 'ersetzen' && !done.has(mine)) { done.add(mine); return swapRecipe(state, mine, r.times.length ? r : { ...r, times: mine.times }); }
    let { name } = r; let n = 2;
    while (state.recipes.some(x => sameName(x.name, name))) name = `${r.name.slice(0, 74)} (${n++})`;
    return addRecipe(state, { ...r, name });
  });
}
