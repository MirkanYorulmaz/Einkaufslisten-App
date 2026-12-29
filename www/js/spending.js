// Historie der Einkäufe und ihre Auswertung. Kein Zugriff auf die Oberfläche.
import { uid } from './list.js';
import { formatAmounts } from './parse.js';
import { dayMonth, plusDays, shortDay, weekday } from './week.js';

/** Übernimmt, was im Wagen liegt, als erledigten Einkauf. sum in Cent oder null */
export function addTrip(state, { day, store, sum = null, photo = '' }) {
  const items = state.items.filter(i => i.done).sort((a, b) => a.done - b.done).map(i => ({ name: i.name, cat: i.cat, amount: formatAmounts(i.parts) }));
  const trip = { id: uid('t'), day, store: store?.id || '', market: store?.name || '', sum, items, ...(photo && { photo }) };
  state.trips.push(trip);
  return trip;
}
/** Neueste zuerst, am selben Tag der zuletzt eingetragene */
export const sorted = trips => trips.map((t, i) => [t, i]).sort(([a, i], [b, j]) => (a.day < b.day ? 1 : a.day > b.day ? -1 : j - i)).map(([t]) => t);

/** Wurde ein Markt umbenannt, gilt der neue Name. Ist er gelöscht, bleibt der von damals. */
export const marketOf = (state, trip) => state.stores.find(m => m.id === trip.store)?.name || trip.market || 'Ohne Markt';
/** Alle Märkte der Historie in fester Reihenfolge, daran hängt ihre Farbe im Diagramm */
export const marketsIn = state => [...new Set(state.trips.map(t => marketOf(state, t)))];

/** Einheiten des Diagramms: Kennung, Beschriftung, Zahl der Balken */
export const UNITS = [['tag', 'Tage', 7], ['woche', 'Wochen', 8], ['monat', 'Monate', 12], ['jahr', 'Jahre', 5]];
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const monday = day => plusDays(day, -((['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']).indexOf(weekday(day))));
/** Kalenderwoche: Der Donnerstag entscheidet, zu welchem Jahr sie gehört */
export function weekNumber(day) {
  const thursday = plusDays(monday(day), 3); const [y, m, d] = thursday.split('-').map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5 / 7) + 1;
}
const year = day => day.slice(0, 4);

/** Zeiträume der Balken, der letzte enthält heute. back: so viele Seiten zurück */
export function spans(unit, today, back = 0) {
  const n = UNITS.find(([k]) => k === unit)[2]; const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const ago = n - 1 - i + back * n;
    if (unit === 'tag') { const from = plusDays(today, -ago); return { from, to: from, short: shortDay(from), name: `${weekday(from)}, ${dayMonth(from)}${year(from)}` }; }
    if (unit === 'woche') { const from = plusDays(monday(today), -7 * ago); const to = plusDays(from, 6); return { from, to, short: String(weekNumber(from)), name: `KW ${weekNumber(from)}, ${dayMonth(from)} bis ${dayMonth(to)}${year(to)}` }; }
    if (unit === 'jahr') return { from: `${y - ago}-01-01`, to: `${y - ago}-12-31`, short: String(y - ago), name: String(y - ago) };
    const k = y * 12 + m - 1 - ago; const [yy, mm] = [Math.floor(k / 12), k % 12]; const key = `${yy}-${String(mm + 1).padStart(2, '0')}`;
    return { from: `${key}-01`, to: `${key}-31`, short: MONTHS[mm].slice(0, 3), name: `${MONTHS[mm]} ${yy}` };
  });
}
export const within = (trips, from, to) => trips.filter(t => t.day >= from && t.day <= to);

/** Summe je Markt in Cent, in der festen Reihenfolge. Ohne Betrag zählt ein Einkauf hier nicht. */
export function byMarket(state, trips, markets = marketsIn(state)) {
  const sums = new Map(markets.map(m => [m, 0]));
  for (const t of trips) { const m = marketOf(state, t); sums.set(m, (sums.get(m) || 0) + (t.sum || 0)); }
  return [...sums].filter(([, sum]) => sum).map(([market, sum]) => ({ market, sum }));
}
/** Runde Obergrenze der Achse in Cent, durch zwei teilbar in ganzen Euro */
export function niceTop(cents) {
  for (let step = 1000; ; step *= 10) for (const f of [1, 2, 4, 5, 6, 8]) if (step * f >= cents) return step * f;
}
