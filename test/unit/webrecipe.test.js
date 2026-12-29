import test from 'node:test';
import assert from 'node:assert/strict';
import { readRecipe, findUrl, imageUrls, siteOf } from '../../www/js/webrecipe.js';
import { parseIngredients, formatAmount, kitchenAmount } from '../../www/js/parse.js';
import { exportRecipes, readRecipes } from '../../www/js/share.js';
import { changes, replay } from '../../www/js/history.js';
import { fresh, saveRecipe, setRecipe, finish, clean, parseSteps } from '../../www/js/list.js';

const page = data => `<html><head><title>Titel | Seite</title><script type="application/ld+json">${typeof data === 'string' ? data : JSON.stringify(data)}</script></head></html>`;
const names = lines => parseIngredients(lines.join('\n')).map(i => `${formatAmount(i)} ${i.name}`.trim());

test('Rezept im Graph, mit Abschnitten und Zeichen-Codes', () => {
  const r = readRecipe(page({ '@graph': [{ '@type': 'WebPage' }, { '@type': ['Thing', 'Recipe'], name: 'M&amp;M K&auml;sekuchen', recipeYield: ['4', '4 Portionen'], recipeIngredient: ['1 EL &Ouml;l', ' '],
    recipeInstructions: [{ '@type': 'HowToSection', name: 'Teig', itemListElement: [{ '@type': 'HowToStep', text: '1. R&uuml;hren.' }, { '@type': 'HowToStep', text: '<p>Backen.Dann k&#252;hlen.</p>' }] }] }] }));
  assert.deepEqual(r, { name: 'M&M Käsekuchen', portions: 4, ingredients: ['1 EL Öl'], steps: ['Teig:', 'Rühren.', 'Backen. Dann kühlen.'], images: [] });
});
test('Kaputtes JSON, Text statt Liste, lange Absätze', () => {
  const r = readRecipe(page('{"@type":"Recipe","name":"A","recipeIngredient":["Mehl",],"recipeInstructions":"Eins\ntun.<br>Zwei tun."};'));
  assert.deepEqual(r.ingredients, ['Mehl']); assert.ok(r.steps.length >= 1);
  const long = readRecipe(page({ '@type': 'Recipe', name: 'B', recipeIngredient: ['Mehl'], recipeInstructions: Array(12).fill('Den Teig gut kneten und dann eine Weile ruhen lassen.').map((s, i) => s.replace('gut', `gut${'x'.repeat(i)}`)).join(' ') }));
  assert.ok(long.steps.length > 2 && long.steps.every(s => s.length < 420));
});
test('Microdata und Seiten ohne Rezept', () => {
  const r = readRecipe('<h1>Suppe</h1><span itemprop="recipeYield">für 3 Personen</span><li itemprop="recipeIngredient"><b>2</b> Möhren</li><li itemprop="recipeIngredient">1 l Wasser</li><div itemprop="recipeInstructions"><div>Kochen.</div><div>Essen.</div></div>');
  assert.deepEqual(r, { name: 'Suppe', portions: 3, ingredients: ['2 Möhren', '1 l Wasser'], steps: ['Kochen.', 'Essen.'], images: [] });
  assert.equal(readRecipe('<html>Hallo</html>'), null); assert.equal(readRecipe(page('{kaputt')), null); assert.equal(readRecipe(''), null);
});
test('Zutaten werden einkaufstauglich', () => {
  assert.deepEqual(names(['2 kleine Zwiebel(n)', '1 Möhre(n)', '1 kl. Bund Petersilie', '2 kleine Ei(er)', '1 Dose/n Tomaten, stückige', '2 TL, gestr. Backpulver', 'Salz und Pfeffer', 'etwas Öl zum Braten', '4 EL Bratöl', '4 EL MILSANI Butter', '500 g TK Erbsen', '1 Msp. Zimt', 'Fett für die Form', 'Für die Soße:', '1 Stange/n Lauch', '3-4 mittelgroße Kartoffeln']),
    ['2 Zwiebeln', '1 Möhre', '1 Bund Petersilie', '2 Eier', '1 Dose Tomaten', '2 TL Backpulver', 'Salz', 'Pfeffer', 'Öl', '4 EL Bratöl', '4 EL Butter', '500 g TK Erbsen', '1 Msp. Zimt', 'Fett', '1 Stange Lauch', '4 Kartoffeln']);
  assert.deepEqual(names(['1 Prise Salz', '200 g Mehl', '50 g Mehl', 'Salz']), ['1 Prise Salz', '250 g Mehl']);
});
test('Links werden erkannt, Unsicheres nicht', () => {
  assert.equal(findUrl('Schau mal: http://www.chefkoch.de/rezepte/1/a.html.'), 'https://www.chefkoch.de/rezepte/1/a.html');
  assert.equal(findUrl('rewe.de/rezepte/x'), 'https://rewe.de/rezepte/x');
  for (const t of ['Linsensuppe', 'javascript:alert(1)', 'http://192.168.0.1/', 'http://localhost/x', 'https://drucker.local/', '']) assert.equal(findUrl(t), null, t);
  assert.equal(siteOf('https://www.lecker.de/x'), 'lecker.de');
});
test('Abwahl gilt für diesen Einkauf, danach ist wieder alles ausgewählt', () => {
  const s = fresh(); const r = saveRecipe(s, null, { name: 'T', portions: 1, text: 'Mehl\nSalz', steps: '1. Eins\n2. Zwei', url: 'https://a.de/x' });
  setRecipe(s, r, 1, ['salz']); assert.deepEqual(s.items.map(i => i.name), ['Mehl']);
  s.items[0].done = 1; finish(s); assert.deepEqual(r.ings.map(i => i.skip), [false, false]);
  assert.deepEqual(r.steps, ['Eins', 'Zwei']); assert.deepEqual(parseSteps('A\nb\n\nC'), ['A b', 'C']);
  s.cook = { id: r.id, n: 2, done: [0] }; const back = clean(JSON.parse(JSON.stringify(s))); assert.deepEqual(back.recipes, s.recipes); assert.deepEqual(back.cook, s.cook);
  const bad = JSON.parse(JSON.stringify(s)); bad.recipes[0].url = 'javascript:alert(1)'; assert.equal(clean(bad).recipes[0].url, '');
});
test('Umgerechnete Mengen sind messbar', () => {
  const k = (n, u, f) => formatAmount(kitchenAmount({ n, u }, f));
  assert.deepEqual([k(125, 'ml', 1.25), k(1.5, '', 1.25), k(50, 'g', 1.25), k(1, 'TL', 0.1), k(125, 'ml', 1), k(2, '', 2)], ['155 ml', '2', '63 g', '0,25 TL', '125 ml', '4']);
});

test('Klammern am Ende eines Links', () => {
  for (const [text, url] of [['https://de.wikipedia.org/wiki/A_(B)', 'https://de.wikipedia.org/wiki/A_(B)'], ['(siehe https://a.de/x).', 'https://a.de/x'], ['(https://a.de/x_(y)), lecker', 'https://a.de/x_(y)'], ['https://a.de/x!', 'https://a.de/x']]) assert.equal(findUrl(text), url);
});

test('Bekannte Router-Adressen werden nicht aufgerufen', () => {
  for (const host of ['fritz.box', 'www.fritz.box', 'speedport.ip', 'easy.box']) assert.equal(findUrl(`https://${host}/x`), null, host);
  assert.equal(findUrl('https://meinfritz.box/x'), 'https://meinfritz.box/x');
});

test('Rezept, das die Seite nur als Skripttext mitschickt', () => {
  const recipe = JSON.stringify({ '@type': 'Recipe', name: 'Gemüsepfanne', image: 'https://b.de/pfanne.webp', recipeIngredient: ['2 Pck. Express-Reis', '2 EL Rapsöl', 'Salz'], recipeInstructions: [{ '@type': 'HowToStep', name: 'Schritt 1', text: 'Öl erhitzen.' }, { '@type': 'HowToStep', name: 'Schritt 2', text: 'Reis dazugeben.' }] });
  const wrap = text => `<title>Seite</title><script>(self.__next_f=self.__next_f||[]).push([0])</script>${[text.slice(0, 90), text.slice(90)].map(t => `<script>self.__next_f.push(${JSON.stringify([1, t]).replace(/</g, '\\u003c')})</script>`).join('')}`;
  const want = { name: 'Gemüsepfanne', portions: null, ingredients: ['2 Pck. Express-Reis', '2 EL Rapsöl', 'Salz'], steps: ['Öl erhitzen.', 'Reis dazugeben.'], images: ['https://b.de/pfanne.webp'] };
  const long = `1:null\n1e:T${Buffer.byteLength(recipe).toString(16)},${recipe}5:["$",{"__html":"$1e"}]`;
  assert.deepEqual(readRecipe(wrap(long)), want);
  assert.deepEqual(readRecipe(wrap(`5:["$","script",null,{"dangerouslySetInnerHTML":${JSON.stringify({ __html: recipe })}}]`)), want);
  assert.equal(readRecipe(wrap('1:["$","p",null,{"children":"Hallo"}]')), null);
  assert.equal(readRecipe(wrap(long).slice(0, -40)), null);
});
test('Bilder: aus dem Rezept, sonst das Vorschaubild der Seite', () => {
  const of = (image, head = '') => readRecipe(page({ '@type': 'Recipe', name: 'A', recipeIngredient: ['Mehl'], image }) + head).images;
  const og = '<meta property="og:image:width" content="600"><meta property="og:image" content="https://b.de/og.jpg?a=1&amp;b=2"><meta content=\'/tw.jpg\' name="twitter:image">';
  assert.deepEqual(of('https://b.de/1.jpg'), ['https://b.de/1.jpg']); assert.deepEqual(of(['1.jpg', { url: '2.jpg' }, { '@type': 'ImageObject', contentUrl: '3.jpg' }, { '@id': '#x' }, 7, null]), ['1.jpg', '2.jpg', '3.jpg']);
  assert.deepEqual(of(undefined, og), ['https://b.de/og.jpg?a=1&b=2', '/tw.jpg']); assert.deepEqual(of('https://b.de/1.jpg', og)[0], 'https://b.de/1.jpg');
  assert.deepEqual(imageUrls(['/a.jpg', '//c.de/b.jpg', 'http://d.de/c.jpg', 'http://d.de/c.jpg', 'x.png'], 'https://b.de/r/1'), ['https://b.de/a.jpg', 'https://c.de/b.jpg', 'https://d.de/c.jpg']);
  assert.deepEqual(imageUrls(['data:image/png;base64,AA', 'javascript:alert(1)', 'https://192.168.0.1/x.jpg', 'https://fritz.box/x.jpg', 'https://'], 'https://b.de/'), []);
});
test('Bild am Rezept: bleibt beim Bearbeiten, übersteht die Sicherung, wird nicht geteilt', () => {
  const s = fresh(); const data = { name: 'T', portions: 1, text: 'Mehl' }; const r = saveRecipe(s, null, { ...data, photo: 'b1' });
  saveRecipe(s, r.id, { ...data, name: 'U' }); assert.equal(r.photo, 'b1'); assert.equal(clean(JSON.parse(JSON.stringify(s))).recipes[0].photo, 'b1');
  assert.doesNotMatch(exportRecipes([r]), /b1/); const [got] = readRecipes(exportRecipes([r])).items; assert.equal('photo' in got, false);
  const before = structuredClone(s); r.steps = ['Neu.']; const log = changes(before, s, ['recipes']); r.photo = 'b2';
  assert.deepEqual(replay(s, log, true), { done: 1, kept: 0 }); assert.deepEqual([s.recipes[0].steps, s.recipes[0].photo], [[], 'b2'], 'Import zurücknehmen lässt das eigene Bild stehen');
  saveRecipe(s, r.id, { ...data, photo: '' }); assert.equal('photo' in s.recipes[0], false);
  assert.equal(clean({ v: 1, recipes: [{ name: 'A', photo: '"><img' }] }).recipes[0].photo, 'img');
});
