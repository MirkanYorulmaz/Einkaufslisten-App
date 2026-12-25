// Beispiel zum Ausprobieren. Der Marktplan ist ausgedacht und zeigt keine echte Filiale.
import { fresh, addItems, saveRecipe, setRecipe, uid } from './list.js';
import { parseList } from './parse.js';
import { TEMPLATES } from './templates.js';

export function newStore(name, template) {
  const t = structuredClone(template);
  return { id: uid('m'), name, sample: false, w: t.w, h: t.h, entry: t.entry, exit: t.exit, shelves: t.shelves.map(s => ({ ...s, id: uid('s') })), places: { ...t.places } };
}

export function demo() {
  const s = fresh();
  s.stores.push({ ...newStore('Lidl Neukölln', TEMPLATES[0]), sample: true });
  s.storeId = s.stores[0].id;
  const soup = saveRecipe(s, null, { name: 'Rote Linsensuppe', portions: 4, text: '250 g rote Linsen\n1 Zwiebel\n2 Zehen Knoblauch\n2 Möhren\n2 EL Tomatenmark\n1 l Gemüsebrühe\n1 TL Kreuzkümmel\n1 Zitrone' });
  saveRecipe(s, null, { name: 'Spaghetti Bolognese', portions: 4, text: '500 g Spaghetti\n400 g Hackfleisch\n1 Dose gehackte Tomaten\n1 Zwiebel\n2 Möhren\n1 Stange Sellerie\n2 EL Olivenöl\n80 g Parmesan' });
  saveRecipe(s, null, { name: 'Pfannkuchen', portions: 2, text: '200 g Mehl\n350 ml Milch\n3 Eier\n1 Prise Salz\n30 g Butter' });
  addItems(s, parseList('2 Milch\nBananen\nFladenbrot\n1 Naturjoghurt\nKaffee\nTiefkühlpizza\nKüchenrolle\n6 Mineralwasser'));
  setRecipe(s, soup, 4);
  return s;
}
