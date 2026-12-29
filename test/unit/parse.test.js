import test from 'node:test';
import assert from 'node:assert/strict';
import { parseItem, parseList, parseIngredients, parseAmounts, formatAmount, formatAmounts, recognise, UNIT_NAMES } from '../../www/js/parse.js';
import { fresh } from '../../www/js/list.js';
import { classify, keyOf, suggest, PRODUCTS } from '../../www/js/catalog.js';

const eq = (text, name, n, u) => assert.deepEqual(parseItem(text), { name, n, u }, text);

test('Mengen in allen üblichen Schreibweisen', () => {
  eq('500 g Mehl', 'Mehl', 500, 'g'); eq('500g Mehl', 'Mehl', 500, 'g'); eq('1,5 l Milch', 'Milch', 1.5, 'l');
  eq('2 Paprika', 'Paprika', 2, ''); eq('2x Milch', 'Milch', 2, ''); eq('Milch 2x', 'Milch', 2, ''); eq('Mehl 500g', 'Mehl', 500, 'g');
  eq('2 Dosen gehackte Tomaten', 'Gehackte Tomaten', 2, 'Dose'); eq('½ Zitrone', 'Zitrone', 0.5, ''); eq('1/2 TL Salz', 'Salz', 0.5, 'TL');
  eq('1 ½ EL Öl', 'Öl', 1.5, 'EL'); eq('2-3 Zehen Knoblauch', 'Knoblauch', 3, 'Zehe'); eq('- [ ] 1 Bund Petersilie (glatt)', 'Petersilie', 1, 'Bund');
  eq('3 Lauchzwiebeln', 'Lauchzwiebeln', 3, ''); eq('1 Glas Oliven', 'Oliven', 1, 'Glas'); eq('Eine Gurke', 'Gurke', 1, ''); eq('Käse', 'Käse', null, '');
  eq('6 Eier', 'Eier', 6, ''); eq('1 Pck. Vanillezucker', 'Vanillezucker', 1, 'Pck.'); eq('Prise Salz', 'Salz', 1, 'Prise'); eq('200 g Glasnudeln', 'Glasnudeln', 200, 'g');
  eq('4 Stück Brötchen', 'Brötchen', 4, ''); eq('1. Milch', 'Milch', null, ''); eq('2 Tafeln Schokolade', 'Schokolade', 2, 'Tafel');
  assert.equal(parseItem('  '), null); assert.equal(parseItem('123'), null);
});

test('Eingefügter Text wird in Artikel zerlegt', () => {
  const names = t => parseList(t).map(i => i.name);
  assert.deepEqual(names('Milch, 1,5 l Wasser, Brot'), ['Milch', 'Wasser', 'Brot']);
  assert.deepEqual(names('Einkauf:\n• Milch\n• Salz und Pfeffer\n\n3) Käse; Wurst'), ['Milch', 'Salz', 'Pfeffer', 'Käse', 'Wurst']);
  assert.deepEqual(names('Milch Butter Brot'), ['Milch', 'Butter', 'Brot']);
  assert.deepEqual(names('Kinder Schokolade'), ['Kinder Schokolade']);
  assert.deepEqual(names('Crème fraîche'), ['Crème fraîche']);
  assert.deepEqual(parseIngredients('400 g Hackfleisch, gemischt\n1 Zwiebel, fein gehackt').map(i => i.name), ['Hackfleisch', 'Zwiebel']);
});

test('Abteilungen werden erkannt', () => {
  const want = {
    Kirschtomaten: 'gemuese', 'Bio Vollmilch 3,5%': 'milch', Apfelsaft: 'saft', Basmatireis: 'pasta', Reis: 'pasta', Milchreis: 'milch', Schweinenacken: 'fleisch',
    Knoblauch: 'gemuese', Knoblauchzehen: 'gemuese', Leberkäse: 'wurst', 'gehackte Tomaten': 'konserven', Tomatensauce: 'saucen', 'TK Erbsen': 'tk', 'gefrorene Himbeeren': 'tk', Kokosmilch: 'konserven',
    Vanilleeis: 'tk', Eier: 'eier', Ei: 'eier', Joghurts: 'milch', 'Zartbitterschokolade': 'suess', Rotweinessig: 'saucen', Pfefferminztee: 'kaffee', Toilettenpapier: 'haushalt',
    Walnuss: 'snacks', 'Rote Linsen': 'pasta', Hafermilch: 'milch', Sonnenblumenöl: 'saucen', Öl: 'saucen', Hähnchenbrustfilet: 'fleisch', 'Katzenfutter nass': 'tier', Erdnussbutter: 'muesli', Paprikapulver: 'gewuerze', Backpapier: 'haushalt', Kartoffelchips: 'snacks', Weizenmehl: 'backen', Eisbergsalat: 'gemuese',
  };
  for (const [name, cat] of Object.entries(want)) assert.equal(classify(name), cat, name);
  assert.equal(classify('Mais', {}, 'Dose'), 'konserven'); assert.equal(classify('Tomaten', {}, 'Dose'), 'konserven');
  assert.equal(classify('Zorbfix'), null);
  // Kurze Wörter am Ende zählen auch dann, wenn die Zusammensetzung länger und deshalb gekürzt ist
  for (const [name, cat] of Object.entries({ Scheibenkäse: 'kaese', Butterkäse: 'kaese', Frischhefe: 'backen', Kochwein: 'alkohol', Medikament: 'drogerie', Himbeereis: 'tk', Fischfilet: 'fisch' })) assert.equal(classify(name), cat, name);
  // Zusätze ändern die Abteilung, die Sorte dahinter nicht
  for (const [name, cat] of Object.entries({ 'Paprika edelsüß': 'gewuerze', 'Ingwer gemahlen': 'gewuerze', 'Tomaten gehackt': 'konserven', 'Haselnüsse gemahlen': 'backen', 'Veganes Hack': 'kuehl', 'Joghurt Erdbeere': 'milch', 'Chips Paprika': 'snacks', 'Eistee Pfirsich': 'wasser', 'Dose Ravioli': 'konserven', 'Eis Salat': 'gemuese', 'Zwiebeln gehackt': 'gemuese' })) assert.equal(classify(name), cat, name);
  assert.equal(classify('Hefe', { hefe: 'kuehl' }), 'kuehl');
  for (const p of PRODUCTS) assert.equal(classify(p.name), p.cat, `Katalog: ${p.name}`);
});

test('Ein- und Mehrzahl sind derselbe Artikel, Verschiedenes nicht', () => {
  for (const [a, b] of [['Tomate', 'Tomaten'], ['Apfel', 'Äpfel'], ['Walnuss', 'Walnüsse'], ['Ei', 'Eier'], ['Zwiebel', 'Zwiebeln'], ['Keks', 'Kekse']]) assert.equal(keyOf(a), keyOf(b));
  assert.notEqual(keyOf('Eis'), keyOf('Eier')); assert.notEqual(keyOf('Reis'), keyOf('Eis'));
});

test('Mengen werden zusammengezählt', () => {
  assert.equal(formatAmounts([{ n: 500, u: 'g' }, { n: 0.7, u: 'kg' }]), '1,2 kg');
  assert.equal(formatAmounts([{ n: 1, u: '' }, { n: 2, u: 'Dose' }, { n: null, u: '' }]), '1 + 2 Dosen');
});

test('Vorschläge und Einfügen-Vorschau', () => {
  assert.equal(suggest('zwie')[0], 'Zwiebeln'); assert.ok(suggest('zwie').includes('Zwieback'));
  assert.equal(suggest('mil', ['Milch laktosefrei'])[0], 'Milch laktosefrei');
  assert.deepEqual(recognise('2 Dosen Mais, Milch', fresh()).map(i => i.cat), ['konserven', 'milch']);
});

test('Tausenderpunkt, Vielfache und Kommas ohne Leerzeichen', () => {
  const read = t => parseList(t).map(i => `${formatAmounts([i])} ${i.name}`.trim());
  for (const [text, ...want] of [['1.500 g Kartoffeln', '1,5 kg Kartoffeln'], ['Kartoffeln 1.500 g', '1,5 kg Kartoffeln'], ['1.000 ml Milch', '1 l Milch'], ['1.500 kg Kartoffeln', '1,5 kg Kartoffeln'], ['0.500 kg Mehl', '500 g Mehl'], ['1.5 l Milch', '1,5 l Milch'],
    ['Milch,2 Brot', 'Milch', '2 Brot'], ['2 Milch,3 Brot', '2 Milch', '3 Brot'], ['1,5 l Milch', '1,5 l Milch'], ['Milch 1,5%', 'Milch 1,5%'],
    ['2x 500 g Nudeln', '1 kg Nudeln'], ['6x1,5 l Wasser', '9 l Wasser'], ['6 x 1,5 l Wasser, Brot', '9 l Wasser', 'Brot'], ['Nudeln 2x500g', '1 kg Nudeln'], ['2 x 1 Dose Mais', '2 Dosen Mais'], ['2x Milch', '2 Milch'], ['Milch 2x', '2 Milch']]) assert.deepEqual(read(text), want, text);
  assert.deepEqual(parseIngredients('2 x 250 g Quark\n1.200 g Mehl').map(i => i.n), [500, 1200]);
});

test('Jede angezeigte Menge lässt sich wieder einlesen', () => {
  for (const u of UNIT_NAMES) for (const n of [1, 2, 0.5, 1500]) { const text = formatAmount({ n, u }); const back = parseAmounts(text); assert.ok(back, text); assert.equal(formatAmounts(back), formatAmounts([{ n, u }])); }
  assert.deepEqual(parseItem('2 Bünde Radieschen'), { name: 'Radieschen', n: 2, u: 'Bund' });
});
