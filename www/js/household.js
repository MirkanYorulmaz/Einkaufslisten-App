// Vorschläge für den Anfang im Inventar: was in vielen Haushalten regelmäßig nachgekauft wird
export const HOUSEHOLD = [
  ['Küche', 'Spülmittel, Spülmaschinentabs, Schwämme, Küchenrolle, Müllbeutel, Backpapier, Alufolie, Frischhaltefolie, Gefrierbeutel, Kaffeefilter'],
  ['Bad', 'Toilettenpapier, Zahnpasta, Duschgel, Shampoo, Seife, Deo, Taschentücher, Wattestäbchen, Pflaster'],
  ['Putzen und Waschen', 'Waschmittel, Weichspüler, Allzweckreiniger, Badreiniger, Glasreiniger, Entkalker, Staubsaugerbeutel'],
  ['Vorrat', 'Nudeln, Reis, Mehl, Zucker, Salz, Olivenöl, Kaffee, Tee, Haferflocken, Gehackte Tomaten, Gemüsebrühe'],
  ['Immer frisch', 'Milch, Butter, Eier, Brot, Käse, Joghurt, Äpfel, Zwiebeln, Kartoffeln'],
  ['Und sonst', 'Batterien, Glühbirnen, Kerzen, Katzenfutter, Windeln'],
].map(([title, names]) => [title, names.split(', ')]);
