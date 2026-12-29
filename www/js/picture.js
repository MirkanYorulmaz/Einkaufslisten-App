// Welches Bild zu welchem Artikel gehört
import { keyOf, matchWords, table, words } from './catalog.js';
import { PICTURES } from './pictures.js';

// Suchwörter für die Palette, die in keinem Artikelnamen stecken
const SHAPES = { flasche: 'wasser cola limo eistee oel essig sosse sojasosse sirup spirituose mundspuelung ketchup senf spuelmittel kleber sekt sonnenblumenoel chilisosse dressing zitronenlimo malzbier zitronensaft', dose: 'dose tomatendose maisdose bohnendose kokosmilch energy kondensmilch thunfisch sardinendose stapelchips', glas: 'gurkenglas apfelmus marmelade nussmus pesto paste mayo kakao brei gewuerz curry pfeffer kraeuterglas kimchi sauerteig kapern kokosoel tahini chiliflocken knoblauchpulver erdnussbutter', tuete: 'mehl zucker koerner chips nachos nussmix kaffeebohnen mozzarella backpulver tkgemuese grillkohle streu blumenerde gefrierbeutel tkbeeren', packung: 'cornflakes haferflocken saft apfelsaft hafermilch taschentuecher hygiene streichhoelzer traubensaft', tube: 'zahnpasta tomatenmark', becher: 'joghurt quark sahne becher ayran margarine', putzen: 'spruehflasche wcreiniger schwamm lappen besen eimer handschuhe', kanister: 'waschmittel weichspueler duschgel sonnencreme' };
const shapes = id => Object.keys(SHAPES).filter(s => SHAPES[s].split(' ').includes(id));

export const PICS = table(PICTURES.flatMap(([cat, list]) => list.map(([id, name, more, svg]) => [id, { id, name, cat, svg, find: words([name, more, ...shapes(id)].join(' ')).join(' ') }])));
export const PIC_LIST = Object.values(PICS);

const exact = new Map(); const single = new Map(); const phrases = [];
for (const [, list] of PICTURES) for (const [id, name, more] of list) for (const n of [name, ...more.split(', ')].filter(Boolean)) {
  const key = keyOf(n); if (exact.has(key)) continue;
  exact.set(key, id); if (key.includes(' ')) phrases.push([key, id]); else single.set(key, id);
}
phrases.sort((a, b) => b[0].length - a[0].length);

const IN_CAN = { mais: 'maisdose', tomate: 'tomatendose' };
const cache = new Map();
/** Kennung des passenden Bildes oder null. cat hilft, wo derselbe Name zweierlei ist: Mais vom Feld oder aus der Dose. */
export function pictureFor(name, cat = null) {
  const key = keyOf(name); const memo = `${cat}/${key}`;
  if (cache.has(memo)) return cache.get(memo);
  let id = exact.get(key) || phrases.find(([p]) => ` ${key} `.includes(` ${p} `))?.[1] || matchWords(key.split(' '), true, single, words(name));
  if (id && cat !== PICS[id].cat && ['obst', 'gemuese'].includes(PICS[id].cat)) {
    if (cat === 'konserven' && (key === 'mais' || !exact.has(key))) id = IN_CAN[id] || 'dose';
    if (cat === 'tk' && !exact.has(key)) id = 'tkgemuese';
  }
  if (cache.size > 2000) cache.clear();
  cache.set(memo, id || null);
  return id || null;
}
