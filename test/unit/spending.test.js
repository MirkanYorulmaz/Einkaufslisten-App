import test from 'node:test';
import assert from 'node:assert/strict';
import { addItems, clean, finish, fresh } from '../../www/js/list.js';
import { parseList } from '../../www/js/parse.js';
import { addTrip, byMarket, marketOf, marketsIn, niceTop, sorted, spans, weekNumber, within } from '../../www/js/spending.js';

const trip = (day, market, sum) => ({ id: `${day}${market}`, day, store: '', market, sum, items: [] });

test('Übernommen wird, was im Wagen liegt, mit Mengen', () => {
  const s = fresh(); addItems(s, parseList('2 Milch\n500 g Mehl\nBrot')); s.items[0].done = 5; s.items[1].done = 3;
  const t = addTrip(s, { day: '2026-12-29', store: { id: 'm1', name: 'Markt' }, sum: 1234, photo: 'b1' }); finish(s);
  assert.deepEqual(t.items.map(i => [i.name, i.amount]), [['Mehl', '500 g'], ['Milch', '2']]); assert.deepEqual([t.market, t.sum, t.photo, s.items.length], ['Markt', 1234, 'b1', 1]);
  assert.deepEqual(clean(JSON.parse(JSON.stringify(s))).trips, s.trips, 'übersteht das Speichern');
  assert.equal('photo' in addTrip(s, { day: '2026-12-29', store: null }), false);
});
test('Sicherung: nur gültige Einkäufe', () => {
  const s = clean({ v: 1, trips: [{ day: 'x' }, null, { day: '2026-02-30' }, { id: 'a"', day: '2026-01-02', sum: -5, market: 7, items: [{ name: 'A' }, {}], photo: '<b>' }, { day: '2026-01-03', sum: 1e12 }] });
  assert.deepEqual(s.trips.map(t => [t.sum, t.market, t.items.length]), [[null, '', 1], [9999999, '', 0]]); assert.equal(s.trips[0].photo, 'b'); assert.deepEqual(clean({ v: 1 }).trips, []); assert.deepEqual(clean({ v: 1, trips: 'x' }).trips, []);
});
test('Zeiträume enthalten heute und schließen lückenlos an', () => {
  assert.deepEqual(spans('tag', '2026-03-02').map(b => b.short), ['Di', 'Mi', 'Do', 'Fr', 'Sa', 'So', 'Mo']);
  const weeks = spans('woche', '2027-01-02'); assert.deepEqual([weeks.length, weeks.at(-1).from, weeks.at(-1).to, weeks.at(-1).short], [8, '2026-12-28', '2027-01-03', '53']);
  const months = spans('monat', '2027-02-15'); assert.deepEqual([months[0].name, months.at(-1).name, months.at(-1).from], ['März 2026', 'Februar 2027', '2027-02-01']); assert.equal(spans('monat', '2027-02-15', 1).at(-1).name, 'Februar 2026');
  assert.deepEqual(spans('jahr', '2026-05-05', 1).map(b => b.short), ['2017', '2018', '2019', '2020', '2021']);
  assert.equal(spans('tag', '2026-03-02', 1).at(-1).from, '2026-02-23');
  for (const [day, n] of [['2026-01-01', 1], ['2027-01-01', 53], ['2024-12-30', 1], ['2026-12-29', 53], ['2026-06-15', 25]]) assert.equal(weekNumber(day), n, day);
});
test('Summen je Markt, feste Reihenfolge, umbenannte Märkte', () => {
  const s = fresh(); s.trips = [trip('2026-01-01', 'B', 100), trip('2026-01-02', 'A', 250), trip('2026-01-02', 'B', 50), trip('2026-02-01', 'C', null)];
  assert.deepEqual(marketsIn(s), ['B', 'A', 'C']); assert.deepEqual(byMarket(s, s.trips), [{ market: 'B', sum: 150 }, { market: 'A', sum: 250 }]);
  assert.equal(within(s.trips, '2026-01-02', '2026-01-31').length, 2); assert.deepEqual(sorted(s.trips).map(t => t.id), ['2026-02-01C', '2026-01-02B', '2026-01-02A', '2026-01-01B']);
  s.stores = [{ id: 'm', name: 'Neu' }]; assert.equal(marketOf(s, { store: 'm', market: 'Alt' }), 'Neu'); assert.equal(marketOf(s, { store: 'weg', market: 'Alt' }), 'Alt'); assert.equal(marketOf(s, { store: '', market: '' }), 'Ohne Markt');
});
test('Achse endet auf runden Beträgen', () => { for (const [n, top] of [[0, 1000], [1000, 1000], [1001, 2000], [8734, 10000], [28000, 40000], [500001, 600000]]) assert.equal(niceTop(n), top); });
