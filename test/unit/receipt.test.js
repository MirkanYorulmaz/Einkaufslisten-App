import test from 'node:test';
import assert from 'node:assert/strict';
import { findTotal, money, plainMoney, readMoney, toRows } from '../../www/js/receipt.js';

const total = (...rows) => findTotal(rows);
/** Baut Zeilen, wie das Handy sie liefert: Text und Preis getrennt, das Foto um turn Grad gedreht */
const scan = (rows, turn = 0, bend = () => 0) => {
  const a = turn * Math.PI / 180; const spin = (x, y) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const box = (text, x, r, y) => ({ text, p: [spin(x, y + bend(x)), spin(r, y + bend(r)), spin(r, y + 20 + bend(r)), spin(x, y + 20 + bend(x))] });
  const left = rows.map(([t], i) => box(t, 0, t.length * 12, i * 30)); const right = rows.map(([, t], i) => t && box(t, 400, 400 + t.length * 12, i * 30)).filter(Boolean);
  return [...right, ...left];
};
const BON = [['Vollmilch', '1,15 A'], ['Bananen kg', '1,79 A'], ['0,532 kg x 2,99 EUR/kg', ''], ['Zwischensumme', '30,94'], ['Rabatt', '-2,00'], ['SUMME EUR', '28,94'], ['Geg. Mastercard', '28,94'], ['A 7,00%', '1,89'], ['29.12.2026 17:42', 'Uhr']];

test('Übliche Kassenbons', () => {
  assert.deepEqual(total('Milch 1,15 A', 'zu zahlen 23,45', 'Karte 23,45', 'MWST% MWST + Netto = Brutto', 'A 7% 1,53 21,92 23,45', 'Summe 1,53 21,92 23,45'), { cents: 2345, sure: true });
  assert.equal(total('SUMME EUR 17,80', 'Bar EUR 20,00', 'Rückgeld EUR -2,20').cents, 1780);
  assert.equal(total('SUMME EUR 17,80', 'Gegeben BAR 50,00', 'Rückgeld 32,20').cents, 1780);
  assert.equal(total('Summe € 1.234,50').cents, 123450);
  assert.equal(total('SUMME [3] 8.99').cents, 899);
  assert.equal(total('Gesamtbetrag', '€ 42,10', 'Sie haben gespart 60,00').cents, 4210);
  assert.equal(total('Kaffee 6,99', 'SUMME EUR 12,98', 'Coupon 99,00', 'Gesamter Preisvorteil 80,00').cents, 1298);
  assert.equal(total('Steuer 19,00 % 3,00', 'Netto 90,00', 'Betrag EUR 12,00').cents, 1200);
});
test('Zerknitterter Bon mit Kartenbeleg, Preise stehen höher als der Text', () => {
  const at = (text, x, y) => ({ text, p: [[x, y], [x + text.length * 9, y - 1], [x + text.length * 9, y + 14], [x, y + 15]] });
  const bon = [at('1234567 becher', 0, 100), at('4,20', 400, 93), at('= 3 x 7,35', 60, 118), at('22,05', 390, 111), at('SUMME [4]', 60, 136), at('26 ,25', 390, 129), at('BEZAHLWEISE', 0, 154), at('Karte', 60, 172), at('26 ,25', 390, 165), at('19%', 0, 190), at('22,06', 130, 188), at('4,19', 260, 186), at('26,25', 390, 183), at('Datum', 0, 208), at('29.12.2026', 340, 201), at('Karte', 0, 226), at('****1111', 360, 219), at('Summe', 0, 244), at('€ 26,25', 370, 237)];
  assert.deepEqual(findTotal(toRows(bon)), { cents: 2625, sure: true });
  assert.equal(total('9,40', '26,25', 'SUMME [4]', 'BEZAHLWEISE', 'Datum').cents, 2625);
});
test('Verlesenes und Unsicheres', () => {
  for (const row of ['SUMMEEUR 28,94', 'SUMMEEUR28,94', 'SUMME28,94', 'Summe€ 28,94', 'TOTALEUR 28,94', 'GesamtEUR 28,94', 'BetragEUR 28,94']) assert.deepEqual(total('Kaffee 60,00', row, 'Rückgeld 1,06'), { cents: 2894, sure: true }, row);
  assert.equal(total('Kaffee 6,99', 'Summenbonus 90,00').sure, false);
  assert.equal(total('SUNME EUR 1O,5O').cents, 1050); assert.equal(total('SUMME EUR 10 ,50').cents, 1050);
  assert.deepEqual(total('4,20', '4,20', '9,99'), { cents: 420, sure: false }); assert.deepEqual(total('Brot 3,49'), { cents: 349, sure: false });
  assert.equal(total('29.12.26 12.30 Uhr', '19,00%', '0,53 kg', 'SUMME EUR -3,50', 'Tel. 030.1234567'), null); assert.equal(total(), null);
});
test('Text und Preis finden auch auf schiefen und gewellten Fotos zusammen', () => {
  for (const turn of [0, 4, -9, 25, 90, 180]) assert.deepEqual(findTotal(toRows(scan(BON, turn))), { cents: 2894, sure: true }, `${turn} Grad`);
  assert.equal(findTotal(toRows(scan(BON, 3, x => 14 * Math.sin(x / 300)))).cents, 2894);
  assert.ok(toRows(scan(BON, 5)).includes('SUMME EUR 28,94'));
  assert.deepEqual(toRows([null, { text: 'x' }, { text: 'y', p: [[0, 0], [1, NaN], [1, 1], [0, 1]] }]), []);
});
test('Beträge eintippen und zeigen', () => {
  for (const [text, cents] of [['23,45', 2345], ['23.4', 2340], ['23', 2300], ['1.234,5 €', 123450], ['1.234', 123400], ['EUR 5', 500], ['', null], ['  ', null], ['abc', undefined], ['1,234', undefined], ['-5', undefined], ['999999', undefined]]) assert.equal(readMoney(text), cents, text);
  assert.equal(money(123450).replace(/\s/g, ' '), '1.234,50 €'); assert.equal(plainMoney(5), '0,05'); assert.equal(plainMoney(null), '');
});
test('Riesige Texte bleiben schnell', () => {
  const t = Date.now(); for (const s of ['1', '1.111', 'summe ', '1 ', 'o0']) total(s.repeat(1e5 / s.length));
  toRows(Array.from({ length: 5000 }, (_, i) => ({ text: 'x'.repeat(5000), p: [[0, i], [9, i], [9, i + 1], [0, i + 1]] }))); assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});
