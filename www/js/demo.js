// Beispiel zum Ausprobieren. Der Marktplan ist ausgedacht und zeigt keine echte Filiale.
import { fresh, addItems, addStock, saveRecipe, setRecipe, uid } from './list.js';
import { parseList } from './parse.js';
import { TEMPLATES } from './templates.js';

export function newStore(name, template) {
  const t = structuredClone(template);
  return { id: uid('m'), name, sample: false, w: t.w, h: t.h, entry: t.entry, exit: t.exit, shelves: t.shelves.map(s => ({ ...s, id: uid('s') })), places: { ...t.places } };
}

export const DEMO_STOCK = 'Milch\nEier\nButter\nKaffee\nNudeln\nReis\nMehl\nSalz\nOlivenöl\nKüchenrolle\nToilettenpapier\nSpülmittel\nMüllbeutel\nWaschmittel\nZahnpasta\nDuschgel\nBatterien';

export const DEMO_STEPS = {
  'Rote Linsensuppe': 'Zwiebel, Knoblauch und Möhren schälen und klein würfeln.\n\nIn etwas Öl bei mittlerer Hitze 5 Minuten anbraten. Tomatenmark und Kreuzkümmel dazugeben und kurz mitrösten.\n\nLinsen und Gemüsebrühe zugeben, aufkochen und 15 Minuten leise köcheln lassen, bis die Linsen weich sind.\n\nPürieren, mit Zitronensaft abschmecken und heiß servieren.',
  'Spaghetti Bolognese': 'Zwiebel, Möhren und Sellerie fein würfeln.\n\nHackfleisch im Olivenöl kräftig anbraten, dann das Gemüse 5 Minuten mitbraten.\n\nTomaten zugeben, salzen und zugedeckt mindestens 40 Minuten köcheln lassen.\n\nSpaghetti nach Packung kochen, mit der Soße mischen und mit Parmesan bestreuen.',
  Pfannkuchen: 'Mehl, Milch, Eier und Salz glatt rühren und 15 Minuten ruhen lassen.\n\nEtwas Butter in der Pfanne schmelzen, eine Kelle Teig hineingeben und verteilen.\n\nVon beiden Seiten goldbraun backen, bis der Teig aufgebraucht ist.',
};

/** Erfundene Rezeptseite, damit sich das Laden auch ohne Internetzugriff ausprobieren lässt */
export const SAMPLE_PAGE = `<html><head><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Recipe', name: 'Ofengemüse mit Feta', image: 'ofengemuese.jpg', recipeYield: '2 Portionen',
  recipeIngredient: ['400 g kleine Kartoffeln', '2 Paprikaschote(n), rot', '1 große Zucchini', '1 Zwiebel(n)', '200 g Feta', '3 EL Olivenöl', '1 TL Oregano, getrocknet', 'Salz und Pfeffer'],
  recipeInstructions: [{ '@type': 'HowToStep', text: 'Backofen auf 200 °C Ober- und Unterhitze vorheizen.' }, { '@type': 'HowToStep', text: 'Kartoffeln halbieren, das übrige Gemüse in grobe Stücke schneiden.' }, { '@type': 'HowToStep', text: 'Alles mit Olivenöl, Oregano, Salz und Pfeffer mischen und auf einem Blech verteilen.' }, { '@type': 'HowToStep', text: '30 Minuten backen. Feta darüberbröckeln und weitere 10 Minuten backen.' }] })}</script></head></html>`;

// Gezeichnet statt fotografiert, denn die Vorschau darf auch keine fremden Bilder laden
export const SAMPLE_PHOTO = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 90 60"><path fill="#e9c9a0" d="M0 0h90v60H0z"/><path fill="#d9b283" d="M0 14h90v1.500H0zM0 44h90v1.500H0z"/><rect x="9" y="7" width="72" height="46" rx="7" fill="#3e4a52"/><rect x="13" y="11" width="64" height="38" rx="4" fill="#59666f"/>${[[22, 20, '#e8b64c'], [38, 40, '#e8b64c'], [66, 22, '#e8b64c'], [54, 33, '#e8b64c'], [31, 27, '#d3392f'], [60, 42, '#d3392f'], [47, 18, '#d3392f'], [21, 38, '#6fa443'], [43, 29, '#6fa443'], [69, 35, '#6fa443'], [56, 21, '#6fa443']].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx="6.500" ry="4.500" fill="${c}" transform="rotate(${x * 7} ${x} ${y})"/>`).join('')}${[[29, 18], [34, 34], [49, 40], [52, 26], [64, 30], [26, 43]].map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="4" rx="1" fill="#fffaf0" transform="rotate(${x * 5} ${x} ${y})"/>`).join('')}</svg>`)}`;

export function demo() {
  const s = fresh();
  s.stores.push({ ...newStore('Mein Supermarkt', TEMPLATES[0]), sample: true });
  s.storeId = s.stores[0].id;
  const soup = saveRecipe(s, null, { name: 'Rote Linsensuppe', times: ['mittags', 'abends'], steps: DEMO_STEPS['Rote Linsensuppe'], portions: 4, text: '250 g rote Linsen\n1 Zwiebel\n2 Zehen Knoblauch\n2 Möhren\n2 EL Tomatenmark\n1 l Gemüsebrühe\n1 TL Kreuzkümmel\n1 Zitrone' });
  saveRecipe(s, null, { name: 'Spaghetti Bolognese', times: ['abends'], steps: DEMO_STEPS['Spaghetti Bolognese'], portions: 4, text: '500 g Spaghetti\n400 g Hackfleisch\n1 Dose gehackte Tomaten\n1 Zwiebel\n2 Möhren\n1 Stange Sellerie\n2 EL Olivenöl\n80 g Parmesan' });
  saveRecipe(s, null, { name: 'Pfannkuchen', times: ['morgens'], steps: DEMO_STEPS['Pfannkuchen'], portions: 2, text: '200 g Mehl\n350 ml Milch\n3 Eier\n1 Prise Salz\n30 g Butter' });
  addItems(s, parseList('2 Milch\nBananen\nFladenbrot\n1 Naturjoghurt\nKaffee\nTiefkühlpizza\nKüchenrolle\n6 Mineralwasser'));
  setRecipe(s, soup, 4);
  addStock(s, parseList(DEMO_STOCK));
  return s;
}
