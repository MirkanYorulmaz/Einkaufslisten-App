// Märkte weitergeben, als Text oder als Datei. Der Code enthält nur den Plan, nie Liste oder Rezepte.
import { CAT, keyOf } from './catalog.js';
import { clean, fits, ownCat, uid } from './list.js';
import { segments } from './route.js';

const encode = data => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))));
const decode = text => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(text), c => c.charCodeAt(0))));

/** Eine Zeile für Menschen, eine für die App. Der Punkt am Ende zeigt, dass nichts abgeschnitten wurde. */
export function exportMarket(state, m) {
  const place = Object.entries(m.places).map(([key, id]) => {
    const i = m.shelves.findIndex(s => segments(s).some(g => g.id === id));
    return i < 0 ? null : [key, i, id.slice(m.shelves[i].id.length + 1)];
  }).filter(Boolean);
  const used = new Set(m.shelves.flatMap(s => s.cats));
  const own = state.custom.filter(c => used.has(c.id)).map(c => [c.id, c.name, c.group, c.icon]);
  const shelves = m.shelves.map(s => [s.x, s.y, s.w, s.h, s.cats.join(' '), ...(s.a ? [s.a] : [])]);
  return `Marktplan „${m.name}“ für die App Laufliste\nLL1:${encode([m.name, m.w, m.h, m.entry.x, m.entry.y, m.exit.x, m.exit.y, shelves, place, own, m.sample ? 1 : 0])}.`;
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
      const [name, w, h, ex, ey, kx, ky, shelves, places, own, sample] = decode(code[1].replace(/\s/g, ''));
      // Eigene Abteilungen: gleichnamige zusammenführen, neue unter neuer Kennung anlegen
      const custom = []; const ids = new Map();
      for (const [id, label, group, icon] of own.slice(0, 30)) {
        const known = [...state.custom, ...found.flatMap(f => f.custom)].find(c => keyOf(c.name) === keyOf(String(label)));
        const c = known || ownCat({ id: uid('x'), name: String(label), group, icon });
        if (!known) custom.push(c);
        ids.set(id, c.id);
      }
      const cat = id => ids.get(id) || (CAT[id] ? id : null);
      const list = shelves.map(([x, y, sw, sh, cats, a]) => ({ id: uid('s'), x, y, w: sw, h: sh, ...(a ? { a } : {}), cats: cats.split(' ').map(cat).filter(Boolean) }));
      const spots = Object.fromEntries(places.filter(p => list[p[1]]).map(([key, i, c]) => [key, `${list[i].id}/${cat(c) || ''}`]));
      const safe = clean({ v: 1, custom, stores: [{ id: uid('m'), name, sample: !!sample, w, h, entry: { x: ex, y: ey }, exit: { x: kx, y: ky }, shelves: list, places: spots }] });
      if (!safe.stores[0].shelves.every(s => fits(safe.stores[0], s))) throw new Error('Plan passt nicht');
      found.push({ store: safe.stores[0], custom: safe.custom });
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
  found.forEach(({ store, custom }, i) => {
    state.custom.push(...custom);
    const twin = replace.has(i) && twinOf(state, store);
    if (twin && !done.has(twin.id)) {
      done.add(twin.id); store.id = twin.id; state.stores[state.stores.indexOf(twin)] = store;
      return;
    }
    const base = store.name; let n = 2;
    while (twinOf(state, store)) store.name = `${base} (${n++})`;
    state.stores.push(store);
    state.storeId ||= store.id;
  });
}
