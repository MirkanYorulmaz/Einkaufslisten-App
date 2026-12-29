import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, CAT, keyOf, classify } from '../../www/js/catalog.js';
import { PICTURES } from '../../www/js/pictures.js';
import { PICS, PIC_LIST, pictureFor } from '../../www/js/picture.js';
import { picture, catIcon } from '../../www/js/icons.js';
import { HOUSEHOLD } from '../../www/js/household.js';
import * as L from '../../www/js/list.js';

test('Jeder bekannte Artikel hat ein eigenes Bild', () => {
  assert.deepEqual(PRODUCTS.filter(p => !pictureFor(p.name, p.cat)).map(p => p.name), []); assert.ok(HOUSEHOLD.flatMap(([, l]) => l).every(n => pictureFor(n)));
});
test('Was ein Bild hat, hat auch eine Abteilung', () => {
  const vague = ['Konserven', 'Dose', 'Bento', 'Energy', 'Tüte'];
  assert.deepEqual(PICTURES.flatMap(([, l]) => l).flatMap(([, name, more]) => [name, ...more.split(', ')]).filter(n => n && !vague.includes(n) && !classify(n)), []);
});
test('Bilder: eindeutig, in gültigen Abteilungen, ohne aktive Inhalte', () => {
  assert.equal(new Set(PIC_LIST.map(p => p.id)).size, PICTURES.flatMap(([, l]) => l).length); assert.ok(PICTURES.every(([cat]) => CAT[cat]));
  const seen = new Map(); for (const [, l] of PICTURES) for (const [id, name, more] of l) for (const n of [name, ...more.split(', ')].filter(Boolean)) { assert.ok(!seen.has(keyOf(n)) || seen.get(keyOf(n)) === id, `${n} steht zweimal da`); seen.set(keyOf(n), id); }
  for (const p of PIC_LIST) { assert.match(p.id, /^[a-z]+$/); assert.match(p.svg, /^<(path|g|circle|ellipse|rect)/); assert.doesNotMatch(p.svg, /script|\son\w+=|href|url\(|\sid=|<image|style=/i, p.id); }
});
test('Bild auch für Zusammensetzungen, Mehrzahl und Zusätze', () => {
  const is = { Kirschtomaten: 'tomate', 'Bio Äpfel': 'apfel', Erdbeermarmelade: 'marmelade', Pfirsicheistee: 'eistee', Vollmilchschokolade: 'schokolade', 'Rote Linsen Bio': 'linsen', Banane: 'banane' };
  for (const [name, id] of Object.entries(is)) assert.equal(pictureFor(name), id, name);
  for (const none of ['Zorbfix', '', '!', 'constructor', '__proto__', 'toString']) assert.equal(pictureFor(none), null, none);
});
test('Abteilung entscheidet zwischen frisch, Dose und Tiefkühl', () => {
  assert.deepEqual([pictureFor('Mais', 'gemuese'), pictureFor('Mais', 'konserven'), pictureFor('Dose Tomaten', 'konserven'), pictureFor('Dose Pfirsiche', 'konserven'), pictureFor('TK Brokkoli', 'tk'), pictureFor('Getrocknete Tomaten', 'konserven')], ['mais', 'maisdose', 'tomatendose', 'dose', 'tkgemuese', 'getrocknetetomaten']);
});
test('Ohne Bild erscheint das Zeichen der Abteilung', () => {
  assert.equal(picture(null, 'obst'), catIcon('obst')); assert.equal(picture('gibtsnicht', null), catIcon(null)); assert.equal(picture('constructor', null), catIcon(null)); assert.ok(picture('banane').includes(PICS.banane.svg));
});
test('Gewähltes Bild zieht beim Umbenennen mit und übersteht die Sicherung', () => {
  const s = L.fresh(); L.addItems(s, [{ name: 'Zorbfix', n: null, u: '' }]); L.addStock(s, [{ name: 'Quaxi' }]); s.icons.zorbfix = 'schwamm'; s.icons.quaxi = 'topf';
  L.renameItem(s, s.items[0].id, 'Zorbfix Ultra'); assert.equal(s.icons[s.items[0].key], 'schwamm'); L.renameStock(s, s.stock[0], 'Quaxo'); assert.equal(s.icons.quaxo, 'topf');
  const back = L.clean(JSON.parse(JSON.stringify(s))); assert.deepEqual({ ...back.icons }, { ...s.icons });
  const bad = L.clean(JSON.parse('{"v":1,"icons":{"a":"<svg onload=x>","b":5,"__proto__":"x","c":null}}')); assert.ok(Object.values(bad.icons).every(v => /^[\w-]+$/.test(v))); assert.equal(({}).c, undefined); assert.deepEqual({ ...L.clean({ v: 1 }).icons }, {});
});
test('Ähnliche Lebensmittel haben ihr eigenes Bild', () => {
  const pairs = [['Feigen', 'Pflaumen'], ['Mandarinen', 'Orangen'], ['Kohlrabi', 'Weißkohl'], ['Petersilie', 'Basilikum'], ['Feta', 'Mozzarella'], ['Schnitzel', 'Steak'], ['Lachsfilet', 'Forelle'], ['Sesam', 'Mohn'], ['Walnüsse', 'Haselnüsse'], ['Weißwein', 'Rotwein']];
  for (const [a, b] of pairs) { assert.ok(pictureFor(a) && pictureFor(b)); assert.notEqual(pictureFor(a), pictureFor(b), `${a} und ${b}`); }
  assert.equal(new Set(PIC_LIST.map(p => p.svg)).size, PIC_LIST.length, 'kein Bild doppelt');
});
