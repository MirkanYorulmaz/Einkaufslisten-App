import test from 'node:test';
import assert from 'node:assert/strict';
import { splitWords, twoThings, parseList, parseItem } from '../../www/js/parse.js';

const said = (t, own = []) => splitWords(t, { spoken: true, own }); const list = t => parseList(t).map(i => [i.n, i.u, i.name].filter(x => x !== null && x !== '').join(' '));

test('Aneinandergereihtes wird getrennt, mit Mengen und Zahlwörtern', () => {
  assert.deepEqual(list('Milch Brot Käse'), ['Milch', 'Brot', 'Käse']); assert.deepEqual(list('zwei Milch ein Kilo Kartoffeln 500 Gramm Hackfleisch'), ['2 Milch', '1 kg Kartoffeln', '500 g Hackfleisch']);
  assert.deepEqual(list('eine Dose Mais Rote Linsen Saure Sahne'), ['1 Dose Mais', 'Rote Linsen', 'Saure Sahne']); assert.deepEqual(list('Milch 3 Butter'), ['Milch', '3 Butter']); assert.deepEqual(list('500g Mehl 2 Eier Salz'), ['500 g Mehl', '2 Eier', 'Salz']);
  assert.deepEqual(list('frische Milch Brot Butter'), ['Frische Milch', 'Brot', 'Butter']); assert.deepEqual(list('Kaffee Filter Milch Brot'), ['Kaffeefilter', 'Milch', 'Brot']);
});
test('Getipptes bleibt zusammen, wenn es ein Artikel sein kann', () => {
  for (const one of ['Barilla Nudeln', 'Coca Cola Zero', '6 Eier Größe M', 'Milch Zorbfix Käse', 'rote Paprika', '200 g Mehl', '2 Packungen Toast', 'Pfirsich Maracuja Eistee von Lipton']) assert.equal(list(one).length, 1, one);
});
test('Zwei Artikel ohne Komma: nur ganze Wörter aus verschiedenen Abteilungen', () => {
  assert.deepEqual(twoThings('Milch Brot'), ['Milch', 'Brot']); assert.deepEqual(twoThings('2 Packungen Milch Brot'), ['2 Packungen Milch', 'Brot']); assert.deepEqual(twoThings('Käse Apfel'), ['Käse', 'Apfel']);
  for (const no of ['Milch', '', 'Erdbeer Joghurt', 'Kirsch Saft', 'Barilla Nudeln', 'Rote Linsen', 'Milch Zorbfix', 'gute alte Milch Brot', '1 2 Milch Brot']) assert.equal(twoThings(no), null, no);
});
test('Gesprochenes: Füllwörter weg, Unbekanntes für sich, eigene Namen am Stück', () => {
  assert.deepEqual(said('ich brauche noch Milch und zwei Butter bitte'), ['Milch', 'zwei Butter']); assert.deepEqual(said('Milch Zorbfix Käse'), ['Milch', 'Zorbfix', 'Käse']); assert.deepEqual(said('drei Bio Milch Apfel Mus'), ['drei Bio Milch', 'Apfelmus']);
  assert.deepEqual(said('Milch Omas Kekse Spezial Brot', ['Omas Kekse Spezial']), ['Milch', 'Omas Kekse Spezial', 'Brot']); assert.deepEqual(said('Milch Brot'), ['Milch', 'Brot']); for (const nothing of ['', 'ähm', 'zwei', 'und']) assert.deepEqual(said(nothing), []);
  assert.deepEqual(said('Milch frische'), ['Milch', 'frische']); assert.deepEqual(said('constructor __proto__'), ['constructor', '__proto__']);
});
test('Zahlwörter und Pfund', () => {
  const p = t => { const { name, n, u } = parseItem(t); return [n, u, name]; }; assert.deepEqual(p('ein halbes Pfund Hackfleisch'), [250, 'g', 'Hackfleisch']); assert.deepEqual(p('2 Pfund Mehl'), [1000, 'g', 'Mehl']); assert.deepEqual(p('Pfund Kaffee'), [500, 'g', 'Kaffee']);
  assert.deepEqual(p('anderthalb Liter Milch'), [1.5, 'l', 'Milch']); assert.deepEqual(p('zwölf Eier'), [12, '', 'Eier']); assert.deepEqual(p('Einweghandschuhe'), [null, '', 'Einweghandschuhe']); assert.equal(p('Achtkornbrot')[0], null); assert.deepEqual(p('eine halbe Gurke'), [0.5, '', 'Gurke']);
});
test('Sehr langes Diktat bleibt schnell', () => { const t = Date.now(); said('Milch Zorbfix '.repeat(50000)); splitWords('Milch Brot '.repeat(50000)); twoThings('Milch '.repeat(50000)); assert.ok(Date.now() - t < 1500); });
